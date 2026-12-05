import test from 'node:test'
import assert from 'node:assert/strict'
import { dispatchPush, pushConfig, allowedEndpoint } from '../worker/push/dispatch.ts'

const to64 = bytes => Buffer.from(bytes).toString('base64url')
async function fixture() {
  const vapid = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
  const key = await crypto.subtle.exportKey('jwk',vapid.privateKey)
  const pub = await crypto.subtle.exportKey('raw',vapid.publicKey)
  const device = await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits'])
  const devicePub = await crypto.subtle.exportKey('raw',device.publicKey)
  const env = { PUSH_ENABLED:'true',SUPABASE_URL:'https://dev.supabase.co',SUPABASE_SERVICE_SECRET:'sb_secret_synthetic',VAPID_PUBLIC_KEY:to64(pub),VAPID_PRIVATE_KEY:key.d,VAPID_SUBJECT:'mailto:admin@example.test' }
  const claim = {delivery_id:'b9000000-0000-4000-8000-000000000001',claim_id:'b9000000-0000-4000-8000-000000000002',endpoint:'https://fcm.googleapis.com/fcm/send/synthetic:token',p256dh:to64(devicePub),auth_secret:to64(crypto.getRandomValues(new Uint8Array(16)))}
  return {env,claim}
}
test('config is fail-closed and reveals no server secrets', async () => {
  const {env} = await fixture()
  assert.deepEqual(pushConfig(env), {enabled:true,publicKey:env.VAPID_PUBLIC_KEY})
  for (const key of Object.keys(env)) assert.deepEqual(pushConfig({...env,[key]:undefined}),{enabled:false},key)
  assert.deepEqual(pushConfig({...env,PUSH_ENABLED:'false'}),{enabled:false})
  for (const bad of ['https://evil.test','https://dev.supabase.co:8443','https://dev.supabase.co/path','https://x.dev.supabase.co']) assert.deepEqual(pushConfig({...env,SUPABASE_URL:bad}),{enabled:false},bad)
  let calls=0
  await dispatchPush({...env,PUSH_ENABLED:'false'},async()=>{calls++; throw Error('unexpected')})
  assert.equal(calls,0)
})
test('endpoint allowlist rejects local and spoofed hosts', () => {
  assert.equal(allowedEndpoint('https://fcm.googleapis.com/fcm/send/a:b'),true)
  assert.equal(allowedEndpoint('https://web.push.apple.com/a'),true)
  for (const endpoint of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.evil.test/a','https://fcm.googleapis.com:443/a','https://fcm.googleapis.com/a?x=1','https://127.0.0.1/a']) assert.equal(allowedEndpoint(endpoint),false,endpoint)
})
test('encrypted push records acceptance only and never sends customer details', async () => {
  const {env,claim} = await fixture(); const calls=[]
  const fetcher = async (url, init) => {
    calls.push({url:String(url),init})
    if (String(url).endsWith('/claim_push_deliveries')) return Response.json([claim])
    if (String(url).endsWith('/finish_push_delivery')) return Response.json(null)
    assert.equal(String(url),claim.endpoint)
    assert.equal(init.redirect,'error')
    assert.equal(init.headers['content-encoding'],'aes128gcm')
    assert.equal(init.body.length,4096)
    assert.ok(!Buffer.from(init.body).includes(Buffer.from('update')))
    return new Response(null,{status:201})
  }
  assert.deepEqual(await dispatchPush(env,fetcher),{accepted:1,deferred:0,failed:0})
  assert.equal(JSON.parse(calls.at(-1).init.body).p_result,'accepted')
  assert.equal(new Headers(calls[0].init.headers).get('authorization'),null)
  assert.equal(new Headers(calls[0].init.headers).get('apikey'),'sb_secret_synthetic')
})
test('expired provider subscriptions are removed; transient failures retry', async () => {
  for (const [status,expected] of [[410,'expired'],[429,'retry'],[503,'retry'],[403,'failed']]) {
    const {env,claim}=await fixture(); let result
    const fetcher=async (url,init) => {
      if (String(url).endsWith('/claim_push_deliveries')) return Response.json([claim])
      if (String(url).endsWith('/finish_push_delivery')) { result=JSON.parse(init.body).p_result; return Response.json(null) }
      return new Response(null,{status})
    }
    await dispatchPush(env,fetcher)
    assert.equal(result,expected)
  }
})
test('bad claimed endpoint never reaches an arbitrary host', async () => {
  const {env,claim} = await fixture(); claim.endpoint='https://evil.example/x'; let calls=0
  await assert.rejects(dispatchPush(env,async()=>{calls++;return Response.json([claim])}),/Invalid push claim/)
  assert.equal(calls,1)
})

test('device enrollment sends only browser subscription and explicit disable removes it', async () => {
  const { enableDevice, disableDevice, getDeviceState } = await import('../src/push/data.ts')
  const calls=[]; let unsubscribed=false
  const subscription = { endpoint:'https://fcm.googleapis.com/fcm/send/synthetic', toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/synthetic',keys:{p256dh:'p256-key',auth:'auth-key'},expirationTime:null}), unsubscribe:async()=>{unsubscribed=true; return true} }
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>({active:true,pushManager:{getSubscription:async()=>subscription}})}}})
  const client={rpc:async(name,payload)=>{calls.push({name,payload});return {data:name==='push_device_enabled' ? true : null,error:null}}}
  try {
    assert.equal(await getDeviceState(client),true)
    await enableDevice(client,to64(Uint8Array.from([4,...new Array(64).fill(1)])))
    assert.deepEqual(calls[1],{name:'enroll_push_device',payload:{p_endpoint:subscription.endpoint,p_p256dh:'p256-key',p_auth:'auth-key',p_expiration:null}})
    await disableDevice(client)
    assert.deepEqual(calls[2],{name:'unenroll_push_device',payload:{p_endpoint:subscription.endpoint}})
    assert.equal(unsubscribed,true)
  } finally { if (original) Object.defineProperty(globalThis,'navigator',original); else delete globalThis.navigator }
})

test('a full batch is bounded to four concurrent deliveries and 41 subrequests', async () => {
  const { env, claim } = await fixture()
  const claims = Array.from({ length: 20 }, (_, index) => ({ ...claim, delivery_id: `b9000000-0000-4000-8000-${String(index+1).padStart(12,'0')}` }))
  let calls = 0, active = 0, maxActive = 0, finished = 0
  const fetcher = async (url, init) => {
    calls++
    if (String(url).endsWith('/claim_push_deliveries')) return Response.json(claims)
    if (String(url).endsWith('/finish_push_delivery')) { finished++; assert.equal(JSON.parse(init.body).p_result, 'accepted'); return Response.json(null) }
    active++; maxActive = Math.max(maxActive, active)
    await new Promise(resolve => setTimeout(resolve, 5))
    active--; return new Response(null, { status: 201 })
  }
  assert.deepEqual(await dispatchPush(env, fetcher), { accepted:20, deferred:0, failed:0 })
  assert.equal(finished,20); assert.equal(calls,41); assert.ok(maxActive > 1 && maxActive <= 4)
})
test('an oversized claim batch fails closed without sending', async () => {
  const {env,claim} = await fixture(); let calls=0
  await assert.rejects(dispatchPush(env,async()=>{calls++;return Response.json(Array(21).fill(claim))}),/Invalid push claim/)
  assert.equal(calls,1)
})

test('a missing service worker or browser subscription is simply unregistered', async () => {
  const { getDeviceState } = await import('../src/push/data.ts')
  const original = Object.getOwnPropertyDescriptor(globalThis,'navigator'); let calls=0
  const client = {rpc:async()=>{calls++;throw new Error('unexpected RPC')}}
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>undefined}}})
    assert.equal(await getDeviceState(client),false)
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>({active:true,pushManager:{getSubscription:async()=>null}})}}})
    assert.equal(await getDeviceState(client),false)
    assert.equal(calls,0)
  } finally { if (original) Object.defineProperty(globalThis,'navigator',original); else delete globalThis.navigator }
})
test('enabling installs and waits for activation before subscribing', async () => {
  const { enableDevice } = await import('../src/push/data.ts')
  const original = Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const worker = new EventTarget(); worker.state='installing'
  const reg = new EventTarget(); reg.active=null; reg.installing=worker; reg.waiting=null
  const subscription={toJSON:()=>({endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:'p',auth:'a'},expirationTime:null})}
  let registered=0,subscribed=0,enrolled=0
  reg.pushManager={getSubscription:async()=>null,subscribe:async()=>{assert.ok(reg.active);subscribed++;return subscription}}
  const client={rpc:async name=>{assert.equal(name,'enroll_push_device');enrolled++;return {error:null}}}
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>undefined,register:async(path,options)=>{registered++;assert.equal(path,'/member-service-worker.js');assert.equal(options.scope,'/app/');setTimeout(()=>{reg.active=worker;worker.state='activated';worker.dispatchEvent(new Event('statechange'))},5);return reg}}}})
    await enableDevice(client,to64(Uint8Array.from([4,...new Array(64).fill(1)])))
    assert.equal(registered,1);assert.equal(subscribed,1);assert.equal(enrolled,1)
  } finally { if (original) Object.defineProperty(globalThis,'navigator',original); else delete globalThis.navigator }
})
test('device status fails closed on RPC error and can be checked again', async () => {
  const { getDeviceState } = await import('../src/push/data.ts')
  const original=Object.getOwnPropertyDescriptor(globalThis,'navigator');let fail=true
  const client={rpc:async()=>fail?{error:{message:'private'},data:null}:{error:null,data:true}}
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:{getRegistration:async()=>({active:true,pushManager:{getSubscription:async()=>({endpoint:'https://fcm.googleapis.com/fcm/send/test'})}})}}})
    await assert.rejects(getDeviceState(client),/Unable to check/)
    fail=false;assert.equal(await getDeviceState(client),true)
  } finally { if (original) Object.defineProperty(globalThis,'navigator',original); else delete globalThis.navigator }
})
