"""Offline only. Rebuild the actual staging schema from scratch, preserving rowids."""
import pathlib,sqlite3,sys,struct
from contextlib import closing
HERE=pathlib.Path(__file__).resolve().parent
def require(test,detail):
    if not test: raise ValueError(detail)
def tables(c):
    return [name for name, in c.execute("select name from sqlite_schema where type='table' and name not like 'sqlite_%' order by rowid")]
def quote(name):return '"'+name.replace('"','""')+'"'
def exact(row):
    return tuple((type(x),struct.pack('>d',x) if type(x)==float else x) for x in row)
def metadata(c,t):
    def pragma(kind,name):return c.execute('select * from pragma_'+kind+'(?)',(name,)).fetchall()
    return (pragma('table_xinfo',t),pragma('foreign_key_list',t),[(i,pragma('index_xinfo',i[1])) for i in pragma('index_list',t)])
def run(kind,path):
    with closing(sqlite3.connect(pathlib.Path(path).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)) as src, closing(sqlite3.connect(':memory:')) as dst:
        src.execute('pragma query_only=on')
        dst.execute('pragma foreign_keys=on')
        dst.executescript((HERE/(kind+'.sql')).read_text(encoding='utf8'))
        require(tables(src)==tables(dst),'unexpected tables')
        count=0
        with dst:
            for t in tables(src):
                require(metadata(src,t)==metadata(dst,t),'metadata '+t)
                fields=src.execute('select * from pragma_table_info(?)',(t,)).fetchall()
                rowid=not any(f[2].upper()=='INTEGER' and f[5]==1 and sum(bool(col[5]) for col in fields)==1 for f in fields)
                cols=(['rowid'] if rowid else [])+[f[1] for f in fields]
                names=','.join(map(quote,cols))
                q='INSERT INTO '+quote(t)+'('+names+') VALUES('+','.join('?'*len(cols))+')'
                require(len(cols)<=100,'too many parameters')
                for row in src.execute('SELECT '+names+' FROM '+quote(t)+' ORDER BY rowid'):
                    require(all(not isinstance(x,int) or abs(x)<2**53 for x in row),'unsafe JS number')
                    require(sum(len(x.encode()) if isinstance(x,str) else len(x) if isinstance(x,bytes) else 8 for x in row)<1900000,'oversize row')
                    dst.execute(q,row)
                    count+=1
        for t in tables(src)+(['sqlite_sequence'] if kind=='cabinet' else []):
            sql='SELECT rowid,* FROM '+quote(t)+' ORDER BY rowid'
            require(list(map(exact,src.execute(sql)))==list(map(exact,dst.execute(sql))),'data mismatch '+t)
        for c in (src,dst):
            require(c.execute('pragma integrity_check').fetchall()==[('ok',)],'integrity')
            require(not c.execute('pragma foreign_key_check').fetchone(),'references')
        print(kind,len(tables(src)),count,'rows verified including rowid, values, types and indexes')
if __name__=='__main__':
    for name,path in zip(('cabinet','generator'),sys.argv[1:],strict=True):run(name,path)
