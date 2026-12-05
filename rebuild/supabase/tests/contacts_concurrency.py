"""Synthetic, socket-only PostgreSQL concurrency checks; no hosted services."""
import json
import subprocess
import tempfile
import time
from pathlib import Path

root = Path(__file__).resolve().parents[2]
owner = 'c9000000-0000-4000-8000-000000000001'
recipient = 'c9000000-0000-4000-8000-000000000002'
contact = 'c9000000-0000-4000-8000-000000000003'

with tempfile.TemporaryDirectory(prefix='render-contacts-test-') as tmp:
    data = Path(tmp) / 'db'
    socket = Path(tmp) / 'sock'
    socket.mkdir(mode=0o700)
    psql = ['psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-h', str(socket), '-p', '57439', '-d', 'postgres']

    def command(args):
        return subprocess.run(args, check=True, text=True, capture_output=True)

    def sql(query):
        return command(psql + ['-c', query]).stdout.strip()

    def authenticated(user):
        return f'''begin; set local role authenticated;
          set local "request.jwt.claim.sub"='{user}';
          set local "request.jwt.claims"='{{"aal":"aal2"}}'; '''

    def overlap(first_query, second_query, expected_error):
        # Observe the first transaction holding its lock before starting the
        # second. A sequential replay test would not prove serialization.
        first = subprocess.Popen(psql + ['-c', first_query], text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        try:
            for _ in range(100):
                if sql("select count(*) from pg_stat_activity where application_name='contacts_first' and wait_event='PgSleep'") == '1':
                    break
                if first.poll() is not None:
                    raise RuntimeError('First contact transaction failed before acquiring its lock.')
                time.sleep(.05)
            else:
                raise RuntimeError('First contact transaction did not reach its held-lock state.')
            start = time.monotonic()
            second = subprocess.run(psql + ['-c', second_query], text=True, capture_output=True, timeout=10)
            waited = time.monotonic() - start
            first.communicate(timeout=10)
            if first.returncode:
                raise RuntimeError('First contact transaction did not commit.')
            if second.returncode == 0 or expected_error not in second.stderr:
                raise RuntimeError('Concurrent operation did not fail with the expected guard.')
            if waited < .3:
                raise RuntimeError('Concurrent operation did not wait for the first transaction.')
        finally:
            if first.poll() is None:
                first.kill()
                first.communicate()

    started = False
    try:
        command(['initdb', '-D', str(data), '-A', 'trust', '--no-locale', '--encoding', 'UTF8'])
        command(['pg_ctl', '-D', str(data), '-l', str(Path(tmp) / 'postgres.log'), '-o', f"-F -c listen_addresses='' -k {socket} -p 57439", '-w', 'start'])
        started = True
        for path in [root / 'supabase/tests/postgres_auth_stub.sql', root / 'supabase/tests/admin_auth_stub.sql', *sorted((root / 'supabase/migrations').glob('*.sql'))]:
            command(psql + ['-f', str(path)])
        sql(f'''insert into auth.users(id,email,email_confirmed_at) values
          ('{owner}','lender-concurrency@example.test',now()),
          ('{recipient}','realtor-concurrency@example.test',now());
          insert into public.user_roles(user_id,role) values ('{owner}','lender'),('{recipient}','realtor');
          insert into public.member_contacts(id,owner_id,name,email,source)
          values ('{contact}','{owner}','Synthetic contact','realtor-concurrency@example.test','manual');''')
        invitation = json.loads(sql(authenticated(owner) + f"select public.create_contact_invitation('{contact}'); commit;"))
        token = invitation['token']
        if len(token) != 64 or not all(character in '0123456789abcdef' for character in token):
            raise RuntimeError('Invalid synthetic token.')
        accept = f"select public.accept_contact_invitation('{token}'); "
        overlap(
            authenticated(recipient) + "set local application_name='contacts_first'; " + accept + 'select pg_sleep(3); commit;',
            authenticated(recipient) + accept + 'commit;',
            'Invitation unavailable',
        )
        if sql("select count(*) from public.matches where status='accepted'") != '1':
            raise RuntimeError('Concurrent acceptance created the wrong number of connections.')
        if sql('select count(*) from render_contacts_private.invitations where used_at is not null') != '1':
            raise RuntimeError('Concurrent acceptance did not consume exactly one invitation.')
        print('Concurrent invitation acceptance: one connection committed; replay waited and was rejected.')

        # Initial invitation consumed one slot. Bring the synthetic issuer to
        # 99, then race two attempts for its last remaining daily slot.
        sql(f"insert into render_contacts_private.invitation_issuances(owner_id) select '{owner}'::uuid from generate_series(1,98);")
        create = f"select public.create_contact_invitation('{contact}'); "
        overlap(
            authenticated(owner) + "set local application_name='contacts_first'; " + create + 'select pg_sleep(3); commit;',
            authenticated(owner) + create + 'commit;',
            'Daily invitation limit reached',
        )
        if sql('select count(*) from render_contacts_private.invitation_issuances') != '100':
            raise RuntimeError('Concurrent preparation exceeded the daily issuance limit.')
        if sql('select count(*) from render_contacts_private.invitations where used_at is null and revoked_at is null') != '1':
            raise RuntimeError('Concurrent preparation created an unexpected active link.')
        print('Concurrent invitation quota: the 100th issuance committed; the 101st waited and was rejected.')
    finally:
        if started:
            command(['pg_ctl', '-D', str(data), '-m', 'immediate', '-w', 'stop'])
