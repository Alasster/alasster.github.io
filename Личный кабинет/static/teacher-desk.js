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
  let exportRows=[];
  function setExportRows(rows){ exportRows=rows.slice(); }
  function exportAccounts(){
    const rows=exportRows;
    const eligible=rows.filter(u=>u.provisioned && u.role==='user' && u.class_name);
    const dialog=el('dialog','','desk-dialog'), form=el('form');
    const close=button('Закрыть',()=>dialog.close());
    const note=el('p');
    const save=button('Скачать Excel',()=>download(false),true);
    const issue=button('Выдать новые пароли',()=>download(true));
    form.append(el('h2','Экспорт Excel'),el('p',rows.length?
      'По текущим фильтрам выбрано '+rows.length+'. В файле будут ФИО, класс и логин. Действующие пароли скрыты.':
      'Нет пользователей по текущим фильтрам.'));
    if(rows.length) form.append(save);
    if(eligible.length) form.append(el('p','Для заранее созданных учеников ('+eligible.length+') можно добавить в файл новые временные пароли. Старые пароли перестанут работать, активные сеансы завершатся.'),issue);
    form.append(note,close);
    let url;
    async function download(reset){
      if(reset && !confirm('Заменить пароли и завершить сеансы у '+eligible.length+' учеников? В том числе будут заменены пароли, которые они меняли сами.'))return;
      save.disabled=issue.disabled=close.disabled=true;
      note.textContent='Подготовка файла…';
      try{
        const res=await request('/api/users/export',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({ids:rows.map(u=>u.id),issue_for:reset?eligible.map(u=>u.id):[]})});
        url=URL.createObjectURL(await res.blob());
        const a=el('a','Скачать файл ещё раз','desk-btn chosen');
        a.href=url;a.download=reset?'ALASSTER-access.xlsx':'ALASSTER-users.xlsx';
        form.replaceChildren(el('h2','Экспорт Excel'),el('p',reset?'Пароли заменены. Сохраните файл в защищённом месте. После закрытия окна эти пароли повторно получить нельзя.':'Пароли не изменены.'),a,close);
        a.click();
      }catch(err){
        note.textContent=err.message+(reset?' При обрыве связи проверьте результат перед повторной выдачей.':'');
      }finally{save.disabled=issue.disabled=close.disabled=false;}
    }
    dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
    dialog.onclose=()=>{if(url)URL.revokeObjectURL(url);dialog.remove();};
    dialog.append(form);document.body.append(dialog);dialog.showModal();
  }
  function drawTabs(){
    const items=[['students','Ученики'],['users','Пользователи'],['teachers','Учителя']];
    tabs.replaceChildren(...items.map(([key,label])=>button(label,()=>selectTab(key),key===tab)),
      button('+ Добавить',()=>addAccount(false),true),button('Импорт Excel',()=>addAccount(true)),button('Экспорт Excel',exportAccounts));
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
    panel.replaceChildren(el('b',initials.toUpperCase(),'desk-avatar'),pair(user.display_name||user.username,user.student_login || user.username),toggle);
    if(user.student_login){panel.append(el('small','Для входа используйте шестизначный логин.','desk-note'));}
    else if(user.username.endsWith('@school.invalid')){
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
  let grades=[],plans=[],selected='',letter='',quarter='',expanded=false,ready=false,busy=false,version=0;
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
  // The weekly grid stores slots, never a stale copy of a lesson.
  const days=['','Понедельник','Вторник','Среда','Четверг','Пятница'];
  const weekNav=by('week-nav'), weekList=by('week-list');
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Almaty',hourCycle:'h23',weekday:'short',hour:'2-digit',minute:'2-digit'});
  function now(){
    const parts=Object.fromEntries(clock.formatToParts(new Date()).map(x=>[x.type,x.value]));
    return {day:['','Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts.weekday),min:60*Number(parts.hour)+Number(parts.minute)};
  }
  let week=[],day=Math.min(now().day,5)===now().day?now().day:1,followDay=true,weekLoaded=false;
  const duration=s=>s.weekday===1 && s.period===1?30:s.weekday===2 && s.period===8?35:40;
  const hhmm=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':');
  const range=s=>hhmm(s.start_min)+' – '+hhmm(s.start_min+duration(s));
  const label=s=>s.grade.match(/^\d+/)?.[0]+s.letter+(s.id==='variant-10a' && s.grade.startsWith('10') && s.letter==='А'?'-вар':'');
  const active=(s,time)=>s.weekday===time.day && time.min>=s.start_min && time.min<s.start_min+duration(s);
  function upcoming(time){
    const pos=(time.day-1)*1440+time.min;
    let best=null,wait=Infinity;
    for(const s of week){
      const delta=((s.weekday-1)*1440+s.start_min-pos+10080)%10080;
      if(delta && delta<wait){best=s;wait=delta;}
    }
    return best;
  }
  function topic(s){
    if(!canManageUsers)return s.lesson;
    const grade=gradeBy(s.grade);
    return grade && current(grade,s.letter);
  }
  function manage(s){
    selected=s.grade;letter=s.letter;expanded=true;quarter=topic(s)?.q||'';
    render();requestSectionNavigation('lessons');
  }
  async function readWeek(){
    if(canManageUsers)return;
    try{
      const data=await (await request('/api/class-week')).json();
      if(canManageUsers)return;
      week=data;weekLoaded=true;drawWeek();
    }catch(error){weekList.replaceChildren(el('p',error.message),button('Повторить',readWeek));}
  }
  function drawWeek(){
    if(!weekLoaded)return;
    const time=now();
    if(followDay)day=time.day<=5?time.day:1;
    weekNav.replaceChildren(...days.slice(1).map((name,i)=>{
      const b=button(['Пн','Вт','Ср','Чт','Пт'][i],()=>{day=i+1;followDay=false;drawWeek();},day===i+1,name);
      b.setAttribute('aria-pressed',String(day===i+1));return b;
    }));
    if(canManageUsers)weekNav.append(button('+ Занятие',()=>editSlot(),true));
    weekList.replaceChildren(line(el('h2',days[day]),el('small','Астана · '+hhmm(time.min))));
    const slots=week.filter(s=>s.weekday===day);
    if(!slots.length)weekList.append(el('p',canManageUsers?'Нет занятий. Добавьте урок для этого дня.':'Занятий на этот день нет.'));
    for(const s of slots){
      const row=topic(s), live=active(s,time);
      const title=row?.title||'Урок не назначен';
      const info=[s.grade,row && descriptionForWeek(row),canManageUsers && row && !visible(row) && 'Скрыт',live && 'Сейчас'].filter(Boolean).join(' · ');
      const entry=box('week-row'+(live?' live':''),pair(range(s),'Урок '+s.period),el('b',label(s),'week-class'),pair(title,info));
      if(live)entry.setAttribute('aria-current','time');
      const actions=line();
      if(canManageUsers){
        actions.append(button(row?'К уроку':'Назначить',()=>manage(s)),button('•••',()=>editSlot(s),false,'Изменить занятие '+label(s)+' '+hhmm(s.start_min)));
      }else if(row)actions.append(link('К уроку',row.href));
      entry.append(actions);
      weekList.append(entry);
    }
    weekList.append(el('small','Еженедельно · 40 минут. В понедельник первый урок — 30 минут, во вторник восьмой — 35 минут.'));
  }
  const descriptionForWeek=r=>[r.q,r.number!=null?'№ '+r.number:''].filter(Boolean).join(' · ');
  function editSlot(old){
    const dlg=el('dialog','','desk-dialog week-edit'),form=el('form');
    form.append(el('h2',old?'Изменить занятие':'Новое занятие'));
    const field=(title,node)=>{
      const label=el('label',title);
      node.required=true;node.className='field';label.append(node);form.append(label);
      return node;
    };
    function select(title,options,value){
      const node=el('select');node.dataset.customized='true';
      options.forEach(([k,name])=>node.add(new Option(name,k,false,k===value)));
      return field(title,node);
    }
    const wd=select('День недели',days.slice(1).map((n,i)=>[i+1,n]),old?.weekday||day);
    const numbers=Array.from({length:14},(_,i)=>i+1);
    const free=numbers.find(n=>!week.some(s=>s.weekday===day && s.period===n));
    const period=select('Номер по звонкам',numbers.map(n=>[n,'Урок '+n]),old?.period||free||1);
    const start=field('Начало · Астана',el('input'));start.type='time';
    const suggest=()=>{
      const n=Number(period.value);
      const bells=+wd.value===1?[480,515,565,610,660,705,750,795]:[480,525,575,620,670,715,760,805];
      return hhmm(bells[n-1]??bells[7]+45*(n-8));
    };
    start.value=old?hhmm(old.start_min):suggest();
    let manual=!!old;
    start.oninput=()=>{manual=true;};
    wd.onchange=period.onchange=()=>{if(!manual)start.value=suggest();};
    const levels=grades.filter(g=>/^\d/.test(g.name)).map(g=>[g.name,g.name]);
    const grade=select('Параллель',levels,old?.grade||selected);
    const lit=select('Литера',[['','Выберите литеру'],...choices.map(l=>[l,l])],old?.letter||letter);
    const preview=el('small','','desk-inset'),msg=el('div');msg.setAttribute('role','status');
    const values=()=>{
      const [h,m]=start.value.split(':').map(Number);
      return {id:old?.id,revision:old?.revision,weekday:+wd.value,period:+period.value,start_min:h*60+m,grade:grade.value,letter:lit.value};
    };
    function show(){
      const s=values();
      preview.textContent=start.value?range(s)+' · '+duration(s)+' мин · '+(topic(s)?.title||'Тема появится после назначения'):'Укажите время начала';
    }
    form.oninput=show;form.onchange=show;show();
    const save=button('Сохранить',()=>{},true);save.type='submit';
    const close=button('Отмена',()=>dlg.close());
    const remove=old?button('Удалить',()=>{
      if(confirm('Убрать занятие '+label(old)+' из еженедельного расписания? Назначения уроков сохранятся.'))persist({...old,remove:true});
    }):null;
    const actions=line(remove,close,save);
    async function persist(payload){
      if(busy)return;
      busy=true;version++;msg.textContent='Сохранение…';
      form.querySelectorAll('button,input,select').forEach(n=>n.disabled=true);
      try{
        const res=await request('/api/teaching-plan/slot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        week=(await res.json()).week;
        day=payload.weekday;followDay=false;dlg.close();
      }catch(e){msg.textContent=e.message;}
      finally{
        busy=false;
        form.querySelectorAll('button,input,select').forEach(n=>n.disabled=false);
        render();
      }
    }
    form.onsubmit=e=>{e.preventDefault();persist(values());};
    form.append(preview,msg,actions);
    dlg.append(form);dlg.oncancel=e=>{if(busy)e.preventDefault();};dlg.onclose=()=>dlg.remove();
    document.body.append(dlg);dlg.showModal();
  }
  function liveCard(hero){
    const time=now(),slot=week.find(s=>active(s,time)),next=upcoming(time);
    if(!weekLoaded){hero.append(el('small','Загрузка расписания…'));return;}
    if(slot){
      const row=topic(slot);
      hero.append(line(el('strong','● Сейчас · '+label(slot),'week-live'),el('small',range(slot))),
        el('h2',row?.title||'Урок не назначен'),
        el('small',[slot.grade,descriptionForWeek(row||{}),row && !visible(row) && 'Скрыт'].filter(Boolean).join(' · ')));
      const ksp=row?.node.querySelector('.lesson-ksp-button');
      hero.append(line(studentLink(row),ksp?button('КСП',()=>ksp.click()):null,
        button(row?'Сменить тему':'Назначить',()=>manage(slot))));
    }else{
      hero.append(el('h2',week.length?'Сейчас занятий нет':'Заполните расписание'),
        button('К расписанию',()=>{followDay=true;drawWeek();requestSectionNavigation('schedule');},true));
    }
    if(next){
      const when=(next.weekday===time.day && next.start_min>time.min?'сегодня':days[next.weekday].toLowerCase());
      const nextBox=button('Далее · '+when+' · '+hhmm(next.start_min)+' · '+label(next)+' · '+(topic(next)?.title||'Без темы'),()=>{
        day=next.weekday;followDay=false;drawWeek();requestSectionNavigation('schedule');
      });
      nextBox.classList.add('week-next');hero.append(nextBox);
    }
  }
  let lastMinute='';
  setInterval(()=>{
    if(document.hidden || !weekLoaded)return;
    const time=now(),key=time.day+'-'+time.min;
    if(key===lastMinute)return;
    lastMinute=key;
    if(canManageUsers && grades.length)summary();
    drawWeek();
    if(!canManageUsers && currentSection==='schedule')readWeek();
  },1000);
  function summary(){
    const hero=box('desk-card desk-current',el('h3','Текущий урок'));
    const list=box('desk-card',el('h3','Уроки по параллелям'));
    liveCard(hero);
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
    const scheduled=/^\d/.test(g.name);
    const letters=scheduled
      ? [...new Set(week.filter(s=>s.grade===g.name && s.letter).map(s=>s.letter))].sort((a,b)=>a.localeCompare(b,'ru'))
      : choices;
    if(letter && weekLoaded && !letters.includes(letter)){
      letter='';quarter='';
    }
    const row=current(g,letter);
    if(!g.groups.some(q=>q.name===quarter))quarter=row?.q||g.groups[0]?.name;
    summary();drawWeek();
    const head=line(...grades.map(item=>button(item.name,()=>{
      selected=item.name;letter='';quarter='';expanded=false;render();
    },g===item)));
    const lettersBtn=button(expanded?'Скрыть литеры':'Литеры'+(letter?' · '+letter:''),()=>{expanded=!expanded;render();});
    lettersBtn.setAttribute('aria-expanded',String(expanded));
    head.append(lettersBtn);
    const preview=studentLink(row);if(preview)head.append(preview);
    controls.replaceChildren(head);
    if(expanded){
      const available=letters.map(l=>{
        const b=button(l,()=>{letter=l;quarter='';render();},letter===l);
        if(assigned(g,l))b.classList.add('exception');
        return b;
      });
      if(!letters.length)available.push(el('small',weekLoaded?'В расписании нет занятий для этой параллели.':'Загрузка расписания…'));
      controls.append(line(button('Все классы',()=>{letter='';quarter='';render();},!letter),...available));
    }
    const target=letter?classLabel(g,letter)+(assigned(g,letter)?' · Отдельно':' · Общий урок'):'Общий урок';
    controls.append(box('desk-inset desk-line',pair(target+' · '+description(row),row?.title||'Выберите урок в списке'),arrows(g,letter)));
    const periods=el('select','','role-select');
    periods.setAttribute('aria-label','Выбрать четверть');
    g.groups.forEach(q=>periods.add(new Option(q.name,q.name,false,q.name===quarter)));
    periods.onchange=()=>{quarter=periods.value;render();};
    const exceptions=plans.filter(p=>p.grade===g.name && p.letter);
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
    if(g.name.startsWith('10 '))actions.append(el('small','Направление 10 класса определяется по расписанию этой литеры.'));
    if(scheduled && letters.length)actions.append(el('small','В расписании · '+letters.map(l=>classLabel(g,l)).join(', ')));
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
      plans=data.assignments;week=data.week||[];weekLoaded=true;ready=true;render();
    }catch(e){
      if(id!==version)return;
      ready=false;
      weekList.replaceChildren(el('p',e.message),button('Повторить',reload));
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
        section.querySelector('.lesson-topic-list').append(...Array.from(nodes).reverse());
        return {name:q.name,node:section};
      });
      return {name:item.name,card,groups,rows,top};
    }).filter(g=>g.rows.length).sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));
    grid.querySelectorAll('.lesson-visibility-toggle').forEach(n=>n.setAttribute('aria-checked',n.getAttribute('aria-pressed')));
    if(!grades.length){overview.textContent=weekList.textContent='В каталоге пока нет уроков.';return;}
    grid.classList.add('desk-grid');
    render();reload();
  }
  window.addEventListener('focus',()=>{if(grades.length && !busy)reload();else if(!canManageUsers && currentSection==='schedule')readWeek();});
  window.TeacherDesk={setExportRows,catalog,profile,matches,refresh:render,readWeek};
})();
