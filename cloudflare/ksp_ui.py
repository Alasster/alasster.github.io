from pathlib import Path

def ksp_client(data):
    dialog=Path(__file__).with_name('ksp-dialog.js').read_text(encoding='utf-8')
    text=data.decode('utf-8').replace('\r\n','\n')
    changes=[
        ("      button.setAttribute('aria-label', button.title);", """      button.setAttribute('aria-label', button.title);
      let copy=button.nextElementSibling;
      if(!copy?.classList.contains('ksp-local-copy'))copy=null;
      if(canUseKsp && ready && job.copy_url){
        if(!copy){
          copy=document.createElement('button');
          copy.type='button';
          copy.className='button button-ghost ksp-local-copy';
          button.after(copy);
        }
        copy.textContent=isDop?'Копия Доп':'Копия КСП';
        copy.title='Открыть исходный план из кабинета без изменений из Google Документов';
        copy.onclick=()=>openCabinetPlan({...job,view_url:job.copy_url},copy);
      }else if(copy)copy.remove();"""),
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
