# Build a private preview for fixed non-randomized fixtures only.
from pathlib import Path
import json,re
p=Path(__file__).resolve().parent
src="""const randomUUID=()=>crypto.randomUUID()
const randomBytes=n=>({toString:format=>{
 const a=crypto.getRandomValues(new Uint8Array(n))
 return format==='hex'?Array.from(a,x=>x.toString(16).padStart(2,'0')).join(''):btoa(String.fromCharCode(...a)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}})
const unsupported=()=>{throw Error('Outside fixed benchmark')}
const randomInt=unsupported,createHash=unsupported,mshuffle={orderRandom:unsupported,graphFor:unsupported}
"""
for name in ['logic-bank','circuit','python-defaults','fragments','grade','tasks','attempt','join','student']:
 s=(p/(name+'.mjs')).read_text()
 names=re.findall(r'^export (?:async )?(?:function|const) (\w+)',s,re.M)
 s=re.sub(r"^import (.*?) from '(.*?)'$",lambda m:'' if m[2].startswith('node:') else 'const '+m[1]+'=m'+m[2][2:-4].replace('-',''),s,flags=re.M)
 src+='const m'+name.replace('-','')+'=(()=>{\n'+s.replace('export ','')+'\nreturn {'+','.join(names)+'}})()\n'
sql=(p/'generator.sql').read_text().replace('CREATE TABLE ','CREATE TABLE IF NOT EXISTS ').replace('CREATE INDEX ','CREATE INDEX IF NOT EXISTS ')
seed=(p/'student-test.mjs').read_text().split('s.exec(`')[1].split('`')[0].replace('INSERT INTO','INSERT OR IGNORE INTO')
(p/'load-preview.mjs').write_text(src+'const setup='+json.dumps([s.strip() for s in (sql+seed).split(';') if s.strip()])+'\n'+(p/'bench.js').read_text())
