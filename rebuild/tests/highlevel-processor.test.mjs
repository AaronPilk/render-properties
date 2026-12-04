import test from 'node:test'
import assert from 'node:assert/strict'
import { processProvisioning, createProvisioningStore } from '../worker/integrations/highlevel/provisioning.ts'
const id='92000000-0000-4000-8000-000000000001'
const claim='92000000-0000-4000-8000-000000000002'
const target='92000000-0000-4000-8000-000000000003'
const base={ enabled:true, companyId:'synthetic_agency', token:'synthetic_secret', resolveName:async user => { assert.equal(user,target); return 'Synthetic office' } }
function durableStore() {
  let state='requested', saved
  return { get state(){return state}, get saved(){return saved}, async claim(){ if(state!=='requested') throw Error('already claimed'); state='processing'; return claim }, async targetForClaim(record,attempt){ assert.equal(record,id); assert.equal(attempt,claim); return target }, async complete(record,attempt,result){ assert.equal(record,id); assert.equal(attempt,claim); saved=result; state=result.status==='unknown'?'reconciliation_required':result.status==='created'?'active':'rejected' } }
}
const successfulProvider=async () => Response.json({id:'synthetic_location',companyId:'synthetic_agency'})

test('disabled, malformed, and failed claim never call the provider', async () => {
  let calls=0
  const store=durableStore(), providerFetch=async()=>{calls++;return successfulProvider()}
  assert.equal((await processProvisioning(id,{...base,store,enabled:false,providerFetch})).status,'disabled')
  assert.equal((await processProvisioning('bad',{...base,store,providerFetch})).status,'invalid_config')
  assert.equal((await processProvisioning(id,{...base,store:{...store,claim:async()=>{throw Error('auth')}},providerFetch})).status,'claim_unconfirmed')
  assert.equal(calls,0)
})
test('a successful claim and create are recorded exactly once', async () => {
  let calls=0
  const store=durableStore(), config={...base,store,providerFetch:async()=>{calls++;return successfulProvider()}}
  assert.deepEqual(await processProvisioning(id,config),{status:'recorded',outcome:'created'})
  assert.equal(store.state,'active')
  assert.equal(store.saved.locationId,'synthetic_location')
  assert.equal((await processProvisioning(id,config)).status,'claim_unconfirmed')
  assert.equal(calls,1)
})
test('definite rejection is recorded without retry', async () => {
  const store=durableStore();let calls=0
  const result=await processProvisioning(id,{...base,store,providerFetch:async()=>{calls++;return new Response('',{status:403})}})
  assert.deepEqual(result,{status:'recorded',outcome:'rejected'})
  assert.equal(store.state,'rejected');assert.equal(calls,1)
})
test('network or ambiguous provider result requires reconciliation', async () => {
  for(const fetcher of [async()=>{throw Error('network')},async()=>new Response('',{status:503}),async()=>Response.json({})]) {
    const store=durableStore();let calls=0
    const config={...base,store,providerFetch:async(...args)=>{calls++;return fetcher(...args)}}
    assert.deepEqual(await processProvisioning(id,config),{status:'recorded',outcome:'unknown'})
    assert.equal(store.state,'reconciliation_required')
    assert.equal((await processProvisioning(id,config)).status,'claim_unconfirmed');assert.equal(calls,1)
  }
})
test('context failure or a crash leaves an uncertain or processing claim and never triggers a provider retry', async () => {
  const initial=durableStore();let calls=0
  const contextFailure={claim:initial.claim.bind(initial),targetForClaim:async()=>{throw Error('context lost')},complete:initial.complete.bind(initial)}
  assert.deepEqual(await processProvisioning(id,{...base,store:contextFailure,providerFetch:async()=>{calls++;return successfulProvider()}}),{status:'recorded',outcome:'unknown'})
  assert.equal(initial.state,'reconciliation_required');assert.equal(calls,0)
  const crashed=durableStore()
  const incomplete={claim:crashed.claim.bind(crashed),targetForClaim:crashed.targetForClaim.bind(crashed),complete:async()=>{throw Error('connection lost')}}
  const config={...base,store:incomplete,providerFetch:async()=>{calls++;return successfulProvider()}}
  assert.equal((await processProvisioning(id,config)).status,'completion_unconfirmed')
  assert.equal(crashed.state,'processing')
  assert.equal((await processProvisioning(id,config)).status,'claim_unconfirmed');assert.equal(calls,1)
})
test('concurrent attempts cannot both call the provider', async () => {
  const store=durableStore();let calls=0
  const config={...base,store,providerFetch:async()=>{calls++;return successfulProvider()}}
  const results=await Promise.all([processProvisioning(id,config),processProvisioning(id,config)])
  assert.equal(results.filter(r=>r.status==='recorded').length,1)
  assert.equal(results.filter(r=>r.status==='claim_unconfirmed').length,1)
  assert.equal(calls,1)
})
test('Supabase adapter uses only service-only RPCs and masks failures', async () => {
  let calls=[]
  const fetcher=async(url,init)=>{calls.push({path:new URL(url).pathname,body:JSON.parse(init.body)});if(calls.length===1)return Response.json(claim);if(calls.length===2)return Response.json(target);return new Response(null,{status:204})}
  const store=createProvisioningStore({supabaseUrl:'https://synthetic.supabase.co',serviceSecret:'synthetic_service'},fetcher)
  assert.ok(store)
  assert.deepEqual(await processProvisioning(id,{...base,store,providerFetch:successfulProvider}),{status:'recorded',outcome:'created'})
  assert.deepEqual(calls.map(c=>c.path),['/rest/v1/rpc/claim_highlevel_provisioning','/rest/v1/rpc/highlevel_claim_context','/rest/v1/rpc/complete_highlevel_provisioning'])
  assert.equal(calls[2].body.outcome,'created')
  assert.equal(createProvisioningStore({supabaseUrl:'https://evil.example',serviceSecret:'x'},fetcher),undefined)
})

test('lost claim response and lost completion response never cause a second create', async () => {
  let calls=0
  const committedClaim=durableStore()
  const claimLost={claim:async record=>{await committedClaim.claim(record);throw Error('response lost')},targetForClaim:committedClaim.targetForClaim.bind(committedClaim),complete:committedClaim.complete.bind(committedClaim)}
  const config={...base,store:claimLost,providerFetch:async()=>{calls++;return successfulProvider()}}
  assert.equal((await processProvisioning(id,config)).status,'claim_unconfirmed')
  assert.equal(committedClaim.state,'processing')
  assert.equal((await processProvisioning(id,config)).status,'claim_unconfirmed')
  assert.equal(calls,0)
  const committedCompletion=durableStore()
  const completionLost={claim:committedCompletion.claim.bind(committedCompletion),targetForClaim:committedCompletion.targetForClaim.bind(committedCompletion),complete:async(...args)=>{await committedCompletion.complete(...args);throw Error('response lost')}}
  const config2={...base,store:completionLost,providerFetch:async()=>{calls++;return successfulProvider()}}
  assert.equal((await processProvisioning(id,config2)).status,'completion_unconfirmed')
  assert.equal(committedCompletion.state,'active')
  assert.equal((await processProvisioning(id,config2)).status,'claim_unconfirmed')
  assert.equal(calls,1)
})

test('provisioning claim and context responses are bounded and retain timeouts', async () => {
  const calls=[]
  const store=createProvisioningStore({supabaseUrl:'https://synthetic.supabase.co',serviceSecret:'synthetic_service'},async (_url,options)=>{
    calls.push(options)
    return new Response(JSON.stringify('x'.repeat(16385)))
  })
  await assert.rejects(store.claim(id))
  await assert.rejects(store.targetForClaim(id,claim))
  assert.equal(calls.length,2)
  assert.ok(calls.every(options=>options.signal instanceof AbortSignal))
})
