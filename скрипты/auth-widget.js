/**
 * ALASSTER.SITE — Auth Bridge & Neumorphic Auth Button
 * Links index.html and all lesson pages to Личный кабинет authentication
 */

(function() {
  const PUBLIC_BACKEND_FALLBACK = 'https://alasster-cabinet.onrender.com';

  try {
    fetch('/скрипты/backend-config.json')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d && d.url) window.ALASSTER_CABINET_URL = d.url; })
      .catch(() => {});
  } catch (e) {}

  function getCabinetBaseUrl() {
    if (window.AlassterBackend?.url) return window.AlassterBackend.url;
    // If running on port 8010, same origin
    if (window.location.port === '8010') return '';
    // If local development, points to the cabinet port 8010
    if (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') {
      return 'http://127.0.0.1:8010';
    }
    // If running on HTTPS public domain (e.g. alasster.site)
    if (window.location.protocol === 'https:') {
      // If user provided a custom tunnel endpoint, use it, else cloud tunnel
      return window.ALASSTER_CABINET_URL || PUBLIC_BACKEND_FALLBACK;
    }
    return 'http://127.0.0.1:8010';
  }

  function getStoredUser() {
    try {
      const raw = localStorage.getItem('alasster_auth_user');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setStoredUser(user) {
    try {
      if (user) {
        localStorage.setItem('alasster_auth_user', JSON.stringify(user));
        localStorage.setItem('alasster_logged_in', '1');
      } else {
        localStorage.removeItem('alasster_auth_user');
        localStorage.removeItem('alasster_logged_in');
      }
    } catch (e) {}
  }

  function decodeUserPayload(b64) {
    if (!b64) return null;
    const cleanB64 = String(b64).trim().replace(/\s+/g, '+');
    const normalized = cleanB64.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '==='.slice((normalized.length + 3) % 4);

    // Format 1: btoa(encodeURIComponent(JSON.stringify(user)))
    try {
      return JSON.parse(decodeURIComponent(atob(padded)));
    } catch (_) {}

    // Format 2: utf-8 base64
    try {
      return JSON.parse(decodeURIComponent(escape(atob(padded))));
    } catch (_) {}

    // Format 3: raw json in base64 (Python ensure_ascii=True)
    try {
      return JSON.parse(atob(padded));
    } catch (_) {}

    // Format 4: direct unpadded decode
    try {
      return JSON.parse(decodeURIComponent(atob(cleanB64)));
    } catch (_) {}

    return null;
  }

  // Parse returning user from redirect query parameter or hash
  function checkUrlUserPayload() {
    try {
      let b64 = null;
      let cleanUrl = null;

      // 1. Search in standard query string (?alasster_user=...)
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.has('alasster_user')) {
        b64 = urlParams.get('alasster_user');
        urlParams.delete('alasster_user');
        const cleanSearch = urlParams.toString();
        cleanUrl = window.location.pathname + (cleanSearch ? '?' + cleanSearch : '') + window.location.hash;
      }

      // 2. Defensive: Search in hash fragment if # was placed before query string (#1?alasster_user=...)
      if (!b64 && window.location.hash) {
        const hash = window.location.hash;
        const qIdx = hash.indexOf('?');
        if (qIdx !== -1) {
          const hashParams = new URLSearchParams(hash.slice(qIdx + 1));
          if (hashParams.has('alasster_user')) {
            b64 = hashParams.get('alasster_user');
            hashParams.delete('alasster_user');
            const cleanHashParams = hashParams.toString();
            const cleanHash = hash.slice(0, qIdx) + (cleanHashParams ? '?' + cleanHashParams : '');
            cleanUrl = window.location.pathname + window.location.search + cleanHash;
          }
        }
      }

      if (b64) {
        const user = decodeUserPayload(b64);
        if (user && (user.username || user.display_name || user.id)) {
          setStoredUser(user);
        }
        if (cleanUrl) {
          try {
            window.history.replaceState({}, '', cleanUrl);
          } catch (_) {}
        }
      }
    } catch (e) {}
  }

  async function checkServerSession() {
    const base = getCabinetBaseUrl();
    try {
      const isCrossOrigin = Boolean(base && new URL(base, location.href).origin !== location.origin);
      if (isCrossOrigin) return getStoredUser();
    } catch (_) {
      return getStoredUser();
    }
    if (window.AlassterBackend && !(await window.AlassterBackend.ready)) return getStoredUser();
    try {
      const res = await fetch(`${base}/api/me`, {
        method: 'GET',
        credentials: 'include',
        headers: { 'Accept': 'application/json' }
      });
      if (res.ok) {
        const user = await res.json();
        setStoredUser(user);
        return user;
      } else if (res.status === 401) {
        setStoredUser(null);
        return null;
      }
    } catch (e) {
      // Offline / server not reachable: rely on localStorage
    }
    return getStoredUser();
  }

  async function performLogout() {
    const base = getCabinetBaseUrl();
    setStoredUser(null);
    renderAuthButton(null);
    try {
      const isCrossOrigin = Boolean(base && new URL(base, location.href).origin !== location.origin);
      if (isCrossOrigin) {
        location.assign(`${base}/logout?return_to=${encodeURIComponent(location.href)}`);
        return;
      }
    } catch (_) {}
    try {
      await fetch(`${base}/api/logout`, {
        method: 'POST',
        credentials: 'include'
      });
    } catch (e) {}
  }

  function getPythonPlaygroundUrl() {
    try {
      const script = document.querySelector('script[src*="скрипты/"], script[src*="%D1%81%D0%BA%D1%80%D0%B8%D0%BF%D1%82%D1%8B/"]');
      if (script && script.src) return new URL('../playground/python/', script.src).href;
    } catch (_) {}
    return new URL('/playground/python/', window.location.origin).href;
  }

  function renderAuthButton(user) {
    const container = document.getElementById('auth-nav-container');
    if (!container) return;

    const base = getCabinetBaseUrl();
    const currentUrl = window.location.origin + window.location.pathname + window.location.search;
    const loginUrl = `${base}/login?return_to=${encodeURIComponent(currentUrl)}`;
    const cabinetUrl = `${base}/`;
    const playgroundUrl = getPythonPlaygroundUrl();

    if (user) {
      let displayName = user.display_name;
      if (!displayName && (user.first_name || user.last_name)) {
        displayName = `${user.first_name || ''} ${user.last_name || ''}`.trim();
      }
      if (!displayName) displayName = user.username || 'Пользователь';

      let roleLabel = 'УЧЕНИК';
      if (user.role === 'superadmin') {
        roleLabel = 'СУПЕР-АДМИН';
      } else if (user.role === 'admin') {
        roleLabel = 'АДМИНИСТРАТОР';
      } else if (user.role === 'teacher') {
        roleLabel = 'УЧИТЕЛЬ';
      } else if (user.role === 'user') {
        roleLabel = 'УЧЕНИК';
      }

      const initials = getUserInitials(user, displayName);

      container.innerHTML = `
        <div class="neu-auth-wrapper">
          <button type="button" class="neu-auth-btn is-logged" id="neu-auth-trigger" aria-haspopup="true" aria-expanded="false" aria-label="Профиль: ${escapeHtml(displayName)}" title="Профиль: ${escapeHtml(displayName)}">
            <span class="neu-auth-avatar neu-auth-initials" aria-hidden="true">${escapeHtml(initials)}</span>
          </button>
          <div class="neu-auth-dropdown" id="neu-auth-dropdown">
            <div class="neu-auth-dropdown-header">
              <div class="neu-auth-dropdown-name">${escapeHtml(displayName)}</div>
              <div class="neu-auth-dropdown-role">${roleLabel}</div>
            </div>
            <a href="${cabinetUrl}" class="neu-auth-dropdown-item">
              <i class="fa-solid fa-user"></i>
              <span>Личный кабинет</span>
            </a>
            <a href="${playgroundUrl}" target="_blank" rel="noopener noreferrer" class="neu-auth-dropdown-item">
              <svg class="neu-auth-py-icon" width="16" height="16" viewBox="0 0 448 512" fill="currentColor" aria-hidden="true" style="flex-shrink:0;width:16px;height:16px;opacity:.85"><path d="M439.8 200.5c-7.7-30.9-22.3-54.2-53.4-54.2h-40.1v47.4c0 36.8-31.2 67.8-66.8 67.8H172.7c-29.2 0-53.4 25-53.4 54.3v101.8c0 29 25.2 46 53.4 54.3 33.8 9.9 66.3 11.7 106.8 0 26.9-7.8 53.4-23.5 53.4-54.3v-40.7H226.2v-13.6h160.2c31.1 0 42.6-21.7 53.4-54.2 11.2-33.5 10.7-65.7 0-108.6zM286.2 404c11.1 0 20.1 9.1 20.1 20.3 0 11.3-9 20.4-20.1 20.4-11 0-20.1-9.2-20.1-20.4 .1-11.3 9.1-20.3 20.1-20.3zM167.8 248.1h106.8c29.7 0 53.4-24.5 53.4-54.3V91.9c0-29-24.4-50.7-53.4-55.6-35.8-5.9-74.7-5.6-106.8 .1-45.2 8-53.4 24.7-53.4 55.6v40.7h106.9v13.6h-147c-31.1 0-58.3 18.7-66.8 54.2-9.8 40.7-10.2 66.1 0 108.6 7.6 31.6 25.7 54.2 56.8 54.2H101v-48.8c0-35.3 30.5-66.4 66.8-66.4zm-6.7-142.6c-11.1 0-20.1-9.1-20.1-20.3 .1-11.3 9-20.4 20.1-20.4 11 0 20.1 9.2 20.1 20.4s-9 20.3-20.1 20.3z"/></svg>
              <span>Онлайн Python</span><span role="button" tabindex="0" class="neu-auth-pip-btn" data-open-py-pip title="Открыть поверх всех окон (PiP)" aria-label="Открыть Онлайн Python поверх всех окон" style="margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;opacity:.72;transition:opacity .15s,background .15s" onmouseenter="this.style.opacity='1';this.style.background='rgba(107,92,206,.14)'" onmouseleave="this.style.opacity='.72';this.style.background='transparent'"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><rect x="12" y="10.5" width="7.5" height="5.5" rx="1" fill="currentColor" stroke="none"/></svg></span>
            </a>
            <div class="neu-auth-dropdown-divider"></div>
            <button type="button" class="neu-auth-dropdown-item neu-auth-logout-btn" id="neu-logout-btn">
              <i class="fa-solid fa-arrow-right-from-bracket"></i>
              <span>Выйти из аккаунта</span>
            </button>
          </div>
        </div>
      `;

      const trigger = document.getElementById('neu-auth-trigger');
      const dropdown = document.getElementById('neu-auth-dropdown');
      const logoutBtn = document.getElementById('neu-logout-btn');

      if (trigger && dropdown) {
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = dropdown.classList.contains('is-open');
          dropdown.classList.toggle('is-open', !isOpen);
          trigger.setAttribute('aria-expanded', String(!isOpen));
        });
      }

      if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          logoutBtn.disabled = true;
          logoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span>Выход...</span>';
          await performLogout();
        });
      }
    } else {
      container.innerHTML = `
        <div class="neu-auth-wrapper">
          <button type="button" class="neu-auth-btn" id="neu-auth-trigger" aria-haspopup="true" aria-expanded="false" aria-label="Меню входа и компилятора" title="Войти или открыть Онлайн Python">
            <span class="neu-auth-avatar neu-auth-login-mark" aria-hidden="true"><i class="fa-solid fa-user"></i></span>
          </button>
          <div class="neu-auth-dropdown" id="neu-auth-dropdown">
            <a href="${loginUrl}" class="neu-auth-dropdown-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;width:16px;height:16px;opacity:.85"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
              <span>Войти</span>
            </a>
            <a href="${playgroundUrl}" target="_blank" rel="noopener noreferrer" class="neu-auth-dropdown-item">
              <svg class="neu-auth-py-icon" width="16" height="16" viewBox="0 0 448 512" fill="currentColor" aria-hidden="true" style="flex-shrink:0;width:16px;height:16px;opacity:.85"><path d="M439.8 200.5c-7.7-30.9-22.3-54.2-53.4-54.2h-40.1v47.4c0 36.8-31.2 67.8-66.8 67.8H172.7c-29.2 0-53.4 25-53.4 54.3v101.8c0 29 25.2 46 53.4 54.3 33.8 9.9 66.3 11.7 106.8 0 26.9-7.8 53.4-23.5 53.4-54.3v-40.7H226.2v-13.6h160.2c31.1 0 42.6-21.7 53.4-54.2 11.2-33.5 10.7-65.7 0-108.6zM286.2 404c11.1 0 20.1 9.1 20.1 20.3 0 11.3-9 20.4-20.1 20.4-11 0-20.1-9.2-20.1-20.4 .1-11.3 9.1-20.3 20.1-20.3zM167.8 248.1h106.8c29.7 0 53.4-24.5 53.4-54.3V91.9c0-29-24.4-50.7-53.4-55.6-35.8-5.9-74.7-5.6-106.8 .1-45.2 8-53.4 24.7-53.4 55.6v40.7h106.9v13.6h-147c-31.1 0-58.3 18.7-66.8 54.2-9.8 40.7-10.2 66.1 0 108.6 7.6 31.6 25.7 54.2 56.8 54.2H101v-48.8c0-35.3 30.5-66.4 66.8-66.4zm-6.7-142.6c-11.1 0-20.1-9.1-20.1-20.3 .1-11.3 9-20.4 20.1-20.4 11 0 20.1 9.2 20.1 20.4s-9 20.3-20.1 20.3z"/></svg>
              <span>Онлайн Python</span><span role="button" tabindex="0" class="neu-auth-pip-btn" data-open-py-pip title="Открыть поверх всех окон (PiP)" aria-label="Открыть Онлайн Python поверх всех окон" style="margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;opacity:.72;transition:opacity .15s,background .15s" onmouseenter="this.style.opacity='1';this.style.background='rgba(107,92,206,.14)'" onmouseleave="this.style.opacity='.72';this.style.background='transparent'"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2"/><rect x="12" y="10.5" width="7.5" height="5.5" rx="1" fill="currentColor" stroke="none"/></svg></span>
            </a>
          </div>
        </div>
      `;

      const trigger = document.getElementById('neu-auth-trigger');
      const dropdown = document.getElementById('neu-auth-dropdown');
      if (trigger && dropdown) {
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = dropdown.classList.contains('is-open');
          dropdown.classList.toggle('is-open', !isOpen);
          trigger.setAttribute('aria-expanded', String(!isOpen));
        });
      }
    }
  }

  function getUserInitials(user, name) {
    if (user && user.first_name && user.last_name) {
      const f = String(user.first_name).trim();
      const l = String(user.last_name).trim();
      if (f && l) return (f[0] + l[0]).toUpperCase();
    }
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase();
    if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase();
    if (parts.length === 1 && parts[0].length === 1) return parts[0].toUpperCase();
    return '??';
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Close dropdown on outside click or Escape
  document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('neu-auth-dropdown');
    const trigger = document.getElementById('neu-auth-trigger');
    if (dropdown && dropdown.classList.contains('is-open')) {
      if (!dropdown.contains(e.target) && !trigger?.contains(e.target)) {
        dropdown.classList.remove('is-open');
        trigger?.setAttribute('aria-expanded', 'false');
      }
    }
  });

  
  document.addEventListener('click', async (e) => {
    const pipBtn = e.target.closest && e.target.closest('[data-open-py-pip]');
    if (!pipBtn) return;
    e.preventDefault();
    e.stopPropagation();
    const link = pipBtn.closest('a');
    const baseHref = (link && link.href) || new URL('/playground/python/', window.location.origin).href;
    const pipUrl = new URL('index.html?pip=1', baseHref).href;
    const dropdown = document.getElementById('neu-auth-dropdown');
    const trigger = document.getElementById('neu-auth-trigger');
    if (dropdown) dropdown.classList.remove('is-open');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    if ('documentPictureInPicture' in window) {
      try {
        const pip = await window.documentPictureInPicture.requestWindow({ width: 560, height: 680 });
        pip.document.title = 'Python мастерская';
        const st = pip.document.createElement('style');
        st.textContent = 'html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#e9ecf4}iframe{width:100%;height:100%;border:0;display:block}';
        pip.document.head.append(st);
        const frame = pip.document.createElement('iframe');
        frame.src = pipUrl;
        frame.allow = 'autoplay; fullscreen; clipboard-read; clipboard-write';
        frame.allowFullscreen = true;
        pip.document.body.append(frame);
        return;
      } catch (_) {}
    }
    window.open(pipUrl, 'python-studio-pip', 'popup,width=560,height=680');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const dropdown = document.getElementById('neu-auth-dropdown');
      const trigger = document.getElementById('neu-auth-trigger');
      if (dropdown && dropdown.classList.contains('is-open')) {
        dropdown.classList.remove('is-open');
        trigger?.setAttribute('aria-expanded', 'false');
        trigger?.focus();
      }
    }
  });

  function ensureAuthContainer() {
    let authContainer = document.getElementById('auth-nav-container');
    const navbar = document.querySelector('.navbar');
    const container = navbar?.closest('.container');
    if (!container || !navbar) return;

    container.classList.add('nav-header-bar');

    if (!authContainer) {
      authContainer = document.createElement('div');
      authContainer.id = 'auth-nav-container';
      authContainer.className = 'nav-auth-external';
      navbar.after(authContainer);
    } else if (navbar.contains(authContainer)) {
      authContainer.className = 'nav-auth-external';
      navbar.after(authContainer);
    }
  }

  // Immediately parse user payload on script load
  checkUrlUserPayload();

  // Cross-tab synchronization
  window.addEventListener('storage', (e) => {
    if (e.key === 'alasster_auth_user' || e.key === 'alasster_logged_in') {
      renderAuthButton(getStoredUser());
    }
  });

  // Initialize
  async function initAuthWidget() {
    if (window.AlassterBackend) await window.AlassterBackend.configReady;
    ensureAuthContainer();
    checkUrlUserPayload();
    // Render immediate optimistic state from localStorage
    const localUser = getStoredUser();
    renderAuthButton(localUser);

    // Validate with server session asynchronously
    const serverUser = await checkServerSession();
    if (JSON.stringify(serverUser) !== JSON.stringify(localUser)) {
      renderAuthButton(serverUser);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuthWidget);
  } else {
    initAuthWidget();
  }

  window.AlassterAuth = {
    render: renderAuthButton,
    logout: performLogout,
    getUser: getStoredUser
  };
})();
