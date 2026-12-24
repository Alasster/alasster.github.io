/* ==========================================================================
   Q2 SCENES — анимированные SVG-иллюстрации титульных слайдов
   ========================================================================== */
(function () {
  'use strict';
  const S = (window.Q2_SCENES = window.Q2_SCENES || {});

  const wire = (x1, y1, x2, y2, cls) => `<line class="q2-scene-wire ${cls || ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
  const flow = (x1, y1, x2, y2, delay) => `<line class="q2-scene-flow" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="animation-delay:${delay || 0}s"></line>`;
  const label = (x, y, text, cls) => `<text class="q2-scene-label ${cls || ''}" x="${x}" y="${y}">${text}</text>`;

  S.lamp = function () {
    return `<svg viewBox="0 0 440 360" role="img" aria-label="Два выключателя, логический элемент и лампа">
      <defs>
        <radialGradient id="q2s-glow"><stop offset="0" stop-color="#fde68a" stop-opacity=".95"/><stop offset=".6" stop-color="#fbbf24" stop-opacity=".35"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
        <linearGradient id="q2s-bulb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffbeb"/><stop offset="1" stop-color="#fcd34d"/></linearGradient>
      </defs>
      <g class="q2-scene-switch" transform="translate(28 78)">
        <rect width="104" height="44" rx="22"/><circle class="q2-scene-knob" cx="82" cy="22" r="16"/><text x="82" y="27">1</text><text class="q2-scene-name" x="52" y="66">A</text>
      </g>
      <g class="q2-scene-switch is-off" transform="translate(28 218)">
        <rect width="104" height="44" rx="22"/><circle class="q2-scene-knob" cx="22" cy="22" r="16"/><text x="22" y="27">0</text><text class="q2-scene-name" x="52" y="66">B</text>
      </g>
      ${wire(132, 100, 208, 148)}
      ${wire(132, 240, 208, 192)}
      ${flow(132, 100, 208, 148, 0)}
      ${flow(132, 240, 208, 192, 0.5)}
      <rect class="q2-scene-gate" x="208" y="112" width="92" height="116" rx="20"/>
      ${label(254, 180, '∧', 'q2-scene-gate-symbol')}
      ${wire(300, 170, 348, 170)}
      ${flow(300, 170, 348, 170, 1)}
      <g class="q2-scene-bulb is-on">
        <circle class="q2-scene-glow" cx="372" cy="170" r="58" fill="url(#q2s-glow)"/>
        <circle class="q2-scene-bulb-body" cx="372" cy="170" r="30" fill="url(#q2s-bulb)"/>
        <path d="M362 180l6-13 5 9 5-9 5 13" fill="none" stroke="#b45309" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="359" y="198" width="26" height="12" rx="5" fill="#b45309"/>
      </g>
      ${label(372, 262, 'лампа', 'q2-scene-caption')}
      <circle class="q2-scene-spark" cx="254" cy="72" r="4"/>
      <circle class="q2-scene-spark" cx="330" cy="286" r="3"/>
    </svg>`;
  };

  S.singleLamp = function () {
    return `<svg viewBox="0 0 640 380" role="img" aria-label="Домашний выключатель управляет лампочкой. Нажмите на выключатель, чтобы изменить состояние">
      <defs>
        <radialGradient id="q2-single-glow"><stop offset="0" stop-color="#fff9b0" stop-opacity="1"/><stop offset=".48" stop-color="#facc15" stop-opacity=".58"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
        <linearGradient id="q2-single-wall" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6796a1"/><stop offset=".52" stop-color="#477783"/><stop offset="1" stop-color="#315d68"/></linearGradient>
        <radialGradient id="q2-single-bulb" cx=".35" cy=".24" r=".82"><stop offset="0" stop-color="#fffde8"/><stop offset=".52" stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></radialGradient>
        <linearGradient id="q2-single-metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#414c58"/><stop offset=".45" stop-color="#9aa5ae"/><stop offset="1" stop-color="#3d4854"/></linearGradient>
        <filter id="q2-single-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="9" dy="12" stdDeviation="8" flood-color="#173d45" flood-opacity=".5"/></filter>
        <filter id="q2-single-glass" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
      </defs>
      <rect x="12" y="12" width="616" height="356" rx="28" fill="url(#q2-single-wall)"/>
      <path d="M28 331 H 612" stroke="rgba(255,255,255,.07)" stroke-width="1"/>
      <path class="q2-home-wire" d="M116 247 H 146 M298 247 H 326 V 78 H 490 V 112 M490 238 H 610 V 350 H 116 V 265"/>
      <path class="q2-single-wire" data-q2-single-wire d="M116 247 H 146"/>
      <path class="q2-single-wire" data-q2-single-wire d="M298 247 H 326 V 78 H 490 V 112 M490 238 H 610 V 350 H 116 V 265"/>
      <g class="q2-home-source">
        <circle cx="98" cy="247" r="18"/>
        <path d="M91 247h14m-7-7v14" />
        <text x="98" y="283">СЕТЬ</text>
      </g>
      <g class="q2-single-switch" data-q2-single-switch role="button" tabindex="0" aria-pressed="false" aria-label="Домашний выключатель: 0, выключен. Нажмите, чтобы включить">
        <rect class="q2-home-plate" x="146" y="118" width="152" height="206" rx="22" filter="url(#q2-single-shadow)"/>
        <rect class="q2-home-plate-highlight" x="153" y="125" width="138" height="192" rx="17"/>
        <circle class="q2-home-screw" cx="164" cy="137" r="4"/><circle class="q2-home-screw" cx="280" cy="137" r="4"/>
        <circle class="q2-home-screw" cx="164" cy="305" r="4"/><circle class="q2-home-screw" cx="280" cy="305" r="4"/>
        <text class="q2-switch-label q2-switch-label-on" x="222" y="164">1 · ВКЛ</text>
        <text class="q2-switch-label q2-switch-label-off" x="222" y="286">0 · ВЫКЛ</text>
        <rect class="q2-rocker-track" x="185" y="175" width="74" height="100" rx="14"/>
        <path class="q2-rocker-groove" d="M194 184h56m-56 82h56"/>
        <g class="q2-rocker-thumb" data-q2-single-rocker>
          <rect x="191" y="222" width="62" height="46" rx="10"/>
          <path d="M204 244h36"/>
        </g>
      </g>
      <g class="q2-single-bulb" data-q2-single-bulb>
        <path class="q2-bulb-cord" d="M490 30v82"/>
        <circle class="q2-single-bulb-glow" cx="490" cy="166" r="88" fill="url(#q2-single-glow)" filter="url(#q2-single-glass)"/>
        <path class="q2-single-bulb-body" d="M458 145a32 32 0 1 1 64 0c0 20-13 30-18 49h-28c-5-19-18-29-18-49z" fill="url(#q2-single-bulb)"/>
        <path class="q2-bulb-highlight" d="M468 134c5-14 17-20 27-19" />
        <path class="q2-bulb-filament" d="m473 157 6 13q4 8 8 0t8 0q4 8 8 0l6-13"/>
        <path class="q2-single-bulb-base" d="M474 194h32v27h-32z" fill="url(#q2-single-metal)"/>
        <path class="q2-bulb-thread" d="M475 201h30m-30 7h30m-28 7h26"/>
        <path class="q2-bulb-terminal" d="M490 221v17"/>
        <g class="q2-bulb-rays">
          <path d="M490 91V79m-50 38-9-8m109 8 9-8m-126 43h-12m146 0h12m-135 35-10 7m112-7 10 7"/>
        </g>
        <text x="490" y="250" text-anchor="middle" class="q2-bulb-caption" data-q2-single-status>ЛАМПА ВЫКЛЮЧЕНА</text>
      </g>
      <rect class="q2-state-badge" data-q2-single-state-badge x="388" y="294" width="204" height="48" rx="16"/>
      <text class="q2-state-number" x="414" y="326" data-q2-single-value>0</text>
      <text class="q2-state-label" x="490" y="324" data-q2-single-state>СВЕТ ВЫКЛЮЧЕН</text>
    </svg>`;
  };

  S.truth = function () {
    const rows = [[0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 1]];
    return `<svg viewBox="0 0 420 360" role="img" aria-label="Таблица истинности с подсветкой строк">
      <rect class="q2-scene-panel" x="46" y="46" width="328" height="268" rx="24"/>
      ${label(210, 82, 'A   B   A ∧ B', 'q2-scene-table-head')}
      ${rows.map((row, i) => `<g class="q2-scene-row${row[2] ? ' is-true' : ''}" style="animation-delay:${i * 0.45}s">
        <rect x="66" y="${100 + i * 48}" width="288" height="38" rx="12"/>
        ${label(112, 125 + i * 48, String(row[0]), 'q2-scene-cell')}
        ${label(210, 125 + i * 48, String(row[1]), 'q2-scene-cell')}
        ${label(306, 125 + i * 48, String(row[2]), 'q2-scene-cell q2-scene-result')}
      </g>`).join('')}
      ${label(210, 336, 'истина только при A = 1 и B = 1', 'q2-scene-caption')}
    </svg>`;
  };

  S.gate = function () {
    return `<svg viewBox="0 0 440 360" role="img" aria-label="Логические элементы И, ИЛИ, НЕ">
      <g class="q2-scene-chip" transform="translate(36 46)">
        <rect width="168" height="112" rx="22"/>
        ${label(84, 40, 'И', 'q2-scene-chip-title')}
        <path d="M48 66 H 68 A 22 22 0 0 1 68 110 H 48 Z" class="q2-scene-gate-shape"/>
        ${label(84, 96, 'A ∧ B', 'q2-scene-chip-sub')}
      </g>
      <g class="q2-scene-chip" transform="translate(236 46)">
        <rect width="168" height="112" rx="22"/>
        ${label(84, 40, 'ИЛИ', 'q2-scene-chip-title')}
        <path d="M48 66 Q 94 88 48 110 Q 70 88 48 66 Z" class="q2-scene-gate-shape"/>
        ${label(84, 96, 'A ∨ B', 'q2-scene-chip-sub')}
      </g>
      <g class="q2-scene-chip" transform="translate(36 186)">
        <rect width="168" height="112" rx="22"/>
        ${label(84, 40, 'НЕ', 'q2-scene-chip-title')}
        <path d="M52 66 L 92 88 L 52 110 Z" class="q2-scene-gate-shape"/><circle cx="101" cy="88" r="7" class="q2-scene-gate-shape"/>
        ${label(84, 96, '¬A', 'q2-scene-chip-sub')}
      </g>
      <g class="q2-scene-chip is-accent" transform="translate(236 186)">
        <rect width="168" height="112" rx="22"/>
        ${label(84, 40, 'XOR', 'q2-scene-chip-title')}
        <path d="M48 66 Q 94 88 48 110 Q 70 88 48 66 Z" class="q2-scene-gate-shape"/>
        <path d="M40 66 Q 86 88 40 110" class="q2-scene-gate-shape" fill="none"/>
        ${label(84, 96, 'A ⊕ B', 'q2-scene-chip-sub')}
      </g>
      <circle class="q2-scene-spark" cx="220" cy="172" r="4"/>
    </svg>`;
  };

  S.circuit = function () {
    return `<svg viewBox="0 0 460 340" role="img" aria-label="Схема из двух логических элементов">
      ${label(26, 92, 'A', 'q2-scene-signal')}
      ${label(26, 250, 'B', 'q2-scene-signal')}
      <circle class="q2-scene-dot" cx="62" cy="86" r="5"/><circle class="q2-scene-dot" cx="62" cy="244" r="5"/>
      ${wire(62, 86, 150, 140)}${wire(62, 244, 150, 186)}
      ${flow(62, 86, 150, 140, 0)}${flow(62, 244, 150, 186, 0.4)}
      <rect class="q2-scene-gate" x="150" y="112" width="88" height="100" rx="18"/>
      ${label(194, 170, '∨', 'q2-scene-gate-symbol')}
      ${wire(238, 162, 322, 162)}${flow(238, 162, 322, 162, 0.8)}
      ${label(280, 148, 'S1', 'q2-scene-signal')}
      <rect class="q2-scene-gate" x="322" y="112" width="88" height="100" rx="18"/>
      ${label(366, 170, '¬', 'q2-scene-gate-symbol')}
      ${wire(410, 162, 438, 162)}${flow(410, 162, 438, 162, 1.2)}
      ${label(430, 140, 'Y', 'q2-scene-signal')}
      ${label(230, 300, 'сначала ИЛИ, затем НЕ', 'q2-scene-caption')}
      <circle class="q2-scene-spark" cx="282" cy="60" r="4"/>
      <circle class="q2-scene-spark" cx="120" cy="286" r="3"/>
    </svg>`;
  };

  S.ai = function () {
    return `<svg viewBox="0 0 440 360" role="img" aria-label="Вероятностный ответ модели ИИ">
      <defs><linearGradient id="q2s-ai-core" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs>
      <circle class="q2-scene-orbit" cx="220" cy="150" r="112"/>
      <circle class="q2-scene-orbit is-inner" cx="220" cy="150" r="78"/>
      ${[0, 60, 120, 180, 240, 300].map((angle, i) => {
        const rad = angle * Math.PI / 180;
        const x = 220 + Math.cos(rad) * 112;
        const y = 150 + Math.sin(rad) * 112;
        return `<circle class="q2-scene-ai-node" cx="${x}" cy="${y}" r="11" style="animation-delay:${i * 0.2}s"/>`;
      }).join('')}
      <circle class="q2-scene-ai-core" cx="220" cy="150" r="48" fill="url(#q2s-ai-core)"/>
      ${label(220, 158, '?', 'q2-scene-ai-mark')}
      <g class="q2-scene-probs">
        <rect x="64" y="292" width="312" height="14" rx="7"/>
        <rect class="q2-scene-prob-a" x="64" y="292" width="230" height="14" rx="7"/>
        <rect class="q2-scene-prob-b" x="294" y="292" width="82" height="14" rx="7"/>
        ${label(64, 326, 'класс A · 74%', 'q2-scene-caption')}
        ${label(376, 326, '26%', 'q2-scene-caption')}
      </g>
      <circle class="q2-scene-spark" cx="350" cy="54" r="4"/>
      <circle class="q2-scene-spark" cx="70" cy="224" r="3"/>
    </svg>`;
  };

  S.recursion = function () {
    const boxes = [0, 1, 2, 3];
    return `<svg viewBox="0 0 420 370" role="img" aria-label="Стек рекурсивных вызовов">
      ${boxes.map(i => `<g class="q2-scene-stack${i === 3 ? ' is-base' : ''}" style="animation-delay:${i * 0.35}s">
        <rect x="${96 + i * 8}" y="${58 + i * 64}" width="${228 - i * 16}" height="50" rx="14"/>
        ${label(210, 89 + i * 64, i === 3 ? 'countdown(0) → стоп' : `countdown(${3 - i}) → ждёт`, 'q2-scene-stack-label')}
      </g>`).join('')}
      ${label(30, 84, 'вызов', 'q2-scene-side')}
      ${label(30, 276, 'возврат', 'q2-scene-side')}
      <path class="q2-scene-arrow" d="M62 96 V 268" marker-end="url(#q2s-arrow)"/>
      <defs><marker id="q2s-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#7c8aa5"/></marker></defs>
      ${label(210, 344, 'база останавливает рекурсию', 'q2-scene-caption')}
    </svg>`;
  };

  S.recursionIntro = function () {
    const levels = [0, 1, 2, 3, 4];
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Окно Python IDLE последовательно показывает вложенные шаги рекурсии">
      <style>
        @keyframes q2-rec-win-0 {
          0%, 4% { opacity: 0; transform: scale(0.84) translateY(8px); }
          11%, 84% { opacity: 1; transform: scale(1) translateY(0); }
          92%, 100% { opacity: 0; transform: scale(0.92) translateY(-4px); }
        }
        @keyframes q2-rec-win-1 {
          0%, 14% { opacity: 0; transform: scale(0.84) translateY(8px); }
          21%, 78% { opacity: 1; transform: scale(1) translateY(0); }
          86%, 100% { opacity: 0; transform: scale(0.92) translateY(-4px); }
        }
        @keyframes q2-rec-win-2 {
          0%, 24% { opacity: 0; transform: scale(0.84) translateY(8px); }
          31%, 72% { opacity: 1; transform: scale(1) translateY(0); }
          80%, 100% { opacity: 0; transform: scale(0.92) translateY(-4px); }
        }
        @keyframes q2-rec-win-3 {
          0%, 34% { opacity: 0; transform: scale(0.84) translateY(8px); }
          41%, 66% { opacity: 1; transform: scale(1) translateY(0); }
          74%, 100% { opacity: 0; transform: scale(0.92) translateY(-4px); }
        }
        @keyframes q2-rec-win-4 {
          0%, 44% { opacity: 0; transform: scale(0.84) translateY(8px); }
          51%, 60% { opacity: 1; transform: scale(1) translateY(0); }
          68%, 100% { opacity: 0; transform: scale(0.92) translateY(-4px); }
        }
        .q2-rec-window-frame {
          opacity: 0;
          transform-box: fill-box;
          transform-origin: center;
        }
        .q2-rec-w0 { animation: q2-rec-win-0 8.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .q2-rec-w1 { animation: q2-rec-win-1 8.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .q2-rec-w2 { animation: q2-rec-win-2 8.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .q2-rec-w3 { animation: q2-rec-win-3 8.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        .q2-rec-w4 { animation: q2-rec-win-4 8.5s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
      </style>
      <rect x="12" y="12" width="416" height="346" rx="20" fill="#dce8f1" stroke="#b8cbd8" stroke-width="2"/>
      <path d="M32 12h376a20 20 0 0 1 20 20v24H12V32a20 20 0 0 1 20-20z" fill="#f4f8fb"/>
      <circle cx="34" cy="34" r="6" fill="#f87171"/><circle cx="54" cy="34" r="6" fill="#fbbf24"/><circle cx="74" cy="34" r="6" fill="#34d399"/>
      <rect x="104" y="23" width="196" height="22" rx="8" fill="#e5edf3"/>
      <text x="202" y="39" text-anchor="middle" fill="#486174" font-family="sans-serif" font-size="13" font-weight="700">Python IDLE · recursion.py</text>
      <rect x="26" y="66" width="388" height="274" rx="14" fill="#eef6ff" stroke="#cbd5e1" stroke-width="1.5"/>
      ${levels.map((level) => {
        const x = 38 + level * 32;
        const y = 76 + level * 25;
        const width = 364 - level * 64;
        const height = 252 - level * 50;
        const fontSize = 18 - level * 2;
        const fills = ['#dbeafe', '#c7d2fe', '#bae6fd', '#a7f3d0', '#fef08a'];
        const strokes = ['#3b82f6', '#6366f1', '#0284c7', '#059669', '#d97706'];
        const textColors = ['#1e40af', '#3730a3', '#0369a1', '#065f46', '#92400e'];
        const titles = ['countdown(3)', 'countdown(2)', 'countdown(1)', 'countdown(0) → стоп', 'возврат ↑'];
        return `<g class="q2-rec-window-frame q2-rec-w${level}">
          <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="${fills[level]}" fill-opacity="0.92" stroke="${strokes[level]}" stroke-width="2"/>
          <rect x="${x}" y="${y}" width="${width}" height="22" rx="10" fill="rgba(255,255,255,0.68)"/>
          <circle cx="${x + 12}" cy="${y + 11}" r="3.5" fill="${strokes[level]}"/>
          <text x="${x + 24}" y="${y + 15}" fill="${textColors[level]}" font-family="monospace" font-size="11" font-weight="700">${titles[level]}</text>
          <text x="220" y="${y + height - 11}" text-anchor="middle" fill="${textColors[level]}" font-family="sans-serif" font-size="${fontSize}" font-weight="800" letter-spacing="0.02em">${level === 4 ? 'БАЗА ДОСТИГНУТА' : 'РЕКУРСИЯ'}</text>
        </g>`;
      }).join('')}
      <text x="220" y="353" text-anchor="middle" fill="#527083" font-family="sans-serif" font-size="12" font-weight="700">вызовы углубляются до базы, затем плавно возвращаются</text>
    </svg>`;
  };


  S.recursionStack = function () {
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Анимированный стек вызовов LIFO в оперативной памяти">
      <style>
        @keyframes q2-stk-f0 {
          0%, 8% { opacity: 0.25; transform: translateY(-6px); }
          14%, 82% { opacity: 1; transform: translateY(0); }
          90%, 100% { opacity: 0.25; transform: translateY(-6px); }
        }
        @keyframes q2-stk-f1 {
          0%, 20% { opacity: 0.25; transform: translateY(-6px); }
          26%, 72% { opacity: 1; transform: translateY(0); }
          80%, 100% { opacity: 0.25; transform: translateY(-6px); }
        }
        @keyframes q2-stk-f2 {
          0%, 32% { opacity: 0.25; transform: translateY(-6px); }
          38%, 62% { opacity: 1; transform: translateY(0); }
          70%, 100% { opacity: 0.25; transform: translateY(-6px); }
        }
        @keyframes q2-stk-f3 {
          0%, 42% { opacity: 0.2; transform: scale(0.95); }
          48%, 56% { opacity: 1; transform: scale(1.02); }
          64%, 100% { opacity: 0.2; transform: scale(0.95); }
        }
        @keyframes q2-stk-ret {
          0%, 50% { opacity: 0; stroke-dashoffset: 180; }
          62%, 88% { opacity: 1; stroke-dashoffset: 0; }
          95%, 100% { opacity: 0; }
        }
        .q2-st-0 { animation: q2-stk-f0 7s ease-in-out infinite; }
        .q2-st-1 { animation: q2-stk-f1 7s ease-in-out infinite; }
        .q2-st-2 { animation: q2-stk-f2 7s ease-in-out infinite; }
        .q2-st-3 { animation: q2-stk-f3 7s ease-in-out infinite; transform-origin: 220px 258px; }
        .q2-st-ret-line { stroke-dasharray: 180; animation: q2-stk-ret 7s ease-in-out infinite; }
      </style>
      <defs>
        <marker id="q2s-ar-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 L10 5 L0 10z" fill="#2563eb"/>
        </marker>
        <marker id="q2s-ar-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0 L10 5 L0 10z" fill="#059669"/>
        </marker>
      </defs>
      <!-- Outer RAM Frame -->
      <rect x="16" y="14" width="408" height="342" rx="22" fill="#e8f1fa" stroke="#b8cde0" stroke-width="2"/>
      <rect x="28" y="26" width="384" height="32" rx="10" fill="#f5f9fd"/>
      <circle cx="46" cy="42" r="5" fill="#3b82f6"/>
      <text x="220" y="47" text-anchor="middle" fill="#1e3a8a" font-family="sans-serif" font-size="12" font-weight="800" letter-spacing="0.04em">CALL STACK · ПРИНЦИП LIFO (ПАМЯТЬ)</text>

      <!-- Left Push Arrow -->
      <path d="M62 86 V 262" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="5 4" marker-end="url(#q2s-ar-blue)"/>
      <text x="46" y="176" text-anchor="middle" fill="#2563eb" font-family="sans-serif" font-size="11" font-weight="800" transform="rotate(-90 46 176)">1. PUSH · ВЫЗОВЫ</text>

      <!-- Stack Frames -->
      <g class="q2-st-0">
        <rect x="88" y="72" width="264" height="44" rx="12" fill="#dbeafe" stroke="#3b82f6" stroke-width="2"/>
        <text x="106" y="99" fill="#1e40af" font-family="monospace" font-size="13" font-weight="700">fact(3)</text>
        <text x="336" y="99" text-anchor="end" fill="#1d4ed8" font-family="monospace" font-size="12" font-weight="600">return 3 * 2 = 6</text>
      </g>
      <g class="q2-st-1">
        <rect x="88" y="126" width="264" height="44" rx="12" fill="#c7d2fe" stroke="#4f46e5" stroke-width="2"/>
        <text x="106" y="153" fill="#312e81" font-family="monospace" font-size="13" font-weight="700">fact(2)</text>
        <text x="336" y="153" text-anchor="end" fill="#4338ca" font-family="monospace" font-size="12" font-weight="600">return 2 * 1 = 2</text>
      </g>
      <g class="q2-st-2">
        <rect x="88" y="180" width="264" height="44" rx="12" fill="#bae6fd" stroke="#0284c7" stroke-width="2"/>
        <text x="106" y="207" fill="#0c4a6e" font-family="monospace" font-size="13" font-weight="700">fact(1)</text>
        <text x="336" y="207" text-anchor="end" fill="#0369a1" font-family="monospace" font-size="12" font-weight="600">return 1 * 1 = 1</text>
      </g>
      <g class="q2-st-3">
        <rect x="88" y="234" width="264" height="48" rx="12" fill="#d1fae5" stroke="#059669" stroke-width="2.5"/>
        <text x="106" y="257" fill="#065f46" font-family="monospace" font-size="13" font-weight="800">fact(0) → БАЗА</text>
        <text x="336" y="257" text-anchor="end" fill="#047857" font-family="monospace" font-size="13" font-weight="800">return 1</text>
        <text x="220" y="274" text-anchor="middle" fill="#059669" font-family="sans-serif" font-size="10" font-weight="700">вершина стека · разворот вверх</text>
      </g>

      <!-- Right Pop Arrow -->
      <path class="q2-st-ret-line" d="M378 262 V 86" fill="none" stroke="#059669" stroke-width="3" marker-end="url(#q2s-ar-green)"/>
      <text x="396" y="176" text-anchor="middle" fill="#059669" font-family="sans-serif" font-size="11" font-weight="800" transform="rotate(90 396 176)">2. POP · ВОЗВРАТ</text>

      <!-- Limit bar -->
      <rect x="44" y="300" width="352" height="28" rx="10" fill="#f8fafc" stroke="#cbd5e1"/>
      <text x="60" y="318" fill="#475569" font-family="monospace" font-size="11" font-weight="700">sys.getrecursionlimit() = 1000</text>
      <rect x="286" y="306" width="96" height="16" rx="6" fill="#dcfce7"/>
      <text x="334" y="318" text-anchor="middle" fill="#15803d" font-family="sans-serif" font-size="10" font-weight="800">ГЛУБИНА: 4 / 1000</text>
      <text x="220" y="346" text-anchor="middle" fill="#527083" font-family="sans-serif" font-size="12" font-weight="700">последний вызванный фрейм завершается первым</text>
    </svg>`;
  };

  S.recursionTree = function () {
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Анимированное дерево рекурсивных вызовов Фибоначчи и формулы индукции">
      <style>
        @keyframes q2-fib-pulse-root {
          0%, 100% { filter: drop-shadow(0 0 0px rgba(37,99,235,0)); transform: scale(1); }
          15%, 85% { filter: drop-shadow(0 4px 10px rgba(37,99,235,0.28)); transform: scale(1.03); }
        }
        @keyframes q2-fib-lvl1 {
          0%, 15% { opacity: 0.35; }
          28%, 75% { opacity: 1; }
          90%, 100% { opacity: 0.35; }
        }
        @keyframes q2-fib-leaf {
          0%, 32% { opacity: 0.3; transform: scale(0.94); }
          45%, 70% { opacity: 1; transform: scale(1.04); }
          85%, 100% { opacity: 0.3; transform: scale(0.94); }
        }
        .q2-ft-root { animation: q2-fib-pulse-root 6.5s ease-in-out infinite; transform-origin: 220px 82px; }
        .q2-ft-l1 { animation: q2-fib-lvl1 6.5s ease-in-out infinite; }
        .q2-ft-leaf { animation: q2-fib-leaf 6.5s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      </style>
      <rect x="16" y="14" width="408" height="342" rx="22" fill="#e8f1fa" stroke="#b8cde0" stroke-width="2"/>
      <!-- Formula Pill Header -->
      <rect x="30" y="26" width="184" height="30" rx="10" fill="#dbeafe" stroke="#60a5fa"/>
      <text x="122" y="45" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="12" font-weight="700">n! = n · (n - 1)!</text>
      <rect x="226" y="26" width="184" height="30" rx="10" fill="#e0e7ff" stroke="#818cf8"/>
      <text x="318" y="45" text-anchor="middle" fill="#3730a3" font-family="monospace" font-size="12" font-weight="700">aⁿ = a · aⁿ⁻¹</text>

      <!-- Tree Edges -->
      <g stroke="#64748b" stroke-width="2" stroke-linecap="round">
        <line x1="220" y1="100" x2="132" y2="144"/>
        <line x1="220" y1="100" x2="312" y2="144"/>
        <line x1="132" y1="176" x2="82" y2="218"/>
        <line x1="132" y1="176" x2="182" y2="218"/>
        <line x1="312" y1="176" x2="266" y2="218"/>
        <line x1="312" y1="176" x2="362" y2="218"/>
        <line x1="82" y1="250" x2="52" y2="284"/>
        <line x1="82" y1="250" x2="114" y2="284"/>
      </g>

      <!-- Root Node: fib(4) -->
      <g class="q2-ft-root">
        <rect x="166" y="66" width="108" height="36" rx="11" fill="#2563eb"/>
        <text x="220" y="89" text-anchor="middle" fill="#ffffff" font-family="monospace" font-size="14" font-weight="800">fib(4) = 3</text>
      </g>

      <!-- Level 1: fib(3) and fib(2) -->
      <g class="q2-ft-l1">
        <rect x="84" y="142" width="96" height="34" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <text x="132" y="164" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="13" font-weight="700">fib(3) = 2</text>

        <rect x="264" y="142" width="96" height="34" rx="10" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <text x="312" y="164" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="13" font-weight="700">fib(2) = 1</text>
      </g>

      <!-- Level 2: fib(2) and base leaves -->
      <g class="q2-ft-l1">
        <rect x="40" y="218" width="84" height="32" rx="9" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.8"/>
        <text x="82" y="239" text-anchor="middle" fill="#0369a1" font-family="monospace" font-size="12" font-weight="700">fib(2)=1</text>
      </g>
      <g class="q2-ft-leaf">
        <rect x="142" y="218" width="82" height="32" rx="9" fill="#d1fae5" stroke="#059669" stroke-width="2"/>
        <text x="183" y="239" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="12" font-weight="800">fib(1)=1</text>
      </g>
      <g class="q2-ft-leaf">
        <rect x="230" y="218" width="78" height="32" rx="9" fill="#d1fae5" stroke="#059669" stroke-width="2"/>
        <text x="269" y="239" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="12" font-weight="800">fib(1)=1</text>
      </g>
      <g class="q2-ft-leaf">
        <rect x="322" y="218" width="82" height="32" rx="9" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
        <text x="363" y="239" text-anchor="middle" fill="#92400e" font-family="monospace" font-size="12" font-weight="800">fib(0)=0</text>
      </g>

      <!-- Level 3 leaves under fib(2) -->
      <g class="q2-ft-leaf">
        <rect x="22" y="284" width="64" height="28" rx="8" fill="#d1fae5" stroke="#059669" stroke-width="1.8"/>
        <text x="54" y="302" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="11" font-weight="800">f(1)=1</text>
      </g>
      <g class="q2-ft-leaf">
        <rect x="92" y="284" width="64" height="28" rx="8" fill="#fef3c7" stroke="#d97706" stroke-width="1.8"/>
        <text x="124" y="302" text-anchor="middle" fill="#92400e" font-family="monospace" font-size="11" font-weight="800">f(0)=0</text>
      </g>

      <!-- Summary badge -->
      <rect x="176" y="282" width="234" height="32" rx="9" fill="#f8fafc" stroke="#cbd5e1"/>
      <text x="293" y="302" text-anchor="middle" fill="#1e3a8a" font-family="monospace" font-size="11" font-weight="700">2 базы: fib(0)=0, fib(1)=1</text>
      <text x="220" y="344" text-anchor="middle" fill="#527083" font-family="sans-serif" font-size="12" font-weight="700">каждый шаг ветвится на (n − 1) и (n − 2)</text>
    </svg>`;
  };

  S.recursionDigits = function () {
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Анимированный разбор числа 482 через остаток % 10 и целочисленное деление // 10">
      <style>
        @keyframes q2-dg-s1 {
          0%, 10% { opacity: 0.3; transform: translateX(-4px); }
          18%, 85% { opacity: 1; transform: translateX(0); }
          95%, 100% { opacity: 0.3; }
        }
        @keyframes q2-dg-s2 {
          0%, 28% { opacity: 0.3; transform: translateX(-4px); }
          36%, 85% { opacity: 1; transform: translateX(0); }
          95%, 100% { opacity: 0.3; }
        }
        @keyframes q2-dg-s3 {
          0%, 46% { opacity: 0.3; transform: scale(0.95); }
          54%, 85% { opacity: 1; transform: scale(1); }
          95%, 100% { opacity: 0.3; }
        }
        .q2-dg-1 { animation: q2-dg-s1 7s ease-in-out infinite; }
        .q2-dg-2 { animation: q2-dg-s2 7s ease-in-out infinite; }
        .q2-dg-3 { animation: q2-dg-s3 7s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      </style>
      <rect x="16" y="14" width="408" height="342" rx="22" fill="#e8f1fa" stroke="#b8cde0" stroke-width="2"/>
      <rect x="28" y="24" width="384" height="32" rx="10" fill="#f5f9fd"/>
      <text x="220" y="45" text-anchor="middle" fill="#1e3a8a" font-family="sans-serif" font-size="12" font-weight="800">ДЕКОМПОЗИЦИЯ ЧИСЛА: n // 10 И n % 10</text>

      <!-- Column headers -->
      <text x="118" y="76" text-anchor="middle" fill="#2563eb" font-family="monospace" font-size="11" font-weight="800">ШАГ (n // 10)</text>
      <text x="322" y="76" text-anchor="middle" fill="#d97706" font-family="monospace" font-size="11" font-weight="800">ЦИФРА (n % 10)</text>

      <!-- Step 1: 482 -->
      <g class="q2-dg-1">
        <rect x="38" y="88" width="160" height="52" rx="13" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <text x="118" y="112" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="16" font-weight="800">n = 482</text>
        <text x="118" y="130" text-anchor="middle" fill="#3b82f6" font-family="monospace" font-size="11" font-weight="700">482 // 10 → 48</text>
        <path d="M202 114 H 246" stroke="#d97706" stroke-width="2.5" stroke-dasharray="4 3"/>
        <rect x="252" y="92" width="140" height="44" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
        <text x="322" y="119" text-anchor="middle" fill="#92400e" font-family="monospace" font-size="15" font-weight="800">482 % 10 = 2</text>
      </g>

      <path d="M118 142 V 162" stroke="#2563eb" stroke-width="2.5"/>

      <!-- Step 2: 48 -->
      <g class="q2-dg-2">
        <rect x="38" y="164" width="160" height="52" rx="13" fill="#c7d2fe" stroke="#4f46e5" stroke-width="2"/>
        <text x="118" y="188" text-anchor="middle" fill="#312e81" font-family="monospace" font-size="16" font-weight="800">n = 48</text>
        <text x="118" y="206" text-anchor="middle" fill="#4f46e5" font-family="monospace" font-size="11" font-weight="700">48 // 10 → 4</text>
        <path d="M202 190 H 246" stroke="#d97706" stroke-width="2.5" stroke-dasharray="4 3"/>
        <rect x="252" y="168" width="140" height="44" rx="12" fill="#fef3c7" stroke="#f59e0b" stroke-width="2"/>
        <text x="322" y="195" text-anchor="middle" fill="#92400e" font-family="monospace" font-size="15" font-weight="800">48 % 10 = 8</text>
      </g>

      <path d="M118 218 V 238" stroke="#059669" stroke-width="2.5"/>

      <!-- Step 3: Base 4 -->
      <g class="q2-dg-3">
        <rect x="38" y="240" width="160" height="48" rx="13" fill="#d1fae5" stroke="#059669" stroke-width="2.5"/>
        <text x="118" y="262" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="15" font-weight="800">n = 4 (n &lt; 10)</text>
        <text x="118" y="279" text-anchor="middle" fill="#059669" font-family="sans-serif" font-size="10" font-weight="800">БАЗА ДОСТИГНУТА</text>
        <path d="M202 264 H 246" stroke="#059669" stroke-width="2.5" stroke-dasharray="4 3"/>
        <rect x="252" y="242" width="140" height="44" rx="12" fill="#d1fae5" stroke="#10b981" stroke-width="2"/>
        <text x="322" y="269" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="15" font-weight="800">return 4</text>
      </g>

      <!-- Result Sum Bar -->
      <rect x="38" y="300" width="354" height="30" rx="10" fill="#ffffff" stroke="#93c5fd" stroke-width="1.5"/>
      <text x="215" y="320" text-anchor="middle" fill="#1e3a8a" font-family="monospace" font-size="13" font-weight="800">Сборка: 2 + 8 + 4 = 14  |  bin(6) → "110"</text>
      <text x="220" y="347" text-anchor="middle" fill="#527083" font-family="sans-serif" font-size="12" font-weight="700">% 10 забирает младший разряд, // 10 уменьшает число</text>
    </svg>`;
  };

  S.recursionStrings = function () {
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Анимированная рекурсивная обработка строк: срезы голова и хвост и палиндром">
      <style>
        @keyframes q2-str-slice {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        @keyframes q2-pal-glow {
          0%, 100% { stroke-width: 2; opacity: 0.75; }
          50% { stroke-width: 3; opacity: 1; }
        }
        .q2-str-head { animation: q2-str-slice 4s ease-in-out infinite; }
        .q2-str-tail { animation: q2-str-slice 4s ease-in-out infinite 0.5s; }
        .q2-pal-box { animation: q2-pal-glow 3.5s ease-in-out infinite; }
      </style>
      <rect x="16" y="14" width="408" height="342" rx="22" fill="#e8f1fa" stroke="#b8cde0" stroke-width="2"/>
      <rect x="28" y="24" width="384" height="30" rx="10" fill="#f5f9fd"/>
      <text x="220" y="44" text-anchor="middle" fill="#1e3a8a" font-family="sans-serif" font-size="12" font-weight="800">СРЕЗЫ СТРОК: ГОЛОВА s[0] · ХВОСТ s[1:]</text>

      <!-- Top Section: Reverse String -->
      <rect x="32" y="64" width="376" height="122" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      <text x="48" y="84" fill="#475569" font-family="sans-serif" font-size="11" font-weight="800">1. РАЗВОРОТ СТРОКИ: reverse("КОД")</text>

      <!-- Head s[0] -->
      <g class="q2-str-head">
        <rect x="46" y="96" width="92" height="44" rx="11" fill="#ede9fe" stroke="#7c3aed" stroke-width="2"/>
        <text x="92" y="115" text-anchor="middle" fill="#6d28d9" font-family="monospace" font-size="11" font-weight="700">s[0] голова</text>
        <text x="92" y="132" text-anchor="middle" fill="#4c1d95" font-family="monospace" font-size="15" font-weight="800">"К"</text>
      </g>

      <text x="152" y="124" text-anchor="middle" fill="#64748b" font-family="monospace" font-size="16" font-weight="800">+</text>

      <!-- Tail s[1:] -->
      <g class="q2-str-tail">
        <rect x="166" y="96" width="112" height="44" rx="11" fill="#dbeafe" stroke="#2563eb" stroke-width="2"/>
        <text x="222" y="115" text-anchor="middle" fill="#1d4ed8" font-family="monospace" font-size="11" font-weight="700">s[1:] хвост</text>
        <text x="222" y="132" text-anchor="middle" fill="#1e3a8a" font-family="monospace" font-size="15" font-weight="800">"ОД" → "ДО"</text>
      </g>

      <text x="292" y="124" text-anchor="middle" fill="#059669" font-family="monospace" font-size="16" font-weight="800">→</text>

      <!-- Result "ДОК" -->
      <rect x="306" y="96" width="88" height="44" rx="11" fill="#d1fae5" stroke="#059669" stroke-width="2"/>
      <text x="350" y="115" text-anchor="middle" fill="#047857" font-family="monospace" font-size="10" font-weight="700">s[1:] + s[0]</text>
      <text x="350" y="132" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="15" font-weight="800">"ДОК"</text>

      <text x="220" y="172" text-anchor="middle" fill="#475569" font-family="monospace" font-size="11" font-weight="700">return reverse(s[1:]) + s[0]  (база: len(s) &lt;= 1)</text>

      <!-- Bottom Section: Palindrome -->
      <rect x="32" y="198" width="376" height="126" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      <text x="48" y="218" fill="#475569" font-family="sans-serif" font-size="11" font-weight="800">2. ПРОВЕРКА ПАЛИНДРОМА: s[0] == s[-1] → s[1:-1]</text>

      <!-- 5 Letter Tiles for Ш А Л А Ш -->
      <g transform="translate(65 230)">
        <rect class="q2-pal-box" x="0" y="0" width="48" height="44" rx="10" fill="#dbeafe" stroke="#2563eb"/>
        <text x="24" y="28" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="17" font-weight="800">Ш</text>

        <rect class="q2-pal-box" x="64" y="0" width="48" height="44" rx="10" fill="#e0e7ff" stroke="#4f46e5"/>
        <text x="88" y="28" text-anchor="middle" fill="#312e81" font-family="monospace" font-size="17" font-weight="800">А</text>

        <rect x="128" y="0" width="54" height="44" rx="10" fill="#d1fae5" stroke="#059669" stroke-width="2.5"/>
        <text x="155" y="28" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="17" font-weight="800">Л</text>

        <rect class="q2-pal-box" x="198" y="0" width="48" height="44" rx="10" fill="#e0e7ff" stroke="#4f46e5"/>
        <text x="222" y="28" text-anchor="middle" fill="#312e81" font-family="monospace" font-size="17" font-weight="800">А</text>

        <rect class="q2-pal-box" x="262" y="0" width="48" height="44" rx="10" fill="#dbeafe" stroke="#2563eb"/>
        <text x="286" y="28" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="17" font-weight="800">Ш</text>
      </g>

      <text x="220" y="306" text-anchor="middle" fill="#059669" font-family="monospace" font-size="12" font-weight="800">s[0] == s[-1] ✓  →  сужаем срез s[1:-1] до базы</text>
      <text x="220" y="346" text-anchor="middle" fill="#527083" font-family="sans-serif" font-size="12" font-weight="700">последовательность уменьшается срезом на каждом шаге</text>
    </svg>`;
  };

  S.recursionVsLoop = function () {
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Сравнение цикла O(1) и рекурсии O(N) по памяти и структуре">
      <style>
        @keyframes q2-loop-spin {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.04); }
        }
        .q2-cmp-pulse { animation: q2-loop-spin 4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      </style>
      <rect x="16" y="14" width="408" height="342" rx="22" fill="#e8f1fa" stroke="#b8cde0" stroke-width="2"/>
      <rect x="28" y="24" width="384" height="30" rx="10" fill="#f5f9fd"/>
      <text x="220" y="44" text-anchor="middle" fill="#1e3a8a" font-family="sans-serif" font-size="12" font-weight="800">АРХИТЕКТУРА ПАМЯТИ: ЦИКЛ O(1) VS РЕКУРСИЯ O(N)</text>

      <!-- Left Column: Loop -->
      <rect x="28" y="64" width="184" height="214" rx="16" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <text x="120" y="88" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="13" font-weight="800">ЦИКЛ (for / while)</text>
      <g class="q2-cmp-pulse">
        <rect x="46" y="106" width="148" height="68" rx="12" fill="#d1fae5" stroke="#059669" stroke-width="2"/>
        <text x="120" y="130" text-anchor="middle" fill="#065f46" font-family="monospace" font-size="12" font-weight="800">1 ячейка в RAM</text>
        <text x="120" y="152" text-anchor="middle" fill="#047857" font-family="monospace" font-size="12" font-weight="700">res = 1 → 2 → 6</text>
      </g>
      <rect x="46" y="192" width="148" height="32" rx="9" fill="#ecfdf5" stroke="#6ee7b7"/>
      <text x="120" y="212" text-anchor="middle" fill="#047857" font-family="monospace" font-size="12" font-weight="800">Память: O(1)</text>
      <text x="120" y="246" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="11" font-weight="700">Перезапись переменной</text>
      <text x="120" y="264" text-anchor="middle" fill="#059669" font-family="sans-serif" font-size="11" font-weight="800">✓ Нет переполнения</text>

      <!-- Right Column: Recursion -->
      <rect x="228" y="64" width="184" height="214" rx="16" fill="#f8fafc" stroke="#60a5fa" stroke-width="1.8"/>
      <text x="320" y="88" text-anchor="middle" fill="#1e3a8a" font-family="sans-serif" font-size="13" font-weight="800">РЕКУРСИЯ (Стек)</text>
      <rect x="246" y="100" width="148" height="24" rx="6" fill="#dbeafe" stroke="#3b82f6" stroke-width="1.5"/>
      <text x="320" y="116" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="11" font-weight="700">кадр 1: f(3)</text>
      <rect x="246" y="128" width="148" height="24" rx="6" fill="#c7d2fe" stroke="#4f46e5" stroke-width="1.5"/>
      <text x="320" y="144" text-anchor="middle" fill="#312e81" font-family="monospace" font-size="11" font-weight="700">кадр 2: f(2)</text>
      <rect x="246" y="156" width="148" height="24" rx="6" fill="#bae6fd" stroke="#0284c7" stroke-width="1.5"/>
      <text x="320" y="172" text-anchor="middle" fill="#0c4a6e" font-family="monospace" font-size="11" font-weight="700">кадр N: f(1)</text>

      <rect x="246" y="192" width="148" height="32" rx="9" fill="#eff6ff" stroke="#93c5fd"/>
      <text x="320" y="212" text-anchor="middle" fill="#1d4ed8" font-family="monospace" font-size="12" font-weight="800">Память: O(N)</text>
      <text x="320" y="246" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="11" font-weight="700">Хранит N вызовов</text>
      <text x="320" y="264" text-anchor="middle" fill="#2563eb" font-family="sans-serif" font-size="11" font-weight="800">✓ Деревья и НОД Евклида</text>

      <!-- Bottom Euclid Banner -->
      <rect x="28" y="288" width="384" height="36" rx="11" fill="#ffffff" stroke="#93c5fd" stroke-width="1.5"/>
      <text x="220" y="311" text-anchor="middle" fill="#1e40af" font-family="monospace" font-size="12" font-weight="800">Алгоритм Евклида: gcd(a, b) = gcd(b, a % b)</text>
      <text x="220" y="346" text-anchor="middle" fill="#527083" font-family="sans-serif" font-size="12" font-weight="700">выбирай цикл для линейных списков, рекурсию — для деревьев</text>
    </svg>`;
  };

  S.recursionExam = function () {
    return `<svg viewBox="0 0 440 370" role="img" aria-label="Минималистичная анимированная матрёшка: открывается, внутри матрёшка поменьше увеличивается и снова открывается">
      <defs>
        <!-- Силуэт матрёшки -->
        <path id="q2-mat-silhouette"
              d="M 0 -114 C -36 -114, -56 -88, -58 -52 C -59 -32, -68 -12, -76 14 C -85 44, -81 82, -58 106 C -46 113, -24 115, 0 115 C 24 115, 46 113, 58 106 C 81 82, 85 44, 76 14 C 68 -12, 59 -32, 58 -52 C 56 -88, 36 -114, 0 -114 Z"/>

        <clipPath id="q2-mat-body-clip">
          <use href="#q2-mat-silhouette"/>
        </clipPath>

        <clipPath id="q2-mat-face-clip">
          <ellipse cx="0" cy="-55" rx="35" ry="33"/>
        </clipPath>

        <!-- Разрез на верхнюю и нижнюю половины по плавной дуге y = 2 -->
        <clipPath id="q2-mat-top-clip">
          <path d="M -95 -130 H 95 V 2 Q 0 9 -95 2 Z"/>
        </clipPath>

        <clipPath id="q2-mat-bot-clip">
          <path d="M -95 2 Q 0 9 95 2 V 130 H -95 Z"/>
        </clipPath>

        <!-- Полная минималистичная матрёшка в палитре 10 ЕМН -->
        <g id="q2-mat-full">
          <g clip-path="url(#q2-mat-body-clip)">
            <!-- Основной фон корпуса -->
            <rect x="-90" y="-120" width="180" height="240" fill="#DCEEFB"/>

            <!-- Мягкие вертикальные полоски на нижней части -->
            <g fill="#CBE4F8" opacity="0.55">
              <rect x="-70" y="-10" width="6" height="130"/>
              <rect x="-56" y="-10" width="6" height="130"/>
              <rect x="-42" y="-10" width="6" height="130"/>
              <rect x="-28" y="-10" width="6" height="130"/>
              <rect x="-14" y="-10" width="6" height="130"/>
              <rect x="0" y="-10" width="6" height="130"/>
              <rect x="14" y="-10" width="6" height="130"/>
              <rect x="28" y="-10" width="6" height="130"/>
              <rect x="42" y="-10" width="6" height="130"/>
              <rect x="56" y="-10" width="6" height="130"/>
              <rect x="70" y="-10" width="6" height="130"/>
            </g>

            <!-- Волнистая кайма платка -->
            <path d="M 0 -22 C -22 4, -50 22, -84 36 L -88 -120 H 88 L 84 36 C 50 22, 22 4, 0 -22 Z" fill="#76B4E6"/>
            <path d="M 0 -17 C -22 7, -50 25, -84 38" fill="none" stroke="#76B4E6" stroke-width="13" stroke-linecap="round" stroke-dasharray="0 13.5"/>
            <path d="M 0 -17 C 22 7, 50 25, 84 38" fill="none" stroke="#76B4E6" stroke-width="13" stroke-linecap="round" stroke-dasharray="0 13.5"/>

            <!-- Верхний платок -->
            <path d="M 0 -28 C -22 -2, -50 15, -86 28 L -90 -120 H 90 L 86 28 C 50 15, 22 -2, 0 -28 Z" fill="#3289CE"/>

            <!-- Две минималистичные пуговки -->
            <circle cx="0" cy="-1" r="3.2" fill="#F6FBFF"/>
            <circle cx="0" cy="11" r="4.8" fill="#F6FBFF"/>

            <!-- Центральный цветок и листья -->
            <g fill="#5BA4E5">
              <path d="M -16 39 C -26 37, -33 30, -31 23 C -23 23, -17 30, -16 39 Z"/>
              <path d="M 16 39 C 26 37, 33 30, 31 23 C 23 23, 17 30, 16 39 Z"/>
              <path d="M -15 77 C -24 79, -30 85, -28 91 C -20 91, -15 85, -15 77 Z"/>
              <path d="M 15 77 C 24 79, 30 85, 28 91 C 20 91, 15 85, 15 77 Z"/>
            </g>

            <!-- Большой цветок в центре -->
            <g transform="translate(0 58)">
              <circle cx="0" cy="-13" r="11" fill="#3289CE"/>
              <circle cx="11.3" cy="-6.5" r="11" fill="#3289CE"/>
              <circle cx="11.3" cy="6.5" r="11" fill="#3289CE"/>
              <circle cx="0" cy="13" r="11" fill="#3289CE"/>
              <circle cx="-11.3" cy="6.5" r="11" fill="#3289CE"/>
              <circle cx="-11.3" cy="-6.5" r="11" fill="#3289CE"/>
              <circle cx="0" cy="0" r="8.5" fill="#1E3A5F"/>
            </g>

            <!-- Боковые маленькие цветы -->
            <g transform="translate(-48 63) scale(0.52)">
              <circle cx="0" cy="-13" r="11" fill="#3289CE"/>
              <circle cx="11.3" cy="-6.5" r="11" fill="#3289CE"/>
              <circle cx="11.3" cy="6.5" r="11" fill="#3289CE"/>
              <circle cx="0" cy="13" r="11" fill="#3289CE"/>
              <circle cx="-11.3" cy="6.5" r="11" fill="#3289CE"/>
              <circle cx="-11.3" cy="-6.5" r="11" fill="#3289CE"/>
              <circle cx="0" cy="0" r="9" fill="#1E3A5F"/>
            </g>
            <g transform="translate(48 63) scale(0.52)">
              <circle cx="0" cy="-13" r="11" fill="#3289CE"/>
              <circle cx="11.3" cy="-6.5" r="11" fill="#3289CE"/>
              <circle cx="11.3" cy="6.5" r="11" fill="#3289CE"/>
              <circle cx="0" cy="13" r="11" fill="#3289CE"/>
              <circle cx="-11.3" cy="6.5" r="11" fill="#3289CE"/>
              <circle cx="-11.3" cy="-6.5" r="11" fill="#3289CE"/>
              <circle cx="0" cy="0" r="9" fill="#1E3A5F"/>
            </g>

            <!-- Светлый нижний ободок донышка -->
            <path d="M -66 104 Q 0 112 66 104 V 120 H -66 Z" fill="#EAF4FC"/>

            <!-- Тонкая линия стыка половин -->
            <path d="M -82 2 Q 0 9 82 2" fill="none" stroke="#FFFFFF" stroke-width="1" opacity="0.45"/>
          </g>

          <!-- Лицо и причёска -->
          <g clip-path="url(#q2-mat-face-clip)">
            <ellipse cx="0" cy="-55" rx="35" ry="33" fill="#F6FBFF"/>
            <!-- Чёлка -->
            <path d="M -38 -59 C -14 -57, 0 -63, 8 -74 C 15 -62, 25 -56, 38 -55 V -92 H -38 Z" fill="#1E3A5F"/>
            <!-- Румянец -->
            <circle cx="-25" cy="-35" r="8.5" fill="#B8DDF8" opacity="0.8"/>
            <circle cx="25" cy="-35" r="8.5" fill="#B8DDF8" opacity="0.8"/>
            <!-- Брови -->
            <path d="M -21 -53 Q -14 -56 -7 -53 M 7 -53 Q 14 -56 21 -53" fill="none" stroke="#1E3A5F" stroke-width="1.5" stroke-linecap="round"/>
            <!-- Глаза -->
            <circle cx="-13.5" cy="-44" r="4.8" fill="#1E3A5F"/>
            <circle cx="-15" cy="-45.5" r="1.5" fill="#FFFFFF"/>
            <circle cx="13.5" cy="-44" r="4.8" fill="#1E3A5F"/>
            <circle cx="12" cy="-45.5" r="1.5" fill="#FFFFFF"/>
            <!-- Улыбка -->
            <path d="M -4.5 -31 Q 0 -27.5 4.5 -31" fill="none" stroke="#3289CE" stroke-width="2.2" stroke-linecap="round"/>
          </g>
        </g>

        <!-- Внутренний бортик нижней половинки (виден при открытии) -->
        <g id="q2-mat-inner-collar">
          <path d="M -72 3 V -6 Q 0 -12 72 -6 V 3 Q 0 9 -72 3 Z" fill="#B5D6F0"/>
          <ellipse cx="0" cy="-6" rx="72" ry="7" fill="#94C0E3"/>
        </g>
      </defs>

      <style>
        @keyframes q2-mat-outer-fade {
          0%, 44% { opacity: 1; transform: scale(1); }
          80%, 100% { opacity: 0; transform: scale(1.12); }
        }
        @keyframes q2-mat-top-lift {
          0%, 8% { transform: translateY(0px); }
          12% { transform: translateY(2px); }
          38%, 46% { transform: translateY(-82px); }
          82%, 100% { transform: translateY(-136px); }
        }
        @keyframes q2-mat-bot-drop {
          0%, 8% { transform: translateY(0px); }
          12% { transform: translateY(-1px); }
          38%, 46% { transform: translateY(46px); }
          82%, 100% { transform: translateY(88px); }
        }
        @keyframes q2-mat-child-zoom {
          0%, 34% { transform: translateY(14px) scale(0.48); }
          84%, 100% { transform: translateY(0px) scale(1); }
        }
        @keyframes q2-mat-shadow-anim {
          0%, 12% { transform: scaleX(1); opacity: 0.55; }
          40% { transform: scaleX(0.65); opacity: 0.35; }
          84%, 100% { transform: scaleX(1); opacity: 0.55; }
        }

        .q2-mat-outer {
          animation: q2-mat-outer-fade 4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        .q2-mat-top-part {
          animation: q2-mat-top-lift 4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        .q2-mat-bot-part {
          animation: q2-mat-bot-drop 4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
        .q2-mat-child {
          animation: q2-mat-child-zoom 4s cubic-bezier(0.34, 1.18, 0.64, 1) infinite;
        }
        .q2-mat-shadow {
          animation: q2-mat-shadow-anim 4s cubic-bezier(0.4, 0, 0.2, 1) infinite;
        }
      </style>

      <g transform="translate(220 186)">
        <!-- Мягкая тень под матрёшкой -->
        <g transform="translate(0 115)">
          <ellipse class="q2-mat-shadow" cx="0" cy="0" rx="58" ry="8" fill="#C5DDF0"/>
        </g>

        <!-- Задний внутренний ободок открывающейся матрёшки -->
        <g class="q2-mat-outer">
          <g class="q2-mat-top-part">
            <ellipse cx="0" cy="2" rx="75" ry="6" fill="#94C0E3"/>
          </g>
          <g class="q2-mat-bot-part">
            <use href="#q2-mat-inner-collar"/>
          </g>
        </g>

        <!-- Внутренняя матрёшка поменьше (плавно вырастает до полного размера) -->
        <g class="q2-mat-child">
          <use href="#q2-mat-full"/>
        </g>

        <!-- Внешняя матрёшка (разделяется на две половинки по линии стыка) -->
        <g class="q2-mat-outer">
          <g class="q2-mat-bot-part">
            <use href="#q2-mat-full" clip-path="url(#q2-mat-bot-clip)"/>
          </g>
          <g class="q2-mat-top-part">
            <use href="#q2-mat-full" clip-path="url(#q2-mat-top-clip)"/>
          </g>
        </g>
      </g>
    </svg>`;
  };

  S.sort = function () {
    const items = [
      { id: 0, val: 7, h: 122 },
      { id: 1, val: 3, h: 66 },
      { id: 2, val: 9, h: 152 },
      { id: 3, val: 1, h: 38 },
      { id: 4, val: 5, h: 94 },
      { id: 5, val: 8, h: 138 }
    ];
    return `<svg viewBox="0 0 440 340" role="img" aria-label="Анимированная сортировка блоков по возрастанию" data-q2-auto-sort>
      <defs>
        <linearGradient id="q2s-bar-def" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#818cf8"/>
          <stop offset="1" stop-color="#4f46e5"/>
        </linearGradient>
        <linearGradient id="q2s-bar-cmp" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fbbf24"/>
          <stop offset="1" stop-color="#d97706"/>
        </linearGradient>
        <linearGradient id="q2s-bar-ok" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#34d399"/>
          <stop offset="1" stop-color="#059669"/>
        </linearGradient>
      </defs>
      <rect class="q2-scene-panel" x="28" y="30" width="384" height="252" rx="24"/>
      <line x1="52" y1="234" x2="388" y2="234" stroke="rgba(148,163,184,0.35)" stroke-width="2" stroke-linecap="round"/>
      <g class="q2-autosort-bars">
        ${items.map((item, slot) => {
          const x = 58 + slot * 56;
          const y = 232 - item.h;
          return `<g class="q2-autosort-item" data-item-id="${item.id}" data-val="${item.val}" data-h="${item.h}" transform="translate(${x} 0)">
            <rect class="q2-autosort-rect" x="0" y="${y}" width="42" height="${item.h}" rx="12"/>
            <rect class="q2-autosort-badge" x="5" y="242" width="32" height="26" rx="8"/>
            <text class="q2-autosort-val" x="21" y="260" text-anchor="middle">${item.val}</text>
          </g>`;
        }).join('')}
      </g>
      <text class="q2-scene-caption" data-sort-status x="220" y="314" text-anchor="middle">блоки плавно меняются местами до полного порядка</text>
    </svg>`;
  };

  S.graph = function () {
    const nodes = [['A', 76, 92], ['B', 214, 62], ['C', 214, 172], ['D', 352, 112], ['E', 352, 242]];
    const edges = [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D'], ['D', 'E']];
    const pos = Object.fromEntries(nodes.map(([id, x, y]) => [id, [x, y]]));
    return `<svg viewBox="0 0 440 330" role="img" aria-label="Граф из пяти вершин">
      ${edges.map(([u, v], i) => `<line class="q2-scene-edge" x1="${pos[u][0]}" y1="${pos[u][1]}" x2="${pos[v][0]}" y2="${pos[v][1]}" style="animation-delay:${i * 0.18}s"></line>
        <line class="q2-scene-edge-flow" x1="${pos[u][0]}" y1="${pos[u][1]}" x2="${pos[v][0]}" y2="${pos[v][1]}" style="animation-delay:${i * 0.18 + 0.4}s"></line>`).join('')}
      ${nodes.map(([id, x, y], i) => `<g class="q2-scene-node${i === 0 ? ' is-start' : ''}" style="animation-delay:${i * 0.2}s">
        <circle cx="${x}" cy="${y}" r="24"/><text x="${x}" y="${y + 5}">${id}</text></g>`).join('')}
      ${label(220, 308, 'вершины · рёбра · пути', 'q2-scene-caption')}
    </svg>`;
  };

  S.bfs = function () {
    return `<svg class="q2-bfs-signal" viewBox="0 0 440 340" role="img" aria-label="Поиск в ширину: сигнал расходится от A к соседям, затем к следующему уровню">
      <circle class="q2-scene-ring" cx="220" cy="156" r="118"/>
      <circle class="q2-scene-ring is-mid" cx="220" cy="156" r="76"/>
      <circle class="q2-scene-ring is-in" cx="220" cy="156" r="36"/>
      ${[[138, 92], [300, 92]].map(([x, y], i) => `<line class="q2-scene-edge-flow" x1="220" y1="156" x2="${x}" y2="${y}" style="animation-delay:${0.3 + i * 0.2}s"></line>`).join('')}
      <g class="q2-scene-node is-start"><circle cx="220" cy="156" r="24"/><text x="220" y="161">A</text></g>
      ${[['B', 138, 92], ['C', 300, 92]].map(([id, x, y], i) => `<g class="q2-scene-node is-level" style="animation-delay:${0.4 + i * 0.2}s"><circle cx="${x}" cy="${y}" r="22"/><text x="${x}" y="${y + 5}">${id}</text></g>`).join('')}
      ${[['D', 96, 226], ['E', 220, 256], ['F', 344, 226]].map(([id, x, y], i) => `<g class="q2-scene-node is-level-2" style="animation-delay:${0.9 + i * 0.2}s"><circle cx="${x}" cy="${y}" r="20"/><text x="${x}" y="${y + 5}">${id}</text></g>`).join('')}
      ${label(220, 320, 'сначала все соседи, потом следующий уровень', 'q2-scene-caption')}
    </svg>`;
  };

  S.dfs = function () {
    return `<svg viewBox="0 0 440 340" role="img" aria-label="Поиск в глубину по одной ветви">
      <path class="q2-scene-deep" d="M76 92 L 160 92 L 244 132 L 328 132 L 372 208" fill="none"/>
      ${[['A', 76, 92], ['B', 160, 92], ['C', 244, 132], ['D', 328, 132], ['E', 372, 208]].map(([id, x, y], i) => `<g class="q2-scene-node is-deep" style="animation-delay:${i * 0.28}s"><circle cx="${x}" cy="${y}" r="22"/><text x="${x}" y="${y + 5}">${id}</text></g>`).join('')}
      <g class="q2-scene-stack-mini" transform="translate(52 206)">
        <rect width="120" height="82" rx="14"/>
        ${['A', 'B', 'C'].map((id, i) => `<text x="16" y="${26 + i * 20}">${id}</text>`).join('')}
      </g>
      ${label(300, 276, 'стек', 'q2-scene-side')}
      ${label(220, 320, 'идём вглубь, пока есть непосещённый сосед', 'q2-scene-caption')}
    </svg>`;
  };

  S.weighted = function () {
    return `<svg viewBox="0 0 460 340" role="img" aria-label="Взвешенный граф с двумя маршрутами" data-q2-float-graph="weighted">
      <defs>
        <filter id="q2-node-inset-sw" x="-40%" y="-40%" width="180%" height="180%">
          <feOffset dx="2.5" dy="2.5" in="SourceAlpha" result="offsetDark"/>
          <feGaussianBlur stdDeviation="2.2" in="offsetDark" result="blurDark"/>
          <feComposite operator="out" in="SourceAlpha" in2="blurDark" result="inverseDark"/>
          <feFlood flood-color="#B28774" flood-opacity="0.55" result="colorDark"/>
          <feComposite operator="in" in="colorDark" in2="inverseDark" result="shadowDark"/>

          <feOffset dx="-2" dy="-2" in="SourceAlpha" result="offsetLight"/>
          <feGaussianBlur stdDeviation="1.8" in="offsetLight" result="blurLight"/>
          <feComposite operator="out" in="SourceAlpha" in2="blurLight" result="inverseLight"/>
          <feFlood flood-color="#ffffff" flood-opacity="0.95" result="colorLight"/>
          <feComposite operator="in" in="colorLight" in2="inverseLight" result="shadowLight"/>

          <feMerge>
            <feMergeNode in="SourceGraphic"/>
            <feMergeNode in="shadowDark"/>
            <feMergeNode in="shadowLight"/>
          </feMerge>
        </filter>
      </defs>
      <!-- Edges -->
      <g class="q2-float-edge" data-from="A" data-to="B">
        <line class="q2-scene-edge" x1="90" y1="157" x2="190" y2="97"></line>
        <line class="q2-scene-edge-flow" x1="90" y1="157" x2="190" y2="97"></line>
      </g>
      <g class="q2-float-edge" data-from="B" data-to="D">
        <line class="q2-scene-edge" x1="231" y1="95" x2="351" y2="159"></line>
        <line class="q2-scene-edge-flow" x1="231" y1="95" x2="351" y2="159"></line>
      </g>
      <g class="q2-float-edge" data-from="A" data-to="C">
        <line class="q2-scene-edge is-short" x1="90" y1="183" x2="190" y2="243"></line>
        <line class="q2-scene-edge-flow" x1="90" y1="183" x2="190" y2="243"></line>
      </g>
      <g class="q2-float-edge" data-from="C" data-to="D">
        <line class="q2-scene-edge is-short" x1="231" y1="245" x2="351" y2="181"></line>
        <line class="q2-scene-edge-flow" x1="231" y1="245" x2="351" y2="181"></line>
      </g>

      <!-- Weights -->
      <g class="q2-scene-weight" data-edge="A-B">
        <rect x="126" y="115" width="28" height="22" rx="8"></rect>
        <text x="140" y="131">7</text>
      </g>
      <g class="q2-scene-weight" data-edge="B-D">
        <rect x="277" y="115" width="28" height="22" rx="8"></rect>
        <text x="291" y="131">8</text>
      </g>
      <g class="q2-scene-weight" data-edge="A-C">
        <rect x="126" y="201" width="28" height="22" rx="8"></rect>
        <text x="140" y="217">7</text>
      </g>
      <g class="q2-scene-weight" data-edge="C-D">
        <rect x="277" y="201" width="28" height="22" rx="8"></rect>
        <text x="291" y="217">8</text>
      </g>

      <!-- Nodes (clean recessed without rainbow colors) -->
      <g class="q2-scene-node" data-node="A">
        <circle cx="70" cy="170" r="24" filter="url(#q2-node-inset-sw)"></circle>
        <text x="70" y="176">A</text>
      </g>
      <g class="q2-scene-node" data-node="B">
        <circle cx="210" cy="84" r="24" filter="url(#q2-node-inset-sw)"></circle>
        <text x="210" y="90">B</text>
      </g>
      <g class="q2-scene-node" data-node="C">
        <circle cx="210" cy="256" r="24" filter="url(#q2-node-inset-sw)"></circle>
        <text x="210" y="262">C</text>
      </g>
      <g class="q2-scene-node" data-node="D">
        <circle cx="372" cy="170" r="24" filter="url(#q2-node-inset-sw)"></circle>
        <text x="372" y="176">D</text>
      </g>
    </svg>`;
  };

  S.project = function () {
    return `<svg viewBox="0 0 440 340" role="img" aria-label="Обработка набора данных">
      <rect class="q2-scene-panel" x="42" y="52" width="356" height="228" rx="24"/>
      ${[0, 1, 2, 3, 4].map(i => `<g class="q2-scene-row" style="animation-delay:${i * 0.2}s">
        <rect x="66" y="${78 + i * 36}" width="308" height="26" rx="8"/>
        <circle cx="86" cy="${91 + i * 36}" r="6"/>
        ${label(112, 96 + i * 36, ['700', '350', '500', '200', '450'][i], 'q2-scene-cell')}
        ${label(300, 96 + i * 36, '·', 'q2-scene-cell')}
      </g>`).join('')}
      <rect class="q2-scene-progress" x="66" y="262" width="308" height="8" rx="4"/>
      <rect class="q2-scene-progress-fill" x="66" y="262" width="214" height="8" rx="4"/>
      ${label(220, 316, 'отсортировать → найти → объяснить', 'q2-scene-caption')}
    </svg>`;
  };

  S.soch = function () {
    return `<svg viewBox="0 0 440 340" role="img" aria-label="Суммативное оценивание за 2 четверть">
      <style>
        @keyframes sochFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
        @keyframes sochBar { 0% { width: 42px; } 55% { width: 260px; } 100% { width: 260px; } }
        @keyframes sochRow { 0%,100% { opacity: .62; } 45%,75% { opacity: 1; } }
        @keyframes sochBadge { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }
        .soch-sheet { animation: sochFloat 4.2s ease-in-out infinite; }
        .soch-bar-fill { animation: sochBar 3.6s ease-in-out infinite alternate; }
        .soch-item { animation: sochRow 3.2s ease-in-out infinite; }
        .soch-seal { transform-origin: 352px 74px; animation: sochBadge 2.8s ease-in-out infinite; }
      </style>
      <g class="soch-sheet">
        <rect class="q2-scene-panel" x="50" y="38" width="320" height="248" rx="24"/>
        <rect x="136" y="24" width="148" height="28" rx="14" fill="var(--primary, #3289ce)"/>
        <text x="210" y="42" text-anchor="middle" fill="#ffffff" font-size="11.5" font-weight="800" letter-spacing="0.08em">СОЧ · 2 ЧЕТВЕРТЬ</text>

        <g class="soch-item" style="animation-delay:0s">
          <rect x="74" y="76" width="272" height="44" rx="14" fill="var(--surface-lift, #ffffff)" stroke="rgba(50,137,206,0.22)" stroke-width="1.5"/>
          <circle cx="100" cy="98" r="12" fill="var(--primary-light, rgba(50,137,206,0.14))"/>
          <path d="M95 98 l3.5 3.5 l6.5 -7" fill="none" stroke="var(--primary, #3289ce)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="124" y="95" fill="var(--text, #244761)" font-size="13" font-weight="800">1. Рекурсия и стек вызовов</text>
          <text x="124" y="110" fill="var(--muted, #607f96)" font-size="10.5" font-weight="600">база · шаг · трассировка</text>
        </g>

        <g class="soch-item" style="animation-delay:0.55s">
          <rect x="74" y="132" width="272" height="44" rx="14" fill="var(--surface-lift, #ffffff)" stroke="rgba(50,137,206,0.22)" stroke-width="1.5"/>
          <circle cx="100" cy="154" r="12" fill="var(--primary-light, rgba(50,137,206,0.14))"/>
          <path d="M95 154 l3.5 3.5 l6.5 -7" fill="none" stroke="var(--primary, #3289ce)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="124" y="151" fill="var(--text, #244761)" font-size="13" font-weight="800">2. Алгоритмы сортировки</text>
          <text x="124" y="166" fill="var(--muted, #607f96)" font-size="10.5" font-weight="600">пузырёк · выбор · вставки · quicksort</text>
        </g>

        <g class="soch-item" style="animation-delay:1.1s">
          <rect x="74" y="188" width="272" height="44" rx="14" fill="var(--surface-lift, #ffffff)" stroke="rgba(50,137,206,0.22)" stroke-width="1.5"/>
          <circle cx="100" cy="210" r="12" fill="var(--primary-light, rgba(50,137,206,0.14))"/>
          <path d="M95 210 l3.5 3.5 l6.5 -7" fill="none" stroke="var(--primary, #3289ce)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
          <text x="124" y="207" fill="var(--text, #244761)" font-size="13" font-weight="800">3. Практика Python и сложность</text>
          <text x="124" y="222" fill="var(--muted, #607f96)" font-size="10.5" font-weight="600">sorted() · key · lambda · O(n log n)</text>
        </g>

        <rect x="74" y="248" width="272" height="10" rx="5" fill="var(--surface-recess, #d5e6f5)"/>
        <rect class="soch-bar-fill" x="74" y="248" width="260" height="10" rx="5" fill="var(--primary, #3289ce)"/>
        <text x="210" y="275" text-anchor="middle" fill="var(--muted, #607f96)" font-size="11" font-weight="700">Максимум: 24 балла · 40 минут</text>
      </g>

      <g class="soch-seal">
        <circle cx="352" cy="74" r="28" fill="var(--primary, #3289ce)"/>
        <circle cx="352" cy="74" r="22" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-dasharray="3 3"/>
        <text x="352" y="73" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="900">24</text>
        <text x="352" y="86" text-anchor="middle" fill="rgba(255,255,255,0.9)" font-size="8.5" font-weight="700">БАЛЛА</text>
      </g>
    </svg>`;
  };
})();
