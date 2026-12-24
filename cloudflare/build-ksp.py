"""Build synthetic D1 replay for the private editor. No credentials or plan content."""
from pathlib import Path
import json,sys
from ksp_ui import ksp_client
root=Path(__file__).resolve().parent
src=Path(sys.argv[1]) if len(sys.argv)>1 else root.parent/'Личный кабинет'/'static'/'ksp.js'
build=(root/'bundle.py').read_text().split("visit('backend')")[0]
exec(compile(build,'bundle','exec'))
visit('ksp')
visit('integrations')
out=''.join("import * as lib_"+k+" from 'node:"+k+"'\n" for k in sorted(native))+''.join(modules.values())
schema=[x.strip() for x in (root/'ksp.sql').read_text().split(';') if x.strip()]
out+='const schema='+json.dumps(schema)+'\nconst uiCode='+json.dumps(ksp_client(src.read_bytes()).decode(),ensure_ascii=False)+'\n'+(root/'ksp-preview.js').read_text()
(root/'ksp-preview.mjs').write_text(out)
