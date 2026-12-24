"""Verify a read-only SQLite export against a fresh in-memory restore. No row logging."""
import sqlite3, pathlib, sys, collections, struct

def verify(path):
    src=sqlite3.connect(pathlib.Path(path).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
    dst=sqlite3.connect(':memory:')
    src.execute('pragma query_only=on')
    dst.execute('pragma foreign_keys=on')
    dst.execute('begin')
    dst.execute('pragma defer_foreign_keys=on')
    schema=list(src.execute("select name,sql from sqlite_schema where type='table' and name not like 'sqlite_%' order by rowid"))
    if src.execute("select count(*) from sqlite_schema where type in ('view','trigger')").fetchone()[0]:
        raise ValueError('unreviewed views/triggers')
    for name,stmt in schema:
        dst.execute(stmt)
    tables=[name for name,_ in schema]
    def check(condition,msg):
        if not condition: raise ValueError(msg)
    for db in (src,):
        check(db.execute('pragma integrity_check').fetchall()==[('ok',)],'source integrity')
        check(not db.execute('pragma foreign_key_check').fetchone(),'source references')
    def quote(s):return '"'+s.replace('"','""')+'"'
    def typed(row):
        return tuple((type(x).__name__,struct.pack('>d',x) if isinstance(x,float) else x) for x in row)
    total=0
    for table in tables:
        q=quote(table)
        cursor=src.execute('select * from '+q)
        placeholders=','.join('?' for col in cursor.description)
        dst.executemany('insert into '+q+' values('+placeholders+')',cursor)
    for stmt, in src.execute("select sql from sqlite_schema where type='index' and sql is not null"):
        dst.execute(stmt)
    if src.execute("select 1 from sqlite_schema where name='sqlite_sequence'").fetchone():
        dst.execute('delete from sqlite_sequence')
        dst.executemany('insert into sqlite_sequence values(?,?)',src.execute('select * from sqlite_sequence'))
        tables.append('sqlite_sequence')
    dst.commit()
    check(dst.execute('pragma integrity_check').fetchall()==[('ok',)],'restored integrity')
    check(not dst.execute('pragma foreign_key_check').fetchone(),'restored references')
    for t in tables:
        def rows(db):
            return collections.Counter(map(typed,db.execute('select * from '+quote(t))))
        original=rows(src)
        check(original==rows(dst),'row mismatch: '+t)
        total+=sum(original.values())
    def objects(db):
        return sorted(db.execute("select type,name,tbl_name,sql from sqlite_schema"))
    check(objects(src)==objects(dst),'schema mismatch')
    print(len(schema),'application tables,',total,'rows including sequences, exact restore OK')
    src.close()
    dst.close()
if __name__=='__main__':
    for arg in sys.argv[1:]:verify(arg)
