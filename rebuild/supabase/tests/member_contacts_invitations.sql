begin;
-- Synthetic fixtures use the same explicit Auth fields locally and on Supabase.
insert into auth.users(id,email,email_confirmed_at) values
 ('c1000000-0000-4000-8000-000000000001','lender@example.test',now()),
 ('c1000000-0000-4000-8000-000000000002','realtor@example.test',now()),
 ('c1000000-0000-4000-8000-000000000003','other@example.test',now()),
 ('c1000000-0000-4000-8000-000000000004','vendor@example.test',now()),
 ('c1000000-0000-4000-8000-000000000005','unconfirmed@example.test',null),
 ('c1000000-0000-4000-8000-000000000006','other-lender@example.test',now());
insert into public.user_roles(user_id,role) select id,case right(id::text,1) when '1' then 'lender' when '4' then 'vendor' when '6' then 'lender' else 'realtor' end from auth.users where id::text like 'c1000000%';
insert into public.profiles(user_id,display_name) values('c1000000-0000-4000-8000-000000000001','Inviting Lender');
set local role authenticated;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; person uuid; invitation jsonb; begin
 result:=public.import_member_contacts('[{"name":" Sample Realtor ","email":" REALTOR@EXAMPLE.TEST ","phone":"+1 (704) 555-0110","owner_id":"c1000000-0000-4000-8000-000000000003"},{"name":"Phone Contact","phone":"704-555-0111"},{"name":"Unconfirmed Contact","email":"unconfirmed@example.test"}]','manual');
 if (result->>'added')::int<>3 then raise exception 'initial contact import failed'; end if;
 if exists(select 1 from public.member_contacts where owner_id<>auth.uid()) then raise exception 'owner spoof succeeded'; end if;
 if (public.import_member_contacts('[{"name":"Duplicate Email","email":"realtor@example.test"},{"name":"Duplicate Phone","phone":"7045550111"}]','csv')->>'skipped')::int<>2 then raise exception 'dedup failed'; end if;
 if (public.list_member_contacts('SAMPLE')->>'total')::int<>1 then raise exception 'name search failed'; end if;
 if (public.list_member_contacts('',2,2)->>'total')::int<>3 or jsonb_array_length(public.list_member_contacts('',2,2)->'items')<>1 then raise exception 'contact pagination failed'; end if;
 if (public.list_member_contacts('%')->>'total')::int<>0 then raise exception 'literal search failed'; end if;
 begin perform public.import_member_contacts('[]','csv'); raise exception 'empty batch accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.import_member_contacts('[{"name":"Bad","email":"not-email"}]','manual'); raise exception 'invalid email accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.import_member_contacts('[{"name":"Bad","phone":"12"}]','manual'); raise exception 'invalid phone accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.import_member_contacts('[{"name":"Bad","email":123}]','manual'); raise exception 'non-string accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.import_member_contacts((select jsonb_agg(jsonb_build_object('name','Person','email',n||'@example.test')) from generate_series(1,101)n),'csv'); raise exception 'unbounded batch accepted'; exception when invalid_parameter_value then null; end;
 begin insert into public.member_contacts(owner_id,name,email,source) values(auth.uid(),'Bypass','bypass@example.test','manual'); raise exception 'direct write bypass'; exception when insufficient_privilege then null; end;
 select id into person from public.member_contacts where email='realtor@example.test';
 perform set_config('test.contact',person::text,true);
 invitation:=public.create_contact_invitation(person);
 perform set_config('test.old_token',invitation->>'token',true);
 invitation:=public.create_contact_invitation(person);
 perform set_config('test.email_token',invitation->>'token',true);
 perform set_config('test.email_invite',invitation->>'id',true);
 if invitation->>'kind'<>'email_verified' or length(invitation->>'token')<>64 then raise exception 'email token invalid'; end if;
 if public.list_contact_invitations()::text like '%'||(invitation->>'token')||'%' then raise exception 'raw token listed'; end if;
 select id into person from public.member_contacts where email is null;
 invitation:=public.create_contact_invitation(person);
 perform set_config('test.phone_token',invitation->>'token',true);
 perform set_config('test.phone_contact',person::text,true);
 select id into person from public.member_contacts where email='unconfirmed@example.test';
 invitation:=public.create_contact_invitation(person);
 perform set_config('test.unconfirmed_token',invitation->>'token',true);
 begin perform * from render_contacts_private.invitations; raise exception 'private token hash accessible'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.member_contacts)<>0 or (public.list_member_contacts()->>'total')::int<>0 then raise exception 'cross-owner contacts disclosed'; end if;
 if public.delete_member_contacts(array[current_setting('test.contact')::uuid])<>0 then raise exception 'cross-owner deletion'; end if;
 begin perform public.create_contact_invitation(current_setting('test.contact')::uuid); raise exception 'cross-owner invite'; exception when insufficient_privilege then null; end;
 if public.inspect_contact_invitation(current_setting('test.email_token')) is not null then raise exception 'wrong email inspected invitation'; end if;
 begin perform public.accept_contact_invitation(current_setting('test.email_token')); raise exception 'wrong email accepted'; exception when insufficient_privilege then null; end;
 if public.inspect_contact_invitation(current_setting('test.phone_token'))->>'kind'<>'share_link' then raise exception 'phone invite missing'; end if;
 if public.accept_contact_invitation(current_setting('test.phone_token'))->>'status'<>'pending' then raise exception 'phone bearer auto-approved'; end if;
 if exists(select 1 from public.matches where status='accepted') then raise exception 'phone link created approved match'; end if;
 begin perform public.accept_contact_invitation(current_setting('test.phone_token')); raise exception 'phone replay accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000005',true);
do $$ begin
 if public.inspect_contact_invitation(current_setting('test.unconfirmed_token')) is not null then raise exception 'unconfirmed email inspected'; end if;
 begin perform public.accept_contact_invitation(current_setting('test.unconfirmed_token')); raise exception 'unconfirmed email accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000002',true);
do $$ declare result jsonb; begin
 if public.inspect_contact_invitation(current_setting('test.old_token')) is not null then raise exception 'regenerated old link valid'; end if;
 if public.inspect_contact_invitation(current_setting('test.email_token'))->>'inviter_name'<>'Inviting Lender' then raise exception 'verified recipient preview failed'; end if;
 result:=public.accept_contact_invitation(current_setting('test.email_token'));
 if result->>'status'<>'accepted' then raise exception 'email explicit acceptance failed'; end if;
 if not exists(select 1 from public.matches where id=(result->>'match_id')::uuid and status='accepted' and recipient_id=auth.uid()) then raise exception 'accepted pair incorrect'; end if;
 begin perform public.accept_contact_invitation(current_setting('test.email_token')); raise exception 'email replay accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000004',true);
select public.import_member_contacts('[{"name":"Vendor Test Contact","email":"realtor@example.test"}]','manual');
do $$ declare person uuid; begin
 select id into person from public.member_contacts limit 1;
 begin perform public.create_contact_invitation(person); raise exception 'vendor invite allowed'; exception when insufficient_privilege then null; end;
end $$;
-- Revoke/delete/expiration and current-role/MFA boundaries.
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
do $$ declare inv jsonb; begin
 inv:=public.create_contact_invitation(current_setting('test.phone_contact')::uuid);
 perform set_config('test.revoked',inv->>'token',true);
 perform public.revoke_contact_invitation((inv->>'id')::uuid);
 inv:=public.create_contact_invitation(current_setting('test.phone_contact')::uuid);
 perform set_config('test.deleted',inv->>'token',true);
 perform public.delete_member_contacts(array[current_setting('test.phone_contact')::uuid]);
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000003',true);
do $$ begin
 if public.inspect_contact_invitation(current_setting('test.revoked')) is not null or public.inspect_contact_invitation(current_setting('test.deleted')) is not null then raise exception 'revoked/deleted link survived'; end if;
 begin perform public.accept_contact_invitation(current_setting('test.revoked')); raise exception 'revoked accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update render_contacts_private.invitations set expires_at=now()-interval '1 minute' where token_hash=encode(sha256(convert_to(current_setting('test.unconfirmed_token'),'UTF8')),'hex');
update auth.users set email_confirmed_at=now() where id='c1000000-0000-4000-8000-000000000005';
delete from public.user_roles where user_id='c1000000-0000-4000-8000-000000000004';
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
values('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','totp','verified',now(),now());
set local role authenticated;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000005',true);
do $$ begin
 if public.inspect_contact_invitation(current_setting('test.unconfirmed_token')) is not null then raise exception 'expired link inspected'; end if;
 begin perform public.accept_contact_invitation(current_setting('test.unconfirmed_token')); raise exception 'expired link accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000004',true);
do $$ begin
 if (select count(*) from public.member_contacts)<>0 then raise exception 'revoked role direct contacts access'; end if;
 begin perform public.list_member_contacts(); raise exception 'revoked role RPC access'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if (select count(*) from public.member_contacts)<>0 then raise exception 'MFA direct read bypass'; end if;
 begin perform public.list_member_contacts(); raise exception 'MFA RPC bypass'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin if (public.list_member_contacts()->>'total')::int<>2 then raise exception 'verified MFA access failed'; end if; end $$;
reset role;
set local role anon;
do $$ begin
 begin perform * from public.member_contacts; raise exception 'anonymous contact access'; exception when insufficient_privilege then null; end;
 begin perform public.inspect_contact_invitation(current_setting('test.email_token')); raise exception 'anonymous invite access'; exception when insufficient_privilege then null; end;
end $$;
rollback;
