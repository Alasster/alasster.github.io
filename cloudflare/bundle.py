"""Build the dashboard-only synthetic test. Do not deploy."""
from pathlib import Path
import json,re
p=Path(__file__).resolve().parent
modules={}
native=set()
def mod(n):
    return 'm_'+n.replace('-','_')
def visit(n):
    if n in modules:return
    s=(p/(n+'.mjs')).read_text()
    s=re.sub(r"^export \{.*?\} from .*?$",'',s,flags=re.M)
    def dep(m):
        fields,path=m.groups()
        if path.startswith('node:'):
            alias=path.split(':')[1]
            native.add(alias)
            return 'const '+fields+'=lib_'+alias
        other=path[2:-4]
        visit(other)
        return 'const '+fields+'='+mod(other)
    s=re.sub(r"^import (.*?) from '(.*?)'$",dep,s,flags=re.M)
    fields=re.findall(r'^export (?:async )?(?:function|class|const) (\w+)',s,re.M)
    if 'export default ' in s:
        fields.append('default:entry')
        s=s.replace('export default ','const entry=')
    s=re.sub(r'^export ','',s,flags=re.M)
    modules[n]='const '+mod(n)+'=(()=>{\n'+s+'\nreturn {'+','.join(fields)+'}})()\n'
visit('backend')
visit('retry')
src=''.join("import * as lib_"+k+" from 'node:"+k+"'\n" for k in sorted(native))+''.join(modules.values())
schemas=[]
for name in ('generator','teacher-auth','content','cabinet','ksp'):
    s=(p/(name+'.sql')).read_text()
    s=re.sub(r'CREATE ((?:UNIQUE )?(?:TABLE|INDEX)) (?!IF NOT EXISTS)',r'CREATE \1 IF NOT EXISTS ',s)
    schemas.append([x.strip() for x in s.split(';') if x.strip()])
src+='const schemas='+json.dumps(schemas)+'\n'+(p/'full-bench.js').read_text()
(p/'full-preview.mjs').write_text(src)
print(len(src),len(modules))
