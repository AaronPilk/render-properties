import test from 'node:test'
import assert from 'node:assert/strict'
import { loadMemberBilling, loadAdminBilling } from '../src/billing/data.ts'
function client(result) {
  const calls=[]
  return { calls, value: { async rpc(...args) { calls.push(args); return result } } }
}
const record = { provider:'stripe', status:'pending_reconciliation', period_end:null, entitled:false, livemode:false }
test('member reads only current account records without passing an identity', async () => {
  const fake=client({data:[record,{...record,livemode:true,period_end:'2026-12-31'}],error:null})
  assert.deepEqual((await loadMemberBilling(fake.value)).map(item => item.livemode),[false,true])
  assert.deepEqual(fake.calls,[['member_billing_status']])
  assert.deepEqual(await loadMemberBilling(client({data:[],error:null}).value),[])
})
test('admin reads server-authorized billing accounts without passing an identity', async () => {
  const fake=client({data:[{...record,user_id:'test-user',display_name:'Test Member'}],error:null})
  assert.equal((await loadAdminBilling(fake.value))[0].user_id,'test-user')
  assert.deepEqual(fake.calls,[['admin_billing_accounts']])
})
test('malformed and denied records fail closed without revealing provider errors', async () => {
  for (const data of [null,[{}],[{...record,entitled:'true'}],[{...record,period_end:23}],[{...record,livemode:'false'}],[{...record,livemode:undefined}]]) {
    await assert.rejects(loadMemberBilling(client({data,error:null}).value), /Unable to load billing status/)
  }
  await assert.rejects(loadAdminBilling(client({data:[record],error:null}).value), /Unable to load billing accounts/)
  await assert.rejects(loadAdminBilling(client({data:null,error:{message:'private'}}).value), /^Error: Unable to load billing accounts/)
})
