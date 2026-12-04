import { readFileSync, writeFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
// Run from rebuild/: node tools/hosted-smoke.mjs --execute [--expect-mfa-enforcement]
// This writes synthetic profiles, matching preferences, and test messages.
if (!process.argv.includes('--execute')) throw Error('Pass --execute to confirm synthetic development writes')
const path='../docs/private/development-test-accounts.json', fixture=JSON.parse(readFileSync(path,'utf8'))
const env=Object.fromEntries(readFileSync('.env.local','utf8').split('\n').filter(l=>l.includes('=')).map(l=>{const n=l.indexOf('=');return [l.slice(0,n),l.slice(n+1).replace(/^"|"$/g,'')]}))
if(fixture.project!=='xdunqjoddcoygamyuhbt'||env.VITE_SUPABASE_URL!=='https://xdunqjoddcoygamyuhbt.supabase.co'||fixture.users.some(u=>!/^render-e2e-[a-f0-9]+-(admin|lender|realtor|vendor)@example\.com$/.test(u.email)))throw Error('Fixture guard failed')
class TestFailure extends Error {}
const fail=(name,error)=>{const code=typeof error?.code==='string' && /^[A-Za-z0-9_]{1,48}$/.test(error.code) ? error.code : 'unexpected response';throw new TestFailure(name+': '+code)}
const ok=(name)=>console.log('PASS',name)
const clients={}
const failures=[]
try {
for(const u of fixture.users){
 const client=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
 clients[u.role]={client,id:u.id}
 const {data,error}=await client.auth.signInWithPassword({email:u.email,password:u.password})
 if(error||data.user?.id!==u.id) fail(u.role+' sign-in',error);ok(u.role+' sign-in')
}
const {client:lender,id:lenderId}=clients.lender,{client:realtor,id:realtorId}=clients.realtor,{client:vendor,id:vendorId}=clients.vendor,{client:admin}=clients.admin
for(const {client,id} of Object.values(clients)){
 if(id===clients.admin.id) continue // The admin's AAL1 session is intentionally denied when MFA is enforced.
 let result=await client.from('profiles').update({display_name:'Synthetic Render Test'}).eq('user_id',id).select('user_id').maybeSingle()
 if(result.error)fail('profile update',result.error)
 if(!result.data){result=await client.from('profiles').insert({user_id:id,display_name:'Synthetic Render Test'});if(result.error)fail('profile create',result.error)}
}
let r=await lender.from('profiles').select('user_id').eq('user_id',realtorId)
if(r.error||r.data.length!==0)fail('profile isolation',r.error);ok('profiles restricted to their owner')
r=await vendor.from('user_roles').insert({user_id:vendorId,role:'admin'})
if(!r.error)fail('role escalation rejected');ok('self-granted admin denied')
r=await admin.rpc('admin_dashboard')
if(!r.error)fail('admin requires MFA');ok('admin without MFA denied')
r=await realtor.from('matching_preferences').update({discoverable:true}).eq('user_id',realtorId).select('user_id').maybeSingle()
if(r.error)fail('update discovery',r.error)
if(!r.data){r=await realtor.from('matching_preferences').insert({user_id:realtorId,discoverable:true});if(r.error)fail('enable discovery',r.error)}
r=await lender.rpc('match_candidates')
if(r.error||!r.data.some(x=>x.user_id===realtorId))fail('discover opt-in realtor',r.error);ok('opt-in realtor discoverable')
r=await lender.rpc('my_match_connections')
if(r.error)fail('list connections',r.error)
let match=r.data.find(x=>x.counterpart_id===realtorId && ['pending','accepted'].includes(x.status))
if(!match){r=await lender.rpc('request_match',{target:realtorId});if(r.error||!r.data)fail('request connection',r.error);match={id:r.data,status:'pending',direction:'sent'}}
const matchId=match.id
r=await vendor.from('member_messages').insert({match_id:matchId,content:'Synthetic test message'})
if(!r.error)fail('nonparticipant message denied');ok('nonparticipant message denied')
if(match.status==='pending'){const target=match.direction==='sent'?realtor:lender;r=await target.rpc('respond_to_match',{match_id:matchId,decision:'accepted'});if(r.error)fail('accept connection',r.error)}
r=await lender.from('member_messages').insert({match_id:matchId,content:'Synthetic test message'}).select('id').single()
if(r.error||!r.data)fail('send message',r.error)
r=await realtor.from('member_messages').select('id').eq('match_id',matchId)
if(r.error||!r.data.length)fail('receive message',r.error)
r=await vendor.from('member_messages').select('id').eq('match_id',matchId)
if(r.error||r.data.length!==0)fail('message isolation',r.error);ok('matched members exchange private messages')
if(process.argv.includes('--expect-notifications')) {
  r=await realtor.from('member_notifications').select('id,user_id,event_kind,entity_id,read_at').eq('entity_id',matchId).eq('event_kind','message_received').order('created_at',{ascending:false}).limit(1)
  if(r.error||r.data.length!==1||r.data[0].user_id!==realtorId)fail('recipient notification',r.error)
  const notificationId=r.data[0].id
  r=await vendor.from('member_notifications').select('id').eq('id',notificationId)
  if(r.error||r.data.length!==0)fail('notification isolation',r.error)
  r=await vendor.rpc('mark_notification_read',{notification_id:notificationId})
  if(r.error||r.data!==false)fail('notification write isolation',r.error)
  r=await realtor.rpc('mark_notification_read',{notification_id:notificationId})
  if(r.error||r.data!==true)fail('recipient notification read',r.error)
  ok('notifications delivered privately and read by recipient')
}
const adminFixture=fixture.users.find(u=>u.role==='admin')
const factorList=await admin.auth.mfa.listFactors()
if(factorList.error)fail('MFA factor list',factorList.error)
let factorId=factorList.data.totp.find(f=>f.status==='verified')?.id
let secret=adminFixture.totpSecret
if(!factorId){const enroll=await admin.auth.mfa.enroll({factorType:'totp',friendlyName:'Synthetic test authenticator'});if(enroll.error||!enroll.data?.totp?.secret)fail('MFA enrollment',enroll.error);secret=enroll.data.totp.secret;factorId=enroll.data.id;adminFixture.totpSecret=secret;writeFileSync(path,JSON.stringify(fixture,null,2),{mode:0o600})}
if(!secret)fail('MFA fixture secret missing')
if(process.argv.includes('--expect-mfa-enforcement')){r=await admin.from('user_roles').select('role');if(!r.error)fail('AAL1 table denied');r=await admin.rpc('admin_dashboard');if(!r.error)fail('AAL1 RPC denied');ok('verified-factor AAL1 direct API access denied')}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=''
for(const c of secret.replace(/=+$/,'').toUpperCase()){const index=alphabet.indexOf(c);if(index<0)fail('TOTP encoding');bits+=index.toString(2).padStart(5,'0')}
const bytes=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2))), counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)))
const digest=createHmac('sha1',bytes).update(counter).digest(),offset=digest[digest.length-1]&15
const code=((digest.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,'0')
r=await admin.auth.mfa.challengeAndVerify({factorId,code})
if(r.error)fail('MFA challenge',r.error)

r=await admin.rpc('admin_dashboard')
if(r.error||!r.data)fail('admin dashboard after MFA',r.error);ok('admin MFA grants dashboard access')
if(process.argv.includes('--expect-mfa-enforcement')){r=await admin.from('user_roles').select('role');if(r.error)fail('AAL2 table access',r.error);r=await admin.rpc('admin_dashboard');if(r.error)fail('AAL2 RPC access',r.error);ok('AAL2 direct API access allowed')}
if(process.argv.includes('--expect-lead-workflow')) {
  const leadId=fixture.syntheticLeadId
  if(!leadId||!/^[0-9a-f-]{36}$/.test(leadId))fail('missing synthetic lead fixture')
  r=await admin.from('leads').select('id,city,state,postal_code').eq('id',leadId).maybeSingle()
  if(r.error||r.data?.city!=='SYNTHETIC FIXTURE'||r.data?.state!=='ZZ'||r.data?.postal_code!=='00000')fail('synthetic lead marker mismatch',r.error)
  r=await admin.rpc('admin_lead_workflow_state',{p_lead_id:leadId})
  if(r.error)fail('admin lead state',r.error)
  if(!r.data?.length||r.data[0].lender_id!==lenderId) {
    r=await admin.rpc('admin_allocate_lead',{p_lead_id:leadId,p_lender_id:lenderId})
    if(r.error)fail('admin lead allocation',r.error)
  }
  r=await lender.rpc('assignable_realtors',{p_lead_id:leadId})
  if(r.error||!r.data.some(x=>x.user_id===realtorId))fail('assignable matched realtor',r.error)
  r=await lender.rpc('lead_workflow_state',{p_lead_id:leadId})
  if(r.error||r.data.length!==1)fail('lender workflow access',r.error)
  const current=r.data[0]
  if(current.realtor_id!==realtorId) {
    r=await lender.rpc('assign_lead_realtor',{p_lead_id:leadId,p_realtor_id:realtorId})
    if(r.error)fail('assign lead to matched realtor',r.error)
  }
  r=await realtor.from('leads').select('id').eq('id',leadId)
  if(r.error||r.data.length!==1)fail('assigned realtor access',r.error)
  r=await vendor.from('leads').select('id').eq('id',leadId)
  if(r.error||r.data.length!==0)fail('unrelated vendor lead isolation',r.error)
  r=await lender.rpc('add_lead_note',{p_lead_id:leadId,p_body:'Synthetic owner-only test note'})
  if(r.error||!r.data)fail('add private owner note',r.error)
  const noteId=r.data
  r=await realtor.rpc('list_lead_notes',{p_lead_id:leadId})
  if(r.error||r.data.some(n=>n.id===noteId))fail('private lead note isolation',r.error)
  const nextStatus=current.status==='in_progress'?'new':'in_progress'
  r=await lender.rpc('update_lead_status',{p_lead_id:leadId,p_status:nextStatus})
  if(r.error)fail('update lead status',r.error)
  r=await realtor.rpc('update_lead_status',{p_lead_id:leadId,p_status:'closed'})
  if(!r.error)fail('realtor status update denied')
  r=await lender.rpc('assign_lead_realtor',{p_lead_id:leadId,p_realtor_id:null})
  if(r.error)fail('remove realtor assignment',r.error)
  r=await realtor.from('leads').select('id').eq('id',leadId)
  if(r.error||r.data.length!==0)fail('reassignment access revocation',r.error)
  r=await lender.rpc('assign_lead_realtor',{p_lead_id:leadId,p_realtor_id:realtorId})
  if(r.error)fail('restore test assignment',r.error)
  ok('lead allocation, status, private notes and reassignment isolation')
}
if(process.argv.includes('--expect-connection-lifecycle')) {
  const leadId=fixture.syntheticLeadId
  if(!leadId||!/^[0-9a-f-]{36}$/.test(leadId))fail('missing synthetic lead fixture')
  r=await admin.from('leads').select('id,city,state,postal_code').eq('id',leadId).maybeSingle()
  if(r.error||r.data?.city!=='SYNTHETIC FIXTURE'||r.data?.state!=='ZZ'||r.data?.postal_code!=='00000')fail('synthetic lead marker mismatch',r.error)
  r=await lender.rpc('lead_workflow_state',{p_lead_id:leadId})
  if(r.error||r.data.length!==1)fail('lifecycle test requires lender lead allocation',r.error)
  const hadAssignment=r.data[0].realtor_id===realtorId
  r=await vendor.rpc('end_connection',{match_id:matchId,action:'disconnect'})
  if(!r.error)fail('unrelated disconnect denied')
  r=await lender.rpc('end_connection',{match_id:matchId,action:null})
  if(!r.error)fail('null disconnect action denied')
  r=await lender.rpc('end_connection',{match_id:matchId,action:'disconnect'})
  if(r.error)fail('disconnect accepted match',r.error)
  r=await realtor.from('member_messages').select('id').eq('match_id',matchId)
  if(r.error||r.data.length)fail('disconnected messages unavailable',r.error)
  r=await realtor.from('member_messages').insert({match_id:matchId,content:'Synthetic message after disconnect'})
  if(!r.error)fail('disconnected message denied')
  if(hadAssignment) {
    r=await realtor.from('leads').select('id').eq('id',leadId)
    if(r.error||r.data.length)fail('disconnect removed lead access',r.error)
  }
  r=await lender.rpc('request_match',{target:realtorId})
  if(r.error||!r.data)fail('reconnection request',r.error)
  const pendingId=r.data
  r=await lender.rpc('respond_to_match',{match_id:pendingId,decision:'accepted'})
  if(!r.error)fail('sender cannot accept request')
  r=await realtor.rpc('end_connection',{match_id:pendingId,action:'cancel'})
  if(!r.error)fail('recipient cannot cancel request')
  r=await vendor.rpc('end_connection',{match_id:pendingId,action:'cancel'})
  if(!r.error)fail('third party cannot cancel request')
  r=await lender.rpc('end_connection',{match_id:pendingId,action:'cancel'})
  if(r.error)fail('requester can cancel',r.error)
  r=await lender.rpc('request_match',{target:realtorId})
  if(r.error||!r.data)fail('request again after cancellation',r.error)
  r=await realtor.rpc('respond_to_match',{match_id:r.data,decision:'accepted'})
  if(r.error)fail('reconnect after cancellation',r.error)
  if(hadAssignment) {
    r=await realtor.from('leads').select('id').eq('id',leadId)
    if(r.error||r.data.length)fail('reconnect did not restore assignment',r.error)
    r=await lender.rpc('assign_lead_realtor',{p_lead_id:leadId,p_realtor_id:realtorId})
    if(r.error)fail('restore synthetic lead assignment',r.error)
  }
  ok('connection cancellation, disconnect and safe reconnection')
}
if(process.argv.includes('--expect-billing')) {
  const suffix=vendorId.replaceAll('-','')
  const customer='cus_TestFixture'+suffix, subscription='sub_TestFixture'+suffix
  r=await lender.rpc('admin_link_stripe_subscription',{p_user:vendorId,p_customer:customer,p_subscription:subscription,p_livemode:false})
  if(!r.error)fail('member cannot map billing account')
  r=await lender.rpc('admin_billing_accounts')
  if(!r.error)fail('member cannot view admin billing')
  r=await lender.rpc('record_stripe_billing_event',{p_event_id:'evt_TestFixture'+suffix,p_event_type:'customer.subscription.updated',p_subscription:subscription,p_customer:customer,p_livemode:false,p_created:1,p_hash:'a'.repeat(64)})
  if(!r.error)fail('member cannot record billing events')
  r=await admin.rpc('admin_billing_accounts')
  if(r.error)fail('admin billing accounts',r.error)
  if(!r.data.some(x=>x.user_id===vendorId&&x.livemode===false)) {
    r=await admin.rpc('admin_link_stripe_subscription',{p_user:vendorId,p_customer:customer,p_subscription:subscription,p_livemode:false})
    if(r.error||!r.data)fail('admin creates test billing mapping',r.error)
  }
  r=await vendor.rpc('member_billing_status')
  if(r.error||!r.data.some(x=>x.livemode===false && x.status==='pending_reconciliation' && x.entitled===false))fail('billing defaults to no entitlement',r.error)
  if(JSON.stringify(r.data).includes(customer)||JSON.stringify(r.data).includes(subscription))fail('billing provider IDs exposed to member')
  r=await lender.rpc('member_billing_status')
  if(r.error||r.data.length)fail('billing account isolation',r.error)
  ok('test billing mapping, entitlement default and role isolation')
}
if(process.argv.includes('--expect-contact-share')) {
  const leadId=fixture.syntheticLeadId
  if(!leadId||!fixture.syntheticInquiryId)fail('missing contact fixture')
  r=await admin.from('leads').select('id,city,state,postal_code').eq('id',leadId).maybeSingle()
  if(r.error||r.data?.city!=='SYNTHETIC FIXTURE'||r.data?.state!=='ZZ'||r.data?.postal_code!=='00000')fail('contact fixture marker mismatch',r.error)
  r=await realtor.rpc('member_lead_contact',{p_lead:leadId})
  if(r.error)fail('contact denied query',r.error)
  if(r.data.length) {
    r=await admin.rpc('admin_set_contact_permission',{p_lead:leadId,p_professional:realtorId,p_allowed:false,p_evidence:'Synthetic fixture permission reset'})
    if(r.error)fail('contact permission fixture reset',r.error)
    r=await realtor.rpc('member_lead_contact',{p_lead:leadId})
    if(r.error||r.data.length)fail('contact deny reset',r.error)
  }
  r=await lender.rpc('admin_set_contact_permission',{p_lead:leadId,p_professional:realtorId,p_allowed:true,p_evidence:'Synthetic fixture evidence'})
  if(!r.error)fail('member cannot grant contact permission')
  r=await admin.rpc('admin_set_contact_permission',{p_lead:leadId,p_professional:realtorId,p_allowed:true,p_evidence:'Synthetic fixture consent evidence only'})
  if(r.error)fail('admin grants synthetic permission',r.error)
  r=await realtor.rpc('member_lead_contact',{p_lead:leadId})
  if(r.error||r.data.length!==1||r.data[0].contact_email!=='render-contact@example.com')fail('permitted synthetic contact unavailable',r.error)
  r=await lender.rpc('member_lead_contact',{p_lead:leadId})
  if(r.error||r.data.length)fail('contact permission not isolated by professional',r.error)
  r=await vendor.rpc('member_lead_contact',{p_lead:leadId})
  if(r.error||r.data.length)fail('unrelated member contact isolation',r.error)
  r=await admin.rpc('admin_contact_permissions',{p_lead:leadId})
  if(r.error||!r.data.some(x=>x.professional_id===realtorId&&x.allowed))fail('admin contact permissions',r.error)
  r=await admin.rpc('admin_set_contact_permission',{p_lead:leadId,p_professional:realtorId,p_allowed:false,p_evidence:'Synthetic fixture revoke evidence'})
  if(r.error)fail('admin revokes synthetic permission',r.error)
  r=await realtor.rpc('member_lead_contact',{p_lead:leadId})
  if(r.error||r.data.length)fail('revoked contact not hidden',r.error)
  ok('contact permission deny, explicit grant, isolation and revocation')
}
if(process.argv.includes('--expect-professional-search')) {
  const lenderEmail=fixture.users.find(u=>u.role==='lender').email
  r=await lender.rpc('admin_search_professionals',{p_query:lenderEmail,p_role:'lender'})
  if(!r.error)fail('member admin search denied')
  r=await admin.rpc('admin_search_professionals',{p_query:'a',p_role:null})
  if(!r.error)fail('short professional search denied')
  r=await admin.rpc('admin_search_professionals',{p_query:lenderEmail,p_role:'lender'})
  if(r.error||r.data.length!==1||r.data[0].user_id!==lenderId||!r.data[0].roles.includes('lender'))fail('admin professional search',r.error)
  r=await admin.rpc('admin_search_professionals',{p_query:lenderEmail,p_role:'realtor'})
  if(r.error||r.data.length)fail('professional search role filter',r.error)
  r=await admin.rpc('admin_search_professionals',{p_query:fixture.users.find(u=>u.role==='vendor').email,p_role:null})
  if(r.error||r.data.length)fail('nonprofessional excluded from search',r.error)
  r=await admin.rpc('admin_search_professionals',{p_query:'%_',p_role:null})
  if(r.error||r.data.length)fail('professional wildcard literal handling',r.error)
  ok('admin professional search privacy, roles and validation')
}
if(process.argv.includes('--expect-territories')) {
  r=await lender.rpc('admin_territories',{p_search:'00000'})
  if(!r.error)fail('member territory administration denied')
  r=await admin.rpc('admin_territories',{p_search:'00000'})
  if(r.error)fail('test territory lookup',r.error)
  let territory=r.data.find(x=>x.postal_code==='00000')
  if(territory && (territory.name!=='SYNTHETIC TEST'||territory.exclusive!==false))fail('ZIP fixture marker mismatch')
  if(!territory) {
    r=await admin.rpc('admin_create_territory',{p_postal_code:'00000',p_name:'SYNTHETIC TEST',p_exclusive:false})
    if(r.error||!r.data)fail('create synthetic territory',r.error)
    territory={id:r.data,postal_code:'00000',name:'SYNTHETIC TEST',exclusive:false}
  }
  r=await admin.rpc('admin_territory_grants',{p_territory:territory.id})
  if(r.error)fail('territory grants list',r.error)
  for(const old of r.data.filter(x=>x.lender_id===lenderId&&!x.revoked_at)) {
    r=await admin.rpc('admin_revoke_territory',{p_grant:old.id})
    if(r.error)fail('cleanup synthetic territory grant',r.error)
  }
  const start=new Date(Date.now()-60000).toISOString(),end=new Date(Date.now()+300000).toISOString()
  r=await realtor.rpc('admin_grant_territory',{p_territory:territory.id,p_lender:lenderId,p_start:start,p_end:end})
  if(!r.error)fail('nonadmin territory grant denied')
  let grantId='', operationFailure, cleanupFailure
  try {
    r=await admin.rpc('admin_grant_territory',{p_territory:territory.id,p_lender:lenderId,p_start:start,p_end:end})
    if(r.error||!r.data)fail('synthetic territory grant',r.error)
    grantId=r.data
    r=await lender.rpc('member_territories')
    if(r.error||!r.data.some(x=>x.postal_code==='00000'&&x.name==='SYNTHETIC TEST'))fail('lender synthetic territory visibility',r.error)
    r=await vendor.rpc('member_territories')
    if(r.error||r.data.some(x=>x.postal_code==='00000'))fail('unrelated user territory isolation',r.error)
    r=await admin.rpc('admin_territory_audit',{p_territory:territory.id})
    if(r.error||!r.data.some(x=>x.grant_id===grantId&&x.action==='granted'))fail('synthetic territory grant audit',r.error)
  } catch (error) { operationFailure=error }
  if(grantId) {
    try {
      const revoked=await admin.rpc('admin_revoke_territory',{p_grant:grantId})
      if(revoked.error)fail('synthetic territory grant cleanup',revoked.error)
    } catch (error) { cleanupFailure=error }
  }
  if(operationFailure || cleanupFailure) throw new AggregateError([operationFailure,cleanupFailure].filter(Boolean),'Territory test or cleanup failed')
  r=await lender.rpc('member_territories')
  if(r.error||r.data.some(x=>x.postal_code==='00000'))fail('revoked territory remains visible',r.error)
  r=await admin.rpc('admin_territory_audit',{p_territory:territory.id})
  if(r.error||!r.data.some(x=>x.grant_id===grantId&&x.action==='revoked'))fail('territory revocation audit',r.error)
  ok('synthetic territory create, grant, privacy, audit and revoke')
}
const disabled=await fetch('https://xdunqjoddcoygamyuhbt.supabase.co/functions/v1/render-fixture-bootstrap',{method:'POST'})
if(disabled.status!==410)fail('bootstrap endpoint disabled');ok('bootstrap endpoint returns 410')
} catch (error) { failures.push(error) }
finally {
  const cleanup=await Promise.allSettled(Object.values(clients).map(async ({client})=>{
    const session=await client.auth.getSession()
    if(session.error) return 'session check'
    if(!session.data.session) return null
    const result=await client.auth.signOut({scope:'local'})
    return result.error ? 'sign-out' : null
  }))
  for(const item of cleanup) {
    if(item.status==='rejected' || item.value) failures.push(new TestFailure('fixture session cleanup failed'))
  }
}
if(failures.length) {
  const all=failures.flatMap(error => error instanceof AggregateError ? error.errors : [error])
  for(const error of all) console.error('FAIL',error instanceof TestFailure ? error.message : 'test operation failed')
  process.exitCode=1
}
