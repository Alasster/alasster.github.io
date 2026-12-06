/* Compact, accessible student indicators for live monitoring. */
(() => {
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={
    writing:'<path d="m16 3 5 5-12 12-6 1 1-6Z"/><path d="m14 5 5 5"/>',
    done:'<path d="m5 12 4 4L20 5"/>',
    wait:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    play:'<path d="m8 4 12 8-12 8Z"/>',
    blocked:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    away:'<path d="M3 3l18 18M10.5 10.5a2 2 0 0 0 3 3M9 5.5A11 11 0 0 1 21 12a16 16 0 0 1-3 3M6 6a16 16 0 0 0-3 6c3 6 9 8 15 5"/>',
    warning:'<path d="m12 3 10 18H2Z"/><path d="M12 8v6m0 3v1"/>',
    duplicate:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>'
  };
  function badge(icon,label,tone,count='') {
    const colors={green:['#158267','#e2f3ed'],blue:['#4259d5','#e8ecff'],amber:['#a85a07','#fff2d5'],red:['#c53636','#ffe9e9']};
    const [color,bg]=colors[tone];
    return `<span class="live-status-icon" tabindex="0" role="img" title="${esc(label)}" aria-label="${esc(label)}" style="display:inline-flex;align-items:center;justify-content:center;gap:3px;flex:0 0 auto;min-width:25px;height:25px;padding:0 ${count?'5':'0'}px;box-sizing:border-box;border:1px solid ${color}33;border-radius:8px;background:${bg};color:${color};font-size:10px;font-weight:800;line-height:1"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[icon]}</svg>${count?`<span aria-hidden="true">${esc(count)}</span>`:''}</span>`;
  }
  function render(student,statusLabel) {
    const state={in_progress:['writing','green'],submitted:['done','green'],time_expired:['wait','amber'],approved:['play','blue'],blocked:['blocked','red'],removed:['blocked','red']}[student.status]||['wait','blue'];
    let html=badge(state[0],statusLabel,state[1]);
    if(student.is_away)html+=badge('away','Свернул окно','amber');
    const count=Math.max(0,Number(student.tab_switches_count)||0);
    if(count)html+=badge('warning',`Уходов: ${count}`,'red',count);
    if(student.is_duplicate_flag)html+=badge('duplicate','Повторный вход','amber');
    return `<div class="live-status-icons" style="display:inline-flex;align-items:center;gap:4px;flex-wrap:nowrap;white-space:nowrap">${html}</div>`;
  }
  window.LiveStatusBadges={render};
})();
