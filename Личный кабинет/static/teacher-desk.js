(() => {
  'use strict';
  const by = id => document.getElementById(id);
  function el(tag, text='', cls='') {
    const node=document.createElement(tag);
    node.className=cls;
    node.textContent=text;
    return node;
  }
  function box(cls,...items) {
    const node=el('div','',cls);
    node.append(...items.filter(Boolean));
    return node;
  }
  const line=(...items)=>box('desk-line',...items);
  const pair=(title,desc)=>box('desk-pair',el('strong',title),el('small',desc));
  function button(label, fn, active=false, hint='') {
    const b=el('button',label,'desk-btn'+(active?' chosen':''));
    b.type='button';
    if(hint){b.title=hint;b.setAttribute('aria-label',hint);}
    b.addEventListener('click',fn);
    return b;
  }
  function link(title,href) {
    const a=el('a',title,'desk-btn chosen');
    a.href=href;a.target='_blank';a.rel='noopener noreferrer';
    return a;
  }
  async function request(url, options={}) {
    const res=await fetch(url,{cache:'no-store',...options});
    if(!res.ok){
      const data=await res.json().catch(()=>({}));
      throw Error(typeof data.detail==='string'?data.detail:'Не удалось выполнить запрос. Обновите страницу.');
    }
    return res;
  }
  const panel=by('desk-person'), tabs=by('desk-tabs'), source=by('desk-source');
  let tab='students';
  function matches(u) {
    const group=u.role==='teacher'?'teachers':u.role==='user' && u.class_name?.trim()?'students':'users';
    return group===tab && (!source.value || Number(source.value)===Number(!!u.provisioned));
  }
  function selectTab(next) {
    tab=next;
    by('users-class-filter').value='';
    by('users-search-input').value='';
    source.value='';
    source._syncCustomSelect?.();
    by('users-class-filter')._syncCustomSelect?.();
    drawTabs();
    applyUsersFilterAndSort();
  }
  function drawTabs(){
    const items=[['students','Ученики'],['users','Пользователи'],['teachers','Учителя']];
    tabs.replaceChildren(...items.map(([key,label])=>button(label,()=>selectTab(key),key===tab)),
      button('+ Добавить',()=>addAccount(false),true),button('Импорт Excel',()=>addAccount(true)));
  }
  source.addEventListener('change',()=>applyUsersFilterAndSort());
  function profile(user) {
    if(!user)return;
    const form=by('profile-form');
    if(!panel.childElementCount)form.hidden=true;
    const initials=[user.first_name,user.last_name].map(x=>x?.[0]||'').join('')||user.username[0];
    const toggle=button('Профиль',()=>{
      form.hidden=!form.hidden;
      toggle.setAttribute('aria-expanded',String(!form.hidden));
      if(!form.hidden)by('profile-first-name').focus();
    });
    toggle.setAttribute('aria-expanded',String(!form.hidden));
    panel.replaceChildren(el('b',initials.toUpperCase(),'desk-avatar'),pair(user.display_name||user.username,user.username),toggle);
    if(user.username.endsWith('@school.invalid')){
      panel.append(el('small','Это учебный логин без почтового ящика. Если вы ещё используете начальный пароль, смените его в профиле.','desk-note'));
    }
    if(user.role==='superadmin')drawTabs();
    if(user.role==='user'){
      request('/api/my-lessons').then(r=>r.json()).then(rows=>{
        by('desk-assigned').replaceChildren(...rows.map(r=>line(pair(r.grade,r.title),link('К уроку',r.href))));
      }).catch(()=>{by('desk-assigned').textContent='Не удалось загрузить назначенные уроки.';});
    }
  }
  function addAccount(importing){
    const dialog=el('dialog','','desk-dialog');
    const form=el('form');
    const kind=importing?'student':({students:'student',teachers:'teacher',users:'user'})[tab];
    const field=(label,name,type='text')=>{
      const input=el('input');input.type=type;input.name=name;input.required=true;input.className='field';
      const wrap=el('label',label);wrap.append(input);form.append(wrap);
      return input;
    };
    form.append(el('h2',importing?'Импорт учеников':{student:'Добавить ученика',teacher:'Добавить учителя',user:'Добавить пользователя'}[kind]));
    if(importing){
      form.append(el('p','Первый лист Excel, до 200 учеников. Столбцы по порядку'),pair('Номер  |  Фамилия Имя  |  Класс','1   ·   Иванов Артём   ·   9 А'));
      const template=link('Скачать шаблон Excel','/api/users/roster-template');
      template.download='ALASSTER-template.xlsx';form.append(template);
      field('Выберите файл .xlsx','roster','file').accept='.xlsx';
    }else{
      field('Фамилия Имя','full_name').maxLength=80;
      if(kind==='student')field('Класс с буквой','group').placeholder='9 А';
    }
    const result=el('div','','desk-preview');
    const msg=el('div');msg.setAttribute('role','status');
    const close=button('Закрыть',()=>dialog.close());
    const submit=button('Проверить',()=>{},true);submit.type='submit';
    form.append(el('small','Логин в формате email служит только для входа. После создания скачайте Excel с паролями и передайте данные каждому отдельно.'),result,msg,line(close,submit));
    dialog.append(form);document.body.append(dialog);
    let fingerprint='',downloadURL='';
    form.oninput=()=>{fingerprint='';submit.textContent='Проверить';result.replaceChildren();msg.textContent='';};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(submit.disabled||downloadURL)return;
      const data=new FormData(form);
      data.set('kind',kind);data.set('confirm',fingerprint);
      form.querySelectorAll('input,button').forEach(n=>n.disabled=true);
      msg.textContent=fingerprint?'Создание аккаунтов…':'Проверка…';
      try{
        const res=await request('/api/users/provision',{method:'POST',body:data});
        if(!fingerprint){
          const data=await res.json();
          fingerprint=data.fingerprint;
          result.replaceChildren(...data.preview.map(r=>el('div',r.join('  '))));
          msg.textContent='Проверьте данные. Записей: '+data.preview.length;
          submit.textContent='Создать и скачать Excel';
        }else{
          downloadURL=URL.createObjectURL(await res.blob());
          const a=el('a','Скачать Excel повторно','desk-btn chosen');
          a.href=downloadURL;a.download='ALASSTER-access.xlsx';
          msg.textContent='Аккаунты созданы. После закрытия начальные пароли больше не показываются. При первом входе их следует сменить в профиле.';
          submit.replaceWith(a);a.click();
          selectTab(importing?'students':tab);
          await loadUsers();
        }
      }catch(err){msg.textContent=err.message;}
      finally{
        close.disabled=false;
        if(!downloadURL)form.querySelectorAll('input,button').forEach(n=>n.disabled=false);
      }
    };
    dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
    dialog.onclose=()=>{if(downloadURL)URL.revokeObjectURL(downloadURL);dialog.remove();};
    dialog.showModal();
  }

  const grid=by('lesson-catalog-grid'), overview=by('desk-overview'), controls=by('desk-controls');
  const aside=el('aside','','desk-aside');
  const choices=Array.from(by('profile-class-letter').options,o=>o.value).filter(Boolean);
  let grades=[],plans=[],classes=[],selected='',letter='',quarter='',expanded=false,ready=false,busy=false,version=0;
  const gradeBy=name=>grades.find(g=>g.name===name);
  const assigned=(g,l='')=>plans.find(p=>p.grade===g.name && p.letter===l);
  const current=(g,l='')=>g.rows.find(r=>r.path===(assigned(g,l)||assigned(g))?.path);
  const visible=r=>r && !r.node.classList.contains('is-lesson-hidden') && !r.section.classList.contains('is-quarter-hidden');
  const description=r=>r ? r.q+' · № '+(r.number??'—')+(visible(r)?'':' · Скрыт') : 'Урок не назначен';
  const classLabel=(g,l)=>l?(g.name.match(/^\d+/)?.[0]||g.name)+l:g.name;
  function studentLink(row){
    return row && visible(row)?link('Вид ученика',row.href):null;
  }
  function arrows(g,l){
    const rows=g.rows.filter(visible);
    const cur=current(g,l);
    const index=rows.indexOf(cur);
    function arrow(step){
      const target=rows[index+step];
      const b=button(step<0?'‹':'›',()=>assign(g,l,target),false,(step<0?'Предыдущий':'Следующий')+' урок · '+classLabel(g,l));
      b.disabled=!target||busy||!ready;
      return b;
    }
    return line(arrow(-1),el('b',String(cur?.number??'—')),arrow(1));
  }
  async function assign(g,l,row){
    if(busy||!ready)return;
    busy=true;version++;
    try{
      const res=await request('/api/teaching-plan',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({grade:g.name,letter:l,path:row?.path||''})});
      plans=(await res.json()).assignments;
      if(selected===g.name && letter===l)quarter=current(g,l)?.q||quarter;
    }catch(e){alert(e.message);}
    finally{busy=false;render();}
  }
  function summary(){
    const latest=plans.find(p=>gradeBy(p.grade)?.rows.some(r=>r.path===p.path));
    const g=latest && gradeBy(latest.grade);
    const row=g && current(g,latest.letter);
    const hero=box('desk-card desk-current',el('h3','Текущий урок'));
    const list=box('desk-card',el('h3','Уроки по параллелям'));
    if(row){
      const ksp=row.node.querySelector('.lesson-ksp-button');
      hero.append(el('small','Последнее назначение · '+classLabel(g,latest.letter)),el('h2',row.title),
        el('small',description(row)+' · '+g.name),
        line(studentLink(row),ksp?button('КСП',()=>ksp.click()):null));
      const next=g.rows.slice(g.rows.indexOf(row)+1).find(visible);
      if(next)hero.append(el('small','Далее по программе · '+next.title,'desk-inset'));
    }else hero.append(el('p','Выберите урок звёздочкой или стрелкой рядом с параллелью.'),button('К урокам',()=>requestSectionNavigation('lessons'),true));
    grades.filter(g=>/^\d/.test(g.name)).forEach(g=>{
      const r=current(g);
      const go=button(g.name,()=>{
        selected=g.name;letter='';quarter=r?.q||'';expanded=false;render();requestSectionNavigation('lessons');
      });
      go.className='desk-plain';
      list.append(line(box('desk-pair',go,el('small',r?(visible(r)?'':'Скрыт · ')+r.title:'Не назначен')),arrows(g,'')));
    });
    overview.replaceChildren(hero,list);
  }
  function render(){
    if(!grades.length)return;
    const g=gradeBy(selected)||grades[0];selected=g.name;
    const row=current(g,letter);
    if(!g.groups.some(q=>q.name===quarter))quarter=row?.q||g.groups[0]?.name;
    summary();
    const head=line(...grades.map(item=>button(item.name,()=>{
      selected=item.name;letter='';quarter='';expanded=false;render();
    },g===item)));
    const lettersBtn=button(expanded?'Скрыть литеры':'Литеры'+(letter?' · '+letter:''),()=>{expanded=!expanded;render();});
    lettersBtn.setAttribute('aria-expanded',String(expanded));
    head.append(lettersBtn);
    const preview=studentLink(row);if(preview)head.append(preview);
    controls.replaceChildren(head);
    if(expanded){
      const available=choices.map(l=>{
        const b=button(l,()=>{letter=l;quarter='';render();},letter===l);
        if(assigned(g,l))b.classList.add('exception');
        return b;
      });
      controls.append(line(button('Все классы',()=>{letter='';quarter='';render();},!letter),...available));
    }
    const target=letter?classLabel(g,letter)+(assigned(g,letter)?' · Отдельно':' · Общий урок'):'Общий урок';
    controls.append(box('desk-inset desk-line',pair(target+' · '+description(row),row?.title||'Выберите урок в списке'),arrows(g,letter)));
    const periods=el('select','','role-select');
    periods.setAttribute('aria-label','Выбрать четверть');
    g.groups.forEach(q=>periods.add(new Option(q.name,q.name,false,q.name===quarter)));
    periods.onchange=()=>{quarter=periods.value;render();};
    const exceptions=plans.filter(p=>p.grade===g.name && p.letter);
    const known=classes.filter(c=>String(c).trim().match(/^\d+/)?.[0]===g.name.match(/^\d+/)?.[0]);
    const extra=box('desk-card',el('h3','Исключения · '+exceptions.length));
    if(!exceptions.length)extra.append(el('small','Отдельных назначений нет.'));
    for(const p of exceptions){
      const r=current(g,p.letter);
      extra.append(line(pair(classLabel(g,p.letter)+' · '+description(r),r?.title||'Урок недоступен'),
        button('↶',()=>assign(g,p.letter,null),false,'Вернуть '+classLabel(g,p.letter)+' к общему уроку')));
    }
    const actions=box('desk-card',el('h3','Быстрые действия'),el('small','★ Назначение действует для выбранного класса. Тумблер меняет видимость на сайте для всех классов.'));
    if(row){
      const toggle=row.node.querySelector('.lesson-visibility-toggle');
      const quick=button('',()=>{
        if(row.section.classList.contains('is-quarter-hidden'))return alert('Сначала включите видимость четверти.');
        toggle.click();
      });
      quick.className='neu-switch';
      quick.setAttribute('role','switch');
      quick.setAttribute('aria-label','Видимость текущего урока');
      quick.setAttribute('aria-checked',toggle.getAttribute('aria-pressed'));
      quick.setAttribute('aria-pressed',toggle.getAttribute('aria-pressed'));
      quick.append(el('span','','neu-switch-thumb'));
      actions.append(line(pair('Видимость урока',visible(row)?'Виден на сайте':'Скрыт'),quick));
    }
    if(row && !assigned(g,letter) && letter)actions.append(button('Закрепить за '+classLabel(g,letter),()=>assign(g,letter,row)));
    if(assigned(g,letter))actions.append(button(letter?'Вернуть к общему уроку':'Снять общее назначение',()=>assign(g,letter,null)));
    if(g.name.startsWith('10 '))actions.append(el('small','В профиле 10 класса отображаются оба направления, если для них назначены уроки.'));
    if(known.length)actions.append(el('small','Классы в профилях · '+known.join(', ')));
    aside.replaceChildren(extra,actions);
    for(const item of grades){
      item.card.hidden=item!==g;
      if(item!==g)continue;
      item.card.open=true;
      item.top.replaceChildren(el('h3','Уроки'),periods);
      item.groups.forEach(q=>q.node.hidden=q.name!==quarter);
      item.rows.forEach(r=>{
        r.node.classList.toggle('desk-current-row',r===row);
        r.star.textContent=r===row?'★':'☆';
        r.star.disabled=busy||!ready||!visible(r);
        r.star.setAttribute('aria-pressed',String(r===row));
      });
    }
    grid.append(aside);
  }
  async function reload(){
    if(busy)return;
    const id=++version;
    try{
      const data=await (await request('/api/teaching-plan')).json();
      if(id!==version)return;
      plans=data.assignments;classes=data.classes;ready=true;render();
    }catch(e){
      if(id!==version)return;
      ready=false;
      overview.replaceChildren(el('p',e.message),button('Повторить',reload));
      controls.prepend(button('Повторить загрузку назначений',reload));
    }
  }
  function catalog(items){
    const cards=grid.querySelectorAll('.lesson-class-card');
    grades=items.map((item,i)=>{
      const card=cards[i], top=line(), rows=[];
      card.querySelector('summary').after(top);
      const sections=card.querySelectorAll('.lesson-topic-group');
      const groups=(item.groups||item.quarters||[]).map((q,j)=>{
        const section=sections[j], nodes=section.querySelectorAll('.lesson-topic-row');
        q.lessons.forEach((lesson,n)=>{
          const node=nodes[n];
          const row={...lesson,node,section,q:q.name,path:lesson.file_path||decodeURIComponent(new URL(lesson.href).pathname.slice(1))};
          row.star=button('☆',()=>assign(gradeBy(item.name),letter,row),false,'Назначить · '+lesson.title);
          row.star.classList.add('desk-star');
          node.querySelector('.lesson-visibility-toggle').before(row.star);
          rows.push(row);
        });
        return {name:q.name,node:section};
      });
      return {name:item.name,card,groups,rows,top};
    }).filter(g=>g.rows.length).sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));
    grid.querySelectorAll('.lesson-visibility-toggle').forEach(n=>n.setAttribute('aria-checked',n.getAttribute('aria-pressed')));
    if(!grades.length){overview.textContent='В каталоге пока нет уроков.';return;}
    grid.classList.add('desk-grid');
    render();reload();
  }
  window.addEventListener('focus',()=>{if(grades.length && !busy)reload();});
  window.TeacherDesk={catalog,profile,matches,refresh:render};
})();
