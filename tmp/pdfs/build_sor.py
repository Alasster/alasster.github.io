import json
from pathlib import Path
from xml.sax.saxutils import escape
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, KeepTogether
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
root=Path('G:/Мой диск/alasster.github.io')
out=Path('C:/Users/Админ/.codex/visualizations/2026/12/09/01a2595e-68fb-77a0-bbce-3f1578ad77a3')
pdfmetrics.registerFont(TTFont('Arial','C:/Windows/Fonts/arial.ttf'))
pdfmetrics.registerFont(TTFont('Bold','C:/Windows/Fonts/arialbd.ttf'))
body=ParagraphStyle('body',fontName='Arial',fontSize=10.5,leading=15,spaceAfter=7)
head=ParagraphStyle('head',fontName='Bold',fontSize=12,leading=17,spaceAfter=8,textColor='#16364d')
title=ParagraphStyle('title',fontName='Bold',fontSize=19,leading=24,spaceAfter=12,textColor='#16364d')
def p(s,style=body): return Paragraph(escape(s).replace('\n','<br/>'),style)
bank=json.loads((root/'Личный кабинет/generator/materials/sor_10ogn_q2.json').read_text(encoding='utf-8'))['tasks']
by={t['order_index']:t for t in bank if str(t.get('variant'))=='1'}
indices=[1,2,3,5,6,9,10,11,15,19]
criteria=[
'Выбрана цель: расположить элементы в заданном порядке.',
'Выбраны обе команды a.sort() и a.sort(reverse=False), без лишних вариантов. sorted(a) возвращает новый список, a.reverse() лишь переворачивает порядок.',
'Указано 2. После сортировки список равен [2, 5, 8]; элемент с индексом 0 равен 2.',
'Вписано reverse. Параметр reverse=True задаёт убывающий порядок.',
'Верны все три соответствия. Локальный алгоритм допускает частичный балл: 1 верная пара - 0,33; 2 пары - 0,67; 3 пары - 1.',
'Выбрано a[j] > a[j + 1]. Больший левый элемент меняют местами с меньшим правым.',
'Все четыре действия расположены в указанном порядке.',
'Выбран [2, 4, 6, 7]. Минимум 2 меняется местами с первым элементом 7; элементы 4 и 6 сохраняют места.',
'Выбран [2, 5, 6, 8]. Элемент 5 вставляется между 2 и 6.',
'Выбраны 6 и 9, без лишних вариантов. Сдвигаются элементы, которые больше key = 4.'
]
story=[p('СОР • Вариант 1',title),p('Информатика · 10 ОГН\n«Алгоритмизация и программирование (Python)»\nЗадания, ответы и критерии · Максимум 10 баллов'),p('Проверочная попытка «Проверка учителем»: 10 из 10 (100%).\nСдана 14.12.2026. Результат подтверждён сервером.'),Spacer(1,12)]
for n,idx in enumerate(indices,1):
 if n in (5,8): story.extend([PageBreak(),p('СОР • Вариант 1',title)])
 t=by[idx]; a=t['answer_key']
 block=[p(f'Задание {n} · 1 балл',head),p(t['question_text'])]
 if t['options'] and n!=7: block.append(p('Варианты: '+'; '.join(t['options'][:4])+'.'))
 if n==5: block.append(p('Алгоритмы: Пузырёк; Выбор; Вставки.\nПриёмы: вставляет очередной элемент в отсортированную часть; сравнивает и меняет соседние элементы; находит минимум неотсортированной части.'))
 if n==7: block.append(p('Исходные действия: проверить, больше ли левый элемент правого; перейти к следующей соседней паре; если условие истинно, поменять элементы местами; взять соседние элементы a[j] и a[j + 1].'))
 if isinstance(a,dict): ans='\n'.join(f'{k} → {v}.' for k,v in a.items())
 elif isinstance(a,list): ans='\n'.join(f'{i}. {v}' for i,v in enumerate(a,1)) if n==7 else '; '.join(a)
 else: ans=str(a)
 block.extend([p('Правильный ответ: '+ans),p('За что ставится 1 балл: '+criteria[n-1]),Spacer(1,12)])
 story.append(KeepTogether(block))
story.extend([p('Итого: 10 заданий × 1 балл = 10 баллов.',head),p('Полные ответы подтверждены результатом 10/10. Частичные баллы задания 5 приведены по локальному коду проверки. Порядок вариантов ответа на сайте может меняться.'),Paragraph('<link href="https://alasster-cabinet.onrender.com/generator/exam/97460fae-b7a8-4eab-9a72-cbce013e5dd4">Ссылка на проверенную работу</link>',body)])
def footer(c,d):
 c.setFont('Arial',9); c.drawString(42,27,'СОР · 10 ОГН · Вариант 1 · Ключ для учителя'); c.drawRightString(553,27,str(d.page))
path=out/'SOR_10OGN_variant_1_answers.pdf'
SimpleDocTemplate(str(path),pagesize=(595.28,841.89),leftMargin=42,rightMargin=42,topMargin=38,bottomMargin=44).build(story,onFirstPage=footer,onLaterPages=footer)
print(path)
