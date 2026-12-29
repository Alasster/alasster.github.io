/* ==========================================================================
   ALASSTER — Q3 ANIMATED SVG SCENES
   Чистые анимированные векторные сцены действия (без лишнего текста и белой подложки).
   ========================================================================== */
(function () {
  'use strict';

  const S = (window.Q2_SCENES = window.Q2_SCENES || {});
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* 1. Строковая линейка: анимированный сканер / подъём среза */
  S['q3-string-ruler'] = function (cfg) {
    const text = String(cfg.text || 'PYTHON_9A');
    const start = cfg.sliceStart != null ? cfg.sliceStart : 0;
    const end = cfg.sliceEnd != null ? cfg.sliceEnd : 6;
    const chars = Array.from(text);
    const n = chars.length;
    const cellW = Math.min(38, Math.floor(396 / Math.max(n, 1)));
    const totalW = cellW * n;
    const ox = Math.round((440 - totalW) / 2);

    const cells = chars.map((ch, i) => {
      const x = ox + i * cellW;
      const inSlice = i >= start && i < end;
      const delay = (i * 0.14).toFixed(2);
      return `<g class="${inSlice ? 'q3-slice-cell' : 'q3-idle-cell'}" style="animation-delay:${delay}s">
        <text x="${x + cellW / 2}" y="78" text-anchor="middle" font-size="11" font-weight="700" fill="${inSlice ? '#4f46e5' : '#94a3b8'}">${i}</text>
        <rect x="${x + 2}" y="88" width="${cellW - 4}" height="46" rx="10" fill="${inSlice ? '#e0e7ff' : '#f8fafc'}" stroke="${inSlice ? '#4f46e5' : '#cbd5e1'}" stroke-width="${inSlice ? 2.2 : 1.5}"/>
        <text x="${x + cellW / 2}" y="117" text-anchor="middle" font-size="17" font-weight="800" font-family="monospace" fill="${inSlice ? '#312e81' : '#334155'}">${esc(ch)}</text>
        <text x="${x + cellW / 2}" y="152" text-anchor="middle" font-size="10" font-weight="600" fill="#94a3b8">${i - n}</text>
      </g>`;
    }).join('');

    const sx = ox + start * cellW + 2;
    const sw = Math.max(cellW - 4, (end - start) * cellW - 4);
    const scanStart = ox + 4;
    const scanEnd = ox + totalW - cellW + 4;

    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация строки и среза">
      <style>
        @keyframes q3Lift { 0%,100%{transform:translateY(0)} 40%,65%{transform:translateY(-14px)} }
        @keyframes q3Scan { 0%{transform:translateX(${scanStart}px);opacity:.2} 15%{opacity:.9} 85%{opacity:.9} 100%{transform:translateX(${scanEnd}px);opacity:.2} }
        @keyframes q3Bracket { 0%,100%{opacity:.35} 45%,65%{opacity:1} }
        .q3-slice-cell { animation: q3Lift 3.6s ease-in-out infinite; }
        .q3-scanner { animation: q3Scan 3.6s ease-in-out infinite; }
        .q3-bracket { animation: q3Bracket 3.6s ease-in-out infinite; }
      </style>
      <rect class="q3-scanner" x="0" y="84" width="${cellW - 8}" height="54" rx="12" fill="rgba(79,70,229,0.12)" stroke="#6366f1" stroke-width="1.5" stroke-dasharray="4 3"/>
      ${cells}
      <path class="q3-bracket" d="M ${sx} 166 L ${sx} 178 L ${sx + sw} 178 L ${sx + sw} 166" fill="none" stroke="#4f46e5" stroke-width="2.6" stroke-linecap="round"/>
      <text class="q3-bracket" x="${sx + sw / 2}" y="198" text-anchor="middle" font-size="13" font-weight="800" font-family="monospace" fill="#4f46e5">[${start}:${end}]</text>
    </svg>`;
  };

  /* 2. Преобразование строки: анимированная замена символов */
  S['q3-string-transform'] = function (cfg) {
    const src = String(cfg.src || '9A#ROBOT#08');
    const out = String(cfg.out || '9A — ROBOT — 08');
    const op = String(cfg.op || '.replace()');
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация преобразования строки">
      <style>
        @keyframes q3Beam { 0%{transform:translateX(-160px)} 100%{transform:translateX(160px)} }
        @keyframes q3PulseOut { 0%,35%{opacity:.35;transform:scale(.97)} 55%,90%{opacity:1;transform:scale(1)} 100%{opacity:.35;transform:scale(.97)} }
        @keyframes q3FlowDown { 0%{stroke-dashoffset:24} 100%{stroke-dashoffset:0} }
        .q3-beam { animation: q3Beam 2.8s ease-in-out infinite; }
        .q3-out { transform-origin: 220px 158px; animation: q3PulseOut 2.8s ease-in-out infinite; }
        .q3-flow { stroke-dasharray: 6 6; animation: q3FlowDown 1.2s linear infinite; }
      </style>
      <rect x="44" y="28" width="352" height="46" rx="14" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.8"/>
      <text x="220" y="57" text-anchor="middle" font-size="16" font-weight="800" font-family="monospace" fill="#334155">${esc(src)}</text>
      <line class="q3-flow" x1="220" y1="76" x2="220" y2="130" stroke="#4f46e5" stroke-width="2.6"/>
      <rect x="118" y="90" width="204" height="28" rx="14" fill="#e0e7ff" stroke="#4f46e5" stroke-width="1.6"/>
      <text x="220" y="109" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#312e81">${esc(op)}</text>
      <g class="q3-out">
        <rect x="44" y="136" width="352" height="46" rx="14" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/>
        <text x="220" y="165" text-anchor="middle" font-size="16" font-weight="800" font-family="monospace" fill="#166534">${esc(out)}</text>
      </g>
    </svg>`;
  };

  /* 3. Списки: анимированный append или анимированная сортировка */
  S['q3-list-memory'] = function (cfg) {
    const mode = cfg.mode || 'append';
    const items = cfg.items || [12, 7, 19, 4];
    if (mode === 'sort') {
      const sorted = [...items].sort((a, b) => cfg.desc ? b - a : a - b);
      const drawRow = (arr, y, fill, stroke, txt, cls) => arr.map((v, i) => `
        <g class="${cls}" style="animation-delay:${(i * 0.16).toFixed(2)}s">
          <rect x="${64 + i * 82}" y="${y}" width="66" height="44" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
          <text x="${97 + i * 82}" y="${y + 28}" text-anchor="middle" font-size="16" font-weight="800" font-family="monospace" fill="${txt}">${esc(v)}</text>
        </g>`).join('');
      return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация сортировки списка">
        <style>
          @keyframes q3Drop { 0%,25%{opacity:.25;transform:translateY(-14px)} 50%,85%{opacity:1;transform:translateY(0)} 100%{opacity:.25;transform:translateY(-14px)} }
          @keyframes q3Dash { 0%{stroke-dashoffset:20} 100%{stroke-dashoffset:0} }
          .q3-sorted-box { animation: q3Drop 3.4s ease-in-out infinite; }
          .q3-sort-arrow { stroke-dasharray: 5 5; animation: q3Dash 1.1s linear infinite; }
        </style>
        ${drawRow(items, 26, '#f8fafc', '#cbd5e1', '#334155', 'q3-src-box')}
        <line class="q3-sort-arrow" x1="220" y1="76" x2="220" y2="128" stroke="#4f46e5" stroke-width="2.6"/>
        <rect x="135" y="88" width="170" height="26" rx="13" fill="#e0e7ff" stroke="#4f46e5" stroke-width="1.5"/>
        <text x="220" y="105" text-anchor="middle" font-size="12" font-weight="800" font-family="monospace" fill="#312e81">${esc(cfg.op || 'sorted(a)')}</text>
        ${drawRow(sorted, 134, '#dcfce7', '#16a34a', '#166534', 'q3-sorted-box')}
      </svg>`;
    }
    const boxes = items.map((v, i) => `
      <text x="${56 + i * 74}" y="70" text-anchor="middle" font-size="11" font-weight="700" fill="#64748b">[${i}]</text>
      <rect x="${26 + i * 74}" y="80" width="60" height="48" rx="12" fill="#e0e7ff" stroke="#4f46e5" stroke-width="2"/>
      <text x="${56 + i * 74}" y="110" text-anchor="middle" font-size="16" font-weight="800" font-family="monospace" fill="#312e81">${esc(v)}</text>`).join('');
    const nx = 26 + items.length * 74;
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация добавления в список">
      <style>
        @keyframes q3Append { 0%{transform:translateX(46px);opacity:0} 25%,75%{transform:translateX(0);opacity:1} 100%{transform:translateX(46px);opacity:0} }
        .q3-new-el { animation: q3Append 3s ease-in-out infinite; }
      </style>
      ${boxes}
      <g class="q3-new-el">
        <text x="${nx + 30}" y="70" text-anchor="middle" font-size="11" font-weight="800" fill="#16a34a">[${items.length}]</text>
        <rect x="${nx}" y="80" width="60" height="48" rx="12" fill="#dcfce7" stroke="#16a34a" stroke-width="2.2" stroke-dasharray="5 3"/>
        <text x="${nx + 30}" y="110" text-anchor="middle" font-size="16" font-weight="800" font-family="monospace" fill="#166534">${esc(cfg.extra || '+25')}</text>
      </g>
      <text x="220" y="168" text-anchor="middle" font-size="13" font-weight="800" font-family="monospace" fill="#4f46e5">${esc(cfg.op || '.append()')}</text>
    </svg>`;
  };

  /* 4. Кортеж: замок + анимированная распаковка */
  S['q3-tuple-lock'] = function (cfg) {
    const fields = cfg.fields || ['"Алия"', '"9А"', '95'];
    const vars = cfg.vars || ['name', 'cls', 'score'];
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация распаковки кортежа">
      <style>
        @keyframes q3Unpack { 0%,20%{transform:translateY(-12px);opacity:.3} 45%,85%{transform:translateY(0);opacity:1} 100%{transform:translateY(-12px);opacity:.3} }
        @keyframes q3Flow { 0%{stroke-dashoffset:18} 100%{stroke-dashoffset:0} }
        .q3-var { animation: q3Unpack 3.2s ease-in-out infinite; }
        .q3-wire { stroke-dasharray: 5 4; animation: q3Flow 1.2s linear infinite; }
      </style>
      <rect x="28" y="24" width="384" height="60" rx="18" fill="#eef2ff" stroke="#4f46e5" stroke-width="2.2"/>
      <rect x="44" y="38" width="96" height="32" rx="9" fill="#ffffff" stroke="#a5b4fc"/><text x="92" y="59" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#312e81">${esc(fields[0])}</text>
      <rect x="152" y="38" width="96" height="32" rx="9" fill="#ffffff" stroke="#a5b4fc"/><text x="200" y="59" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#312e81">${esc(fields[1])}</text>
      <rect x="260" y="38" width="96" height="32" rx="9" fill="#ffffff" stroke="#a5b4fc"/><text x="308" y="59" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#312e81">${esc(fields[2])}</text>
      <text x="386" y="61" text-anchor="middle" font-size="19">🔒</text>
      <path class="q3-wire" d="M 92 86 L 92 132 M 200 86 L 200 132 M 308 86 L 308 132" stroke="#4f46e5" stroke-width="2"/>
      <g class="q3-var" style="animation-delay:0s"><rect x="40" y="136" width="104" height="36" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="1.8"/><text x="92" y="159" text-anchor="middle" font-size="12" font-weight="800" font-family="monospace" fill="#166534">${esc(vars[0])}</text></g>
      <g class="q3-var" style="animation-delay:.2s"><rect x="148" y="136" width="104" height="36" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="1.8"/><text x="200" y="159" text-anchor="middle" font-size="12" font-weight="800" font-family="monospace" fill="#166534">${esc(vars[1])}</text></g>
      <g class="q3-var" style="animation-delay:.4s"><rect x="256" y="136" width="104" height="36" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="1.8"/><text x="308" y="159" text-anchor="middle" font-size="12" font-weight="800" font-family="monospace" fill="#166534">${esc(vars[2])}</text></g>
    </svg>`;
  };

  /* 5. HTML DOM: анимированное дерево тегов */
  S['q3-html-dom'] = function (cfg) {
    const tags = cfg.tags || ['<header>', '<main>', '<footer>'];
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация дерева DOM">
      <style>
        @keyframes q3DomFlow { 0%{stroke-dashoffset:20} 100%{stroke-dashoffset:0} }
        @keyframes q3Node { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-4px)} }
        .q3-dom-line { stroke-dasharray: 5 5; animation: q3DomFlow 1.4s linear infinite; }
        .q3-dom-node { animation: q3Node 2.6s ease-in-out infinite; }
      </style>
      <rect x="165" y="18" width="110" height="32" rx="10" fill="#2563eb"/><text x="220" y="39" text-anchor="middle" font-size="13" font-weight="800" font-family="monospace" fill="#fff">&lt;html&gt;</text>
      <path class="q3-dom-line" d="M 195 50 L 120 82 M 245 50 L 319 82" stroke="#64748b" stroke-width="2"/>
      <rect x="60" y="82" width="120" height="32" rx="10" fill="#f1f5f9" stroke="#64748b" stroke-width="1.8"/><text x="120" y="103" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#334155">&lt;head&gt;</text>
      <rect x="259" y="82" width="120" height="32" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><text x="319" y="103" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#1d4ed8">&lt;body&gt;</text>
      <path class="q3-dom-line" d="M 120 114 L 120 148 M 289 114 L 228 148 M 319 114 L 319 148 M 349 114 L 392 148" stroke="#64748b" stroke-width="1.8"/>
      <rect x="52" y="148" width="136" height="34" rx="10" fill="#f8fafc" stroke="#cbd5e1"/><text x="120" y="170" text-anchor="middle" font-size="11.5" font-family="monospace" fill="#475569">&lt;title&gt;</text>
      <g class="q3-dom-node" style="animation-delay:0s"><rect x="196" y="148" width="76" height="34" rx="10" fill="#dcfce7" stroke="#16a34a" stroke-width="1.6"/><text x="234" y="170" text-anchor="middle" font-size="10.5" font-weight="800" font-family="monospace" fill="#166534">${esc(tags[0])}</text></g>
      <g class="q3-dom-node" style="animation-delay:.3s"><rect x="280" y="148" width="76" height="34" rx="10" fill="#fef3c7" stroke="#d97706" stroke-width="1.6"/><text x="318" y="170" text-anchor="middle" font-size="10.5" font-weight="800" font-family="monospace" fill="#92400e">${esc(tags[1])}</text></g>
      <g class="q3-dom-node" style="animation-delay:.6s"><rect x="364" y="148" width="58" height="34" rx="10" fill="#f3e8ff" stroke="#9333ea" stroke-width="1.6"/><text x="393" y="170" text-anchor="middle" font-size="10" font-weight="800" font-family="monospace" fill="#6b21a8">${esc(tags[2])}</text></g>
    </svg>`;
  };

  /* 6. HTML ссылки и медиа */
  S['q3-html-links'] = function (cfg) {
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация перехода по ссылке">
      <style>
        @keyframes q3Jump { 0%{stroke-dashoffset:24} 100%{stroke-dashoffset:0} }
        .q3-jump { stroke-dasharray: 6 6; animation: q3Jump 1.1s linear infinite; }
      </style>
      <rect x="24" y="34" width="174" height="62" rx="14" fill="#eff6ff" stroke="#3b82f6" stroke-width="2"/>
      <text x="111" y="70" text-anchor="middle" font-size="12" font-weight="800" font-family="monospace" fill="#1d4ed8">${esc(cfg.leftCode || '<a href="#about">')}</text>
      <path class="q3-jump" d="M 200 65 L 246 65" stroke="#2563eb" stroke-width="3"/>
      <rect x="248" y="34" width="168" height="62" rx="14" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/>
      <text x="332" y="70" text-anchor="middle" font-size="11.5" font-weight="800" font-family="monospace" fill="#166534">${esc(cfg.rightCode || '<section id="about">')}</text>
      <rect x="44" y="128" width="352" height="52" rx="14" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.6"/>
      <text x="220" y="159" text-anchor="middle" font-size="12" font-weight="700" font-family="monospace" fill="#334155">${esc(cfg.bottomCode || '<img src="img/logo.png" alt="Logo">')}</text>
    </svg>`;
  };

  /* 7. HTML таблицы */
  S['q3-html-table'] = function (cfg) {
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация ячеек таблицы">
      <style>
        @keyframes q3Span { 0%,100%{opacity:.7} 50%{opacity:1} }
        .q3-span { animation: q3Span 2.2s ease-in-out infinite; }
      </style>
      <rect class="q3-span" x="30" y="28" width="380" height="40" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
      <text x="220" y="53" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#1d4ed8">${esc(cfg.topText || 'colspan="3"')}</text>
      <rect class="q3-span" x="30" y="76" width="118" height="96" rx="10" fill="#fef3c7" stroke="#d97706" stroke-width="2" style="animation-delay:.6s"/>
      <text x="89" y="129" text-anchor="middle" font-size="12" font-weight="800" font-family="monospace" fill="#92400e">${esc(cfg.leftText || 'rowspan="2"')}</text>
      <rect x="156" y="76" width="122" height="44" rx="10" fill="#f8fafc" stroke="#94a3b8"/><text x="217" y="103" text-anchor="middle" font-size="12" font-family="monospace" fill="#334155">&lt;td&gt;</text>
      <rect x="286" y="76" width="124" height="44" rx="10" fill="#f8fafc" stroke="#94a3b8"/><text x="348" y="103" text-anchor="middle" font-size="12" font-family="monospace" fill="#334155">&lt;td&gt;</text>
      <rect x="156" y="128" width="122" height="44" rx="10" fill="#f8fafc" stroke="#94a3b8"/><text x="217" y="155" text-anchor="middle" font-size="12" font-family="monospace" fill="#334155">&lt;td&gt;</text>
      <rect x="286" y="128" width="124" height="44" rx="10" fill="#f8fafc" stroke="#94a3b8"/><text x="348" y="155" text-anchor="middle" font-size="12" font-family="monospace" fill="#334155">&lt;td&gt;</text>
    </svg>`;
  };

  /* 8. CSS Box Model */
  S['q3-css-box'] = function (cfg) {
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация CSS Box Model">
      <style>
        @keyframes q3Breathe { 0%,100%{transform:scale(1)} 50%{transform:scale(1.03)} }
        .q3-box-p { transform-origin: 220px 105px; animation: q3Breathe 3s ease-in-out infinite; }
      </style>
      <rect x="34" y="14" width="372" height="182" rx="18" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="5 3"/>
      <text x="52" y="34" font-size="11" font-weight="800" fill="#b45309">margin</text>
      <rect x="66" y="40" width="308" height="130" rx="14" fill="#dbeafe" stroke="#2563eb" stroke-width="2.5"/>
      <text x="82" y="58" font-size="11" font-weight="800" fill="#1d4ed8">border</text>
      <g class="q3-box-p">
        <rect x="98" y="66" width="244" height="78" rx="12" fill="#dcfce7" stroke="#16a34a" stroke-width="1.8"/>
        <text x="112" y="84" font-size="11" font-weight="800" fill="#166534">padding</text>
        <rect x="134" y="92" width="172" height="36" rx="8" fill="#ffffff" stroke="#0f172a" stroke-width="1.6"/>
        <text x="220" y="115" text-anchor="middle" font-size="12.5" font-weight="800" font-family="monospace" fill="#0f172a">${esc(cfg.content || 'content')}</text>
      </g>
    </svg>`;
  };

  /* 9. CSS Flexbox / Grid */
  S['q3-css-layout'] = function (cfg) {
    const mode = cfg.mode || 'flex';
    if (mode === 'grid') {
      return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация CSS Grid">
        <style>
          @keyframes q3GridPop { 0%,100%{opacity:.75} 50%{opacity:1} }
          .q3-g { animation: q3GridPop 2.4s ease-in-out infinite; }
        </style>
        <rect x="24" y="24" width="216" height="162" rx="16" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.6"/>
        <rect class="q3-g" x="38" y="40" width="88" height="60" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8"/>
        <rect class="q3-g" x="138" y="40" width="88" height="60" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8" style="animation-delay:.3s"/>
        <rect class="q3-g" x="38" y="112" width="88" height="60" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8" style="animation-delay:.6s"/>
        <rect class="q3-g" x="138" y="112" width="88" height="60" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="1.8" style="animation-delay:.9s"/>
        <text x="266" y="112" text-anchor="middle" font-size="22" font-weight="900" fill="#2563eb">→</text>
        <rect x="292" y="24" width="124" height="162" rx="18" fill="#f8fafc" stroke="#16a34a" stroke-width="2"/>
        <rect class="q3-g" x="306" y="40" width="96" height="36" rx="8" fill="#dcfce7" stroke="#16a34a"/>
        <rect class="q3-g" x="306" y="86" width="96" height="36" rx="8" fill="#dcfce7" stroke="#16a34a" style="animation-delay:.4s"/>
        <rect class="q3-g" x="306" y="132" width="96" height="36" rx="8" fill="#dcfce7" stroke="#16a34a" style="animation-delay:.8s"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация Flexbox">
      <style>
        @keyframes q3FlexShift { 0%,100%{transform:translateX(0)} 50%{transform:translateX(10px)} }
        .q3-fx { animation: q3FlexShift 2.8s ease-in-out infinite; }
      </style>
      <rect x="24" y="34" width="392" height="142" rx="18" fill="#eff6ff" stroke="#3b82f6" stroke-width="2" stroke-dasharray="6 4"/>
      <g class="q3-fx">
        <rect x="42" y="64" width="104" height="82" rx="14" fill="#ffffff" stroke="#2563eb" stroke-width="2"/><text x="94" y="110" text-anchor="middle" font-size="13" font-weight="800" fill="#1d4ed8">1</text>
        <rect x="162" y="64" width="104" height="82" rx="14" fill="#ffffff" stroke="#2563eb" stroke-width="2"/><text x="214" y="110" text-anchor="middle" font-size="13" font-weight="800" fill="#1d4ed8">2</text>
        <rect x="282" y="64" width="104" height="82" rx="14" fill="#ffffff" stroke="#2563eb" stroke-width="2"/><text x="334" y="110" text-anchor="middle" font-size="13" font-weight="800" fill="#1d4ed8">3</text>
      </g>
    </svg>`;
  };

  /* 10. 11 класс: Триада CIA */
  S['q3-cia-triad'] = function (cfg) {
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация триады CIA">
      <style>
        @keyframes q3Tri { 0%{stroke-dashoffset:40} 100%{stroke-dashoffset:0} }
        .q3-tri { stroke-dasharray: 8 6; animation: q3Tri 2s linear infinite; }
      </style>
      <polygon class="q3-tri" points="220,44 102,174 338,174" fill="#eff6ff" stroke="#3b82f6" stroke-width="2.5"/>
      <text x="220" y="136" text-anchor="middle" font-size="18" font-weight="900" fill="#1d4ed8">${esc(cfg.center || 'CIA')}</text>
      <rect x="122" y="24" width="196" height="36" rx="12" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/><text x="220" y="47" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1e3a8a">${esc(cfg.top || 'Конфиденциальность')}</text>
      <rect x="20" y="158" width="184" height="36" rx="12" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/><text x="112" y="181" text-anchor="middle" font-size="12.5" font-weight="800" fill="#166534">${esc(cfg.left || 'Целостность')}</text>
      <rect x="236" y="158" width="184" height="36" rx="12" fill="#fef3c7" stroke="#d97706" stroke-width="2"/><text x="328" y="181" text-anchor="middle" font-size="12.5" font-weight="800" fill="#92400e">${esc(cfg.right || 'Доступность')}</text>
    </svg>`;
  };

  /* 11. 11 класс: Блокчейн */
  S['q3-blockchain'] = function (cfg) {
    const b1 = cfg.b1 || ['0000', 'A7F1'], b2 = cfg.b2 || ['A7F1', 'B4C2'], b3 = cfg.b3 || ['B4C2', 'C9E0'];
    const bad = cfg.bad != null ? cfg.bad : true;
    const drawBlock = (x, num, prev, hash, isBad) => `
      <rect x="${x}" y="46" width="116" height="114" rx="16" fill="${isBad ? '#fef2f2' : '#f8fafc'}" stroke="${isBad ? '#dc2626' : '#2563eb'}" stroke-width="2.2"/>
      <text x="${x + 58}" y="72" text-anchor="middle" font-size="13" font-weight="800" fill="${isBad ? '#b91c1c' : '#1d4ed8'}">#${num}</text>
      <text x="${x + 58}" y="102" text-anchor="middle" font-size="11" font-family="monospace" fill="#475569">prev: ${esc(prev)}</text>
      <rect x="${x + 12}" y="118" width="92" height="24" rx="8" fill="${isBad ? '#fee2e2' : '#dbeafe'}"/>
      <text x="${x + 58}" y="134" text-anchor="middle" font-size="11" font-weight="800" font-family="monospace" fill="${isBad ? '#dc2626' : '#1d4ed8'}">${esc(hash)}</text>`;
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация цепочки блоков">
      <style>
        @keyframes q3Chain { 0%{stroke-dashoffset:20} 100%{stroke-dashoffset:0} }
        .q3-ch { stroke-dasharray: 5 5; animation: q3Chain 1.1s linear infinite; }
      </style>
      ${drawBlock(20, 1, b1[0], b1[1], false)}
      <line class="q3-ch" x1="138" y1="103" x2="160" y2="103" stroke="#2563eb" stroke-width="3"/>
      ${drawBlock(162, 2, b2[0], b2[1], false)}
      <line class="q3-ch" x1="280" y1="103" x2="302" y2="103" stroke="${bad ? '#dc2626' : '#2563eb'}" stroke-width="3"/>
      ${drawBlock(304, 3, b3[0], b3[1], bad)}
    </svg>`;
  };

  /* 12. 11 класс: Логическая схема */
  S['q3-logic-circuit'] = function (cfg) {
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация логической схемы">
      <style>
        @keyframes q3Sig { 0%{stroke-dashoffset:24} 100%{stroke-dashoffset:0} }
        .q3-sig { stroke-dasharray: 6 6; animation: q3Sig 1.1s linear infinite; }
      </style>
      <text x="28" y="64" font-size="14" font-weight="800" fill="#1d4ed8">A</text>
      <text x="28" y="108" font-size="14" font-weight="800" fill="#1d4ed8">B</text>
      <text x="28" y="164" font-size="14" font-weight="800" fill="#dc2626">C</text>
      <path class="q3-sig" d="M 48 60 L 112 60 M 48 104 L 112 104 M 48 160 L 112 160" stroke="#4f46e5" stroke-width="2.4"/>
      <rect x="112" y="42" width="80" height="78" rx="14" fill="#dbeafe" stroke="#2563eb" stroke-width="2.2"/><text x="152" y="86" text-anchor="middle" font-size="14" font-weight="900" fill="#1d4ed8">${esc(cfg.g1 || 'AND')}</text>
      <rect x="112" y="138" width="72" height="44" rx="12" fill="#fee2e2" stroke="#dc2626" stroke-width="2.2"/><text x="148" y="165" text-anchor="middle" font-size="13.5" font-weight="900" fill="#b91c1c">${esc(cfg.g2 || 'NOT')}</text>
      <path class="q3-sig" d="M 192 81 L 236 81 L 236 98 L 260 98 M 184 160 L 236 160 L 236 134 L 260 134" fill="none" stroke="#16a34a" stroke-width="2.4"/>
      <rect x="260" y="80" width="84" height="72" rx="14" fill="#dcfce7" stroke="#16a34a" stroke-width="2.2"/><text x="302" y="121" text-anchor="middle" font-size="14" font-weight="900" fill="#166534">${esc(cfg.g3 || 'AND')}</text>
      <line class="q3-sig" x1="344" y1="116" x2="386" y2="116" stroke="#16a34a" stroke-width="3"/>
      <circle cx="396" cy="116" r="15" fill="#16a34a"/><text x="396" y="121" text-anchor="middle" font-size="14" font-weight="900" fill="#fff">F</text>
    </svg>`;
  };

  /* 13. 11 класс: Архитектуры CISC vs RISC */
  S['q3-isa-arch'] = function (cfg) {
    return `<svg viewBox="0 0 440 210" width="100%" role="img" aria-label="Анимация CISC и RISC">
      <style>
        @keyframes q3Pipe { 0%{transform:translateX(-12px);opacity:.4} 50%{transform:translateX(12px);opacity:1} 100%{transform:translateX(-12px);opacity:.4} }
        .q3-p { animation: q3Pipe 2.2s ease-in-out infinite; }
      </style>
      <rect x="24" y="34" width="184" height="142" rx="18" fill="#eff6ff" stroke="#2563eb" stroke-width="2"/>
      <text x="116" y="64" text-anchor="middle" font-size="15" font-weight="900" fill="#1d4ed8">${esc(cfg.lTitle || 'x86 (CISC)')}</text>
      <rect class="q3-p" x="48" y="90" width="136" height="24" rx="8" fill="#2563eb"/>
      <rect class="q3-p" x="62" y="126" width="108" height="24" rx="8" fill="#60a5fa" style="animation-delay:.4s"/>
      <rect x="232" y="34" width="184" height="142" rx="18" fill="#dcfce7" stroke="#16a34a" stroke-width="2"/>
      <text x="324" y="64" text-anchor="middle" font-size="15" font-weight="900" fill="#166534">${esc(cfg.rTitle || 'ARM (RISC)')}</text>
      <rect class="q3-p" x="256" y="90" width="40" height="24" rx="8" fill="#16a34a"/>
      <rect class="q3-p" x="304" y="90" width="40" height="24" rx="8" fill="#16a34a" style="animation-delay:.2s"/>
      <rect class="q3-p" x="352" y="90" width="40" height="24" rx="8" fill="#16a34a" style="animation-delay:.4s"/>
      <rect class="q3-p" x="256" y="126" width="40" height="24" rx="8" fill="#4ade80" style="animation-delay:.1s"/>
      <rect class="q3-p" x="304" y="126" width="40" height="24" rx="8" fill="#4ade80" style="animation-delay:.3s"/>
      <rect class="q3-p" x="352" y="126" width="40" height="24" rx="8" fill="#4ade80" style="animation-delay:.5s"/>
    </svg>`;
  };
})();

/* ==========================================================================
   Q3 COMPACT CHECKPOINTS (output / fill / truefalse / fix)
   ========================================================================== */
(function () {
  'use strict';

  function norm(s) {
    return String(s == null ? '' : s).trim().replace(/^['"]|['"]$/g, '').replace(/\s+/g, ' ').toLowerCase();
  }

  function mountCheckpoint(el) {
    if (!el || el.dataset.cpReady === '1') return;
    el.dataset.cpReady = '1';
    let cfg;
    try { cfg = JSON.parse(el.dataset.q3Cp || '{}'); } catch { return; }

    const modeLabels = {
      output: 'Предскажи вывод',
      fill: 'Допиши код',
      truefalse: 'Верно или нет?',
      fix: 'Выбери верный вариант',
      order: 'Собери по порядку',
      spot: 'Найди ошибку в строке',
      pick: 'Выбери на линейке',
      match: 'Соедини пары',
    };
    const badge = modeLabels[cfg.mode] || 'Мини-задание';
    const msg = document.createElement('div');
    msg.className = 'q3-cp-msg';

    el.innerHTML = `<div class="q3-cp-head"><span class="q3-cp-badge">${badge}</span><span class="q3-cp-prompt">${cfg.prompt || ''}</span></div>`;
    const row = document.createElement('div');
    row.className = 'q3-cp-row';

    if (cfg.code) {
      const codeEl = document.createElement('span');
      codeEl.className = 'q3-cp-code';
      codeEl.textContent = cfg.code;
      row.appendChild(codeEl);
    }

    if (cfg.mode === 'output' || cfg.mode === 'fill') {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'q3-cp-input';
      inp.placeholder = cfg.placeholder || 'Введите ответ...';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q3-cp-btn';
      btn.textContent = 'Проверить';
      const accepted = (Array.isArray(cfg.answer) ? cfg.answer : [cfg.answer]).map(norm);
      const check = () => {
        const val = norm(inp.value);
        if (!val) return;
        if (accepted.includes(val)) {
          msg.className = 'q3-cp-msg is-ok';
          msg.textContent = '✓ Верно! ' + (cfg.explain || '');
        } else {
          msg.className = 'q3-cp-msg is-bad';
          msg.textContent = '✗ Попробуйте ещё раз. ' + (cfg.hint || '');
        }
      };
      btn.addEventListener('click', check);
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
      row.appendChild(inp);
      row.appendChild(btn);
    } else if (cfg.mode === 'order') {
      const chosen = [];
      const slot = document.createElement('div');
      slot.className = 'q3-cp-slot';
      slot.textContent = 'Кликайте по блокам по порядку...';
      const btns = [];
      (cfg.items || []).forEach(txt => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'q3-cp-pill';
        b.textContent = txt;
        b.addEventListener('click', () => {
          if (b.disabled) return;
          b.disabled = true;
          b.style.opacity = '0.45';
          chosen.push(txt);
          slot.textContent = chosen.join('  →  ');
          if (chosen.length === (cfg.answer || []).length) {
            const ok = chosen.every((v, i) => v === cfg.answer[i]);
            msg.className = 'q3-cp-msg ' + (ok ? 'is-ok' : 'is-bad');
            msg.textContent = (ok ? '✓ Верно! ' : '✗ Порядок неверный — нажмите «Сброс». ') + (ok ? (cfg.explain || '') : '');
          }
        });
        btns.push(b);
        row.appendChild(b);
      });
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'q3-cp-btn';
      reset.textContent = 'Сброс';
      reset.addEventListener('click', () => {
        chosen.length = 0;
        slot.textContent = 'Кликайте по блокам по порядку...';
        msg.textContent = '';
        btns.forEach(b => { b.disabled = false; b.style.opacity = '1'; });
      });
      row.appendChild(reset);
      el.appendChild(slot);
    } else if (cfg.mode === 'spot') {
      (cfg.tokens || []).forEach((tok, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'q3-cp-token';
        b.textContent = tok;
        b.addEventListener('click', () => {
          row.querySelectorAll('.q3-cp-token').forEach(x => x.classList.remove('is-ok', 'is-bad'));
          const ok = idx === cfg.answer;
          b.classList.add(ok ? 'is-ok' : 'is-bad');
          msg.className = 'q3-cp-msg ' + (ok ? 'is-ok' : 'is-bad');
          msg.textContent = (ok ? '✓ Найдено! ' : '✗ Это корректный фрагмент. ') + (cfg.explain || '');
        });
        row.appendChild(b);
      });
    } else if (cfg.mode === 'pick') {
      const picked = new Set();
      const cells = [];
      (cfg.cells || []).forEach((ch, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'q3-cp-cell';
        b.textContent = ch;
        b.addEventListener('click', () => {
          b.classList.remove('is-ok', 'is-bad');
          if (picked.has(idx)) { picked.delete(idx); b.classList.remove('is-picked'); }
          else { picked.add(idx); b.classList.add('is-picked'); }
        });
        cells.push(b);
        row.appendChild(b);
      });
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'q3-cp-btn';
      btn.textContent = 'Проверить';
      btn.addEventListener('click', () => {
        const ans = new Set(cfg.answer || []);
        const ok = picked.size === ans.size && [...ans].every(i => picked.has(i));
        cells.forEach((b, i) => {
          b.classList.remove('is-ok', 'is-bad');
          if (picked.has(i)) b.classList.add(ans.has(i) ? 'is-ok' : 'is-bad');
        });
        msg.className = 'q3-cp-msg ' + (ok ? 'is-ok' : 'is-bad');
        msg.textContent = (ok ? '✓ Точно! ' : '✗ Проверьте границы индекса/среза. ') + (ok ? (cfg.explain || '') : '');
      });
      row.appendChild(btn);
    } else if (cfg.mode === 'match') {
      const pairs = cfg.pairs || [];
      let selL = null, matched = 0;
      const leftBtns = [], rightBtns = [];
      const wrap = document.createElement('div');
      wrap.className = 'q3-cp-match-grid';
      pairs.forEach(([l], i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'q3-cp-pill'; b.textContent = l;
        b.addEventListener('click', () => {
          if (b.classList.contains('is-matched')) return;
          leftBtns.forEach(x => x.classList.remove('is-selected'));
          b.classList.add('is-selected');
          selL = i;
        });
        leftBtns.push(b); wrap.appendChild(b);
      });
      const sep = document.createElement('span'); sep.textContent = '↔'; sep.style.fontWeight = '800'; wrap.appendChild(sep);
      const rOrder = pairs.map(([, r], i) => ({ r, i })).reverse();
      rOrder.forEach(({ r, i }) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'q3-cp-pill'; b.textContent = r;
        b.addEventListener('click', () => {
          if (b.classList.contains('is-matched') || selL === null) return;
          if (selL === i) {
            leftBtns[selL].classList.remove('is-selected');
            leftBtns[selL].classList.add('is-matched');
            b.classList.add('is-matched');
            selL = null; matched += 1;
            if (matched === pairs.length) {
              msg.className = 'q3-cp-msg is-ok';
              msg.textContent = '✓ Все пары соединены верно! ' + (cfg.explain || '');
            }
          } else {
            msg.className = 'q3-cp-msg is-bad';
            msg.textContent = '✗ Не та пара, попробуйте другую.';
          }
        });
        rightBtns.push(b); wrap.appendChild(b);
      });
      row.appendChild(wrap);
    } else {
      const opts = cfg.mode === 'truefalse' ? ['Верно', 'Неверно'] : (cfg.options || []);
      opts.forEach((opt, idx) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'q3-cp-pill';
        pill.textContent = opt;
        pill.addEventListener('click', () => {
          row.querySelectorAll('.q3-cp-pill').forEach(b => b.classList.remove('is-ok', 'is-bad'));
          const ok = idx === cfg.answer;
          pill.classList.add(ok ? 'is-ok' : 'is-bad');
          msg.className = 'q3-cp-msg ' + (ok ? 'is-ok' : 'is-bad');
          msg.textContent = (ok ? '✓ Верно! ' : '✗ Не совсем. ') + (cfg.explain || '');
        });
        row.appendChild(pill);
      });
    }

    el.appendChild(row);
    el.appendChild(msg);
  }

  function scan() {
    document.querySelectorAll('[data-q3-cp]').forEach(mountCheckpoint);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan);
  } else {
    scan();
  }
  const mo = new MutationObserver(scan);
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
