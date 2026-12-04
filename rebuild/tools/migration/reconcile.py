#!/usr/bin/env python3
"""Aggregate-only, read-only inventory of a legacy PostgreSQL COPY dump and CSV.

Inputs never leave this process. An in-memory SQLite index supports joins without
writing names, emails, or identifiers to disk. The JSON report contains counts only.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sqlite3
import sys
from pathlib import Path

COPY = re.compile(r'^COPY public\.(users|user_avatars|matches) \((.+)\) FROM stdin;$')
NEEDED = {
    'users': {'user_id', 'email', 'user_type', 'user_avatar_id'},
    'user_avatars': {'user_avatar_id', 'user_id', 'name', 'deleted_at'},
    'matches': {'user_id1', 'user_id2', 'deleted_at'},
}
EMAIL_HEADERS = {'email', 'email address', 'email_address', 'e-mail', 'user email'}

class InputError(Exception):
    pass

def normalize_email(value: str | None) -> str | None:
    value = value.strip().casefold() if value else ''
    return value if value and '@' in value and not any(c.isspace() for c in value) else None

def decode_copy(value: str) -> str | None:
    if value == r'\N':
        return None
    data = value.encode('utf-8')
    output = bytearray()
    escapes = {ord('b'): 8, ord('f'): 12, ord('n'): 10, ord('r'): 13, ord('t'): 9, ord('v'): 11}
    i = 0
    while i < len(data):
        c = data[i]
        if c != 92:
            output.append(c); i += 1; continue
        i += 1
        if i >= len(data):
            raise InputError('Invalid COPY escape sequence.')
        c = data[i]
        if 48 <= c <= 55:
            j = i
            while j < min(i + 3, len(data)) and 48 <= data[j] <= 55: j += 1
            output.append(int(data[i:j], 8) & 255); i = j
        elif c == ord('x'):
            j = i + 1
            while j < min(i + 3, len(data)) and chr(data[j]) in '0123456789abcdefABCDEF': j += 1
            if j == i + 1: raise InputError('Invalid COPY hexadecimal escape.')
            output.append(int(data[i + 1:j], 16)); i = j
        else:
            output.append(escapes.get(c, c)); i += 1
    try: return output.decode('utf-8')
    except UnicodeError as exc: raise InputError('Input contains invalid UTF-8.') from exc

def load_snapshot(db: sqlite3.Connection, path: Path) -> None:
    found: set[str] = set()
    table = None
    columns: list[str] = []
    try:
        with path.open('r', encoding='utf-8', newline='') as stream:
            for line in stream:
                line = line.rstrip('\n').removesuffix('\r')
                if table is None:
                    match = COPY.fullmatch(line)
                    if match:
                        table = match.group(1)
                        if table in found: raise InputError('Snapshot contains repeated COPY sections.')
                        found.add(table)
                        columns = [col.strip().strip('"') for col in match.group(2).split(',')]
                        if len(columns) != len(set(columns)) or not NEEDED[table].issubset(columns):
                            raise InputError('Snapshot COPY columns do not match the expected legacy schema.')
                    continue
                if line == r'\.': table = None; continue
                raw = line.split('\t')
                if len(raw) != len(columns): raise InputError('Snapshot contains a malformed COPY row.')
                data = {col: decode_copy(raw[index]) for index, col in enumerate(columns) if col in NEEDED[table]}
                if table in ('users', 'user_avatars') and not data.get('user_id' if table == 'users' else 'user_avatar_id'):
                    raise InputError('Snapshot contains a missing identifier.')
                if table == 'users':
                    db.execute('insert into users values (?,?,?,?)', (data['user_id'], normalize_email(data['email']), data['user_type'], data['user_avatar_id']))
                elif table == 'user_avatars':
                    db.execute('insert into avatars values (?,?,?,?)', (data['user_avatar_id'], data['user_id'], data['name'], data['deleted_at']))
                else:
                    db.execute('insert into matches values (?,?,?)', (data['user_id1'], data['user_id2'], data['deleted_at']))
    except (OSError, UnicodeError, sqlite3.IntegrityError) as exc: raise InputError('Snapshot could not be read or contains invalid duplicate identifiers.') from exc
    if table is not None or found != set(NEEDED): raise InputError('Snapshot is incomplete or required COPY tables are missing.')

def load_csv(db: sqlite3.Connection, path: Path) -> None:
    try:
        with path.open('r', encoding='utf-8-sig', newline='') as stream:
            reader = csv.reader(stream, strict=True)
            header = next(reader, None)
            if not header: raise InputError('CSV is empty.')
            hits = [i for i, name in enumerate(header) if name.strip().casefold() in EMAIL_HEADERS]
            if len(hits) != 1: raise InputError('CSV must have exactly one recognized email column.')
            for row in reader:
                if len(row) != len(header): raise InputError('CSV contains a malformed row.')
                db.execute('insert into csv_emails values (?)', (normalize_email(row[hits[0]]),))
    except (OSError, UnicodeError, csv.Error) as exc: raise InputError('CSV could not be read or contains invalid formatting.') from exc

def count(db: sqlite3.Connection, sql: str) -> int:
    return int(db.execute(sql).fetchone()[0])

def file_availability(db: sqlite3.Connection, media_root: Path | None) -> dict:
    # Only selected, present, non-deleted avatars belonging to their user.
    rows = db.execute('select a.name from users u join avatars a on a.id = u.avatar and a.owner = u.id where a.deleted is null')
    if media_root is None:
        return {'checked': False, 'reason': 'media directory not provided', 'referenced_files_unchecked': sum(1 for _ in rows)}
    if not media_root.is_dir(): raise InputError('Media directory is not readable.')
    root = media_root.resolve()
    result = {'checked': True, 'found_locally': 0, 'missing_locally': 0, 'unsafe_or_invalid_reference': 0}
    for (name,) in rows:
        if not name or '/' in name or '\\' in name or name in ('.', '..'):
            result['unsafe_or_invalid_reference'] += 1; continue
        candidate = root / name
        try:
            resolved = candidate.resolve()
            if not resolved.is_relative_to(root): result['unsafe_or_invalid_reference'] += 1
            elif resolved.is_file(): result['found_locally'] += 1
            else: result['missing_locally'] += 1
        except OSError: result['missing_locally'] += 1
    return result

def reconcile(snapshot: Path, csv_file: Path, media_root: Path | None = None) -> dict:
    db = sqlite3.connect(':memory:')
    try:
        db.executescript('''pragma temp_store = memory;
            create table users(id text primary key, email text, role text, avatar text);
            create table avatars(id text primary key, owner text, name text, deleted text);
            create table matches(user1 text, user2 text, deleted text);
            create table csv_emails(email text);
            create index users_email_idx on users(email);
            create index csv_email_idx on csv_emails(email);''')
        load_snapshot(db, snapshot)
        load_csv(db, csv_file)
        users = {
            'total': count(db, 'select count(*) from users'),
            'missing_or_invalid_email': count(db, 'select count(*) from users where email is null'),
            'duplicate_email_groups': count(db, 'select count(*) from (select email from users where email is not null group by email having count(*) > 1)'),
            'realtor': count(db, "select count(*) from users where role = 'realtor'"),
            'lender_broker': count(db, "select count(*) from users where role = 'broker'"),
            'vendor': count(db, "select count(*) from users where role = 'vendor'"),
            'other_or_missing_role': count(db, "select count(*) from users where role is null or role not in ('realtor','broker','vendor')"),
            'covered_by_csv_email': count(db, 'select count(*) from users u where u.email is not null and exists (select 1 from csv_emails c where c.email = u.email)'),
        }
        csv_summary = {
            'rows': count(db, 'select count(*) from csv_emails'),
            'missing_or_invalid_email': count(db, 'select count(*) from csv_emails where email is null'),
            'duplicate_email_groups': count(db, 'select count(*) from (select email from csv_emails where email is not null group by email having count(*) > 1)'),
            'matching_exactly_one_database_user': count(db, 'select count(*) from csv_emails c where c.email is not null and (select count(*) from users u where u.email = c.email) = 1'),
            'matching_multiple_database_users': count(db, 'select count(*) from csv_emails c where c.email is not null and (select count(*) from users u where u.email = c.email) > 1'),
            'not_found_in_database': count(db, 'select count(*) from csv_emails c where c.email is not null and not exists (select 1 from users u where u.email = c.email)'),
        }
        avatars = {
            'users_without_avatar_reference': count(db, 'select count(*) from users where avatar is null'),
            'users_with_missing_avatar_record': count(db, 'select count(*) from users u left join avatars a on a.id=u.avatar where u.avatar is not null and a.id is null'),
            'users_with_avatar_owner_mismatch': count(db, 'select count(*) from users u join avatars a on a.id=u.avatar where a.owner is not u.id'),
            'users_with_deleted_avatar_record': count(db, 'select count(*) from users u join avatars a on a.id=u.avatar and a.owner=u.id where a.deleted is not null'),
            'users_with_active_owned_avatar_record': count(db, 'select count(*) from users u join avatars a on a.id=u.avatar and a.owner=u.id where a.deleted is null'),
            'local_file_check': file_availability(db, media_root),
        }
        matches = {
            'total': count(db, 'select count(*) from matches'),
            'deleted': count(db, 'select count(*) from matches where deleted is not null'),
            'with_missing_user': count(db, 'select count(*) from matches m left join users u1 on u1.id=m.user1 left join users u2 on u2.id=m.user2 where u1.id is null or u2.id is null'),
        }
        return {'report_type': 'local_read_only_dry_run', 'users': users, 'csv': csv_summary, 'avatars': avatars, 'matches': matches,
                'limitations': ['Email matching is case-insensitive and is not proof of account ownership.', 'An absent local image may exist in remote storage; no network checks were made.', 'Relationships, user activity, profiles, consent and billing are not fully reconciled.', 'Input completeness and freshness are not verified; this is not an import or migration.']}
    finally: db.close()

def main() -> int:
    parser = argparse.ArgumentParser(description='Read-only aggregate reconciliation; prints no individual records.')
    parser.add_argument('--snapshot', type=Path, required=True, help='PostgreSQL text dump with COPY sections')
    parser.add_argument('--csv', type=Path, required=True, help='CSV containing one email column')
    parser.add_argument('--media-dir', type=Path, help='Optional local profile_pictures directory')
    args = parser.parse_args()
    try: report = reconcile(args.snapshot, args.csv, args.media_dir)
    except InputError as exc:
        print(json.dumps({'error': str(exc)}), file=sys.stderr); return 1
    print(json.dumps(report, indent=2))
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
