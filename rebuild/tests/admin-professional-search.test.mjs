import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeProfessionalQuery, searchProfessionals } from '../src/admin/professional-search/data.ts'

test('normalizes search text and rejects invalid input without querying', async () => {
  assert.equal(normalizeProfessionalQuery('  Alice  '),'Alice')
  assert.equal(normalizeProfessionalQuery('a'),null)
  assert.equal(normalizeProfessionalQuery('a\nb'),null)
  assert.equal(normalizeProfessionalQuery('x'.repeat(101)),null)
  const calls=[]
  const client={async rpc(...args){calls.push(args);return {data:[],error:null}}}
  await assert.rejects(searchProfessionals(client,'a'))
  assert.equal(calls.length,0)
})
test('search sends only a literal query and optional role', async () => {
  const calls=[]
  const client={async rpc(...args){calls.push(args);return {data:[{user_id:'x',display_name:'Alice',email:'a@example.test',roles:['lender']}],error:null}}}
  assert.equal((await searchProfessionals(client,' Ali ','lender')).length,1)
  assert.deepEqual(calls,[['admin_search_professionals',{p_query:'Ali',p_role:'lender'}]])
})
test('rejects failed or malformed results and mismatched role', async () => {
  await assert.rejects(searchProfessionals({async rpc(){return {data:[],error:{}}}},'Alice'))
  await assert.rejects(searchProfessionals({async rpc(){return {data:[{user_id:'x',display_name:'Alice',email:null,roles:['realtor']}],error:null}}},'Alice','lender'))
  await assert.rejects(searchProfessionals({async rpc(){return {data:Array(51).fill({user_id:'x',display_name:'Alice',email:null,roles:['lender']}),error:null}}},'Alice'))
})

test('old query responses cannot replace current results', async () => {
  const { currentResults } = await import('../src/admin/professional-search/selection.ts')
  const old={key:'lender:al',status:'ready',items:[]}
  assert.equal(currentResults(old,'lender:alex'),null)
  assert.equal(currentResults(old,'realtor:al'),null)
  assert.equal(currentResults(old,'lender:al'),old)
})
test('selection survives a different result page and role/exclusion filters apply', async () => {
  const { selectableProfessionals } = await import('../src/admin/professional-search/selection.ts')
  const person=(user_id,roles)=>({user_id,roles,display_name:user_id,email:null})
  const selected=person('selected',['lender']), a=person('a',['lender']), b=person('b',['realtor']), c=person('c',['lender'])
  const options=selectableProfessionals([a,b,c],[],selected,'selected','lender',['c'])
  assert.deepEqual(options.map(x=>x.user_id),['selected','a'])
})
