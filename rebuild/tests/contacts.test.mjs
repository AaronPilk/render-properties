import test from 'node:test'
import assert from 'node:assert/strict'
import { deduplicateDrafts, parseContactCsv, normalizeContact } from '../src/contacts/import.ts'
import { tokenFromHash, rememberInvite, pendingInvitePath, clearPendingInvite } from '../src/contacts/invite-route.ts'
import { importContacts, prepareInvitation } from '../src/contacts/data.ts'

test('CSV parses quoted names and rejects unrelated data or malformed contacts',()=>{
 assert.deepEqual(parseContactCsv('name,email,phone\r\n"Doe, Jamie",jamie@example.test,+1 (704) 555-0110\r\n'),[{name:'Doe, Jamie',email:'jamie@example.test',phone:'+1 (704) 555-0110'}])
 assert.throws(()=>parseContactCsv('name,email,password\nJamie,jamie@example.test,secret'))
 assert.throws(()=>parseContactCsv('name,email\n"broken,jamie@example.test'))
 assert.throws(()=>parseContactCsv('name,email\nJamie,invalid'))
 assert.throws(()=>normalizeContact({name:'Jamie',email:'',phone:'1'}))
 assert.throws(()=>normalizeContact({name:'A\nB',email:'a@example.test',phone:''}))
})
test('contact dedup normalizes emails and phone punctuation without account lookup',()=>{
 const result=deduplicateDrafts([{name:'Jamie',email:' A@EXAMPLE.TEST ',phone:'+1 (704) 555-0110'},{name:'Other',email:'a@example.test',phone:''},{name:'Phone',email:'',phone:'17045550110'}])
 assert.equal(result.contacts.length,1);assert.equal(result.skipped,2)
})
test('imports are bounded chunks and partial completion reports recoverable dedup',async()=>{
 const values=Array.from({length:205},(_,i)=>({name:`Person ${i}`,email:`p${i}@example.test`,phone:''}));const sizes=[]
 const client={rpc:async(name,args)=>{assert.equal(name,'import_member_contacts');sizes.push(args.p_contacts.length);return {data:{added:args.p_contacts.length,skipped:0},error:null}}}
 assert.deepEqual(await importContacts(client,values,'csv'),{added:205,skipped:0});assert.deepEqual(sizes,[100,100,5])
 let count=0
 await assert.rejects(importContacts({rpc:async()=>++count===1?{data:{added:100,skipped:0},error:null}:{data:null,error:{message:'database error'}}},values,'csv'),/after 100 saved/)
})
test('invitation generation uses owner-scoped RPC and only a validated token is usable',async()=>{
 const calls=[];const token='a'.repeat(64)
 const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:{id:'id',token,expires_at:'2026-12-11',kind:'email_verified'},error:null}}}
 assert.equal((await prepareInvitation(client,'contact-id')).token,token)
 assert.deepEqual(calls,[['create_contact_invitation',{p_contact_id:'contact-id'}]])
})
test('invite route accepts only fragment tokens and same-tab retention expires',()=>{
 const token='a'.repeat(64),values=new Map();const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}
 assert.equal(tokenFromHash('#token='+token),token);assert.equal(tokenFromHash('#token=https://example.test'),null)
 rememberInvite(storage,'#token='+token,1000);assert.equal(pendingInvitePath(storage,2000),'/app/invite#token='+token)
 assert.equal(pendingInvitePath(storage,3601001),null)
 rememberInvite(storage,'#token='+token,1000);clearPendingInvite(storage);assert.equal(pendingInvitePath(storage,2000),null)
})
