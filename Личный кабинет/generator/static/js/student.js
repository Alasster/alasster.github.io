// «Бағалау» — Клиентская часть ученика (Student Exam Controller)

let launchId = "";
let launchInfo = null;
let currentAttempt = null;
let currentTasks = [];
let localDrafts = {}; // taskId -> { answer, version, synced }
let timerInterval = null;
let heartbeatInterval = null;
let currentRemainingSeconds = null;
let publishedResultsInterval = null;
let publishedResultsState = "";
let serverClockMs = null;
let serverClockTick = 0;

function syncServerClock(data) {
  const ms = Date.parse(data?.server_now);
  if (!Number.isFinite(ms)) return;
  serverClockMs = ms;
  serverClockTick = performance.now();
}

function serverNowMs() {
  return serverClockMs === null ? null : serverClockMs + performance.now() - serverClockTick;
}

// =========================================================================
// ТИХАЯ ЗАЩИТА ОТ СПИСЫВАНИЯ (БЕЗ АЛЕРТОВ И УВЕДОМЛЕНИЙ)
// =========================================================================
document.addEventListener("keydown", (e) => {
  // F12
  if (e.key === "F12" || e.keyCode === 123) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }
  // Ctrl+Shift+I / J / C (DevTools)
  if (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "i" || e.key === "J" || e.key === "j" || e.key === "C" || e.key === "c")) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }
  // Ctrl+U (Просмотр исходного кода)
  if (e.ctrlKey && (e.key === "U" || e.key === "u")) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }
}, true);

// Запрет контекстного меню (в том числе для поиска по картинкам / Google Lens)
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  return false;
}, true);

// Запрет перетаскивания изображений
document.addEventListener("dragstart", (e) => {
  if (e.target && e.target.nodeName === "IMG") {
    e.preventDefault();
    return false;
  }
}, true);

// Мониторинг уходов с экрана, Alt+Tab, переключения виртуальных рабочих столов и окон
let isExamActive = false;
let tabSwitchesCount = 0;
let isCurrentlyAway = false;
let toastTimeout = null;

function notifyTabSwitch(eventType) {
  if (!isExamActive) return;
  const token = getStudentToken();
  if (!token) return;

  if (eventType === "away" && !isCurrentlyAway) {
    isCurrentlyAway = true;
    tabSwitchesCount++;
    try {
      fetch("/api/student/tab-event", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Attempt-Token": token },
        body: JSON.stringify({ event: "away" }),
        keepalive: true
      }).catch(() => {});
    } catch (e) {}
  } else if (eventType === "return" && isCurrentlyAway) {
    isCurrentlyAway = false;
    try {
      fetch("/api/student/tab-event", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Attempt-Token": token },
        body: JSON.stringify({ event: "return" }),
        keepalive: true
      }).catch(() => {});
    } catch (e) {}

    showTabWarningToast();
  }
}

function showTabWarningToast() {
  const toast = document.getElementById("student-tab-warning-toast");
  const text = document.getElementById("tab-warning-text");
  if (!toast) return;
  if (text) {
    text.innerHTML = `Учителю отправлено уведомление<span class="tab-warn-desktop-only">. Зафиксировано переключений окон / Alt+Tab: ${tabSwitchesCount}.</span>`;
  }
  toast.style.display = "flex";
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.style.display = "none";
  }, 4500);
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    notifyTabSwitch("away");
  } else {
    notifyTabSwitch("return");
  }
});

window.addEventListener("blur", () => {
  if (!document.getElementById("calc-popup")?.contains(document.activeElement)) {
    notifyTabSwitch("away");
  }
});

window.addEventListener("focus", () => {
  notifyTabSwitch("return");
});

// Блокировка клавиш печати и инспекции
document.addEventListener("keydown", (e) => {
  if (!isExamActive) return;
  if (e.key === "F12" || (e.ctrlKey && ["u", "p", "s", "U", "P", "S"].includes(e.key))) {
    e.preventDefault();
    return false;
  }
  if (e.ctrlKey && e.shiftKey && ["i", "I", "c", "C", "j", "J", "s", "S"].includes(e.key)) {
    e.preventDefault();
    return false;
  }
  if (e.key === "PrintScreen" || e.code === "PrintScreen") {
    e.preventDefault();
    try { navigator.clipboard?.writeText(""); } catch (err) {}
    notifyTabSwitch("away");
    setTimeout(() => notifyTabSwitch("return"), 1000);
  }
}, true);

// =========================================================================
// РАБОТА С ТОКЕНОМ УЧЕНИКА (SESSIONSTORAGE: ЖИВЁТ ПРИ F5, ЧИСТИТСЯ ПРИ ЗАКРЫТИИ БРАУЗЕРА)
// =========================================================================
function getStudentToken() {
  try {
    let tok = launchId ? sessionStorage.getItem(`bagalau_student_token_${launchId}`) : "";
    if (!tok) tok = sessionStorage.getItem("bagalau_student_token");
    return tok || "";
  } catch (e) {
    return "";
  }
}

function setStudentToken(token) {
  if (!token) return;
  try { sessionStorage.setItem("bagalau_student_token", token); } catch (e) {}
  if (launchId) {
    try { sessionStorage.setItem(`bagalau_student_token_${launchId}`, token); } catch (e) {}
  }
  // Очищаем устаревшие постоянные записи из localStorage, чтобы не оставались после закрытия браузера
  try { localStorage.removeItem("bagalau_student_token"); } catch (e) {}
  if (launchId) {
    try { localStorage.removeItem(`bagalau_student_token_${launchId}`); } catch (e) {}
  }
}

function clearStudentToken() {
  try { sessionStorage.removeItem("bagalau_student_token"); } catch (e) {}
  try { localStorage.removeItem("bagalau_student_token"); } catch (e) {}
  if (launchId) {
    try { sessionStorage.removeItem(`bagalau_student_token_${launchId}`); } catch (e) {}
    try { localStorage.removeItem(`bagalau_student_token_${launchId}`); } catch (e) {}
  }
  document.cookie = "bagalau_student_token=; path=/; max-age=0;";
}

function getDeviceToken() {
  try {
    return sessionStorage.getItem("bagalau_device_id") || "";
  } catch (e) {
    return "";
  }
}

function setDeviceToken(token) {
  if (!token) return;
  try { sessionStorage.setItem("bagalau_device_id", token); } catch (e) {}
  try { localStorage.removeItem("bagalau_device_id"); } catch (e) {}
}

// =========================================================================
// ИНИЦИАЛИЗАЦИЯ
// =========================================================================
document.addEventListener("DOMContentLoaded", async () => {
  const pathParts = window.location.pathname.split("/").filter(Boolean);
  launchId = pathParts[pathParts.length - 1];

  const urlParams = new URLSearchParams(window.location.search);
  const recoveryToken = urlParams.get("recovery_token") || urlParams.get("token");
  if (recoveryToken) {
    setStudentToken(recoveryToken);
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  const pcParam = urlParams.get("pc") || urlParams.get("desk");
  if (pcParam) {
    const deskInput = document.getElementById("student-desk-input");
    if (deskInput) deskInput.value = pcParam;
  }

  await loadLaunchPublicInfo();
  await checkExistingAttempt();
  initDraggableCalculator();
});

// Загрузка открытых метаданных проведения
async function loadLaunchPublicInfo() {
  try {
    const res = await fetch(`/api/student/check/${launchId}`);
    if (!res.ok) {
      const err = await res.json();
      showStudentStatus("Вход закрыт", "Вход на эту работу уже закрыт учителем.");
      return;
    }
    launchInfo = await res.json();
    populateLaunchInfoOnScreens();
  } catch (err) {
    showStudentStatus("Не удалось открыть работу", "Проверьте соединение и попробуйте ещё раз.");
  }
}

function populateLaunchInfoOnScreens() {
  document.querySelectorAll(".exam-title-text").forEach(el => el.textContent = launchInfo.title);
  document.querySelectorAll(".exam-subject-text").forEach(el => el.textContent = `${launchInfo.exam_type} · ${launchInfo.subject} · ${launchInfo.grade_level}`);
  document.getElementById("intro-instructions").textContent = launchInfo.instructions || "Внимательно прочитайте каждое задание перед отправкой работы.";
  document.getElementById("intro-task-count").textContent = launchInfo.task_count;
  document.getElementById("intro-max-score").textContent = launchInfo.total_max_score;
  document.getElementById("intro-duration").textContent = launchInfo.duration_minutes ? `${launchInfo.duration_minutes} мин` : "Без ограничения";

  // Цвета вариантов для карточек выбора
  const v1Color = launchInfo.bg_color_v1 || "#FCE8E6";
  const v2Color = launchInfo.bg_color_v2 || "#E6F4EA";
  const dot1 = document.getElementById("var-dot-1");
  const dot2 = document.getElementById("var-dot-2");
  if (dot1) dot1.style.background = v1Color;
  if (dot2) dot2.style.background = v2Color;

  // Настройка выбора параллели и буквы
  const gradeSelect = document.getElementById("student-grade-select");
  const letterSelect = document.getElementById("student-letter-input");
  gradeSelect.innerHTML = '<option value="">Выберите класс</option>';
  letterSelect.innerHTML = '<option value="">Выберите букву</option>';

  const CLASS_LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "З", "И", "К", "Л", "М", "Н", "О", "П", "Р", "С", "Т"];
  const allowed = launchInfo.allowed_classes || [];
  const gradesSet = new Set();
  const lettersSet = new Set();
  const gradeToLetters = {}; // параллель -> Set букв

  allowed.forEach(cls => {
    const trimmed = cls.trim();
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1].toUpperCase();
      if (CLASS_LETTERS.includes(last)) {
        const gradeName = parts.slice(0, -1).join(" ");
        gradesSet.add(gradeName);
        lettersSet.add(last);
        if (!gradeToLetters[gradeName]) gradeToLetters[gradeName] = new Set();
        gradeToLetters[gradeName].add(last);
      } else {
        gradesSet.add(trimmed);
      }
    } else {
      gradesSet.add(trimmed);
    }
  });

  if (gradesSet.size === 0) {
    gradesSet.add(launchInfo.grade_level || "9");
  }

  // Буквы, настроенные учителем в тесте
  const testLetters = (launchInfo.class_letters && launchInfo.class_letters.length > 0)
    ? launchInfo.class_letters.filter(l => CLASS_LETTERS.includes(l))
    : [];

  gradesSet.forEach(g => {
    const opt = document.createElement("option");
    opt.value = g;
    opt.textContent = (g.toLowerCase().includes("класс") || g.includes("ЕМН") || g.includes("ОГН")) ? g : `${g} класс`;
    gradeSelect.appendChild(opt);
  });

  function updateLettersForSelectedGrade() {
    const selectedGrade = gradeSelect.value.trim();
    letterSelect.innerHTML = '<option value="">Выберите букву</option>';

    let available = [];
    if (selectedGrade && gradeToLetters[selectedGrade] && gradeToLetters[selectedGrade].size > 0) {
      available = Array.from(gradeToLetters[selectedGrade]);
    } else if (lettersSet.size > 0) {
      available = Array.from(lettersSet);
    } else if (testLetters.length > 0) {
      available = testLetters;
    } else {
      available = CLASS_LETTERS;
    }

    available.sort().forEach(l => {
      const opt = document.createElement("option");
      opt.value = l;
      opt.textContent = l;
      letterSelect.appendChild(opt);
    });

    if (available.length === 1) {
      letterSelect.value = available[0];
    }
    syncCombinedClass();
    if (window.syncAllCustomSelects) window.syncAllCustomSelects();
  }

  gradeSelect.addEventListener("change", () => {
    updateLettersForSelectedGrade();
  });
  letterSelect.addEventListener("change", syncCombinedClass);

  if (gradesSet.size === 1) {
    gradeSelect.value = Array.from(gradesSet)[0];
    updateLettersForSelectedGrade();
  } else {
    updateLettersForSelectedGrade();
  }

  // Настройка доступности вариантов на экране входа
  const v1Tasks = Number(launchInfo.task_count_v1 ?? 0);
  const v2Tasks = Number(launchInfo.task_count_v2 ?? 0);
  const hasV1 = v1Tasks > 0;
  const hasV2 = v2Tasks > 0;
  const hasBoth = hasV1 && hasV2;

  const varGroup = document.getElementById("variant-picker-group");
  const card1 = document.getElementById("var-card-1");
  const card2 = document.getElementById("var-card-2");

  if (!hasBoth) {
    if (hasV2 && !hasV1) {
      if (card1) card1.style.display = "none";
      if (card2) card2.style.display = "flex";
      selectVariant("2");
    } else {
      if (card2) card2.style.display = "none";
      if (card1) card1.style.display = "flex";
      selectVariant("1");
    }
    if (varGroup) varGroup.style.display = "none";
  } else {
    if (varGroup) varGroup.style.display = "block";
    if (card1) card1.style.display = "flex";
    if (card2) card2.style.display = "flex";
    selectVariant(document.getElementById("student-variant-input")?.value || "1");
  }
  if (window.initAllCustomSelects) window.initAllCustomSelects();
  if (window.syncAllCustomSelects) window.syncAllCustomSelects();
}

function getVariantStats(v) {
  if (!launchInfo) return { taskCount: 0, maxScore: 0 };
  const varStr = String(v || "1");
  const count = varStr === "2"
    ? (launchInfo.task_count_v2 !== undefined ? Number(launchInfo.task_count_v2) : 0)
    : (launchInfo.task_count_v1 !== undefined ? Number(launchInfo.task_count_v1) : Number(launchInfo.task_count || 0));
  const score = varStr === "2"
    ? (launchInfo.max_score_v2 !== undefined ? Number(launchInfo.max_score_v2) : 0)
    : (launchInfo.max_score_v1 !== undefined ? Number(launchInfo.max_score_v1) : Number(launchInfo.total_max_score || 0));
  return { taskCount: count, maxScore: score };
}

function updateIntroVariantDisplay(v) {
  const stats = getVariantStats(v);
  const taskCntEl = document.getElementById("intro-task-count");
  const maxScEl = document.getElementById("intro-max-score");
  if (taskCntEl) taskCntEl.textContent = stats.taskCount;
  if (maxScEl) maxScEl.textContent = stats.maxScore;

  const warnEl = document.getElementById("intro-empty-warning");
  const btnStart = document.getElementById("btn-start-exam");

  if (stats.taskCount === 0) {
    if (warnEl) {
      warnEl.style.display = "block";
      const otherVar = v === "2" ? "1" : "2";
      const otherStats = getVariantStats(otherVar);
      const btnSwitch = document.getElementById("btn-switch-to-available-var");
      if (btnSwitch) {
        btnSwitch.textContent = `Перейти к Варианту ${otherVar} (${otherStats.taskCount} зад.)`;
        btnSwitch.onclick = () => switchStudentVariant(otherVar);
      }
    }
    if (btnStart) {
      btnStart.disabled = true;
      btnStart.style.opacity = "0.45";
      btnStart.style.pointerEvents = "none";
      btnStart.title = "В этом варианте нет заданий";
    }
  } else {
    if (warnEl) warnEl.style.display = "none";
    if (btnStart) {
      btnStart.disabled = false;
      btnStart.style.opacity = "1";
      btnStart.style.pointerEvents = "auto";
      btnStart.title = "";
    }
  }
}

async function switchStudentVariant(targetVar) {
  const token = getStudentToken();
  if (token) {
    try {
      const res = await fetch("/api/student/change-variant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Attempt-Token": token
        },
        body: JSON.stringify({ variant: targetVar })
      });
      if (res.ok) {
        await checkExistingAttempt();
        return;
      }
    } catch (e) {}
  }
  selectVariant(targetVar);
}

function selectVariant(v) {
  const input = document.getElementById("student-variant-input");
  if (input) input.value = v;

  document.querySelectorAll(".variant-pick-card").forEach(c => c.classList.remove("active"));
  const activeCard = document.getElementById(`var-card-${v}`);
  if (activeCard) activeCard.classList.add("active");

  const color = v === "2" ? (launchInfo?.bg_color_v2 || "#E6F4EA") : (launchInfo?.bg_color_v1 || "#FCE8E6");
  applyCustomBgColor(color);

  updateIntroVariantDisplay(v);
}


function syncCombinedClass() {
  const g = document.getElementById("student-grade-select").value.trim();
  const l = document.getElementById("student-letter-input").value.trim();
  const hiddenInput = document.getElementById("student-class-select");
  if (g && l) {
    hiddenInput.value = `${g} ${l}`;
  } else if (g) {
    hiddenInput.value = g;
  } else {
    hiddenInput.value = "";
  }
}

function onGradeSelectChange() {
  syncCombinedClass();
}

// Завершить и закрыть
function logoutStudentAndReset() {
  clearStudentToken();
  if (launchId) {
    localStorage.removeItem(`draft_answers_${launchId}`);
    localStorage.removeItem(`bagalau_draft_${launchId}`);
  }
  window.close();
  setTimeout(() => {
    window.location.reload();
  }, 150);
}

// Проверка наличия активной попытки
function restoreFromOfflineDraft() {
  // Local answers alone cannot reconstruct tasks or authorize a new attempt.
  // Keep the token and stored answers so retrying after a restart is safe.
  setSaveStatus("offline");
  showStudentStatus("Нет связи с сервером", "Не удалось загрузить работу. Сохранённые ответы остаются в браузере. Дождитесь восстановления соединения и повторите вход или обновите страницу.");
}

function mergeOfflineDrafts() {
  try {
    const stored = JSON.parse(localStorage.getItem(`bagalau_draft_${launchId}`) || '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return;
    for (const task of currentTasks) {
      const draft = stored[task.id];
      const server = localDrafts[task.id];
      if (draft && typeof draft === 'object' && Object.hasOwn(draft, 'answer') &&
          draft.synced === false && Number.isSafeInteger(draft.version) && draft.version > 0 &&
          (!server || draft.version > Number(server.version || 0))) {
        localDrafts[task.id] = {answer:draft.answer, version:draft.version, synced:false};
      }
    }
  } catch (_) {
    // A blocked storage API or malformed draft must not prevent entry.
  }
}

async function checkExistingAttempt() {
  const token = getStudentToken();
  if (!token) {
    showScreen("screen-join");
    return;
  }

  let responseReceived = false;
  try {
    const res = await fetch("/api/student/attempt", {
      headers: { "X-Attempt-Token": token }
    });
    responseReceived = true;
    if (!res.ok) {
      if (res.status === 401 || res.status === 404) {
        clearStudentToken();
        showScreen("screen-join");
        return;
      }
      let detail = '';
      try { detail = (await res.json()).detail || ''; } catch (_) {}
      showStudentStatus("Ошибка загрузки работы", `Сервер вернул HTTP ${res.status}.${typeof detail === 'string' && detail ? ' ' + detail : ''} Сохранённые ответы не удалены.`);
      return;
    }
    currentAttempt = await res.json();
    syncServerClock(currentAttempt);
    if (currentAttempt.launch_id !== launchId) {
      currentAttempt = null;
      showScreen("screen-join");
      return;
    }
    applyCustomBgColor(currentAttempt.bg_color);

    // Обновляем бейджи варианта на всех экранах
    const varNum = currentAttempt.variant || "1";
    const varText = `Вариант ${varNum}`;
    const varBg = varNum === "2" ? (currentAttempt.bg_color_v2 || "#E6F4EA") : (currentAttempt.bg_color_v1 || "#FCE8E6");
    const varColor = varNum === "2" ? "#166534" : "#991B1B";

    const introVarBadge = document.getElementById("intro-variant-badge");
    if (introVarBadge) {
      introVarBadge.textContent = varText;
      introVarBadge.style.background = varBg;
      introVarBadge.style.color = varColor;
    }
    const stuVarBadge = document.getElementById("student-variant-badge");
    if (stuVarBadge) {
      stuVarBadge.textContent = `Вар. ${varNum}`;
      stuVarBadge.style.background = varBg;
      stuVarBadge.style.color = varColor;
    }

    // Обновляем количество заданий именно для варианта текущего ученика!
    updateIntroVariantDisplay(varNum);

    handleAttemptState();
  } catch (err) {
    if (!responseReceived) {
      restoreFromOfflineDraft();
    } else {
      console.error('Student attempt loading failed', err);
      showStudentStatus("Ошибка открытия работы", `Сервер ответил, но не удалось открыть работу: ${err.message || 'неизвестная ошибка'}. Сохранённые ответы не удалены.`);
    }
  }
}

function applyCustomBgColor(color) {
  if (!color) return;
  const root = document.documentElement;
  root.style.setProperty("--variant-tint", color);

  // Преобразуем HEX в RGB для генерации цельной неоморфной палитры варианта
  let hex = String(color).trim().replace("#", "");
  if (hex.length === 3) {
    hex = hex.split("").map(c => c + c).join("");
  }
  if (hex.length !== 6) return;

  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return;

  // Базовая поверхность (насыщенный пастельный тон варианта, хорошо заметный издалека)
  const surfR = Math.round(r * 0.78 + 231 * 0.22);
  const surfG = Math.round(g * 0.78 + 235 * 0.22);
  const surfB = Math.round(b * 0.78 + 243 * 0.22);
  const surfaceHex = `rgb(${surfR}, ${surfG}, ${surfB})`;

  // Тёмная тень в тон поверхности (для чистого 3D-неоморфизма без грязи)
  const darkR = Math.max(0, surfR - 38);
  const darkG = Math.max(0, surfG - 34);
  const darkB = Math.max(0, surfB - 28);

  // Яркий акцент варианта для верхней полосы и бейджа варианта
  const isGreenish = g > r && g >= b;
  const accentColor = isGreenish ? "#10b981" : (r > g && r > b ? "#ef4444" : "#536dfe");
  const glowColor = isGreenish ? "rgba(16, 185, 129, 0.42)" : (r > g && r > b ? "rgba(239, 68, 68, 0.42)" : "rgba(83, 109, 254, 0.42)");

  root.style.setProperty("--page", surfaceHex);
  root.style.setProperty("--surface", surfaceHex);
  root.style.setProperty("--shadow-out", `8px 8px 18px rgba(${darkR}, ${darkG}, ${darkB}, 0.45), -8px -8px 18px rgba(255, 255, 255, 0.82)`);
  root.style.setProperty("--shadow-soft", `4px 4px 10px rgba(${darkR}, ${darkG}, ${darkB}, 0.38), -4px -4px 10px rgba(255, 255, 255, 0.75)`);
  root.style.setProperty("--shadow-in", `inset 4px 4px 9px rgba(${darkR}, ${darkG}, ${darkB}, 0.35), inset -4px -4px 9px rgba(255, 255, 255, 0.78)`);
  root.style.setProperty("--variant-accent", accentColor);
  root.style.setProperty("--variant-glow", glowColor);
}

function handleAttemptState() {
  const status = currentAttempt.status;
  const launchStatus = currentAttempt.launch_status;

  if (status === "removed") {
    if (timerInterval) clearInterval(timerInterval);
    if (heartbeatInterval) clearInterval(heartbeatInterval);
    if (studentEventSource) { studentEventSource.close(); studentEventSource = null; }
    if (publishedResultsInterval) clearInterval(publishedResultsInterval);
    showStudentStatus("Работа закрыта", "Эта попытка удалена из проведения учителем. Можно войти заново.");
    clearStudentToken();
    return;
  }

  if (status === "submitted" || status === "time_expired") {
    showSubmissionSuccessScreen();
    return;
  }

  if (status === "blocked") {
    showScreen("screen-blocked");
    return;
  }

  if (status === "waiting_approval") {
    showScreen("screen-waiting-approval");
    startHeartbeatAndPoll();
    return;
  }

  if (launchStatus !== "active") {
    showScreen("screen-waiting-room");
    startHeartbeatAndPoll();
    return;
  }

  if (status === "in_waiting" || status === "approved") {
    showScreen("screen-intro");
    startHeartbeatAndPoll();
    return;
  }

  if (status === "in_progress") {
    startExamSession();
    return;
  }

  showScreen("screen-join");
}

// Отправка формы входа ученика
document.getElementById("join-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  syncCombinedClass();

  const name = document.getElementById("student-name-input").value.trim();
  const sClass = document.getElementById("student-class-select").value.trim();
  const variant = document.getElementById("student-variant-input")?.value || "1";
  const deskInput = document.getElementById("student-desk-input");
  const deskNumber = deskInput ? deskInput.value.trim() : "";

  if (!name || !sClass) {
    alert("Пожалуйста, введите фамилию, имя и выберите класс и букву");
    return;
  }

  const joinBtn = document.getElementById("join-btn");
  joinBtn.disabled = true;
  joinBtn.textContent = "Вход...";

  try {
    const res = await fetch(`/api/student/join/${launchId}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Attempt-Token": getStudentToken(),
        "X-Device-Token": getDeviceToken()
      },
      body: JSON.stringify({
        student_name: name,
        student_class: sClass,
        variant: variant,
        desk_number: deskNumber
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Ошибка подключения");

    if (data.device_token) setDeviceToken(data.device_token);
    setStudentToken(data.attempt_token);
    await checkExistingAttempt();
  } catch (err) {
    showStudentStatusForError(err.message);
    joinBtn.disabled = false;
    joinBtn.textContent = "Подтвердить и продолжить";
  }
});

// Нажатие кнопки "Начать выполнение работы"
document.getElementById("btn-start-exam").addEventListener("click", async () => {
  const token = getStudentToken();
  const btn = document.getElementById("btn-start-exam");
  btn.disabled = true;
  btn.textContent = "Загрузка заданий...";

  try {
    const res = await fetch("/api/student/start", {
      method: "POST",
      headers: { "X-Attempt-Token": token }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Не удалось начать работу");

    // Загружаем полные актуальные данные попытки с заданиями с сервера
    await checkExistingAttempt();
  } catch (err) {
    showStudentStatusForError(err.message);
    btn.disabled = false;
    btn.textContent = "Начать выполнение работы";
  }
});

// Запуск сессии выполнения заданий
async function startExamSession() {
  const token = getStudentToken();
  
  // Всегда запрашиваем самые свежие задания и настройки с сервера при начале работы
  if (token) {
    try {
      const res = await fetch("/api/student/attempt", {
        headers: { "X-Attempt-Token": token }
      });
      if (res.ok) {
        currentAttempt = await res.json();
        syncServerClock(currentAttempt);
      }
    } catch (e) {
      console.error("Не удалось подгрузить актуальные задания попытки", e);
    }
  }

  isExamActive = true;
  showScreen("screen-testing");
  if (currentAttempt) {
    const sBadge = document.getElementById("student-info-badge");
    if (sBadge) {
      const fullText = `${currentAttempt.student_name} (${currentAttempt.student_class})`;
      sBadge.innerHTML = `${escapeHtml(currentAttempt.student_name)}<span class="student-class-parens"> (${escapeHtml(currentAttempt.student_class)})</span>`;
      sBadge.title = fullText;
    }

    if (currentAttempt.bg_color) {
      applyCustomBgColor(currentAttempt.bg_color);
    }

    // Обновляем бейдж варианта на экране выполнения
    const varNum = currentAttempt.variant || "1";
    const varBg = varNum === "2" ? (currentAttempt.bg_color_v2 || "#E6F4EA") : (currentAttempt.bg_color_v1 || "#FCE8E6");
    const varColor = varNum === "2" ? "#166534" : "#991B1B";
    const stuVarBadge = document.getElementById("student-variant-badge");
    if (stuVarBadge) {
      stuVarBadge.textContent = `Вар. ${varNum}`;
      stuVarBadge.style.background = varBg;
      stuVarBadge.style.color = varColor;
    }

    // Загружаем сохраненные ответы
    localDrafts = {};
    if (currentAttempt.answers) {
      for (const [taskId, data] of Object.entries(currentAttempt.answers)) {
        localDrafts[taskId] = { answer: data.answer, version: data.version, synced: true };
      }
    }
  }

  currentTasks = (currentAttempt && currentAttempt.tasks) ? currentAttempt.tasks : [];
  mergeOfflineDrafts();
  // 1. Немедленно запускаем таймер и опрос статуса до рендеринга DOM
  startTimer(currentAttempt?.server_deadline, currentAttempt?.started_at);
  startHeartbeatAndPoll();

  // 2. Отрисовываем задания и прогресс
  renderTasks();
  updateProgressIndicator();

  for (const [taskId, draft] of Object.entries(localDrafts)) {
    if (draft.synced === false) saveAnswer(taskId, draft.answer);
  }

  if (window.renderMathInElement) {
    renderMathInElement(document.getElementById("tasks-container"), {
      delimiters: [
        {left: '$$', right: '$$', display: true},
        {left: '$', right: '$', display: false}
      ],
      throwOnError: false
    });
  }
}

// Рендеринг всех 10 типов заданий
function renderTasks() {
  const container = document.getElementById("tasks-container");
  if (!container) return;
  container.innerHTML = "";

  currentTasks.forEach((t, idx) => {
    try {
    const card = document.createElement("div");
    card.className = "card";
    card.id = `task-card-${t.id}`;
    card.style.marginBottom = "1.5rem";

    const saved = localDrafts[t.id] ? localDrafts[t.id].answer : null;
    let inputHtml = "";

    // 1. Один выбор
    if (t.question_type === "python_code") {
      const source = typeof saved === 'string' ? saved : (t.options?.[0] || '');
      const tid = escapeHtml(t.id);
      inputHtml = `<div class="exam-python" data-python-task="${tid}">
        <label for="python-source-${tid}" class="form-label">Ваш код Python</label>
        <div class="exam-py-editor-shell" id="python-shell-${tid}">
          <div class="exam-py-gutter" id="python-gutter-${tid}" aria-hidden="true"></div>
          <div class="exam-py-stage">
            <pre class="exam-py-highlight" id="python-highlight-${tid}" aria-hidden="true"></pre>
            <textarea id="python-source-${tid}" class="exam-py-input" rows="10" maxlength="12000" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" oninput="handleExamPythonInput('${t.id}', this)" onkeydown="handlePythonTab(event, '${t.id}')" onscroll="syncExamPythonScroll('${t.id}')">${escapeHtml(source)}</textarea>
          </div>
        </div>
        <div class="exam-python-actions">
          <button type="button" class="btn btn-primary btn-sm" id="python-run-${tid}" onclick="runExamPython('${t.id}')">▶ Запустить</button>
          <button type="button" class="btn btn-secondary btn-sm" id="python-stop-${tid}" onclick="stopExamPython('${t.id}')" disabled>Остановить</button>
          <span>Автопроверка — при сдаче работы</span>
        </div>
        <div id="python-output-${tid}" class="exam-python-output" role="status" aria-live="polite">Здесь появится вывод программы.</div>
      </div>`;
    } else if (t.question_type === "truth_table" || t.question_type === "logic_circuit" || t.question_type === "adjacency_matrix") {
      inputHtml = LogicTasks.render(t, saved, value => saveAnswer(t.id, value));
    } else if (t.question_type === "single_choice") {
      inputHtml = `<div class="options-list">`;
      (t.options || []).forEach((opt, optIdx) => {
        const isSelected = saved !== null && String(saved) === String(opt);
        inputHtml += `
          <label class="option-label ${isSelected ? 'selected' : ''}" id="opt-label-${t.id}-${optIdx}">
            <input type="radio" name="task_${t.id}" value="${escapeHtml(opt)}" ${isSelected ? 'checked' : ''} onchange="handleAnswerChange('${t.id}', this.value, 'single', ${optIdx})">
            <span>${escapeHtml(opt)}</span>
          </label>
        `;
      });
      inputHtml += `</div>`;
    }
    // 2. Множественный выбор
    else if (t.question_type === "multi_choice") {
      const selectedList = Array.isArray(saved) ? saved.map(String) : [];
      inputHtml = `<div class="options-list">`;
      (t.options || []).forEach((opt, optIdx) => {
        const isSelected = selectedList.includes(String(opt));
        inputHtml += `
          <label class="option-label ${isSelected ? 'selected' : ''}" id="opt-label-${t.id}-${optIdx}">
            <input type="checkbox" name="task_${t.id}" value="${escapeHtml(opt)}" ${isSelected ? 'checked' : ''} onchange="handleMultiChoiceChange('${t.id}', this.value, this.checked, ${optIdx})">
            <span>${escapeHtml(opt)}</span>
          </label>
        `;
      });
      inputHtml += `</div>`;
    }
    // 3. Числовой ответ
    else if (t.question_type === "number") {
      inputHtml = `
        <div style="max-width: 280px;">
          <input type="text" class="form-control" style="font-family: 'JetBrains Mono', monospace; font-size: 1.1rem; font-weight: 700;" placeholder="Введите число..." value="${saved !== null ? escapeHtml(saved) : ''}" oninput="handleAnswerChange('${t.id}', this.value, 'number')">
        </div>
      `;
    }
    // 4. Короткий текст
    else if (t.question_type === "short_text") {
      inputHtml = `
        <div>
          <input type="text" class="form-control" placeholder="Введите ваш краткий ответ..." value="${saved !== null ? escapeHtml(saved) : ''}" oninput="handleAnswerChange('${t.id}', this.value, 'text')">
        </div>
      `;
    }

    // 6. Верно / Неверно (True / False)
    else if (t.question_type === "true_false") {
      const isTrue = saved === "Верно" || saved === true || saved === "true";
      const isFalse = saved === "Неверно" || saved === false || saved === "false";
      inputHtml = '<div class="tf-group">' + (t.options?.length ? t.options : ["Верно", "Неверно"]).map(opt => {
        const truth = opt === "Верно";
        const selected = truth ? isTrue : isFalse;
        return `<div class="tf-option ${selected ? (truth ? 'selected-true' : 'selected-false') : ''}" onclick="handleTrueFalseChoice('${t.id}', '${truth ? 'Верно' : 'Неверно'}')">
          ${truth ? '✓ Верно' : '✕ Неверно'}
        </div>`;
      }).join('') + '</div>';
    }
    // 7. Восстановление последовательности (Ordering с Drag-and-Drop)
    else if (t.question_type === "ordering") {
      let currentOrder = Array.isArray(saved) && saved.length > 0 ? saved : (t.options || []);
      inputHtml = `<div class="ordering-container" id="ordering-list-${t.id}"
           ondragover="handleOrderingDragOver(event, '${t.id}')"
           ondrop="handleOrderingDrop(event, '${t.id}')">`;
      currentOrder.forEach((item, itemIdx) => {
        inputHtml += `
          <div class="ordering-item" draggable="true" data-index="${itemIdx}" data-task-id="${t.id}"
               ondragstart="handleOrderingDragStart(event, '${t.id}', ${itemIdx})"
               ondragend="handleOrderingDragEnd(event)">
            <div class="ordering-drag-handle" title="Потяните для изменения порядка">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="9" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/>
                <circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/>
                <circle cx="9" cy="18" r="1.8"/><circle cx="15" cy="18" r="1.8"/>
              </svg>
            </div>
            <span class="ordering-index">${itemIdx + 1}.</span>
            <span class="ordering-text">${escapeHtml(item)}</span>
            <div class="ordering-btns">
              <button type="button" class="ordering-btn" ${itemIdx === 0 ? 'disabled' : ''} onclick="moveOrderItem('${t.id}', ${itemIdx}, -1)">▲</button>
              <button type="button" class="ordering-btn" ${itemIdx === currentOrder.length - 1 ? 'disabled' : ''} onclick="moveOrderItem('${t.id}', ${itemIdx}, 1)">▼</button>
            </div>
          </div>
        `;
      });
      inputHtml += `</div>`;
    }
    // 7. Сопоставление пар (Matching с интерактивными SVG линиями и пинами)
    else if (t.question_type === "matching") {
      const currentPairs = (saved && typeof saved === "object") ? saved : {};
      const leftItems = (t.match_items_left && t.match_items_left.length > 0) 
        ? t.match_items_left 
        : ((t.answer_key && typeof t.answer_key === "object" && !Array.isArray(t.answer_key)) ? Object.keys(t.answer_key) : ["Элемент А", "Элемент Б"]);
      const rightItems = (t.match_items_right && t.match_items_right.length > 0) 
        ? t.match_items_right 
        : ((t.answer_key && typeof t.answer_key === "object" && !Array.isArray(t.answer_key)) ? Object.values(t.answer_key) : ["Значение 1", "Значение 2"]);
      const connectedRights = Object.values(currentPairs);

      inputHtml = `
        <div class="matching-interactive-wrap" id="matching-wrap-${t.id}" data-task-id="${t.id}">
          <svg class="matching-svg" id="matching-svg-${t.id}"></svg>
          <div class="matching-col matching-col-left">
            ${leftItems.map((left, idx) => {
              const isConn = Boolean(currentPairs[left]);
              return `
                <div class="matching-card matching-card-left ${isConn ? 'is-connected' : ''}" id="m-left-${t.id}-${idx}" data-task-id="${t.id}" data-item="${escapeHtml(left)}" data-side="left" onclick="handleMatchingCardClick('${t.id}', '${escapeHtml(left)}', 'left')">
                  <span class="matching-text">${escapeHtml(left)}</span>
                  <div class="matching-pin matching-pin-right ${isConn ? 'is-connected' : ''}" data-task-id="${t.id}" data-item="${escapeHtml(left)}" data-side="left" onpointerdown="startMatchingDrag(event, '${t.id}', '${escapeHtml(left)}', 'left')"></div>
                  ${isConn ? `<button type="button" class="matching-clear-btn" onclick="event.stopPropagation(); removeMatchingConnection('${t.id}', '${escapeHtml(left)}')" title="Разорвать связь">✕</button>` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <div class="matching-col matching-col-right">
            ${rightItems.map((right, idx) => {
              const isConn = connectedRights.includes(right);
              return `
                <div class="matching-card matching-card-right ${isConn ? 'is-connected' : ''}" id="m-right-${t.id}-${idx}" data-task-id="${t.id}" data-item="${escapeHtml(right)}" data-side="right" onclick="handleMatchingCardClick('${t.id}', '${escapeHtml(right)}', 'right')">
                  <div class="matching-pin matching-pin-left ${isConn ? 'is-connected' : ''}" data-task-id="${t.id}" data-item="${escapeHtml(right)}" data-side="right" onpointerdown="startMatchingDrag(event, '${t.id}', '${escapeHtml(right)}', 'right')"></div>
                  <span class="matching-text">${escapeHtml(right)}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }
// 9. Выпадающий список в тексте (Dropdown)
    else if (t.question_type === "dropdown") {
      inputHtml = `
        <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
          <span>Выберите верный вариант:</span>
          <select class="inline-select" onchange="handleAnswerChange('${t.id}', this.value, 'dropdown')">
            <option value="">Выберите вариант</option>
            ${(t.options || []).map(opt => `<option value="${escapeHtml(opt)}" ${saved === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
          </select>
        </div>
      `;
    }
    // 10. Распределение по категориям (Group classification с перетаскиванием в корзины)
    else if (t.question_type === "group_classification") {
      const curClasses = (saved && typeof saved === "object") ? saved : {};
      const cats = t.categories && t.categories.length >= 2 ? t.categories : ["Категория А", "Категория Б"];
      const items = t.options || [];

      inputHtml = `
        <div class="categorize-wrap" id="categorize-wrap-${t.id}">
          <div class="categorize-buckets-grid">
            ${cats.map((cat, catIdx) => {
              const bItems = items.filter(it => curClasses[it] === cat);
              return `
                <div class="categorize-bucket" id="cat-bucket-${t.id}-${catIdx}" data-task-id="${t.id}" data-cat="${escapeHtml(cat)}"
                     ondragover="handleCategoryDragOver(event)"
                     ondragleave="handleCategoryDragLeave(event)"
                     ondrop="handleCategoryDrop(event, '${t.id}', '${escapeHtml(cat)}')"
                     onclick="handleCategoryBucketClick('${t.id}', '${escapeHtml(cat)}')">
                  <div class="categorize-bucket-header">
                    <span class="categorize-bucket-title">${escapeHtml(cat)}</span>
                    <span class="categorize-bucket-badge">${bItems.length}</span>
                  </div>
                  <div class="categorize-bucket-dropzone">
                    ${bItems.map(item => `
                      <div class="categorize-card in-bucket" draggable="true" data-item="${escapeHtml(item)}"
                           ondragstart="handleCardDragStart(event, '${t.id}', '${escapeHtml(item)}')">
                        <span>${escapeHtml(item)}</span>
                        <button type="button" class="categorize-remove-btn" onclick="event.stopPropagation(); handleGroupAssign('${t.id}', '${escapeHtml(item)}', '')" title="Убрать из категории">✕</button>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="categorize-deck" id="cat-deck-${t.id}"
               ondragover="handleCategoryDragOver(event)"
               ondragleave="handleCategoryDragLeave(event)"
               ondrop="handleCategoryDrop(event, '${t.id}', '')">
            <div class="categorize-deck-title">Перетащите карточки в корзины категорий (или кликните карточку, затем корзину):</div>
            <div class="categorize-deck-cards">
              ${items.filter(it => !curClasses[it]).map(item => `
                <div class="categorize-card unassigned ${selectedClassCard && selectedClassCard.taskId === t.id && selectedClassCard.item === item ? 'selected-for-move' : ''}"
                     draggable="true" data-item="${escapeHtml(item)}"
                     ondragstart="handleCardDragStart(event, '${t.id}', '${escapeHtml(item)}')"
                     onclick="handleClassCardClick('${t.id}', '${escapeHtml(item)}')">
                  <span>${escapeHtml(item)}</span>
                </div>
              `).join('')}
              ${items.filter(it => !curClasses[it]).length === 0 ? '<div style="font-size: 0.85rem; color: #10b981; font-weight: 700;">✓ Все карточки распределены</div>' : ''}
            </div>
          </div>
        </div>
      `;
    }
    // 11. Исключение лишнего (Odd One Out)
    else if (t.question_type === "odd_one_out") {
      const items = t.options || [];
      const isMulti = t.check_method === "partial" || Array.isArray(saved);
      inputHtml = `<div class="odd-cards-grid">`;
      items.forEach(item => {
        const isSelected = Array.isArray(saved) ? saved.includes(item) : saved === item;
        inputHtml += `
          <div class="odd-card ${isSelected ? 'is-selected' : ''}" onclick="handleOddOneOutChoice('${t.id}', '${escapeHtml(item)}', ${isMulti})">
            <span>${escapeHtml(item)}</span>
            ${isSelected ? '<span class="odd-card-badge">✕ Лишнее</span>' : ''}
          </div>
        `;
      });
      inputHtml += `</div>`;
    }
    // 12. Вставка из банка слов (Word Bank Cloze)
    else if (t.question_type === "word_bank_cloze") {
      const savedSlots = (saved && typeof saved === "object") ? saved : {};
      const bankWords = t.options || [];
      const text = t.question_text || "";
      
      // Рендерим текст с заменяемыми слотами [1], [2]...
      const renderedText = text.replace(/\[(\d+)\]/g, (match, slotId) => {
        const filled = savedSlots[slotId];
        return `
          <span class="cloze-slot ${filled ? 'filled' : ''}" data-slot="${slotId}" data-task-id="${t.id}"
                ondragover="handleClozeSlotDragOver(event)"
                ondragleave="handleClozeSlotDragLeave(event)"
                ondrop="handleClozeSlotDrop(event, '${t.id}', '${slotId}')"
                onclick="handleClozeSlotClick('${t.id}', '${slotId}')">
            ${filled ? `<span>${escapeHtml(filled)}</span> <span style="font-size: 11px; color: #94a3b8; margin-left: 4px;">✕</span>` : `[ ${slotId} ]`}
          </span>
        `;
      });

      inputHtml = `
        <div class="cloze-wrap" id="cloze-wrap-${t.id}">
          <div class="cloze-passage-wrap">${renderedText}</div>
          <div class="cloze-bank-wrap">
            <div class="cloze-bank-title">Банк слов (перетащите в пропуски или нажмите на слово, затем на пропуск):</div>
            <div class="cloze-bank-chips">
              ${bankWords.map(word => {
                const isUsed = Object.values(savedSlots).includes(word);
                const isSelected = selectedClozeChip && selectedClozeChip.taskId === t.id && selectedClozeChip.word === word;
                return `
                  <div class="cloze-chip ${isUsed ? 'used' : ''} ${isSelected ? 'selected-chip' : ''}"
                       draggable="${!isUsed}" data-word="${escapeHtml(word)}"
                       ondragstart="handleClozeChipDragStart(event, '${t.id}', '${escapeHtml(word)}')"
                       onclick="handleClozeChipClick('${t.id}', '${escapeHtml(word)}')">
                    ${escapeHtml(word)}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    }
    // 12. Таблица утверждений (Boolean Matrix)
    else if (t.question_type === "boolean_matrix") {
      const savedMap = (saved && typeof saved === "object") ? saved : {};
      const columns = (t.options && t.options.length > 0) ? t.options : ["Верно", "Неверно"];
      let statements = [];
      if (t.answer_key && typeof t.answer_key === "object" && !Array.isArray(t.answer_key) && Object.keys(t.answer_key).length > 0) {
        statements = Object.keys(t.answer_key);
      } else if (Array.isArray(t.categories) && t.categories.length > 0) {
        statements = t.categories;
      } else if (Array.isArray(t.options) && t.options.length > 2) {
        statements = t.options.slice(2);
      } else {
        statements = ["Утверждение 1", "Утверждение 2"];
      }

      inputHtml = `
        <div class="matrix-cards-list">
          <div style="font-size: 0.84rem; color: var(--text-muted); font-weight: 600; margin-bottom: 0.25rem;">
            Укажите правильный вариант для каждого утверждения:
          </div>
          ${statements.map(stmt => {
            const curVal = savedMap[stmt] || "";
            return `
              <div class="matrix-card-row">
                <div class="matrix-stmt-text">${escapeHtml(stmt)}</div>
                <div class="matrix-pills-group">
                  ${columns.map(col => {
                    const isSelected = curVal === col;
                    const colLower = col.toLowerCase();
                    const isTrue = colLower.includes("верно") || colLower.includes("да") || colLower.includes("истина") || colLower.includes("true");
                    const isFalse = colLower.includes("неверно") || colLower.includes("нет") || colLower.includes("ложь") || colLower.includes("false");
                    const typeClass = isTrue ? "is-true" : (isFalse ? "is-false" : "");
                    return `
                      <button type="button" class="matrix-pill-btn ${isSelected ? `active ${typeClass}` : ''}"
                              onclick="handleMatrixChoice('${t.id}', '${escapeHtml(stmt)}', '${escapeHtml(col)}')">
                        ${escapeHtml(col)}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
// 15. Выделение слов в тексте (Инструмент «Маркер» без дублирования текста)
    else if (t.question_type === "highlight_words") {
      const savedList = Array.isArray(saved) ? saved : [];
      const text = t.question_text || (t.options && t.options[0]) || "";
      const tokens = text.split(/\s+/).filter(Boolean);

      inputHtml = `
        <div class="highlight-words-container">
          <div class="highlight-toolbar">
            <span class="highlight-tool-btn active">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg> <span>Маркер выделения</span>
            </span>
            <span style="font-size: 0.82rem; color: var(--text-muted); margin-left: 0.5rem;">
              Кликните по нужным словам в тексте, чтобы выделить или снять выделение:
            </span>
            ${savedList.length > 0 ? `
              <button type="button" class="btn btn-secondary btn-sm" style="margin-left: auto; font-size: 0.78rem; padding: 2px 8px;" onclick="clearHighlightedWords('${t.id}')">
                Очистить (${savedList.length})
              </button>
            ` : ''}
          </div>
          <div class="highlight-words-passage" style="line-height: 2.2; font-size: 1.1rem; padding: 1.25rem; background: var(--surface); border-radius: 14px; box-shadow: var(--shadow-in); border: 1px solid var(--border);">
            ${tokens.map(token => {
              const clean = token.replace(/^[«"'(]+|[.,!?;:»"')]+$/g, "");
              const isHigh = savedList.includes(clean);
              return `
                <span class="highlight-token ${isHigh ? 'is-highlighted' : ''}" onclick="handleHighlightWordToggle('${t.id}', '${escapeHtml(clean)}')">${escapeHtml(token)}</span>
              `;
            }).join(' ')}
          </div>
        </div>
      `;
    }
    // Ручной ввод развернутого ответа (резервный)
    else {
      inputHtml = `
        <div>
          <textarea class="form-control" rows="4" placeholder="Введите развернутый ответ..." oninput="handleAnswerChange('${t.id}', this.value, 'manual')">${saved !== null ? escapeHtml(saved) : ''}</textarea>
        </div>
      `;
    }

    // Изображение к заданию с защитой
    let imageHtml = "";
    if (t.image_url && t.image_url.trim()) {
      const alignClass = `align-${t.image_align || 'center'}`;
      let sizeClass = "size-100";
      if (t.image_size === "200px") sizeClass = "size-200";
      else if (t.image_size === "400px" || t.image_size === "450px") sizeClass = "size-450";

      let cleanUrl = t.image_url.trim();
      if (cleanUrl.startsWith("http://localhost:8000/")) cleanUrl = cleanUrl.replace("http://localhost:8000", "");
      else if (cleanUrl.startsWith("http://127.0.0.1:8000/")) cleanUrl = cleanUrl.replace("http://127.0.0.1:8000", "");
      if (cleanUrl.startsWith("/static/")) cleanUrl = `/generator${cleanUrl}`;

      imageHtml = `
        <div class="task-image-box ${alignClass} ${sizeClass}">
          <div class="img-shield-wrapper">
            <div class="img-shield-overlay"></div>
            <img src="${escapeHtml(cleanUrl)}" class="task-img-protected task-image" alt="Иллюстрация к заданию" loading="eager" onerror="this.onerror=null; this.parentElement.parentElement.style.display='none';">
          </div>
        </div>
      `;
    }

    card.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem; border-bottom: 1px solid rgba(163, 174, 195, 0.24); padding-bottom: 0.65rem;">
        <span class="badge badge-indigo">Задание ${idx + 1}</span>
        <span class="badge" style="color: var(--muted) !important;">${t.max_score} б.</span>
      </div>

      ${(t.question_type === 'word_bank_cloze' || t.question_type === 'highlight_words') ? '' : `<div class=\"task-condition\">${renderQuestionText(t.question_text)}</div>`}
      ${imageHtml}
      <div style="margin-top: 1rem;">${inputHtml}</div>
    `;

    container.appendChild(card);
    } catch (taskErr) {
      console.error(`Ошибка отрисовки задания #${idx + 1} (${t.id}):`, taskErr);
    }
  });

  // Мгновенная отрисовка линий сопоставления
  const initMatchingLines = () => {
    document.querySelectorAll(".matching-interactive-wrap").forEach(w => {
      const tid = w.dataset.taskId;
      if (!tid) return;
      drawMatchingLines(tid);
      if (window.ResizeObserver && !w._matchingRo) {
        w._matchingRo = new ResizeObserver(() => drawMatchingLines(tid));
        w._matchingRo.observe(w);
      }
    });
  };
  if (window.initAllCustomSelects) window.initAllCustomSelects(container);
  if (window.syncAllCustomSelects) window.syncAllCustomSelects();
  initMatchingLines();
  requestAnimationFrame(initMatchingLines);
  setTimeout(initMatchingLines, 50);
  setTimeout(initMatchingLines, 200);
  document.querySelectorAll("img").forEach(img => {
    if (!img.complete) img.addEventListener("load", initMatchingLines, { once: true });
  });
  initExamPythonEditors();
}

// Обработчики изменений ответов
function _pyRunsMap() { return window._examPythonRuns || (window._examPythonRuns = new Map()); }
function _pyErrLinesMap() { return window._examPythonErrorLines || (window._examPythonErrorLines = new Map()); }

function syncExamPythonScroll(taskId) {
  const editor = document.getElementById(`python-source-${taskId}`);
  const highlight = document.getElementById(`python-highlight-${taskId}`);
  const gutter = document.getElementById(`python-gutter-${taskId}`);
  if (!editor) return;
  if (highlight) {
    highlight.scrollTop = editor.scrollTop;
    highlight.scrollLeft = editor.scrollLeft;
  }
  if (gutter) {
    gutter.scrollTop = editor.scrollTop;
  }
}

function paintExamPythonEditor(taskId) {
  const editor = document.getElementById(`python-source-${taskId}`);
  const highlight = document.getElementById(`python-highlight-${taskId}`);
  const gutter = document.getElementById(`python-gutter-${taskId}`);
  if (!editor) return;
  const code = editor.value || '';
  if (highlight && window.AssessmentPython?.highlight) {
    highlight.innerHTML = window.AssessmentPython.highlight(code);
  } else if (highlight) {
    highlight.textContent = code + '\n';
  }
  if (gutter) {
    const lineCount = Math.max(1, code.split('\n').length);
    const errLine = _pyErrLinesMap().get(taskId) || null;
    let html = '';
    for (let i = 1; i <= lineCount; i++) {
      html += `<div class="exam-py-gutter-line${errLine === i ? ' is-error' : ''}">${i}</div>`;
    }
    gutter.innerHTML = html;
  }
  syncExamPythonScroll(taskId);
}

function initExamPythonEditors() {
  const nodes = document.querySelectorAll('[data-python-task]');
  if (!nodes.length) return;
  // Silently pre-warm Pyodide in background while student works on early tasks
  window.AssessmentPython?.preload?.();
  nodes.forEach(node => {
    const taskId = node.dataset.pythonTask;
    if (taskId) paintExamPythonEditor(taskId);
  });
  // Refresh highlighting with Playground core.js once loaded
  window.AssessmentPython?.loadCore?.().then(() => {
    nodes.forEach(node => {
      const taskId = node.dataset.pythonTask;
      if (taskId) paintExamPythonEditor(taskId);
    });
  });
}

function handleExamPythonInput(taskId, textarea) {
  if (_pyErrLinesMap().has(taskId)) {
    _pyErrLinesMap().delete(taskId);
  }
  paintExamPythonEditor(taskId);
  saveAnswer(taskId, textarea.value);
}

function _replaceEditorRange(editor, taskId, newValue, selStart, selEnd = selStart) {
  editor.value = newValue;
  editor.setSelectionRange(selStart, selEnd);
  handleExamPythonInput(taskId, editor);
}

function handlePythonTab(event, taskId) {
  const control = event.ctrlKey || event.metaKey;
  if (control && event.key === 'Enter') {
    event.preventDefault();
    if (taskId) runExamPython(taskId);
    return;
  }
  if (event.isComposing) return;
  const editor = event.target;
  const value = editor.value;
  const start = editor.selectionStart;
  const end = editor.selectionEnd;

  if (event.key === 'Tab') {
    event.preventDefault();
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    if (start === end && !event.shiftKey) {
      _replaceEditorRange(editor, taskId, value.slice(0, start) + '    ' + value.slice(end), start + 4);
      return;
    }
    const lineEnd = value.indexOf('\n', end > start && value[end - 1] === '\n' ? end - 1 : end);
    const stop = lineEnd < 0 ? value.length : lineEnd;
    const lines = value.slice(lineStart, stop).split('\n');
    let delta = 0, first = 0;
    const modified = lines.map((line, i) => {
      const remove = event.shiftKey ? (line.match(/^ {1,4}|^\t/)?.[0].length || 0) : 0;
      const d = event.shiftKey ? -remove : 4;
      if (i === 0) first = d;
      delta += d;
      return event.shiftKey ? line.slice(remove) : '    ' + line;
    }).join('\n');
    _replaceEditorRange(
      editor,
      taskId,
      value.slice(0, lineStart) + modified + value.slice(stop),
      Math.max(lineStart, start + first),
      Math.max(lineStart, end + delta)
    );
    return;
  }

  if (event.key === 'Enter' && !control) {
    event.preventDefault();
    const before = value.slice(0, start);
    const currentLine = before.slice(before.lastIndexOf('\n') + 1);
    const baseIndent = (currentLine.match(/^\s*/) || [''])[0];
    const extraIndent = currentLine.trimEnd().endsWith(':') ? '    ' : '';
    const insert = '\n' + baseIndent + extraIndent;
    _replaceEditorRange(editor, taskId, before + insert + value.slice(end), start + insert.length);
  }
}

function stopExamPython(taskId) {
  _pyRunsMap().get(taskId)?.abort();
}

function _promptInlinePythonInput(outputEl, promptText, signal) {
  return new Promise((resolve, reject) => {
    outputEl.classList.remove('is-error');
    outputEl.classList.add('is-waiting');
    outputEl.textContent = '';

    const textNode = document.createTextNode(promptText || '');
    const liveInput = document.createElement('input');
    liveInput.type = 'text';
    liveInput.className = 'exam-py-live-input';
    liveInput.autocomplete = 'off';
    liveInput.spellcheck = false;
    liveInput.placeholder = 'Введите значение и нажмите Enter';

    outputEl.appendChild(textNode);
    outputEl.appendChild(liveInput);

    const onOutputClick = () => liveInput.focus();
    outputEl.addEventListener('click', onOutputClick);

    const cleanup = () => {
      outputEl.classList.remove('is-waiting');
      outputEl.removeEventListener('click', onOutputClick);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      cleanup();
      reject(new Error('Aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    liveInput.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const val = liveInput.value;
        cleanup();
        resolve(val);
      }
    });

    setTimeout(() => liveInput.focus(), 0);
  });
}

async function runExamPython(taskId) {
  if (_pyRunsMap().has(taskId)) return;
  const editor = document.getElementById(`python-source-${taskId}`);
  const output = document.getElementById(`python-output-${taskId}`);
  const run = document.getElementById(`python-run-${taskId}`);
  const stop = document.getElementById(`python-stop-${taskId}`);
  if (!editor || !output || !run || !stop) return;

  const source = editor.value;
  saveAnswer(taskId, source);
  _pyErrLinesMap().delete(taskId);
  paintExamPythonEditor(taskId);

  const controller = new AbortController();
  _pyRunsMap().set(taskId, controller);
  run.disabled = true;
  stop.disabled = false;
  output.classList.remove('is-error', 'is-waiting');
  output.textContent = window.AssessmentPython?.isReady?.() ? 'Выполнение…' : 'Загрузка Python…';

  try {
    // Zero server requests on Run — executes locally in pre-warmed Playground Pyodide worker
    const executed = await AssessmentPython.run(source, {
      signal: controller.signal,
      onState: text => {
        output.classList.remove('is-error', 'is-waiting');
        output.textContent = text;
      },
      onOutput: text => {
        output.classList.remove('is-error', 'is-waiting');
        output.textContent = text;
      },
      onInput: promptText => _promptInlinePythonInput(output, promptText, controller.signal)
    });

    if (executed.error) {
      output.classList.add('is-error');
      const prefix = executed.output ? executed.output.replace(/\n?$/, '\n') : '';
      output.textContent = prefix + executed.error;
      if (Number.isInteger(executed.errorLine)) {
        _pyErrLinesMap().set(taskId, executed.errorLine);
        paintExamPythonEditor(taskId);
      }
    } else {
      output.classList.remove('is-error');
      output.textContent = executed.output || '(Программа выполнена без вывода)';
    }
  } catch (error) {
    output.classList.add('is-error');
    output.textContent = error.name === 'AbortError'
      ? 'Выполнение остановлено'
      : AssessmentPython.errorLine({ message: error.message });
  } finally {
    _pyRunsMap().delete(taskId);
    run.disabled = false;
    stop.disabled = true;
  }
}

function handleAnswerChange(taskId, value, type, optIdx = null) {
  if (type === "single") {
    document.querySelectorAll(`[id^="opt-label-${taskId}-"]`).forEach(l => l.classList.remove("selected"));
    if (optIdx !== null) {
      const lbl = document.getElementById(`opt-label-${taskId}-${optIdx}`);
      if (lbl) lbl.classList.add("selected");
    }
  }
  saveAnswer(taskId, value);
}

function handleMultiChoiceChange(taskId, optionVal, isChecked, optIdx) {
  const lbl = document.getElementById(`opt-label-${taskId}-${optIdx}`);
  if (lbl) {
    if (isChecked) lbl.classList.add("selected");
    else lbl.classList.remove("selected");
  }

  let curVal = localDrafts[taskId] && Array.isArray(localDrafts[taskId].answer) ? [...localDrafts[taskId].answer] : [];
  if (isChecked) {
    if (!curVal.includes(optionVal)) curVal.push(optionVal);
  } else {
    curVal = curVal.filter(v => v !== optionVal);
  }
  saveAnswer(taskId, curVal);
}

function handleTrueFalseChoice(taskId, val) {
  saveAnswer(taskId, val);
  renderTasks();
}


// =========================================================================
// INTERACTIVE TASK LOGIC (Drag & Drop, Bézier Matching, Categorization, etc)
// =========================================================================

// Matching state
let matchingDragState = null;
let selectedMatchingNode = null;
const MATCHING_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1'];

function handleMatchingCardClick(taskId, item, side) {
  if (!selectedMatchingNode) {
    selectedMatchingNode = { taskId, item, side };
    highlightMatchingNode(taskId, item, side, true);
    return;
  }

  if (selectedMatchingNode.taskId !== taskId || selectedMatchingNode.side === side) {
    // Switch selection to new node
    highlightMatchingNode(selectedMatchingNode.taskId, selectedMatchingNode.item, selectedMatchingNode.side, false);
    selectedMatchingNode = { taskId, item, side };
    highlightMatchingNode(taskId, item, side, true);
    return;
  }

  // Connect left and right!
  const leftItem = selectedMatchingNode.side === "left" ? selectedMatchingNode.item : item;
  const rightItem = selectedMatchingNode.side === "right" ? selectedMatchingNode.item : item;

  let pairs = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  pairs[leftItem] = rightItem;

  highlightMatchingNode(selectedMatchingNode.taskId, selectedMatchingNode.item, selectedMatchingNode.side, false);
  selectedMatchingNode = null;

  saveAnswer(taskId, pairs);
  renderTasks();
  setTimeout(() => drawMatchingLines(taskId), 30);
}

function highlightMatchingNode(taskId, item, side, isSelected) {
  const wrap = document.getElementById(`matching-wrap-${taskId}`);
  if (!wrap) return;
  const cards = Array.from(wrap.querySelectorAll(`.matching-card[data-side="${side}"]`));
  const card = cards.find(c => c.getAttribute("data-item") === String(item));
  if (card) {
    card.classList.toggle("selected-node", isSelected);
  }
}

function removeMatchingConnection(taskId, leftItem) {
  let pairs = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  delete pairs[leftItem];
  saveAnswer(taskId, pairs);
  renderTasks();
  setTimeout(() => drawMatchingLines(taskId), 30);
}

function startMatchingDrag(e, taskId, item, side) {
  e.preventDefault();
  matchingDragState = { taskId, item, side, startX: e.clientX, startY: e.clientY };
  
  const moveHandler = (ev) => {
    if (!matchingDragState) return;
    drawMatchingDragPreview(taskId, item, side, ev.clientX, ev.clientY);
  };

  const upHandler = (ev) => {
    window.removeEventListener("pointermove", moveHandler);
    window.removeEventListener("pointerup", upHandler);
    
    // Clear drag preview line
    const wrap = document.getElementById(`matching-wrap-${taskId}`);
    if (wrap) {
      const p = wrap.querySelector(".matching-drag-preview");
      if (p) p.remove();
    }

    if (!matchingDragState) return;
    const targetEl = document.elementFromPoint(ev.clientX, ev.clientY);
    const targetCard = targetEl ? targetEl.closest(".matching-card") : null;
    
    if (targetCard && targetCard.dataset.taskId === taskId) {
      const targetSide = targetCard.dataset.side;
      const targetItem = targetCard.dataset.item;
      if (targetSide !== side) {
        const leftItem = side === "left" ? item : targetItem;
        const rightItem = side === "right" ? item : targetItem;
        let pairs = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
        pairs[leftItem] = rightItem;
        saveAnswer(taskId, pairs);
        renderTasks();
        setTimeout(() => drawMatchingLines(taskId), 30);
      }
    }
    matchingDragState = null;
  };

  window.addEventListener("pointermove", moveHandler);
  window.addEventListener("pointerup", upHandler);
}

function drawMatchingDragPreview(taskId, item, side, mouseX, mouseY) {
  const wrap = document.getElementById(`matching-wrap-${taskId}`);
  const svg = document.getElementById(`matching-svg-${taskId}`);
  if (!wrap || !svg) return;

  const pins = Array.from(wrap.querySelectorAll(`.matching-pin[data-side="${side}"]`));
  const pin = pins.find(p => p.getAttribute("data-item") === String(item));
  if (!pin) return;

  const wRect = wrap.getBoundingClientRect();
  const pRect = pin.getBoundingClientRect();
  const x1 = pRect.left + pRect.width / 2 - wRect.left;
  const y1 = pRect.top + pRect.height / 2 - wRect.top;
  const x2 = mouseX - wRect.left;
  const y2 = mouseY - wRect.top;

  const dx = Math.max(30, Math.abs(x2 - x1) * 0.45);
  const d = side === "left" 
    ? `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
    : `M ${x1} ${y1} C ${x1 - dx} ${y1}, ${x2 + dx} ${y2}, ${x2} ${y2}`;

  let previewPath = svg.querySelector(".matching-drag-preview");
  if (!previewPath) {
    previewPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    previewPath.setAttribute("class", "matching-drag-preview");
    previewPath.setAttribute("stroke", "#3b82f6");
    previewPath.setAttribute("stroke-width", "3");
    previewPath.setAttribute("stroke-dasharray", "6 4");
    previewPath.setAttribute("stroke-linecap", "round");
    previewPath.setAttribute("fill", "none");
    svg.appendChild(previewPath);
  }
  previewPath.setAttribute("d", d);
}

function drawMatchingLines(taskId) {
  try {
    const wrap = document.getElementById(`matching-wrap-${taskId}`);
    const svg = document.getElementById(`matching-svg-${taskId}`);
    if (!wrap || !svg) return;

    const pairs = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? localDrafts[taskId].answer : {};
    svg.innerHTML = "";

    const wRect = wrap.getBoundingClientRect();
    if (!wRect.width || !wRect.height) {
      setTimeout(() => drawMatchingLines(taskId), 50);
      return;
    }
    svg.setAttribute("viewBox", `0 0 ${wRect.width} ${wRect.height}`);

    const leftPins = Array.from(wrap.querySelectorAll('.matching-pin[data-side="left"]'));
    const rightPins = Array.from(wrap.querySelectorAll('.matching-pin[data-side="right"]'));

    let colorIdx = 0;
    for (const [leftItem, rightItem] of Object.entries(pairs)) {
      if (!rightItem) continue;
      const leftPin = leftPins.find(p => p.getAttribute("data-item") === String(leftItem));
      const rightPin = rightPins.find(p => p.getAttribute("data-item") === String(rightItem));
      if (!leftPin || !rightPin) continue;

      const lpRect = leftPin.getBoundingClientRect();
      const rpRect = rightPin.getBoundingClientRect();

      const x1 = lpRect.left + lpRect.width / 2 - wRect.left;
      const y1 = lpRect.top + lpRect.height / 2 - wRect.top;
      const x2 = rpRect.left + rpRect.width / 2 - wRect.left;
      const y2 = rpRect.top + rpRect.height / 2 - wRect.top;

      const dx = Math.max(35, Math.abs(x2 - x1) * 0.45);
      const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

      const color = MATCHING_COLORS[colorIdx % MATCHING_COLORS.length];
      colorIdx++;

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", "3.5");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("fill", "none");
      path.setAttribute("title", "Нажмите, чтобы удалить связь");
      path.style.cursor = "pointer";
      path.onclick = (e) => {
        e.stopPropagation();
        removeMatchingConnection(taskId, leftItem);
      };
      svg.appendChild(path);
    }
  } catch (err) {
    console.error(`Ошибка отрисовки стрелок для ${taskId}:`, err);
  }
}
// Window resize listener for matching lines
window.addEventListener("resize", () => {
  document.querySelectorAll(".matching-interactive-wrap").forEach(wrap => {
    const tid = wrap.dataset.taskId;
    if (tid) drawMatchingLines(tid);
  });
});

// Ordering Drag and Drop
let orderingDragSrc = null;

let orderingPlaceholder = null;

function handleOrderingDragStart(e, taskId, idx) {
  orderingDragSrc = { taskId, idx, el: e.currentTarget };
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", String(idx));
  setTimeout(() => {
    if (e.target) e.target.classList.add("dragging");
  }, 0);

  // Создаем элемент «пустой тени» (ghost placeholder)
  if (!orderingPlaceholder) {
    orderingPlaceholder = document.createElement("div");
    orderingPlaceholder.className = "ordering-placeholder";
  }
}

function handleOrderingDragOver(e, taskId) {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  if (!orderingDragSrc || orderingDragSrc.taskId !== taskId) return;

  const container = document.getElementById(`ordering-list-${taskId}`);
  if (!container || !orderingPlaceholder) return;

  const targetItem = e.target.closest(".ordering-item");
  if (!targetItem || targetItem === orderingDragSrc.el) return;

  const rect = targetItem.getBoundingClientRect();
  const midY = rect.top + rect.height / 2;

  if (e.clientY < midY) {
    container.insertBefore(orderingPlaceholder, targetItem);
  } else {
    container.insertBefore(orderingPlaceholder, targetItem.nextSibling);
  }
}

function handleOrderingDrop(e, taskId) {
  e.preventDefault();
  if (!orderingDragSrc || orderingDragSrc.taskId !== taskId) return;

  const container = document.getElementById(`ordering-list-${taskId}`);
  if (!container || !orderingPlaceholder || !orderingPlaceholder.parentNode) {
    handleOrderingDragEnd(e);
    return;
  }

  // Находим позицию плейсхолдера среди карточек
  const items = Array.from(container.children);
  let targetIdx = items.indexOf(orderingPlaceholder);

  // Если целевая позиция шла после исходной, корректируем индекс
  if (targetIdx > orderingDragSrc.idx) {
    targetIdx -= 1;
  }

  if (orderingPlaceholder.parentNode) {
    orderingPlaceholder.parentNode.removeChild(orderingPlaceholder);
  }

  const srcIdx = orderingDragSrc.idx;
  orderingDragSrc = null;

  if (srcIdx !== targetIdx && targetIdx >= 0) {
    const t = currentTasks.find(x => x.id === taskId);
    if (t) {
      let cur = localDrafts[taskId] && Array.isArray(localDrafts[taskId].answer) ? [...localDrafts[taskId].answer] : [...(t.options || [])];
      const moved = cur.splice(srcIdx, 1)[0];
      cur.splice(targetIdx, 0, moved);
      saveAnswer(taskId, cur);
      renderTasks();
    }
  } else {
    renderTasks();
  }
}

function handleOrderingDragEnd(e) {
  if (e.target) e.target.classList.remove("dragging");
  if (orderingPlaceholder && orderingPlaceholder.parentNode) {
    orderingPlaceholder.parentNode.removeChild(orderingPlaceholder);
  }
  orderingDragSrc = null;
}

// Categorization (Group Classification)
let selectedClassCard = null;

function handleCardDragStart(e, taskId, item) {
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", JSON.stringify({ taskId, item }));
  e.currentTarget.classList.add("dragging");
}

function handleCategoryDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  const bucket = e.currentTarget.closest(".categorize-bucket");
  if (bucket) bucket.classList.add("drag-over");
}

function handleCategoryDragLeave(e) {
  const bucket = e.currentTarget.closest(".categorize-bucket");
  if (bucket) bucket.classList.remove("drag-over");
}

function handleCategoryDrop(e, taskId, categoryName) {
  e.preventDefault();
  const bucket = e.currentTarget.closest(".categorize-bucket");
  if (bucket) bucket.classList.remove("drag-over");

  let data = null;
  try {
    data = JSON.parse(e.dataTransfer.getData("text/plain"));
  } catch (err) {
    return;
  }
  if (!data || data.taskId !== taskId) return;

  let classes = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  if (categoryName) {
    classes[data.item] = categoryName;
  } else {
    delete classes[data.item];
  }
  saveAnswer(taskId, classes);
  renderTasks();
}

function handleClassCardClick(taskId, item) {
  if (selectedClassCard && selectedClassCard.taskId === taskId && selectedClassCard.item === item) {
    selectedClassCard = null;
  } else {
    selectedClassCard = { taskId, item };
  }
  renderTasks();
}

function handleCategoryBucketClick(taskId, catName) {
  if (!selectedClassCard || selectedClassCard.taskId !== taskId) return;
  let classes = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  classes[selectedClassCard.item] = catName;
  selectedClassCard = null;
  saveAnswer(taskId, classes);
  renderTasks();
}

// Odd One Out
function handleOddOneOutChoice(taskId, item, isMulti = false) {
  let saved = localDrafts[taskId]?.answer;
  if (isMulti) {
    let arr = Array.isArray(saved) ? [...saved] : (saved ? [saved] : []);
    if (arr.includes(item)) {
      arr = arr.filter(x => x !== item);
    } else {
      arr.push(item);
    }
    saveAnswer(taskId, arr);
  } else {
    const val = saved === item ? null : item;
    saveAnswer(taskId, val);
  }
  renderTasks();
}

// Word Bank Cloze
let selectedClozeChip = null;

function handleClozeChipDragStart(e, taskId, word) {
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", JSON.stringify({ taskId, word }));
  e.currentTarget.classList.add("dragging");
}

function handleClozeSlotDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
  e.currentTarget.classList.add("drag-over");
}

function handleClozeSlotDragLeave(e) {
  e.currentTarget.classList.remove("drag-over");
}

function handleClozeSlotDrop(e, taskId, slotId) {
  e.preventDefault();
  e.currentTarget.classList.remove("drag-over");
  let data = null;
  try {
    data = JSON.parse(e.dataTransfer.getData("text/plain"));
  } catch (err) {
    return;
  }
  if (!data || data.taskId !== taskId) return;

  let saved = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  saved[slotId] = data.word;
  saveAnswer(taskId, saved);
  renderTasks();
}

function handleClozeChipClick(taskId, word) {
  if (selectedClozeChip && selectedClozeChip.taskId === taskId && selectedClozeChip.word === word) {
    selectedClozeChip = null;
  } else {
    selectedClozeChip = { taskId, word };
  }
  renderTasks();
}

function handleClozeSlotClick(taskId, slotId) {
  let saved = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  if (saved[slotId]) {
    // Remove filled word
    delete saved[slotId];
    saveAnswer(taskId, saved);
    renderTasks();
    return;
  }
  if (selectedClozeChip && selectedClozeChip.taskId === taskId) {
    saved[slotId] = selectedClozeChip.word;
    selectedClozeChip = null;
    saveAnswer(taskId, saved);
    renderTasks();
  }
}

// Boolean Matrix
function handleMatrixChoice(taskId, statement, column) {
  let saved = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  saved[statement] = column;
  saveAnswer(taskId, saved);
  renderTasks();
}

// Hotspot
function handleHotspotChoice(taskId, pin, isMulti = false) {
  let saved = localDrafts[taskId]?.answer;
  if (isMulti) {
    let arr = Array.isArray(saved) ? [...saved] : (saved ? [saved] : []);
    if (arr.includes(pin)) {
      arr = arr.filter(x => x !== pin);
    } else {
      arr.push(pin);
    }
    saveAnswer(taskId, arr);
  } else {
    const val = saved === pin ? null : pin;
    saveAnswer(taskId, val);
  }
  renderTasks();
}

// Highlight Words
function handleHighlightWordToggle(taskId, word) {
  let saved = Array.isArray(localDrafts[taskId]?.answer) ? [...localDrafts[taskId].answer] : [];
  if (saved.includes(word)) {
    saved = saved.filter(w => w !== word);
  } else {
    saved.push(word);
  }
  saveAnswer(taskId, saved);
  renderTasks();
}

// Draw matching lines after renderTasks
const origRenderTasks = window.renderTasks;

function moveOrderItem(taskId, itemIdx, direction) {
  const t = currentTasks.find(x => x.id === taskId);
  if (!t) return;
  let cur = localDrafts[taskId] && Array.isArray(localDrafts[taskId].answer) ? [...localDrafts[taskId].answer] : (t.options || []);
  const targetIdx = itemIdx + direction;
  if (targetIdx < 0 || targetIdx >= cur.length) return;

  const temp = cur[itemIdx];
  cur[itemIdx] = cur[targetIdx];
  cur[targetIdx] = temp;

  saveAnswer(taskId, cur);
  renderTasks();
}

function handleMatchingChange(taskId, leftItem, rightValue) {
  let pairs = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  pairs[leftItem] = rightValue;
  saveAnswer(taskId, pairs);
}

function handleGroupAssign(taskId, item, category) {
  let classes = localDrafts[taskId] && typeof localDrafts[taskId].answer === "object" ? { ...localDrafts[taskId].answer } : {};
  classes[item] = category;
  saveAnswer(taskId, classes);
  renderTasks();
}

// Автосохранение ответов на сервер с надежной защитой
let saveDebounceTimers = {};

function saveAnswer(taskId, answer) {
  const curVersion = (localDrafts[taskId] ? localDrafts[taskId].version : 0) + 1;
  localDrafts[taskId] = { answer, version: curVersion, synced: false };

  try {
    localStorage.setItem(`bagalau_draft_${launchId}`, JSON.stringify(localDrafts));
  } catch (e) {}

  updateProgressIndicator();
  setSaveStatus("saving");

  if (saveDebounceTimers[taskId]) {
    clearTimeout(saveDebounceTimers[taskId]);
  }

  saveDebounceTimers[taskId] = setTimeout(async () => {
    const token = getStudentToken();
    try {
      const res = await fetch("/api/student/save", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Attempt-Token": token
        },
        body: JSON.stringify({ task_id: taskId, answer: answer, version: curVersion })
      });
      const data = await res.json();

      if (!res.ok) {
        setSaveStatus("offline");
        return;
      }

      if (data.ok) {
        if (localDrafts[taskId] && localDrafts[taskId].version === curVersion) {
          localDrafts[taskId].version = data.version;
          localDrafts[taskId].synced = true;
        }
        setSaveStatus("saved");
      }
    } catch (err) {
      setSaveStatus("offline");
    }
  }, 350);
}

function setSaveStatus(state) {
  const ind = document.getElementById("save-indicator");
  if (!ind) return;

  ind.className = `save-indicator ${state}`;
  if (state === "saving") ind.textContent = "Сохранение...";
  else if (state === "saved") ind.textContent = "✓ Сохранено";
  else if (state === "offline") ind.textContent = "⚠ Локально сохранено";
}

function updateProgressIndicator() {
  const total = currentTasks.length;
  let answered = 0;
  currentTasks.forEach(t => {
    const d = localDrafts[t.id];
    if (d && d.answer !== null && d.answer !== "" && (!Array.isArray(d.answer) || d.answer.length > 0)) {
      answered++;
    }
  });

  const pct = total > 0 ? Math.round(answered / total * 100) : 0;
  const bar = document.getElementById("progress-fill");
  if (bar) bar.style.width = `${pct}%`;
  const text = document.getElementById("progress-text");
  if (text) text.textContent = `${answered} из ${total}`;
}

// Серверный таймер
function startTimer(serverDeadlineIso, startedAtIso) {
  if (timerInterval) clearInterval(timerInterval);
  const box = document.getElementById("timer-box");
  const text = document.getElementById("timer-text");
  const pill = document.getElementById("timer-pill");
  if (box) box.style.display = "block";
  // Never fall back to the phone's wall clock, even if synchronization failed.
  if (serverNowMs() === null) {
    currentRemainingSeconds = null;
    if (text) text.textContent = "—";
    return;
  }

  let deadline = null;
  if (serverDeadlineIso) {
    const safeIso = String(serverDeadlineIso).replace(" ", "T");
    const parsed = new Date(safeIso).getTime();
    if (!isNaN(parsed) && parsed > 0) {
      deadline = parsed;
    }
  }

  if (deadline !== null) {
    const update = () => {
      const now = serverNowMs();
      const diffSec = Math.ceil((deadline - now) / 1000);
      currentRemainingSeconds = diffSec;

      if (diffSec <= 0) {
        clearInterval(timerInterval);
        if (text) text.textContent = "00:00";
        submitWork(true);
        return;
      }

      const m = Math.floor(diffSec / 60);
      const s = diffSec % 60;
      const str = `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
      if (text) text.textContent = str;

      if (pill) {
        if (diffSec <= 300) pill.classList.add("danger");
        else pill.classList.remove("danger");
      }
    };
    timerInterval = setInterval(update, 1000);
    update();
  } else {
    // Секундомер потраченного времени (если дедлайн не задан)
    const startMs = startedAtIso ? new Date(startedAtIso).getTime() : serverNowMs();
    const update = () => {
      const now = serverNowMs();
      const diffSec = Math.max(0, Math.floor((now - startMs) / 1000));
      currentRemainingSeconds = diffSec;
      const m = Math.floor(diffSec / 60);
      const s = diffSec % 60;
      if (text) text.textContent = `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
      if (pill) pill.classList.remove("danger");
    };
    update();
    timerInterval = setInterval(update, 1000);
  }
}

let lastContentHash = null;

function showLiveUpdateToast(msg) {
  let toast = document.getElementById("student-live-update-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "student-live-update-toast";
    toast.className = "student-tab-warning-toast";
    toast.style.borderColor = "var(--variant-accent, #536dfe)";
    document.body.appendChild(toast);
  }
  toast.innerHTML = `
    <span style="font-size: 1.25rem;">✨</span>
    <span style="font-size: 0.9rem; font-weight: 600; color: var(--text);">${msg}</span>
  `;
  toast.style.display = "flex";
  setTimeout(() => {
    if (toast) toast.style.display = "none";
  }, 4000);
}

async function handleLiveTeacherUpdates(data) {
  if (!data) return;
  syncServerClock(data);

  // 1. Обновление цвета оформления в реальном времени
  if (data.bg_color) {
    if (currentAttempt) {
      currentAttempt.bg_color = data.bg_color;
      currentAttempt.bg_color_v1 = data.bg_color_v1;
      currentAttempt.bg_color_v2 = data.bg_color_v2;
    }
    applyCustomBgColor(data.bg_color);
    const varNum = currentAttempt?.variant || "1";
    const varBg = varNum === "2" ? (data.bg_color_v2 || "#E6F4EA") : (data.bg_color_v1 || "#FCE8E6");
    const dot1 = document.getElementById("var-dot-1");
    const dot2 = document.getElementById("var-dot-2");
    if (dot1 && data.bg_color_v1) dot1.style.background = data.bg_color_v1;
    if (dot2 && data.bg_color_v2) dot2.style.background = data.bg_color_v2;
    const introBadge = document.getElementById("intro-variant-badge");
    if (introBadge) introBadge.style.background = varBg;
    const stuBadge = document.getElementById("student-variant-badge");
    if (stuBadge) stuBadge.style.background = varBg;
  }

  // 2. Обновление времени и дедлайна
  if (data.duration_minutes !== undefined && data.duration_minutes !== null) {
    if (currentAttempt) currentAttempt.duration_minutes = data.duration_minutes;
    const introDur = document.getElementById("intro-duration");
    if (introDur) {
      introDur.textContent = data.duration_minutes ? `${data.duration_minutes} мин` : "Без ограничения";
    }
  }
  if (Object.prototype.hasOwnProperty.call(data, "server_deadline") && isExamActive) {
    if (currentAttempt) currentAttempt.server_deadline = data.server_deadline;
    startTimer(data.server_deadline, currentAttempt?.started_at);
  }

  // 3. Обновление заданий без потери введенных ответов
  const token = getStudentToken();
  if (token) {
    try {
      const res = await fetch("/api/student/attempt", {
        headers: { "X-Attempt-Token": token }
      });
      if (res.ok) {
        const fresh = await res.json();
        if (fresh && fresh.tasks) {
          if (currentAttempt) currentAttempt.tasks = fresh.tasks;
          currentTasks = fresh.tasks;

          if (isExamActive) {
            // Сохраняем фокус активного поля ввода
            const activeEl = document.activeElement;
            const activeId = (activeEl && activeEl.id) ? activeEl.id : null;
            const selStart = activeEl?.selectionStart;
            const selEnd = activeEl?.selectionEnd;

            renderTasks();
            updateProgressIndicator();

            if (activeId) {
              const restoredEl = document.getElementById(activeId);
              if (restoredEl) {
                restoredEl.focus();
                if (typeof selStart === "number" && typeof selEnd === "number") {
                  try { restoredEl.setSelectionRange(selStart, selEnd); } catch (e) {}
                }
              }
            }

            showLiveUpdateToast("Учитель обновил задания и параметры работы");
          } else {
            updateIntroVariantDisplay(currentAttempt?.variant || "1");
            const introTaskCount = document.getElementById("intro-task-count");
            if (introTaskCount) introTaskCount.textContent = currentTasks.length;
          }
        }
      }
    } catch (e) {
      console.error("Live task reload error:", e);
    }
  }
}

// Канал мгновенных команд учителя через SSE (0 фоновых запросов к БД в простое)
let studentEventSource = null;
let studentEventSourceToken = null;

function startHeartbeatAndPoll() {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  const token = getStudentToken();
  if (!token) return;
  // Refresh after sleep and periodically; elapsed time between responses is monotonic.
  heartbeatInterval = setInterval(syncExamTimer, 30000);
  if (studentEventSource && studentEventSourceToken === token && studentEventSource.readyState !== 2) {
    return;
  }
  if (studentEventSource) {
    studentEventSource.close();
    studentEventSource = null;
  }
  studentEventSourceToken = token;
  const streamUrl = `/api/student/stream?token=${encodeURIComponent(token)}`;
  studentEventSource = new EventSource(streamUrl);

  studentEventSource.onmessage = async (ev) => {
    if (!ev || !ev.data) return;
    try {
      const msg = JSON.parse(ev.data);
      const evt = msg.event;
      const payload = msg.data || {};

      if (evt === "student_results_visibility_changed") {
        await loadStudentResults();
        return;
      }

      if ((evt === "launch_settings_updated" || (evt === "student_action_applied" && payload.action === "add_time")) && isExamActive) {
        const res = await fetch("/api/student/heartbeat", {
          method: "POST",
          headers: { "X-Attempt-Token": token }
        });
        if (res.ok) {
          const data = await res.json();
          await handleLiveTeacherUpdates(data);
        }
        return;
      }

      if (evt === "student_action_applied" && payload.action === "set_variant") {
        await checkExistingAttempt();
        if (payload.variant) {
          showLiveUpdateToast(`Учитель назначил вам Вариант ${payload.variant}`);
        }
        return;
      }

      await checkExistingAttempt();
    } catch (e) {}
  };
}

let timerSyncPending = false;
async function syncExamTimer() {
  if (!isExamActive || timerSyncPending) return;
  timerSyncPending = true;
  try {
    const res = await fetch("/api/student/heartbeat", {
      method: "POST",
      headers: { "X-Attempt-Token": getStudentToken() },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return;
    const data = await res.json();
    syncServerClock(data);
    if (!isExamActive) return;
    if (data.status !== "in_progress") {
      await checkExistingAttempt();
      return;
    }
    currentAttempt.server_deadline = data.server_deadline;
    startTimer(data.server_deadline, currentAttempt.started_at);
  } catch (e) {
    // Keep the last server clock; offline time cannot cause an early submission.
  } finally {
    timerSyncPending = false;
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) syncExamTimer();
});

// =========================================================================
// ПЕРЕМЕЩАЕМЫЙ КАЛЬКУЛЯТОР (DRAGGABLE FLOATING CALCULATOR)
// =========================================================================
let calcExpression = "0";
let calcPosInitialized = false;

function toggleCalculator() {
  const p = document.getElementById("calc-popup");
  if (!p) return;
  const isHidden = (p.style.display === "none" || !p.style.display);
  if (isHidden) {
    p.style.display = "block";
    if (!calcPosInitialized) {
      // Начальное положение: справа вверху, не перекрывая верхнюю строку
      const top = 72;
      const right = 20;
      const targetLeft = Math.max(10, window.innerWidth - (p.offsetWidth || 280) - right);
      p.style.left = targetLeft + "px";
      p.style.top = top + "px";
      p.style.right = "auto";
      calcPosInitialized = true;
    }
  } else {
    p.style.display = "none";
  }
}

function initDraggableCalculator() {
  const popup = document.getElementById("calc-popup");
  const handle = document.getElementById("calc-drag-handle") || popup?.querySelector(".calc-popup-header");
  if (!popup || !handle) return;

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;

  function onDragStart(e) {
    if (e.target.closest(".calc-close-btn")) return;

    isDragging = true;
    const clientX = e.type.startsWith("touch") ? e.touches[0].clientX : e.clientX;
    const clientY = e.type.startsWith("touch") ? e.touches[0].clientY : e.clientY;

    startX = clientX;
    startY = clientY;

    const rect = popup.getBoundingClientRect();
    startLeft = rect.left;
    startTop = rect.top;

    popup.style.left = startLeft + "px";
    popup.style.top = startTop + "px";
    popup.style.right = "auto";
    popup.style.bottom = "auto";

    handle.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    document.body.style.webkitUserSelect = "none";

    window.addEventListener("mousemove", onDragMove, { passive: false });
    window.addEventListener("mouseup", onDragEnd);
    window.addEventListener("touchmove", onDragMove, { passive: false });
    window.addEventListener("touchend", onDragEnd);

    if (e.cancelable) e.preventDefault();
  }

  function onDragMove(e) {
    if (!isDragging) return;
    const clientX = e.type.startsWith("touch") ? e.touches[0].clientX : e.clientX;
    const clientY = e.type.startsWith("touch") ? e.touches[0].clientY : e.clientY;

    const deltaX = clientX - startX;
    const deltaY = clientY - startY;

    let newLeft = startLeft + deltaX;
    let newTop = startTop + deltaY;

    const minX = 8;
    const maxX = Math.max(8, window.innerWidth - popup.offsetWidth - 8);
    const minY = 8;
    const maxY = Math.max(8, window.innerHeight - popup.offsetHeight - 8);

    newLeft = Math.min(Math.max(minX, newLeft), maxX);
    newTop = Math.min(Math.max(minY, newTop), maxY);

    popup.style.left = newLeft + "px";
    popup.style.top = newTop + "px";

    if (e.cancelable) e.preventDefault();
  }

  function onDragEnd() {
    isDragging = false;
    handle.style.cursor = "grab";
    document.body.style.userSelect = "";
    document.body.style.webkitUserSelect = "";

    window.removeEventListener("mousemove", onDragMove);
    window.removeEventListener("mouseup", onDragEnd);
    window.removeEventListener("touchmove", onDragMove);
    window.removeEventListener("touchend", onDragEnd);
  }

  handle.addEventListener("mousedown", onDragStart);
  handle.addEventListener("touchstart", onDragStart, { passive: false });
}

function calcInput(char) {
  if (calcExpression === "0" && !isNaN(char)) {
    calcExpression = char;
  } else if (calcExpression === "Ошибка") {
    calcExpression = char;
  } else {
    calcExpression += char;
  }
  updateCalcDisplay();
}

function calcClear() {
  calcExpression = "0";
  updateCalcDisplay();
}

function calcBackspace() {
  if (calcExpression.length <= 1 || calcExpression === "Ошибка") {
    calcExpression = "0";
  } else {
    calcExpression = calcExpression.slice(0, -1);
  }
  updateCalcDisplay();
}

function calcEqual() {
  try {
    const sanitized = calcExpression.replace(/[^0-9+\-*/().]/g, '');
    const res = Function(`'use strict'; return (${sanitized})`)();
    calcExpression = String(Math.round(res * 10000) / 10000);
  } catch (e) {
    calcExpression = "Ошибка";
  }
  updateCalcDisplay();
}

function updateCalcDisplay() {
  const d = document.getElementById("calc-display");
  if (d) d.value = calcExpression;
}

// =========================================================================
// ОТПРАВКА РАБОТЫ И МГНОВЕННЫЙ ПОКАЗ РЕЗУЛЬТАТОВ
// =========================================================================
document.getElementById("btn-submit-exam").addEventListener("click", () => {
  const unanswered = currentTasks.filter(t => {
    const d = localDrafts[t.id];
    return !d || d.answer === null || d.answer === "" || (Array.isArray(d.answer) && d.answer.length === 0);
  }).length;
  const message = unanswered > 0
    ? `Осталось неотвеченных заданий: ${unanswered}. После отправки изменить ответы будет нельзя.`
    : "После отправки изменить ответы будет нельзя.";
  const msgEl = document.getElementById("student-submit-confirm-message");
  const modal = document.getElementById("student-submit-confirm-modal");
  if (msgEl) msgEl.textContent = message;
  if (modal) modal.style.display = "flex";
});

function hideSubmitConfirm() {
  const modal = document.getElementById("student-submit-confirm-modal");
  if (modal) modal.style.display = "none";
}

function confirmStudentSubmit() {
  hideSubmitConfirm();
  submitWork(false);
}

// Сбор всех ответов для надёжной атомарной сдачи
function collectAllAnswers() {
  const answers = {};
  if (localDrafts && typeof localDrafts === "object") {
    for (const [taskId, draft] of Object.entries(localDrafts)) {
      if (draft && draft.answer !== undefined && draft.answer !== null) {
        answers[taskId] = draft.answer;
      }
    }
  }

  // Также сканируем DOM для актуализации значений
  if (Array.isArray(currentTasks)) {
    currentTasks.forEach(t => {
      const tId = t.id;
      if (t.question_type === 'logic_circuit' && window.LogicTasks?.snapshot) {
        const current = LogicTasks.snapshot(tId);
        if (current !== undefined) answers[tId] = current;
      } else if (t.question_type === "single_choice") {
        const checked = document.querySelector(`input[name="task-${tId}"]:checked`);
        if (checked && checked.value) {
          answers[tId] = checked.value;
        }
      } else if (t.question_type === "number" || t.question_type === "fill_blank" || t.question_type === "short_text") {
        const inp = document.getElementById(`input-task-${tId}`);
        if (inp && inp.value !== undefined && inp.value !== "") {
          answers[tId] = inp.value;
        }
      }
    });
  }

  return answers;
}

function showSubmissionErrorBanner(msg) {
  let errBox = document.getElementById("submission-error-banner");
  if (!errBox) {
    errBox = document.createElement("div");
    errBox.id = "submission-error-banner";
    errBox.style.cssText = "margin: 1rem 0; padding: 14px 18px; border-radius: 8px; background: #FEF2F2; border: 1.5px solid #F87171; color: #991B1B; font-size: 0.95rem; line-height: 1.4;";
    const submitBtn = document.getElementById("btn-submit-exam");
    if (submitBtn && submitBtn.parentNode) {
      submitBtn.parentNode.insertBefore(errBox, submitBtn);
    }
  }
  errBox.innerHTML = `
    <div style="display: flex; align-items: flex-start; gap: 10px;">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--amber)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <div>
        <strong>Не удалось отправить работу на сервер:</strong> ${escapeHtml(msg)}<br>
        <span style="color: #4B5563; font-size: 0.88rem;">Ваши ответы надёжно сохранены в браузере. Проверьте подключение к сети и нажмите кнопку <b>«Повторить отправку»</b> ниже.</span>
      </div>
    </div>
  `;
  errBox.scrollIntoView({ behavior: "smooth", block: "center" });
}

function clearSubmissionErrorBanner() {
  const errBox = document.getElementById("submission-error-banner");
  if (errBox) errBox.remove();
}

async function submitWork(isAutoExpired = false) {
  const token = getStudentToken();
  const submitBtn = document.getElementById("btn-submit-exam");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Отправка ответов...";
  }

  // Очищаем отложенные таймеры фонового автосохранения
  for (const tid in saveDebounceTimers) {
    clearTimeout(saveDebounceTimers[tid]);
  }

  const allAnswers = collectAllAnswers();

  // Retry-петля: до 3 попыток при сбоях сети/LAN
  const maxRetries = 3;
  let lastError = null;
  let successData = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (submitBtn) {
        submitBtn.textContent = attempt === 1 ? "Отправка ответов..." : `Повтор отправки (${attempt}/${maxRetries})...`;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 75000);

      const res = await fetch("/api/student/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Attempt-Token": token
        },
        body: JSON.stringify({
          final_confirmation: true,
          auto_expired: isAutoExpired,
          answers: allAnswers
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || `Ошибка сервера (${res.status})`);
      }

      successData = await res.json();
      if (successData.status === "in_progress") {
        syncServerClock(successData);
        currentAttempt.server_deadline = successData.server_deadline;
        startTimer(successData.server_deadline, currentAttempt.started_at);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Завершить работу";
        }
        return;
      }
      break;
    } catch (err) {
      console.warn(`Попытка ${attempt} отправки не удалась:`, err);
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise(r => setTimeout(r, attempt * 1000));
      }
    }
  }

  if (successData) {
    clearSubmissionErrorBanner();

    if (timerInterval) clearInterval(timerInterval);
    if (heartbeatInterval) clearInterval(heartbeatInterval);

    try {
      if (currentAttempt.id) {
        localStorage.setItem(`bagalau_submission_${currentAttempt.id}`, JSON.stringify({
          submitted_at: successData.submitted_at, answers: allAnswers
        }));
      }
      localStorage.removeItem(`bagalau_draft_${launchId}`);
    } catch (e) {}

    currentAttempt.status = successData.status;
    currentAttempt.confirmation_code = successData.confirmation_code;
    currentAttempt.submitted_at = successData.submitted_at;
    currentAttempt.completed_count = successData.completed_count;
    currentAttempt.total_tasks = successData.total_tasks;
    currentAttempt.time_spent_seconds = successData.time_spent_seconds;
    currentAttempt.total_score = successData.total_score;
    currentAttempt.max_score = successData.max_score;

    showSubmissionSuccessScreen(successData);
  } else {
    const errorMsg = lastError?.name === "AbortError"
      ? "Превышено время ожидания ответа от сервера."
      : (lastError?.message || "Сеть временно недоступна");

    showSubmissionErrorBanner(errorMsg);

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Повторить отправку";
    }
  }
}

// Экран успешной сдачи с мгновенными баллами и статистикой
function showSubmissionSuccessScreen(data = null) {
  isExamActive = false;
  document.body.classList.remove("exam-unfocused");
  showScreen("screen-submitted");
  const confBadge = document.getElementById("conf-code-badge");
  if (confBadge) confBadge.textContent = currentAttempt.confirmation_code || "";
  const confTime = document.getElementById("conf-time-text");
  if (confTime) {
    confTime.textContent = currentAttempt.submitted_at 
      ? new Date(currentAttempt.submitted_at).toLocaleTimeString() 
      : "Только что";
  }

  const completed = (data && data.completed_count !== undefined) ? data.completed_count : (currentAttempt.completed_count || 0);
  const totalTasks = (data && data.total_tasks !== undefined) ? data.total_tasks : (currentAttempt.total_tasks || currentTasks.length);
  const totalScore = (data && data.total_score !== undefined) ? data.total_score : (currentAttempt.total_score || 0);
  const maxScore = (data && data.max_score !== undefined) ? data.max_score : (currentAttempt.max_score || 0);
  const timeSpentSec = (data && data.time_spent_seconds !== undefined) ? data.time_spent_seconds : (currentAttempt.time_spent_seconds || 0);

  const min = Math.floor(timeSpentSec / 60);
  const sec = timeSpentSec % 60;
  const timeStr = `${min} мин ${sec < 10 ? '0' : ''}${sec} сек`;

  document.getElementById("res-completed-count").textContent = `${completed} из ${totalTasks}`;
  document.getElementById("res-time-spent").textContent = timeStr;
  const pct = maxScore > 0 ? Math.round(totalScore / maxScore * 100) : 0;
  document.getElementById("res-score-badge").textContent = `${totalScore} из ${maxScore} (${pct}%)`;

  loadStudentResults();
  startHeartbeatAndPoll();
}

async function loadStudentResults() {
  const token = getStudentToken();
  try {
    const res = await fetch("/api/student/results", {
      headers: { "X-Attempt-Token": token }
    });
    if (!res.ok) return;
    const data = await res.json();

    const box = document.getElementById("results-box");
    const state = `${!!data.published}:${!!data.publish_scores}:${!!data.publish_answers}:${!!data.publish_comments}`;
    if (state === publishedResultsState) return;
    publishedResultsState = state;
    if (!data.published) {
      box.style.display = "none";
      return;
    }

    if (data.publish_answers || data.publish_comments || data.publish_scores) {
      box.style.display = "block";
      let html = `<div style="margin-top: 1.5rem; text-align: left;">
        <div class="published-results-button-wrap">
          <button type="button" id="btn-show-published-results" class="btn btn-primary published-results-button" onclick="togglePublishedResults()">Посмотреть ответы</button>
        </div>
        <div id="published-results-details" style="display: none; margin-top: 1.25rem;">
          <h4 style="margin-bottom: 1rem; font-size: 1.05rem; font-weight: 800; color: var(--text);">Разбор заданий:</h4>`;

      data.tasks.forEach((t, idx) => {
        const qType = t.question_type || "single_choice";
        const cleanQuestionText = qType === "word_bank_cloze"
          ? escapeHtml(t.question_text || "").replace(/\[(\d+)\]/g, '<span class="res-slot-tag">[$1]</span>')
          : renderQuestionText(t.question_text || "");

        const maxSc = Number(t.max_score || 0);
        const sc = t.score !== undefined && t.score !== null ? Number(t.score) : null;
        let scoreBadgeHtml = "";
        if (sc !== null) {
          const scoreClass = sc >= maxSc && maxSc > 0 ? "is-full" : (sc > 0 ? "is-partial" : "is-zero");
          scoreBadgeHtml = `<span class="res-task-score ${scoreClass}">${sc} / ${maxSc} б.</span>`;
        }

        const studentBlockHtml = renderStructuredAnswerHtml(t.student_answer, qType, false, t.correct_answer);
        const hasCorrect = t.correct_answer !== null && t.correct_answer !== undefined;
        const isFullyCorrect = sc !== null && maxSc > 0 && sc >= maxSc;
        const correctBlockHtml = (hasCorrect && !isFullyCorrect)
          ? `<div class="res-answer-section res-correct-section">
               <div class="res-answer-label correct-label">Правильный ответ:</div>
               <div class="res-answer-body">${renderStructuredAnswerHtml(t.correct_answer, qType, true, null)}</div>
             </div>`
          : "";

        html += `
          <div class="neu-panel res-task-card" style="padding: 1.25rem; margin-bottom: 1rem;">
            <div class="res-task-header">
              <span class="res-task-num">Задание ${idx + 1}</span>
              ${scoreBadgeHtml}
            </div>
            <div class="res-task-question">${cleanQuestionText}</div>
            <div class="res-answer-section ${isFullyCorrect ? 'res-user-correct' : (sc === 0 ? 'res-user-wrong' : '')}">
              <div class="res-answer-label">Ваш ответ:</div>
              <div class="res-answer-body">${studentBlockHtml}</div>
            </div>
            ${correctBlockHtml}
            ${t.explanation ? `<div class="teacher-explanation"><div class="teacher-explanation-title">Пояснение</div><div>${escapeHtml(t.explanation)}</div></div>` : ''}
            ${t.teacher_comment ? `<div class="teacher-explanation" style="margin-top:0.5rem;"><div class="teacher-explanation-title">Комментарий учителя</div><div><em>${escapeHtml(t.teacher_comment)}</em></div></div>` : ''}
          </div>
        `;
      });
      html += `</div></div>`;
      box.innerHTML = html;
    }
  } catch (e) {}
}

function isEmptyPublishedAnswer(val) {
  if (val === null || val === undefined || val === "") return true;
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === "object") return Object.keys(val).length === 0;
  return false;
}

function renderStructuredAnswerHtml(value, questionType, isCorrectKey = false, referenceCorrect = null) {
  if (questionType === 'python_code' && typeof value === 'string' && value) {
    return `<pre class="question-code"><code>${highlightQuestionCode(value)}</code></pre>`;
  }
  if (isEmptyPublishedAnswer(value)) {
    return `<span class="res-empty-text">Нет ответа</span>`;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try { value = JSON.parse(trimmed); } catch (e) {}
    }
  }

  if (typeof referenceCorrect === "string") {
    const trimmedRef = referenceCorrect.trim();
    if ((trimmedRef.startsWith("{") && trimmedRef.endsWith("}")) || (trimmedRef.startsWith("[") && trimmedRef.endsWith("]"))) {
      try { referenceCorrect = JSON.parse(trimmedRef); } catch (e) {}
    }
  }

  // 1. Объекты: Сопоставление, Классификация по группам, Таблица утверждений, Пропуски в тексте
  if (questionType === 'truth_table' || questionType === 'logic_circuit' || questionType === 'adjacency_matrix') return LogicTasks.readOnly(questionType, value);

  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (questionType === "group_classification") {
      // Группируем по категориям для наглядности
      const byCategory = {};
      entries.forEach(([item, cat]) => {
        const cName = String(cat || "Без категории");
        if (!byCategory[cName]) byCategory[cName] = [];
        byCategory[cName].push(item);
      });
      return `<div class="res-groups-grid">` + Object.entries(byCategory).map(([cat, items]) => `
        <div class="res-group-box">
          <div class="res-group-title">${escapeHtml(cat)}</div>
          <div class="res-group-items">
            ${items.map(it => {
              let mark = "";
              if (!isCorrectKey && referenceCorrect && typeof referenceCorrect === "object") {
                const ok = String(referenceCorrect[it]) === String(cat);
                mark = ok ? '<span class="res-mark ok">✓</span>' : '<span class="res-mark bad">✕</span>';
              }
              return `<div class="res-group-item">${mark}<span>${escapeHtml(it)}</span></div>`;
            }).join("")}
          </div>
        </div>
      `).join("") + `</div>`;
    }

    return `<div class="res-pairs-list">` + entries.map(([k, v]) => {
      const leftLabel = questionType === "word_bank_cloze" ? `Пропуск [${k}]` : k;
      let mark = "";
      if (!isCorrectKey && referenceCorrect && typeof referenceCorrect === "object") {
        const ok = String(referenceCorrect[k]) === String(v);
        mark = ok ? '<span class="res-mark ok">✓</span>' : '<span class="res-mark bad">✕</span>';
      }
      return `
        <div class="res-pair-row">
          <span class="res-pair-left">${escapeHtml(leftLabel)}</span>
          <span class="res-pair-arrow">→</span>
          <span class="res-pair-right">${mark}${escapeHtml(String(v))}</span>
        </div>
      `;
    }).join("") + `</div>`;
  }

  // 2. Массивы: Последовательность (ordering), Множественный выбор (multi_choice), Выделение слов (highlight_words)
  if (Array.isArray(value)) {
    if (questionType === "ordering") {
      return `<div class="res-steps-list">` + value.map((item, i) => {
        let mark = "";
        if (!isCorrectKey && Array.isArray(referenceCorrect)) {
          const ok = String(referenceCorrect[i]) === String(item);
          mark = ok ? '<span class="res-mark ok">✓</span>' : '<span class="res-mark bad">✕</span>';
        }
        return `
          <div class="res-step-row">
            <span class="res-step-idx">${i + 1}</span>
            <span class="res-step-text">${escapeHtml(String(item))}</span>
            ${mark}
          </div>
        `;
      }).join("") + `</div>`;
    }

    return `<div class="res-chips-list">` + value.map(item => {
      let mark = "";
      if (!isCorrectKey && Array.isArray(referenceCorrect)) {
        const ok = referenceCorrect.map(String).includes(String(item));
        mark = ok ? '<span class="res-mark ok">✓</span>' : '<span class="res-mark bad">✕</span>';
      }
      return `<span class="res-chip-item">${mark}${escapeHtml(String(item))}</span>`;
    }).join("") + `</div>`;
  }

  // 3. Одиночное значение
  return `<span class="res-single-val">${escapeHtml(String(value))}</span>`;
}

function formatPublishedValue(value) {
  if (Array.isArray(value)) return value.join(", ");
  if (value && typeof value === "object") {
    return Object.entries(value).map(([key, val]) => `${key} → ${val}`).join(", ");
  }
  return String(value);
}

function togglePublishedResults() {
  const details = document.getElementById("published-results-details");
  const button = document.getElementById("btn-show-published-results");
  if (!details || !button) return;
  const visible = details.style.display !== "none";
  details.style.display = visible ? "none" : "block";
  button.textContent = visible ? "Посмотреть ответы" : "Скрыть ответы";
}

function clearStudentSession() {
  clearStudentToken();
  window.location.reload();
}

function showScreen(screenId) {
  const waitingName = document.getElementById("waiting-student-name");
  if (waitingName) {
    const name = screenId === "screen-waiting-room" ? String(currentAttempt?.student_name || "").trim() : "";
    waitingName.textContent = name;
    waitingName.style.display = name ? "block" : "none";
  }
  document.querySelectorAll(".student-screen").forEach(s => s.style.display = "none");
  const el = document.getElementById(screenId);
  if (el) el.style.display = "block";
}

function showStudentStatus(title, message) {
  const waitingName = document.getElementById("waiting-student-name");
  if (waitingName) {
    waitingName.textContent = "";
    waitingName.style.display = "none";
  }
  const modal = document.getElementById("student-status-modal");
  const titleEl = document.getElementById("student-status-modal-title");
  const msgEl = document.getElementById("student-status-modal-message");
  if (!modal || !titleEl || !msgEl) return;
  titleEl.textContent = title;
  msgEl.textContent = message;
  modal.style.display = "flex";
}

function hideStudentStatus() {
  const modal = document.getElementById("student-status-modal");
  if (modal) modal.style.display = "none";
}

function showStudentStatusForError(rawMessage) {
  const message = String(rawMessage || "");
  if (message.includes("Проведение работы уже завершено")) {
    showStudentStatus("Работа завершена", "Проведение работы уже завершено.");
  } else if (message.includes("Вход на работу уже закрыт")) {
    showStudentStatus("Вход закрыт", "Вход на эту работу уже закрыт учителем.");
  } else {
    showStudentStatus("Не удалось продолжить", message || "Попробуйте ещё раз.");
  }
}

function highlightQuestionCode(source) {
  const keywords = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '));
  const builtins = new Set('print input len range int float str list dict set tuple sorted sum min max abs round enumerate zip open bool'.split(' '));
  const tokens = /("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;
  let html = '', end = 0;
  for (const match of source.matchAll(tokens)) {
    html += escapeHtml(source.slice(end, match.index));
    const token = match[0];
    const kind = /^['"]/.test(token) ? 'string' : token[0] === '#' ? 'comment'
      : /^\d/.test(token) ? 'number' : keywords.has(token) ? 'keyword' : builtins.has(token) ? 'builtin' : '';
    html += kind ? `<span class="question-code-${kind}">${escapeHtml(token)}</span>` : escapeHtml(token);
    end = match.index + token.length;
  }
  return html + escapeHtml(source.slice(end));
}

function renderQuestionText(value) {
  const text = String(value ?? '').replace(/\r\n?/g, '\n');
  const block = code => `<pre class="question-code"><code>${highlightQuestionCode(code)}</code></pre>`;
  if (/^[ \t]*```/m.test(text)) {
    let html = '', end = 0;
    const fences = /^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```[ \t]*$/gm;
    for (const match of text.matchAll(fences)) {
      html += escapeHtml(text.slice(end, match.index)) + block(match[1].replace(/\n$/, ''));
      end = match.index + match[0].length;
    }
    return html + escapeHtml(text.slice(end));
  }
  const isCode = line => /^\s*(?:[A-Za-z_]\w*\s*(?:=(?!=)|\+=|-=|\*=|\/=)|(?:print|input|len|range)\s*\(|(?:for|while|if|elif|def|class|with|try|except|else|finally)\b.*:|(?:from\s+\w+\s+import|import\s+\w+)|(?:return|raise|pass|break|continue)\b|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)+\s*\()/u.test(line);
  let html = '', code = [];
  const flush = () => { if (code.length) { html += block(code.join('\n')); code = []; } };
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    const inline = line.match(/^(.*?[?:])\s+((?:[A-Za-z_]\w*\s*=(?!=)|print\s*\().*)$/u);
    if (inline && !code.length) {
      html += escapeHtml(inline[1]) + '\n';
      code.push(inline[2]);
    } else if (isCode(line) || (code.length && (/^\s+\S/.test(line) || /^\s*(?:#|$)/.test(line)))) {
      code.push(line);
    } else {
      flush();
      html += escapeHtml(line) + (index < lines.length - 1 ? '\n' : '');
    }
  });
  flush();
  return html;
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


// =========================================================================
// КАСТОМНЫЕ НЕОМОРФНЫЕ ВЫПАДАЮЩИЕ СПИСКИ, ТОСТЫ И ПОДСКАЗКИ ЛИЧНОГО КАБИНЕТА
// =========================================================================

function showToast(message, type = "info") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `cabinet-toast toast-${type}`;
  toast.innerHTML = `<span style="flex:1;">${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}
window.showToast = showToast;
window.alert = function(msg) {
  showToast(msg, "error");
};

function initCustomSelect(select) {
  if (select?.hasAttribute('data-matrix-id')) return;
  if (select?.closest('[data-logic-id]')) return;
  if (!select || select.dataset.customized === "true") return;
  select.dataset.customized = "true";

  const container = document.createElement("div");
  container.className = "custom-select-container" + (select.classList.contains("inline-select") ? " inline-custom-select" : "");
  if (select.id) container.dataset.for = select.id;

  select.parentNode.insertBefore(container, select);
  container.appendChild(select);

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "custom-select-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");

  const label = document.createElement("span");
  label.className = "custom-select-label";

  const chevron = document.createElement("span");
  chevron.className = "custom-select-chevron";
  chevron.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`;

  trigger.appendChild(label);
  trigger.appendChild(chevron);
  container.appendChild(trigger);

  const menu = document.createElement("div");
  menu.className = "custom-select-menu";
  menu.setAttribute("role", "listbox");
  container.appendChild(menu);

  function syncOptions() {
    menu.innerHTML = "";
    const options = Array.from(select.options);
    const selectedOpt = options[select.selectedIndex] || options[0];
    label.textContent = selectedOpt ? selectedOpt.text : "";

    options.forEach((opt, idx) => {
      if (opt.value === "" && options.length > 1) return;
      const optEl = document.createElement("div");
      optEl.className = "custom-select-option" + (idx === select.selectedIndex ? " is-selected" : "");
      optEl.dataset.value = opt.value;
      optEl.innerHTML = `
        <span>${escapeHtml(opt.text)}</span>
        <span class="custom-select-check">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </span>
      `;

      optEl.addEventListener("click", (e) => {
        e.stopPropagation();
        select.value = opt.value;
        select.selectedIndex = idx;
        label.textContent = opt.text;

        menu.querySelectorAll(".custom-select-option").forEach((o) => {
          o.classList.toggle("is-selected", o.dataset.value === String(opt.value));
        });

        closeDropdown();
        select.dispatchEvent(new Event("change", { bubbles: true }));
        select.dispatchEvent(new Event("input", { bubbles: true }));
        if (typeof select.onchange === "function") {
          select.onchange.call(select, new Event("change"));
        }
      });

      menu.appendChild(optEl);
    });
  }

  select._syncCustomSelect = syncOptions;

  function toggleDropdown() {
    const isOpen = container.classList.contains("is-open");
    document.querySelectorAll(".custom-select-container.is-open").forEach((c) => {
      if (c !== container) {
        c.classList.remove("is-open");
        const t = c.querySelector(".custom-select-trigger");
        if (t) t.setAttribute("aria-expanded", "false");
      }
    });

    if (isOpen) {
      closeDropdown();
    } else {
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 260 && rect.top > 260) {
        container.classList.add("drop-up");
      } else {
        container.classList.remove("drop-up");
      }
      container.classList.add("is-open");
      trigger.setAttribute("aria-expanded", "true");
      const selected = menu.querySelector(".custom-select-option.is-selected");
      if (selected) selected.scrollIntoView({ block: "nearest" });
    }
  }

  function closeDropdown() {
    container.classList.remove("is-open");
    trigger.setAttribute("aria-expanded", "false");
  }

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleDropdown();
  });

  select.addEventListener("change", () => syncOptions());

  const observer = new MutationObserver(() => {
    syncOptions();
    setTimeout(syncOptions, 0);
  });
  observer.observe(select, { childList: true, subtree: true, attributes: true });

  syncOptions();
}

function initAllCustomSelects(root = document) {
  if (!root) return;
  const selects = (root.tagName === "SELECT") ? [root] : Array.from(root.querySelectorAll("select"));
  selects.forEach(initCustomSelect);
}

function syncAllCustomSelects() {
  document.querySelectorAll("select[data-customized='true']").forEach(s => {
    if (typeof s._syncCustomSelect === "function") s._syncCustomSelect();
  });
}

window.initAllCustomSelects = initAllCustomSelects;
window.syncAllCustomSelects = syncAllCustomSelects;

document.addEventListener("click", (e) => {
  if (!e.target.closest(".custom-select-container")) {
    document.querySelectorAll(".custom-select-container.is-open").forEach((c) => {
      c.classList.remove("is-open");
      const t = c.querySelector(".custom-select-trigger");
      if (t) t.setAttribute("aria-expanded", "false");
    });
  }
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => initAllCustomSelects());
} else {
  initAllCustomSelects();
}
