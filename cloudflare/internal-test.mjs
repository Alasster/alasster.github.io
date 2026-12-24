import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import worker,{PasswordRoom,LaunchRoom} from './internal.mjs'
const config=readFileSync(new URL('wrangler.loadtest.toml',import.meta.url),'utf8')
assert.match(config,/^name = "alasster-loadtest-internal"$/m)
for(const key of ['workers_dev','preview_urls'])assert.match(config,new RegExp('^'+key+' = false$','m'))
assert.doesNotMatch(config,/route|d1_databases|kv_namespaces|r2_buckets|triggers/)
assert.equal(typeof PasswordRoom,'function')
assert.equal(typeof LaunchRoom,'function')
for(const endpoint of ['/','/derive','/api/login','/api/student/submit']){
 for(const method of ['GET','POST']){
  const r=await worker.fetch(new Request('https://example.invalid'+endpoint,{method}))
  assert.equal(r.status,404)
 }
}
console.log('Private binding isolation verified')
