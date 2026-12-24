const fields=[
 ['school','Школа'],['teacher','Педагог'],['date','Дата'],['grade','Класс'],
 ['subject','Предмет'],['section','Раздел'],['theme','Тема урока'],
 ['curriculum_goal','Цель обучения'],['lesson_goals','Цели урока'],['values','Ценности'],
 ['functional_literacy','Функциональная грамотность'],['ai_tools','Инструменты ИИ']
]
const blocks=[['teacher_actions','Действия педагога'],['student_actions','Действия учащихся'],['assessment','Оценивание'],['resources','Ресурсы']]
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const rich=s=>escape(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\r?\n/g,'<br>')
const details=(data,keys)=>'<dl>'+keys.map(([key,title])=>'<dt>'+title+'</dt><dd>'+rich(data[key])+'</dd>').join('')+'</dl>'
export function planPage(plan,download=false){
 const {header,stages}=plan
 const title=escape(header.theme)
 const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>КСП · '+title+'</title><style>'+
 'body{font:16px/1.55 system-ui,sans-serif;color:#172f42;max-width:960px;padding:4vw;margin:auto;overflow-wrap:anywhere}h1,h2{line-height:1.2;break-after:avoid}h2{border-top:2px solid #187973;padding-top:1em;color:#125d60}dl{display:grid;grid-template-columns:24% 1fr;gap:1em}dt{font-weight:bold}dd{margin:0}p{color:#187973;font-weight:650}@media(max-width:660px){dl{display:block}dd{margin-bottom:1em}}@media print{body{font-size:10pt;padding:0}dl{display:block}dt{break-after:avoid}dd{margin-bottom:8pt}}'+
 '</style></head><body><main><p>Краткосрочный план урока</p><h1>'+title+'</h1>'+details(header,fields)+
 stages.map(s=>'<section><h2>'+escape(s.stage_name)+'</h2>'+details(s,blocks)+'</section>').join('')+'</main></body></html>'
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; sandbox",...(download?{'Content-Disposition':'attachment; filename="lesson-plan.html"'}:{})}})
}
