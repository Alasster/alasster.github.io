// Private fragment/point controls shared by both teacher interfaces.
window.PythonTaskUI = {
  defaults() {
    return {options: [''], answer_key: {version: 2, rubric: [{label: '', code: '', points: 1}]},
      max_score: 1, check_method: 'partial', categories: []};
  },
  rules() {
    if (!activeTask.answer_key || typeof activeTask.answer_key !== 'object') activeTask.answer_key = {version: 2};
    activeTask.answer_key.version = 2;
    return activeTask.answer_key.rubric ||= [];
  },
  editor(task, escape) {
    const rules = task.answer_key?.rubric || [];
    return `<div class="form-group">
      <label class="form-label">Начальный код для ученика:</label>
      <textarea class="form-control" aria-label="Начальный код для ученика" rows="3" maxlength="12000" spellcheck="false" style="font-family:Consolas,monospace" oninput="PythonTaskUI.updateStarter(this)">${escape(task.options?.[0] || '')}</textarea>
      <div style="margin:1rem 0 .65rem;font-weight:700">Фрагменты для автопроверки</div>
      ${rules.map((rule, index) => `<div class="neu-well python-rubric-row" style="margin-bottom:.8rem;padding:1rem">
        <label class="form-label">За что ставятся баллы:</label>
        <input class="form-control" aria-label="За что ставятся баллы" value="${escape(rule.label || '')}" placeholder="Например: обмен элементов" oninput="PythonTaskUI.updateRule(${index},'label',this.value)">
        <label class="form-label" style="margin-top:.65rem">Правильный фрагмент кода:</label>
        <textarea class="form-control python-rubric-code" aria-label="Правильный фрагмент кода" rows="3" maxlength="8000" spellcheck="false" style="font-family:Consolas,monospace" oninput="PythonTaskUI.updateRule(${index},'code',this.value)">${escape(rule.code || '')}</textarea>
        <div style="display:flex;align-items:end;gap:.65rem;margin-top:.65rem"><label class="form-label" style="margin:0">Баллы:<input class="form-control" aria-label="Баллы за фрагмент" style="width:100px;margin-top:.3rem" type="number" min="0.1" max="100" step="0.1" value="${Number(rule.points) || 1}" onchange="PythonTaskUI.updateRule(${index},'points',this.value)"></label>
        <button type="button" class="btn btn-secondary btn-sm" onclick="PythonTaskUI.removeRule(${index})">Удалить фрагмент</button></div>
        <details style="margin-top:.65rem"><summary>Другие правильные записи</summary>
          ${(rule.alternatives || []).map((code, alt) => `<div style="margin-top:.5rem"><textarea class="form-control" aria-label="Другой правильный фрагмент" rows="2" spellcheck="false" style="font-family:Consolas,monospace" oninput="PythonTaskUI.updateAlternative(${index},${alt},this.value)">${escape(code)}</textarea><button type="button" class="btn btn-secondary btn-sm" onclick="PythonTaskUI.removeAlternative(${index},${alt})">Удалить запись</button></div>`).join('')}
          <button type="button" class="btn btn-secondary btn-sm" style="margin-top:.5rem" onclick="PythonTaskUI.addAlternative(${index})">+ Добавить запись</button>
        </details>
      </div>`).join('')}
      <button type="button" class="btn btn-secondary btn-sm" onclick="PythonTaskUI.addRule()">+ Добавить фрагмент</button>
    </div>`;
  },
  updateStarter(input) { activeTask.options = [input.value]; scheduleAutoSaveTask(); },
  updateRule(index, field, value) {
    this.rules()[index][field] = field === 'points' ? Math.max(.1, Math.min(100, Number(value) || 1)) : value;
    if (field === 'points') { this.syncScore(); renderTaskEditorForm(); }
    scheduleAutoSaveTask();
  },
  syncScore() { activeTask.max_score = Math.round(this.rules().reduce((sum, r) => sum + (Number(r.points) || 0), 0) * 100) / 100 || 1; },
  addRule() { this.rules().push({label: '', code: '', points: 1}); this.syncScore(); renderTaskEditorForm(); scheduleAutoSaveTask(); },
  removeRule(index) { this.rules().splice(index, 1); this.syncScore(); renderTaskEditorForm(); scheduleAutoSaveTask(); },
  updateAlternative(index, alt, code) { this.rules()[index].alternatives[alt] = code; scheduleAutoSaveTask(); },
  addAlternative(index) { (this.rules()[index].alternatives ||= []).push(''); renderTaskEditorForm(); scheduleAutoSaveTask(); },
  removeAlternative(index, alt) { this.rules()[index].alternatives.splice(alt, 1); renderTaskEditorForm(); scheduleAutoSaveTask(); },
  preview(task, saved, escape) {
    const source = typeof saved === 'string' ? saved : (task.options?.[0] || '');
    return `<textarea class="form-control" rows="12" spellcheck="false" style="font:15px/1.6 Consolas,monospace;white-space:pre" oninput="previewStudentAnswers['${task.id}']=this.value">${escape(source)}</textarea>
      <details style="margin-top:.7rem"><summary>Ввод для input()</summary><textarea id="python-preview-stdin-${task.id}" class="form-control" rows="3" aria-label="Ввод программы"></textarea></details>
      <button type="button" class="btn btn-secondary btn-sm" style="margin-top:.7rem" onclick="PythonTaskUI.runPreview('${task.id}',this)">▶ Запустить и проверить</button>
      <button type="button" class="btn btn-secondary btn-sm" onclick="PythonTaskUI.previewAbort?.abort()">Остановить</button>
      <span id="python-preview-score-${task.id}" style="margin-left:.7rem"></span>
      <pre id="python-preview-${task.id}" style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:.7rem;padding:.9rem;border:1px solid #dce3ee;border-radius:12px;background:#f8faff;color:#263449;font:14px/1.6 Consolas,monospace"></pre>`;
  },
  async checkPreview(task) {
    const response = await fetch('/api/teacher/python/check', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({task, code:previewStudentAnswers[task.id] ?? task.options?.[0] ?? ''})});
    const data = await response.json();
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Не удалось проверить код');
    return data;
  },
  async runPreview(taskId, button) {
    const task = activeTest.tasks.find(t => t.id === taskId);
    const output = document.getElementById(`python-preview-${taskId}`);
    const score = document.getElementById(`python-preview-score-${taskId}`);
    if (!task || !output) return;
    button.disabled = true;
    this.previewAbort = new AbortController();
    try {
      const [executed, graded] = await Promise.all([
        AssessmentPython.run(previewStudentAnswers[taskId] ?? task.options?.[0] ?? '', {
          signal: this.previewAbort.signal, stdin: document.getElementById(`python-preview-stdin-${taskId}`)?.value || '',
          onState: text => { output.textContent = text; }, onOutput: text => { output.textContent = text; }
        }), this.checkPreview(task)
      ]);
      output.textContent = executed.error || executed.output || '';
      if (score) score.textContent = graded.is_graded ? `${graded.score} / ${task.max_score}` : 'Проверьте фрагменты';
    } catch (error) { output.textContent = AssessmentPython.errorLine({message: error.message}); }
    finally { button.disabled = false; this.previewAbort = null; }
  }
};
