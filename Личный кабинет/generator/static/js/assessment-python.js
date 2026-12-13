// One lazy, reusable instance of the existing Online Python engine per page.
(() => {
  let frame, loaded, active;
  const nonce = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  const token = nonce();
  const oneLine = value => String(value || '').replace(/\s+/g, ' ').trim();
  const errorLine = error => `Строка ${Number.isInteger(error?.line) ? error.line : '—'}: ${oneLine([error?.type, error?.message].filter(Boolean).join(': ')) || 'Не удалось выполнить программу'}`;

  function getFrame() {
    if (!frame) {
      frame = document.createElement('iframe');
      frame.sandbox = 'allow-scripts';
      frame.hidden = true;
      frame.title = 'Python';
      loaded = new Promise((resolve, reject) => {
        frame.onload = resolve;
        frame.onerror = () => reject(Error('Не удалось загрузить Python'));
      });
      frame.src = '/site/playground/python/assessment-frame.html?v=2';
      document.body.appendChild(frame);
    }
    return loaded;
  }

  function send(data) { frame?.contentWindow?.postMessage({kind: 'assessment-python', token, ...data}, '*'); }
  function finish(result, terminate = false) {
    const run = active;
    if (!run) return;
    active = null;
    clearTimeout(run.loadTimer);
    clearTimeout(run.timer);
    run.signal?.removeEventListener('abort', run.abort);
    if (terminate) send({type: 'stop', runId: run.id});
    run.resolve(result);
  }

  addEventListener('message', event => {
    const data = event.data;
    const run = active;
    if (!run || event.source !== frame?.contentWindow || data?.kind !== 'assessment-python' || data.token !== token || data.runId !== run.id) return;
    if (data.type === 'ready') {
      clearTimeout(run.loadTimer);
      run.onState?.('Выполнение…');
      run.timer = setTimeout(() => finish({output: '', error: errorLine({type: 'TimeoutError', message: 'Превышено время выполнения'})}, true), Math.max(100, Math.min(60000, Number(run.timeLimit) || 10000)));
    } else if (data.type === 'output') {
      run.output += String(data.text || '');
      if (run.output.length > 300000) finish({output: '', error: errorLine({type: 'OutputLimitError', message: 'Слишком много вывода'})}, true);
      else run.onOutput?.(run.output);
    } else if (data.type === 'done') {
      finish({output: data.result?.ok ? run.output : '', error: data.result?.ok ? null : errorLine(data.result)});
    } else if (data.type === 'fatal') {
      finish({output: '', error: errorLine({message: data.message})}, true);
    }
  });

  window.AssessmentPython = {
    errorLine,
    run(code, options = {}) {
      if (active) return Promise.resolve({output: '', error: errorLine({message: 'Дождитесь завершения запущенной программы'})});
      return new Promise(resolve => {
        const run = {id: nonce(), output: '', resolve, ...options};
        active = run;
        run.abort = () => finish({output: '', error: errorLine({message: 'Выполнение остановлено'})}, true);
        run.signal?.addEventListener('abort', run.abort, {once: true});
        if (run.signal?.aborted) { run.abort(); return; }
        run.onState?.('Загрузка Python…');
        run.loadTimer = setTimeout(() => finish({output: '', error: errorLine({message: 'Не удалось загрузить Python'})}, true), 60000);
        getFrame().then(() => {
          if (active === run) send({type: 'run', runId: run.id, code, stdin: run.stdin || ''});
        }).catch(error => finish({output: '', error: errorLine(error)}, true));
      });
    }
  };
})();
