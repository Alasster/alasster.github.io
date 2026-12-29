#!/usr/bin/env python3
"""Генератор данных (q3-data-*.js) и HTML-страниц для 50 уроков 3 четверти."""
from __future__ import annotations
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CURRICULUM_JSON = Path(r"C:\Users\stron\.gemini\antigravity\brain\4c8a6450-26a5-45ff-b33e-8cb5024f9e1d\scratch\q3_curriculum.json")

SHELL = """\ufeff<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#e7ebf3">
  <title>{title}</title>
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M50 25c-12-8-25-9-39-5v52c14-4 27-3 39 6m0-53c12-8 25-9 39-5v52c-14-4-27-3-39 6m0-53v53' fill='none' stroke='%237C3AED' stroke-width='7' stroke-linecap='round' stroke-linejoin='round'/></svg>" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../../стили/lessons.css?v=neu-2026-11-02-v68">
  <link rel="stylesheet" href="../../стили/q2.css?v=q2-2026-11-02-29">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
</head>
<body class="lesson-page q2-lesson lesson-{lesson_id}" data-lesson-id="{lesson_id}">

  <div class="nav-wrapper">
    <div class="container">
      <nav class="navbar">
        <a href="../../index.html" class="brand-logo-group" title="На главную">
          <div class="brand-icon-box">
            <i class="fa-solid fa-book-open"></i>
          </div>
          <span class="brand-title-text">ALASSTER</span>
        </a>

        <div class="nav-lesson-badge">
          <span class="nav-badge-class">{cls}</span>
          <span class="nav-badge-divider">·</span>
          <span class="nav-badge-num">Урок {num}</span>
          <span class="nav-badge-divider">·</span>
          <span class="nav-badge-topic">{title}</span>
        </div>

        <div class="nav-right-actions">
          <button class="classes-menu-btn" id="open-classes-menu-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Меню классов">
            <i class="fa-solid fa-layer-group"></i>
            <span class="menu-btn-text">Классы</span>
          </button>
        </div>
      </nav>
    </div>
  </div>

  <div class="modal-backdrop" id="modal-backdrop-el">
    <div class="modal-glass-container" role="dialog" aria-modal="true" aria-labelledby="modal-heading-el">
      <div class="modal-header-bar">
        <div class="modal-title-group">
          <p class="modal-eyebrow">Учебные материалы</p>
          <h3 class="modal-heading-text" id="modal-heading-el">Выберите класс и урок</h3>
        </div>
        <button class="btn-close-modal" id="btn-close-modal-el" type="button" aria-label="Закрыть">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div class="modal-classes-nav">
        <button type="button" class="class-tab-pill" data-class-id="c9">9 класс</button>
        <button type="button" class="class-tab-pill" data-class-id="c10emn">10 ЕМН</button>
        <button type="button" class="class-tab-pill" data-class-id="c10ogn">10 ОГН</button>
        <button type="button" class="class-tab-pill" data-class-id="c11">11 класс</button>
        <a href="../../index.html" class="class-tab-pill tab-home-link"><i class="fa-solid fa-house"></i> Главная</a>
      </div>
      <div class="modal-lessons-scroll" id="modal-lessons-list"></div>
    </div>
  </div>

  <canvas id="network-bg" aria-hidden="true"></canvas>
  <div class="progress-bar" id="progress"></div>
  <div class="dots" id="dots" aria-hidden="false" aria-label="Слайды урока"></div>

  <main id="q2-root">
    <section class="slide active">
      <div class="container">
        <span class="eyebrow">{cls} · 3 четверть · Урок {num}</span>
        <h1>{title}</h1>
        <p class="lead">Загрузка материалов урока…</p>
      </div>
    </section>
  </main>

  <div class="nav-controls">
    <button class="nav-btn" id="prevBtn" onclick="changeSlide(-1)" aria-label="Предыдущий слайд"><i class="fas fa-arrow-left"></i></button>
    <button class="nav-btn" id="nextBtn" onclick="changeSlide(1)" aria-label="Следующий слайд"><i class="fas fa-arrow-right"></i></button>
  </div>

  <script src="../../скрипты/q2-scenes.js?v=q2-2026-11-01-15"></script>
  <script src="../../скрипты/q3-scenes.js?v=q3-2026-12-29-02"></script>
  <script src="../../скрипты/q2-engine.js?v=q2-2026-11-02-18"></script>
  <script src="../../скрипты/q3-data-{data}.js?v=q3-2026-12-29-02"></script>
  <script src="../../скрипты/lesson-icons.js?v=flaticon-2026-11-02-v19"></script>
  <script src="../../скрипты/lessons.js?v=auth-cloud-20261101-v7"></script>
</body>
</html>
"""

TRACKS = [
    ("9 класс", "9 класс/3 четверть", "9", "9", "Python"),
    ("10 ОГН", "10 ОГН/3 четверть", "10ogn", "10ogn", "HTML/CSS"),
    ("10 ЕМН", "10 ЕМН/3 четверть", "10emn", "10emn", "HTML/CSS"),
    ("11 класс", "11 класс/3 четверть", "11", "11", "Теория и схемы"),
]


def clean(val) -> str:
    if val is None:
        return ""
    return re.sub(r"\s+", " ", str(val)).strip()


def pick_scene(slug: str, idx: int, topic: str, today: str = "") -> tuple[str, dict, str]:
    key = f"{slug}-{idx}"
    scenes = {
        # 9 класс (10 уникальных схем)
        "9-1": ("q3-string-ruler", {"heading": "ИНДЕКСЫ И ПОИСК .find()", "text": "9A#ROBOT#08", "sliceStart": 0, "sliceEnd": 2, "label": 's.find("#") → 2 · s[:2] → "9A"'}, "Поиск разделителя и извлечение начала строки"),
        "9-2": ("q3-string-ruler", {"heading": "СРЕЗЫ МЕЖДУ .find() И .rfind()", "text": "9A#ROBOT#08", "sliceStart": 3, "sliceEnd": 8, "label": 's[p1+1:p2] → "ROBOT"'}, "Выделение центральной части строки по двум индексам"),
        "9-3": ("q3-string-transform", {"heading": "ЗАМЕНА .replace() И ПОДСЧЁТ .count()", "src": "9A_IT_CLUB_2026", "op": 's.replace("_", " ")', "out": "9A IT CLUB 2026", "note": 's.count("_") → 3 совпадения'}, "Очистка и преобразование строковых данных"),
        "9-4": ("q3-list-memory", {"heading": "ОБЪЯВЛЕНИЕ СПИСКА И ИНДЕКСЫ", "items": [14, 21, 9, 32], "highlight": [0, 3], "op": "a[0] = 14 · a[-1] = 32", "note": "Первый элемент имеет индекс 0, последний — индекс -1"}, "Индексация элементов списка в памяти"),
        "9-5": ("q3-list-memory", {"heading": "ДОБАВЛЕНИЕ .append() И ФИЛЬТР", "items": [12, 7, 19, 4], "extra": "+25", "op": "scores.append(25)", "note": "Добавление новых элементов в конец списка в цикле"}, "Динамическое наполнение списка методом .append()"),
        "9-6": ("q3-list-memory", {"mode": "sort", "heading": "sorted(a) — СОРТИРОВКА ПО ВОЗРАСТАНИЮ", "items": [12, 7, 19, 4], "op": "b = sorted(a)", "note": "Исходный список a не меняется, создаётся новая копия b"}, "Сортировка без изменения исходного списка"),
        "9-7": ("q3-list-memory", {"mode": "sort", "desc": True, "heading": "РЕЙТИНГ: reverse=True И СРЕЗ ТОП-3", "items": [84, 95, 71, 90], "op": "sorted(a, reverse=True)[:3]", "note": "Сортировка по убыванию и выбор лидеров"}, "Построение рейтинга и выбор лучших результатов"),
        "9-8": ("q3-tuple-lock", {"heading": "КОРТЕЖ (TUPLE) — НЕИЗМЕНЯЕМАЯ ЗАПИСЬ", "fields": ['"Алия"', '"9А"', "95"], "vars": ["name", "cls", "score"], "note": "rec[2] = 100 → TypeError (защита от случайной правки)"}, "Защита структуры записи с помощью кортежа"),
        "9-9": ("q3-tuple-lock", {"heading": "РАСПАКОВКА КОРТЕЖА В ЦИКЛЕ", "fields": ['"Дамир"', '"9Б"', "88"], "vars": ["fio", "grp", "pts"], "note": "for fio, grp, pts in records: распаковка за одну строку"}, "Удобная обработка списка кортежей"),
        "9-10": ("q3-tuple-lock", {"heading": "СОРТИРОВКА ЗАПИСЕЙ · СОР №3", "fields": ['"Аружан"', '"9А"', "98"], "vars": ["top", "cls", "max_p"], "note": "sorted(records, key=lambda r: r[2], reverse=True)"}, "Итоговая обработка записей для СОР №3"),

        # 10 ОГН (10 уникальных схем)
        "10ogn-1": ("q3-html-dom", {"heading": "КАРКАС HTML5-ДОКУМЕНТА", "tags": ["<header>", "<main>", "<footer>"], "note": "Базовая структура страницы: doctype, head и body"}, "Дерево тегов HTML-страницы"),
        "10ogn-2": ("q3-html-links", {"heading": "ТЕКСТ И СПИСКИ ul / ol", "leftTitle": "Маркированный", "leftCode": "<ul><li>Пункт</li></ul>", "rightTitle": "Нумерованный", "rightCode": "<ol><li>Шаг 1</li></ol>", "bottomTitle": "Иерархия заголовков", "bottomCode": "<h1>Главный</h1> → <h2>Раздел</h2> → <p>Текст</p>"}, "Структурирование текста и списков в HTML"),
        "10ogn-3": ("q3-html-links", {"heading": "ССЫЛКИ, ЯКОРЯ И МЕДИА", "leftTitle": "Навигация", "leftCode": '<a href="#contacts">', "rightTitle": "Раздел", "rightCode": '<section id="contacts">', "bottomTitle": "Изображение с alt", "bottomCode": '<img src="img/photo.jpg" alt="Описание">'}, "Переходы по якорям и подключение изображений"),
        "10ogn-4": ("q3-html-table", {"heading": "БАЗОВАЯ ТАБЛИЦА HTML", "topText": "<thead> <tr> <th>Заголовок</th> </tr> </thead>", "leftText": "<tbody>", "note": "Строки <tr> состоят из ячеек заголовка <th> и данных <td>"}, "Структура строк и столбцов HTML-таблицы"),
        "10ogn-5": ("q3-html-table", {"heading": "ОБЪЕДИНЕНИЕ СТОЛБЦОВ: colspan", "topText": 'th colspan="3" (общая шапка)', "leftText": "<td> 1-1 </td>", "note": "colspan объединяет соседние ячейки по горизонтали"}, "Горизонтальное объединение ячеек colspan"),
        "10ogn-6": ("q3-html-table", {"heading": "ОБЪЕДИНЕНИЕ СТРОК: rowspan", "topText": "Расписание на неделю", "leftText": 'rowspan="2"', "note": "rowspan объединяет ячейки по вертикали на несколько строк"}, "Вертикальное объединение ячеек rowspan"),
        "10ogn-7": ("q3-css-box", {"heading": "ОСНОВЫ CSS И BOX MODEL", "content": "h1 { color: #2563eb; }"}, "Блочная модель CSS: отступы, рамка и контент"),
        "10ogn-8": ("q3-css-layout", {"mode": "flex", "heading": "FLEXBOX: РАЗМЕЩЕНИЕ КАРТОЧЕК", "rule": "display: flex; gap: 16px; flex-wrap: wrap;", "note": "Гибкое выравнивание блоков в ряд с переносом"}, "Выравнивание элементов с помощью Flexbox"),
        "10ogn-9": ("q3-css-layout", {"mode": "grid", "heading": "ВЕБ-ПРИЛОЖЕНИЕ: СЕТКА · СОР №3", "desktop": "ПК: 2 колонки (1fr 1fr)", "mobile": "Телефон: 1fr", "note": "Сборка разделов сайта в единый макет"}, "Сборка адаптивного макета для СОР №3"),
        "10ogn-10": ("q3-html-dom", {"heading": "ФИНАЛЬНАЯ ПРОВЕРКА ПРОЕКТА · СОР №3", "tags": ["<nav>", "<section>", "<footer>"], "note": "Проверка ссылок, стилей, таблиц и адаптивности"}, "Итоговая проверка веб-приложения"),

        # 10 ЕМН (20 уникальных схем)
        "10emn-1": ("q3-html-dom", {"heading": "СТРУКТУРА HTML5 (ЧАСТЬ 1)", "tags": ["<header>", "<main>", "<footer>"], "note": "Обязательные теги: <!DOCTYPE html>, <html>, <head>, <body>"}, "Базовый каркас HTML-документа"),
        "10emn-2": ("q3-html-dom", {"heading": "СЕМАНТИЧЕСКИЕ ТЕГИ (ЧАСТЬ 2)", "tags": ["<nav>", "<article>", "<aside>"], "note": "Семантика помогает браузеру и поисковикам понять структуру"}, "Семантическая разметка разделов страницы"),
        "10emn-3": ("q3-html-links", {"heading": "ЗАГОЛОВКИ И АБЗАЦЫ (ЧАСТЬ 1)", "leftTitle": "Заголовки", "leftCode": "<h1> ... <h6>", "rightTitle": "Выделение", "rightCode": "<strong>, <em>", "bottomTitle": "Логика текста", "bottomCode": "Один <h1> на страницу, далее <h2> и <h3> по уровням"}, "Иерархия заголовков и текстовых блоков"),
        "10emn-4": ("q3-html-links", {"heading": "СПИСКИ ul / ol И ВЛОЖЕННОСТЬ", "leftTitle": "Список дел", "leftCode": "<ul><li>...</li></ul>", "rightTitle": "Алгоритм", "rightCode": "<ol><li>...</li></ol>", "bottomTitle": "Вложенный список", "bottomCode": "<li>Пункт<ul><li>Подпункт</li></ul></li>"}, "Маркированные, нумерованные и вложенные списки"),
        "10emn-5": ("q3-html-links", {"heading": "ОТНОСИТЕЛЬНЫЕ ПУТИ И МЕДИА", "leftTitle": "Картинка", "leftCode": '<img src="img/1.png">', "rightTitle": "Атрибут alt", "rightCode": 'alt="Схема урока"', "bottomTitle": "Видео и аудио", "bottomCode": '<video controls src="clip.mp4"></video>'}, "Подключение изображений и медиафайлов"),
        "10emn-6": ("q3-html-links", {"heading": "НАВИГАЦИЯ И ЯКОРНЫЕ ССЫЛКИ", "leftTitle": "Ссылка-якорь", "leftCode": '<a href="#gallery">', "rightTitle": "Точка перехода", "rightCode": '<section id="gallery">', "bottomTitle": "Внешняя ссылка", "bottomCode": '<a href="https://..." target="_blank">Открыть</a>'}, "Внутренние якоря и переходы между страницами"),
        "10emn-7": ("q3-html-table", {"heading": "ТАБЛИЦЫ HTML: СТРУКТУРА", "topText": "<thead> — шапка таблицы", "leftText": "<tbody>", "note": "Каждая строка <tr> содержит одинаковое число ячеек"}, "Создание структурированной таблицы"),
        "10emn-8": ("q3-html-table", {"heading": "СЛОЖНЫЕ ТАБЛИЦЫ: colspan + rowspan", "topText": 'th colspan="3" (сводка)', "leftText": 'rowspan="2"', "note": "Комбинирование горизонтального и вертикального объединения"}, "Объединение ячеек в сложных таблицах"),
        "10emn-9": ("q3-css-box", {"heading": "ОСНОВЫ CSS: СЕЛЕКТОРЫ И ЦВЕТА", "content": ".card { color: #1e293b; }"}, "Подключение CSS и базовые селекторы"),
        "10emn-10": ("q3-css-box", {"heading": "CSS BOX MODEL: ОТСТУПЫ И РАМКИ", "content": "padding + border + margin"}, "Управление размерами и отступами блоков"),
        "10emn-11": ("q3-css-box", {"heading": "ОФОРМЛЕНИЕ: ШРИФТЫ И КОНТРАСТ", "content": "font-family & line-height"}, "Типографика, контрастность и читаемость текста"),
        "10emn-12": ("q3-css-box", {"heading": "ОФОРМЛЕНИЕ: КАРТОЧКИ И ТЕНИ", "content": "border-radius & box-shadow"}, "Стилизация карточек, кнопок и состояний :hover"),
        "10emn-13": ("q3-css-layout", {"mode": "flex", "heading": "FLEXBOX: ГЛАВНАЯ И ПОПЕРЕЧНАЯ ОСЬ", "rule": "display: flex; justify-content: space-between;", "note": "Выравнивание элементов в шапке и навигации"}, "Основы Flexbox и выравнивание по осям"),
        "10emn-14": ("q3-css-layout", {"mode": "flex", "heading": "FLEXBOX: ПЕРЕНОС И ОТСТУПЫ GAP", "rule": "display: flex; flex-wrap: wrap; gap: 20px;", "note": "Адаптивный ряд карточек с автоматическим переносом"}, "Гибкие ряды карточек с flex-wrap и gap"),
        "10emn-15": ("q3-css-layout", {"mode": "grid", "heading": "МАКЕТ СТРАНИЦЫ: CSS GRID", "desktop": "grid-template-columns: 1fr 1fr", "mobile": "gap: 16px", "note": "Двумерная сетка для точного расположения блоков"}, "Построение макета на CSS Grid"),
        "10emn-16": ("q3-css-layout", {"mode": "grid", "heading": "АДАПТИВНЫЙ МАКЕТ: @media", "desktop": "ПК (> 640px): 2–3 колонки", "mobile": "≤ 640px: 1fr", "note": "Перестроение сетки под экран смартфона"}, "Адаптивная вёрстка с медиазапросами"),
        "10emn-17": ("q3-css-layout", {"mode": "grid", "heading": "СОР №3 · РАЗРАБОТКА ВЕБ-ПРИЛОЖЕНИЯ", "desktop": "HTML + CSS + Grid", "mobile": "Адаптив", "note": "Сборка полноценной страницы по требованиям СОР №3"}, "Практическая разработка для СОР №3"),
        "10emn-18": ("q3-html-links", {"heading": "МАРШРУТ ПОСЕТИТЕЛЯ (UX-НАВИГАЦИЯ)", "leftTitle": "Главная", "leftCode": "index.html", "rightTitle": "Разделы", "rightCode": "about.html / #top", "bottomTitle": "Проверка пути", "bottomCode": "Пользователь за 1–2 клика находит нужную информацию"}, "Проектирование удобного маршрута по сайту"),
        "10emn-19": ("q3-html-dom", {"heading": "СОЧ · КОМПЛЕКСНАЯ ПРОВЕРКА", "tags": ["HTML5", "CSS3", "Grid/Flex"], "note": "Итоговое задание за 3 четверть"}, "Итоговая структура работы для СОЧ"),
        "10emn-20": ("q3-css-layout", {"mode": "flex", "heading": "ЧЕК-ЛИСТ ПЕРЕД СДАЧЕЙ САЙТА", "rule": "Валидация HTML · Ссылки · Адаптив", "note": "Финальное тестирование на ПК и узком экране"}, "Проверка качества готового веб-проекта"),

        # 11 класс (10 уникальных схем)
        "11-1": ("q3-cia-triad", {"heading": "ТРИАДА ИНФОРМАЦИОННОЙ БЕЗОПАСНОСТИ", "center": "CIA", "top": "Конфиденциальность (C)", "left": "Целостность (I)", "right": "Доступность (A)"}, "Три базовых свойства защиты информации"),
        "11-2": ("q3-cia-triad", {"heading": "КЛАССИФИКАЦИЯ УГРОЗ И ПРАВА ДОСТУПА", "center": "УГРОЗЫ", "top": "Человеческий фактор", "left": "Программные (вирусы)", "right": "Технические (сбои)"}, "Источники угроз и меры разграничения доступа"),
        "11-3": ("q3-blockchain", {"heading": "БЛОКЧЕЙН: СТРУКТУРА ЦЕПОЧКИ", "b1": ["0000", "A7F1"], "b2": ["A7F1", "B4C2"], "b3": ["B4C2", "C9E0"], "bad": False, "note": "Каждый блок хранит хэш предыдущего — цепочка едина"}, "Как блоки связываются в единый реестр"),
        "11-4": ("q3-blockchain", {"heading": "ПОДМЕНА БЛОКА И КОНТРОЛЬ · СОР №3", "b1": ["0000", "A7F1"], "b2": ["A7F1", "D2X9"], "b3": ["B4C2", "C9E0"], "bad": True, "note": "Подмена данных в блоке #2 ломает хэш — подделка видна сразу!"}, "Почему данные в блокчейне невозможно незаметно подделать"),
        "11-5": ("q3-logic-circuit", {"heading": "ЛОГИЧЕСКИЕ ОСНОВЫ: ВЕНТИЛИ ПК", "g1": "AND (&)", "g2": "NOT (¬)", "g3": "OR (1)", "note": "Базовые вентили AND, OR, NOT и их комбинирование"}, "Логические элементы процессора"),
        "11-6": ("q3-logic-circuit", {"heading": "ОТ ПРАВИЛА К СХЕМЕ: F = (A ∧ B) ∧ ¬C", "g1": "AND (&)", "g2": "NOT (¬)", "g3": "AND (&)", "note": "Перевод текстового условия в схему из вентилей"}, "Проектирование схемы по условию задачи"),
        "11-7": ("q3-logic-circuit", {"heading": "ОТ СХЕМЫ К ЛОГИЧЕСКОМУ ВЫРАЖЕНИЮ", "g1": "OR (1)", "g2": "NOT (¬)", "g3": "NAND", "note": "Читаем схему слева направо, записывая каждый уровень"}, "Восстановление формулы по готовой схеме"),
        "11-8": ("q3-logic-circuit", {"heading": "ПРОВЕРКА СХЕМЫ В EXCEL (8 СТРОК)", "g1": "XOR (=1)", "g2": "NOT (¬)", "g3": "AND (&)", "note": "Полная таблица истинности для A, B, C (2³ = 8 наборов)"}, "Верификация логической схемы таблицей истинности"),
        "11-9": ("q3-isa-arch", {"heading": "АРХИТЕКТУРЫ НАБОРА КОМАНД: x86 vs ARM", "lTitle": "x86 (CISC)", "rTitle": "ARM (RISC)", "lBadge": "Complex Instruction Set", "rBadge": "Reduced Instruction Set"}, "Принципиальные отличия CISC и RISC"),
        "11-10": ("q3-isa-arch", {"heading": "ВЫБОР АРХИТЕКТУРЫ ПОД ЗАДАЧУ · СОР №4", "lTitle": "Сервер / ПК → x86", "rTitle": "Смартфон / IoT → ARM", "lBadge": "Макс. совместимость", "rBadge": "Энергоэффективность"}, "Практический выбор архитектуры процессора для СОР №4"),
    }
    return scenes.get(key, ("q3-html-dom", {"heading": topic.upper()}, topic))


def code_example(slug: str, idx: int, topic: str) -> dict | None:
    t = topic.lower()
    if slug == "9":
        if "строк" in t:
            return {
                "t": "code",
                "title": "Python · Работа со строкой",
                                "code": 's = "9A#ROBOT#08"\np1 = s.find("#")\np2 = s.rfind("#")\nprint("Класс:", s[:p1])\nprint("Название:", s[p1+1:p2])',
            }
        if "списк" in t:
            return {
                "t": "code",
                "title": "Python · Список и сортировка",
                                "code": "scores = [12, 7, 19, 4]\nscores.append(15)\nprint('Исходный:', scores)\nprint('Отсортированный:', sorted(scores))",
            }
        return {
            "t": "code",
            "title": "Python · Кортеж и распаковка",
                        "code": 'rec = ("Алия", "9А", 95)\nname, cls, score = rec\nprint(f"{name} ({cls}) — {score} б.")',
        }
    if slug in ("10ogn", "10emn"):
        if "таблиц" in t:
            return {
                "t": "code",
                "title": "HTML · Таблица с объединением",
                                "code": '<table>\n  <tr><th colspan="2">Расписание</th></tr>\n  <tr><td rowspan="2">Пн</td><td>Информатика</td></tr>\n  <tr><td>Математика</td></tr>\n</table>',
            }
        if "css" in t or "оформлен" in t or "размещен" in t or "макет" in t:
            return {
                "t": "code",
                "title": "CSS · Карточка и сетка",
                                "code": ".grid {\n  display: grid;\n  grid-template-columns: 1fr 1fr;\n  gap: 16px;\n}\n@media (max-width: 640px) {\n  .grid { grid-template-columns: 1fr; }\n}",
            }
        return {
            "t": "code",
            "title": "HTML · Базовый каркас",
                        "code": '<!DOCTYPE html>\n<html lang="ru">\n<head>\n  <meta charset="UTF-8">\n  <title>Мой проект</title>\n</head>\n<body>\n  <header><h1>Заголовок</h1></header>\n  <main><section id="about">...</section></main>\n</body>\n</html>',
        }
    return None


def parse_goal_code(goal_text: str) -> tuple[str, str]:
    matches = list(re.finditer(r"(\d+\.\d+\.\d+\.\d+)\s*", goal_text))
    if not matches:
        return "Цель КТП", goal_text
    if len(matches) == 1:
        code = matches[0].group(1)
        body = goal_text[matches[0].end():].strip()
        return code, body or goal_text
    codes = [m.group(1) for m in matches]
    parts = []
    for i, m in enumerate(matches):
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(goal_text)
        seg = goal_text[start:end].strip().rstrip(";").strip()
        parts.append(f"• {seg}")
    return " · ".join(codes), "<br>".join(parts)


def topic_chips(slug: str, idx: int, topic: str) -> list[dict]:
    t = topic.lower()
    if slug == "9":
        if "строк" in t:
            return [
                {"icon": "fa-solid fa-font", "text": "Строки (str)"},
                {"icon": "fa-solid fa-scissors", "text": "Срезы s[a:b]"},
                {"icon": "fa-solid fa-magnifying-glass", "text": ".find() / .rfind()"},
                {"icon": "fa-solid fa-arrows-rotate", "text": ".replace() / .count()"},
            ]
        if "списк" in t:
            return [
                {"icon": "fa-solid fa-list", "text": "Списки (list)"},
                {"icon": "fa-solid fa-plus", "text": ".append()"},
                {"icon": "fa-solid fa-arrow-down-a-z", "text": "sorted() и .sort()"},
                {"icon": "fa-solid fa-filter", "text": "Фильтрация"},
            ]
        return [
            {"icon": "fa-solid fa-lock", "text": "Кортежи (tuple)"},
            {"icon": "fa-solid fa-box-open", "text": "Распаковка"},
            {"icon": "fa-solid fa-database", "text": "Неизменяемость"},
            {"icon": "fa-solid fa-trophy", "text": "СОР №3"},
        ]
    if slug in ("10ogn", "10emn"):
        if "структур" in t:
            return [
                {"icon": "fa-solid fa-code", "text": "<!DOCTYPE html>"},
                {"icon": "fa-solid fa-sitemap", "text": "<head> и <body>"},
                {"icon": "fa-solid fa-layer-group", "text": "Семантика"},
            ]
        if "текст" in t or "списк" in t:
            return [
                {"icon": "fa-solid fa-heading", "text": "Заголовки h1–h6"},
                {"icon": "fa-solid fa-list-ul", "text": "Списки ul / ol"},
                {"icon": "fa-solid fa-paragraph", "text": "Абзацы <p>"},
            ]
        if "мультимедиа" in t or "ссылк" in t:
            return [
                {"icon": "fa-solid fa-link", "text": "Ссылки <a href>"},
                {"icon": "fa-solid fa-anchor", "text": "Якоря #id"},
                {"icon": "fa-solid fa-image", "text": "Изображения <img>"},
            ]
        if "таблиц" in t:
            return [
                {"icon": "fa-solid fa-table", "text": "<table> / <tr> / <td>"},
                {"icon": "fa-solid fa-arrows-left-right", "text": "colspan"},
                {"icon": "fa-solid fa-arrows-up-down", "text": "rowspan"},
            ]
        if "основы css" in t or "оформлен" in t:
            return [
                {"icon": "fa-solid fa-palette", "text": "Селекторы CSS"},
                {"icon": "fa-solid fa-square", "text": "Box Model"},
                {"icon": "fa-solid fa-brush", "text": "Отступы и цвета"},
            ]
        if "размещен" in t:
            return [
                {"icon": "fa-solid fa-grip", "text": "Flexbox"},
                {"icon": "fa-solid fa-arrows-left-right-to-line", "text": "justify-content"},
                {"icon": "fa-solid fa-border-all", "text": "gap и flex-wrap"},
            ]
        return [
            {"icon": "fa-solid fa-table-cells", "text": "CSS Grid"},
            {"icon": "fa-solid fa-mobile-screen", "text": "@media адаптив"},
            {"icon": "fa-solid fa-globe", "text": "Веб-проект"},
        ]
    # 11 класс
    if "безопасност" in t:
        return [
            {"icon": "fa-solid fa-shield-halved", "text": "Триада CIA"},
            {"icon": "fa-solid fa-user-lock", "text": "Конфиденциальность"},
            {"icon": "fa-solid fa-check-double", "text": "Целостность"},
            {"icon": "fa-solid fa-server", "text": "Доступность"},
        ]
    if "блокчейн" in t:
        return [
            {"icon": "fa-solid fa-cubes", "text": "Блокчейн"},
            {"icon": "fa-solid fa-fingerprint", "text": "Хэш-функция"},
            {"icon": "fa-solid fa-link", "text": "Цепочка блоков"},
            {"icon": "fa-solid fa-network-wired", "text": "Распределённый реестр"},
        ]
    if "логическ" in t:
        return [
            {"icon": "fa-solid fa-microchip", "text": "Вентили AND / OR / NOT"},
            {"icon": "fa-solid fa-diagram-project", "text": "Логическая схема"},
            {"icon": "fa-solid fa-table", "text": "Таблица истинности"},
        ]
    return [
        {"icon": "fa-solid fa-microchip", "text": "Архитектура ISA"},
        {"icon": "fa-solid fa-desktop", "text": "x86 (CISC)"},
        {"icon": "fa-solid fa-mobile-screen", "text": "ARM (RISC)"},
    ]


def build_lesson(slug: str, cls_name: str, idx: int, row: list) -> dict:
    ktp_num = clean(row[0])
    hour_info = clean(row[1])
    topic = clean(row[2])
    today = clean(row[3])
    prev_link = clean(row[4])
    source_data = clean(row[5])
    sub1, sub2, sub3, sub4 = clean(row[6]), clean(row[7]), clean(row[8]), clean(row[9])
    t1, t2, t3 = clean(row[10]), clean(row[11]), clean(row[12])
    check_guide = clean(row[13])
    deliverable = clean(row[14])
    goal_raw = clean(row[15])
    goal_code, goal_text = parse_goal_code(goal_raw)

    scene_key, scene_cfg, scene_caption = pick_scene(slug, idx, topic)
    example = code_example(slug, idx, topic)

    slides = [
        {
            "k": "hero",
            "eyebrow": f"{cls_name.upper()} · 3 ЧЕТВЕРТЬ · УРОК {idx}",
            "title": topic,
            "lead": today,
            "goalCode": goal_code,
            "goal": goal_text,
            "chips": topic_chips(slug, idx, topic),
            "cta": "Начать урок",
            "visual": scene_key,
            "visualConfig": scene_cfg,
            "visualCaption": scene_caption,
        },
        {
            "k": "concept",
            "eyebrow": "02 · СТАРТ И КОНТЕКСТ",
            "title": "Что изучаем сегодня и с чем работаем",
            "lead": today,
            "blocks": [
                {
                    "t": "split",
                    "left": [
                        {
                            "t": "callout",
                            "tone": "info",
                            "icon": "fas fa-link",
                            "title": "Связь с предыдущим уроком",
                            "text": prev_link or "Вспоминаем базовые понятия и готовимся к новой практике.",
                        },
                        {
                            "t": "definition",
                            "icon": "fas fa-database",
                            "title": "Исходные данные для работы",
                            "text": source_data or "Используем учебный пример этого урока.",
                        },
                    ],
                    "right": [
                        example
                        if example
                        else {
                            "t": "callout",
                            "tone": "success",
                            "icon": "fas fa-bullseye",
                            "title": "Главный результат урока",
                            "text": f"К концу урока вы подготовите: <b>{deliverable}</b>.",
                        }
                    ],
                }
            ],
        },
        {
            "k": "concept",
            "eyebrow": "03 · ТЕОРИЯ · ЧАСТЬ 1",
            "title": "Ключевые идеи и инструменты",
            "lead": "Изучите первые два блока теории — на них опираются задания 1 и 2.",
            "blocks": [
                {
                    "t": "cards",
                    "cols": 2,
                    "items": [
                        {
                            "badge": "Подтема 1",
                            "icon": "fas fa-lightbulb",
                            "title": "Базовый принцип",
                            "text": sub1,
                        },
                        {
                            "badge": "Подтема 2",
                            "icon": "fas fa-cogs",
                            "title": "Применение в задаче",
                            "text": sub2,
                        },
                    ],
                },
                {
                    "t": "callout",
                    "tone": "tip",
                    "icon": "fas fa-compass",
                    "title": "Совет для самостоятельной работы",
                    "text": "Не переписывайте пример вслепую — попробуйте изменить одно значение в исходных данных и проверьте, как изменится результат.",
                },
            ],
        },
        {
            "k": "concept",
            "eyebrow": "04 · ТЕОРИЯ · ЧАСТЬ 2",
            "title": "Углубление и разбор деталей",
            "lead": "Эти приёмы понадобятся для выполнения задания повышенного уровня (4 балла).",
            "blocks": [
                {
                    "t": "steps",
                    "items": [
                        {"badge": "3", "title": "Шаг 3 · Разбор структуры", "text": sub3},
                        {"badge": "4", "title": "Шаг 4 · Контроль и проверка", "text": sub4},
                    ],
                },
                {
                    "t": "callout",
                    "tone": "warn",
                    "icon": "fas fa-shield-halved",
                    "title": "На что обратить внимание при проверке",
                    "text": check_guide,
                },
            ],
        },
        {
            "k": "practice",
            "eyebrow": "05 · ПРАКТИКУМ (10 БАЛЛОВ)",
            "title": "Практические задания с усложнением",
            "lead": "Выполняйте задания по порядку: от базового к повышенному. Все 3 задания опираются на теорию этого урока.",
            "before": [
                {
                    "t": "cards",
                    "cols": 3,
                    "items": [
                        {
                            "badge": "Задание 1 · 3 балла",
                            "tone": "ok",
                            "icon": "fas fa-play",
                            "title": "Базовый уровень",
                            "text": t1,
                        },
                        {
                            "badge": "Задание 2 · 3 балла",
                            "tone": "info",
                            "icon": "fas fa-layer-group",
                            "title": "Основной уровень",
                            "text": t2,
                        },
                        {
                            "badge": "Задание 3 · 4 балла",
                            "tone": "warn",
                            "icon": "fas fa-trophy",
                            "title": "Повышенный уровень",
                            "text": t3,
                        },
                    ],
                },
                {
                    "t": "note",
                    "title": "Самопроверка перед сдачей",
                    "html": f"<p><b>Ориентир:</b> {check_guide}</p><p><b>Что сдаёт ученик:</b> {deliverable}</p>",
                },
            ],
            "criteriaTitle": "Критерии оценивания (10 баллов)",
            "criteria": [
                {"mark": "3 б.", "text": "Выполнено Задание 1: базовый результат получен без ошибок."},
                {"mark": "3 б.", "text": "Выполнено Задание 2: применены основные приёмы урока."},
                {"mark": "4 б.", "text": "Выполнено Задание 3: решение полное, аккуратное и проверено на исходных данных."},
            ],
        },
        {
            "k": "summary",
            "eyebrow": "06 · ИТОГИ УРОКА",
            "title": f"Итоги: {topic}",
            "lead": "Проверьте, что вы уверенно ориентируетесь в теме и подготовили итоговый файл.",
            "points": [
                sub1,
                sub2,
                f"Итоговый результат для сдачи: {deliverable}",
            ],
            "ticketTitle": "Выходной билет",
            "ticketLead": "Ответьте устно или запишите в тетрадь:",
            "ticket": [
                "Какой приём из сегодняшнего урока оказался самым полезным?",
                "Где легко допустить ошибку в этой теме и как её проверить?",
                "Какое из трёх практических заданий далось сложнее всего и почему?",
            ],
        },
    ]

    return {
        "cls": cls_name,
        "num": idx,
        "title": topic,
        "slides": slides,
    }


def main() -> None:
    raw = json.loads(CURRICULUM_JSON.read_text(encoding="utf-8"))
    total_pages = 0
    catalog_additions = {}

    for sheet_name, folder, slug, data_slug, _kind in TRACKS:
        rows = raw[sheet_name][1:]  # skip header
        js_lines = [
            "/* ==========================================================================",
            f"   ALASSTER — Q3 DATA ({sheet_name})",
            f"   Сгенерировано для 3 четверти ({len(rows)} уроков).",
            "   ========================================================================== */",
            "(function () {",
            "  'use strict';",
            "  const Q2 = (window.Q2 = window.Q2 || { lessons: {} });",
            "  Q2.add = Q2.add || function (id, data) { Q2.lessons[id] = data; };",
            "",
        ]
        target_dir = ROOT / folder
        target_dir.mkdir(parents=True, exist_ok=True)
        q3_list = []

        for idx, row in enumerate(rows, 1):
            lesson_id = f"{slug}-q3-{idx}"
            lesson_obj = build_lesson(slug, sheet_name, idx, row)
            js_lines.append(f"  Q2.add({json.dumps(lesson_id, ensure_ascii=False)}, {json.dumps(lesson_obj, ensure_ascii=False)});")
            html = SHELL.format(
                cls=sheet_name,
                num=idx,
                title=lesson_obj["title"],
                lesson_id=lesson_id,
                data=data_slug,
            )
            (target_dir / f"{idx} урок.html").write_text(html, encoding="utf-8")
            total_pages += 1
            rel_path = f"{folder}/{idx} урок.html"
            q3_list.append({
                "num": str(idx),
                "title": lesson_obj["title"],
                "path": rel_path,
                "file": rel_path,
                "quarter": "3 четверть",
            })

        js_lines.append("})();\n")
        (ROOT / "скрипты" / f"q3-data-{data_slug}.js").write_text("\n".join(js_lines), encoding="utf-8")
        catalog_additions[sheet_name] = q3_list

    # Update скрипты/lesson-catalog.json cleanly without touching Q1/Q2
    cat_path = ROOT / "скрипты" / "lesson-catalog.json"
    catalog = json.loads(cat_path.read_text(encoding="utf-8"))
    for key, entry in catalog.items():
        name = entry.get("name")
        if name in catalog_additions:
            entry.setdefault("quarters", {})["3 четверть"] = catalog_additions[name]
    cat_path.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK: generated {total_pages} HTML pages, 4 q3-data-*.js files, and updated lesson-catalog.json")


if __name__ == "__main__":
    main()
