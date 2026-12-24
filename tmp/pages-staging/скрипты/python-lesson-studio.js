/* Same-origin bridge: lesson drafts stay in PythonProgress, execution stays in the studio. */
(() => {
  let frame, pipFrame, pipWindow, lesson, proxy, connected, unsubscribe, trackedProject;
  let sending = false, pendingRun = false;
  const expectedOwner = () => window.PythonProgress?.owner() || 'guest';
  const currentFrame = () => pipFrame || frame;
  const isMobile = () => matchMedia('(max-width: 900px), (hover: none) and (pointer: coarse)').matches;
  const api = () => connected?.PythonStudio;
  function showEditor() {
    if (innerWidth <= 820) document.getElementById('rightPanel').scrollIntoView({block:'start', behavior:'smooth'});
  }
  function sync() {
    const studio = api();
    if (!studio || studio.owner !== expectedOwner()) return;
    sending = true;
    try {
      trackedProject = studio.setLessonCode(lesson.num, proxy.value, lesson.num === 15 ? vfsFiles : {});
      if (pendingRun) { pendingRun = false; studio.run(); }
      document.getElementById('lessonStudioError')?.remove();
    } catch (error) {
      let message = document.getElementById('lessonStudioError');
      if (!message) {
        message = document.createElement('p'); message.id = 'lessonStudioError'; message.setAttribute('role', 'alert');
        document.querySelector('.lesson-studio-progress').append(message);
      }
      message.textContent = 'Не удалось открыть код в мастерской. Черновик сохранён в уроке. ' + error.message;
    } finally { sending = false; }
  }
  function connect(child) {
    if (child !== currentFrame()?.contentWindow || !child.PythonStudio) return;
    child.document.body.classList.toggle('is-embedded-desktop', !isMobile());
    unsubscribe?.(); connected = child;
    unsubscribe = child.PythonStudio.subscribe(snapshot => {
      if (sending || child !== currentFrame()?.contentWindow || snapshot.owner !== expectedOwner()) return;
      if (snapshot.owner !== connected.lessonOwner) {
        connected.lessonOwner = snapshot.owner; sync(); return;
      }
      if (snapshot.project !== trackedProject) {
        window.PythonProgress?.detach(); trackedProject = snapshot.project;
      }
      proxy.value = snapshot.code;
      window.PythonProgress?.edit(snapshot.code);
    });
    child.lessonOwner = child.PythonStudio.owner;
    sync();
  }
  function makeFrame() {
    const item = document.createElement('iframe');
    item.className = 'lesson-studio-frame';
    item.title = 'Python мастерская';
    item.allow = 'autoplay; fullscreen; clipboard-read; clipboard-write';
    item.allowFullscreen = true;
    item.addEventListener('load', () => {
      if (item.contentWindow.PythonStudio?.ready) connect(item.contentWindow);
    });
    return item;
  }
  async function openPip() {
    if (pipWindow && !pipWindow.closed) { pipWindow.focus(); return; }
    const pip = window.documentPictureInPicture
      ? await window.documentPictureInPicture.requestWindow({width:620,height:740})
      : window.open('', 'python-lesson-studio', 'popup,width=620,height=740');
    if (!pip) throw Error('Всплывающее окно заблокировано');
    api()?.pause();
    pipWindow = pip;
    pip.document.title = 'Python мастерская';
    pip.PythonLessonStudio = window.PythonLessonStudio;
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key?.startsWith('python-studio-')) pip.sessionStorage.setItem(key, sessionStorage.getItem(key));
    }
    const style = pip.document.createElement('style');
    style.textContent = 'html,body{margin:0;width:100%;height:100%;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}';
    pip.document.head.append(style);
    pipFrame = makeFrame();
    pipFrame.src = frame.src + '&pip=1';
    frame.inert = true;
    const returnButton = document.createElement('button');
    returnButton.type = 'button'; returnButton.className = 'lesson-studio-return';
    returnButton.textContent = 'Вернуть мастерскую в урок';
    returnButton.onclick = () => pip.close();
    document.querySelector('.lesson-studio-progress').append(returnButton);
    pip.document.body.append(pipFrame);
    pip.addEventListener('pagehide', () => {
      try { api()?.flush(); } catch (_) {}
      try {
        for (let i = 0; i < pip.sessionStorage.length; i++) {
          const key = pip.sessionStorage.key(i);
          if (key?.startsWith('python-studio-')) sessionStorage.setItem(key, pip.sessionStorage.getItem(key));
        }
      } catch (_) {}
      unsubscribe?.(); unsubscribe = null;
      pipFrame = null; pipWindow = null; connected = null;
      frame.inert = false;
      returnButton.remove();
      // Reload data without unloading the stale, paused workspace over the PiP copy.
      frame.contentWindow.PythonStudio.resume().then(() => connect(frame.contentWindow));
    }, {once:true});
  }
  window.PythonLessonStudio = {
    init(currentLesson) {
      lesson = currentLesson;
      const panel = document.getElementById('rightPanel');
      proxy = document.createElement('textarea'); proxy.id = 'codeEditor'; proxy.hidden = true;
      proxy.value = window.PythonProgress?.lessonDraft() ?? lesson.starter;
      const progress = document.createElement('div'); progress.className = 'compiler-wrap lesson-studio-progress';
      frame = makeFrame();
      frame.src = new URL('../playground/python/?embedded=1&lesson=' + lesson.num, location.href).href;
      panel.classList.add('has-python-studio');
      panel.replaceChildren(progress, proxy, frame);
      window.addEventListener('resize', () => {
        frame.contentWindow.document.body?.classList.toggle('is-embedded-desktop', !isMobile());
      });
    },
    connect, sync, openPip,
    run() { pendingRun = true; sync(); showEditor(); },
    focus() { showEditor(); api()?.focus(); }
  };
})();
