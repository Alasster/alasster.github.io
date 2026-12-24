def ksp_client(data):
    text=data.decode()
    changes=[
        ("? 'КСП сохранён в Google Диске.'", "? (job.message || 'КСП готов')"),
        ("button.title = isDop\n          ?", "button.title = job.storage === 'd1' ? 'Открыть КСП из кабинета' : isDop\n          ?"),
        ("freshJob.google_docs_url ||", "freshJob.google_docs_url || freshJob.view_url ||"),
    ]
    for old,new in changes:
        assert text.count(old)==1,old
        text=text.replace(old,new)
    data=text.encode()
    return data
