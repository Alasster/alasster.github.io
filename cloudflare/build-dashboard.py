from ksp_ui import ksp_client
from pathlib import Path
import sys,re,base64,json,gzip
root=Path(__file__).resolve().parent
src=Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/'Личный кабинет'
def get(path):
    a=src/path if not path.startswith('site/') else src.parent/path[5:]
    return (a if a.exists() else src/Path(path).name).read_bytes()
html=get('dashboard.html').decode('utf-8').replace('\r\n','\n')
assets={}
for path in re.findall(r'(?:src|href)="(/[^"?]+\.(?:css|js))',html):
    data=get(path[1:])
    if path=='/static/ksp.js':data=ksp_client(data)
    if path=='/static/test-generator.js':
        data=data.replace(b'\r\n',b'\n')
        marker=b'document.addEventListener("DOMContentLoaded", async () => {'
        assert data.count(marker)==1
        data=data.replace(marker,marker+b'\n  if(document.querySelector("[data-cabinet-section]"))return;')
    assets[path]=base64.b64encode(gzip.compress(data,mtime=0)).decode()
assert len(assets)==19,len(assets)
build=(root/'bundle.py').read_text(encoding='utf-8').split("visit('backend')")[0]
exec(compile(build,'bundle','exec'))
visit('combined')
visit('d1-images')
visit('retry')
out=''.join("import * as lib_"+k+" from 'node:"+k+"'\n" for k in sorted(native))+''.join(modules.values())
out=out.replace('const backend=m_backend\n','const backend=m_backend.default\n')
out+='const template='+json.dumps(html,ensure_ascii=False)+'\nconst assets='+json.dumps(assets,ensure_ascii=False,indent=1)+'\n'
# Compose both entry points in one closed editor preview with one module graph.
schema=(root/'full-preview.mjs').read_text(encoding='utf-8').replace('\r\n','\n').split('\nconst schemas=',1)[1].split('\n',1)[0]
bench=(root/'full-bench.js').read_text(encoding='utf-8').replace('\r\n','\n').replace('export const ','const ').replace('export default ','return ')
out+='const schemas='+schema+'\nconst bench=(()=>{\n'+bench+'\n})()\n'
out+=(root/'dashboard-preview.js').read_text(encoding='utf-8').replace('\r\n','\n')
(root/'dashboard-preview.mjs').write_text(out,encoding='utf-8')
print(len(out),len(out.encode()))
stage=out.replace('export default {async fetch(r,bindings){','const preview={async fetch(r,bindings){')
assert 'export default' not in stage
(root/'stage.mjs').write_text(stage+'\n'+(root/'stage.js').read_text(encoding='utf-8').replace('\r\n','\n'),encoding='utf-8')
