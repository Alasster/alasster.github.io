export const LIMITS = { code:262144, file:2097152, files:8388608, output:300000, tabs:50 };
export const encoder = new TextEncoder();
export const id = () => crypto.randomUUID();
export const datedName = (date = new Date()) => 'Программа ' + new Intl.DateTimeFormat('ru-RU', {
  timeZone:'Asia/Qyzylorda', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
}).format(date).replace(', ', ' ').replaceAll(':','-') + '.py';
export function validPath(name) {
  return typeof name==='string' && name.length>0 && name.length<=180 && !name.startsWith('/') &&
    !/[\\\x00-\x1f]/.test(name) && !name.split('/').some(x=>!x || x==='.' || x==='..');
}
export function toBase64(bytes) {
  let text=''; for(let i=0;i<bytes.length;i+=16384) text+=String.fromCharCode(...bytes.subarray(i,i+16384)); return btoa(text);
}
export const fromBase64 = text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
export const packText = text=>toBase64(encoder.encode(text));
export function errorExplanation(error) {
  const type=error.type||'', message=error.message||'', m=message.toLowerCase();
  const q=message.match(/'([^']+)'/g)?.map(x=>x.slice(1,-1))||[];
  if(type==='NameError') {
    const name=q[0]||'', builtins=['print','input','int','float','str','len','range','list','sum','max','min'];
    const suggestion=errorSuggestion(error);
    if(suggestion)return `Функция «${name}» не найдена. Возможно, ты имел в виду «${suggestion}».`;
    if(builtins.includes(name.toLowerCase()) && name!==name.toLowerCase()) return `Напиши ${name.toLowerCase()} вместо ${name}: здесь важен размер букв.`;
    if(/[а-яё]/i.test(name)&&/[a-z]/i.test(name)) return `В названии «${name}» смешаны русские и английские буквы. Проверь раскладку клавиатуры.`;
    return `Название «${name}» не найдено. Проверь его написание и создай значение до этой строки.`;
  }
  if(type==='UnboundLocalError') return 'Здесь значение используется раньше, чем создаётся. Сначала задай его через знак =, затем используй.';
  if(type==='TabError') return 'В отступах смешаны Tab и пробелы. Сделай одинаковые отступы по 4 пробела.';
  if(type==='IndentationError') {
    if(m.includes('expected an indented')) return !(error.source||'').trim()
      ? 'После строки с двоеточием нет команд. Напиши внутри тела хотя бы одну команду с отступом в 4 пробела (клавиша Tab).'
      : 'После строки с двоеточием команды внутри тела должны быть сдвинуты вправо на 4 пробела (клавишей Tab).';
    if(m.includes('unexpected indent')) return 'В начале этой строки лишние пробелы. Уменьши отступ клавишами Shift+Tab.';
    return 'Строки сдвинуты вправо по-разному. Выровняй строки, которые должны выполняться вместе.';
  }
  if(type==='SyntaxError') {
    if(m.includes('expected ":"')||m.includes("expected ':'")) return 'В конце этой строки не хватает двоеточия : — поставь его после условия, цикла или объявления функции.';
    if(m.includes('unterminated')||m.includes('string literal')) return 'Текст не закрыт кавычкой. Проверь, что в начале и конце стоят одинаковые кавычки.';
    if(m.includes('was never closed')) return 'Открытая скобка осталась без пары. Добавь подходящую закрывающую скобку.';
    if(m.includes('unmatched')||m.includes('does not match opening')) return 'Скобки не совпадают. Проверь пары: (), [] и {}.';
    if(m.includes('outside loop')) return 'Эта команда работает только внутри цикла. Проверь её место и отступ слева.';
    if(m.includes('outside function')) return 'return работает только внутри своей функции. Проверь место команды и отступ слева.';
    if(m.includes("maybe you meant '=='") && /^\s*(if|elif|while)\b/.test(error.source||'')) return 'В условии для сравнения двух значений нужен знак ==, а не один знак =.';
    if(m.includes('cannot assign')) return 'Слева от = должно быть имя, например age = 15. Число, текст или вычисление слева использовать нельзя.';
    if(m.includes("maybe you meant '=='")) return 'Проверь знак = в этой строке. Если ты сравниваешь два значения, используй ==.';
    if(m.includes('invalid character')) return 'В этой строке есть неподходящий символ. Проверь кавычки и раскладку клавиатуры.';
    return 'Python не смог прочитать эту строку. Ошибка синтаксиса.';
  }
  if(type==='ZeroDivisionError') return 'Получилось деление на ноль. Проверь число после /, // или %: оно не должно быть нулём.';
  if(type==='IndexError') return 'Элемента с таким номером нет. Нумерация начинается с 0: у списка из 3 элементов номера 0, 1 и 2.';
  if(type==='KeyError') return `В словаре нет записи ${message}. Проверь название или используй .get(), если записи может не быть.`;
  if(type==='ValueError') {
    if(m.includes('int()')||m.includes('convert string to float')) return 'Этот текст не удалось превратить в число. Убери лишние символы; дробную часть отделяй точкой, например 3.5.';
    if(m.includes('unpack')) return 'Количество значений не совпадает с количеством имён слева от =. Проверь, сколько значений введено или получено.';
    if(m.includes('closed file')) return 'Файл уже закрыт. Открой его снова или перенеси это действие внутрь with open(...).';
    if(m.includes('not in list')) return 'Такого значения в списке нет. Проверь значение перед поиском или удалением.';
    if(m.includes('math domain')) return 'Для этого числа действие не определено. Например, обычный квадратный корень нельзя получить из отрицательного числа.';
    return 'Команда получила неподходящее значение. Проверь числа, текст и ограничения этой команды.';
  }
  if(type==='TypeError') {
    if(m.includes('not callable')) return 'Это значение нельзя запускать со скобками (). Возможно, ты заменил имя команды числом или текстом.';
    if(m.includes('not iterable')) return 'Здесь нужен набор значений, например список. Чтобы повторить действие несколько раз, используй range(число).';
    if(m.includes('not subscriptable')) return 'У этого значения нельзя выбрать элемент через []. Проверь, что это список, строка или словарь.';
    if(m.includes('indices must be')) return 'В квадратных скобках нужен целый номер элемента, например список[0]. Для текста из input() сначала используй int().';
    if(m.includes('positional argument')||m.includes('keyword argument')) return 'Команде передано не то количество значений или неподходящее имя параметра. Проверь содержимое скобок.';
    if(m.includes('write() argument must be str')) return 'В текстовый файл можно записать только текст. Преврати число в текст: f.write(str(число)).';
    if((m.includes('unsupported operand')||m.includes('concatenate'))&&m.includes('str')&&(m.includes('int')||m.includes('float'))) return 'Ты пытаешься соединить число и текст неподходящим способом. Для вычисления преврати текст в число через int() или float(); чтобы показать их рядом, используй print(число, текст).';
    if(m.includes('unsupported operand')||m.includes('concatenate')||m.includes('not supported between')) return 'Это действие не подходит для этих значений. Проверь, где у тебя число, а где текст; input() всегда возвращает текст.';
    return 'Команда получила значение неподходящего вида. Проверь, что ей нужно: число, текст или список.';
  }
  if(type==='AttributeError') {const missing=message.match(/has no attribute ['"]([^'"]+)['"]/i)?.[1]||q.at(-1)||'?';const suggestion=errorSuggestion(error);if(suggestion)return `Функция «${missing}» не найдена. Возможно, ты имел в виду «${suggestion}».`;return `У этого значения нет действия или свойства «${missing}». Проверь название и само значение перед точкой.`;}
  if(type==='ModuleNotFoundError'||type==='ImportError') return 'Не удалось подключить библиотеку. Проверь её имя. Свой файл .py можно добавить через «Добавить файлы»; другие библиотеки здесь могут быть недоступны.';
  if(type==='FileNotFoundError') return 'Файл не найден. Добавь его через «Добавить файлы» или проверь имя, папку и размер букв.';
  if(type==='FileExistsError') return 'Файл с таким именем уже есть. Выбери другое имя; режим x создаёт только новые файлы.';
  if(type==='IsADirectoryError') return 'Это папка, а нужен файл. Допиши имя файла после названия папки.';
  if(type==='NotADirectoryError') return 'В пути к файлу указано обычное имя файла вместо папки. Проверь путь.';
  if(type==='PermissionError') return 'Здесь нельзя изменить этот файл. Для своих файлов используй папку проекта.';
  if(type==='RuntimeError' && m.includes('пауза')) return 'Эта пауза надолго остановила бы игровое окно. Внутри async def используй await asyncio.sleep(секунды), чтобы окно продолжало отвечать.';
  if(type==='NotImplementedError') return 'Это действие здесь не поддерживается. Возможно, ему нужна обычная программа Python на компьютере, а не запуск в браузере.';
  if(type==='StopIteration') return 'В этом наборе закончились значения. Не запрашивай следующий элемент после конца или используй цикл for.';
  if(type==='RuntimeError' && m.includes('dictionary changed size')) return 'Словарь изменяется, пока ты перебираешь его. Перебирай копию, например list(словарь), или меняй его после цикла.';
  if(type==='RuntimeError' && m.includes('event loop')) return 'Здесь уже работает ожидание событий. В этой строке попробуй await вместо второго asyncio.run(...).';
  if(type==='UnsupportedOperation') return 'Файл открыт не для этого действия. Для чтения нужен режим r, для записи w или a, для обоих действий — r+.';
  if(type==='UnicodeDecodeError') return 'Файл не удалось прочитать как обычный текст. Если это картинка или звук, загружай его средствами Pygame. Для текстового файла проверь способ чтения — его кодировка может отличаться.';
  if(type==='UnicodeEncodeError') return 'В выбранной кодировке нельзя сохранить эти символы. Для обычного текста укажи encoding="utf-8".';
  if(type==='EOFError') return 'Закончились подготовленные данные для ввода. Добавь строки в поле ввода или выключи «Только эти данные».';
  if(type==='RecursionError') return 'Функция слишком много раз вызывает сама себя. Добавь условие остановки и проверь, что каждый вызов приближает к нему.';
  if(type==='TimeoutError') return message.includes('кадр')?'Игра надолго заняла один кадр. Добавь await asyncio.sleep(0) в цикл, чтобы окно успевало обновляться, или используй готовый пример Pygame.':'Программа слишком долго работает без остановки. Проверь цикл; при необходимости увеличь лимит времени.';
  if(type==='MemoryError') return 'Программе не хватило памяти. Уменьши размер списка, изображения или количество создаваемых значений.';
  if(type==='OutputLimitError') return 'Программа вывела слишком много текста. Уменьши количество print() или проверь, не повторяется ли вывод без конца.';
  if(type==='OverflowError') return 'Получилось слишком большое число для этой команды. Проверь исходные числа и вычисление.';
  if(type==='AssertionError') return 'Условие после assert оказалось неверным. Сравни ожидаемый результат с тем, что получилось.';
  if(type==='KeyboardInterrupt') return 'Выполнение остановлено. Можно изменить код и запустить его снова.';
  if(type==='SystemExit') return `Программа завершилась с кодом ${message}. Проверь условие, которое вызывает exit() или sys.exit().`;
  if(type==='OSError'&&m.includes('no space')) return 'В этой вкладке закончилось место: максимум 8 МБ и 100 файлов. Скачай копии и убери лишние файлы.';
  if(type==='OSError'&&m.includes('too large')) return 'Файл слишком большой для редактора. Размер одного файла — до 2 МБ.';
  if(type==='error') return 'Игра не смогла выполнить действие. Проверь pygame.init(), создание окна и загрузку изображения или звука.';
  return 'Программа остановилась в указанном месте. Проверь значения в этой строке; точное сообщение можно открыть ниже.';
}
export function errorSuggestion(error){
  if(typeof error.suggestion==='string'&&error.suggestion)return error.suggestion;
  return (String(error.details||'')+'\n'+String(error.message||'')).match(/Did you mean:\s*['"]([^'"]+)['"]/i)?.[1]||'';
}
export function errorExcerpt(error){
  const source=String(error.source||'').replace(/[\r\n]+$/,'');
  const chars=Array.from(source),column=Math.max(0,Math.min(chars.length,Number.isFinite(error.column)?error.column:(error.offset||1)-1));
  const end=Math.max(column+1,Math.min(chars.length,error.end_column??column+1));
  const expand=value=>value.replace(/\t/g,'    '),before=expand(chars.slice(0,column).join('')),marked=expand(chars.slice(column,end).join(''));
  const number=String(error.line||1),margin=' '.repeat(number.length);
  return number+' │ '+expand(source)+'\n'+margin+' │ '+' '.repeat(Array.from(before).length)+'^'.repeat(Math.max(1,Array.from(marked).length));
}
export function highlightPython(text) {
  const esc=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const kw=new Set('False None True and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield'.split(' '));
  const bi=new Set('abs all any bool bytes dict enumerate float format input int len list map max min open print range round set sorted str sum tuple type zip'.split(' '));
  const re=/(?:[rubf]{0,2})(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*(?:"|$)|'(?:\\.|[^'\\\n])*(?:'|$))|#[^\n]*|\b\d+(?:\.\d+)?\b|[\p{L}_][\p{L}\p{N}_]*/giu;
  let result='',last=0;
  for(const match of text.matchAll(re)) {
    result+=esc(text.slice(last,match.index)); const t=match[0];
    const cls=t.startsWith('#')?'tk-cm':/^[rubf]{0,2}["']/i.test(t)?'tk-str':/^\d/.test(t)?'tk-num':kw.has(t)?'tk-kw':bi.has(t)?'tk-bi':'';
    result+=cls?`<span class="${cls}">${esc(t)}</span>`:esc(t);last=match.index+t.length;
  }
  return result+esc(text.slice(last))+'\n';
}
