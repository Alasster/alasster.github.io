"""Robust, template-preserving DOCX builder and HTML viewer for Kazakhstan KSP lesson plans using python-docx.
- Strict 12pt Times New Roman everywhere.
- Table 1 starts on Page 2.
- Normal horizontal text direction everywhere (all w:textDirection stripped).
- Distinct paragraphs with blank line spacing (space_after = Pt(5), space_before = Pt(2)) and bold section titles.
- Captures fresh section screenshots per build and deletes them after embedding.
- Strictly zero mentions of OOP / ZPR, interactive whiteboards, or laptops.
"""
from __future__ import annotations
import ksp_content
from ksp_lesson_policy import is_sor_lesson, validate_sor_stages
from ksp_lesson_policy import is_soch_lesson, validate_soch_stages

import base64
import hashlib
import os
import re
import subprocess
import shutil
import tempfile
from pathlib import Path
import docx
from docx.shared import Pt, Inches
from docx.enum.text import WD_BREAK, WD_ALIGN_PARAGRAPH

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent

FONT_SIZE = Pt(12)
FONT_NAME = 'Times New Roman'

def _normalize_lesson_rel_path(lesson_relative_path: str) -> str:
    rel = str(lesson_relative_path or '').strip()
    if rel.startswith('доп|'):
        rel = rel[len('доп|'):]
    return rel.lstrip('/')


def get_lesson_slides_meta(lesson_relative_path: str) -> list[dict]:
    """Extract section titles and metadata for all slides in the lesson."""
    lesson_relative_path = _normalize_lesson_rel_path(lesson_relative_path)
    lesson_path = (ROOT / lesson_relative_path).resolve()
    if not lesson_path.is_file():
        return []

    parts_rel = Path(lesson_relative_path).parts
    if len(parts_rel) >= 3 and parts_rel[1] == '2 четверть':
        m_num = re.search(r'\d+', parts_rel[2])
        num_str = m_num.group(0) if m_num else '1'
        meta = ksp_content.get_q2_slides_meta(parts_rel[0], num_str)
        if meta:
            return meta

    try:
        html = lesson_path.read_text(encoding='utf-8-sig', errors='replace')
        clean_html = re.sub(r'<script\b[^>]*>.*?</script>', '', html, flags=re.S | re.I)
        parts = re.split(r"(<section\b[^>]*class=[\'\"][^\'\"]*slide[^'\"]*[\'\"][^>]*>)", clean_html)
        slides_info = []
        s_idx = 0
        for i in range(1, len(parts), 2):
            slide_html = parts[i+1] if i+1 < len(parts) else ''
            h = re.search(r'<h[1-4]\b[^>]*>(.*?)</h[1-4]>', slide_html, re.S | re.I)
            h_text = re.sub(r'<[^>]+>', '', h.group(1)).strip() if h else f'Раздел {s_idx + 1}'
            h_text = re.sub(r'\s+', ' ', h_text).strip()
            slides_info.append({'index': s_idx, 'title': h_text})
            s_idx += 1
        return slides_info
    except Exception:
        return []


def capture_lesson_slides(lesson_relative_path: str, force_rebuild: bool = False, output_dir=None) -> dict[any, str]:
    """Capture current sources; never reuse committed screenshots from an older lesson."""
    lesson_relative_path = _normalize_lesson_rel_path(lesson_relative_path)
    browser = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
    if not os.path.exists(browser):
        browser = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
    if not os.path.exists(browser):
        browser = shutil.which('chromium') or shutil.which('google-chrome')
    if not browser:
        try:
            if os.environ.get('RENDER'):
                os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', str(ROOT / '.cache' / 'ms-playwright'))
            from playwright.sync_api import sync_playwright
            with sync_playwright() as playwright:
                candidate = playwright.chromium.executable_path
            browser = candidate if Path(candidate).is_file() else None
        except Exception:
            browser = None

    lesson_path = (ROOT / lesson_relative_path).resolve()
    if not lesson_path.is_file():
        return {}
    if not browser:
        raise ValueError('Для новых скриншотов КСП нужен Chrome, Edge или Chromium (python -m playwright install chromium).')

    h_hash = hashlib.md5(lesson_relative_path.encode('utf-8')).hexdigest()[:10]
    parts_rel = Path(lesson_relative_path).parts
    is_q2 = len(parts_rel) >= 3 and parts_rel[1] == '2 четверть'

    results = {}
    capture_errors = []
    user_data = None
    temp_dir = Path(output_dir or tempfile.mkdtemp(prefix='ksp-shots-'))
    temp_dir.mkdir(parents=True, exist_ok=True)

    try:
        html_raw = lesson_path.read_text(encoding='utf-8-sig', errors='replace')
        base_dir = lesson_path.parent.as_posix()
        base_tag = f'<base href="file:///{base_dir}/">'

        slides_meta = get_lesson_slides_meta(lesson_relative_path)
        total_slides = len(slides_meta)
        if total_slides <= 0:
            return {}

        for slide_idx in range(total_slides):
            cache_file = temp_dir / f'slide_{h_hash}_s{slide_idx}.png'

            if not browser:
                continue

            if user_data is None:
                user_data = tempfile.mkdtemp()

            temp_html = temp_dir / f'temp_ksp_{h_hash}_s{slide_idx}.html'

            if is_q2:
                # Q2 dynamic engine: inject base tag, advance animations to active state, and wait for full render
                mod_html = html_raw
                if '<head>' in mod_html:
                    mod_html = mod_html.replace('<head>', f'<head>\n  {base_tag}')
                inject = f'''
<style>
  *, *::before, *::after {{
    transition: none !important;
    animation-delay: -2.2s !important;
    animation-play-state: paused !important;
  }}
</style>
<script>
(function() {{
    function activateSlide() {{
        if (window.goToSlide) window.goToSlide({slide_idx});
        if (window.AlassterLessonIcons && window.AlassterLessonIcons.decorate) {{
            window.AlassterLessonIcons.decorate(document.body);
        }}
    }}
    window.addEventListener('DOMContentLoaded', () => {{
        activateSlide();
        setTimeout(activateSlide, 200);
        setTimeout(activateSlide, 600);
        setTimeout(activateSlide, 1200);
    }});
    window.addEventListener('load', () => {{
        activateSlide();
        setTimeout(activateSlide, 400);
    }});
}})();
</script>
</body>
'''
                mod_html = mod_html.replace('</body>', inject)
                temp_html.write_text(mod_html, encoding='utf-8')

                cmd = [
                    browser,
                    '--headless=new',
                    '--disable-gpu',
                    '--no-sandbox',
                    '--window-size=1200,750',
                    '--virtual-time-budget=5500',
                    f'--user-data-dir={user_data}',
                    f'--screenshot={str(cache_file)}',
                    temp_html.as_uri()
                ]
            else:
                # Q1 static slides: activate slide_idx and render with fonts intact
                clean_html = re.sub(r'<script\b[^>]*>.*?</script>', '', html_raw, flags=re.S | re.I)
                clean_html = re.sub(r'(<head\b[^>]*>)', r'\1' + base_tag, clean_html, flags=re.I)
                clean_html = re.sub(r'(</head>)', '<style>*, *::before, *::after { transition: none !important; animation-delay: -2.2s !important; animation-play-state: paused !important; }</style>\\1', clean_html, flags=re.I)

                parts = re.split(r"(<section\b[^>]*class=[\'\"][^\'\"]*slide[^'\"]*[\'\"][^>]*>)", clean_html)
                new_parts = []
                s_idx = 0
                for part in parts:
                    if re.match(r"<section\b[^>]*class=['\"][^'\"]*slide", part):
                        p = re.sub(r'\bactive\b', '', part)
                        if s_idx == slide_idx:
                            p = p.replace('class="', 'class="active ').replace("class='", "class='active ")
                        s_idx += 1
                        new_parts.append(p)
                    else:
                        new_parts.append(part)

                mod_html = ''.join(new_parts)
                temp_html.write_text(mod_html, encoding='utf-8')

                cmd = [
                    browser,
                    '--headless=new',
                    '--disable-gpu',
                    '--no-sandbox',
                    '--window-size=1200,750',
                    '--virtual-time-budget=3500',
                    f'--user-data-dir={user_data}',
                    f'--screenshot={str(cache_file)}',
                    temp_html.as_uri()
                ]

            try:
                cmd[1:1] = ['--disable-dev-shm-usage', '--allow-file-access-from-files',
                            '--disable-background-networking', '--timeout=12000']
                completed = subprocess.run(cmd, capture_output=True, timeout=30)
                if getattr(completed, 'returncode', 0):
                    detail = (completed.stderr or b'').decode('utf-8', errors='replace')[-350:]
                    capture_errors.append(detail.strip())
                if cache_file.is_file() and cache_file.stat().st_size > 1000:
                    results[slide_idx] = str(cache_file)
            except Exception as exc:
                capture_errors.append(type(exc).__name__ + ': ' + str(exc)[:200])
            finally:
                if temp_html.exists():
                    try:
                        temp_html.unlink()
                    except Exception:
                        pass

        if not results:
            detail = capture_errors[-1] if capture_errors else 'Chromium не создал изображение.'
            raise ValueError('Не удалось получить новые скриншоты урока. ' + detail)
        if 0 in results: results['intro'] = results[0]
        if 1 in results: results['theory'] = results[1]
        if min(4, total_slides - 1) in results: results['practice'] = results[min(4, total_slides - 1)]
        if (total_slides - 1) in results: results['summary'] = results[total_slides - 1]

        return results
    except ValueError:
        raise
    except Exception:
        return {}
    finally:
        if user_data and os.path.isdir(user_data):
            shutil.rmtree(user_data, ignore_errors=True)


def capture_lesson_screenshot(lesson_relative_path: str) -> str | None:
    """Fallback single screenshot capture."""
    slides = capture_lesson_slides(lesson_relative_path)
    return slides.get('theory') or slides.get('intro')


def sanitize_ksp_text(text: str) -> str:
    """Strictly scrub forbidden classroom equipment words (interactive whiteboards, laptops, paper answer sheets)."""
    if not text:
        return ''
    text = re.sub(r'\bинтерактивн\w*\s+доск\w*', 'платформу alasster.github.io', text, flags=re.I)
    text = re.sub(r'\bсмарт[- ]доск\w*', 'платформу alasster.github.io', text, flags=re.I)
    text = re.sub(r'\b(вызов|демонстрация)\s+к\s+доск[ее]\b', 'работа на платформе alasster.github.io', text, flags=re.I)
    text = re.sub(r'\bна\s+доске\b', 'на платформе alasster.github.io', text, flags=re.I)
    text = re.sub(r'\bэлектронн\w*\s+доск\w*', 'материалы платформы alasster.github.io', text, flags=re.I)
    text = re.sub(r'\bноутбук\w*', 'рабочих местах', text, flags=re.I)
    text = re.sub(r'\bноутбуках\b', 'рабочих местах', text, flags=re.I)
    text = re.sub(r'\bутвержд[её]нн\w*\s+(задани\w*|вариант\w*|критери\w*)', r'\1', text, flags=re.I)
    text = re.sub(r'\bбланк\w*\s+ответов\b', 'электронную форму на сайте alasster.github.io', text, flags=re.I)
    text = re.sub(r'\bразда[её]т\s+(?:варианты\s+и\s+)?бланк\w*', 'открывает доступ к заданиям на сайте alasster.github.io', text, flags=re.I)
    return text


SEMANTIC_MARKERS = [
    r'Приветствие', r'Психологический настрой', r'Организационный момент',
    r'Тема урока', r'Тема', r'Цель нашего урока', r'Цель урока', r'Цели урока', r'Цель',
    r'Критерии успеха', r'Критерии оценивания', r'Критерии',
    r'Актуализация знаний', r'Актуализация', r'Интерактивная разминка', r'Разминка',
    r'Фронтальный опрос', r'Опрос',
    r'Вопрос учителя', r'Вопрос \d+', r'Вопрос',
    r'Ожидаемый ответ \d+', r'Ожидаемый ответ', r'Ожидаемые ответы',
    r'Подводка к углубленной практике', r'Подводка к новой теме', r'Подводка к теме', r'Подводка',
    r'Объяснение темы', r'Объяснение нового материала', r'Объяснение',
    r'Теоретический блок\b[^\n:—–]*', r'Теория', r'Ключевые понятия и алгоритмические приёмы', r'Ключевые понятия', r'Ключевые тезисы',
    r'Терминология и правила', r'Терминология', r'Термины и определения', r'Термины', r'Термин', r'Определение',
    r'Разбор ключевого примера\b[^\n:—–]*', r'Разбор конкретного примера \d+', r'Разбор конкретного примера', r'Разбор примера \d+', r'Разбор примера',
    r'Пример \d+', r'Пример', r'Случай \d+',
    r'Контрольный вопрос перед практикой', r'Контрольные вопросы', r'Контрольный вопрос', r'Проверка понимания',
    r'Инструктаж по технике безопасности', r'Инструктаж по ТБ', r'Инструктаж',
    r'Практическая работа', r'Постановка задачи',
    r'Дополнительное задание \d+\b[^\n:—–]*', r'Дополнительное задание\b[^\n:—–]*',
    r'Задание 1\b[^\n:—–]*', r'Задание 2\b[^\n:—–]*', r'Задание 3\b[^\n:—–]*', r'Задание \d+\b[^\n:—–]*', r'Задание',
    r'Условие задачи', r'Условие', r'Пошаговый алгоритм', r'Алгоритм решения', r'Алгоритм',
    r'Решение и ответ', r'Решение', r'Правильный ответ', r'Ответ для учителя', r'Ответ',
    r'Дескриптор', r'Дескрипторы',
    r'Подведение итогов урока', r'Подведение итогов', r'Итоги урока', r'Итоги',
    r'Обобщение темы', r'Обобщение',
    r'Рефлексия', r'Самооценивание', r'Взаимооценивание',
    r'Оценивание', r'Формативное оценивание', r'Выставление баллов ФО', r'Баллы ФО',
    r'Домашнее задание', r'Инструктаж по ДЗ', r'Инструктаж по домашнему заданию', r'ДЗ'
]

MARKER_SPLIT_REGEX = re.compile(
    r'(?:(?<=[.!?])|(?<=[.!?]["\'»”]))\s+(?=(?:\*\*)?(?:' + '|'.join(SEMANTIC_MARKERS) + r')(?:\*\*)?\s*[:—–-])',
    re.I
)

LABEL_MATCH_REGEX = re.compile(
    r'^(\s*(?:[•\-*]|\d+\.|\d+\))?\s*(?:\*{1,2})?[А-ЯЁ][A-Za-zА-Яа-яЁё0-9—–\s().,/«»"\'\-]{1,75}?\s*[:—–-](?:\*{1,2})?)\s*(.*)$',
    re.S
)


def split_into_logical_paragraphs(raw_text: str) -> list[str]:
    """Break a monotonous block of text into distinct, logical paragraphs."""
    raw_text = sanitize_ksp_text(str(raw_text or '').strip())
    if not raw_text:
        return []

    raw_text = raw_text.replace('\r\n', '\n').replace('\r', '\n')
    raw_lines = [l.strip() for l in re.split(r'\n+', raw_text) if l.strip()]

    paragraphs = []
    for line in raw_lines:
        sub_parts = MARKER_SPLIT_REGEX.split(line)
        for part in sub_parts:
            part = part.strip()
            if part:
                paragraphs.append(part)

    return paragraphs


def set_cell_formatted(cell, text: str, bold: bool = False, italic: bool = False,
                       font_size: Pt = FONT_SIZE, font_name: str = FONT_NAME,
                       align=WD_ALIGN_PARAGRAPH.LEFT):
    """
    Format cell content with distinct paragraphs, empty vertical space separation (space_after = Pt(5)),
    bold semantic prefixes, and clean alignment.
    Strictly removes all w:textDirection from cell to prevent rotated text.
    """
    cell.text = ''
    for td in cell._tc.xpath('.//*[local-name()="textDirection"]'):
        td.getparent().remove(td)

    paragraphs = split_into_logical_paragraphs(text)
    if not paragraphs:
        p = cell.paragraphs[0]
        p.text = ''
        return

    for i, para_text in enumerate(paragraphs):
        p = cell.paragraphs[0] if i == 0 else cell.add_paragraph()
        p.text = ''
        for r in list(p.runs):
            p._p.remove(r._r)
        p.alignment = align
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(7)  # Distinct blank space between paragraphs!
        p.paragraph_format.line_spacing = 1.15

        para_clean = para_text.strip()
        m = LABEL_MATCH_REGEX.match(para_clean)
        if m:
            label = m.group(1).replace('*', '').strip()
            rest = m.group(2).replace('*', '').strip()

            r_lbl = p.add_run(label)
            r_lbl.bold = True
            r_lbl.italic = italic
            r_lbl.font.name = font_name
            r_lbl.font.size = font_size

            if rest:
                r_rest = p.add_run(' ' + rest)
                r_rest.bold = bold
                r_rest.italic = italic
                r_rest.font.name = font_name
                r_rest.font.size = font_size
        else:
            clean_text = para_clean.replace('*', '')
            r = p.add_run(clean_text)
            r.bold = bold
            r.italic = italic
            r.font.name = font_name
            r.font.size = font_size


def set_cell_text(cell, text: str, bold: bool = False, italic: bool = False,
                  font_size: Pt = FONT_SIZE, font_name: str = FONT_NAME):
    """Backward compatible wrapper using formatted layout."""
    set_cell_formatted(cell, text, bold=bold, italic=italic, font_size=font_size, font_name=font_name)



def get_weekly_quote(date_str: str = '', lesson_num: str | int = 1) -> dict:
    """Reads official weekly quote from Файлы/Цитаты.csv based on lesson date or week card."""
    csv_path = ROOT / 'Файлы' / 'Цитаты.csv'
    if not csv_path.is_file():
        return {
            'kz': '«Білекті бірді жығар, білімді мыңды жығар.»',
            'ru': '«Сильный одолеет одного, знающий - тысячу.»',
            'card': '2'
        }

    rows = []
    try:
        import csv
        with open(csv_path, 'r', encoding='utf-8-sig') as f:
            for r in csv.DictReader(f, delimiter=';'):
                rows.append(r)
    except Exception:
        pass

    if not rows:
        return {
            'kz': '«Білекті бірді жығар, білімді мыңды жығар.»',
            'ru': '«Сильный одолеет одного, знающий - тысячу.»',
            'card': '2'
        }

    # 1. Exact match on 'Дата начала'
    clean_date = (date_str or '').strip()
    if clean_date:
        for r in rows:
            if r.get('Дата начала', '').strip() == clean_date:
                return {
                    'kz': r.get('Цитата (казахский)', '').strip(),
                    'ru': r.get('Цитата (русский)', '').strip(),
                    'card': r.get('Номер карточки', '').strip()
                }

        # 2. Match date within the Monday-to-Sunday week
        try:
            from datetime import datetime
            dt = datetime.strptime(clean_date, '%d.%m.%Y')
            for i, r in enumerate(rows):
                r_dt = datetime.strptime(r.get('Дата начала', '').strip(), '%d.%m.%Y')
                next_dt = datetime.strptime(rows[i+1].get('Дата начала', '').strip(), '%d.%m.%Y') if i+1 < len(rows) else None
                if next_dt:
                    if r_dt <= dt < next_dt:
                        return {
                            'kz': r.get('Цитата (казахский)', '').strip(),
                            'ru': r.get('Цитата (русский)', '').strip(),
                            'card': r.get('Номер карточки', '').strip()
                        }
                else:
                    if dt >= r_dt:
                        return {
                            'kz': r.get('Цитата (казахский)', '').strip(),
                            'ru': r.get('Цитата (русский)', '').strip(),
                            'card': r.get('Номер карточки', '').strip()
                        }
        except Exception:
            pass

    # 3. Match by lesson number in quarter 1 (Lesson 1 -> Card 2, etc.)
    try:
        num = int(str(lesson_num).strip())
        target_card = num + 1
        for r in rows:
            if str(r.get('Номер карточки', '')).strip() == str(target_card):
                return {
                    'kz': r.get('Цитата (казахский)', '').strip(),
                    'ru': r.get('Цитата (русский)', '').strip(),
                    'card': str(target_card)
                }
    except Exception:
        pass

    r = rows[1] if len(rows) > 1 else rows[0]
    return {
        'kz': r.get('Цитата (казахский)', '').strip(),
        'ru': r.get('Цитата (русский)', '').strip(),
        'card': r.get('Номер карточки', '2')
    }


def format_values_block(raw_values: str, lesson_title: str, date_str: str = '', lesson_num: str = '') -> str:
    """Format Page 1 values row strictly using official quote from Файлы/Цитаты.csv."""
    quote_info = get_weekly_quote(date_str, lesson_num)
    quote_kz = quote_info['kz']
    quote_ru = quote_info['ru']
    quote_display = f"{quote_kz} ({quote_ru})"

    base_values = (
        "Воспитание в рамках Единой программы «Біртұтас тәрбие» и концепции «Адал азамат»: "
        "честность, справедливость, добросовестный труд, академическая честность, высокая ответственность за цифровые решения."
    )

    connection = (
        f"Тема урока «{lesson_title}» прямо связана со смыслом цитаты недели {quote_kz} ({quote_ru}): "
        f"учащиеся осознают личную ответственность за честность, точность и безопасность цифровых решений, "
        f"развивая практические навыки добросовестного и созидательного труда в цифровой среде."
    )

    # Check if raw_values from Gemini already contains the correct quote and linkage
    raw = (raw_values or '').strip()
    if (quote_kz in raw or quote_ru in raw) and '**Цитата недели:**' in raw and '**Связь с темой урока:**' in raw:
        return raw

    return f"**Цитата недели:** {quote_display}\n\n**Привитие ценностей:** {base_values}\n\n**Связь с темой урока:** {connection}"


def enrich_teacher_actions(text: str, stage_idx: int, lesson_title: str, date_str: str = '', lesson_num: str = '') -> str:
    """Ensure teacher actions in stages contain 1-2 sentences tying back to official Quote of the week."""
    if not text:
        return text

    quote_info = get_weekly_quote(date_str, lesson_num)
    quote_kz = quote_info['kz']
    quote_ru = quote_info['ru']

    if stage_idx == 0:
        if not re.search(r'цитат\w*\s+недел', text, re.I):
            sentence = f"\n\n**Связь с цитатой недели:** Учитель напоминает классу мудрость недели: {quote_kz} ({quote_ru}), настраивая учащихся на добросовестный труд, взаимное уважение и осознанное погружение в тему «{lesson_title}»."
            return text + sentence
    elif stage_idx == 2:
        if not re.search(r'адал\s+азамат|ответственност', text, re.I):
            sentence = f"\n\n**Привитие ценностей («Адал азамат»):** Учитель подчеркивает моральную ответственность и добросовестность при освоении принципов темы «{lesson_title}»."
            return text + sentence
    elif stage_idx == 3:
        if not re.search(r'академическ\w*\s+честност|адал', text, re.I):
            sentence = "\n\n**Академическая честность:** Учитель напоминает о принципе честного гражданина («Адал азамат») при самостоятельном выполнении практических заданий на платформе alasster.github.io."
            return text + sentence
    elif stage_idx == 4:
        if not re.search(r'цитат\w*\s+недел|нравственн', text, re.I):
            sentence = f"\n\n**Нравственный вывод:** Учитель подводит итог урока с отсылкой к цитате недели: {quote_ru}. Настоящий успех и прочные знания достигаются только честным трудом."
            return text + sentence

    return text

def build_docx(template_path: Path | str, target_path: Path | str, source: dict, plan: dict):
    with tempfile.TemporaryDirectory(prefix='ksp-build-') as shots_dir:
        return _build_docx(template_path, target_path, source, plan, shots_dir)


def _build_docx(template_path: Path | str, target_path: Path | str, source: dict, plan: dict, shots_dir):
    """
    Builds a finished, formatted KSP docx based on the school's template.
    1. Font size: 12pt Times New Roman everywhere.
    2. Table 1 ("Ход урока") starts strictly on Page 2.
    3. Normal horizontal text direction everywhere (all w:textDirection stripped).
    4. Paragraphs divided cleanly with space_after = Pt(5) and bold section headers.
    5. Section screenshots captured and embedded under student activities.
    6. Strictly removes any OOP / ZPR rows or mentions.
    """
    template_path = Path(template_path)
    target_path = Path(target_path)
    shutil.rmtree(BASE / 'ksp_screenshots', ignore_errors=True)

    if not template_path.is_file():
        raise FileNotFoundError(f"Шаблон КСП не найден: {template_path}")

    doc = docx.Document(str(template_path))

    if len(doc.tables) < 2:
        raise ValueError("Шаблон КСП должен содержать минимум 2 таблицы: шапку и таблицу хода урока")

    # Clean any w:textDirection from ALL tables to avoid rotated text
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for td in cell._tc.xpath('.//*[local-name()="textDirection"]'):
                    td.getparent().remove(td)

    t0 = doc.tables[0]
    t1 = doc.tables[1]
    sor_lesson = is_sor_lesson(source)
    soch_lesson = is_soch_lesson(source)
    if soch_lesson:
        validate_soch_stages(plan)
    elif sor_lesson:
        validate_sor_stages(plan)

    # 1. Remove all OOP / ZPR rows from Table 0
    for row in list(t0.rows):
        first_cell_text = row.cells[0].text if row.cells else ''
        if re.search(r'\bООП\b|\bЗПР\b|особым[и]? образовательн', first_cell_text, re.I):
            row._tr.getparent().remove(row._tr)

    # 2. Remove all OOP / ZPR rows from Table 1
    for row in list(t1.rows):
        first_cell_text = row.cells[0].text if row.cells else ''
        if re.search(r'\bООП\b|\bЗПР\b|особым[и]? образовательн', first_cell_text, re.I):
            row._tr.getparent().remove(row._tr)

    if sor_lesson or soch_lesson:
        # Two header rows + four stages; remove the fifth template stage entirely.
        while len(t1.rows) > (5 if soch_lesson else 6):
            row = t1.rows[-1]
            row._tr.getparent().remove(row._tr)

    # 3. Ensure Table 1 ("Ход урока") starts strictly on Page 2
    body = doc._body._element
    try:
        t0_idx = body.index(t0._tbl)
        t1_idx = body.index(t1._tbl)
        between_p_elems = [body[i] for i in range(t0_idx + 1, t1_idx) if body[i].tag.endswith('p')]

        for p_elem in between_p_elems[1:]:
            body.remove(p_elem)

        if between_p_elems:
            break_p = [p for p in doc.paragraphs if p._p == between_p_elems[0]][0]
            break_p.text = ''
            break_p.paragraph_format.space_before = Pt(0)
            break_p.paragraph_format.space_after = Pt(0)
            break_p.paragraph_format.line_spacing = Pt(1)
            r = break_p.add_run()
            r.add_break(WD_BREAK.PAGE)
        else:
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run()
            r.add_break(WD_BREAK.PAGE)
            t1._tbl.addprevious(p._p)
    except Exception:
        pass

    header = plan.get('header', {})

    class_label = source.get('grade_label') or source.get('class_name', '')
    if not class_label.endswith('ы') and not class_label.endswith('класс') and 'класс' not in class_label.lower():
        class_label += ' класс'

    theme_text = source.get('title', '')
    if source.get('number'):
        theme_text += f". Урок {source.get('number')}"
    if source.get('is_variative'):
        theme_text += " (Вариативный курс)"

    goals_text = '\n'.join(source.get('goals', []))
    if not goals_text and header.get('curriculum_goal'):
        goals_text = header.get('curriculum_goal', '')

    meta_mapping = {
        'Раздел': source.get('section') or header.get('section', ''),
        'ФИО педагога': os.environ.get('KSP_TEACHER', 'Кадыржанов Ж.К.'),
        'Предмет': source.get('subject') or 'Информатика',
        'Дата': source.get('date') or header.get('date', '________________'),
        'Класс': class_label,
        'Тема урока': theme_text,
        'Цели обучения': goals_text,
        'Цель урока': header.get('lesson_goals', ''),
        'Привитие ценностей': format_values_block(header.get('values', ''), source.get('title', ''), source.get('date', ''), source.get('number', '')),
        'Функциональная грамотность': header.get('functional_literacy', ''),
        'Искусственный интеллект': header.get('ai_tools', 'Chat gpt, google ai studio, claude, copilot, gemini')
    }

    # Populate Table 0 cells strictly in 12pt
    for row in t0.rows:
        if not row.cells:
            continue
        for p in row.cells[0].paragraphs:
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.15
            for r in p.runs:
                r.font.name = FONT_NAME
                r.font.size = FONT_SIZE
                r.bold = True

        label = row.cells[0].text.strip()
        for k, v in meta_mapping.items():
            if k in label and len(row.cells) > 1:
                set_cell_formatted(row.cells[1], v, bold=False, font_size=FONT_SIZE)
                break

    # Format Table 1 header rows strictly in 12pt
    if len(t1.rows) > 0:
        for p in t1.rows[0].cells[0].paragraphs:
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.15
            for r in p.runs:
                r.font.name = FONT_NAME
                r.font.size = FONT_SIZE
                r.bold = True

    if len(t1.rows) > 1:
        for cell in t1.rows[1].cells:
            for p in cell.paragraphs:
                p.paragraph_format.space_before = Pt(0)
                p.paragraph_format.space_after = Pt(2)
                p.paragraph_format.line_spacing = 1.15
                for r in p.runs:
                    r.font.name = FONT_NAME
                    r.font.size = FONT_SIZE
                    r.bold = True

    # Capture screenshots of lesson sections for interactive stages
    lesson_rel_path = source.get('lesson_path') or _normalize_lesson_rel_path(source.get('key', ''))
    slides_meta = get_lesson_slides_meta(lesson_rel_path)
    total_s = len(slides_meta)
    slide_shots = capture_lesson_slides(lesson_rel_path, output_dir=shots_dir)

    if total_s >= 9:
        stage_slide_indices = {
            0: [0],          # 1 section: Введение
            1: [1],          # 1 section: Разминка / Что такое ИИ
            2: [2, 3],       # 2 sections: Этические вопросы, Сферы применения
            3: [4, 7],       # 2 sections: Интерактивный кейс, Практическая работа
            4: [6, 8]        # 2 sections: Мини-проверка, Итоги урока
        }
    elif total_s >= 7:
        stage_slide_indices = {
            0: [0],
            1: [1],
            2: [2, 3],
            3: [4, min(5, total_s - 2)],
            4: [total_s - 2, total_s - 1]
        }
    elif total_s >= 5:
        stage_slide_indices = {
            0: [0],
            1: [1],
            2: [2],
            3: [3],
            4: [4]
        }
    else:
        stage_slide_indices = {i: [min(i, max(0, total_s - 1))] for i in range(5)}

    if soch_lesson:
        stage_slide_indices = {0: stage_slide_indices.get(0, []), 1: [], 2: []}
    elif sor_lesson:
        stage_slide_indices = {
            0: stage_slide_indices.get(0, []),
            1: [],  # No theory or warm-up screenshots inside an independent assessment.
            2: stage_slide_indices.get(3, []),
            3: stage_slide_indices.get(4, []),
        }

    # Populate Table 1 stages strictly in 12pt with formatted paragraphs and screenshots
    stages = plan.get('stages', [])
    for i, stage in enumerate(stages[:5]):
        row_idx = 2 + i
        if row_idx < len(t1.rows):
            r = t1.rows[row_idx]
            s_name = stage.get('stage_name', f"Этап {i+1}")
            set_cell_formatted(r.cells[0], s_name, bold=True, font_size=FONT_SIZE)

            # 1. Enriched teacher actions with Quote of the week & Values connections
            teacher_act = stage.get('teacher_actions', '')
            enrichment_index = [0, None, 4][i] if soch_lesson else [0, None, 3, 4][i] if sor_lesson else i
            if enrichment_index is not None:
                teacher_act = enrich_teacher_actions(teacher_act, enrichment_index, source.get('title', ''), source.get('date', ''), source.get('number', ''))
            set_cell_formatted(r.cells[1], teacher_act, font_size=FONT_SIZE)

            # 2. Student actions text
            set_cell_formatted(r.cells[2], stage.get('student_actions', ''), font_size=FONT_SIZE)

            # 3. Determine resources & attach matching screenshots
            stage_indices = stage_slide_indices.get(i, [])
            section_labels = []
            for s_idx in stage_indices:
                t = slides_meta[s_idx]['title'] if s_idx < len(slides_meta) else f"Раздел {s_idx+1}"
                section_labels.append(f"Раздел {s_idx+1} «{t}»")

            # Column 4: Assessment
            set_cell_formatted(r.cells[3], stage.get('assessment', ''), font_size=FONT_SIZE)

            # Column 5: Resources mentioning the exact sections
            raw_res = stage.get('resources', '').strip()
            if soch_lesson:
                res_text = 'Платформа alasster.github.io (электронное выполнение заданий СОЧ за четверть)'
            elif sor_lesson and i == 1:
                res_text = 'Платформа alasster.github.io (электронное выполнение заданий СОР по разделу)'
            elif not raw_res or 'alasster.github.io' not in raw_res.lower() or not re.search(r'раздел|слайд', raw_res, re.I):
                res_text = f"Платформа alasster.github.io ({', '.join(section_labels)})"
            else:
                res_text = raw_res
            set_cell_formatted(r.cells[4], res_text, font_size=FONT_SIZE)

            # Column 3: Insert screenshots matching the sections in Resources!
            for s_idx in stage_indices:
                shot_file = slide_shots.get(s_idx)
                if shot_file and os.path.isfile(shot_file):
                    s_title = slides_meta[s_idx]['title'] if s_idx < len(slides_meta) else f"Раздел {s_idx+1}"

                    p_cap = r.cells[2].add_paragraph()
                    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_cap.paragraph_format.space_before = Pt(3)
                    p_cap.paragraph_format.space_after = Pt(1)
                    r_cap = p_cap.add_run(f"Скриншот платформы alasster.github.io: Раздел {s_idx+1} «{s_title}»")
                    r_cap.font.name = FONT_NAME
                    r_cap.font.size = Pt(9.5)
                    r_cap.font.italic = True

                    p_shot = r.cells[2].add_paragraph()
                    p_shot.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    p_shot.paragraph_format.space_before = Pt(1)
                    p_shot.paragraph_format.space_after = Pt(4)
                    r_shot = p_shot.add_run()
                    r_shot.add_picture(shot_file, width=Inches(2.1))

    # Build locally (never write temp/rename files inside Google Drive folder)
    local_dir = BASE / '.runtime' / 'ksp' / 'out'
    local_dir.mkdir(parents=True, exist_ok=True)
    local_file = local_dir / f"{hashlib.md5(str(target_path).encode('utf-8')).hexdigest()[:12]}.docx"
    doc.save(str(local_file))

    doc_check = docx.Document(str(local_file))
    full_text = ' '.join(c.text for t in doc_check.tables for r in t.rows for c in r.cells)
    if re.search(r'\bООП\b|\bЗПР\b|особым[и]? образовательн', full_text, re.I):
        local_file.unlink(missing_ok=True)
        raise ValueError('В сформированном документе обнаружены запрещенные упоминания ООП/ЗПР!')

    # Single copy into Google Drive (Drive for Desktop syncs it to the cloud)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(str(local_file), str(target_path))
    if not target_path.is_file() or target_path.stat().st_size != local_file.stat().st_size:
        raise ValueError('Не удалось сохранить КСП в папку Google Диска')
    local_file.unlink(missing_ok=True)

    return str(target_path)


def docx_to_html(doc_path: Path | str) -> str:
    """Converts the DOCX tables and paragraphs into high-fidelity HTML preview."""
    doc_path = Path(doc_path)
    if not doc_path.is_file():
        return "<p>Файл не найден</p>"

    doc = docx.Document(str(doc_path))
    html_parts = []

    # Extract images mapped by relationship ID for embedding
    images = {}
    for rel in doc.part.rels.values():
        if "image" in rel.target_ref:
            try:
                img_data = rel.target_part.blob
                b64 = base64.b64encode(img_data).decode('ascii')
                images[rel.rId] = f"data:image/png;base64,{b64}"
            except Exception:
                pass

    for table in doc.tables:
        html_parts.append('<table class="ksp-table">')
        for row in table.rows:
            html_parts.append('<tr>')
            for cell in row.cells:
                html_parts.append('<td>')
                blips = cell._tc.xpath('.//*[local-name()="blip"]')
                for p in cell.paragraphs:
                    p_text = p.text.strip()
                    if p_text:
                        p_html = re.sub(r'^(\s*(?:[•\-*]|\d+\.|\d+\))?\s*(?:\*{1,2})?[А-ЯЁ][A-Za-zА-Яа-яЁё0-9—–\s().,/«»"\'\-]{1,75}?\s*[:—–-](?:\*{1,2})?)\s*', r'<strong>\1 </strong>', p_text)
                        html_parts.append(f'<p>{p_html}</p>')
                for blip in blips:
                    embed_id = blip.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed')
                    if embed_id and embed_id in images:
                        html_parts.append(f'<div class="ksp-img-box" style="text-align:center; margin:8px 0;"><img src="{images[embed_id]}" alt="Скриншот с alasster.github.io" style="max-width:280px; width:100%; border-radius:6px; box-shadow:0 2px 8px rgba(0,0,0,0.15); border: 1px solid #cbd5e1;"></div>')
                html_parts.append('</td>')
            html_parts.append('</tr>')
        html_parts.append('</table>')

    return '\n'.join(html_parts)
