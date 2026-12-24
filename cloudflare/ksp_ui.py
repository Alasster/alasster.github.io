from pathlib import Path

def ksp_client(data):
    dialog=Path(__file__).with_name('ksp-dialog.js').read_text()
    text=data.decode()
    changes=[
        ("  function paint() {",dialog+"\n  function paint() {"),
        ("        const targetUrl = freshJob.google_docs_url", "        if(freshJob.storage==='d1')return openCabinetPlan(freshJob,button);\n        const targetUrl = freshJob.google_docs_url"),
        ("? 'КСП сохранён в Google Диске.'", "? (job.message || 'КСП готов')"),
        ("button.title = isDop\n          ?", "button.title = job.storage === 'd1' ? 'Открыть КСП из кабинета' : isDop\n          ?"),
        ("freshJob.google_docs_url ||", "freshJob.google_docs_url || freshJob.view_url ||"),
    ]
    for old,new in changes:
        assert text.count(old)==1,old
        text=text.replace(old,new)
    data=text.encode()
    return data
