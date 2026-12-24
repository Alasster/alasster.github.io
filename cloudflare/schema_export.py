"""For the two reviewed ALASSTER schema versions only. Never export application rows."""
import re,sqlite3,sys,pathlib
def export(path,expected):
 db=sqlite3.connect(pathlib.Path(path).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
 sql=[r[0] for r in db.execute("select sql from sqlite_schema where type in ('table','index') and sql is not null and name not like 'sqlite_%' order by type desc,rowid")]
 if len(sql)!=expected:raise ValueError('review changed schema')
 statements=[re.sub(r'--[^\n]*','',s) for s in sql]
 result='\n'.join(' '.join(s.split())+';' for s in statements)+'\n'
 clean=sqlite3.connect(':memory:')
 clean.executescript(result)
 def meta(c):
  return [(n,list(c.execute('select * from pragma_table_info(?)',(n,))),list(c.execute('select * from pragma_foreign_key_list(?)',(n,))),list(c.execute('select * from pragma_index_list(?)',(n,)))) for n, in c.execute("select name from sqlite_schema where type='table' order by name")]
 if meta(clean)!=meta(db):raise ValueError('schema mismatch')
 return result
if __name__=='__main__':
 for name,path,count in zip(['cabinet','generator'],sys.argv[1:],[15,26],strict=True):
  pathlib.Path(__file__).with_name(name+'.sql').write_text(export(path,count),encoding='utf8')
