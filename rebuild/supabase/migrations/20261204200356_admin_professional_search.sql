-- Bounded admin-only lookup for selecting a current lender or realtor.
-- Literal substring matching: wildcard characters have no special meaning.
create function render_lead_admin_private.search_professionals(p_query text,p_role text)
returns table(user_id uuid,display_name text,email text,roles text[])
language plpgsql stable security definer set search_path = '' as $$
declare term text:=trim(p_query);
begin
 perform render_lead_admin_private.require_admin();
 if not render_security_private.assurance_satisfied() then raise exception 'Admin verification required' using errcode='42501'; end if;
 if term is null or char_length(term) not between 2 and 100 or term ~ '[[:cntrl:]]'
    or (p_role is not null and p_role not in ('lender','realtor')) then
  raise exception 'Invalid search' using errcode='22023';
 end if;
 return query
 select r.user_id,coalesce(nullif(trim(p.display_name),''),'Render member'),u.email::text,array_agg(r.role order by r.role)
 from public.user_roles r join auth.users u on u.id=r.user_id left join public.profiles p on p.user_id=r.user_id
 where r.role in ('lender','realtor')
   and (p_role is null or exists(select 1 from public.user_roles eligible where eligible.user_id=r.user_id and eligible.role=p_role))
   and (strpos(lower(coalesce(p.display_name,'')),lower(term))>0 or strpos(lower(coalesce(u.email::text,'')),lower(term))>0)
 group by r.user_id,p.display_name,u.email
 order by 2,1 limit 50;
end $$;
create function public.admin_search_professionals(p_query text,p_role text default null)
returns table(user_id uuid,display_name text,email text,roles text[])
language sql stable security invoker set search_path = '' as $$
 select * from render_lead_admin_private.search_professionals(p_query,p_role)
$$;
revoke all on function render_lead_admin_private.search_professionals(text,text), public.admin_search_professionals(text,text) from public,anon,authenticated,service_role;
grant execute on function render_lead_admin_private.search_professionals(text,text), public.admin_search_professionals(text,text) to authenticated;
