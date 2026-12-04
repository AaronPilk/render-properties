"""Disposable, socket-only PostgreSQL test. No hosted database or real data."""
import subprocess, tempfile, time
from pathlib import Path

root = Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix='render-territory-test-') as tmp:
    data = Path(tmp) / 'db'
    socket = Path(tmp) / 'sock'
    socket.mkdir(mode=0o700)
    psql = ['psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', str(socket), '-p', '57435', '-d', 'postgres']
    def command(args):
        return subprocess.run(args, check=True, text=True, capture_output=True)
    def sql(query):
        return command(psql + ['-c', query]).stdout.strip()
    started = False
    try:
        command(['initdb', '-D', str(data), '-A', 'trust', '--no-locale', '--encoding', 'UTF8'])
        command(['pg_ctl', '-D', str(data), '-l', str(Path(tmp)/'postgres.log'), '-o', f"-F -c listen_addresses='' -k {socket} -p 57435", '-w', 'start'])
        started = True
        for path in [root/'supabase/tests/postgres_auth_stub.sql', root/'supabase/tests/admin_auth_stub.sql', *sorted((root/'supabase/migrations').glob('*.sql'))]:
            command(psql + ['-f', str(path)])
        sql("""insert into auth.users(id,email) values
            ('e1000000-0000-4000-8000-000000000001','test-admin@example.test'),
            ('e1000000-0000-4000-8000-000000000002','test-lender-a@example.test'),
            ('e1000000-0000-4000-8000-000000000003','test-lender-b@example.test');
            insert into public.user_roles(user_id,role) values
            ('e1000000-0000-4000-8000-000000000001','admin'),
            ('e1000000-0000-4000-8000-000000000002','lender'),
            ('e1000000-0000-4000-8000-000000000003','lender');
            insert into public.territories(id,postal_code,name,exclusive) values
            ('e2000000-0000-4000-8000-000000000001','00001','Synthetic',true);""")
        prefix = """begin; set local role authenticated;
            set local "request.jwt.claim.sub"='e1000000-0000-4000-8000-000000000001';
            set local "request.jwt.claims"='{"aal":"aal2"}'; """
        first_sql = prefix + """set local application_name='territory_test_first';
            select public.admin_grant_territory('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000002','2030-01-01T00:00:00Z','2031-01-01T00:00:00Z');
            select pg_sleep(3); commit;"""
        first = subprocess.Popen(psql + ['-c', first_sql], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        for _ in range(100):
            if sql("select count(*) from pg_stat_activity where application_name='territory_test_first' and wait_event='PgSleep'") == '1':
                break
            if first.poll() is not None: raise RuntimeError('First grant failed before holding the exclusion lock.')
            time.sleep(.05)
        else: raise RuntimeError('First grant did not acquire its lock.')
        second_sql = prefix + """select public.admin_grant_territory('e2000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000003','2030-06-01T00:00:00Z','2031-06-01T00:00:00Z'); commit;"""
        start = time.monotonic()
        second = subprocess.run(psql + ['-c', second_sql], text=True, capture_output=True)
        waited = time.monotonic() - start
        _, first_err = first.communicate(timeout=10)
        if first.returncode: raise RuntimeError('First grant failed: ' + first_err)
        if second.returncode == 0 or 'conflicting key value violates exclusion constraint' not in second.stderr: raise RuntimeError('Concurrent overlap was not denied by the exclusion constraint.')
        if waited < .3: raise RuntimeError('Concurrent conflict did not wait for the original transaction.')
        if sql('select count(*) from public.territory_grants') != '1': raise RuntimeError('Incorrect number of grants after concurrent conflict.')
        print('Concurrent exclusive overlap: one grant committed, one rejected by the database constraint.')
    finally:
        if started: command(['pg_ctl', '-D', str(data), '-m', 'immediate', '-w', 'stop'])
