// Reusable, pre-warmable client-side Python engine backed by playground/python.
// Zero server requests on Run; uses Playground's Russian error messages & highlighter.
(() => {
  let frame, loaded, active, preloaded = false, ready = false;
  let coreMod = null, corePromise = null;
  const nonce = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
  const token = nonce();
  const oneLine = value => String(value || '').replace(/\s+/g, ' ').trim();

  function loadCore() {
    if (coreMod) return Promise.resolve(coreMod);
    if (!corePromise) {
      corePromise = import('/site/playground/python/core.js?v=20261202-err2')
        .then(mod => { coreMod = mod; return mod; })
        .catch(() => null);
    }
    return corePromise;
  }

  function escapeHtml(v) {
    return String(v || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  function highlight(code) {
    const text = String(code || '');
    if (coreMod && typeof coreMod.highlightPython === 'function') {
      return coreMod.highlightPython(text);
    }
    // Lightweight fallback before core.js finishes loading
    const kw = new Set('False None True and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield'.split(' '));
    const bi = new Set('abs all any bool bytes dict enumerate float format input int len list map max min open print range round set sorted str sum tuple type zip'.split(' '));
    const re = /(?:[rubf]{0,2})(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*(?:"|$)|'(?:\\.|[^'\\\n])*(?:'|$))|#[^\n]*|\b\d+(?:\.\d+)?\b|[\p{L}_][\p{L}\p{N}_]*/giu;
    let result = '', last = 0;
    for (const match of text.matchAll(re)) {
      result += escapeHtml(text.slice(last, match.index));
      const t = match[0];
      const cls = t.startsWith('#') ? 'tk-cm' : /^[rubf]{0,2}["']/i.test(t) ? 'tk-str' : /^\d/.test(t) ? 'tk-num' : kw.has(t) ? 'tk-kw' : bi.has(t) ? 'tk-bi' : '';
      result += cls ? `<span class="${cls}">${escapeHtml(t)}</span>` : escapeHtml(t);
      last = match.index + t.length;
    }
    return result + escapeHtml(text.slice(last)) + '\n';
  }

  function formatError(error) {
    if (!error) return 'Не удалось выполнить программу';
    const linePrefix = Number.isInteger(error.line) ? `Строка ${error.line}: ` : '';
    if (coreMod && typeof coreMod.errorExplanation === 'function' && error.type) {
      const ru = coreMod.errorExplanation(error);
      const suggestion = typeof coreMod.errorSuggestion === 'function' ? coreMod.errorSuggestion(error) : '';
      const hint = suggestion ? `\nВозможно, вы имели в виду: ${suggestion}` : '';
      return `${linePrefix}${ru}${hint}`;
    }
    return `${linePrefix}${oneLine([error.type, error.message].filter(Boolean).join(': ')) || 'Не удалось выполнить программу'}`;
  }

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
      frame.src = '/site/playground/python/assessment-frame.html?v=3';
      document.body.appendChild(frame);
    }
    return loaded;
  }

  function send(data) {
    frame?.contentWindow?.postMessage({kind: 'assessment-python', token, ...data}, '*');
  }

  function finish(result, terminate = false) {
    const run = active;
    if (!run) return;
    active = null;
    clearTimeout(run.loadTimer);
    clearTimeout(run.timer);
    run.signal?.removeEventListener('abort', run.abort);
    if (terminate) {
      ready = false;
      send({type: 'stop', runId: run.id});
    }
    run.resolve(result);
  }

  addEventListener('message', event => {
    const data = event.data;
    if (event.source !== frame?.contentWindow || data?.kind !== 'assessment-python' || data.token !== token) return;
    if (data.type === 'booted') {
      ready = true;
      return;
    }
    const run = active;
    if (!run || data.runId !== run.id) return;
    if (data.type === 'ready') {
      ready = true;
      clearTimeout(run.loadTimer);
      run.onReady?.();
      run.timer = setTimeout(
        () => finish({output: run.output, error: formatError({type: 'TimeoutError', message: 'Превышено время выполнения'}), errorLine: null, rawError: {type: 'TimeoutError'}}, true),
        Math.max(100, Math.min(60000, Number(run.timeLimit) || 10000))
      );
    } else if (data.type === 'output') {
      run.output += String(data.text || '');
      if (run.output.length > 300000) {
        finish({output: '', error: formatError({type: 'OutputLimitError', message: 'Слишком много вывода'}), errorLine: null, rawError: {type: 'OutputLimitError'}}, true);
      } else {
        run.onChunk?.(run.output);
      }
    } else if (data.type === 'done') {
      if (data.reusable === false) ready = false;
      const res = data.result || {};
      finish({
        output: run.output,
        ok: !!res.ok,
        error: res.ok ? null : formatError(res),
        errorLine: res.ok ? null : (Number.isInteger(res.line) ? res.line : null),
        rawError: res.ok ? null : res
      });
    } else if (data.type === 'fatal') {
      finish({output: '', ok: false, error: formatError({message: data.message}), errorLine: null, rawError: {type: 'Fatal', message: data.message}}, true);
    }
  });

  function runOnce(code, options = {}) {
    if (active) {
      return Promise.resolve({output: '', ok: false, error: 'Дождитесь завершения запущенной программы', errorLine: null});
    }
    return new Promise(resolve => {
      const run = {id: nonce(), output: '', resolve, ...options};
      active = run;
      run.abort = () => finish({output: '', ok: false, error: 'Выполнение остановлено', errorLine: null, aborted: true}, true);
      run.signal?.addEventListener('abort', run.abort, {once: true});
      if (run.signal?.aborted) { run.abort(); return; }
      if (!ready) run.onState?.('Загрузка Python…');
      run.loadTimer = setTimeout(() => finish({output: '', ok: false, error: 'Не удалось загрузить Python', errorLine: null}, true), 60000);
      Promise.all([getFrame(), loadCore()]).then(() => {
        if (active === run) send({type: 'run', runId: run.id, code, stdin: run.stdin || ''});
      }).catch(error => finish({output: '', ok: false, error: formatError(error), errorLine: null}, true));
    });
  }

  window.AssessmentPython = {
    errorLine: formatError,
    formatError,
    highlight,
    loadCore,
    isReady: () => ready,
    preload() {
      if (preloaded) return;
      preloaded = true;
      loadCore();
      getFrame().then(() => send({type: 'preload'})).catch(() => { preloaded = false; });
    },
    async run(code, options = {}) {
      // Batch mode (teacher preview / static stdin)
      if (typeof options.onInput !== 'function') {
        const res = await runOnce(code, {
          ...options,
          onReady: () => options.onState?.('Выполнение…'),
          onChunk: text => options.onOutput?.(text)
        });
        return {output: res.ok ? res.output : '', error: res.ok ? null : res.error, errorLine: res.errorLine};
      }

      // Interactive inline input() mode (student exam)
      const collected = [];
      let transcript = '';
      let lastRawOutputLen = 0;
      const MAX_INPUTS = 50;

      for (let step = 0; step <= MAX_INPUTS; step++) {
        if (options.signal?.aborted) {
          return {output: transcript, error: 'Выполнение остановлено', errorLine: null};
        }
        const stdinStr = collected.length ? collected.join('\n') + '\n' : '';
        const res = await runOnce(code, {
          signal: options.signal,
          timeLimit: options.timeLimit,
          stdin: stdinStr,
          onState: step === 0 ? options.onState : undefined,
          onReady: () => { if (step === 0 && !transcript) options.onState?.('Выполнение…'); },
          onChunk: fullRaw => {
            if (fullRaw.length > lastRawOutputLen) {
              const delta = fullRaw.slice(lastRawOutputLen);
              lastRawOutputLen = fullRaw.length;
              transcript += delta;
              options.onOutput?.(transcript);
            }
          }
        });

        if (res.aborted) {
          return {output: transcript, error: 'Выполнение остановлено', errorLine: null};
        }

        if (res.output.length > lastRawOutputLen) {
          transcript += res.output.slice(lastRawOutputLen);
          lastRawOutputLen = res.output.length;
        }

        if (res.ok) {
          return {output: transcript, error: null, errorLine: null};
        }

        // Program called input() and ran out of queued stdin lines -> ask inline in output box!
        if (res.rawError?.type === 'EOFError' && step < MAX_INPUTS) {
          let userLine;
          try {
            userLine = await options.onInput(transcript);
          } catch (_) {
            return {output: transcript, error: 'Выполнение остановлено', errorLine: null};
          }
          if (userLine === null || userLine === undefined || options.signal?.aborted) {
            return {output: transcript, error: 'Выполнение остановлено', errorLine: null};
          }
          const cleanLine = String(userLine).replace(/[\r\n]+/g, ' ');
          collected.push(cleanLine);
          transcript += cleanLine + '\n';
          options.onOutput?.(transcript);
          continue;
        }

        return {output: transcript, error: res.error, errorLine: res.errorLine};
      }

      return {output: transcript, error: 'Слишком много запросов input()', errorLine: null};
    }
  };
})();
