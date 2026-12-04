import os, subprocess, tempfile, time, re
from pathlib import Path
root=Path(__file__).resolve().parents[2]
with tempfile.TemporaryDirectory(prefix='render-inquiry-check-') as tmp:
    data=Path(tmp)/'db'; sock=Path(tmp)/'sock'; sock.mkdir(mode=0o700)
    env={**os.environ,'PGHOST':str(sock),'PGPORT':'57423','PGDATABASE':'postgres'}
    def command(args, **kwargs):
        try: return subprocess.run(args,env=env,check=True,text=True,capture_output=True,**kwargs)
        except subprocess.CalledProcessError as e: print(e.stderr); raise
    def sql(query): return command(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',query]).stdout.strip()
    started=False
    try:
        command(['initdb','-D',str(data),'-A','trust','--no-locale','--encoding','UTF8'])
        command(['pg_ctl','-D',str(data),'-l',str(Path(tmp)/'postgres.log'),'-o',f"-F -c listen_addresses='' -k {sock} -p 57423",'-w','start'])
        started=True
        for pattern in ['tests/postgres_auth_stub.sql','tests/admin_auth_stub.sql','migrations/*secure_workspace_foundation.sql','migrations/*public_inquiry_intake.sql','migrations/*admin_inquiry_conversion.sql','tests/admin_inquiry_conversion.sql']:
            matches=list((root/'supabase').glob(pattern))
            if len(matches)!=1: raise RuntimeError('Required migration or test not found uniquely.')
            command(['psql','-X','-q','-v','ON_ERROR_STOP=1','-f',str(matches[0])])
        print('Authorization and idempotency SQL fixture passed.')
        sql("insert into auth.users(id,email) values ('96000000-0000-4000-8000-000000000001','synthetic-admin@example.test'); insert into public.user_roles(user_id,role) values ('96000000-0000-4000-8000-000000000001','admin'); insert into public.consumer_inquiries(id,kind,contact_name,contact_email,consent_version) values ('97000000-0000-4000-8000-000000000001','buyer','Synthetic','synthetic@example.test','inquiry-contact-v1');")
        initial="BEGIN; SET LOCAL ROLE authenticated; SET LOCAL \"request.jwt.claim.sub\" = '96000000-0000-4000-8000-000000000001'; SET LOCAL \"request.jwt.claims\" = '{\"aal\":\"aal2\"}'; SELECT public.admin_convert_inquiry('97000000-0000-4000-8000-000000000001');"
        firstenv={**env,'PGAPPNAME':'render_inquiry_concurrency_first'}
        first=subprocess.Popen(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',initial+' SELECT pg_sleep(4); COMMIT;'],env=firstenv,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        for _ in range(100):
            waiting=sql("select count(*) from pg_stat_activity where application_name='render_inquiry_concurrency_first' and wait_event='PgSleep'")
            if waiting=='1': break
            if first.poll() is not None: raise RuntimeError('First test session exited before lock could be tested.')
            time.sleep(.05)
        else: raise RuntimeError('First test session did not reach its sleep while holding the lock.')
        start=time.monotonic()
        second=command(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-c',initial+' COMMIT;'])
        waited=time.monotonic()-start
        firstout,firsterr=first.communicate(timeout=10)
        if first.returncode: raise RuntimeError('First test session failed.')
        ids1=re.findall(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',firstout,re.I)
        ids2=re.findall(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',second.stdout,re.I)
        if len(ids1)!=1 or ids1!=ids2: raise RuntimeError('Concurrent sessions did not return the same lead.')
        if waited<0.3: raise RuntimeError('Second session did not wait for the held inquiry lock.')
        totals=sql("select (select count(*) from public.leads)::text || ',' || (select count(*) from public.inquiry_lead_conversions)::text || ',' || (select count(*) from public.lead_access)::text")
        if totals!='1,1,0': raise RuntimeError('Concurrent conversion produced incorrect lead, audit, or access counts.')
        print('Two overlapping sessions returned the same lead; one lead, one audit mapping, zero access grants.')
    finally:
        if started: command(['pg_ctl','-D',str(data),'-m','immediate','-w','stop'])
