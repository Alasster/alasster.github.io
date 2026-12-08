/* ==========================================================================
   11 КЛАСС · 2 ЧЕТВЕРТЬ — ТЕОРИЯ ГРАФОВ
   Данные уроков. Акцент на моделировании связей и интерактивных обходах.
   ========================================================================== */
(function () {
  'use strict';

  function traversalTrace(mode) {
    const graph = { A: ['B', 'C'], B: ['A', 'D'], C: ['A'], D: ['B'] };
    const steps = [];
    const add = (line, desc) => steps.push({ line, desc });
    const list = values => `[${values.join(', ')}]`;
    if (mode === 'bfs') {
      add(1, 'Подключаем deque — очередь.');
      add(3, 'Определяем функцию bfs.');
      add(20, 'Создаём словарь соседей graph.');
      add(21, 'Вызываем bfs(graph, "A"); print ждёт результат.');
      const queue = ['A'], visited = new Set(['A']), dist = { A: 0 };
      add(4, 'Очередь: [A].');
      add(5, 'Отмечены: A.');
      add(6, 'Расстояние до A: 0.');
      add(7, 'parent[A] = None: до старта предыдущей вершины нет.');
      while (queue.length) {
        add(9, `Очередь ${list(queue)} не пуста — продолжаем.`);
        const u = queue.shift();
        add(10, `Берём ${u}. Очередь: ${list(queue)}.`);
        for (const v of graph[u]) {
          add(11, `Сосед вершины ${u}: ${v}.`);
          add(12, visited.has(v) ? `${v} уже отмечена — пропускаем.` : `${v} ещё не отмечена — добавим.`);
          if (visited.has(v)) continue;
          visited.add(v); add(13, `Отмечаем ${v}. Отмечены: ${[...visited].join(', ')}.`);
          dist[v] = dist[u] + 1; add(14, `dist[${v}] = ${dist[u]} + 1 = ${dist[v]}.`);
          add(15, `parent[${v}] = ${u}: в ${v} пришли из ${u}.`);
          queue.push(v); add(16, `Добавляем ${v} в конец. Очередь: ${list(queue)}.`);
        }
      }
      add(9, 'Очередь пуста — выходим из цикла.');
      add(18, 'Возвращаем расстояния и предыдущие вершины для восстановления пути.');
      steps.push({ line: 21, out: "({'A': 0, 'B': 1, 'C': 1, 'D': 2}, {'A': None, 'B': 'A', 'C': 'A', 'D': 'B'})" });
    } else {
      add(1, 'Определяем функцию dfs.');
      add(15, 'Создаём тот же словарь соседей graph.');
      add(16, 'Вызываем dfs(graph, "A"); print ждёт результат.');
      add(2, 'Создаём пустое множество отмеченных вершин.');
      add(3, 'Создаём пустой список order.');
      add(5, 'Определяем вложенную функцию visit.');
      add(12, 'Запускаем visit(A).');
      const visited = new Set(), order = [], stack = [];
      const visit = u => {
        stack.push(u); visited.add(u);
        add(6, `Отмечаем ${u}. Стек вызовов: ${list(stack)}.`);
        order.push(u); add(7, `Добавляем ${u} в порядок: ${list(order)}.`);
        for (const v of graph[u]) {
          add(8, `Сосед вершины ${u}: ${v}.`);
          add(9, visited.has(v) ? `${v} уже отмечена — пропускаем.` : `${v} ещё не отмечена — идём глубже.`);
          if (!visited.has(v)) {
            add(10, `Вызываем visit(${v}); проверку ${u} продолжим после возврата.`);
            visit(v);
          }
        }
        stack.pop();
        add(8, stack.length ? `У ${u} соседи закончились. Возвращаемся к ${stack[stack.length - 1]}.` : 'У A соседи закончились. Обход завершён.');
      };
      visit('A');
      add(13, 'Возвращаем порядок первого посещения.');
      steps.push({ line: 16, out: "['A', 'B', 'D', 'C']" });
    }
    return { steps, controls: true, title: 'Разбор по строкам · результат print в конце' };
  }

  /* --- статические схемы для объяснений --- */

  const INTRO_SVG = `<svg viewBox="0 0 520 270" role="img" aria-label="Граф из четырёх вершин и четырёх рёбер">
    <line class="q2-scene-edge" x1="90" y1="80" x2="250" y2="62"/>
    <line class="q2-scene-edge" x1="90" y1="80" x2="170" y2="208"/>
    <line class="q2-scene-edge" x1="250" y1="62" x2="170" y2="208"/>
    <line class="q2-scene-edge" x1="170" y1="208" x2="400" y2="150"/>
    <g class="q2-scene-node is-start"><circle cx="90" cy="80" r="23"/><text x="90" y="85">A</text></g>
    <g class="q2-scene-node is-level"><circle cx="250" cy="62" r="23"/><text x="250" y="67">B</text></g>
    <g class="q2-scene-node is-level-2"><circle cx="170" cy="208" r="23"/><text x="170" y="213">C</text></g>
    <g class="q2-scene-node is-deep"><circle cx="400" cy="150" r="23"/><text x="400" y="155">D</text></g>
    <text class="q2-scene-node-text" x="90" y="122">степень 2</text>
    <text class="q2-scene-node-text" x="250" y="104">степень 2</text>
    <text class="q2-scene-node-text" x="170" y="250">степень 3</text>
    <text class="q2-scene-node-text" x="400" y="192">степень 1</text>
    <text class="q2-scene-caption" x="260" y="30" text-anchor="middle">4 вершины · 4 ребра · сумма степеней 8</text>
  </svg>`;

  const DIRECTED_SVG = `<svg viewBox="0 0 520 250" role="img" aria-label="Ориентированный граф со стрелками на рёбрах">
    <defs>
      <marker id="q11-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#7c8aa5"/></marker>
      <filter id="q2-node-inset-d" x="-40%" y="-40%" width="180%" height="180%">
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
    <line class="q2-scene-edge" x1="113" y1="78" x2="236" y2="65" marker-end="url(#q11-arrow)"/>
    <line class="q2-scene-edge" x1="104" y1="100" x2="166" y2="190" marker-end="url(#q11-arrow)"/>
    <line class="q2-scene-edge" x1="249" y1="83" x2="191" y2="189" marker-end="url(#q11-arrow)"/>
    <line class="q2-scene-edge" x1="203" y1="204" x2="377" y2="156" marker-end="url(#q11-arrow)"/>
    <line class="q2-scene-edge is-short" x1="380" y1="137" x2="280" y2="75" marker-end="url(#q11-arrow)"/>
    <g class="q2-scene-node"><circle cx="90" cy="80" r="23" filter="url(#q2-node-inset-d)"/><text x="90" y="86">A</text></g>
    <g class="q2-scene-node"><circle cx="260" cy="62" r="23" filter="url(#q2-node-inset-d)"/><text x="260" y="68">B</text></g>
    <g class="q2-scene-node"><circle cx="180" cy="210" r="23" filter="url(#q2-node-inset-d)"/><text x="180" y="216">C</text></g>
    <g class="q2-scene-node"><circle cx="400" cy="150" r="23" filter="url(#q2-node-inset-d)"/><text x="400" y="156">D</text></g>
  </svg>`;

  const WEIGHT_SVG = `<svg viewBox="0 0 520 260" role="img" aria-label="Взвешенный граф с числами на рёбрах" data-q2-float-graph="weighted-concept">
    <defs>
      <filter id="q2-node-inset-w" x="-40%" y="-40%" width="180%" height="180%">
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
    <g class="q2-float-edge" data-from="A" data-to="B">
      <line class="q2-scene-edge" x1="113" y1="78" x2="236" y2="65"/>
      <line class="q2-scene-edge-flow" x1="113" y1="78" x2="236" y2="65"/>
    </g>
    <g class="q2-float-edge" data-from="A" data-to="C">
      <line class="q2-scene-edge is-short" x1="104" y1="100" x2="166" y2="190"/>
      <line class="q2-scene-edge-flow" x1="104" y1="100" x2="166" y2="190"/>
    </g>
    <g class="q2-float-edge" data-from="B" data-to="C">
      <line class="q2-scene-edge" x1="249" y1="83" x2="191" y2="189"/>
      <line class="q2-scene-edge-flow" x1="249" y1="83" x2="191" y2="189"/>
    </g>
    <g class="q2-float-edge" data-from="C" data-to="D">
      <line class="q2-scene-edge" x1="203" y1="204" x2="377" y2="156"/>
      <line class="q2-scene-edge-flow" x1="203" y1="204" x2="377" y2="156"/>
    </g>
    <g class="q2-scene-weight" data-edge="A-B"><rect x="161" y="60" width="28" height="22" rx="8"/><text x="175" y="76">8</text></g>
    <g class="q2-scene-weight" data-edge="A-C"><rect x="121" y="134" width="28" height="22" rx="8"/><text x="135" y="150">7</text></g>
    <g class="q2-scene-weight" data-edge="B-C"><rect x="206" y="125" width="28" height="22" rx="8"/><text x="220" y="141">8</text></g>
    <g class="q2-scene-weight" data-edge="C-D"><rect x="276" y="169" width="28" height="22" rx="8"/><text x="290" y="185">10</text></g>
    <g class="q2-scene-node" data-node="A"><circle cx="90" cy="80" r="23" filter="url(#q2-node-inset-w)"/><text x="90" y="86">A</text></g>
    <g class="q2-scene-node" data-node="B"><circle cx="260" cy="62" r="23" filter="url(#q2-node-inset-w)"/><text x="260" y="68">B</text></g>
    <g class="q2-scene-node" data-node="C"><circle cx="180" cy="210" r="23" filter="url(#q2-node-inset-w)"/><text x="180" y="216">C</text></g>
    <g class="q2-scene-node" data-node="D"><circle cx="400" cy="150" r="23" filter="url(#q2-node-inset-w)"/><text x="400" y="156">D</text></g>
  </svg>`;

  const BFS_SVG = `<svg data-q2-slide-motion viewBox="0 0 560 330" role="img" aria-label="Слои обхода в ширину; порядок посещения A, B, C, D, E, F">
    ${[0, -1.6, -3.2].map(begin => `<circle class="q2-scene-ring" cx="70" cy="140" r="26" fill="none">
      <animate attributeName="r" from="26" to="178" dur="4.8s" begin="${begin}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;.8;.45;0" keyTimes="0;.08;.78;1" dur="4.8s" begin="${begin}s" repeatCount="indefinite"/>
    </circle>`).join('')}
    <line class="q2-scene-edge" x1="70" y1="140" x2="188" y2="86"/>
    <line class="q2-scene-edge" x1="70" y1="140" x2="188" y2="194"/>
    <line class="q2-scene-edge" x1="188" y1="86" x2="330" y2="60"/>
    <line class="q2-scene-edge" x1="188" y1="86" x2="330" y2="140"/>
    <line class="q2-scene-edge" x1="188" y1="194" x2="330" y2="140"/>
    <line class="q2-scene-edge" x1="330" y1="140" x2="470" y2="140"/>
    ${['M70 140 L188 86', 'M70 140 L188 194', 'M188 86 L330 60', 'M188 86 L330 140', 'M188 194 L330 140', 'M330 140 L470 140'].map((path, i) => {
      return [0, .1, .2].map(offset => {
      const start = [.01, .01, .23, .23, .23, .45][i] + offset;
      const end = start + .14;
      return `<circle r="6" fill="#e58b36" stroke="#fff0e7" stroke-width="2" opacity="0">
        <animateMotion path="${path}" dur="10s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0;1;1" keyTimes="0;${start};${end};1"/>
        <animate attributeName="opacity" values="0;1;0;0" keyTimes="0;${start};${end};1" calcMode="discrete" dur="10s" repeatCount="indefinite"/>
      </circle>`;
      }).join('');
    }).join('')}
    <path class="q2-scene-deep" d="M70 140 L188 86 L330 140 L470 140" fill="none" opacity="0">
      <animate attributeName="opacity" values="0;1;0" keyTimes="0;.87;1" calcMode="discrete" dur="10s" repeatCount="indefinite"/>
    </path>
    <g class="q2-scene-node is-start"><circle cx="70" cy="140" r="23"/><text x="70" y="145">A</text></g>
    <g class="q2-scene-node is-level"><circle cx="188" cy="86" r="23"/><text x="188" y="91">B</text></g>
    <g class="q2-scene-node is-level"><circle cx="188" cy="194" r="23"/><text x="188" y="199">C</text></g>
    <g class="q2-scene-node is-level-2"><circle cx="330" cy="60" r="23"/><text x="330" y="65">D</text></g>
    <g class="q2-scene-node is-level-2"><circle cx="330" cy="140" r="23"/><text x="330" y="145">E</text></g>
    <g class="q2-scene-node is-deep"><circle cx="470" cy="140" r="23"/><text x="470" y="145">F</text></g>
    <text class="q2-scene-node-text" x="70" y="182">слой 0</text>
    <text class="q2-scene-node-text" x="188" y="242">слой 1</text>
    <text class="q2-scene-node-text" x="330" y="190">слой 2</text>
    <text class="q2-scene-node-text" x="470" y="190">слой 3</text>
    <text class="q2-scene-caption" x="280" y="300" text-anchor="middle">Проверяем вершины по слоям: A, B, C, D, E, F</text>
    <text class="q2-scene-caption" x="280" y="324" text-anchor="middle">Затем выделяем путь до F: A → B → E → F · 3 перехода</text>
  </svg>`;

  const DFS_SVG = `<svg viewBox="0 0 560 280" role="img" aria-label="Обход в глубину и стек вызовов">
    <line class="q2-scene-edge" x1="80" y1="70" x2="230" y2="70"/>
    <line class="q2-scene-edge" x1="230" y1="70" x2="360" y2="70"/>
    <line class="q2-scene-edge" x1="360" y1="70" x2="470" y2="70"/>
    <line class="q2-scene-edge is-short" x1="80" y1="92" x2="80" y2="176"/>
    <line class="q2-scene-deep" d="M80 70 H 230 H 360 H 470" fill="none"/>
    <g class="q2-scene-node is-start"><circle cx="80" cy="70" r="23"/><text x="80" y="75">A</text></g>
    <g class="q2-scene-node is-level"><circle cx="230" cy="70" r="23"/><text x="230" y="75">B</text></g>
    <g class="q2-scene-node is-level-2"><circle cx="360" cy="70" r="23"/><text x="360" y="75">D</text></g>
    <g class="q2-scene-node is-deep"><circle cx="470" cy="70" r="23"/><text x="470" y="75">E</text></g>
    <g class="q2-scene-node is-deep"><circle cx="80" cy="200" r="23"/><text x="80" y="205">C</text></g>
    <g class="q2-scene-stack-mini">
      <rect x="300" y="140" width="200" height="34" rx="10"/><text x="316" y="162">E · идём вглубь</text>
      <rect x="300" y="180" width="200" height="34" rx="10"/><text x="316" y="202">D</text>
      <rect x="300" y="220" width="200" height="34" rx="10"/><text x="316" y="242">B · A</text>
    </g>
    <text class="q2-scene-caption" x="80" y="252" text-anchor="middle">сначала глубина, потом возврат</text>
  </svg>`;

  const DFS_BRANCH_SVG = `<svg data-q2-slide-motion viewBox="0 0 560 330" role="img" aria-label="DFS на графе со связями A—B, A—C, B—D, B—E, C—E, E—F. Порядок обхода: A, B, D, E, C, F.">
    <g class="q2-scene-edge">
      <line x1="70" y1="140" x2="188" y2="86"/>
      <line x1="70" y1="140" x2="188" y2="194"/>
      <line x1="188" y1="86" x2="330" y2="60"/>
      <line x1="188" y1="86" x2="330" y2="140"/>
      <line x1="188" y1="194" x2="330" y2="140"/>
      <line x1="330" y1="140" x2="470" y2="140"/>
    </g>
    <path class="q2-scene-deep" d="M70 140 L188 86 L330 60 L188 86 L330 140 L188 194 L330 140 L470 140" fill="none"/>
    ${[0, -1, -2].map(begin => `<circle r="5" fill="#e58b36" stroke="#fff0e7" stroke-width="2"><animateMotion path="M70 140 L188 86 L330 60 L188 86 L330 140 L188 194 L330 140 L470 140" dur="10s" begin="${begin}s" repeatCount="indefinite" calcMode="paced"/></circle>`).join('')}
    ${[['A',70,140,1],['B',188,86,2],['C',188,194,5],['D',330,60,3],['E',330,140,4],['F',470,140,6]].map(([id,x,y,step]) => `<g class="q2-scene-node"><circle cx="${x}" cy="${y}" r="23"/><text x="${x}" y="${y+5}">${id}</text></g><text class="q2-scene-node-text" x="${x}" y="${y+43}">${step}-я</text>`).join('')}
    <text class="q2-scene-caption" x="280" y="300" text-anchor="middle">A → B → D ↩ B → E → C ↩ E → F</text>
    <text class="q2-scene-caption" x="280" y="322" text-anchor="middle">↩ — возврат к предыдущей вершине</text>
  </svg>`;

  /* ==========================================================================
     УРОК 1. Граф: вершины и рёбра
     ========================================================================== */
  Q2.add('11-q2-1', {
    num: 1,
    cls: '11 класс',
    title: 'Теория графов',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 1',
        title: 'Теория <span class="accent-text">графов</span>',
        lead: 'Метро, друзья в социальной сети, дороги между городами, ссылки между сайтами — всё это удобно описывать одинаково: точками и линиями между ними.',
        goal: 'Описывать объекты и связи между ними с помощью графов.',
        goalCode: '11.2.1.1',
        chips: [
          { icon: 'fas fa-circle-nodes', text: 'Вершины и рёбра' },
          { icon: 'fas fa-calculator', text: 'Степень вершины' },
          { icon: 'fas fa-globe', text: 'Модели реальных сетей' }
        ],
        visual: 'graph',
        visualCaption: 'Одна модель — сотни разных задач',
        cta: 'Разобрать первый граф'
      },
      {
        k: 'concept',
        eyebrow: '02 · ОСНОВНЫЕ ПОНЯТИЯ',
        title: 'Точки и линии',
        lead: 'Граф G = (V, E): V — множество вершин, E — множество рёбер. Вершина обозначает объект, ребро — связь между двумя объектами.',
        blocks: [
          {
            t: 'split',
            cls: 'q2-graph-split',
            left: [
              {
                t: 'definition',
                icon: 'fas fa-circle-nodes',
                title: 'Граф',
                text: 'Граф — это набор вершин и набор рёбер, каждое из которых соединяет пару вершин. Рёбра обозначают как {A, B} — связь между A и B.'
              }
            ],
            right: [
              { t: 'svg', compact: true, svg: INTRO_SVG, caption: 'Слева направо: вершина A связана с B и C, вершина C — ещё и с D' }
            ]
          },
          {
            t: 'cards',
            cols: 3,
            items: [
              { badge: 'V', title: 'Вершина', text: 'Объект: станция метро, человек, город, страница сайта. На рисунке — кружок с подписью.', tone: 'violet' },
              { badge: 'E', title: 'Ребро', text: 'Связь между двумя вершинами: перегон, дружба, дорога. На рисунке — линия.', tone: 'cyan' },
              { badge: 'n, m', title: 'Размеры', text: 'n — число вершин, m — число рёбер. Для схемы выше n = 4, m = 4.', tone: 'amber' }
            ]
          },
          {
            t: 'callout',
            icon: 'fas fa-lightbulb',
            title: 'Главная идея',
            text: 'Граф не хранит лишних подробностей. Нам не важно, какого цвета станция, — важно, какие станции соединены. Именно поэтому одна модель подходит для десятков задач.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '03 · СТЕПЕНЬ',
        title: 'Сколько связей у вершины',
        lead: 'Степень вершины deg(V) — число рёбер, которые к ней подходят. Это простейшая характеристика «важности» объекта в сети.',
        blocks: [
          {
            t: 'table',
            caption: 'Степени вершин графа со слайда выше',
            head: ['Вершина', 'Соседи', 'Степень'],
            rows: [
              ['A', 'B, C', '2'],
              ['B', 'A, C', '2'],
              ['C', 'A, B, D', '3'],
              ['D', 'C', '1']
            ],
            highlight: 2
          },
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-equals',
            title: 'Проверка: лемма о рукопожатиях',
            text: 'Сумма степеней всех вершин всегда равна удвоенному числу рёбер: 2 + 2 + 3 + 1 = 8 = 2 × 4. Каждое ребро добавляет по единице двум своим концам.'
          },
          {
            t: 'list',
            icon: 'fas fa-list-check',
            title: 'Что ещё важно знать',
            items: [
              'Изолированная вершина имеет степень 0 — она ни с кем не связана.',
              'Петля — ребро из вершины в неё саму; при подсчёте степени она даёт +2.',
              'Кратные рёбра — несколько рёбер между одной парой вершин.',
              'Вершина степени 1 называется висячей: связь у неё только одна.'
            ]
          }
        ]
      },
      {
        k: 'lab',
        eyebrow: '04 · ИНТЕРАКТИВ',
        title: 'Посчитайте степени сами',
        lead: 'Нажимайте на вершины: граф подсветит соседей, а справа появится степень. Найдите висячую вершину и вершину с наибольшим числом связей.',
        widget: {
          kind: 'degree',
          config: {
            start: 'A',
            nodes: [
              { id: 'A', x: 90, y: 80 },
              { id: 'B', x: 250, y: 60 },
              { id: 'C', x: 150, y: 210 },
              { id: 'D', x: 400, y: 90 },
              { id: 'E', x: 430, y: 230 }
            ],
            edges: [['A', 'B'], ['A', 'C'], ['B', 'C'], ['B', 'D'], ['D', 'E']]
          }
        },
        after: [
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-check',
            title: 'Сверьте результат',
            text: 'deg(A) = 2, deg(B) = 3, deg(C) = 2, deg(D) = 2, deg(E) = 1. Сумма 10, значит рёбер 5. Висячая вершина — E.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '05 · ПРИМЕНЕНИЕ',
        title: 'Один граф — четыре задачи',
        lead: 'Модель универсальна: меняется смысл вершин и рёбер, а алгоритмы остаются теми же.',
        blocks: [
          {
            t: 'cards',
            cols: 2,
            items: [
              { badge: 'Метро', title: 'Транспорт', text: 'Вершины — станции, рёбра — перегоны. Задача: найти маршрут с наименьшим числом пересадок.', tone: 'violet' },
              { badge: 'Соцсеть', title: 'Социальные связи', text: 'Вершины — люди, рёбра — знакомства. Задача: найти общих друзей или цепочку знакомств.', tone: 'cyan' },
              { badge: 'Web', title: 'Интернет', text: 'Вершины — страницы, рёбра — ссылки. Задача: понять, какие страницы важнее для поиска.', tone: 'amber' },
              { badge: 'Логистика', title: 'Доставка', text: 'Вершины — склады и города, рёбра — дороги с весом-временем. Задача: построить быстрый маршрут.', tone: 'green' }
            ]
          },
          {
            t: 'compare',
            left: {
              title: 'Что модель даёт',
              items: ['Единый язык для разных задач', 'Готовые алгоритмы обхода', 'Возможность считать характеристики сети']
            },
            right: {
              title: 'Что модель теряет',
              items: ['Географию и расстояния (если нет весов)', 'Смысл объектов', 'Изменения во времени']
            },
            vs: 'и'
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '06 · ПРАКТИКА В ТЕТРАДИ',
        title: 'Три задачи на анализ графов',
        lead: 'Решите три задачи в рабочей тетради, используя изученные формулы и свойства графов. Задачи расположены по возрастанию сложности.',
        before: [
          {
            t: 'cards',
            cols: 3,
            items: [
              {
                badge: '1 балл · Базовый',
                icon: 'fas fa-circle-nodes',
                title: 'Задача 1. Степени и рёбра',
                text: 'Дана сеть из 5 компьютеров A, B, C, D, E. Соединения: (A, B), (A, C), (B, C), (B, D), (C, E).<br><br><b>Задание:</b><br>1) Выпишите степени всех вершин <code>deg(A)...deg(E)</code>.<br>2) Укажите, какие вершины являются висячими.<br>3) Сколько всего рёбер в графе?',
                tone: 'violet'
              },
              {
                badge: '1 балл · Средний',
                icon: 'fas fa-calculator',
                title: 'Задача 2. Лемма о рукопожатиях',
                text: 'В графе 8 вершин. Степени семи из них равны: 3, 3, 2, 4, 1, 2, 5. Всего в графе 12 рёбер.<br><br><b>Задание:</b><br>1) Запишите формулу суммы степеней графа.<br>2) Вычислите степень 8-й вершины.<br>3) Обоснуйте, может ли степень быть нечётной.',
                tone: 'cyan'
              },
              {
                badge: '1 балл · Сложный',
                icon: 'fas fa-brain',
                title: 'Задача 3. Моделирование и анализ',
                text: 'В группе 7 школьников. Каждый утверждает, что дружит ровно с тремя другими ребятами из этой группы.<br><br><b>Задание:</b><br>1) Представьте задачу как граф (что вершины, что рёбра).<br>2) Посчитайте предполагаемую сумму степеней.<br>3) Докажите, возможна ли такая ситуация.',
                tone: 'amber'
              }
            ]
          }
        ],
        criteriaTitle: 'Дескриптор оценивания (10 баллов)',
        criteria: [
          { mark: '7 баллов', text: 'Ведение конспекта в тетради: аккуратно выписаны определения графа, вершины, ребра, степени, виды вершин (висячая, изолированная) и формулировка леммы о рукопожатиях.' },
          { mark: '1 балл', text: 'Задача 1: верно определены степени всех вершин, указаны висячие вершины и число рёбер.' },
          { mark: '1 балл', text: 'Задача 2: правильно применена лемма о рукопожатиях, вычислена степень 8-й вершины и дано обоснование.' },
          { mark: '1 балл', text: 'Задача 3: ситуация смоделирована графом, проверена сумма степеней и доказана невозможность графа.' }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '07 · ПРОВЕРКА',
        questions: [
          { q: 'Что обозначает ребро графа?', options: ['Объект', 'Связь между двумя вершинами', 'Число вершин', 'Направление обхода'], answer: 1, explain: 'Ребро соединяет пару вершин и обозначает связь.' },
          { q: 'Степень вершины — это...', options: ['Число рёбер, подходящих к вершине', 'Число вершин графа', 'Длина ребра', 'Порядковый номер вершины'], answer: 0, explain: 'Степень считает подходящие рёбра.' },
          { q: 'Сумма степеней всех вершин равна...', options: ['Числу вершин', 'Числу рёбер', 'Удвоенному числу рёбер', 'Нулю'], answer: 2, explain: 'Каждое ребро учитывается на двух концах.' },
          { q: 'Граф имеет 6 рёбер. Чему равна сумма степеней?', options: ['6', '3', '12', '36'], answer: 2, explain: '6 × 2 = 12.' },
          { q: 'Вершина степени 0 называется...', options: ['Висячей', 'Изолированной', 'Петлёй', 'Корневой'], answer: 1, explain: 'У неё нет ни одной связи.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'Граф — это вершины (объекты) и рёбра (связи).',
          'Степень вершины — число подходящих рёбер.',
          'Сумма степеней всегда равна 2m.',
          'Висячая вершина имеет степень 1, изолированная — 0.',
          'Одна и та же модель описывает транспорт, соцсети, интернет и логистику.'
        ],
        ticket: [
          'Граф удобен, когда нужно описать ...',
          'Степень вершины показывает ...',
          'Если сумма степеней нечётная, то ...'
        ],
        criteriaTitle: 'Дескриптор оценивания (10 баллов)',
        criteria: [
          { mark: '7 баллов', text: 'Ведение конспекта в тетради: выписаны определения графа, вершины, ребра, степени, виды вершин и лемма о рукопожатиях.' },
          { mark: '1 балл', text: 'Задача 1: верно определены степени вершин, висячие вершины и число рёбер.' },
          { mark: '1 балл', text: 'Задача 2: правильно применена формула суммы степеней и вычислена степень 8-й вершины.' },
          { mark: '1 балл', text: 'Задача 3: задача смоделирована графом и математически доказана невозможность ситуации.' }
        ]
      }
    ]
  });

  /* ==========================================================================
     УРОК 2. Ориентированные и взвешенные графы
     ========================================================================== */
  function getDynamicPractice11_2() {
    // 1. Уникальные связи для задачи 1 (Орграф курьерских дронов)
    const task1Topologies = [
      ["S → A", "S → B", "A → B", "A → C", "B → C", "B → F", "C → F"],
      ["S → A", "S → B", "A → B", "B → C", "B → F", "C → F"],
      ["S → A", "S → B", "S → C", "A → B", "B → C", "C → F"],
      ["S → A", "S → B", "S → C", "A → B", "B → F", "C → F"],
      ["S → A", "S → B", "A → C", "B → C", "B → F", "C → F"],
      ["S → A", "S → B", "A → B", "A → C", "B → F", "C → F"],
      ["S → A", "S → B", "S → C", "B → C", "A → F", "C → F"],
      ["S → A", "S → B", "A → B", "A → F", "B → C", "C → F"],
      ["S → A", "S → B", "A → C", "A → F", "B → C", "C → F"],
      ["S → A", "S → B", "A → B", "B → C", "A → C", "A → F", "C → F"]
    ];
    const t1Edges = task1Topologies[Math.floor(Math.random() * task1Topologies.length)];

    // 2. Уникальные задержки (мс) для задачи 2 (Взвешенный граф серверов)
    const rInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
    const w12 = rInt(10, 14);
    const w23 = rInt(4, 7);
    const w34 = rInt(4, 7);
    const w45 = rInt(7, 11);
    const w15 = rInt(44, 55); // Прямой спутниковый линк с высокой задержкой
    const w13 = w12 + w23 + rInt(8, 14);
    const w24 = w23 + w34 + rInt(8, 13);
    const w35 = w34 + w45 + rInt(4, 8);

    // 3. Уникальные пропускные способности для задачи 3 (Узкие места / Bottleneck)
    const task3Variants = [
      { R: '3.5', M: 4, B: 2, F: 10 },
      { R: '3.2', M: 4, B: 1.5, F: 10 },
      { R: '3.8', M: 5, B: 2, F: 10 },
      { R: '4.2', M: 5, B: 2.5, F: 10 },
      { R: '4.5', M: 6, B: 2.5, F: 12 },
      { R: '2.8', M: 4, B: 1.8, F: 10 },
      { R: '3.6', M: 5, B: 2, F: 10 },
      { R: '4.0', M: 6, B: 2, F: 12 }
    ];
    const t3 = task3Variants[Math.floor(Math.random() * task3Variants.length)];

    return {
      t1Edges,
      t2: { w12, w13, w15, w23, w24, w34, w35, w45 },
      t3
    };
  }

  const dynPractice11_2 = getDynamicPractice11_2();

  Q2.add('11-q2-2', {
    num: 2,
    cls: '11 класс',
    title: 'Теория графов',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 2',
        title: 'Теория <span class="accent-text">графов</span>',
        lead: 'Дорога с односторонним движением и дружба — разные связи. А расстояние между городами важно не меньше, чем сам факт дороги.',
        goal: 'Различать ориентированные и взвешенные графы и использовать их для моделирования.',
        goalCode: '11.2.1.1',
        chips: [
          { icon: 'fas fa-arrow-right', text: 'Направление' },
          { icon: 'fas fa-scale-balanced', text: 'Вес ребра' },
          { icon: 'fas fa-diagram-project', text: 'Выбор модели' }
        ],
        visual: 'weighted',
        cta: 'Сравнить модели'
      },
      {
        k: 'review',
        eyebrow: '02 · ПОВТОРЕНИЕ',
        title: 'Вспомним прошлый урок · Основы теории графов',
        questions: [
          { q: 'Что в графе компьютерной сети обозначают вершины, а что — рёбра?', options: ['Вершины — компьютеры, рёбра — каналы связи', 'Вершины — каналы, рёбра — компьютеры', 'Вершины — скорость, рёбра — серверы', 'Вершины — файлы, рёбра — папки'], answer: 0, explain: 'Вершины обозначают сами объекты сети, а рёбра — каналы связи между ними.' },
          { q: 'К школьному серверу подключено 4 рабочих компьютера. Чему равна степень вершины этого сервера?', options: ['2', '4', '8', '1'], answer: 1, explain: 'Степень вершины равна количеству подходящих к ней рёбер (связей): 4.' },
          { q: 'В графе проложено 7 рёбер. Чему равна сумма степеней всех его вершин?', options: ['7', '14', '21', '49'], answer: 1, explain: 'По лемме о рукопожатиях сумма степеней всех вершин всегда равна 2m (удвоенному числу рёбер): 7 × 2 = 14.' },
          { q: 'Может ли существовать граф, у которого сумма степеней всех вершин равна 11?', options: ['Нет, сумма степеней всегда чётная', 'Да, если в графе ровно 11 вершин', 'Да, если одна из вершин висячая', 'Да, в любом графе с нечётными рёбрами'], answer: 0, explain: 'Каждое ребро добавляет +2 к общей сумме (по одному к каждому концу), поэтому сумма степеней обязана быть чётной.' },
          { q: 'Как называется вершина графа со степенью 0 (к которой не подходит ни одно ребро)?', options: ['Изолированная', 'Висячая', 'Петля', 'Конечная'], answer: 0, explain: 'Вершина степени 0 называется изолированной, а степени 1 — висячей.' }
        ]
      },
      {
        k: 'concept',
        eyebrow: '03 · НАПРАВЛЕНИЕ',
        title: 'Ориентированный граф: у ребра есть начало и конец',
        lead: 'В ориентированном графе (орграфе) ребро — это дуга со стрелкой. Запись A → B читается «из A в B» и не означает B → A.',
        blocks: [
          {
            t: 'split',
            cls: 'q2-split-equal',
            left: [
              { t: 'svg', compact: true, svg: DIRECTED_SVG, caption: 'Ориентированный граф: дуга A → B означает одностороннее движение' }
            ],
            right: [
              {
                t: 'table',
                head: ['Вершина', 'Входящая (in)', 'Исходящая (out)'],
                rows: [
                  ['A (источник)', '0', '2'],
                  ['B', '2', '1'],
                  ['C', '2', '1'],
                  ['D', '1', '1']
                ],
                highlight: 0
              }
            ]
          },
          {
            t: 'callout',
            tone: 'warn',
            icon: 'fas fa-triangle-exclamation',
            title: 'Типичная ошибка',
            text: 'В орграфе нельзя автоматически считать A и B взаимно доступными. Если возможно движение в обе стороны, добавляют две отдельные дуги: A → B и B → A — это разные рёбра.'
          },
          {
            t: 'list',
            icon: 'fas fa-list-check',
            title: 'Где нужна ориентация',
            items: [
              'Односторонние дороги, перекрёстки и схемы движения транспорта',
              'Подписки в социальной сети: я подписан на автора, но не наоборот',
              'Гиперссылки между веб-страницами (алгоритм PageRank в поисковиках)',
              'Порядок задач в проекте: второй этап нельзя начать раньше первого'
            ]
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '04 · ВЗВЕШЕННЫЙ ГРАФ',
        title: 'Взвешенный граф: зачем нужны веса и что с ними делать',
        lead: 'Невзвешенный граф отвечает только на вопрос «есть ли связь». Вес превращает граф в оптимизационную модель: как проехать быстрее, дешевле или передать больше данных.',
        blocks: [
          {
            t: 'split',
            cls: 'q2-split-equal',
            left: [
              {
                t: 'svg',
                compact: true,
                svg: WEIGHT_SVG,
                caption: 'Динамическая модель: перетаскивайте вершины — веса пересчитываются'
              }
            ],
            right: [
              {
                t: 'cards',
                cols: 1,
                items: [
                  {
                    badge: '1. Сумма весов',
                    icon: 'fa-solid fa-route',
                    title: 'Поиск кратчайшего пути (Дейкстра)',
                    text: '<b>Что делаем:</b> складываем веса вдоль цепочки <code>∑w</code> и выбираем маршрут с наименьшей суммой.<br><b>Где работает:</b> навигаторы (Яндекс Карты, 2GIS) выбирают не дорогу с минимумом поворотов, а путь с минимальным временем в пути с учётом пробок.',
                    tone: 'violet'
                  },
                  {
                    badge: '2. Минимум (Bottleneck)',
                    icon: 'fa-solid fa-gauge-high',
                    title: 'Пропускная способность и узкие места',
                    text: '<b>Что делаем:</b> скорость передачи данных ограничена самым медленным («узким») ребром: <code>min(вес)</code>.<br><b>Где работает:</b> передача трафика в дата-центрах, балансировка CDN-серверов, расчет предельной нагрузки мостов и нефтепроводов.',
                    tone: 'cyan'
                  }
                ]
              }
            ]
          },
          {
            t: 'callout',
            tone: 'good',
            icon: 'fa-solid fa-lightbulb',
            title: 'Главное отличие от обычного графа',
            text: 'В обычном графе кратчайший путь — это просто наименьшее количество рёбер (BFS). Во взвешенном графе путь из трёх «быстрых» рёбер (2 + 1 + 2 = 5) выгоднее прямого пути из одного дорогого ребра с весом 12.'
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '05 · ПРАКТИКУМ В ТЕТРАДИ',
        title: 'Оптимизация транспортных и сетевых маршрутов',
        lead: 'Переключайте вкладки с практическими задачами. Решите три инженерные задачи в тетради по дескриптору (10 баллов).',
        before: [
          {
            t: 'tabs',
            items: [
              {
                label: 'Задача 1 · Дроны',
                badge: '3 балла',
                icon: 'fa-solid fa-drone',
                blocks: [
                  {
                    t: 'cards',
                    cols: 1,
                    items: [
                      {
                        badge: '3 балла · Базовый уровень',
                        icon: 'fa-solid fa-drone',
                        tone: 'violet',
                        title: 'Задача 1. Логистика курьерских дронов (Орграф)',
                        text: `Беспилотная доставка между 5 хабами: <b>S</b> (Склад), <b>A</b>, <b>B</b>, <b>C</b>, <b>F</b> (Финиш). Из-за ветровых коридоров движение одностороннее:<br><div class="q2-ping-list"><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> ${dynPractice11_2.t1Edges.map(e => `<code>${e}</code>`).join(' ')}</div></div><b>Задания:</b><br>1) Нарисуйте орграф и выпишите для каждой вершины входящую (in) и исходящую (out) степени.<br>2) Определите вершину-источник и вершину-сток. Возможен ли возврат дрона из C обратно в S? Обоснуйте.<br>3) Выпишите <b>все возможные пути</b> доставки из S в F (например, <code>S → A → ... → F</code>) и укажите их общее количество.`
                      }
                    ]
                  }
                ]
              },
              {
                label: 'Задача 2 · Пинг ЦОД',
                badge: '3 балла',
                icon: 'fa-solid fa-server',
                blocks: [
                  {
                    t: 'cards',
                    cols: 1,
                    items: [
                      {
                        badge: '3 балла · Продвинутый уровень',
                        icon: 'fa-solid fa-server',
                        tone: 'cyan',
                        title: 'Задача 2. Пинг серверов в дата-центре (Взвешенный граф)',
                        text: `Пакет данных передаётся с сервера <b>Node 1</b> на <b>Node 5</b>. Вес ребра — задержка сигнала (пинг) в миллисекундах (мс):<div class="q2-ping-list"><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <code>1 → 2: ${dynPractice11_2.t2.w12} мс</code> <code>1 → 3: ${dynPractice11_2.t2.w13} мс</code> <code>1 → 5 (спутник): ${dynPractice11_2.t2.w15} мс</code></div><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <code>2 → 3: ${dynPractice11_2.t2.w23} мс</code> <code>2 → 4: ${dynPractice11_2.t2.w24} мс</code></div><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <code>3 → 4: ${dynPractice11_2.t2.w34} мс</code> <code>3 → 5: ${dynPractice11_2.t2.w35} мс</code></div><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <code>4 → 5: ${dynPractice11_2.t2.w45} мс</code></div></div><b>Задания:</b><br>1) Вычислите время доставки по прямому пути <code>1 → 5</code> и по пути <code>1 → 3 → 5</code>.<br>2) Определите суммарную задержку для <b>всех возможных маршрутов</b> от Node 1 до Node 5 и затем найдите среди них минимальный. Чему равен наименьший пинг?<br>3) Почему маршрут с наибольшим числом ребер оказался быстрее прямого соединения? Объясните сетевой принцип.`
                      }
                    ]
                  }
                ]
              },
              {
                label: 'Задача 3 · Bottleneck',
                badge: '4 балла',
                icon: 'fa-solid fa-gauge-high',
                blocks: [
                  {
                    t: 'cards',
                    cols: 1,
                    items: [
                      {
                        badge: '4 балла · Исследовательский уровень',
                        icon: 'fa-solid fa-gauge-high',
                        tone: 'amber',
                        title: 'Задача 3. Поиск «узкого горлышка» (Bottleneck)',
                        text: `Стриминговый сервис передает 4K-видеопоток со скоростью <b>${dynPractice11_2.t3.R} Гбит/с</b>. Вес ребра — пропускная способность канала (Гбит/с):<div class="q2-ping-list"><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <b>Путь α:</b> <code>Сервер (${dynPractice11_2.t3.F}) → R1 (${dynPractice11_2.t3.B}) → R3 (${dynPractice11_2.t3.F}) → Клиент</code></div><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <b>Путь β:</b> <code>Сервер (${dynPractice11_2.t3.M}) → R2 (${dynPractice11_2.t3.M}) → R4 (${dynPractice11_2.t3.M}) → Клиент</code></div><div class="q2-ping-row"><span class="q2-ping-bullet">•</span> <b>Путь γ:</b> <code>Сервер (${dynPractice11_2.t3.M}) → R2 (${dynPractice11_2.t3.B}) → R3 (${dynPractice11_2.t3.F}) → Клиент</code></div></div><b>Задания:</b><br>1) Вычислите реальную пропускную способность каждого пути по правилу <code>min(w)</code>.<br>2) Какой единственный путь пропустит 4K-поток (${dynPractice11_2.t3.R} Гбит/с)? Почему путь α с мощными линками по ${dynPractice11_2.t3.F} Гбит/с не справится?<br>3) <b>Инженерная задача:</b> провайдер может модернизировать ровно <b>одно</b> ребро до ${dynPractice11_2.t3.F} Гбит/с. Какое ребро нужно обновить, чтобы поднять скорость трансляции до ${dynPractice11_2.t3.F} Гбит/с?`
                      }
                    ]
                  }
                ]
              }
            ]
          }
        ],
        criteriaTitle: 'Дескриптор оценивания (10 баллов)',
        criteria: [
          { mark: '3 балла', text: 'Задача 1 (Орграф): построена схема орграфа по заданным связям, вычислены степени вершин (in/out), обоснован статус источника/стока и найдены все возможные пути доставки.' },
          { mark: '3 балла', text: 'Задача 2 (Взвешенный граф): рассчитаны задержки указанных путей, найден оптимальный маршрут с наименьшим суммарным весом и обоснован сетевой принцип.' },
          { mark: '4 балла', text: 'Задача 3 (Узкие места): вычислена реальная пропускная способность каждого пути по правилу min(w), определён рабочий путь для видеопотока и обоснован выбор ребра для модернизации.' }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '06 · ПРОВЕРКА',
        questions: [
          { q: 'Чем ориентированный граф отличается от неориентированного?', options: ['У рёбер есть направление', 'У рёбер есть вес', 'В нём нет вершин', 'В нём не бывает петель'], answer: 0, explain: 'Дуга идёт из одной вершины в другую.' },
          { q: 'Что такое вес ребра?', options: ['Число вершин', 'Числовая характеристика связи', 'Номер вершины', 'Длина списка'], answer: 1, explain: 'Вес — расстояние, время, стоимость и т. п.' },
          { q: 'A → B существует, B → A нет. Можно ли добраться из B в A по этому ребру?', options: ['Да', 'Нет', 'Только с весом', 'Зависит от степени'], answer: 1, explain: 'Дуга направлена только из A в B.' },
          { q: 'Стоимость маршрута с весами 2, 6, 1 равна...', options: ['9', '8', '12', '3'], answer: 0, explain: '2 + 6 + 1 = 9.' },
          { q: 'Подписки в соцсети удобно моделировать как...', options: ['Неориентированный граф', 'Ориентированный граф', 'Таблицу истинности', 'Дерево без рёбер'], answer: 1, explain: 'Подписка направлена: я подписан на автора.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'Ориентированный граф задаёт направление каждой связи (дуги).',
          'В орграфе входящая и исходящая степени вершины считаются раздельно.',
          'Взвешенный граф хранит числовые характеристики: задержку, расстояние, стоимость, пропускную способность.',
          'Сумма весов ребер определяет кратчайший/оптимальный маршрут (алгоритм Дейкстры).',
          'Минимальный вес на пути (bottleneck) определяет предельную скорость передачи данных.'
        ],
        ticket: [
          'Ориентированный граф необходим, когда движение ...',
          'Кратчайший путь во взвешенном графе отличается от пути в обычном тем, что ...',
          'Узким местом (bottleneck) в сети передачи данных называют ...'
        ],
        criteriaTitle: 'Дескриптор оценивания практикума (10 баллов)',
        criteria: [
          { mark: '3 балла', text: 'Задача 1: построена схема орграфа, определены степени вершин (in/out) и выписаны все возможные маршруты доставки.' },
          { mark: '3 балла', text: 'Задача 2: рассчитаны задержки путей, найден оптимальный маршрут и объяснён сетевой принцип.' },
          { mark: '4 балла', text: 'Задача 3: определены пропускные способности путей по правилу min(w), выявлено узкое горлышко и обоснована модернизация канала.' }
        ]
      }
    ]
  });

  /* ==========================================================================
     УРОК 3. Матрица смежности
     ========================================================================== */
  // Четыре разных ребра на четырёх вершинах всегда дают связный граф.
  function makeSchoolNetwork11_3() {
    const pairs = ['A—B', 'A—C', 'A—D', 'B—C', 'B—D', 'C—D'];
    const variants = [];
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const edges = pairs.filter((_, index) => index !== i && index !== j);
        if (['A', 'B', 'C', 'D'].some(vertex => edges.filter(edge => edge.includes(vertex)).length === 1)) {
          variants.push(edges);
        }
      }
    }
    let previous = -1;
    try {
      const saved = sessionStorage.getItem('q2-11-3-school-network');
      if (saved !== null) previous = Number(saved);
    } catch (_) { /* Без хранилища остаётся обычный случайный выбор. */ }
    const choices = variants.map((_, index) => index).filter(index => index !== previous);
    const selected = choices[Math.floor(Math.random() * choices.length)];
    try { sessionStorage.setItem('q2-11-3-school-network', String(selected)); } catch (_) {}
    return variants[selected].map(edge => `<code>${edge}</code>`).join(', ');
  }
  const schoolNetwork11_3 = makeSchoolNetwork11_3();

  function chooseVariant11_3(variants, key) {
    let previous = null;
    try { previous = sessionStorage.getItem(key); } catch (_) {}
    const choices = variants.filter(item => JSON.stringify(item) !== previous);
    const chosen = choices[Math.floor(Math.random() * choices.length)];
    try { sessionStorage.setItem(key, JSON.stringify(chosen)); } catch (_) {}
    return chosen;
  }

  function reachable11_3(vertices, edges, start, directed = true) {
    const seen = new Set([start]);
    for (let i = 0; i < vertices.length; i++) {
      edges.forEach(([a, b]) => {
        if (seen.has(a)) seen.add(b);
        if (!directed && seen.has(b)) seen.add(a);
      });
    }
    return seen;
  }

  function makeRobot11_3() {
    const vertices = ['S', 'A', 'B', 'C'];
    const pairs = vertices.flatMap(a => vertices.filter(b => b !== a).map(b => [a, b]));
    const variants = [];
    // Пять дуг: все вершины достижимы из S, есть цикл и возможность
    // сделать граф сильно связным добавлением одной дуги.
    for (let mask = 0; mask < (1 << pairs.length); mask++) {
      const edges = pairs.filter((_, i) => mask & (1 << i));
      if (edges.length !== 5 || reachable11_3(vertices, edges, 'S').size !== 4) continue;
      if (vertices.every(v => reachable11_3(vertices, edges, v).size === 4)) continue;
      const cyclic = edges.some(([a, b]) => reachable11_3(vertices, edges, b).has(a));
      if (!cyclic) continue;
      const repairable = pairs.some(([a, b]) => !edges.some(([u, v]) => a === u && b === v)
        && vertices.every(v => reachable11_3(vertices, [...edges, [a, b]], v).size === 4));
      if (repairable) variants.push(edges);
    }
    return chooseVariant11_3(variants, 'q2-11-3-robot');
  }

  function makeDelivery11_3() {
    const vertices = ['A', 'B', 'C', 'D'];
    // A—D оставляем для проектируемой дороги с неизвестным временем x.
    const pairs = [['A', 'B'], ['A', 'C'], ['B', 'C'], ['B', 'D'], ['C', 'D']];
    const variants = pairs.map((_, omit) => pairs.filter((_, i) => i !== omit));
    const edges = chooseVariant11_3(variants, 'q2-11-3-delivery-edges');
    const closable = edges.filter((edge, index) =>
      reachable11_3(vertices, edges.filter((_, i) => i !== index), 'A', false).size === 4);
    const closed = closable[Math.floor(Math.random() * closable.length)];
    const weights = edges.map(() => 2 + Math.floor(Math.random() * 13));
    return { edges, weights, closed };
  }
  const robot11_3 = makeRobot11_3();
  const delivery11_3 = makeDelivery11_3();

Q2.add('11-q2-3', {
    num: 3,
    cls: '11 класс',
    title: 'Поиск кратчайшего пути',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 3',
        title: 'Поиск <span class="accent-text">кратчайшего пути</span>',
        lead: 'Рисунок удобен человеку, а компьютеру нужны числа. Матрица смежности хранит граф как таблицу: 1 — ребро есть, 0 — ребра нет.',
        goal: 'Применять алгоритмы обхода графов для нахождения кратчайшего пути в прикладных задачах (маршрутизация, логистика).',
        goalCode: '11.2.2.3',
        chips: [
          { icon: 'fas fa-table-cells', text: 'Таблица n × n' },
          { icon: 'fas fa-arrows-left-right', text: 'Симметрия' },
          { icon: 'fas fa-calculator', text: 'Степени по строкам' }
        ],
        visual: 'graph',
        visualCaption: 'Каждая клетка — ответ на вопрос «есть ли ребро?»',
        cta: 'Заполнить матрицу'
      },
      {
        k: 'review',
        shuffleOptions: true,
        questions: [
          { q: 'Чем ориентированный граф отличается от неориентированного?', options: ['Направлением рёбер', 'Наличием весов', 'Числом вершин', 'Размером рисунка'], answer: 0, explain: 'У дуги есть начало и конец.' },
          { q: 'Что такое вес ребра?', options: ['Числовая характеристика связи', 'Номер вершины', 'Степень вершины', 'Число рёбер'], answer: 0, explain: 'Вес — расстояние, время, стоимость.' },
          { q: 'A → B есть, B → A нет. Достижима ли A из B?', options: ['Да', 'Нет', 'Только при весах', 'Зависит от степени'], answer: 1, explain: 'Дуга идёт только из A в B.' },
          { q: 'Стоимость маршрута с весами 3, 4, 5 равна...', options: ['12', '10', '7', '60'], answer: 0, explain: '3 + 4 + 5 = 12.' },
          { q: 'Подписки в соцсети моделируют как...', options: ['Неориентированный граф', 'Ориентированный граф', 'Матрицу истинности', 'Список чисел'], answer: 1, explain: 'Подписка направлена от подписчика к автору.' }
        ]
      },
      {
        k: 'lab',
        eyebrow: '03 · МАТРИЦА СМЕЖНОСТИ',
        title: 'Что такое матрица смежности?',
        lead: 'Матрица смежности — это квадратная таблица, которая показывает связи между вершинами графа: 1 означает, что ребро есть, а 0 — что ребра нет.',
        before: [
          {
            t: 'callout',
            icon: 'fas fa-table-cells',
            title: 'Строки и столбцы — вершины',
            text: 'Матрица смежности квадратная: n строк и n столбцов по числу вершин. На пересечении строки A и столбца B ставим 1, если ребро {A, B} существует.'
          }
        ],
        widget: {
          kind: 'matrix',
          config: {
            nodes: [
              { id: 'A', x: 75, y: 65 },
              { id: 'B', x: 485, y: 65 },
              { id: 'C', x: 75, y: 275 },
              { id: 'D', x: 485, y: 275 }
            ],
            edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['C', 'D']]
          }
        },
        after: [
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-check',
            title: 'Самопроверка',
            text: 'В матрице должно быть 8 единиц: 4 ребра × 2 конца. Сумма чисел в каждой строке равна степени вершины: у A и B по 2, у C и D по 2.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '04 · ОРГРАФ И ВЕСА',
        title: 'Как записать направления и веса?',
        lead: 'Сначала задайте одинаковый порядок вершин в строках и столбцах: A, B, C. Затем заполните клетки по связям графа.',
        blocks: [
          {
            t: 'html',
            html: `<div class="q2-graph-matrix-pair">
              <div class="q2-graph-matrix-example">
                <h3>Ориентированный граф</h3>
                <svg viewBox="0 0 440 220" role="img" aria-label="Орграф: A в B, A в C, C в B">
                  <defs><marker id="matrix-directed-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#98a7bc"/></marker></defs>
                  <g stroke="#bac4d3" stroke-width="2" marker-end="url(#matrix-directed-arrow)"><path d="M112 55H328"/><path d="M100 77L205 171"/><path d="M235 171L337 77"/></g>
                  <g class="q2-example-nodes"><circle cx="90" cy="55" r="22"/><circle cx="350" cy="55" r="22"/><circle cx="220" cy="185" r="22"/></g>
                  <g class="q2-example-labels"><text x="90" y="55">A</text><text x="350" y="55">B</text><text x="220" y="185">C</text></g>
                </svg>
                <table class="q2-table q2-matrix q2-example-matrix"><caption>Матрица смежности орграфа</caption><thead><tr><th scope="col">Из / в</th><th scope="col">A</th><th scope="col">B</th><th scope="col">C</th></tr></thead><tbody>
                  <tr><th scope="row">A</th><td><span>0</span></td><td><span>1</span></td><td><span>1</span></td></tr>
                  <tr><th scope="row">B</th><td><span>0</span></td><td><span>0</span></td><td><span>0</span></td></tr>
                  <tr><th scope="row">C</th><td><span>0</span></td><td><span>1</span></td><td><span>0</span></td></tr>
                </tbody></table>
                <p>Строка — откуда, столбец — куда. Для A → B ставим 1 только в (A, B); обратной дуги нет — в (B, A) стоит 0.</p>
              </div>
              <div class="q2-graph-matrix-example">
                <h3>Взвешенный граф</h3>
                <svg viewBox="0 0 440 220" role="img" aria-label="Неориентированный граф: A B вес 4, B C вес 2, A C вес 9">
                  <g stroke="#bac4d3" stroke-width="2"><path d="M90 55H350L220 185Z" fill="none"/></g>
                  <g class="q2-example-weights"><text x="220" y="43">4</text><text x="302" y="132">2</text><text x="138" y="132">9</text></g>
                  <g class="q2-example-nodes"><circle cx="90" cy="55" r="22"/><circle cx="350" cy="55" r="22"/><circle cx="220" cy="185" r="22"/></g>
                  <g class="q2-example-labels"><text x="90" y="55">A</text><text x="350" y="55">B</text><text x="220" y="185">C</text></g>
                </svg>
                <table class="q2-table q2-matrix q2-example-matrix"><caption>Матрица весов</caption><thead><tr><th scope="col"></th><th scope="col">A</th><th scope="col">B</th><th scope="col">C</th></tr></thead><tbody>
                  <tr><th scope="row">A</th><td><span>0</span></td><td><span>4</span></td><td><span>9</span></td></tr>
                  <tr><th scope="row">B</th><td><span>4</span></td><td><span>0</span></td><td><span>2</span></td></tr>
                  <tr><th scope="row">C</th><td><span>9</span></td><td><span>2</span></td><td><span>0</span></td></tr>
                </tbody></table>
                <p>Вместо 1 записываем вес ребра в обеих симметричных клетках. Здесь петель нет, диагональ — 0. Отсутствующее ребро обозначаем ∞, отличая его от веса 0.</p>
              </div>
            </div>`
          },
          {
            t: 'table', caption: 'Что можно вычислить по матрице',
            head: ['Вычисление', 'Пример и условие'],
            rows: [
              ['Степени и число связей', 'В матрице 0/1 без петель: сумма строки — исходящая степень, столбца — входящая. Для неориентированного графа сумма всех элементов / 2 — число рёбер.'],
              ['Стоимость маршрута', 'A → B → C: 4 + 2 = 6. Прямое ребро A—C стоит 9; маршрут через B дешевле. Для поиска кратчайшего пути в общем случае нужен алгоритм.'],
              ['Сумма весов рёбер', '(4 + 9 + 4 + 2 + 9 + 2) / 2 = 15. Делим на 2 только для неориентированного графа без петель.'],
              ['Число соседей во взвешенном графе', 'Считаем существующие рёбра, а не складываем веса: у B два соседа, сумма весов его рёбер — 6.']
            ]
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '05 · ЧТЕНИЕ',
        title: 'Что матрица рассказывает о графе',
        lead: 'По таблице можно быстро получить характеристики, не перерисовывая граф.',
        blocks: [
          {
            t: 'table',
            caption: 'Как читать матрицу',
            head: ['Что смотрим', 'Что узнаём'],
            rows: [
              ['Сумма строки A', 'Степень вершины A'],
              ['Столбец B', 'Все вершины, связанные с B'],
              ['Диагональ', 'Наличие петель'],
              ['Симметрия', 'Граф неориентированный'],
              ['Все нули в строке', 'Вершина изолирована']
            ]
          },
          {
            t: 'compare',
            left: {
              title: 'Ориентированный граф',
              items: ['Матрица может быть несимметричной', '1 в (A, B) значит A → B', 'В матрице 0/1 сумма строки — исходящая степень', 'В матрице 0/1 сумма столбца — входящая степень']
            },
            right: {
              title: 'Неориентированный граф',
              items: ['Матрица симметрична', '1 в (A, B) значит ребро {A, B}', 'Сумма строки — степень', 'Диагональ — петли']
            },
            vs: 'vs'
          },
          {
            t: 'callout',
            tone: 'warn',
            icon: 'fas fa-memory',
            title: 'Цена удобства',
            text: 'Матрица всегда занимает n² клеток. Для 1000 вершин это миллион ячеек, хотя рёбер может быть всего несколько тысяч. Поэтому на практике чаще используют список смежности.'
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '06 · ПРАКТИКА',
        title: 'Три задания · 10 баллов',
        lead: 'Выберите вкладку и выполните задание в тетради. Три разные ситуации — 10 баллов суммарно. Петель нет; баллы выставляет учитель по критериям.',
        before: [
          {
            t: 'tabs',
            items: [
              {
                label: 'Задача 1 · Школьная сеть', badge: '3 балла', icon: 'fa-solid fa-network-wired',
                blocks: [
                  { t: 'cards', cols: 1, items: [{ badge: '3 балла · Неориентированный граф', icon: 'fa-solid fa-network-wired', tone: 'violet', title: 'Какие кабинеты соединены?', text: `Четыре кабинета A, B, C, D соединены двусторонними кабелями: ${schoolNetwork11_3}.<br><br><b>1)</b> Постройте матрицу смежности 0/1 в порядке A, B, C, D.<br><b>2)</b> Для каждого кабеля определите, сохранится ли связь между всеми кабинетами после его отключения. Найдите все критические кабели и обоснуйте ответ: для некритических укажите обходной путь, для критических — получившиеся группы кабинетов. Если критических кабелей нет, объясните почему.<br><b>3)</b> Предложите один новый кабель между кабинетами, чтобы изолированный кабинет сохранил связь с сетью при обрыве. Покажите изменения в матрице и запишите путь после обрыва.` }] },
                  { t: 'rubric', title: 'Критерии · 3 балла', items: [{ mark: '1 балл', text: 'Матрица построена верно целиком.' }, { mark: '1 балл', text: 'Проверено отключение каждого кабеля; выводы обоснованы разделением сети или обходными путями.' }, { mark: '1 балл', text: 'Предложен резервный кабель, верно показаны изменения матрицы и записан путь, сохраняющий связь после обрыва.' }] },
                ]
              },
              {
                label: 'Задача 2 · Робот на складе', badge: '3 балла', icon: 'fa-solid fa-robot',
                blocks: [
                  { t: 'cards', cols: 1, items: [{ badge: '3 балла · Орграф', icon: 'fa-solid fa-robot', tone: 'cyan', title: 'Можно ли вернуться к зарядке?', text: `Робот движется по односторонним коридорам: ${robot11_3.map(([a, b]) => `<code>${a} ⟶ ${b}</code>`).join(', ')}. Зарядная станция находится в S.<br><br><b>1)</b> Постройте матрицу смежности в порядке S, A, B, C.<br><b>2)</b> Найдите все пути из S в C без повторения вершин и все простые ориентированные циклы (один цикл, записанный с разных начальных вершин, считайте один раз). Для каждого пути и цикла выпишите соответствующие единичные клетки матрицы.<br><b>3)</b> Добавьте ровно одну отсутствующую дугу так, чтобы из любой вершины можно было добраться до любой другой. Найдите все подходящие варианты. Для одного варианта измените матрицу и подтвердите результат маршрутами из каждой вершины в S и из S во все остальные.` }] },
                  { t: 'rubric', title: 'Критерии · 3 балла', items: [{ mark: '1 балл', text: 'Матрица верно учитывает направления всех пяти дуг.' }, { mark: '1 балл', text: 'Без пропусков найдены пути и простые циклы; для каждого правильно указаны клетки матрицы.' }, { mark: '1 балл', text: 'Найдены все допустимые дуги; изменение матрицы и маршруты доказывают взаимную достижимость.' }] },
                ]
              },
              {
                label: 'Задача 3 · Доставка', badge: '4 балла', icon: 'fa-solid fa-truck-fast',
                blocks: [
                  { t: 'cards', cols: 1, items: [{ badge: '4 балла · Взвешенный граф', icon: 'fa-solid fa-truck-fast', tone: 'amber', title: 'Сколько минут займёт доставка?', text: `Двусторонние дороги соединяют склад A и пункты B, C, D. Время проезда: ${delivery11_3.edges.map(([a, b], i) => `<code>${a}—${b}: ${delivery11_3.weights[i]} мин</code>`).join(', ')}. Других дорог нет.<br><br><b>1)</b> Постройте матрицу весов в порядке A, B, C, D: на диагонали 0, отсутствующая дорога — ∞.<br><b>2)</b> Самостоятельно перечислите все маршруты из A в D без повторения вершин, вычислите время каждого и найдите кратчайший. Объясните, почему список маршрутов полный.<br><b>3)</b> Дорогу ${delivery11_3.closed.join('—')} закрыли. Измените матрицу и найдите новый кратчайший маршрут A → D. Затем планируют открыть прямую дорогу A—D со временем x &gt; 0 минут. При каких x она будет строго быстрее любого объезда, а при каком x — равноценна лучшему объезду? Обоснуйте неравенством.<br><b>4)</b> По матрице найдите сумму времени проезда по всем четырём дорогам исходного графа (до закрытия), учитывая каждую один раз.` }] },
                  { t: 'rubric', title: 'Критерии · 4 балла', items: [{ mark: '1 балл', text: 'Матрица симметрична, веса верны, A—D обозначена ∞.' }, { mark: '1 балл', text: 'Перечислены все маршруты без повторов, верно рассчитаны времена и обоснован выбор кратчайшего.' }, { mark: '1 балл', text: 'Учтено закрытие дороги, найден новый минимум и верно выведены условие для x и случай равенства.' }, { mark: '1 балл', text: 'Сумма весов всех дорог исходного графа вычислена без двойного счёта; ∞ не включено в сумму.' }] },
                ]
              }
            ]
          }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '07 · ПРОВЕРКА',
        questions: [
          { q: 'Какой размер имеет матрица смежности графа с 6 вершинами?', options: ['6 × 2', '6 × 6', '2 × 6', '12 × 12'], answer: 1, explain: 'Число строк и столбцов равно числу вершин.' },
          { q: 'Что означает 0 в клетке (A, B)?', options: ['Ребра нет', 'Есть петля', 'Вес равен нулю', 'Вершины нет'], answer: 0, explain: '1 — ребро есть, 0 — ребра нет.' },
          { q: 'Матрица симметрична. Какой это граф?', options: ['Ориентированный', 'Неориентированный', 'Взвешенный', 'Несвязный'], answer: 1, explain: 'Симметрия — признак неориентированного графа.' },
          { q: 'Сумма строки матрицы равна...', options: ['Степени вершины', 'Числу рёбер графа', 'Числу вершин', 'Весу ребра'], answer: 0, explain: 'В неориентированном графе — степени вершины.' },
          { q: 'Главный недостаток матрицы смежности —', options: ['Сложно читать', 'Занимает n² клеток', 'Не работает для орграфов', 'Не хранит веса'], answer: 1, explain: 'Память растёт квадратично.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'Матрица смежности — квадратная таблица n × n.',
          '1 означает наличие ребра, 0 — его отсутствие.',
          'В неориентированном графе матрица симметрична.',
          'Сумма строки равна степени вершины.',
          'Матрица требует n² памяти — это её главный минус.'
        ],
        ticket: [
          'Матрицу удобно использовать, когда ...',
          'Симметрия матрицы говорит о том, что ...',
          'Для 1000 вершин матрица займёт ...'
        ],
        criteriaTitle: 'Всего · 10 баллов',
        criteria: [
          { mark: '3 балла', text: 'Школьная сеть: матрица, степень и изменение связей.' },
          { mark: '3 балла', text: 'Робот на складе: направления, степени и возможность возврата.' },
          { mark: '4 балла', text: 'Доставка: матрица весов, стоимость маршрутов и сумма весов.' }
        ]
      }
    ]
  });

  /* ==========================================================================
     УРОК 4. Список смежности
     ========================================================================== */
  Q2.add('11-q2-4', {
  "num": 4,
  "cls": "11 класс",
  "title": "Поиск кратчайшего пути",
  "slides": [
    {
      "k": "hero",
      "eyebrow": "11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 4",
      "title": "Поиск <span class=\"accent-text\">кратчайшего пути</span>",
      "lead": "Вспомним Python и научимся хранить граф словарём: у каждой вершины — список её соседей. Начнём с ввода одной строки и дойдём до ввода рёбер и весов.",
      "goal": "Применять алгоритмы обхода графов для нахождения кратчайшего пути в прикладных задачах (маршрутизация, логистика).",
      "goalCode": "11.2.2.3",
      "chips": [
        {
          "icon": "fas fa-keyboard",
          "text": "Ввод и вывод"
        },
        {
          "icon": "fas fa-list",
          "text": "Списки и словарь"
        },
        {
          "icon": "fas fa-code",
          "text": "Граф в Python"
        }
      ],
      "visual": "graph",
      "visualCaption": "Список хранит только существующие связи",
      "cta": "Вспомнить Python"
    },
    {
      "k": "review",
      "questions": [
        {
          "q": "Какой размер у матрицы смежности графа с 7 вершинами?",
          "options": [
            "7 × 2",
            "7 × 7",
            "2 × 7",
            "14 × 14"
          ],
          "answer": 1,
          "explain": "Число строк и столбцов равно числу вершин."
        },
        {
          "q": "Что означает 0 в клетке (A, B)?",
          "options": [
            "Ребра нет",
            "Есть петля",
            "Вес нулевой",
            "Вершины нет"
          ],
          "answer": 0,
          "explain": "0 — связи нет."
        },
        {
          "q": "Почему матрица неориентированного графа симметрична?",
          "options": [
            "Каждая связь действует в обе стороны",
            "В графе всегда есть петли",
            "У всех вершин одна степень",
            "В ней нет нулей"
          ],
          "answer": 0,
          "explain": "Ребро A—B записывается в клетках (A,B) и (B,A)."
        },
        {
          "q": "Сумма строки матрицы 0/1 неориентированного графа без петель равна…",
          "options": [
            "Степени соответствующей вершины",
            "Числу вершин",
            "Числу всех рёбер",
            "Весу графа"
          ],
          "answer": 0,
          "explain": "Каждая единица строки отмечает одного соседа."
        },
        {
          "q": "Главный минус матрицы смежности —",
          "options": [
            "Сложность чтения",
            "n² клеток памяти",
            "Не работает для орграфов",
            "Не хранит петли"
          ],
          "answer": 1,
          "explain": "Память растёт квадратично."
        }
      ],
      "shuffleOptions": true
    },
    {
      "k": "concept",
      "eyebrow": "03 · ВСПОМИНАЕМ PYTHON",
      "title": "Сначала ввод, список и вывод",
      "lead": "Откройте Python IDLE → File → New File. Вводите код в редакторе без символов >>>, сохраните как graph.py и запустите F5. Данные вводите в окне Shell, нажимая Enter после каждой строки.",
      "blocks": [
        {
          "t": "code",
          "title": "Шаг 1 · читаем вершину и соседей",
          "code": "vertex = input(\"Вершина: \")\nneighbors = input(\"Соседи через пробел (нет — Enter): \").split()\nprint(\"Вершина:\", vertex)\nprint(\"Соседи:\", *neighbors)\nprint(\"Количество:\", len(neighbors))"
        },
        {
          "t": "table",
          "caption": "Введите в Shell после запуска",
          "head": [
            "Строка ввода",
            "Что хранится"
          ],
          "rows": [
            [
              "A",
              "vertex — строка \"A\""
            ],
            [
              "B C",
              "neighbors — список [\"B\", \"C\"]"
            ]
          ]
        },
        {
          "t": "table",
          "caption": "Вспоминаем команды",
          "head": [
            "Запись",
            "Значение"
          ],
          "rows": [
            [
              "input()",
              "Прочитать одну строку; Enter завершает ввод."
            ],
            [
              "input().split()",
              "Разделить строку по пробелам и получить список. Пустая строка даёт []."
            ],
            [
              "print(...)",
              "Вывести значения. Звёздочка перед списком выводит его элементы через пробел."
            ],
            [
              "len(neighbors)",
              "Посчитать элементы списка; имена переменных пишем латиницей."
            ]
          ]
        },
        {
          "t": "callout",
          "icon": "fas fa-lightbulb",
          "title": "Попробуйте сами",
          "text": "Запустите ещё раз: введите D, затем пустую строку. Что выведет программа? После этого введите A и B C D. Не пишите кавычки вокруг вводимых данных."
        }
      ]
    },
    {
      "k": "concept",
      "eyebrow": "04 · СОЗДАЁМ ГРАФ",
      "title": "Словарь: вершина → список соседей",
      "lead": "Граф A—B, A—C; вершина D изолирована. Словарь {} хранит пары «имя вершины: список соседей», а [] обозначает пустой список.",
      "blocks": [
        {
          "t": "code",
          "title": "Шаг 2 · добавляем связи вручную",
          "code": "graph = {\"A\": [], \"B\": [], \"C\": [], \"D\": []}\ngraph[\"A\"].append(\"B\")\ngraph[\"B\"].append(\"A\")\ngraph[\"A\"].append(\"C\")\ngraph[\"C\"].append(\"A\")\nfor vertex in graph:\n    print(vertex, \":\", *graph[vertex])"
        },
        {
          "t": "table",
          "caption": "Разбираем по строкам",
          "head": [
            "Команда",
            "Действие"
          ],
          "rows": [
            [
              "graph = {\"A\": [], ...}",
              "Создать запись для каждой вершины, даже изолированной."
            ],
            [
              "graph[\"A\"]",
              "Получить список соседей A; кавычки здесь обязательны."
            ],
            [
              "graph[\"A\"].append(\"B\")",
              "Добавить B в конец списка соседей A."
            ],
            [
              "graph[\"B\"].append(\"A\")",
              "Записать обратную связь для неориентированного ребра."
            ],
            [
              "for vertex in graph:",
              "По очереди взять каждую вершину; после двоеточия — новая строка с отступом в 4 пробела."
            ]
          ]
        },
        {
          "t": "callout",
          "icon": "fas fa-lightbulb",
          "title": "Измените и проверьте",
          "text": "Добавьте ребро B—D до цикла вывода. Нужны две команды append(). Предскажите, какие две строки вывода изменятся, и запустите программу."
        },
        {
          "t": "callout",
          "icon": "fas fa-lightbulb",
          "title": "Если это орграф",
          "text": "Для дуги A → B добавляем B только в graph[\"A\"]. Обратную запись не добавляем, если отдельной дуги B → A нет."
        }
      ]
    },
    {
      "k": "concept",
      "eyebrow": "05 · ВВОДИМ РЁБРА",
      "title": "От ручного заполнения к программе",
      "lead": "Разберите вкладки по порядку. Примеры запускайте в IDLE: на странице показан код и образец данных, а не выполняющий Python редактор.",
      "blocks": [
        {
          "t": "tabs",
          "items": [
            {
              "label": "1 · Обычный граф",
              "icon": "fas fa-project-diagram",
              "blocks": [
                {
                  "t": "code",
                  "title": "Шаг 3 · готовый ввод неориентированного графа",
                  "code": "vertices = input(\"Вершины через пробел: \").split()  # Имена вершин\ngraph = {}  # Пустой словарь\nfor vertex in vertices:  # Перебираем вершины\n    graph[vertex] = []  # Пока без соседей\nm = int(input(\"Число рёбер: \"))  # Число рёбер\nfor i in range(m):  # Читаем каждое ребро\n    u, v = input(\"Две вершины ребра: \").split()  # Два конца ребра\n    graph[u].append(v)  # Добавляем соседа v\n    graph[v].append(u)  # Обратная связь\nfor vertex in graph:  # Выводим все вершины\n    print(vertex, \":\", *graph[vertex])  # Вершина и её соседи"
                },
                {
                  "t": "code",
                  "title": "Данные для Shell · вводите по строкам",
                  "code": "A B C D\n3\nA B\nA C\nB D"
                },
                {
                  "t": "callout",
                  "icon": "fas fa-lightbulb",
                  "title": "Как вводить",
                  "text": "Первая строка — все вершины, вторая — число рёбер, затем ровно столько пар вершин. Все имена в парах должны быть перечислены в первой строке. В примерах нет петель и повторных рёбер."
                },
                {
                  "t": "table",
                  "caption": "Новые команды",
                  "head": [
                    "Запись",
                    "Смысл"
                  ],
                  "rows": [
                    [
                      "m = int(input(\"Число рёбер: \"))",
                      "Прочитать количество рёбер и превратить строку в целое число."
                    ],
                    [
                      "for i in range(m):",
                      "Повторить ввод ровно m раз."
                    ],
                    [
                      "u, v = input(\"Две вершины ребра: \").split()",
                      "Разложить два имени из одной строки в переменные u и v."
                    ],
                    [
                      "graph[u].append(v)",
                      "Взять имя из переменной u: здесь кавычки вокруг u не нужны."
                    ]
                  ]
                }
              ]
            },
            {
              "label": "2 · Орграф",
              "icon": "fas fa-arrow-right",
              "blocks": [
                {
                  "t": "callout",
                  "icon": "fas fa-lightbulb",
                  "title": "Меняем одну строку",
                  "text": "Возьмите программу из первой вкладки. Удалите graph[v].append(u), сохранив остальные строки. Теперь каждая введённая пара u v означает дугу u → v."
                },
                {
                  "t": "code",
                  "title": "Ввод для проверки направления",
                  "code": "A B C\n2\nA B\nC A"
                },
                {
                  "t": "code",
                  "title": "Ожидаемый вывод",
                  "code": "A : B\nB :\nC : A"
                },
                {
                  "t": "callout",
                  "icon": "fas fa-lightbulb",
                  "title": "Проверьте понимание",
                  "text": "Почему B не выводит A в своих соседях? Для каждой вершины len(graph[vertex]) показывает число исходящих дуг, а не входящих."
                }
              ]
            },
            {
              "label": "3 · Добавляем вес",
              "icon": "fas fa-route",
              "blocks": [
                {
                  "t": "code",
                  "title": "Шаг 4 · взвешенный орграф",
                  "code": "vertices = input(\"Вершины через пробел: \").split()  # Имена вершин\ngraph = {}  # Пустой словарь\nfor vertex in vertices:  # Перебираем вершины\n    graph[vertex] = []  # Пока без соседей\nm = int(input(\"Число дуг: \"))  # Число дуг\nfor i in range(m):  # Читаем каждую дугу\n    u, v, weight = input(\"Откуда куда вес: \").split()  # Откуда, куда, вес\n    weight = int(weight)  # Строку превращаем в число\n    graph[u].append((v, weight))  # Сосед вместе с весом\nfor u in graph:  # Начальные вершины\n    for v, weight in graph[u]:  # Соседи и их веса\n        print(u, \"->\", v, \":\", weight)  # Вывод одной дуги"
                },
                {
                  "t": "code",
                  "title": "Данные для Shell",
                  "code": "A B C\n2\nA B 4\nB C 2"
                },
                {
                  "t": "callout",
                  "icon": "fas fa-lightbulb",
                  "title": "Сосед вместе с весом",
                  "text": "Пара (v, weight) хранит имя соседа и вес дуги. int() превращает вес в число, чтобы его можно было складывать. Внутренний цикл for v, weight in graph[u] разбирает такие пары. Если список пуст, строк дуг для этой вершины не будет."
                },
                {
                  "t": "callout",
                  "icon": "fas fa-lightbulb",
                  "title": "Если дорога двусторонняя",
                  "text": "Добавьте graph[v].append((u, weight)) с тем же отступом, что и первая append(). Для односторонней дороги обратную запись не делаем."
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "k": "practice",
      "eyebrow": "06 · ПРАКТИКА В PYTHON",
      "title": "Одна программа · 10 баллов",
      "lead": "Школьная сеть: допишите программу, проверьте её и измените связи. Работайте в IDLE, сохраните файл network.py. Можно пользоваться примерами со слайдов 3–5.",
      "before": [
        {
          "t": "cards",
          "cols": 1,
          "items": [
            {
              "badge": "10 баллов · Список смежности",
              "tone": "cyan",
              "icon": "fas fa-project-diagram",
              "title": "Какие кабинеты остались без связи?",
              "text": "В школе пять кабинетов: A, B, C, D, E. Каждый кабель работает в обе стороны.<br><br><b>1. Допишите.</b> Замените все <code>___</code> в заготовке. Программа должна читать связи, выводить соседей и степень каждого кабинета, а кабинеты без соседей отмечать словом «изолирован».<br><b>2. Проверьте.</b> Запустите программу на данных ниже. По выводу проверьте: каждое ребро записано в обе стороны, выведены все пять кабинетов, изолированные вершины не потерялись.<br><b>3. Измените.</b> Выберите один новый кабель так, чтобы изолированных кабинетов стало меньше. До запуска запишите, какие две строки соседей изменятся и как изменятся степени. Затем добавьте кабель во входные данные, увеличьте число кабелей и запустите программу ещё раз. Сравните результат с прогнозом и объясните его."
            }
          ]
        },
        {
          "t": "code",
          "title": "network.py · заполните пропуски",
          "code": "vertices = input(\"Вершины через пробел: \").split()  # Все кабинеты\ngraph = {}\nfor vertex in vertices:\n    graph[vertex] = ___  # Пока нет соседей\n\nm = int(input(\"Число кабелей: \"))  # Количество кабелей\nfor i in range(m):\n    u, v = input(\"Два кабинета через пробел: \").split()  # Концы одного кабеля\n    graph[u].___(v)  # Связь из u в v\n    ___  # Обратная связь\n\nfor vertex in graph:\n    degree = ___  # Число соседей\n    print(vertex, \":\", *graph[vertex], \"| степень:\", degree)\n    if ___:  # Нет ни одного соседа\n        print(vertex, \"— изолирован\")"
        },
        {
          "t": "code",
          "title": "Первый запуск · вводите по одной строке",
          "code": "A B C D E\n3\nA B\nA C\nC D"
        },
        {
          "t": "callout",
          "icon": "fas fa-lightbulb",
          "title": "Подсказки по синтаксису",
          "text": "Пустой список — []; чтение строки — input(); добавление соседа — append(); количество соседей — len(...). В условии if сравнение записывают через ==. После двоеточия нужен отступ в 4 пробела; внутри цикла у if он будет 8 пробелов."
        },
        {
          "t": "rubric",
          "title": "Дескриптор · 10 баллов",
          "items": [
            {
              "mark": "2 балла",
              "text": "По 1 баллу: создан пустой список для каждой вершины; верно организован ввод количества и пар вершин."
            },
            {
              "mark": "2 балла",
              "text": "По 1 баллу: сосед добавлен к первой вершине; добавлена обратная связь."
            },
            {
              "mark": "2 балла",
              "text": "По 1 баллу: выведены соседи всех вершин; верно вычислены и выведены степени."
            },
            {
              "mark": "2 балла",
              "text": "По 1 баллу: написано условие отсутствия соседей; изолированные вершины правильно отмечены при проверке."
            },
            {
              "mark": "2 балла",
              "text": "По 1 баллу: до второго запуска записан верный прогноз изменений; показан второй запуск с собственным ребром и дано объяснение результата."
            }
          ]
        }
      ]
    },
    {
      "k": "quiz",
      "eyebrow": "07 · ПРОВЕРКА",
      "questions": [
        {
          "q": "Что вернёт input().split(), если ввести B C?",
          "options": [
            "Список [\"B\", \"C\"]",
            "Строку \"BC\"",
            "Число 2",
            "Словарь"
          ],
          "answer": 0,
          "explain": "split() разбивает строку по пробелам."
        },
        {
          "q": "Что делает graph[u].append(v)?",
          "options": [
            "Добавляет v в список соседей u",
            "Добавляет u всем вершинам",
            "Удаляет ребро",
            "Выводит граф"
          ],
          "answer": 0,
          "explain": "append() добавляет один элемент в конец списка."
        },
        {
          "q": "Как записать неориентированное ребро A—B?",
          "options": [
            "Добавить B к A и A к B",
            "Добавить только B к A",
            "Добавить вес 0",
            "Удалить обе вершины"
          ],
          "answer": 0,
          "explain": "Двусторонняя связь хранится в двух списках."
        },
        {
          "q": "Зачем int() при чтении веса?",
          "options": [
            "Чтобы получить число для вычислений",
            "Чтобы добавить обратную дугу",
            "Чтобы отсортировать вершины",
            "Чтобы вывести список"
          ],
          "answer": 0,
          "explain": "input() возвращает строку, int() преобразует её в целое число."
        },
        {
          "q": "Что хранить для вершины без соседей?",
          "options": [
            "Пустой список []",
            "Ничего: удалить вершину",
            "Список [0]",
            "Список с ней самой"
          ],
          "answer": 0,
          "explain": "Вершину сохраняем в словаре с пустым списком."
        }
      ]
    },
    {
      "k": "summary",
      "points": [
        "input().split() читает имена через пробел; int(input()) читает целое число.",
        "Словарь graph хранит список соседей для каждой вершины, даже изолированной.",
        "append() добавляет соседа; для неориентированного ребра нужны две записи.",
        "Взвешенная дуга хранится как пара (сосед, вес).",
        "Циклы for и print() помогают вывести граф и вычислить характеристики."
      ],
      "ticket": [
        "Чтобы добавить ребро в обе стороны, нужно …",
        "Для ввода веса я использую int(), потому что …",
        "При пустом списке соседей моя программа …"
      ],
      "criteriaTitle": "Практика «Школьная сеть» · 10 баллов",
      "criteria": [
        {
          "mark": "2 балла",
          "text": "По 1 баллу: создан пустой список для каждой вершины; верно организован ввод количества и пар вершин."
        },
        {
          "mark": "2 балла",
          "text": "По 1 баллу: сосед добавлен к первой вершине; добавлена обратная связь."
        },
        {
          "mark": "2 балла",
          "text": "По 1 баллу: выведены соседи всех вершин; верно вычислены и выведены степени."
        },
        {
          "mark": "2 балла",
          "text": "По 1 баллу: написано условие отсутствия соседей; изолированные вершины правильно отмечены при проверке."
        },
        {
          "mark": "2 балла",
          "text": "По 1 баллу: до второго запуска записан верный прогноз изменений; показан второй запуск с собственным ребром и дано объяснение результата."
        }
      ]
    }
  ]
});

  /* ==========================================================================
     УРОК 5. Обход в ширину (BFS)
     ========================================================================== */
  Q2.add('11-q2-5', {
    num: 5,
    cls: '11 класс',
    title: 'Поиск кратчайшего пути',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 5',
        title: 'Поиск <span class="accent-text">кратчайшего пути</span>',
        lead: 'Представьте, что вы бросили камень в воду: круги расходятся равномерно. BFS обходит граф такими кругами — слой за слоем.',
        goal: 'Применять алгоритмы обхода графов для нахождения кратчайшего пути в прикладных задачах (маршрутизация, логистика).',
        goalCode: '11.2.2.3',
        chips: [
          { icon: 'fas fa-layer-group', text: 'Слои и расстояния' },
          { icon: 'fas fa-arrow-right-arrow-left', text: 'Очередь FIFO' },
          { icon: 'fas fa-route', text: 'Кратчайший путь' }
        ],
        visual: 'bfs',
        visualCaption: 'Волна расходится от стартовой вершины',
        cta: 'Запустить обход'
      },
      {
        k: 'review',
        questions: [
          { q: 'Введена строка B C D. Что вернёт input().split()?', options: ['Строку "B C D"', 'Список ["B", "C", "D"]', 'Число 3', 'Словарь с тремя ключами'], answer: 1, explain: 'input() читает строку, а split() разделяет её по пробелам в список строк.' },
          { q: 'Что хранится в graph["A"], если граф задан словарём списков смежности?', options: ['Количество всех рёбер', 'Все вершины графа', 'Список соседей вершины A', 'Матрица смежности'], answer: 2, explain: 'Ключ словаря — имя вершины, а значение — список её соседей.' },
          { q: 'В graph["A"] уже хранится ["B"]. Что получится после graph["A"].append("C")?', options: ['["B", "C"]', '["C"]', '["A", "B", "C"]', 'Число 2'], answer: 0, explain: 'append() добавляет C в конец списка, сохраняя соседа B.' },
          { q: 'Как добавить неориентированное ребро между u и v?', options: ['Только graph[u].append(v)', 'Только graph[v].append(u)', 'graph[u] = v', 'graph[u].append(v) и graph[v].append(u)'], answer: 3, explain: 'Неориентированная связь действует в обе стороны, поэтому нужны две записи.' },
          { q: 'Как записать изолированную вершину D в словаре graph?', options: ['Не добавлять D в словарь', 'graph["D"] = []', 'graph["D"] = ["D"]', 'graph["D"] = 0'], answer: 1, explain: 'Вершина есть в графе, но соседей у неё нет: её список пуст.' }
        ]
      },
      {
        k: 'concept',
        eyebrow: '03 · ПОИСК В ШИРИНУ',
        title: 'BFS — поиск в ширину',
        lead: 'BFS использует очередь. FIFO (First In, First Out) — «первым пришёл — первым вышел»: кого раньше добавили в очередь, того раньше проверяем. Как очередь людей в магазине.',
        blocks: [
          {
            t: 'definition',
            icon: 'fas fa-layer-group',
            title: 'BFS — обход графа в ширину',
            text: 'BFS (Breadth-First Search — поиск в ширину) обходит граф от ближайших соседей к дальним. Нужен, чтобы найти путь с наименьшим числом переходов, если все рёбра равнозначны.'
          },
          {
            t: 'split',
            left: [
              { t: 'svg', svg: BFS_SVG }
            ],
            right: [
              {
                t: 'steps',
                items: [
                  { title: 'Шаг 1 · Начинаем с A', text: 'Записываем A в очередь — список вершин, которые нужно проверить. Отмечаем A, чтобы не добавлять её повторно.' },
                  { title: 'Шаг 2 · Проверяем соседей A', text: 'Берём A из начала очереди. Её ещё не отмеченных соседей записываем в конец очереди и сразу отмечаем. До них от A — один переход по ребру.' },
                  { title: 'Шаг 3 · Идём дальше по очереди', text: 'Берём следующую вершину из начала очереди и так же проверяем её соседей. Новых добавляем в конец, уже отмеченных пропускаем. Так сначала проверим всех на расстоянии одного перехода, затем двух и далее.' },
                  { title: 'Шаг 4 · Завершаем обход', text: 'Когда очередь пуста, все вершины, до которых можно добраться из A, проверены. Для каждой найдено наименьшее число переходов от A.' }
                ]
              }
            ]
          },
          {
            t: 'callout',
            icon: 'fas fa-lightbulb',
            title: 'Почему расстояния получаются верными',
            text: 'Очередь не даёт «перепрыгнуть» слой: вершины слоя k попадают в неё раньше, чем вершины слоя k + 1. Поэтому первое найденное расстояние всегда минимальное по числу рёбер.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '04 · ПОИСК В ГЛУБИНУ',
        title: 'DFS — идём по одной ветви до конца',
        lead: 'DFS использует стек. LIFO (Last In, First Out) — «последним пришёл — первым вышел»: сначала работаем с последней добавленной вершиной. Как стопка тарелок: верхнюю снимаем первой.',
        blocks: [
          {
            t: 'definition',
            icon: 'fas fa-arrow-down-long',
            title: 'DFS — обход графа в глубину',
            text: 'DFS (Depth-First Search) — поиск в глубину: идёт к ещё не посещённому соседу, пока может, затем возвращается назад. Нужен, чтобы проверить, какие вершины связаны, и найти путь между ними.'
          },
          {
            t: 'split',
            left: [
              { t: 'svg', svg: DFS_BRANCH_SVG }
            ],
            right: [
              {
                t: 'steps',
                items: [
                  { title: 'Шаг 1 · Начинаем с A', text: 'Отмечаем A как посещённую. Выбираем одного её ещё не посещённого соседа и переходим к нему.' },
                  { title: 'Шаг 2 · Идём глубже', text: 'Отмечаем новую вершину и снова выбираем ещё не посещённого соседа. Продолжаем двигаться по одной ветви.' },
                  { title: 'Шаг 3 · Возвращаемся из тупика', text: 'Если новых соседей нет, возвращаемся к предыдущей вершине. Если и там все соседи посещены — возвращаемся ещё на шаг назад.' },
                  { title: 'Шаг 4 · Проверяем другие ветви', text: 'Находим вершину с ещё не посещённым соседом и идём по новой ветви. Заканчиваем, когда вернулись в A и новых ветвей больше нет.' }
                ]
              }
            ]
          },
          {
            t: 'callout',
            tone: 'warn',
            icon: 'fas fa-route',
            title: 'Какой обход выбрать?',
            text: 'DFS помогает найти путь, но он может быть длинным. Чтобы найти путь с наименьшим числом переходов при равнозначных рёбрах, используем BFS.'
          }
        ]
      },
      {
        k: 'lab',
        eyebrow: '04 · ИНТЕРАКТИВ',
        title: 'Обход по шагам',
        lead: 'Нажимайте «Шаг» или включите «Авто». Следите за очередью, порядком посещения и таблицей расстояний. Цель — вершина F.',
        widget: {
          kind: 'graph',
          config: {
            mode: 'bfs',
            start: 'A',
            goal: 'F',
            nodes: [
              { id: 'A', x: 70, y: 80 },
              { id: 'B', x: 230, y: 60 },
              { id: 'C', x: 120, y: 220 },
              { id: 'D', x: 390, y: 70 },
              { id: 'E', x: 300, y: 190 },
              { id: 'F', x: 470, y: 220 }
            ],
            edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E'], ['C', 'E'], ['D', 'E'], ['E', 'F']]
          }
        },
        after: [
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-check',
            title: 'Эталонный результат',
            text: 'Порядок посещения: A, B, C, D, E, F. Расстояния: A — 0, B и C — 1, D и E — 2, F — 3. Кратчайший путь A → B → E → F содержит 3 ребра.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '05 · РЕАЛИЗАЦИЯ',
        title: 'BFS и DFS на Python',
        lead: 'Один граф — два способа обхода. Во вкладках сравните очередь BFS и рекурсивные вызовы DFS; комментарии объясняют каждую строку.',
        blocks: [
          {
            t: 'tabs',
            items: [
              {
                label: 'BFS · в ширину',
                icon: 'fas fa-layer-group',
                blocks: [{
                  t: 'code',
                  title: 'bfs.py',
                  trace: traversalTrace('bfs'),
                  code: 'from collections import deque  # подключаем очередь\n\ndef bfs(graph, start):  # граф и стартовая вершина\n    queue = deque([start])  # ставим старт в очередь\n    visited = {start}  # отмечаем старт\n    dist = {start: 0}  # до старта — 0 переходов\n    parent = {start: None}  # откуда пришли; у старта нет предка\n\n    while queue:  # пока очередь не пуста\n        u = queue.popleft()  # берём первую вершину (FIFO)\n        for v in graph[u]:  # проверяем её соседей\n            if v not in visited:  # если сосед ещё не отмечен\n                visited.add(v)  # отмечаем соседа\n                dist[v] = dist[u] + 1  # до него на 1 переход больше\n                parent[v] = u  # запоминаем, откуда пришли в v\n                queue.append(v)  # ставим соседа в конец очереди\n\n    return dist, parent  # расстояния и данные для пути\n\ngraph = {"A": ["B", "C"], "B": ["A", "D"], "C": ["A"], "D": ["B"]}  # соседи вершин\nprint(bfs(graph, "A"))  # выводим расстояния и предыдущие вершины'
                }]
              },
              {
                label: 'DFS · в глубину',
                icon: 'fas fa-arrow-down-long',
                blocks: [{
                  t: 'code',
                  title: 'dfs.py',
                  trace: traversalTrace('dfs'),
                  code: 'def dfs(graph, start):  # граф и стартовая вершина\n    visited = set()  # множество отмеченных вершин\n    order = []  # порядок первого посещения\n\n    def visit(u):  # обходим ветвь от вершины u\n        visited.add(u)  # отмечаем вершину\n        order.append(u)  # записываем её в порядок обхода\n        for v in graph[u]:  # проверяем её соседей\n            if v not in visited:  # если сосед ещё не отмечен\n                visit(v)  # идём глубже; затем вернёмся сюда (LIFO)\n\n    visit(start)  # начинаем обход со старта\n    return order  # возвращаем порядок, не расстояния\n\ngraph = {"A": ["B", "C"], "B": ["A", "D"], "C": ["A"], "D": ["B"]}  # тот же граф\nprint(dfs(graph, "A"))  # запускаем от A и выводим порядок'
                }]
              }
            ]
          },
          {
            t: 'table',
            caption: 'BFS · что происходит с очередью',
            head: ['Шаг', 'Очередь', 'Посещены'],
            rows: [
              ['Старт', '[A]', 'A'],
              ['Достали A', '[B, C]', 'A, B, C'],
              ['Достали B', '[C, D]', 'A, B, C, D'],
              ['Достали C', '[D]', 'A, B, C, D'],
              ['Достали D', '[]', 'A, B, C, D']
            ]
          },
          {
            t: 'callout',
            tone: 'warn',
            icon: 'fas fa-triangle-exclamation',
            title: 'Частая ошибка',
            text: 'Отмечать вершину посещённой нужно в момент добавления в очередь, а не в момент извлечения. Иначе одна и та же вершина попадёт в очередь несколько раз.'
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '06 · ПРАКТИКА',
        title: 'Программируем маршруты на Python',
        lead: 'Практика в Python IDLE · 10 баллов: ввод графа — 2, алгоритм BFS вручную — 6, вывод кратчайшего маршрута — 2. Работаем в одном файле routes.py.',
        before: [
          {
            t: 'split',
            cls: 'q2-graph-python-practice',
            left: [
              {
                t: 'code',
                title: 'routes.py · основа прошлого урока',
                copyable: true,
                code: 'from collections import deque  # очередь для BFS\n\n# ЗДЕСЬ наберите функцию BFS с 6-го слайда:\n# от def bfs(graph, start): до return dist, parent.\n# Строки graph = {...} и print(bfs(...)) НЕ переносите.\n\nvertices = input("Вершины через пробел: ").split()\ngraph = {}  # вершина → список соседей\nfor vertex in vertices:\n    graph[vertex] = []\n\nm = int(input("Число рёбер: "))\nfor i in range(m):\n    u, v = input("Две вершины ребра: ").split()\n    graph[u].append(v)  # связь u → v\n    graph[v].append(u)  # обратная связь v → u\n\nprint("Связи графа:")\nfor vertex in graph:\n    print(vertex, ":", *graph[vertex])\n\nstart = input("Стартовая вершина: ")\nfinish = input("Конечная вершина: ")\ndist, parent = bfs(graph, start)\n\n# Ниже наберите вывод пути из подсказки.'
              },
              {
                t: 'code',
                title: 'Данные для ввода · по одной строке',
                code: 'A B C D E F\n6\nA B\nA C\nB D\nB E\nC E\nE F'
              },
              { t: 'callout', icon: 'fas fa-keyboard', title: 'Как запустить', text: 'Имена вершин вводите латинскими буквами. Все концы рёбер должны быть в первой строке. При каждом запуске вводите данные заново. Граф неориентированный, все переходы равнозначны.' }
            ],
            right: [
              {
                t: 'steps',
                items: [
                  { badge: '1', title: 'Введите граф · 2 балла', text: 'Скопируйте основу в routes.py. Запустите по F5 и вручную введите вершины и рёбра точно как в карточке «Данные для ввода». Проверьте: у A соседи B и C, у E — B, C и F.' },
                  { badge: '2', title: 'Наберите BFS · 6 баллов', text: 'По образцу вкладки BFS на 6-м слайде вручную наберите функцию на отмеченном месте: от <code>def bfs(graph, start):</code> до <code>return dist, parent</code>. Сохраните отступы. Импорт deque уже есть. Ниже вывода связей добавьте <code>dist, parent = bfs(graph, "A")</code>. Словарь parent запоминает, из какой вершины мы пришли в каждую новую: по нему восстановим маршрут.' },
                  { badge: '3', title: 'Выведите кратчайший маршрут · 2 балла', text: 'После вызова BFS наберите код из подсказки ниже: соберите путь от F назад к A через parent, разверните его и выведите. Для данных слева ожидается <b>A → B → E → F</b>, число переходов — <b>3</b>.' }
                ]
              },
              {
                t: 'code',
                title: 'Подсказка к заданию 3 · наберите вручную',
                code: 'path = []  # сюда соберём маршрут\nvertex = finish  # конечная вершина\nwhile vertex is not None:  # идём назад по родителям\n    path.append(vertex)  # добавляем вершину\n    vertex = parent[vertex]  # откуда мы в неё пришли\npath.reverse()  # разворачиваем: теперь от старта к финишу\nprint("Маршрут:", " → ".join(path))\nprint("Переходов:", dist[finish])'
              }
            ]
          }
        ],
        criteriaTitle: 'Дескриптор практики · 10 баллов',
        criteria: [
          { mark: '2 балла', text: '1. Верно вводит вершины — 1 балл; все 6 рёбер по образцу — 1 балл.' },
          { mark: '6 баллов', text: '2. Набирает рабочий BFS: очередь — 1; отметки посещения — 1; цикл и перебор соседей — 1; проверка новых вершин — 1; dist и parent — 1; добавление в очередь и возврат результата — 1 балл.' },
          { mark: '2 балла', text: '3. Выводит кратчайший маршрут A → B → E → F — 1 балл; число переходов 3 — 1 балл.' }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '07 · ПРОВЕРКА',
        questions: [
          { q: 'Какая структура данных используется в BFS?', options: ['Стек', 'Очередь', 'Матрица', 'Дерево'], answer: 1, explain: 'BFS работает с очередью FIFO.' },
          { q: 'В каком порядке BFS посещает вершины?', options: ['По слоям от старта', 'Строго по алфавиту', 'Случайно', 'Сначала самые дальние'], answer: 0, explain: 'Сначала все на расстоянии 1, затем 2 и так далее.' },
          { q: 'Что хранит таблица расстояний?', options: ['Число рёбер от старта', 'Вес рёбер', 'Степени вершин', 'Порядок ввода'], answer: 0, explain: 'Расстояние — минимальное число рёбер от старта.' },
          { q: 'BFS находит кратчайший путь...', options: ['По сумме весов', 'По числу рёбер', 'По алфавиту', 'По степени вершин'], answer: 1, explain: 'Для весов нужен другой алгоритм.' },
          { q: 'Когда BFS завершается?', options: ['Когда очередь пуста', 'Когда найден старт', 'После первого шага', 'Когда посещены все рёбра'], answer: 0, explain: 'Обход идёт, пока есть вершины в очереди.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'BFS обходит граф слоями от стартовой вершины.',
          'Для работы используется очередь.',
          'Расстояние — минимальное число рёбер до вершины.',
          'Родитель позволяет восстановить кратчайший путь.',
          'BFS не учитывает веса рёбер.'
        ],
        ticket: [
          'BFS удобен, когда нужно ...',
          'Очередь важна, потому что ...',
          'Если у рёбер есть веса, то ...'
        ]
      }
    ]
  });

  /* ==========================================================================
     УРОК 6. Обход в глубину (DFS)
     ========================================================================== */
  Q2.add('11-q2-6', {
    num: 6,
    cls: '11 класс',
    title: 'Обход графа',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 6',
        title: 'Обход <span class="accent-text">графа</span>',
        lead: 'DFS выбирает одну ветвь и идёт по ней до тупика. Только потом возвращается к развилке и пробует следующую.',
        goal: 'Выполнять обход графа в глубину и объяснять его отличие от BFS.',
        goalCode: '11.2.2.3',
        chips: [
          { icon: 'fas fa-arrow-down-long', text: 'Вглубь до тупика' },
          { icon: 'fas fa-layer-group', text: 'Стек вызовов' },
          { icon: 'fas fa-rotate-left', text: 'Возврат' }
        ],
        visual: 'dfs',
        visualCaption: 'Одна ветвь до конца, затем возврат',
        cta: 'Пройти вглубь'
      },
      {
        k: 'review',
        questions: [
          { q: 'Какая структура данных используется в BFS?', options: ['Стек', 'Очередь', 'Матрица', 'Словарь'], answer: 1, explain: 'BFS использует очередь.' },
          { q: 'В каком порядке BFS посещает вершины?', options: ['По слоям', 'По алфавиту', 'Случайно', 'С конца'], answer: 0, explain: 'Сначала ближайшие, затем дальние.' },
          { q: 'Что хранит таблица расстояний BFS?', options: ['Число рёбер от старта', 'Веса', 'Степени', 'Порядок ввода'], answer: 0, explain: 'Минимальное число рёбер.' },
          { q: 'BFS находит путь с минимальным...', options: ['Числом рёбер', 'Весом', 'Числом вершин', 'Алфавитным порядком'], answer: 0, explain: 'Веса BFS не учитывает.' },
          { q: 'Когда BFS завершается?', options: ['Когда очередь пуста', 'Когда найден старт', 'После шага 1', 'Когда кончились рёбра'], answer: 0, explain: 'Пока в очереди есть вершины, обход продолжается.' }
        ]
      },
      {
        k: 'concept',
        eyebrow: '03 · ИДЕЯ',
        title: 'Стек вместо очереди',
        lead: 'DFS можно реализовать рекурсией или явным стеком. Новая вершина «кладётся сверху» и обрабатывается первой — LIFO.',
        blocks: [
          { t: 'svg', svg: DFS_SVG, caption: 'A → B → D → E: пока есть непосещённый сосед, идём дальше' },
          {
            t: 'steps',
            items: [
              { title: 'Шаг 1', text: 'Заходим в стартовую вершину и отмечаем её посещённой.' },
              { title: 'Шаг 2', text: 'Берём первого непосещённого соседа и уходим в него — это рекурсивный вызов.' },
              { title: 'Шаг 3', text: 'Если непосещённых соседей нет, возвращаемся назад по стеку.' },
              { title: 'Шаг 4', text: 'Продолжаем, пока не вернёмся в старт и не обработаем все ветви.' }
            ]
          },
          {
            t: 'callout',
            tone: 'warn',
            icon: 'fas fa-triangle-exclamation',
            title: 'DFS и кратчайший путь',
            text: 'DFS находит какой-то путь, но не обязательно кратчайший. В графе из интерактива путь до F может оказаться длиннее, чем при BFS.'
          }
        ]
      },
      {
        k: 'lab',
        eyebrow: '04 · ИНТЕРАКТИВ',
        title: 'Обход в глубину по шагам',
        lead: 'Переключитесь на вкладку «DFS · в глубину» и пройдите шаги. Сравните порядок посещения с BFS.',
        widget: {
          kind: 'graph',
          config: {
            mode: 'dfs',
            start: 'A',
            goal: 'F',
            nodes: [
              { id: 'A', x: 70, y: 80 },
              { id: 'B', x: 230, y: 60 },
              { id: 'C', x: 120, y: 220 },
              { id: 'D', x: 390, y: 70 },
              { id: 'E', x: 300, y: 190 },
              { id: 'F', x: 470, y: 220 }
            ],
            edges: [['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E'], ['C', 'E'], ['D', 'E'], ['E', 'F']]
          }
        },
        after: [
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-check',
            title: 'Эталонный результат',
            text: 'Порядок посещения: A, B, D, E, C, F. DFS сначала уходит по ветви B → D → E, а вершину C посещает только после возврата.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '05 · РЕАЛИЗАЦИЯ',
        title: 'DFS на Python',
        lead: 'Рекурсивная запись короче, но именно рекурсия и создаёт «стек вызовов», который виден на схеме.',
        blocks: [
          {
            t: 'code',
            title: 'dfs.py',
            code: 'def dfs(graph, start, visited=None):\n    if visited is None:\n        visited = set()\n\n    visited.add(start)\n    print(start, end=" ")\n\n    for v in graph[start]:\n        if v not in visited:\n            dfs(graph, v, visited)\n\n    return visited\n\ngraph = {"A": ["B", "C"], "B": ["A", "D"],\n         "C": ["A", "D"], "D": ["B", "C"]}\ndfs(graph, "A")'
          },
          {
            t: 'compare',
            left: {
              title: 'BFS · в ширину',
              items: ['Очередь', 'Слой за слоем', 'Кратчайший по рёбрам', 'Много памяти на широких графах']
            },
            right: {
              title: 'DFS · в глубину',
              items: ['Стек или рекурсия', 'Одна ветвь до конца', 'Путь не обязательно кратчайший', 'Экономит память на узких ветвях']
            },
            vs: 'vs'
          },
          {
            t: 'table',
            caption: 'Где какой обход уместен',
            head: ['Задача', 'Лучше'],
            rows: [
              ['Кратчайший маршрут по числу пересадок', 'BFS'],
              ['Проверить, есть ли путь вообще', 'Любой'],
              ['Обойти все связанные объекты', 'DFS'],
              ['Найти цикл в графе', 'DFS'],
              ['Раскрасить области', 'DFS']
            ]
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '06 · ПРАКТИКА',
        title: 'Сравниваем обходы',
        lead: 'Используйте граф из интерактива и порядок DFS: A, B, D, E, C, F.',
        tasks: [
          { title: 'Третий шаг', q: 'Какая вершина посещена третьей при DFS из A?', answer: ['d', 'д'], explain: 'Порядок: A, B, D, E, C, F.', hint: 'После B обход уходит в D.' },
          { title: 'Возврат', q: 'После какой вершины DFS возвращается к развилке A?', answer: ['c', 'с', 'f', 'e'], explain: 'После обработки ветви B и вершины C обход возвращается в A и завершается.', hint: 'Стек опустошается после последней ветви.' },
          { title: 'Структура', q: 'Какая структура данных соответствует DFS?', answer: ['стек', 'stack', 'рекурсия', 'стек вызовов'], explain: 'DFS работает по принципу LIFO.', hint: 'Последним пришёл — первым вышел.' },
          { title: 'Свойство', q: 'Гарантирует ли DFS кратчайший путь?', answer: ['нет', 'не гарантирует', 'не всегда'], explain: 'DFS находит путь, но не обязательно минимальный.', hint: 'Сравните с BFS.' },
          { title: 'Память', q: 'Сколько вершин может быть в стеке DFS в графе-цепочке из 5 вершин?', answer: '5', type: 'number', explain: 'В цепочке стек вырастает до всех пяти вершин.', hint: 'Каждый шаг вглубь добавляет вершину в стек.' }
        ],
        criteria: [
          { mark: '1 балл', text: 'Порядок посещения восстановлен по шагам.' },
          { mark: '1 балл', text: 'Стек назван как структура DFS.' },
          { mark: '1 балл', text: 'Отмечено, что DFS не гарантирует кратчайший путь.' }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '07 · ПРОВЕРКА',
        questions: [
          { q: 'Какая структура данных лежит в основе DFS?', options: ['Очередь', 'Стек', 'Матрица', 'Куча'], answer: 1, explain: 'DFS работает по принципу LIFO.' },
          { q: 'Как DFS выбирает следующую вершину?', options: ['Первого непосещённого соседа', 'Самую дальнюю', 'Случайную', 'С наибольшей степенью'], answer: 0, explain: 'Идёт вглубь по первой доступной ветви.' },
          { q: 'Что происходит, когда у вершины нет непосещённых соседей?', options: ['Обход завершается', 'Возврат по стеку', 'Очередь очищается', 'Вершина удаляется'], answer: 1, explain: 'DFS возвращается к предыдущей вершине.' },
          { q: 'DFS находит кратчайший путь?', options: ['Всегда', 'Не всегда', 'Только в орграфе', 'Только при весах'], answer: 1, explain: 'Для кратчайшего пути нужен BFS или алгоритм с весами.' },
          { q: 'Чем DFS отличается от BFS по памяти?', options: ['DFS хранит стек ветви, BFS — очередь слоя', 'DFS не использует память', 'BFS не использует память', 'Они одинаковы'], answer: 0, explain: 'Разные структуры данных дают разный расход памяти.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'DFS идёт вглубь, пока есть непосещённые соседи.',
          'Возврат происходит по стеку вызовов.',
          'Порядок посещения отличается от BFS.',
          'DFS не гарантирует кратчайший путь.',
          'DFS удобен для проверки связности и поиска циклов.'
        ],
        ticket: [
          'DFS отличается от BFS тем, что ...',
          'Стек в DFS нужен, чтобы ...',
          'Для кратчайшего маршрута я выберу ...'
        ]
      }
    ]
  });

  /* ==========================================================================
     УРОК 7. Кратчайший путь и веса
     ========================================================================== */
  Q2.add('11-q2-7', {
    num: 7,
    cls: '11 класс',
    title: 'СОР 2: Обход графа',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 7',
        title: 'СОР 2: Обход <span class="accent-text">графа</span>',
        lead: 'Путь из двух рёбер может стоить дороже пути из четырёх. Когда у связей есть веса, «кратчайший» означает «с минимальной суммой».',
        goal: 'Сравнивать маршруты по сумме весов и выбирать оптимальный.',
        goalCode: '11.2.2.4',
        chips: [
          { icon: 'fas fa-plus', text: 'Сумма весов' },
          { icon: 'fas fa-route', text: 'Выбор маршрута' },
          { icon: 'fas fa-brain', text: 'Идея Дейкстры' }
        ],
        visual: 'weighted',
        visualCaption: 'Стоимость маршрута — сумма весов его рёбер',
        cta: 'Сравнить маршруты'
      },
      {
        k: 'review',
        questions: [
          { q: 'Какая структура данных лежит в основе DFS?', options: ['Очередь', 'Стек', 'Матрица', 'Список'], answer: 1, explain: 'DFS работает по принципу LIFO.' },
          { q: 'Как DFS выбирает следующую вершину?', options: ['Первого непосещённого соседа', 'Самую дальнюю', 'Случайную', 'С максимальной степенью'], answer: 0, explain: 'Идёт вглубь по доступной ветви.' },
          { q: 'Что делает DFS, когда непосещённых соседей нет?', options: ['Возвращается по стеку', 'Завершает работу', 'Очищает очередь', 'Меняет старт'], answer: 0, explain: 'Происходит возврат к развилке.' },
          { q: 'Гарантирует ли DFS кратчайший путь?', options: ['Да', 'Нет', 'Только в орграфе', 'Только при весах'], answer: 1, explain: 'Нет, DFS не минимизирует путь.' },
          { q: 'Что минимизирует BFS?', options: ['Число рёбер', 'Сумму весов', 'Степень вершин', 'Число циклов'], answer: 0, explain: 'BFS считает рёбра, а не веса.' }
        ]
      },
      {
        k: 'concept',
        eyebrow: '03 · СТОИМОСТЬ',
        title: 'Складываем веса, а не рёбра',
        lead: 'Стоимость маршрута — сумма весов всех его рёбер. Сравнивать маршруты нужно именно по этой сумме.',
        blocks: [
          { t: 'svg', svg: WEIGHT_SVG, caption: 'Два маршрута из A в D: через B и C' },
          {
            t: 'table',
            caption: 'Сравнение маршрутов A → D',
            head: ['Маршрут', 'Рёбра', 'Сумма весов'],
            rows: [
              ['A → C → D', '2 + 3', '5'],
              ['A → B → C → D', '4 + 5 + 3', '12'],
              ['A → B → ... (длиннее)', '4 + 5 + 3', '12']
            ],
            highlight: 0
          },
          {
            t: 'callout',
            icon: 'fas fa-lightbulb',
            title: 'Вывод',
            text: 'Маршрут с меньшим числом рёбер не всегда дешевле. Именно поэтому для взвешенных графов BFS не подходит: он просто не видит веса.'
          }
        ]
      },
      {
        k: 'lab',
        eyebrow: '04 · ИНТЕРАКТИВ',
        title: 'Выберите самый дешёвый маршрут',
        lead: 'Нажмите на карточку маршрута, который считаете оптимальным. Система покажет сумму и подсветит правильный ответ.',
        widget: {
          kind: 'paths',
          config: {
            question: 'Какой маршрут из A в F дешевле?',
            unit: 'км',
            paths: [
              { nodes: ['A', 'B', 'D', 'E', 'F'], weights: [2, 3, 1, 4], note: 'Четыре ребра, но короткие участки' },
              { nodes: ['A', 'C', 'E', 'F'], weights: [5, 2, 4], note: 'Три ребра — меньше перегонов' },
              { nodes: ['A', 'B', 'E', 'F'], weights: [2, 6, 4], note: 'Прямой участок B—E длинный' }
            ]
          }
        },
        after: [
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-check',
            title: 'Разбор',
            text: 'A → B → D → E → F: 2 + 3 + 1 + 4 = 10 км. A → C → E → F: 5 + 2 + 4 = 11 км. A → B → E → F: 2 + 6 + 4 = 12 км. Побеждает маршрут с четырьмя рёбрами.'
          }
        ]
      },
      {
        k: 'concept',
        eyebrow: '05 · АЛГОРИТМ',
        title: 'Как ищут кратчайшие пути',
        lead: 'Алгоритм Дейкстры постепенно «уточняет» минимальную стоимость до каждой вершины. Полный разбор — в вузе, но идея вполне доступна.',
        blocks: [
          {
            t: 'steps',
            items: [
              { title: 'Шаг 1', text: 'Стартовой вершине ставим стоимость 0, всем остальным — «бесконечность».' },
              { title: 'Шаг 2', text: 'Выбираем непосещённую вершину с наименьшей известной стоимостью.' },
              { title: 'Шаг 3', text: 'Для каждого её соседа проверяем: не станет ли путь через неё дешевле?' },
              { title: 'Шаг 4', text: 'Отмечаем вершину обработанной и повторяем, пока не дойдём до цели.' }
            ]
          },
          {
            t: 'callout',
            tone: 'warn',
            icon: 'fas fa-triangle-exclamation',
            title: 'Ограничение',
            text: 'Классический алгоритм Дейкстры требует неотрицательных весов. Отрицательные веса ломают логику «самая дешёвая вершина уже оптимальна».'
          },
          {
            t: 'list',
            icon: 'fas fa-list-check',
            title: 'Где это применяется',
            items: [
              'Навигаторы и карты: минимальное время в пути',
              'Маршрутизация пакетов в сетях',
              'Планирование логистики и доставки',
              'Поиск дешёвых авиабилетов с пересадками'
            ]
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '06 · ПРАКТИКА',
        title: 'Считаем стоимость',
        lead: 'Складывайте веса внимательно: одна ошибка меняет вывод.',
        tasks: [
          { title: 'Сумма', q: 'Маршрут: веса 7, 2, 6. Чему равна стоимость?', answer: '15', type: 'number', explain: '7 + 2 + 6 = 15.', hint: 'Сложите все три числа.' },
          { title: 'Сравнение', q: 'Маршрут 1 стоит 9, маршрут 2 — 12. На сколько первый дешевле?', answer: '3', type: 'number', explain: '12 − 9 = 3.', hint: 'Найдите разность.' },
          { title: 'Выбор', q: 'Маршрут из 2 рёбер стоит 14, из 4 рёбер — 10. Какой выгоднее?', answer: ['из 4', 'четыре', '4', 'второй', 'из четырёх'], explain: 'Сравнивают стоимость, а не число рёбер: 10 < 14.', hint: 'Смотрите на сумму, а не на длину.' },
          { title: 'Ограничение', q: 'Какие веса недопустимы для классического алгоритма Дейкстры?', answer: ['отрицательные', 'минус', 'меньше нуля', 'отрицательные веса'], explain: 'Алгоритм требует неотрицательных весов.', hint: 'Речь о знаке числа.' },
          { title: 'BFS или веса', q: 'Можно ли BFS найти самый дешёвый маршрут во взвешенном графе?', answer: ['нет', 'нельзя', 'не может'], explain: 'BFS считает рёбра, а не сумму весов.', hint: 'BFS не смотрит на числа у рёбер.' }
        ],
        criteria: [
          { mark: '1 балл', text: 'Стоимость посчитана как сумма весов всех рёбер.' },
          { mark: '1 балл', text: 'Маршрут выбран по стоимости, а не по длине.' },
          { mark: '1 балл', text: 'Ограничение Дейкстры названо верно.' }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '07 · ПРОВЕРКА',
        questions: [
          { q: 'Что такое стоимость маршрута?', options: ['Число рёбер', 'Сумма весов рёбер', 'Число вершин', 'Максимальный вес'], answer: 1, explain: 'Веса всех рёбер маршрута складываются.' },
          { q: 'Маршрут из 3 рёбер с весами 2, 2, 2 стоит...', options: ['6', '3', '8', '2'], answer: 0, explain: '2 + 2 + 2 = 6.' },
          { q: 'Почему BFS не подходит для взвешенного графа?', options: ['Он не учитывает веса', 'Он не работает с очередью', 'Он слишком быстрый', 'Он требует матрицу'], answer: 0, explain: 'BFS минимизирует число рёбер.' },
          { q: 'Какой алгоритм ищет кратчайшие пути по весам?', options: ['DFS', 'BFS', 'Алгоритм Дейкстры', 'Сортировка пузырьком'], answer: 2, explain: 'Дейкстра учитывает веса рёбер.' },
          { q: 'Дейкстра требует, чтобы веса были...', options: ['Неотрицательными', 'Только целыми', 'Только большими', 'Любыми'], answer: 0, explain: 'Отрицательные веса нарушают логику алгоритма.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'Стоимость маршрута — сумма весов его рёбер.',
          'Меньше рёбер не значит дешевле.',
          'BFS не учитывает веса.',
          'Дейкстра ищет минимальную стоимость по шагам.',
          'Классическая Дейкстра работает с неотрицательными весами.'
        ],
        ticket: [
          'Стоимость маршрута считают так: ...',
          'Маршрут с меньшим числом рёбер может быть дороже, потому что ...',
          'Дейкстра не подойдёт, если ...'
        ]
      }
    ]
  });

  /* ==========================================================================
     УРОК 8. Графы в реальных задачах
     ========================================================================== */
  Q2.add('11-q2-8', {
    num: 8,
    cls: '11 класс',
    title: 'Обход графа',
    slides: [
      {
        k: 'hero',
        eyebrow: '11 КЛАСС · 2 ЧЕТВЕРТЬ · УРОК 8',
        title: 'Обход <span class="accent-text">графа</span>',
        lead: 'Последний шаг четверти — собрать всё вместе: выбрать модель, построить представление, подобрать обход и объяснить результат.',
        goal: 'Применять графы для решения практических задач и представлять результат.',
        goalCode: '11.2.2.4',
        chips: [
          { icon: 'fas fa-city', text: 'Транспорт и сети' },
          { icon: 'fas fa-users', text: 'Социальные связи' },
          { icon: 'fas fa-diagram-project', text: 'Мини-проект' }
        ],
        visual: 'project',
        visualCaption: 'Модель → данные → алгоритм → вывод',
        cta: 'Разобрать кейсы'
      },
      {
        k: 'review',
        questions: [
          { q: 'Что такое стоимость маршрута?', options: ['Число рёбер', 'Сумма весов рёбер', 'Число вершин', 'Максимальный вес'], answer: 1, explain: 'Складываются веса всех рёбер маршрута.' },
          { q: 'Маршрут с весами 3, 3, 4 стоит...', options: ['10', '9', '7', '12'], answer: 0, explain: '3 + 3 + 4 = 10.' },
          { q: 'Почему BFS не подходит для взвешенного графа?', options: ['Не учитывает веса', 'Не работает с очередью', 'Слишком медленный', 'Требует матрицу'], answer: 0, explain: 'BFS считает только рёбра.' },
          { q: 'Какой алгоритм учитывает веса?', options: ['DFS', 'BFS', 'Алгоритм Дейкстры', 'Сортировка'], answer: 2, explain: 'Дейкстра ищет минимальную стоимость.' },
          { q: 'Дейкстра требует веса...', options: ['Неотрицательные', 'Только целые', 'Только большие', 'Любые'], answer: 0, explain: 'Отрицательные веса недопустимы.' }
        ]
      },
      {
        k: 'concept',
        eyebrow: '03 · КЕЙСЫ',
        title: 'Одна модель, разные вопросы',
        lead: 'Посмотрите три реальные ситуации. В каждой важно понять, что является вершиной, что ребром и какой алгоритм нужен.',
        blocks: [
          {
            t: 'cards',
            cols: 3,
            items: [
              { badge: 'Метро', title: 'Транспорт', text: 'Вершины — станции, рёбра — перегоны. Вопрос «сколько пересадок?» решает BFS.', tone: 'violet' },
              { badge: 'Друзья', title: 'Соцсеть', text: 'Вершины — люди, рёбра — знакомства. Вопрос «через кого мы знакомы?» — тоже BFS.', tone: 'cyan' },
              { badge: 'Дороги', title: 'Логистика', text: 'Вершины — города, рёбра — дороги с весом-временем. Вопрос «быстрее?» — Дейкстра.', tone: 'amber' }
            ]
          },
          {
            t: 'table',
            caption: 'Как выбирать инструмент',
            head: ['Вопрос задачи', 'Модель', 'Метод'],
            rows: [
              ['Есть ли вообще путь?', 'Неориентированный граф', 'BFS или DFS'],
              ['Сколько шагов до цели?', 'Неориентированный граф', 'BFS'],
              ['Все ли объекты связаны?', 'Любой граф', 'DFS'],
              ['Какой маршрут дешевле?', 'Взвешенный граф', 'Дейкстра'],
              ['Кто входит в ближайший круг?', 'Граф знакомств', 'BFS до слоя 1–2']
            ]
          },
          {
            t: 'callout',
            icon: 'fas fa-lightbulb',
            title: 'Порядок работы',
            text: 'Сначала определите объекты и связи, затем постройте список или матрицу, потом выберите обход и только в конце считайте ответ. Не наоборот.'
          }
        ]
      },
      {
        k: 'lab',
        eyebrow: '04 · ИНТЕРАКТИВ',
        title: 'Три кейса — три решения',
        lead: 'Выберите кейс, прочитайте условие и ответьте на вопрос. Объяснение появится сразу.',
        widget: {
          kind: 'caseTabs',
          config: {
            cases: [
              {
                label: 'Метро',
                html: '<p><b>Условие.</b> В схеме метро 8 станций. Нужно узнать, за сколько перегонов можно доехать от станции A до станции H.</p><p><b>Модель.</b> Вершины — станции, рёбра — перегоны без весов.</p>',
                question: 'Какой метод подходит?',
                options: ['BFS: он минимизирует число перегонов', 'Дейкстра: нужны веса', 'Сортировка пузырьком', 'Таблица истинности'],
                answer: 0,
                explain: 'Вес не нужен, важна минимальная длина пути в рёбрах — это BFS.'
              },
              {
                label: 'Друзья',
                html: '<p><b>Условие.</b> Есть список дружеских связей. Нужно понять, через кого связаны два человека и существует ли связь вообще.</p><p><b>Модель.</b> Неориентированный граф: дружба взаимна.</p>',
                question: 'Что делать, если граф большой?',
                options: ['Хранить список смежности и запустить BFS', 'Построить матрицу 1000 × 1000', 'Отсортировать вершины', 'Сравнить степени'],
                answer: 0,
                explain: 'Для разреженного графа список смежности экономнее, а BFS найдёт кратчайшую цепочку знакомств.'
              },
              {
                label: 'Доставка',
                html: '<p><b>Условие.</b> Между складами есть дороги разной длины. Курьеру нужно проехать от склада A до склада F за минимальное время.</p><p><b>Модель.</b> Взвешенный граф: вес — время в минутах.</p>',
                question: 'Почему BFS здесь не подойдёт?',
                options: ['Он не учитывает веса рёбер', 'Он не работает с очередью', 'Он требует матрицу', 'Он слишком точный'],
                answer: 0,
                explain: 'BFS минимизирует число рёбер, а не сумму весов. Нужен алгоритм с весами.'
              }
            ]
          }
        }
      },
      {
        k: 'concept',
        eyebrow: '05 · ПРОЕКТ',
        title: 'Мини-проект: граф моего маршрута',
        lead: 'Выберите реальный объект — школу, район, транспортную сеть — и опишите его как граф. Работа сдаётся в виде короткой презентации или страницы.',
        blocks: [
          {
            t: 'steps',
            items: [
              { title: 'Шаг 1. Объект', text: 'Выберите сеть: кабинеты школы, остановки района, дружеские связи класса.' },
              { title: 'Шаг 2. Вершины', text: 'Перечислите 6–10 объектов. Дайте им короткие подписи.' },
              { title: 'Шаг 3. Рёбра', text: 'Определите связи и решите, нужны ли направление и вес.' },
              { title: 'Шаг 4. Представление', text: 'Постройте список смежности и матрицу для своего графа.' },
              { title: 'Шаг 5. Задача и ответ', text: 'Сформулируйте вопрос, выполните BFS или сравнение маршрутов, покажите результат.' }
            ]
          },
          {
            t: 'callout',
            tone: 'good',
            icon: 'fas fa-clipboard-check',
            title: 'Что должно быть в работе',
            text: 'Схема графа, список смежности, матрица, один выполненный обход с порядком посещения и вывод: какую практическую задачу вы решили.'
          }
        ]
      },
      {
        k: 'practice',
        eyebrow: '06 · ПРАКТИКА',
        title: 'Защита модели',
        lead: 'Отвечайте коротко — это черновик выводов для проекта.',
        tasks: [
          { title: 'Вершины', q: 'Сколько вершин в графе школьных кабинетов, если в нём 7 кабинетов?', answer: '7', type: 'number', explain: 'Каждый кабинет — отдельная вершина.', hint: 'Вершина — объект модели.' },
          { title: 'Рёбра', q: 'Между 7 кабинетами есть 9 переходов. Сколько рёбер в неориентированном графе?', answer: '9', type: 'number', explain: 'Каждый переход — одно ребро.', hint: 'Не путайте рёбра с записями в списке.' },
          { title: 'Метод', q: 'Какой обход выбрать, чтобы найти минимальное число переходов между кабинетами?', answer: ['bfs', 'в ширину', 'обход в ширину'], explain: 'Минимум по числу рёбер находит BFS.', hint: 'Вспомните слои.' },
          { title: 'Вес', q: 'Что логично взять весом ребра между кабинетами?', answer: ['расстояние', 'время', 'метры', 'длину'], explain: 'Например, расстояние в метрах или время в минутах.', hint: 'Что важно при переходе?' },
          { title: 'Вывод', q: 'Какой граф нужен, если переходы между кабинетами односторонние?', answer: ['ориентированный', 'орграф', 'направленный'], explain: 'Направление перехода задаёт дугу.', hint: 'Вспомните урок 2.' }
        ],
        criteria: [
          { mark: '1 балл', text: 'Вершины и рёбра выбраны осмысленно.' },
          { mark: '1 балл', text: 'Представление графа построено без ошибок.' },
          { mark: '1 балл', text: 'Метод обхода соответствует вопросу задачи.' },
          { mark: '1 балл', text: 'Сделан практический вывод, а не только схема.' }
        ]
      },
      {
        k: 'quiz',
        eyebrow: '07 · ПРОВЕРКА',
        questions: [
          { q: 'С чего начинается решение задачи с помощью графа?', options: ['С выбора алгоритма', 'С определения вершин и рёбер', 'С рисования стрелок', 'С подсчёта степеней'], answer: 1, explain: 'Сначала строят модель.' },
          { q: 'Минимальное число пересадок ищет...', options: ['BFS', 'Дейкстра', 'DFS', 'Сортировка'], answer: 0, explain: 'BFS минимизирует число рёбер.' },
          { q: 'Минимальное время в пути ищет...', options: ['BFS', 'DFS', 'Алгоритм с весами', 'Матрица'], answer: 2, explain: 'Нужен учёт весов.' },
          { q: 'Что экономнее для разреженного графа?', options: ['Матрица', 'Список смежности', 'Таблица истинности', 'Дерево'], answer: 1, explain: 'Список хранит только существующие связи.' },
          { q: 'Зачем в проекте нужен вывод?', options: ['Для красоты', 'Чтобы показать решённую практическую задачу', 'Чтобы увеличить объём', 'Он не нужен'], answer: 1, explain: 'Модель ценна тем, что отвечает на вопрос.' }
        ]
      },
      {
        k: 'summary',
        points: [
          'Модель начинается с определения вершин и рёбер.',
          'Представление выбирают по плотности графа.',
          'BFS — минимальное число рёбер, Дейкстра — минимальная стоимость.',
          'DFS удобен для проверки связности и циклов.',
          'Результат проекта — ответ на практический вопрос, а не только схема.'
        ],
        ticket: [
          'Для своего проекта я выбрал(а) ...',
          'Вершинами будут ..., рёбрами — ...',
          'Ответ я получу с помощью ...'
        ]
      }
    ]
  });
})();
