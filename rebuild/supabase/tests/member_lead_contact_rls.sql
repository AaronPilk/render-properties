-- Synthetic members and inquiries; no messages are sent. All changes roll back.
begin;
insert into auth.users(id,email) values
 ('c0000000-0000-4000-8000-000000000001','lender@example.test'),
 ('c0000000-0000-4000-8000-000000000002','realtor@example.test'),
 ('c0000000-0000-4000-8000-000000000003','admin@example.test'),
 ('c0000000-0000-4000-8000-000000000004','unassigned@example.test');
insert into public.user_roles(user_id,role) values
 ('c0000000-0000-4000-8000-000000000001','lender'),
 ('c0000000-0000-4000-8000-000000000002','realtor'),
 ('c0000000-0000-4000-8000-000000000003','admin');
insert into public.leads(id,lead_type) values
 ('d0000000-0000-4000-8000-000000000001','buyer'),
 ('d0000000-0000-4000-8000-000000000002','seller'),
 ('d0000000-0000-4000-8000-000000000003','refinance');
insert into public.consumer_inquiries(id,kind,contact_name,contact_email,contact_phone,consent_version) values
 ('e0000000-0000-4000-8000-000000000001','buyer','First Buyer','first@example.test','555-123-4567','inquiry-contact-v1'),
 ('e0000000-0000-4000-8000-000000000002','seller','Other Seller','second@example.test',null,'inquiry-contact-v1');
insert into public.inquiry_lead_conversions(inquiry_id,lead_id) values
 ('e0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000001'),
 ('e0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-000000000002');
insert into public.lead_access(lead_id,user_id) values
 ('d0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001'),
 ('d0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000001'),
 ('d0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000004');
set local role authenticated;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000001')) then raise exception 'contact shared without explicit sharing consent'; end if;
 if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000002')) then raise exception 'other inquiry contact visible'; end if;
 if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000003')) then raise exception 'unconverted contact fabricated'; end if;
 begin perform * from public.consumer_inquiries; raise exception 'direct inquiry read succeeded'; exception when insufficient_privilege then null; end;
 begin perform * from public.inquiry_lead_conversions; raise exception 'direct conversion read succeeded'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$ begin if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000001')) then raise exception 'unassigned user saw contact'; end if; end $$;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000003',true);
do $$ begin if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000001')) then raise exception 'admin without professional grant used member RPC'; end if; end $$;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000004',true);
do $$ begin if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000001')) then raise exception 'grant without current role exposed contact'; end if; end $$;
reset role;
update public.lead_access set revoked_at=now() where lead_id='d0000000-0000-4000-8000-000000000001' and user_id='c0000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000001',true);
do $$ begin if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000001')) then raise exception 'revoked grant exposed contact'; end if; end $$;
reset role;
update public.lead_access set revoked_at=null where lead_id='d0000000-0000-4000-8000-000000000001' and user_id='c0000000-0000-4000-8000-000000000001';
delete from public.user_roles where user_id='c0000000-0000-4000-8000-000000000001' and role='lender';
set local role authenticated;
select set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000001',true);
do $$ begin if exists(select 1 from public.member_lead_contact('d0000000-0000-4000-8000-000000000001')) then raise exception 'removed role exposed contact'; end if; end $$;
select set_config('request.jwt.claim.sub','',true);
do $$ begin begin perform * from public.member_lead_contact('d0000000-0000-4000-8000-000000000001'); raise exception 'missing identity accepted'; exception when insufficient_privilege then null; end; end $$;
reset role;
set local role anon;
do $$ begin begin perform * from public.member_lead_contact('d0000000-0000-4000-8000-000000000001'); raise exception 'anonymous contact exposed'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
 if has_schema_privilege('anon','render_member_contact_private','usage') then raise exception 'anonymous private schema usage'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='member_lead_contact' and p.prosecdef) then raise exception 'public security definer'; end if;
end $$;
rollback;
