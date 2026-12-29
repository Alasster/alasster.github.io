from ksp_ui import ksp_client
from pathlib import Path
import re, base64, json, gzip

root = Path(__file__).resolve().parent
src = root.parent / 'Личный кабинет'

def get(path):
    a = src / path if not path.startswith('site/') else src.parent / path[5:]
    return (a if a.exists() else src / Path(path).name).read_bytes()

dashboard_html = get('dashboard.html').decode('utf-8').replace('\r\n', '\n').replace('https://alasster.github.io', 'https://alasster-site-test.alasster.workers.dev')
cf_boost = r'''<style id="cf-ux-boost">
div:has(#filter-results-class):not(:has(#filter-results-search)),
div:has(#filter-results-quarter):not(:has(#filter-results-search)),
div:has(#filter-results-variant):not(:has(#filter-results-search)),
div:has(#filter-results-letter):not(:has(#filter-results-search)) { display: none !important; }
div:has(> #filter-results-search) { flex: 0 0 210px; width: 210px; }
div:has(> #filter-results-search) > label { display: none !important; }
#filter-results-search { width: 100% !important; height: 38px; }
#cf-letter-pills { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.cf-letter-pill {
  border: 1px solid rgba(255,255,255,0.75); background: #edf2fa; color: #4a5b78;
  border-radius: 14px; padding: 8px 15px; font: 700 13px/1.2 'Manrope', system-ui, sans-serif;
  cursor: pointer; transition: all 0.18s ease;
  box-shadow: 4px 4px 10px rgba(163,177,198,0.34), -4px -4px 10px rgba(255,255,255,0.9);
}
.cf-letter-pill:hover { color: #2d55e5; background: #f3f6fc; }
.cf-letter-pill.active {
  background: #f7f9fe; color: #2f5cf0; border-color: rgba(47,92,240,0.2);
  box-shadow: inset 3px 3px 7px rgba(163,177,198,0.32), inset -3px -3px 7px rgba(255,255,255,0.95);
}
.cf-extra-time-badge {
  display: inline-block; margin-left: 6px; padding: 2px 7px; border-radius: 999px;
  background: #dcfce7; color: #166534; font-size: 11px; font-weight: 700; vertical-align: middle;
}
#cf-toast-box {
  position: fixed; right: 20px; bottom: 20px; z-index: 99999; display: flex; flex-direction: column; gap: 8px; pointer-events: none;
}
.cf-toast {
  background: #0f172a; color: #fff; padding: 10px 16px; border-radius: 12px;
  font: 600 13px/1.3 'Manrope', system-ui, sans-serif; box-shadow: 0 8px 24px rgba(15,23,42,0.22);
  opacity: 0; transform: translateY(8px); transition: all 0.2s ease;
}
.cf-toast.show { opacity: 1; transform: translateY(0); }
[data-cabinet-section="tests"] { transition: opacity 0.12s ease; }
html.cf-restoring [data-cabinet-section="tests"] { opacity: 0 !important; pointer-events: none; }
</style>
<script id="cf-perf-boost">
(function () {
  // Prevent any visual flash of "Мои работы" while restoring saved sub-view on F5
  try {
    if (location.hash === '#tests' || location.hash.startsWith('#tests/')) {
      const st0 = JSON.parse(sessionStorage.getItem('cf_tg_state_v1') || 'null');
      if (st0 && st0.view && st0.view !== 'tests') {
        document.documentElement.classList.add('cf-restoring');
        setTimeout(() => document.documentElement.classList.remove('cf-restoring'), 1800);
      }
    }
  } catch (_) {}
  const CACHE = new Map();
  const INFLIGHT = new Map();
  const origFetch = window.fetch.bind(window);

  function getTtl(path) {
    if (path.endsWith('/stream') || path.endsWith('/heartbeat') || path === '/health') return 0;
    if (/^\/api\/launches\/[^/]+\/(students|grading)$/.test(path)) return 0;
    if (path.startsWith('/api/')) return 60000;
    return 0;
  }

  function invalidateFor(path) {
    for (const k of [...CACHE.keys()]) {
      if (path.startsWith('/api/tests') && k.includes('/api/tests')) CACHE.delete(k);
      else if (path.startsWith('/api/launches') && k.includes('/api/launches')) CACHE.delete(k);
      else if (path.startsWith('/api/tasks') && (k.includes('/api/tests') || k.includes('/api/launches'))) CACHE.delete(k);
      else if (path.startsWith('/api/backup') && k.includes('/api/backup')) CACHE.delete(k);
      else if (path.startsWith('/api/lesson') || path.startsWith('/api/site/')) {
        if (k.includes('/api/lesson') || k.includes('/api/site')) CACHE.delete(k);
      } else if (path.startsWith('/api/users') || path.startsWith('/api/me')) {
        if (k.includes('/api/users') || k.includes('/api/me')) CACHE.delete(k);
      } else if (path.startsWith('/api/class-week') || path.startsWith('/api/teaching-plan')) {
        if (k.includes('/api/class-week') || k.includes('/api/teaching-plan') || k.includes('/api/site-overview')) CACHE.delete(k);
      }
    }
  }

  async function doNetwork(key, input, init) {
    if (INFLIGHT.has(key)) {
      const snap = await INFLIGHT.get(key);
      return new Response(snap.body.slice(0), { status: snap.status, headers: snap.headers });
    }
    const p = origFetch(input, init).then(async (res) => {
      const body = await res.arrayBuffer();
      const headers = new Headers(res.headers);
      const snap = { status: res.status, headers, body, ts: Date.now() };
      if (res.ok) CACHE.set(key, snap);
      return snap;
    }).finally(() => INFLIGHT.delete(key));
    INFLIGHT.set(key, p);
    const snap = await p;
    return new Response(snap.body.slice(0), { status: snap.status, headers: snap.headers });
  }

  window.fetch = function (input, init) {
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    let u;
    try { u = new URL(typeof input === 'string' ? input : input.url, location.href); } catch { return origFetch(input, init); }
    if (u.origin !== location.origin) return origFetch(input, init);

    if (method !== 'GET') {
      CACHE.clear();
      return origFetch(input, init).finally(() => CACHE.clear());
    }

    const ttl = getTtl(u.pathname);
    if (!ttl) return origFetch(input, init);

    const cleanSearch = u.search.replace(/([?&])(t|_)=\d+&?/g, '$1').replace(/[?&]$/, '');
    const cleanKey = u.pathname + cleanSearch;
    const hit = CACHE.get(cleanKey);
    if (hit) {
      const age = Date.now() - hit.ts;
      if (age < ttl) {
        if (age > 3000) doNetwork(cleanKey, input, init).catch(() => {});
        return Promise.resolve(new Response(hit.body.slice(0), { status: hit.status, headers: hit.headers }));
      }
    }
    return doNetwork(cleanKey, input, init);
  };

  // Parallel prefetch right after initial paint so every tab opens instantly
  window.addEventListener('load', () => {
    setTimeout(() => {
      [
        '/api/site-overview',
        '/api/lessons-catalog',
        '/api/lesson-visibility',
        '/api/tests',
        '/api/launches',
        '/api/site/sor_embeds',
        '/api/class-week',
        '/api/teaching-plan',
        '/api/users',
      ].forEach((url) => window.fetch(url).catch(() => {}));
    }, 150);
  });

  // Remember exact sub-view inside #tests so F5 restores Проведение / Live / Результаты / Редактор
  const TG_STATE_KEY = 'cf_tg_state_v1';
  function saveTgState(patch) {
    try {
      const cur = JSON.parse(sessionStorage.getItem(TG_STATE_KEY) || '{}');
      sessionStorage.setItem(TG_STATE_KEY, JSON.stringify({ ...cur, ...patch, ts: Date.now() }));
    } catch (_) {}
  }
  function loadTgState() {
    try { return JSON.parse(sessionStorage.getItem(TG_STATE_KEY) || 'null'); } catch { return null; }
  }

  // Clear saved #tests sub-view whenever user leaves #tests for another section
  window.addEventListener('hashchange', () => {
    if (!location.hash.startsWith('#tests')) {
      try { sessionStorage.removeItem(TG_STATE_KEY); } catch (_) {}
    }
  });
  if (!location.hash.startsWith('#tests')) {
    try { sessionStorage.removeItem(TG_STATE_KEY); } catch (_) {}
  }

  // Normalize sub-hashes before dashboard.js boots so F5 stays on #tests instead of #overview
  if (location.hash.startsWith('#tests/')) {
    history.replaceState(null, '', '#tests');
  }

  window.addEventListener('load', () => {
    // Wrap test-generator navigation functions to persist exact view + ID
    if (typeof window.switchMainView === 'function') {
      const orig = window.switchMainView;
      window.switchMainView = function (viewName) {
        if (viewName === 'tests' || viewName === 'launches' || viewName === 'backups') {
          saveTgState({ view: viewName, launchId: null, testId: null });
        }
        return orig.apply(this, arguments);
      };
    }
    if (typeof window.openTestEditor === 'function') {
      const orig = window.openTestEditor;
      window.openTestEditor = function (testId) {
        saveTgState({ view: 'editor', testId });
        return orig.apply(this, arguments);
      };
    }
    if (typeof window.openLiveMonitoring === 'function') {
      const orig = window.openLiveMonitoring;
      window.openLiveMonitoring = function (launchId) {
        saveTgState({ view: 'live', launchId, subTab: 'tab-live-monitoring' });
        return orig.apply(this, arguments);
      };
    }
    if (typeof window.switchLaunchTab === 'function') {
      const orig = window.switchLaunchTab;
      window.switchLaunchTab = function (tabId) {
        saveTgState({ subTab: tabId });
        return orig.apply(this, arguments);
      };
    }

    // Restore exact view on F5 when on #tests without visual flash
    if (location.hash === '#tests') {
      const st = loadTgState();
      if (st && st.view && st.view !== 'tests') {
        const done = () => document.documentElement.classList.remove('cf-restoring');
        const tryRestore = (attempt) => {
          if (attempt > 40) { done(); return; }
          const testsSec = document.querySelector('[data-cabinet-section="tests"]');
          if (!testsSec || testsSec.hidden) {
            setTimeout(() => tryRestore(attempt + 1), 40);
            return;
          }
          if (st.view === 'live' && st.launchId && typeof window.openLiveMonitoring === 'function') {
            Promise.resolve(window.openLiveMonitoring(st.launchId)).then(() => {
              if (st.subTab && st.subTab !== 'tab-live-monitoring' && typeof window.switchLaunchTab === 'function') {
                window.switchLaunchTab(st.subTab);
              }
            }).catch(() => {}).finally(done);
          } else if (st.view === 'editor' && st.testId && typeof window.openTestEditor === 'function') {
            Promise.resolve(window.openTestEditor(st.testId)).catch(() => {}).finally(done);
          } else if ((st.view === 'launches' || st.view === 'backups') && typeof window.switchMainView === 'function') {
            window.switchMainView(st.view);
            done();
          } else {
            done();
          }
        };
        setTimeout(() => tryRestore(0), 40);
      } else {
        document.documentElement.classList.remove('cf-restoring');
      }
    }
  });

  // Real step-by-step browser Back navigation inside #tests sub-views
  let ignoreHash = false;
  let lastView = '';
  function isVisible(id) {
    const el = document.getElementById(id);
    return !!(el && el.style.display !== 'none' && el.offsetParent !== null);
  }
  function detectSubHash() {
    if (!location.hash.startsWith('#tests')) return '';
    if (isVisible('view-editor')) return '#tests/editor';
    if (isVisible('view-live')) return '#tests/live';
    if (isVisible('view-launches')) return '#tests/launches';
    return '#tests';
  }
  function syncViewToHash() {
    if (ignoreHash) return;
    const cur = detectSubHash();
    if (!cur || cur === lastView) return;
    lastView = cur;
    if (cur !== '#tests' && location.hash !== cur) {
      history.pushState({ cfSub: cur }, '', cur);
    }
  }
  window.addEventListener('DOMContentLoaded', () => {
    const obs = new MutationObserver(() => syncViewToHash());
    obs.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] });
  });
  window.addEventListener('hashchange', (e) => {
    const h = location.hash;
    // Intercept sub-view back transitions before dashboard.js resets to #overview
    if (h === '#tests' || h === '#tests/launches' || h === '#tests/live') {
      if (isVisible('view-editor') || isVisible('view-live') || (h === '#tests' && isVisible('view-launches'))) {
        e.stopImmediatePropagation();
        ignoreHash = true;
        if (isVisible('view-live')) {
          const btn = [...document.querySelectorAll('#view-live button')].find((b) => (b.textContent || '').includes('←'));
          if (btn) btn.click();
        } else if (isVisible('view-editor')) {
          const btn = [...document.querySelectorAll('#view-editor button')].find((b) => (b.textContent || '').includes('←'));
          if (btn) btn.click();
        } else if (isVisible('view-launches') && h === '#tests') {
          const tab = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Мои работы');
          if (tab) tab.click();
        }
        lastView = h;
        setTimeout(() => { ignoreHash = false; }, 120);
      }
    }
  }, true);
  // Toast helper + Results letter pill buttons + Teacher +5 min visual feedback
  function cfToast(msg) {
    let box = document.getElementById('cf-toast-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'cf-toast-box';
      document.body.appendChild(box);
    }
    const el = document.createElement('div');
    el.className = 'cf-toast';
    el.textContent = msg;
    box.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 220); }, 2800);
  }

  function syncLetterPills() {
    const sel = document.getElementById('filter-results-letter');
    const searchWrap = document.getElementById('filter-results-search')?.closest('div');
    if (!sel || !searchWrap || !searchWrap.parentElement) return;
    const leftGroup = searchWrap.parentElement;
    const outerRow = leftGroup.parentElement;
    if (outerRow && !outerRow.dataset.cfLaidOut) {
      outerRow.dataset.cfLaidOut = '1';
      outerRow.style.alignItems = 'center';
      outerRow.style.justifyContent = 'space-between';
      outerRow.style.flexWrap = 'wrap';
      const rightGroup = outerRow.children[1];
      if (rightGroup) {
        rightGroup.style.marginLeft = 'auto';
        rightGroup.style.alignItems = 'center';
        rightGroup.style.gap = '0.5rem';
        const resetBtnWrap = leftGroup.querySelector('button[onclick*="resetResultsFilters"]')?.closest('div');
        rightGroup.insertBefore(searchWrap, rightGroup.firstChild);
        if (resetBtnWrap) rightGroup.insertBefore(resetBtnWrap, searchWrap.nextSibling);
      }
      leftGroup.style.display = 'none';
    }
    let bar = document.getElementById('cf-letter-pills');
    if (!bar && outerRow) {
      bar = document.createElement('div');
      bar.id = 'cf-letter-pills';
      outerRow.insertBefore(bar, outerRow.firstChild);
    }
    const opts = [...sel.options].map(o => ({ val: o.value, label: o.value ? o.textContent.trim() : 'Все' }));
    const sig = opts.map(o => o.val).join('|') + '::' + sel.value;
    if (bar.dataset.sig === sig) return;
    bar.dataset.sig = sig;
    bar.innerHTML = '';
    for (const o of opts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cf-letter-pill' + (sel.value === o.val ? ' active' : '');
      btn.textContent = o.label;
      btn.onclick = () => {
        sel.value = o.val;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        syncLetterPills();
      };
      bar.appendChild(btn);
    }
  }

  const extraTimeMap = new Map();
  function paintExtraTimeBadges() {
    if (!extraTimeMap.size) return;
    const tbody = document.getElementById('live-students-tbody');
    if (!tbody) return;
    for (const [aid, mins] of extraTimeMap.entries()) {
      const btn = tbody.querySelector(`button[onclick*="${aid}"]`);
      const tr = btn?.closest('tr');
      if (!tr) continue;
      let badge = tr.querySelector('.cf-extra-time-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'cf-extra-time-badge';
        const nameCell = tr.cells[0];
        if (nameCell) nameCell.appendChild(badge);
      }
      const txt = `+${mins} мин`;
      if (badge.textContent !== txt) badge.textContent = txt;
    }
  }

  // Intercept teacher add_time POST to show toast + badge immediately
  const _prevFetchForToast = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const urlStr = typeof input === 'string' ? input : (input?.url || '');
    const m = urlStr.match(/\/api\/launches\/[^/]+\/students\/([^/]+)\/action/);
    if (m && init?.method?.toUpperCase() === 'POST' && typeof init.body === 'string' && init.body.includes('"add_time"')) {
      const aid = m[1];
      let mins = 5;
      try { mins = JSON.parse(init.body).extra_minutes || 5; } catch (_) {}
      return _prevFetchForToast(input, init).then((res) => {
        if (res.ok) {
          extraTimeMap.set(aid, (extraTimeMap.get(aid) || 0) + mins);
          cfToast(`Добавлено +${mins} мин`);
          setTimeout(paintExtraTimeBadges, 80);
        }
        return res;
      });
    }
    return _prevFetchForToast(input, init);
  };

  window.addEventListener('DOMContentLoaded', () => {
    const obs2 = new MutationObserver(() => {
      syncLetterPills();
      paintExtraTimeBadges();
    });
    obs2.observe(document.body, { childList: true, subtree: true });
    setTimeout(syncLetterPills, 500);
  });

  // Auto-load grading data if user clicks Eye / Print from Live tab before opening Grading tab
  window.addEventListener('load', () => {
    for (const fnName of ['openStudentGradingModal', 'printStudentSheet', 'printAllResultsSummary']) {
      if (typeof window[fnName] === 'function') {
        const orig = window[fnName];
        window[fnName] = async function (...args) {
          if (typeof window.loadGradingData === 'function' && (!window.gradingRawData || !window.gradingRawData.attempts)) {
            try { await window.loadGradingData(); } catch (_) {}
          }
          return orig.apply(this, args);
        };
      }
    }
  });
})();
</script>'''
dashboard_html = dashboard_html.replace('</head>', cf_boost + '\n</head>', 1)
auth_html = get('auth.html').decode('utf-8').replace('\r\n', '\n')
exam_html = (
    (src / 'generator' / 'templates' / 'exam.html')
    .read_text(encoding='utf-8')
    .replace('\r\n', '\n')
    .replace('Зафиксировано переключение окна<span class="tab-warn-desktop-only"> (Alt+Tab / вкладка)</span>', 'Ай-яй-яй! Замечено переключение вкладки 👀')
    .replace('Учителю отправлено уведомление. Зафиксировано переключений окон / Alt+Tab:', 'Учителю уже отправлено уведомление. Переключений:')
)
exam_boost = r'''<style id="cf-exam-ux">
.tab-warn-desktop-only { display: none !important; }
div:has(#student-grade-select):not(:has(#student-name-input)):not(#join-form) { display: none !important; }
#cf-name-letter-row { display: flex; gap: 10px; align-items: flex-end; margin-bottom: 1rem; }
#cf-name-letter-row > .cf-name-col { flex: 1 1 auto; min-width: 0; margin-bottom: 0 !important; }
#cf-name-letter-row > .cf-letter-col { flex: 0 0 92px; width: 92px; margin-bottom: 0 !important; }
input.cf-letter-missing,
select.cf-letter-missing,
.cf-letter-missing .custom-select-trigger {
  border-color: rgba(244, 63, 94, 0.55) !important;
  background: #fff7f8 !important;
  box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.14) !important;
  transition: all 0.2s ease;
}
#cf-student-toast {
  position: fixed; left: 50%; top: 18px; transform: translateX(-50%) translateY(-16px);
  z-index: 2147483647; background: #0f766e; color: #fff; padding: 12px 22px; border-radius: 14px;
  font: 700 14px/1.3 'Manrope', system-ui, sans-serif; box-shadow: 0 10px 28px rgba(15,118,110,0.35);
  opacity: 0; pointer-events: none; transition: all 0.22s ease;
}
#cf-student-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
#cf-resume-banner {
  position: absolute; left: 0; right: 0; bottom: calc(100% + 16px); box-sizing: border-box;
  padding: 16px 22px; border-radius: 24px;
  background: var(--surface, var(--card-bg, rgba(255, 255, 255, 0.55)));
  border: 1.5px solid rgba(255, 255, 255, 0.85);
  box-shadow: 10px 10px 24px rgba(15, 23, 42, 0.06), -8px -8px 20px rgba(255, 255, 255, 0.85);
  display: flex; align-items: center; justify-content: space-between; gap: 14px;
  font-family: 'Manrope', system-ui, sans-serif;
}
#cf-resume-banner .cf-rb-info { min-width: 0; }
#cf-resume-banner .cf-rb-tag {
  font-size: 11px; font-weight: 800; letter-spacing: 0.03em; text-transform: uppercase;
  color: #2f5cf0; display: flex; align-items: center; gap: 6px; margin-bottom: 3px;
}
#cf-resume-banner .cf-rb-dot {
  width: 7px; height: 7px; border-radius: 50%; background: #22c55e;
  box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.22); display: inline-block;
}
#cf-resume-banner .cf-rb-name { font-size: 14px; font-weight: 700; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cf-resume-banner .cf-rb-meta { font-size: 12px; color: #64748b; margin-top: 2px; }
#cf-resume-banner .cf-rb-btn {
  flex: 0 0 auto; border: none; border-radius: 12px; padding: 10px 15px; cursor: pointer;
  background: linear-gradient(135deg, #3b66f5, #2563eb); color: #fff;
  font: 700 13px/1.2 'Manrope', system-ui, sans-serif;
  box-shadow: 0 4px 12px rgba(37, 99, 235, 0.28); transition: transform 0.15s ease, box-shadow 0.15s ease;
}
#cf-resume-banner .cf-rb-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(37, 99, 235, 0.35); }
#cf-resume-banner .cf-rb-btn:disabled { opacity: 0.65; cursor: wait; transform: none; }
@media (max-width: 520px) {
  #cf-resume-banner { flex-direction: column; align-items: stretch; }
  #cf-resume-banner .cf-rb-btn { width: 100%; }
}
</style>
<script id="cf-exam-script">
(function () {
  function showStudentToast(msg) {
    let el = document.getElementById('cf-student-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cf-student-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 4000);
  }

  function clearLocalDrafts(lid) {
    try {
      for (const store of [localStorage, sessionStorage]) {
        for (const k of Object.keys(store)) {
          if (k.includes(lid) || k.startsWith('bagalau_student_token') || k.startsWith('bagalau_draft') || k.startsWith('exam_draft') || k.startsWith('student_answers')) {
            store.removeItem(k);
          }
        }
      }
    } catch (_) {}
  }

  // Intercept EventSource on student page to show "Учитель добавил 5 мин" and reset join button on removal
  const OrigES = window.EventSource;
  if (OrigES) {
    window.EventSource = function (url, cfg) {
      const es = new OrigES(url, cfg);
      es.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data || '{}');
          if (msg.event === 'student_action_applied' && msg.data?.action === 'add_time') {
            window.__cfAddTimeAt = Date.now();
            const m = msg.data?.extra_minutes || 5;
            showStudentToast(`⏱ Учитель добавил ${m} мин`);
          }
          if (msg.event === 'student_removed') {
            const mLid = location.pathname.match(/\/generator\/exam\/([^/?#]+)/);
            if (mLid) clearLocalDrafts(decodeURIComponent(mLid[1]));
            setTimeout(() => {
              const btn = document.getElementById('join-btn');
              if (btn) { btn.disabled = false; btn.textContent = 'Подтвердить и продолжить'; }
            }, 60);
          }
        } catch (_) {}
      });
      return es;
    };
    window.EventSource.prototype = OrigES.prototype;
  }

  window.addEventListener('DOMContentLoaded', () => {
    const nameInput = document.getElementById('student-name-input');
    const letterSel = document.getElementById('student-letter-input');
    const joinForm = document.getElementById('join-form');
    const joinBtn = document.getElementById('join-btn');

    // Place compact letter select to the right of student name input
    if (nameInput && letterSel) {
      const nameWrap = nameInput.closest('.form-group') || nameInput.parentElement;
      const letterWrap = letterSel.closest('.form-group') || letterSel.parentElement;
      if (nameWrap && letterWrap && nameWrap !== letterWrap && nameWrap.parentElement) {
        const row = document.createElement('div');
        row.id = 'cf-name-letter-row';
        nameWrap.parentElement.insertBefore(row, nameWrap);
        nameWrap.classList.add('cf-name-col');
        letterWrap.classList.add('cf-letter-col');
        const lbl = letterWrap.querySelector('label');
        if (lbl) lbl.innerHTML = 'Буква <span style="color:#ef4444">*</span>';
        const fixEmptyOpt = () => {
          const opt0 = letterSel.querySelector('option[value=""]');
          if (opt0 && opt0.textContent.trim() !== '—') opt0.textContent = '—';
        };
        fixEmptyOpt();
        new MutationObserver(fixEmptyOpt).observe(letterSel, { childList: true, subtree: true });
        const gradeSel = document.getElementById('student-grade-select');
        const gradeGroup = gradeSel?.closest('.form-group') || gradeSel?.parentElement?.parentElement;
        if (gradeGroup && !gradeGroup.contains(nameInput)) gradeGroup.style.display = 'none';
        row.appendChild(nameWrap);
        row.appendChild(letterWrap);
      }

      // Soft highlight if student forgets name or letter (no ugly native tooltip)
      const clearMissing = () => {
        letterSel.classList.remove('cf-letter-missing');
        letterSel.parentElement?.classList.remove('cf-letter-missing');
      };
      const clearNameMissing = () => nameInput.classList.remove('cf-letter-missing');
      letterSel.addEventListener('change', clearMissing);
      nameInput.addEventListener('input', () => {
        if (/[A-Za-z]/.test(nameInput.value)) {
          nameInput.value = nameInput.value.replace(/[A-Za-z]+/g, '');
          nameInput.classList.add('cf-letter-missing');
          showStudentToast('Введите ФИО кириллицей (без латиницы)');
        } else {
          clearNameMissing();
        }
      });
      if (joinForm) {
        joinForm.noValidate = true;
        joinForm.addEventListener('submit', (e) => {
          const noName = !nameInput.value.trim();
          const noLetter = !letterSel.value;
          if (noName || noLetter) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (noName) nameInput.classList.add('cf-letter-missing');
            if (noLetter) {
              letterSel.classList.add('cf-letter-missing');
              letterSel.parentElement?.classList.add('cf-letter-missing');
            }
            (noName ? nameInput : letterSel).focus();
            if (joinBtn) { joinBtn.disabled = false; joinBtn.textContent = 'Подтвердить и продолжить'; }
            return;
          }
          // If a different student logs in on the same PC, wipe previous student's local drafts
          try {
            const mLid = location.pathname.match(/\/generator\/exam\/([^/?#]+)/);
            const lid = mLid ? decodeURIComponent(mLid[1]) : '';
            const prev = lid ? JSON.parse(localStorage.getItem('cf_resume_' + lid) || 'null') : null;
            const prevName = (prev?.student_name || '').trim().toLowerCase();
            const curName = nameInput.value.trim().toLowerCase();
            if (lid && (!prevName || prevName !== curName)) clearLocalDrafts(lid);
          } catch (_) {}
        }, true);
      }
      if (joinBtn) {
        joinBtn.addEventListener('click', () => {
          if (!letterSel.value) {
            letterSel.classList.add('cf-letter-missing');
            letterSel.parentElement?.classList.add('cf-letter-missing');
          }
        }, true);
      }
    }

    // Never leave join-btn stuck on "Вход..." when login form is visible again
    const screen = document.getElementById('join-screen') || joinForm;
    if (screen && joinBtn) {
      const obs = new MutationObserver(() => {
        if (screen.offsetParent !== null && joinBtn.disabled && (joinBtn.textContent || '').includes('Вход')) {
          setTimeout(() => {
            if (screen.offsetParent !== null && joinBtn.disabled) {
              joinBtn.disabled = false;
              joinBtn.textContent = 'Подтвердить и продолжить';
            }
          }, 1200);
        }
      });
      obs.observe(screen, { attributes: true, attributeFilter: ['style', 'class'] });
    }

    // 1A: Resume unfinished attempt banner above login card
    const lidMatch = location.pathname.match(/\/generator\/exam\/([^/?#]+)/);
    const launchId = lidMatch ? decodeURIComponent(lidMatch[1]) : '';
    const resumeKey = launchId ? ('cf_resume_' + launchId) : '';

    // Save join details in localStorage when student joins; clear on submit
    const origExamFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      const urlStr = typeof input === 'string' ? input : (input?.url || '');
      const resP = origExamFetch(input, init);
      if (resumeKey && urlStr.includes('/api/student/join/') && init?.method?.toUpperCase() === 'POST') {
        resP.then(r => r.clone().json().then(d => {
          if (r.ok && d && d.student_name) {
            try {
              localStorage.setItem(resumeKey, JSON.stringify({
                student_name: d.student_name,
                student_class: d.student_class || '',
                variant: d.variant || '1',
                device_token: d.device_token || '',
              }));
            } catch (_) {}
          }
        }).catch(() => {})).catch(() => {});
      }
      if (resumeKey && urlStr.includes('/api/student/submit') && init?.method?.toUpperCase() === 'POST') {
        resP.then(r => { if (r.ok) { try { localStorage.removeItem(resumeKey); } catch (_) {} } }).catch(() => {});
      }
      return resP;
    };

    if (launchId && resumeKey) {
      (async () => {
        let saved = null;
        try { saved = JSON.parse(localStorage.getItem(resumeKey) || 'null'); } catch (_) {}
        const dev = saved?.device_token || '';
        const q = dev ? ('?device_token=' + encodeURIComponent(dev)) : '';
        try {
          const r = await origExamFetch('/api/student/resume-info/' + encodeURIComponent(launchId) + q, { cache: 'no-store' });
          if (!r.ok) return;
          const info = await r.json();
          if (!info || !info.found) {
            if (saved) clearLocalDrafts(launchId);
            return;
          }
          const card = joinForm?.closest('.card, .login-card, .auth-card') || joinForm?.parentElement;
          if (!card || !card.parentElement || document.getElementById('cf-resume-banner')) return;
          const fmtLeft = (sec) => {
            if (typeof sec !== 'number' || sec < 0) return '';
            const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
            return ` · осталось ${m}:${String(s).padStart(2, '0')}`;
          };
          const banner = document.createElement('div');
          banner.id = 'cf-resume-banner';
          banner.innerHTML =
            '<div class="cf-rb-info">' +
              '<div class="cf-rb-tag"><span class="cf-rb-dot"></span>Незавершённая работа</div>' +
              '<div class="cf-rb-name"></div>' +
              '<div class="cf-rb-meta"></div>' +
            '</div>' +
            '<button type="button" class="cf-rb-btn">Продолжить</button>';
          banner.querySelector('.cf-rb-name').textContent = info.student_name || '';
          banner.querySelector('.cf-rb-meta').textContent =
            (info.student_class || '') + fmtLeft(info.remaining_sec);
          const btn = banner.querySelector('.cf-rb-btn');
          btn.onclick = async () => {
            btn.disabled = true;
            btn.textContent = 'Вход...';
            try {
              const jr = await origExamFetch('/api/student/resume-session/' + encodeURIComponent(launchId), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ device_token: dev || '' }),
              });
              if (jr.ok) {
                const d = await jr.json().catch(() => ({}));
                if (d.attempt_token) {
                  try {
                    sessionStorage.setItem('bagalau_student_token', d.attempt_token);
                    sessionStorage.setItem('bagalau_student_token_' + launchId, d.attempt_token);
                  } catch (_) {}
                }
                location.reload();
                return;
              }
            } catch (_) {}
            btn.disabled = false;
            btn.textContent = 'Продолжить';
          };
          card.style.position = 'relative';
          card.style.overflow = 'visible';
          card.appendChild(banner);
        } catch (_) {}
      })();
    }
  });
})();
</script>'''
exam_html = exam_html.replace('</head>', exam_boost + '\n</head>', 1)

assets = {}
def add_asset(url_path, raw_bytes):
    if url_path == '/generator/static/js/student.js':
        raw_bytes = (
            raw_bytes
            .replace('Зафиксировано переключение окна (Alt+Tab / вкладка)'.encode('utf-8'), 'Ай-яй-яй! Замечено переключение вкладки 👀'.encode('utf-8'))
            .replace('Учителю отправлено уведомление. Зафиксировано переключений окон / Alt+Tab:'.encode('utf-8'), 'Учителю уже отправлено уведомление. Переключений:'.encode('utf-8'))
            .replace('showLiveUpdateToast("Учитель обновил задания и параметры работы");'.encode('utf-8'), 'if(!window.__cfAddTimeAt||Date.now()-window.__cfAddTimeAt>3000)showLiveUpdateToast("Учитель обновил задания и параметры работы");'.encode('utf-8'))
        )
    if url_path == '/static/dashboard.js':
        raw_bytes = raw_bytes.replace(b'https://alasster.github.io', b'https://alasster-site-test.alasster.workers.dev')
    if url_path == '/static/ksp.js':
        raw_bytes = ksp_client(raw_bytes)
    if url_path == '/static/test-generator.js':
        raw_bytes = raw_bytes.replace(b'\r\n', b'\n')
        marker = b'document.addEventListener("DOMContentLoaded", async () => {'
        if raw_bytes.count(marker) == 1:
            raw_bytes = raw_bytes.replace(marker, marker + b'\n  if(document.querySelector("[data-cabinet-section]"))return;')
    assets[url_path] = base64.b64encode(gzip.compress(raw_bytes, mtime=0)).decode()

for html_doc in (dashboard_html, auth_html):
    for p in re.findall(r'(?:src|href)="(/[^"?]+\.(?:css|js))', html_doc):
        if p not in assets:
            try:
                add_asset(p, get(p[1:]))
            except FileNotFoundError:
                pass

# Also bundle generator static assets for /generator/exam/<id>
gen_static = src / 'generator' / 'static'

# Bundle playground/python assets for the in-browser Python compiler iframe
py_dir = src.parent / 'playground' / 'python'
for fname in ('assessment-frame.html', 'assessment-frame.js', 'core.js', 'runner.js', 'runtime.py', 'input-service.js'):
    fpath = py_dir / fname
    if fpath.is_file():
        add_asset('/site/playground/python/' + fname, fpath.read_bytes())
for sub in ('css', 'js', 'vendor'):
    d = gen_static / sub
    if d.is_dir():
        for f in d.rglob('*'):
            if f.is_file() and f.suffix in ('.css', '.js'):
                rel = f.relative_to(gen_static).as_posix()
                add_asset('/generator/static/' + rel, f.read_bytes())

# Bundle JS modules using existing bundle.py
build = (root / 'bundle.py').read_text(encoding='utf-8').split("visit('backend')")[0]
exec(compile(build, 'bundle', 'exec'))
visit('combined')
visit('d1-images')
visit('retry')
visit('password-room')
visit('rooms')

out = ''.join(f"import * as lib_{k} from 'node:{k}'\n" for k in sorted(native))
out += ''.join(modules.values())
out = out.replace('const backend=m_backend\n', 'const backend=m_backend.default\n')

out += 'const DASHBOARD_HTML=' + json.dumps(dashboard_html, ensure_ascii=False) + '\n'
out += 'const AUTH_HTML=' + json.dumps(auth_html, ensure_ascii=False) + '\n'
out += 'const EXAM_HTML=' + json.dumps(exam_html, ensure_ascii=False) + '\n'
out += 'const ASSETS=' + json.dumps(assets, ensure_ascii=False) + '\n'

# Build exact lessons catalog from Личный кабинет/server.py
import sys
sys.path.insert(0, str(src))
import server as cab_server
cab_server._visibility_rows = lambda: {}
catalog_data = cab_server.site_lesson_catalog()
for g in catalog_data:
    for q in g.get('groups', []):
        for l in q.get('lessons', []):
            if isinstance(l.get('href'), str):
                l['href'] = l['href'].replace('https://alasster.github.io/', 'https://alasster-site-test.alasster.workers.dev/')
out += 'const CATALOG=' + json.dumps(catalog_data, ensure_ascii=False) + '\n'

wrapper = r'''
export const PasswordRoom = m_password_room.PasswordRoom
export const LaunchRoom = m_rooms.LaunchRoom

const ALLOWED_ORIGINS = new Set([
  'https://alasster-cabinet-cf.alasster.workers.dev',
  'https://alasster-site-test.alasster.workers.dev',
  'https://alasster.github.io',
])

const HTML_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; img-src 'self' data: blob: https:; connect-src 'self' blob: data: https://alasster-cabinet-cf.alasster.workers.dev https://alasster-site-test.alasster.workers.dev https://cdn.jsdelivr.net; frame-ancestors 'none'; base-uri 'self'"

function withCors(req, res) {
  const origin = req.headers.get('Origin')
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return res
  const out = new Response(res.body, res)
  out.headers.set('Access-Control-Allow-Origin', origin)
  out.headers.set('Access-Control-Allow-Credentials', 'true')
  out.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  out.headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Student-Token,X-Attempt-Token')
  out.headers.append('Vary', 'Origin')
  return out
}

function htmlResp(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': HTML_CSP,
      'X-Frame-Options': 'DENY',
    },
  })
}

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url)
    let p
    try { p = decodeURIComponent(u.pathname) } catch { return new Response(null, { status: 400 }) }

    if (req.method === 'OPTIONS') {
      return withCors(req, new Response(null, { status: 204 }))
    }

    if (p === '/health') {
      try {
        for (const db of [env.CABINET, env.GENERATOR]) {
          const row = await db.prepare('SELECT 1 AS ready').first()
          if (row?.ready !== 1) throw Error()
        }
        return withCors(req, Response.json({ ok: true, mode: 'cloudflare-staging' }, { headers: { 'Cache-Control': 'no-store' } }))
      } catch {
        return withCors(req, Response.json({ ok: false }, { status: 503 }))
      }
    }

    if (req.method === 'GET' && (p.startsWith('/site/') || p.startsWith('/playground/'))) {
      const sitePath = p.startsWith('/site/') ? u.pathname.slice(5) : u.pathname
      const targetUrl = 'https://alasster-site-test.alasster.workers.dev' + sitePath + u.search
      const r = env.SITE ? await env.SITE.fetch(new Request(targetUrl)) : await fetch(targetUrl)
      const h = new Headers(r.headers)
      h.set('Access-Control-Allow-Origin', '*')
      return new Response(r.body, { status: r.status, headers: h })
    }

    if (req.method === 'GET' && Object.hasOwn(ASSETS, p)) {
      const cacheControl = u.searchParams.has('v')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300'
      const contentType = p.endsWith('.css')
        ? 'text/css; charset=utf-8'
        : p.endsWith('.html')
          ? 'text/html; charset=utf-8'
          : p.endsWith('.py')
            ? 'text/plain; charset=utf-8'
            : 'application/javascript; charset=utf-8'
      const stream = new Response(lib_buffer.Buffer.from(ASSETS[p], 'base64')).body.pipeThrough(new DecompressionStream('gzip'))
      return new Response(stream, {
        headers: {
          'Content-Type': contentType,
          'Cache-Control': cacheControl,
        },
      })
    }

    if (p.startsWith('/api/backup')) {
      const user = await m_cabinet.session(req, env.CABINET)
      if (!user) return withCors(req, Response.json({ detail: 'Требуется авторизация' }, { status: 401 }))
      if (!['teacher', 'admin', 'superadmin'].includes(user.role)) return withCors(req, Response.json({ detail: 'Недостаточно прав' }, { status: 403 }))

      await env.CABINET.batch([
        env.CABINET.prepare('CREATE TABLE IF NOT EXISTS cf_backups (filename TEXT PRIMARY KEY, size_bytes INTEGER NOT NULL, created_at TEXT NOT NULL)'),
        env.CABINET.prepare('CREATE TABLE IF NOT EXISTS cf_backup_chunks (filename TEXT NOT NULL, chunk_index INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (filename, chunk_index))'),
      ])

      if (req.method === 'GET' && p === '/api/backup/list') {
        const rows = (await env.CABINET.prepare('SELECT filename, size_bytes, created_at FROM cf_backups ORDER BY created_at DESC').all()).results || []
        return withCors(req, Response.json(rows.map(r => ({
          filename: r.filename,
          size_kb: Math.round((r.size_bytes || 0) / 102.4) / 10,
          created_at: r.created_at,
        })), { headers: { 'Cache-Control': 'no-store' } }))
      }

      if (req.method === 'POST' && p === '/api/backup/create') {
        const body = await req.json().catch(() => ({}))
        const rawName = String(body?.name || body?.custom_name || '').trim()
        const safe = rawName.replace(/[^a-zA-Z0-9а-яА-ЯёЁ_\- ]/g, '').replace(/\s+/g, '_').slice(0, 50)
        const now = new Date()
        const ts = now.toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15)
        const filename = safe ? `bagalau_${ts}_${safe}.json` : `bagalau_backup_${ts}.json`

        const tables = ['teachers', 'tests', 'tasks', 'launches', 'student_attempts', 'student_answers', 'class_rosters', 'launches_registry', 'logic_attempt_tasks', 'logic_material_versions']
        const snap = { created_at: now.toISOString(), tables: {} }
        for (const t of tables) {
          try {
            snap.tables[t] = (await env.GENERATOR.prepare(`SELECT * FROM "${t}"`).all()).results || []
          } catch {
            snap.tables[t] = []
          }
        }
        const jsonStr = JSON.stringify(snap)
        const sizeBytes = new TextEncoder().encode(jsonStr).length
        const CHUNK = 400000
        const ops = [env.CABINET.prepare('INSERT OR REPLACE INTO cf_backups (filename, size_bytes, created_at) VALUES (?, ?, ?)').bind(filename, sizeBytes, now.toISOString())]
        for (let i = 0, idx = 0; i < jsonStr.length; i += CHUNK, idx++) {
          ops.push(env.CABINET.prepare('INSERT OR REPLACE INTO cf_backup_chunks (filename, chunk_index, data) VALUES (?, ?, ?)').bind(filename, idx, jsonStr.slice(i, i + CHUNK)))
        }
        await env.CABINET.batch(ops)
        return withCors(req, Response.json({
          ok: true,
          filename,
          size_kb: Math.round(sizeBytes / 102.4) / 10,
          created_at: now.toISOString(),
        }, { headers: { 'Cache-Control': 'no-store' } }))
      }

      const mFile = p.match(/^\/api\/backup\/([^/]+)$/)
      if (mFile && req.method === 'DELETE') {
        const fname = mFile[1]
        await env.CABINET.batch([
          env.CABINET.prepare('DELETE FROM cf_backup_chunks WHERE filename = ?').bind(fname),
          env.CABINET.prepare('DELETE FROM cf_backups WHERE filename = ?').bind(fname),
        ])
        return withCors(req, Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } }))
      }
      if (mFile && req.method === 'GET') {
        const fname = mFile[1]
        const chunks = (await env.CABINET.prepare('SELECT data FROM cf_backup_chunks WHERE filename = ? ORDER BY chunk_index').bind(fname).all()).results || []
        if (!chunks.length) return withCors(req, Response.json({ detail: 'Копия не найдена' }, { status: 404 }))
        return withCors(req, new Response(chunks.map(c => c.data).join(''), {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': 'attachment; filename="' + fname.replace(/"/g, '') + '"',
            'Cache-Control': 'no-store',
          },
        }))
      }
      return withCors(req, Response.json({ detail: 'Восстановление из JSON-снимка выполняется через D1 Time Travel или администратора' }, { status: 400 }))
    }

    const mResumePost = req.method === 'POST' && p.match(/^\/api\/student\/resume-session\/([^/]+)$/)
    if (mResumePost) {
      const lid = mResumePost[1]
      const body = await req.json().catch(() => ({}))
      const ck = req.headers.get('cookie') || ''
      const tokMatch = ck.match(/(?:^|;\s*)bagalau_student_token=([^;]+)/)
      const devMatch = ck.match(/(?:^|;\s*)bagalau_device_id=([^;]+)/)
      const tok = tokMatch ? tokMatch[1] : ''
      const dev = String(body?.device_token || (devMatch ? devMatch[1] : '')).trim()
      let row = null
      if (tok) {
        row = await env.GENERATOR.prepare(
          "SELECT id, attempt_token, device_token FROM student_attempts WHERE launch_id = ? AND attempt_token = ? AND hidden_from_live = 0 AND status IN ('in_progress','approved','in_waiting','waiting_approval') LIMIT 1"
        ).bind(lid, tok).first()
      }
      if (!row && dev) {
        row = await env.GENERATOR.prepare(
          "SELECT id, attempt_token, device_token FROM student_attempts WHERE launch_id = ? AND device_token = ? AND hidden_from_live = 0 AND status IN ('in_progress','approved','in_waiting','waiting_approval') ORDER BY CASE status WHEN 'in_progress' THEN 0 ELSE 1 END, created_at DESC LIMIT 1"
        ).bind(lid, dev).first()
      }
      if (!row || !row.attempt_token) {
        return withCors(req, Response.json({ ok: false }, { status: 404, headers: { 'Cache-Control': 'no-store' } }))
      }
      const headers = new Headers({ 'Cache-Control': 'no-store' })
      headers.append('Set-Cookie', `bagalau_student_token=${row.attempt_token}; Path=/; HttpOnly; Secure; SameSite=Lax`)
      if (row.device_token) headers.append('Set-Cookie', `bagalau_device_id=${row.device_token}; Path=/; HttpOnly; Secure; SameSite=Lax`)
      return withCors(req, Response.json({ ok: true, attempt_id: row.id, attempt_token: row.attempt_token }, { headers }))
    }

    const mResume = req.method === 'GET' && p.match(/^\/api\/student\/resume-info\/([^/]+)$/)
    if (mResume) {
      const lid = mResume[1]
      const devParam = (u.searchParams.get('device_token') || '').trim()
      const ck = req.headers.get('cookie') || ''
      const tokMatch = ck.match(/(?:^|;\s*)bagalau_student_token=([^;]+)/)
      const devMatch = ck.match(/(?:^|;\s*)bagalau_device_id=([^;]+)/)
      const tok = tokMatch ? tokMatch[1] : ''
      const dev = devParam || (devMatch ? devMatch[1] : '')
      let row = null
      if (tok) {
        row = await env.GENERATOR.prepare(
          "SELECT id, student_name, student_class, variant, status, server_deadline FROM student_attempts WHERE launch_id = ? AND attempt_token = ? AND hidden_from_live = 0 AND status IN ('in_progress','approved','in_waiting','waiting_approval') LIMIT 1"
        ).bind(lid, tok).first()
      }
      if (!row && dev) {
        row = await env.GENERATOR.prepare(
          "SELECT id, student_name, student_class, variant, status, server_deadline FROM student_attempts WHERE launch_id = ? AND device_token = ? AND hidden_from_live = 0 AND status IN ('in_progress','approved','in_waiting','waiting_approval') ORDER BY created_at DESC LIMIT 1"
        ).bind(lid, dev).first()
      }
      if (!row) return withCors(req, Response.json({ found: false }, { headers: { 'Cache-Control': 'no-store' } }))
      let remainingSec = null
      if (row.server_deadline) {
        const dl = Date.parse(row.server_deadline.endsWith('Z') ? row.server_deadline : row.server_deadline + 'Z')
        if (Number.isFinite(dl)) {
          remainingSec = Math.max(0, Math.floor((dl - Date.now()) / 1000))
          if (remainingSec <= 0 && row.status === 'in_progress') {
            return withCors(req, Response.json({ found: false }, { headers: { 'Cache-Control': 'no-store' } }))
          }
        }
      }
      return withCors(req, Response.json({
        found: true,
        student_name: row.student_name,
        student_class: row.student_class,
        variant: row.variant || '1',
        status: row.status,
        remaining_sec: remainingSec,
      }, { headers: { 'Cache-Control': 'no-store' } }))
    }

    if (req.method === 'GET' && p === '/api/site/stream') {
      const siteRoom = m_rooms.distributedRooms(env.ROOMS)('site-live')
      const res = await siteRoom.subscribe(null, { ok: true }, req.signal)
      return withCors(req, res)
    }

    if (req.method === 'GET' && p === '/api/site/sor_embeds') {
      const rows = (await env.CABINET.prepare('SELECT relative_path, launch_id, exam_url, title, updated_at FROM lesson_sor_embeds').all()).results || []
      const embeds = {}
      for (const r of rows) {
        const key = String(r.relative_path || '').replaceAll('\\', '/').replace(/^\/+|\/+$/g, '')
        if (key) embeds[key] = { launch_id: r.launch_id, exam_url: r.exam_url, title: r.title, updated_at: r.updated_at }
      }
      return withCors(req, Response.json({ embeds }, { headers: { 'Cache-Control': 'no-store' } }))
    }

    if (req.method === 'GET' && (p === '/login' || p === '/register' || p === '/reset-password' || p === '/reset')) {
      return htmlResp(AUTH_HTML)
    }

    if (req.method === 'GET' && p.startsWith('/generator/exam/')) {
      return htmlResp(EXAM_HTML)
    }

    if (req.method === 'GET' && p === '/') {
      const user = await m_cabinet.session(req, env.CABINET)
      if (!user) {
        return new Response(null, { status: 302, headers: { Location: '/login', 'Cache-Control': 'no-store' } })
      }
      return htmlResp(DASHBOARD_HTML.replace('<body>', '<body data-user-role="' + (user.role || 'user') + '">'))
    }

    // Forward API and /logout requests to combined backend (using localhost URL for internal gate)
    const fwdHeaders = new Headers(req.headers)
    fwdHeaders.delete('origin')
    const initReq = { method: req.method, headers: fwdHeaders }
    if (req.method !== 'GET' && req.method !== 'HEAD') initReq.body = req.body
    const internalReq = new Request('https://localhost' + u.pathname + u.search, initReq)
    const res = await m_combined.default.fetch(internalReq, {
      LOCAL_FIXTURES: 'yes',
      CABINET: env.CABINET,
      GENERATOR: env.GENERATOR,
      PASSWORDS: env.PASSWORDS,
      ROOMS: env.ROOMS,
      IMAGES: m_d1_images.d1Images(env.CABINET),
      catalog: CATALOG,
      LEGACY_CABINET_ID: '1',
      LEGACY_TEACHER_ID: '1',
    })
    if (res.ok && (p === '/api/teaching-plan' || p === '/api/teaching-plan/slot' || p === '/api/lesson-visibility' || p === '/api/site/embed_sor' || p === '/api/site/remove_sor')) {
      const pub = m_rooms.distributedRooms(env.ROOMS)('site-live').publish('site_update', { path: p, ts: Date.now() }).catch(() => {})
      if (ctx?.waitUntil) ctx.waitUntil(pub)
      else await pub
    }
    const ct = res.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const txt = (await res.text())
        .replaceAll('https://localhost', u.origin)
        .replaceAll('http://localhost', u.origin)
        .replaceAll('https://alasster-cabinet.onrender.com', u.origin)
        .replaceAll('https://cabinet.alasster.site', u.origin)
      return withCors(req, new Response(txt, { status: res.status, headers: res.headers }))
    }
    return withCors(req, res)
  }
}
'''

out += wrapper
target = root / 'cabinet-cf.mjs'
target.write_text(out, encoding='utf-8')
print(f'Built {target.name}: {len(out)} chars, {len(out.encode("utf-8"))} bytes, {len(assets)} assets')
