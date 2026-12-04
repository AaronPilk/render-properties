import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyProfile, normalizeProfile, loadProfessionalProfile, saveProfessionalProfile } from '../src/professional-profile/data.ts'

const fields = { ...emptyProfile, first_name:' Alex ', last_name:' Example ', display_name:'Alex', company_name:' Example Brokerage ', city:' Charlotte ', state_code:'NC', postal_code:'28202-1234', business_phone:'+1 (704) 555-0100', business_website:'https://example.test', license_identifier:'TEST-1' }
function mock({ updates = [{data:{user_id:'user-a'}, error:null}], inserts = [{data:{user_id:'user-a'}, error:null}], read = {data:null,error:null} } = {}) {
 const calls=[]
 const client={ from(table) { calls.push(['from',table]); return {
  select(columns) { calls.push(['select',columns]); return { eq(column,id) { calls.push(['eq',column,id]); return { maybeSingle: async () => read } } } },
  update(value) { calls.push(['update',value]); return { eq(column,id) { calls.push(['eq',column,id]); return { select(columns) { calls.push(['select',columns]); return { maybeSingle:async () => updates.shift() } } } } } },
  insert(value) { calls.push(['insert',value]); return { select(columns) { calls.push(['select',columns]); return { maybeSingle:async () => inserts.shift() } } } },
 } } }
 return { client,calls }
}
test('valid optional fields normalize and an extra input cannot inject ownership or roles', () => {
 const values=normalizeProfile({...fields, user_id:'someone-else', role:'admin'})
 assert.equal(values.company_name,'Example Brokerage')
 assert.equal(values.state_code,'NC')
 assert.equal(values.bio,null)
 assert.equal(Object.hasOwn(values,'user_id'),false)
 assert.equal(Object.hasOwn(values,'role'),false)
})
test('invalid website, ZIP, state, phone and controls are rejected', () => {
 for (const patch of [{state_code:'North Carolina'},{postal_code:'nope'},{business_phone:'123'},{business_website:'javascript:alert(1)'},{business_website:'https://user:pass@example.test'},{license_identifier:'bad\nvalue'},{company_name:'x'.repeat(161)}]) {
  assert.throws(() => normalizeProfile({...fields,...patch}))
 }
})
test('updates only allowed fields and scopes writes to the signed-in user', async () => {
 const {client,calls}=mock()
 await saveProfessionalProfile(client,'user-a',fields)
 const update=calls.find(call=>call[0]==='update')[1]
 assert.equal(Object.hasOwn(update,'user_id'),false)
 assert.deepEqual(calls.find(call=>call[0]==='eq'),['eq','user_id','user-a'])
 assert.equal(calls.some(call=>call[0]==='insert'),false)
})
test('missing profiles are created for current user and concurrent inserts retry', async () => {
 const {client,calls}=mock({updates:[{data:null,error:null}]})
 await saveProfessionalProfile(client,'user-a',fields)
 assert.equal(calls.find(call=>call[0]==='insert')[1].user_id,'user-a')
 const race=mock({updates:[{data:null,error:null},{data:{user_id:'user-a'},error:null}],inserts:[{data:null,error:{code:'23505'}}]})
 await saveProfessionalProfile(race.client,'user-a',fields)
 assert.equal(race.calls.filter(call=>call[0]==='update').length,2)
})
test('denied writes and malformed profile responses fail closed', async () => {
 const denied=mock({updates:[{data:null,error:{code:'42501'}}]})
 await assert.rejects(saveProfessionalProfile(denied.client,'user-a',fields))
 const bad=mock({read:{data:{first_name:123},error:null}})
 await assert.rejects(loadProfessionalProfile(bad.client,'user-a'))
 const absent=mock()
 assert.deepEqual(await loadProfessionalProfile(absent.client,'user-a'),emptyProfile)
})
