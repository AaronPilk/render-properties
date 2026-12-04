import test from 'node:test'
import assert from 'node:assert/strict'
import { validTerritory, parseUtcInput, loadTerritories, loadTerritoryGrants, loadMemberTerritories, createTerritory, grantTerritory, revokeTerritory } from '../src/territories/data.ts'
function fake(results={}) { const calls=[]; return { calls, client:{ async rpc(name,args) { calls.push([name,args]); return results[name] ?? {data:'synthetic-id',error:null} } } } }
test('ZIP strings preserve leading zeros and UTC input rejects invalid dates',()=>{
 assert.equal(validTerritory('01234','North'),true)
 assert.equal(validTerritory('1234','North'),false)
 assert.equal(validTerritory('01234','  '),false)
 assert.equal(parseUtcInput('2026-02-29T10:00'),null)
 assert.equal(parseUtcInput('2026-12-04T13:30'),'2026-12-04T13:30:00.000Z')
})
test('admin and member reads use server-scoped RPCs',async()=>{
 const f=fake({admin_territories:{data:[{id:'t',postal_code:'01234',name:'North',exclusive:true}],error:null},admin_territory_grants:{data:[{id:'g',lender_id:'l',display_name:'Lender',starts_at:'2026-01-01',ends_at:'2027-01-01',revoked_at:null}],error:null},member_territories:{data:[{postal_code:'01234',name:'North',exclusive:true,starts_at:'2026-01-01',ends_at:'2027-01-01'}],error:null}})
 assert.equal((await loadTerritories(f.client))[0].postal_code,'01234')
 assert.equal((await loadTerritoryGrants(f.client,'t'))[0].lender_id,'l')
 assert.equal((await loadMemberTerritories(f.client))[0].exclusive,true)
 assert.deepEqual(f.calls,[['admin_territories',{p_search:null}],['admin_territory_grants',{p_territory:'t'}],['member_territories',undefined]])
})
test('ZIP search preserves leading zeros and rejects invalid prefixes',async()=>{
 const f=fake({admin_territories:{data:[],error:null}})
 await loadTerritories(f.client,'012')
 assert.deepEqual(f.calls,[['admin_territories',{p_search:'012'}]])
 for (const search of ['12x','123456',' ']) await assert.rejects(loadTerritories(f.client,search),/Invalid ZIP search/)
 assert.equal(f.calls.length,1)
})
test('mutations use UTC and reject invalid windows before sending',async()=>{
 const f=fake()
 await createTerritory(f.client,'01234',' North ',true)
 await grantTerritory(f.client,'t','l','2026-12-04T13:30','2026-12-05T13:30')
 await revokeTerritory(f.client,'g')
 assert.deepEqual(f.calls,[['admin_create_territory',{p_postal_code:'01234',p_name:'North',p_exclusive:true}],['admin_grant_territory',{p_territory:'t',p_lender:'l',p_start:'2026-12-04T13:30:00.000Z',p_end:'2026-12-05T13:30:00.000Z'}],['admin_revoke_territory',{p_grant:'g'}]])
 await assert.rejects(grantTerritory(f.client,'t','l','2026-12-04T13:30','2026-12-04T13:30'),/Invalid/)
 assert.equal(f.calls.length,3)
})
test('denied and malformed data fail without exposing backend messages',async()=>{
 await assert.rejects(loadMemberTerritories(fake({member_territories:{data:[{}],error:null}}).client),/Unable to load/)
 await assert.rejects(loadTerritories(fake({admin_territories:{data:null,error:{message:'private'}}}).client),/^Error: Unable to load territories/)
 await assert.rejects(revokeTerritory(fake({admin_revoke_territory:{error:{message:'private'}}}).client,'g'),/^Error: Unable to revoke/)
})
