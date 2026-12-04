import type { SupabaseClient } from '@supabase/supabase-js'
export type ContactPermission = { professional_id: string; display_name: string; allowed: boolean; evidence: string; reviewed_at: string }
export async function loadPermissions(client: SupabaseClient, lead: string): Promise<ContactPermission[]> {
 const { data,error } = await client.rpc('admin_contact_permissions',{ p_lead:lead })
 if(error || !Array.isArray(data) || !data.every(row=>typeof row.professional_id==='string' && typeof row.display_name==='string' && typeof row.allowed==='boolean' && typeof row.evidence==='string' && typeof row.reviewed_at==='string')) throw new Error('Permissions unavailable')
 return data
}
export async function setPermission(client: SupabaseClient, lead: string, professional: string, allowed: boolean, evidence: string) {
 if(!lead || !professional || evidence.trim().length<10 || evidence.length>1000) throw new Error('Permission evidence required')
 const { error } = await client.rpc('admin_set_contact_permission',{p_lead:lead,p_professional:professional,p_allowed:allowed,p_evidence:evidence.trim()})
 if(error) throw new Error('Permission update failed')
}
