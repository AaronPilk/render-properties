"""Synthetic transaction races in a disposable socket-only PostgreSQL cluster."""
import json
from pathlib import Path
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[2]
ADMIN = 'f6000000-0000-4000-8000-000000000001'
MEMBER = 'f6000000-0000-4000-8000-000000000002'
BLOCKED = 'f6000000-0000-4000-8000-000000000003'
BANNED = 'f6000000-0000-4000-8000-000000000004'


def quoted(value):
    return "'" + value.replace("'", "''") + "'"


def context(user):
    return ("begin; set local role authenticated; "
            f"set local \"request.jwt.claim.sub\"={quoted(user)}; "
            "set local \"request.jwt.claims\"='{\"aal\":\"aal2\"}'; ")


def rpc(name, value):
    return f'select public.{name}({quoted(json.dumps(value))}::jsonb); '


with tempfile.TemporaryDirectory(prefix='render-marketplace-race-') as tmp:
    data = Path(tmp) / 'db'
    socket = Path(tmp) / 'sock'
    socket.mkdir(mode=0o700)
    psql = ['psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', str(socket), '-p', '57439', '-d', 'postgres']

    def command(args):
        return subprocess.run(args, check=True, text=True, capture_output=True)

    def sql(query):
        return command(psql + ['-c', query]).stdout.strip()

    def race(first_query, second_query, error_fragment):
        first = subprocess.Popen(psql + ['-c', first_query], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            for _ in range(100):
                if sql("select count(*) from pg_stat_activity where application_name='marketplace_race_first' and wait_event='PgSleep'") == '1':
                    break
                if first.poll() is not None:
                    raise RuntimeError('First synthetic transaction did not hold its lock: ' + first.communicate()[1])
                time.sleep(.03)
            else:
                raise RuntimeError('First synthetic transaction timed out acquiring its lock')
            started_at = time.monotonic()
            second = subprocess.run(psql + ['-c', second_query], text=True, capture_output=True, timeout=15)
            elapsed = time.monotonic() - started_at
            _, first_error = first.communicate(timeout=10)
            if first.returncode:
                raise RuntimeError('First synthetic transaction failed: ' + first_error)
            if second.returncode == 0 or error_fragment not in second.stderr:
                raise RuntimeError('Conflicting transaction was not rejected: ' + second.stderr)
            if elapsed < .2:
                raise RuntimeError('Conflicting transaction did not wait for its lock')
        finally:
            if first.poll() is None:
                first.terminate()
                first.communicate(timeout=5)

    started = False
    try:
        command(['initdb', '-D', str(data), '-A', 'trust', '--no-locale', '--encoding', 'UTF8'])
        command(['pg_ctl', '-D', str(data), '-l', str(Path(tmp) / 'postgres.log'), '-o', f"-F -c listen_addresses='' -k {socket} -p 57439", '-w', 'start'])
        started = True
        for path in [ROOT / 'supabase/tests/postgres_auth_stub.sql', ROOT / 'supabase/tests/admin_auth_stub.sql', *sorted((ROOT / 'supabase/migrations').glob('*.sql'))]:
            command(psql + ['-f', str(path)])
        sql(f"insert into auth.users(id,email) values ('{ADMIN}','admin@example.test'),('{MEMBER}','member@example.test'),('{BLOCKED}','blocked@example.test'),('{BANNED}','banned@example.test'); insert into public.user_roles(user_id,role) values('{ADMIN}','admin');")
        config = dict(code='SYNTH-RACE', name='Synthetic race market', boundaryReference='Synthetic boundary, not live', timeZone='America/New_York', active=True, changeReason='Synthetic race setup')
        created = json.loads(sql(context(ADMIN) + rpc('admin_save_marketplace_market', config) + 'commit;'))
        config.update(id=created['id'], expectedVersion=1, loPriceCents=5900)
        race(context(ADMIN) + "set local application_name='marketplace_race_first'; " + rpc('admin_save_marketplace_market', config) + 'select pg_sleep(2); commit;',
             context(ADMIN) + rpc('admin_save_marketplace_market', {**config, 'loPriceCents': 6900}) + 'commit;',
             'Market changed. Reload before saving.')
        if sql('select count(*) from public.marketplace_market_versions') != '2':
            raise RuntimeError('Stale concurrent market edit was committed')
        print('Concurrent market edits: one new immutable version; stale editor rejected.')
        declaration = dict(role='realtor', licenseNumber='SYNTH-LICENSE', licenseState='FL', marketIds=[created['id']], attested=True)
        race(context(MEMBER) + "set local application_name='marketplace_race_first'; " + rpc('save_marketplace_registration', declaration) + 'select pg_sleep(2); commit;',
             context(MEMBER) + rpc('save_marketplace_registration', declaration) + 'commit;',
             'Registration changed. Reload before saving.')
        if sql('select count(*) from public.marketplace_registration_versions') != '1':
            raise RuntimeError('Repeated concurrent declaration created duplicate history')
        print('Concurrent registrations: one declaration and professional role; stale duplicate rejected.')
        race(context(ADMIN) + f"set local application_name='marketplace_race_first'; select public.admin_set_marketplace_registration_block('{BLOCKED}',true,'Synthetic restriction race'); select pg_sleep(2); commit;",
             context(BLOCKED) + rpc('save_marketplace_registration', declaration) + 'commit;',
             'Registration is unavailable. Contact support.')
        if sql(f"select count(*) from public.user_roles where user_id='{BLOCKED}'") != '0':
            raise RuntimeError('Registration race bypassed administrative restriction')
        print('Concurrent restriction: blocked registration cannot obtain a professional role.')
        # Supabase Auth owns this column in the real stack; add it only to the
        # disposable stub so the post-lock ban check is exercised as well.
        sql('alter table auth.users add column banned_until timestamptz;')
        race(f"begin; set local application_name='marketplace_race_first'; update auth.users set banned_until=now()+interval '1 hour' where id='{BANNED}'; select pg_sleep(2); commit;",
             context(BANNED) + rpc('save_marketplace_registration', declaration) + 'commit;',
             'Account unavailable')
        if sql(f"select count(*) from public.user_roles where user_id='{BANNED}'") != '0':
            raise RuntimeError('Registration race bypassed an Auth ban')
        print('Concurrent Auth ban: post-lock check rejects the newly banned account.')
    finally:
        if started:
            command(['pg_ctl', '-D', str(data), '-m', 'immediate', '-w', 'stop'])
