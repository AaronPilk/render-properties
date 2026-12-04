import test from 'node:test'
import assert from 'node:assert/strict'
import { searchDirectory, loadDirectoryProfile, saveDirectorySettings } from '../src/directory/data.ts'
const id='a1000000-0000-4000-8000-000000000002'
const profile={user_id:id,display_name:'Test Lender',roles:['lender'],company_name:'Example Lending',city:'Charlotte',state_code:'NC',postal_code:'28202',bio:null,specialties:null,services_description:null,service_area:null,business_website:null,license_identifier:null,business_phone:null,vendor_category_slugs:[],vendor_category_names:[],connection_id:null,connection_status:null,connection_direction:null,can_request:true,distance_miles:null}
const stub=(response,error=null)=>{const calls=[];return {calls,client:{rpc:async(name,args)=>{calls.push({name,args});return {data:response,error}}}}}
test('directory sends location/category/search filters and server pagination without caller identity',async()=>{
 const {client,calls}=stub({items:[profile],total:19,page:2,pageSize:12})
 const result=await searchDirectory(client,{query:' Example ',role:'lender',city:' Charlotte ',state:'nc',postalCode:'28202',vendorCategory:'',page:2})
 assert.equal(result.total,19)
 assert.deepEqual(calls,[{name:'search_professionals',args:{p_query:'Example',p_role:'lender',p_city:'Charlotte',p_state:'NC',p_postal_code:'28202',p_vendor_category:'',p_page:2,p_page_size:12,p_radius_miles:null}}])
})
test('directory validates malformed results and preserves a total on empty later pages',async()=>{
 assert.deepEqual(await searchDirectory(stub({items:[],total:2,page:9,pageSize:12}).client,{page:9}),{items:[],total:2,page:9,pageSize:12})
 for(const patch of [{roles:['admin']},{business_phone:12},{vendor_category_slugs:['home-inspection']},{connection_status:'fake'}]){
  await assert.rejects(searchDirectory(stub({items:[{...profile,...patch}],total:1,page:1,pageSize:12}).client))
 }
 await assert.rejects(searchDirectory(stub(null,{message:'private database diagnostic'}).client),error=>!error.message.includes('diagnostic'))
 const {client,calls}=stub(null)
 await assert.rejects(searchDirectory(client,{page:0}));await assert.rejects(searchDirectory(client,{pageSize:51}));assert.equal(calls.length,0)
})
test('unpublished/unavailable detail returns null and invalid identifiers never reach RPC',async()=>{
 const {client,calls}=stub(null)
 assert.equal(await loadDirectoryProfile(client,'invalid'),null);assert.equal(calls.length,0)
 assert.equal(await loadDirectoryProfile(client,id),null)
 assert.deepEqual(calls,[{name:'professional_profile',args:{p_user_id:id}}])
 assert.deepEqual(await loadDirectoryProfile(stub(profile).client,id),profile)
})
test('publication transaction supplies no user identity and preserves multiple categories',async()=>{
 const {client,calls}=stub(null)
 await saveDirectorySettings(client,'untrusted-owner-id',{directory_published:true,directory_contact_visible:false,vendor_category_slugs:['home-inspection','photography-company','home-inspection']})
 assert.deepEqual(calls,[{name:'save_directory_settings',args:{p_published:true,p_contact_visible:false,p_category_slugs:['home-inspection','photography-company']}}])
 await assert.rejects(saveDirectorySettings(stub(null,{message:'denied'}).client,id,{directory_published:true,directory_contact_visible:true,vendor_category_slugs:[]}))
})

test('radius requires a center ZIP and maps only the known unknown-ZIP error',async()=>{
 const {client,calls}=stub({items:[{...profile,distance_miles:6.9}],total:1,page:1,pageSize:12})
 const result=await searchDirectory(client,{postalCode:'28202',radiusMiles:10})
 assert.equal(calls[0].args.p_radius_miles,10);assert.equal(result.items[0].distance_miles,6.9)
 await assert.rejects(searchDirectory(client,{radiusMiles:10}))
 await assert.rejects(searchDirectory(client,{postalCode:'28202',radiusMiles:501}))
 await assert.rejects(searchDirectory(stub(null,{code:'22023',message:'Directory center ZIP not found'}).client,{postalCode:'99999',radiusMiles:10}),/Try another ZIP/)
})
