-- Synthetic-only checks; run after migration in a disposable database, never production.
begin;
do $$
begin
  if has_table_privilege('anon', 'public.consumer_inquiries', 'select') or
     has_table_privilege('authenticated', 'public.consumer_inquiries', 'insert') or
     has_function_privilege('anon', 'public.submit_consumer_inquiry(uuid,text,text,text,text,text,text,text,text)', 'execute') or
     has_function_privilege('authenticated', 'public.submit_consumer_inquiry(uuid,text,text,text,text,text,text,text,text)', 'execute')
  then raise exception 'public roles have unexpected inquiry permissions'; end if;
end;
$$;
set local role service_role;
select public.submit_consumer_inquiry('5fb6a631-07a4-4325-a61d-15c645528bd2','buyer','Test Person','test@example.test',null,'Charlotte','NC','28202','inquiry-contact-v1');
select public.submit_consumer_inquiry('5fb6a631-07a4-4325-a61d-15c645528bd2','buyer','Test Person','test@example.test',null,'Charlotte','NC','28202','inquiry-contact-v1');
do $$
begin
  if (select count(*) from public.consumer_inquiries) <> 1 then raise exception 'retry created duplicate'; end if;
  begin
    perform public.submit_consumer_inquiry('5fb6a631-07a4-4325-a61d-15c645528bd2','buyer','Different Test','test@example.test',null,'Charlotte','NC','28202','inquiry-contact-v1');
    raise exception 'different data with same id was accepted';
  exception when unique_violation then null; end;
end;
$$;
rollback;
