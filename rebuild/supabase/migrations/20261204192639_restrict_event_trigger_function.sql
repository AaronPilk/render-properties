-- Some projects install this event trigger to enable RLS for new tables. It
-- must not be exposed as an RPC; local stacks may not have the trigger.
do $$
begin
  if pg_catalog.to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
