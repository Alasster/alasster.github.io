export const GAME_EXAMPLE = `# Управление: стрелки. Закрытие — крестик игрового окна.
import asyncio
import pygame

pygame.init()
screen = pygame.display.set_mode((640, 400))
pygame.display.set_caption("Моя первая игра")
clock = pygame.time.Clock()
font = pygame.font.Font(None, 28)

async def main():
    x, y = 320, 200
    running = True
    while running:
        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
        keys = pygame.key.get_pressed()
        x += (keys[pygame.K_RIGHT] - keys[pygame.K_LEFT]) * 4
        y += (keys[pygame.K_DOWN] - keys[pygame.K_UP]) * 4
        x = max(20, min(620, x))
        y = max(20, min(380, y))
        screen.fill((24, 32, 55))
        pygame.draw.circle(screen, (151, 135, 255), (x, y), 20)
        screen.blit(font.render("Arrow keys to move", True, (230, 235, 255)), (20, 20))
        pygame.display.flip()
        clock.tick(60)
        await asyncio.sleep(0)
    pygame.quit()

asyncio.run(main())
`;

let warmShell = null;
function createShell(token) {
  const container = document.createElement('section');
  container.className = 'game-dialog';
  container.setAttribute('role', 'dialog');
  container.setAttribute('aria-modal', 'false');
  container.setAttribute('aria-busy', 'true');
  const bar = document.createElement('div');
  bar.className = 'game-bar';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'game-bar-title';
  const iconImg = document.createElement('img');
  iconImg.className = 'game-bar-icon';
  iconImg.alt = '';
  iconImg.hidden = true;
  const title = document.createElement('strong');
  title.textContent = 'Pygame';
  titleWrap.append(iconImg, title);
  const actions = document.createElement('div'), pipBtn = document.createElement('button'), full = document.createElement('button'), minimize = document.createElement('button'), close = document.createElement('button');
  const control = (element, label, shape) => { element.type = 'button'; element.className = 'game-window-control'; element.title = label; element.setAttribute('aria-label', label); element.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + shape + '</svg>'; };
  control(pipBtn, 'Поверх всех окон (PiP)', '<rect x="3" y="4" width="18" height="14" rx="2"/><rect x="12" y="11" width="8" height="6" rx="1" fill="currentColor" stroke="none"/>');
  if (!('documentPictureInPicture' in window)) pipBtn.hidden = true;
  control(minimize, 'Свернуть', '<path d="M6 12h12"/>');
  control(full, 'На весь экран', '<rect x="5" y="5" width="14" height="14" rx="2"/>');
  control(close, 'Остановить и закрыть', '<path d="m7 7 10 10M17 7 7 17"/>');
  close.classList.add('game-close');
  actions.append(pipBtn, minimize, full, close);
  bar.append(titleWrap, actions);
  const iframe = document.createElement('iframe');
  iframe.sandbox = 'allow-scripts';
  iframe.allow = 'autoplay; fullscreen';
  iframe.allowFullscreen = true;
  iframe.src = token ? ('./game.html?token=' + token) : './game.html?warm=1';
  const resizeHandle = document.createElement('div');
  resizeHandle.className = 'game-resize-handle';
  resizeHandle.title = 'Изменить размер (с сохранением пропорций)';
  resizeHandle.setAttribute('aria-hidden', 'true');
  container.append(bar, iframe, resizeHandle);
  const shell = { container, bar, title, iconImg, pipBtn, full, minimize, close, iframe, resizeHandle, loaded: false };
  iframe.addEventListener('load', () => {
    shell.loaded = true;
    try { iframe.contentWindow.postMessage({ type: 'set-theme', theme: document.documentElement.dataset.theme || 'light' }, '*'); } catch (_) {}
  });
  document.body.append(container);
  return shell;
}

export function prewarmGame() {
  if (warmShell) return;
  warmShell = createShell('');
  warmShell.container.classList.add('is-prewarm');
  warmShell.container.setAttribute('aria-hidden', 'true');
}

export function launchGame(payload, onmessage, onclose) {
  const shell = warmShell || createShell(payload.token);
  warmShell = null;
  const { container, bar, title, iconImg, pipBtn, full, minimize, close, iframe, resizeHandle } = shell;
  container.classList.remove('is-prewarm');
  container.removeAttribute('aria-hidden');
  container.hidden = false;
  container.setAttribute('aria-label', 'Игра ' + payload.filename);
  title.title = payload.filename;
  iframe.title = 'Pygame — ' + payload.filename;
  const dock = document.createElement('div');
  dock.className = 'game-minimized-pill';
  dock.hidden = true;
  const dockIcon = document.createElement('img');
  dockIcon.className = 'game-bar-icon';
  dockIcon.alt = '';
  dockIcon.hidden = true;
  const dockRestore = document.createElement('button');
  dockRestore.type = 'button';
  dockRestore.className = 'game-dock-restore';
  dockRestore.textContent = '▶ Pygame · ' + payload.filename;
  dockRestore.title = 'Развернуть окно игры';
  const dockClose = document.createElement('button');
  dockClose.type = 'button';
  dockClose.className = 'game-dock-close';
  dockClose.textContent = '×';
  dockClose.title = 'Остановить и закрыть';
  dockClose.setAttribute('aria-label', 'Остановить и закрыть');
  dock.append(dockIcon, dockRestore, dockClose);
  const runBtn = document.getElementById('runStopBtn');
  if (runBtn && runBtn.parentElement) runBtn.parentElement.insertBefore(dock, runBtn);
  else document.body.append(dock);
  const restoreWindow = () => { if (!destroyed) { container.hidden = false; dock.hidden = true; } };
  dockRestore.onclick = restoreWindow;
  dockClose.onclick = onclose;
  const padX = 26, padY = 64;
  let aspect = 0;
  let drag = null;
  bar.onpointerdown = e => {
    if (e.target.closest('button') || document.fullscreenElement === container) return;
    const r = container.getBoundingClientRect();
    container.style.transform = 'none';
    container.style.margin = '0';
    container.style.position = 'fixed';
    container.style.left = r.left + 'px';
    container.style.top = r.top + 'px';
    iframe.style.pointerEvents = 'none';
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    bar.setPointerCapture(e.pointerId);
  };
  bar.onpointermove = e => {
    if (!drag) return;
    const maxL = Math.max(0, window.innerWidth - 120);
    const maxT = Math.max(0, window.innerHeight - 48);
    container.style.left = Math.max(0, Math.min(maxL, e.clientX - drag.dx)) + 'px';
    container.style.top = Math.max(0, Math.min(maxT, e.clientY - drag.dy)) + 'px';
  };
  bar.onpointerup = bar.onpointercancel = () => { drag = null; iframe.style.pointerEvents = ''; };

  let resizing = null;
  resizeHandle.onpointerdown = e => {
    if (document.fullscreenElement === container) return;
    e.stopPropagation();
    const r = container.getBoundingClientRect();
    container.style.transform = 'none';
    container.style.margin = '0';
    container.style.position = 'fixed';
    container.style.left = r.left + 'px';
    container.style.top = r.top + 'px';
    const curRatio = aspect || Math.max(0.2, (r.width - padX) / Math.max(80, r.height - padY));
    iframe.style.pointerEvents = 'none';
    resizing = { startX: e.clientX, startW: r.width - padX, left: r.left, top: r.top, ratio: curRatio };
    resizeHandle.setPointerCapture(e.pointerId);
  };
  resizeHandle.onpointermove = e => {
    if (!resizing) return;
    const maxW = Math.max(180, window.innerWidth - resizing.left - 16 - padX);
    const maxH = Math.max(120, window.innerHeight - resizing.top - 16 - padY);
    const maxByH = maxH * resizing.ratio;
    const contentW = Math.max(180, Math.min(maxW, maxByH, resizing.startW + (e.clientX - resizing.startX)));
    const contentH = contentW / resizing.ratio;
    container.style.width = Math.round(contentW + padX) + 'px';
    container.style.height = Math.round(contentH + padY) + 'px';
  };
  resizeHandle.onpointerup = resizeHandle.onpointercancel = () => { resizing = null; iframe.style.pointerEvents = ''; };

  let pipWin = null, pipChannel = null;
  let lastW = 640, lastH = 400;
  const channel = new MessageChannel();
  let destroyed = false;
  const fitSize = (w, h) => {
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 1 || h <= 1 || document.fullscreenElement === container) return;
    lastW = w; lastH = h;
    aspect = w / h;
    const maxW = Math.max(240, window.innerWidth - 48 - padX);
    const maxH = Math.max(180, window.innerHeight - 60 - padY);
    const scale = Math.min(1, maxW / w, maxH / h);
    container.style.width = Math.round(w * scale + padX) + 'px';
    container.style.height = Math.round(h * scale + padY) + 'px';
  };
  const handlePortMessage = event => {
    if (!destroyed) {
      if (event.data?.type === 'caption') {
        const nextTitle = (event.data.title || '').trim() || 'Pygame';
        title.textContent = nextTitle;
        title.title = nextTitle;
        container.setAttribute('aria-label', nextTitle);
        dockRestore.textContent = (dockIcon.hidden ? '▶ ' : '') + nextTitle;
        if (pipWin && !pipWin.closed) pipWin.document.title = nextTitle;
      }
      if (event.data?.type === 'icon' && typeof event.data.src === 'string' && event.data.src.startsWith('data:image/png;base64,')) {
        iconImg.src = event.data.src;
        iconImg.hidden = false;
        dockIcon.src = event.data.src;
        dockIcon.hidden = false;
        dockRestore.textContent = title.textContent || payload.filename;
        if (pipWin && !pipWin.closed) {
          let link = pipWin.document.querySelector('link[rel="icon"]');
          if (!link) { link = pipWin.document.createElement('link'); link.rel = 'icon'; pipWin.document.head.append(link); }
          link.href = event.data.src;
        }
      }
      if (event.data?.type === 'canvas-size' || event.data?.type === 'canvas-ready') fitSize(event.data.width, event.data.height);
      if (event.data?.type === 'canvas-ready') container.setAttribute('aria-busy', 'false');
      onmessage(event.data);
    }
  };
  channel.port1.onmessage = handlePortMessage;
  pipBtn.onclick = async () => {
    if (!('documentPictureInPicture' in window) || destroyed || pipWin) return;
    try {
      const r = container.getBoundingClientRect();
      const w = Math.max(240, Math.round(lastW || (r.width - padX)));
      const h = Math.max(180, Math.round(lastH || (r.height - padY)));
      pipWin = await window.documentPictureInPicture.requestWindow({ width: w, height: h });
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#e9ecf4';
      pipWin.document.title = title.textContent || 'Pygame';
      const style = pipWin.document.createElement('style');
      style.textContent = `html,body{margin:0;width:100%;height:100%;overflow:hidden;background:${bg}}iframe{width:100%;height:100%;border:0;display:block}`;
      pipWin.document.head.append(style);
      if (!iconImg.hidden && iconImg.src) {
        const link = pipWin.document.createElement('link');
        link.rel = 'icon';
        link.href = iconImg.src;
        pipWin.document.head.append(link);
      }
      // Stop in-page instance and launch cleanly inside the always-on-top OS PiP window
      channel.port1.close();
      iframe.src = 'about:blank';
      container.hidden = true;
      dock.hidden = true;
      const pipIframe = pipWin.document.createElement('iframe');
      pipIframe.sandbox = 'allow-scripts';
      pipIframe.allow = 'autoplay; fullscreen';
      pipIframe.allowFullscreen = true;
      pipIframe.src = new URL('./game.html?token=' + payload.token, location.href).href;
      pipWin.document.body.append(pipIframe);
      pipChannel = new MessageChannel();
      pipChannel.port1.onmessage = handlePortMessage;
      pipIframe.addEventListener('load', () => {
        if (!destroyed && pipWin && !pipWin.closed) {
          pipIframe.contentWindow.postMessage({ type: 'start-game', theme: document.documentElement.dataset.theme || 'light', ...payload }, '*', [pipChannel.port2]);
        }
      }, { once: true });
      pipWin.addEventListener('pagehide', () => { if (!destroyed) onclose(); }, { once: true });
    } catch (_) {
      pipWin = null;
    }
  };
  const start = () => { if (!destroyed) iframe.contentWindow.postMessage({ type: 'start-game', theme: document.documentElement.dataset.theme || 'light', ...payload }, '*', [channel.port2]); };
  if (shell.loaded) start();
  else iframe.addEventListener('load', start, { once: true });
  close.onclick = onclose;
  minimize.onclick = async () => {
    if (document.fullscreenElement === container) { try { await document.exitFullscreen(); } catch (_) {} }
    container.hidden = true;
    dock.hidden = false;
  };
  const updateFullscreen = () => { const label = document.fullscreenElement === container ? 'Выйти из полного экрана' : 'На весь экран'; full.title = label; full.setAttribute('aria-label', label); full.setAttribute('aria-pressed', String(document.fullscreenElement === container)); };
  document.addEventListener('fullscreenchange', updateFullscreen);
  full.onclick = () => { const change = document.fullscreenElement === container ? document.exitFullscreen?.() : container.requestFullscreen?.(); change?.catch(() => {}); };
  return {
    show() { restoreWindow(); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      document.removeEventListener('fullscreenchange', updateFullscreen);
      channel.port1.close();
      pipChannel?.port1.close();
      if (pipWin && !pipWin.closed) { try { pipWin.close(); } catch (_) {} }
      pipWin = null;
      iframe.src = 'about:blank';
      dock.remove();
      container.remove();
      setTimeout(prewarmGame, 150);
    }
  };
}
