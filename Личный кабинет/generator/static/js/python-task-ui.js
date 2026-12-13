// Shared teacher controls for both assessment editors.
window.PythonTaskUI = {
  defaults(variant = '1') {
    const initial = String(variant) === '2' ? [8, 4, 7, 1, 5, 2] : [7, 3, 9, 2, 6, 1];
    return {options: [`a = [${initial.join(', ')}]\n`], answer_key: {
      algorithm: String(variant) === '2' ? 'selection' : 'bubble', initial, version: 1
    }, max_score: 4, check_method: 'partial', categories: []};
  },
  editor(task, escape) {
    const config = task.answer_key || {};
    return `<div class="form-group">
      <label class="form-label">Алгоритм для автопроверки:</label>
      <select class="form-control" onchange="activeTask.answer_key.algorithm=this.value;scheduleAutoSaveTask()">
        <option value="bubble" ${config.algorithm === 'bubble' ? 'selected' : ''}>Пузырьковая сортировка</option>
        <option value="selection" ${config.algorithm === 'selection' ? 'selected' : ''}>Сортировка выбором</option>
      </select>
      <label class="form-label" style="margin-top:1rem">Начальная строка для ученика:</label>
      <textarea class="form-control" rows="2" spellcheck="false" style="font-family:Consolas,monospace" onchange="PythonTaskUI.updateStarter(this)">${escape(task.options?.[0] || '')}</textarea>
      <p style="margin-top:.65rem;color:var(--muted);font-size:.85rem">По 1 баллу за проходы, сравнения, обмен и итоговый результат. Проверяется ход алгоритма и несколько списков. При другом максимуме баллы пересчитываются пропорционально. Код ученика сохраняется и проверяется сервером при сдаче.</p>
    </div>`;
  },
  preview(task, saved, escape) {
    const source = typeof saved === 'string' ? saved : (task.options?.[0] || '');
    return `<textarea class="form-control" rows="12" spellcheck="false" style="font:15px/1.6 Consolas,monospace;white-space:pre" oninput="previewStudentAnswers['${task.id}']=this.value">${escape(source)}</textarea>
      <button type="button" class="btn btn-secondary btn-sm" style="margin-top:.7rem" onclick="PythonTaskUI.runPreview('${task.id}',this)">▶ Запустить и проверить</button>
      <pre id="python-preview-${task.id}" style="white-space:pre-wrap;overflow-wrap:anywhere;margin-top:.7rem"></pre>`;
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
    if (!task || !output) return;
    button.disabled = true;
    output.textContent = 'Проверка…';
    try {
      const data = await this.checkPreview(task);
      output.textContent = [data.output, data.error, data.is_graded ? `Оценка: ${data.score} / ${task.max_score}` : 'Требуется проверка настройки задания'].filter(Boolean).join('\n');
    } catch (error) { output.textContent = error.message; }
    finally { button.disabled = false; }
  },
  updateStarter(input) {
    const match = input.value.match(/^\s*a\s*=\s*\[([\s\d,+-]*)\]\s*$/);
    const parts = match ? match[1].split(',').map(x => x.trim()).filter(Boolean) : [];
    if (!match || parts.length > 64 || parts.some(x => !/^[+-]?\d+$/.test(x) || Math.abs(Number(x)) > 1000000)) {
      alert('Введите одну строку a = [...] со списком целых чисел (не больше 64).');
      input.value = activeTask.options?.[0] || '';
      return;
    }
    activeTask.answer_key.initial = parts.map(Number);
    activeTask.options = [`a = [${parts.join(', ')}]\n`];
    scheduleAutoSaveTask();
  }
};
