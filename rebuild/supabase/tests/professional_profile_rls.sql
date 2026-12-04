-- Synthetic users only. Run against a disposable local database; all changes roll back.
begin;
insert into auth.users(id,email) values ('80000000-0000-4000-8000-000000000001','one@example.test'),('80000000-0000-4000-8000-000000000002','two@example.test');
insert into public.profiles(user_id,display_name) values ('80000000-0000-4000-8000-000000000002','Other');
set local role authenticated;
select set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000001',true);
insert into public.profiles(user_id,first_name,last_name,company_name,city,state_code,postal_code,business_website,license_identifier,business_phone)
 values(auth.uid(),'Alex','Example','Example Brokerage','Charlotte','NC','28202','https://example.test/about','TEST-123','+1 (704) 555-0100');
do $$ begin
 if not exists(select 1 from public.profiles where user_id=auth.uid() and company_name='Example Brokerage' and state_code='NC') then raise exception 'self profile create failed'; end if;
 update public.profiles set company_name='New Brokerage',postal_code='28202-1234' where user_id=auth.uid();
 if not found then raise exception 'self profile update failed'; end if;
 update public.profiles set company_name='Unauthorized' where user_id='80000000-0000-4000-8000-000000000002';
 if found then raise exception 'cross-user update succeeded'; end if;
 begin update public.profiles set user_id='80000000-0000-4000-8000-000000000002' where user_id=auth.uid(); raise exception 'ownership update succeeded'; exception when insufficient_privilege then null; end;
 begin update public.profiles set state_code='North Carolina' where user_id=auth.uid(); raise exception 'invalid state accepted'; exception when check_violation then null; end;
 begin update public.profiles set postal_code='2820X' where user_id=auth.uid(); raise exception 'invalid ZIP accepted'; exception when check_violation then null; end;
 begin update public.profiles set business_website='javascript:alert(1)' where user_id=auth.uid(); raise exception 'invalid website accepted'; exception when check_violation then null; end;
 begin update public.profiles set business_website='https://user:pass@example.test/' where user_id=auth.uid(); raise exception 'credential website accepted'; exception when check_violation then null; end;
 begin update public.profiles set business_website='https://#not-a-host' where user_id=auth.uid(); raise exception 'website without host accepted'; exception when check_violation then null; end;
 begin update public.profiles set business_phone='123' where user_id=auth.uid(); raise exception 'invalid phone accepted'; exception when check_violation then null; end;
 begin update public.profiles set company_name=repeat('a',161) where user_id=auth.uid(); raise exception 'oversized company accepted'; exception when check_violation then null; end;
 begin update public.profiles set license_identifier=E'bad\nvalue' where user_id=auth.uid(); raise exception 'control characters accepted'; exception when check_violation then null; end;
 begin update public.profiles set avatar_path='forged.jpg' where user_id=auth.uid(); raise exception 'avatar authorization changed'; exception when insufficient_privilege then null; end;
 update public.profiles set company_name=null,city=null,state_code=null,postal_code=null,business_website=null,license_identifier=null,business_phone=null where user_id=auth.uid();
 if not found then raise exception 'clearing optional fields failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.profiles)<>1 then raise exception 'cross-user profile read succeeded'; end if;
 begin insert into public.profiles(user_id,city) values('80000000-0000-4000-8000-000000000001','Other City'); raise exception 'cross-user insert succeeded'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin begin perform * from public.profiles; raise exception 'anonymous profile read succeeded'; exception when insufficient_privilege then null; end; end $$;
rollback;
