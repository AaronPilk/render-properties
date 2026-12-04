import test from 'node:test'
import assert from 'node:assert/strict'
import { loadPermissions, setPermission } from '../src/admin/contact-permissions/data.ts'
test('permission changes use server RPC and do not supply acting identity', async () => {
 let args
 const client={rpc:async(name,body)=>{args={name,body};return{error:null}}}
 await setPermission(client,'lead','professional',true,'Verified example evidence')
 assert.deepEqual(args,{name:'admin_set_contact_permission',body:{p_lead:'lead',p_professional:'professional',p_allowed:true,p_evidence:'Verified example evidence'}})
})
test('invalid evidence and denied/malformed responses never report permission success', async () => {
 await assert.rejects(setPermission({rpc:()=>{throw Error('should not call')}},'lead','person',true,'short'))
 await assert.rejects(loadPermissions({rpc:async()=>({data:[{allowed:'true'}],error:null})},'lead'))
 await assert.rejects(setPermission({rpc:async()=>({error:{message:'private database error'}})},'lead','person',false,'Revoke synthetic permission'),/Permission update failed/)
})
