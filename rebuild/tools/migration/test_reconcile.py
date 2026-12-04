import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from reconcile import InputError, decode_copy, reconcile

SNAPSHOT = r'''COPY public.matches (match_id, user_id1, user_id2, deleted_at) FROM stdin;
a	1	2	\N
b	1	99	\N
c	2	3	2026-01-01
\.
COPY public.user_avatars (user_avatar_id, user_id, name, deleted_at) FROM stdin;
10	1	present.png	\N
11	9	wrong-owner.png	\N
12	3	deleted.png	2025-01-01
\.
COPY public.users (user_id, email, password, user_type, user_avatar_id) FROM stdin;
1	one@example.test	PASSWORD_SENTINEL	realtor	10
2	two@example.test	SECRET_SENTINEL	broker	11
3	THREE@example.test	OTHER_SENTINEL	vendor	12
4	\N	NO_EMAIL_SENTINEL	broker	77
5	two@example.test	DUPLICATE_SENTINEL	broker	\N
\.
'''

class ReconcileTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.base = Path(self.tmp.name)
        self.snapshot = self.base / 'snapshot.sql'
        self.csv = self.base / 'users.csv'
        self.media = self.base / 'photos'
        self.media.mkdir()
        (self.media / 'present.png').write_bytes(b'synthetic')
        # In a real COPY dump, each row uses literal tabs and escaped newlines.
        self.snapshot.write_text(SNAPSHOT.replace(r'\t', '\t'))
        self.csv.write_text('Email,Name\nONE@example.test,"Synthetic, Person"\ntwo@example.test,Test\nmissing@example.test,Test\n,Test\n')

    def tearDown(self): self.tmp.cleanup()

    def test_aggregate_reconciliation_and_local_media(self):
        result = reconcile(self.snapshot, self.csv, self.media)
        self.assertEqual(result['users']['total'], 5)
        self.assertEqual(result['users']['duplicate_email_groups'], 1)
        self.assertEqual(result['users']['covered_by_csv_email'], 3)
        self.assertEqual(result['csv']['matching_exactly_one_database_user'], 1)
        self.assertEqual(result['csv']['matching_multiple_database_users'], 1)
        self.assertEqual(result['csv']['not_found_in_database'], 1)
        self.assertEqual(result['csv']['missing_or_invalid_email'], 1)
        self.assertEqual(result['avatars']['users_with_missing_avatar_record'], 1)
        self.assertEqual(result['avatars']['users_with_avatar_owner_mismatch'], 1)
        self.assertEqual(result['avatars']['users_with_deleted_avatar_record'], 1)
        self.assertEqual(result['avatars']['local_file_check']['found_locally'], 1)
        self.assertEqual(result['matches']['with_missing_user'], 1)
        serialized = json.dumps(result)
        for secret in ['example.test', 'PASSWORD_SENTINEL', 'Test Person', 'present.png']:
            self.assertNotIn(secret, serialized)

    def test_unprovided_media_does_not_claim_files_are_missing(self):
        result = reconcile(self.snapshot, self.csv)
        self.assertFalse(result['avatars']['local_file_check']['checked'])
        self.assertEqual(result['avatars']['local_file_check']['referenced_files_unchecked'], 1)

    def test_rejects_missing_tables_and_bad_csv_without_echoing_rows(self):
        self.snapshot.write_text('COPY public.users (user_id, email, user_type, user_avatar_id) FROM stdin;\n')
        with self.assertRaises(InputError) as error: reconcile(self.snapshot, self.csv)
        self.assertNotIn('example.test', str(error.exception))
        self.snapshot.write_text(SNAPSHOT.replace(r'\t', '\t'))
        self.csv.write_text('Name\nPRIVATE_SENTINEL\n')
        with self.assertRaises(InputError) as error: reconcile(self.snapshot, self.csv)
        self.assertNotIn('PRIVATE_SENTINEL', str(error.exception))

    def test_media_path_traversal_is_never_followed(self):
        self.snapshot.write_text(SNAPSHOT.replace(r'\t', '\t').replace('present.png', '../outside.png'))
        result = reconcile(self.snapshot, self.csv, self.media)
        self.assertEqual(result['avatars']['local_file_check']['unsafe_or_invalid_reference'], 1)

    def test_cli_output_contains_only_aggregate_data(self):
        completed = subprocess.run([sys.executable, '-B', str(Path(__file__).with_name('reconcile.py')), '--snapshot', str(self.snapshot), '--csv', str(self.csv)], capture_output=True, text=True, check=True)
        result = json.loads(completed.stdout)
        self.assertEqual(result['report_type'], 'local_read_only_dry_run')
        for secret in ['example.test', 'PASSWORD_SENTINEL', 'Synthetic, Person']:
            self.assertNotIn(secret, completed.stdout + completed.stderr)

    def test_copy_escapes(self):
        self.assertEqual(decode_copy(r'hello\tthere'), 'hello\tthere')
        self.assertEqual(decode_copy(r'Caf\303\251'), 'Café')
        self.assertEqual(decode_copy(r'back\\slash'), 'back\\slash')
        self.assertIsNone(decode_copy(r'\N'))
        with self.assertRaises(InputError): decode_copy('bad\\')

    def test_rejects_malformed_copy_without_reporting_payload(self):
        self.snapshot.write_text(SNAPSHOT.replace(r'\t', '\t').replace('one@example.test', 'one\tPRIVATE_SENTINEL'))
        with self.assertRaises(InputError) as error: reconcile(self.snapshot, self.csv)
        self.assertNotIn('PRIVATE_SENTINEL', str(error.exception))

if __name__ == '__main__': unittest.main()
