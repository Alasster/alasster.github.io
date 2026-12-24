import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,createHash} from 'node:crypto'
import {handleSetup,testDriveToken} from './drive-setup.mjs'
const s=new DatabaseSync(':memory:')
s.exec(readFileSync(new URL('drive-setup.sql',import.meta.url),'utf8'))
const db={prepare(sql){
 function bind(...args){return {first:()=>s.prepare(sql).get(...args),all:()=>({results:s.prepare(sql).all(...args)})}}
 return {...bind(),bind}
},batch(ops){s.exec('BEGIN');try{const result=ops.map(o=>o.all());s.exec('COMMIT');return result}catch(e){s.exec('ROLLBACK');throw e}}}
const env={LOADTEST:db,DRIVE_SETUP_ENABLED:'yes',DRIVE_SETUP_SECRET:randomBytes(32).toString('hex'),DRIVE_VAULT_KEY:randomBytes(32).toString('base64url'),GOOGLE_DRIVE_CLIENT_ID:'demo-client',GOOGLE_DRIVE_CLIENT_SECRET:'demo-secret'}
const base='https://alasster-loadtest.alasster.workers.dev',path=base+'/oauth/google/',scope='https://www.googleapis.com/auth/drive.file'
let exchanges=0,privilege=scope,challenge
const http=async(url,{body,redirect})=>{
 assert.equal(url,'https://oauth2.googleapis.com/token')
 assert.equal(redirect,'error')
 if(body.get('grant_type')==='refresh_token'){
  assert.equal(body.get('refresh_token'),'synthetic-refresh')
  return Response.json({access_token:'test-grant',expires_in:3600})
 }
 assert.equal(body.get('redirect_uri'),path+'callback')
 assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'),challenge)
 exchanges++
 return Response.json({scope:privilege,refresh_token:'synthetic-refresh'})
}
const start=(opts={},overrides={})=>handleSetup(new Request(path+'start',{method:'POST',headers:{origin:base,authorization:'Bearer '+env.DRIVE_SETUP_SECRET,...opts}}),{...env,...overrides},http)
assert.equal((await start({authorization:'bad'})).status,403)
assert.equal((await start({origin:'https://example.invalid'})).status,403)
assert.equal((await start({},{CABINET:db})).status,404)
assert.equal((await start({},{DRIVE_SETUP_ENABLED:'no'})).status,404)
const init=async()=>{
 const r=await start()
 assert.equal(r.status,200)
 const link=new URL(await r.text()),params=link.searchParams
 assert.equal(link.origin,'https://accounts.google.com')
 assert.equal(params.get('scope'),scope)
 assert.equal(params.get('access_type'),'offline')
 challenge=params.get('code_challenge')
 const cookie=r.headers.get('Set-Cookie').split(';')[0]
 const url=path+'callback?state='+params.get('state')+'&code=demo'
 return (c=cookie,end='')=>handleSetup(new Request(url+end,{headers:{cookie:c}}),env,http)
}
let finish=await init()
assert.equal((await finish('bad')).status,400)
assert.equal((await finish(undefined,'&error=denied')).status,400)
assert.equal((await finish()).status,400)
finish=await init()
s.exec('UPDATE drive_pending SET expires_at=0')
assert.equal((await finish()).status,400)
assert.equal(exchanges,0)
privilege='unexpected'
finish=await init()
assert.equal((await finish()).status,403)
privilege=scope
finish=await init()
const responses=await Promise.all([finish(),finish()])
assert.equal(responses.filter(x=>x.status===200).length,1)
assert.equal(exchanges,2)
assert.equal((await start()).status,409)
assert(!JSON.stringify(s.prepare('SELECT * FROM drive_authorization').get()).includes('synthetic-refresh'))
await assert.rejects(testDriveToken({...env,DRIVE_VAULT_KEY:randomBytes(32).toString('base64url')},http))
assert.equal(await (await testDriveToken(env,http))(),'test-grant')
console.log('Offline Google setup: exact scope, state, expiry, replay, encrypted storage and refresh OK')
