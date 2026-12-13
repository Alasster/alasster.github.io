/* Flaticon UIcons Rounded Regular 3.3.1. Source and license: ../стили/vendor/flaticon/LICENSE */
(function () {
  'use strict';

  // Reviewed against the actual content of all 34 lessons / 249 slides.
  const stages = {
    "11-q2-4": [
      null,
      null,
      { "icon": "book-alt", "title": "Теория · Вспоминаем Python" }
    ],
    "10emn-q2-1": [
      { "icon": "home", "title": "Рекурсия" },
      { "icon": "binary", "title": "Вспоминаем Python: def" },
      { "icon": "refresh", "title": "Функция вызывает саму себя" },
      { "icon": "binary", "title": "Примеры рекурсивного кода" },
      { "icon": "edit", "title": "Открываем Python IDLE" },
      { "icon": "computer", "title": "Практика: пишем рекурсивный код" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-2": [
      { "icon": "home", "title": "Рекурсия · База и шаг" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "layers", "title": "База и шаг" },
      { "icon": "settings-sliders", "title": "Интерактив: факториал" },
      { "icon": "shield-check", "title": "Проверка корректности" },
      { "icon": "computer", "title": "Практика в Python" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-3": [
      { "icon": "home", "title": "Рекурсия · Стек вызовов" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "layers", "title": "Принцип LIFO и стек" },
      { "icon": "binary", "title": "Прямой и обратный ход" },
      { "icon": "shield-check", "title": "Лимит глубины рекурсии" },
      { "icon": "computer", "title": "Практика в Python IDLE" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-4": [
      { "icon": "home", "title": "Рекурсия · Факториал и степени" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "calculator", "title": "Математическая индукция" },
      { "icon": "sitemap", "title": "Дерево ветвления Фибоначчи" },
      { "icon": "binary", "title": "Двойная база Фибоначчи" },
      { "icon": "computer", "title": "Практика в Python IDLE" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-5": [
      { "icon": "home", "title": "Рекурсия · Разбор чисел" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "calculator", "title": "Прием декомпозиции числа" },
      { "icon": "binary", "title": "Разбор кода суммы цифр" },
      { "icon": "layers", "title": "Перевод в двоичную систему" },
      { "icon": "computer", "title": "Практика в Python IDLE" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-6": [
      { "icon": "home", "title": "Рекурсия · Строки и списки" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "text", "title": "Прием «Голова и хвост»" },
      { "icon": "binary", "title": "Проверка палиндромов" },
      { "icon": "list", "title": "Рекурсия по спискам" },
      { "icon": "computer", "title": "Практика в Python IDLE" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-7": [
      { "icon": "home", "title": "Рекурсия · Рекурсия или цикл" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "memory", "title": "Память и скорость: O(1) vs O(N)" },
      { "icon": "binary", "title": "Алгоритм Евклида (НОД)" },
      { "icon": "scale", "title": "Правила выбора подхода" },
      { "icon": "computer", "title": "Практика в Python IDLE" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10emn-q2-8": [
      { "icon": "home", "title": "Рекурсия · Практикум" },
      { "icon": "check", "title": "Повторение предыдущей темы" },
      { "icon": "layers", "title": "Рекурсия: что это, как работает и зачем нужна" },
      { "icon": "computer", "title": "Практикум СОР в IDLE" },
      { "icon": "check", "title": "Мини-проверка к СОР" },
      { "icon": "flag", "title": "Итоги и дескриптор" }
    ],
    "10ogn-q2-1": [
      { "icon": "home", "title": "Алгоритмы сортировки" },
      { "icon": "layers", "title": "Что значит «отсортировать»" },
      { "icon": "binary", "title": "Списки и сортировка в Python" },
      { "icon": "computer", "title": "Как запускать код в Python IDLE" },
      { "icon": "edit", "title": "Практическая работа в Python" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги урока и дескриптор" }
    ],
    "9-q2-7": [
      { "icon": "home", "title": "СОР 2: Построение логических схем" },
      { "icon": "check", "title": "Повторение" },
      { "icon": "computer", "title": "Практика · Симулятор логических схем" },
      { "icon": "flag", "title": "Итоги урока" }
    ],
    "9-q2-1": [
      { "icon": "bulb", "title": "Логические операции" },
      { "icon": "binary", "title": "Как компьютер работает с логикой" },
      { "icon": "star", "title": "Логическое умножение · конъюнкция · И" },
      { "icon": "plus", "title": "Логическая сумма · дизъюнкция · ИЛИ" },
      { "icon": "refresh", "title": "Логическое отрицание · инверсия · НЕ" },
      { "icon": "arrow-comparison", "title": "Исключающее ИЛИ · XOR" },
      { "icon": "arrow-right", "title": "Логическое следование · импликация" },
      { "icon": "link", "title": "Логическое равенство · эквивалентность" },
      { "icon": "computer", "title": "Практическая работа · 10 баллов" },
      { "icon": "check", "title": "Мини-проверка" },
      { "icon": "flag", "title": "Итоги урока" }
    ],
    "9-1": [
{
        "icon": "home",
        "title": "Социальный и этический аспекты применения искусственного интеллекта"
      },
      {
        "icon": "brain",
        "title": "Что такое ИИ — и как он меняет нашу жизнь?"
      },
      {
        "icon": "scale",
        "title": "Три этических вопроса к любой системе ИИ"
      },
      {
        "icon": "layers",
        "title": "ИИ в четырех сферах: польза и риск"
      },
      {
        "icon": "comment-alt",
        "title": "Интерактив: разберите кейс как экспертная комиссия"
      },
      {
        "icon": "comment-alt",
        "title": "Как спорить об ИИ грамотно"
      },
      {
        "icon": "check",
        "title": "Мини-проверка"
      },
      {
        "icon": "computer",
        "title": "Практическая работа на 10 минут"
      },
      {
        "icon": "flag",
        "title": "ИИ должен помогать человеку, а не прятать решение"
      }
    ],
    "9-2": [
{
        "icon": "home",
        "title": "IP-адрескомпьютера"
      },
      {
        "icon": "check",
        "title": "Тест по прошлой теме"
      },
      {
        "icon": "globe",
        "title": "Устройству тоже нужен адрес"
      },
      {
        "icon": "binary",
        "title": "Четыре числа — 32 бита"
      },
      {
        "icon": "globe",
        "title": "IPv6 — адресов хватит надолго"
      },
      {
        "icon": "layers",
        "title": "Один IP — разные роли"
      },
      {
        "icon": "network",
        "title": "Как один адрес делится на всех?"
      },
      {
        "icon": "search",
        "title": "IP-детектор"
      },
      {
        "icon": "shield-check",
        "title": "Что IP знает о вас?"
      },
      {
        "icon": "computer",
        "title": "Сетевая лаборатория"
      },
      {
        "icon": "flag",
        "title": "Как оценить результат"
      }
    ],
    "9-3": [
{
        "icon": "home",
        "title": "IP-адрескомпьютераи протоколы"
      },
      {
        "icon": "puzzle",
        "title": "Собери IP-адрес"
      },
      {
        "icon": "book-alt",
        "title": "У интернета есть правила"
      },
      {
        "icon": "layers",
        "title": "Загрузить файл или открыть сайт?"
      },
      {
        "icon": "computer",
        "title": "Исследуем протоколы"
      },
      {
        "icon": "flag",
        "title": "Проверь себя за минуту"
      }
    ],
    "9-4": [
{
        "icon": "home",
        "title": "IP-адрес.Маска подсети"
      },
      {
        "icon": "refresh",
        "title": "IP-адрес и протоколы: что помним?"
      },
      {
        "icon": "network",
        "title": "Где сеть, а где компьютер?"
      },
      {
        "icon": "binary",
        "title": "Восемь переключателей — один октет"
      },
      {
        "icon": "calculator",
        "title": "Из адреса компьютера — адрес его сети"
      },
      {
        "icon": "calculator",
        "title": "Почему получается 128?"
      },
      {
        "icon": "computer",
        "title": "Найди адрес сети"
      },
      {
        "icon": "flag",
        "title": "Как оценить результат"
      }
    ],
    "9-5": [
{
        "icon": "home",
        "title": "Доменнаясистема имён"
      },
      {
        "icon": "refresh",
        "title": "Вспомним IP-адрес и маску подсети"
      },
      {
        "icon": "globe",
        "title": "DNS — телефонный справочник интернета"
      },
      {
        "icon": "puzzle",
        "title": "Узнай сервис. Собери домен."
      },
      {
        "icon": "network",
        "title": "У каждого протокола своя работа"
      },
      {
        "icon": "computer",
        "title": "Мастерская DNS: запусти школьную олимпиаду"
      },
      {
        "icon": "flag",
        "title": "Как оценить результат"
      }
    ],
    "9-6": [
{
        "icon": "home",
        "title": "Пропускнаяспособность сети"
      },
      {
        "icon": "refresh",
        "title": "Вспомним адресацию и протоколы сети"
      },
      {
        "icon": "tachometer-fast",
        "title": "Пропускная способность и единицы измерения"
      },
      {
        "icon": "calculator",
        "title": "Математическая модель: Q = v × t"
      },
      {
        "icon": "computer",
        "title": "Практическая лаборатория связиста"
      },
      {
        "icon": "flag",
        "title": "Итоги урока"
      }
    ],
    "9-7": [
{
        "icon": "home",
        "title": "СОР 1: Пропускнаяспособность сети"
      },
      {
        "icon": "check",
        "title": "Правила проведения суммативной работы"
      },
      {
        "icon": "computer",
        "title": "Формулы и практические задачи связиста"
      },
      {
        "icon": "flag",
        "title": "Критерии оценивания и дескрипторы СОР"
      }
    ],
    "10emn-1-2": [
{
        "icon": "home",
        "title": "История развития искусственного интеллекта"
      },
      {
        "icon": "target",
        "title": "Главная мысль урока"
      },
      {
        "icon": "time-past",
        "title": "Карта развития ИИ: от идеи к массовому инструменту"
      },
      {
        "icon": "book-alt",
        "title": "Разберите этап глубже"
      },
      {
        "icon": "settings-sliders",
        "title": "Лаборатория: почему прорыв случается не всегда?"
      },
      {
        "icon": "snowflake",
        "title": "Почему были “зимы ИИ”?"
      },
      {
        "icon": "database",
        "title": "Как данные изменили ИИ"
      },
      {
        "icon": "microchip",
        "title": "Как технологии изменили ИИ"
      },
      {
        "icon": "computer",
        "title": "Задание: Летопись развития ИИ"
      },
      {
        "icon": "check",
        "title": "Проверь анализ"
      },
      {
        "icon": "flag",
        "title": "Итог урока"
      }
    ],
    "10emn-10": [
{
        "icon": "home",
        "title": "Алгоритмы МО:Ближайшие соседи (k-NN)"
      },
      {
        "icon": "list-check",
        "title": "5 шагов алгоритма k-NN по порядку"
      },
      {
        "icon": "network",
        "title": "Как устроен k-NN: точки, расстояние и голосование"
      },
      {
        "icon": "settings-sliders",
        "title": "Расстояние и классификация на числовой прямой"
      },
      {
        "icon": "computer",
        "title": "Расчёт в тетради и табличная модель"
      },
      {
        "icon": "flag",
        "title": "Критерии оценивания: 10 баллов"
      }
    ],
    "10emn-11": [
{
        "icon": "home",
        "title": "СОР 1. Алгоритмы МО:Группировка похожих (k-means)"
      },
      {
        "icon": "check",
        "title": "Правила проведения суммативной работы"
      },
      {
        "icon": "brain",
        "title": "k-means — метод k-средних"
      },
      {
        "icon": "database",
        "title": "Есть числа. Групп пока нет."
      },
      {
        "icon": "target",
        "title": "Поставим два ориентира: 1 и 9"
      },
      {
        "icon": "calculator",
        "title": "Разберём одну доставку: 2 км"
      },
      {
        "icon": "network",
        "title": "Каждый объект идёт к ближайшему центру"
      },
      {
        "icon": "calculator",
        "title": "Центр группы — её среднее"
      },
      {
        "icon": "refresh",
        "title": "Центры изменились. Проверим группы ещё раз."
      },
      {
        "icon": "refresh",
        "title": "Вот зачем нужно перераспределение"
      },
      {
        "icon": "computer",
        "title": "Таблица выполняет те же действия за нас"
      },
      {
        "icon": "flag",
        "title": "Дескрипторы и итог урока"
      }
    ],
    "10emn-12": [
{
        "icon": "home",
        "title": "Алгоритмы МО:Линейная регрессия: простой числовой прогноз"
      },
      {
        "icon": "chart-line-up",
        "title": "Линейная регрессия"
      },
      {
        "icon": "database",
        "title": "Одна пара — одно наблюдение"
      },
      {
        "icon": "chart-line-up",
        "title": "Пару (2, 5) можно увидеть"
      },
      {
        "icon": "calculator",
        "title": "Прямая превращается в формулу"
      },
      {
        "icon": "settings-sliders",
        "title": "Коэффициенты подбирают по данным"
      },
      {
        "icon": "chart-line-up",
        "title": "Прогноз и известный ответ могут различаться"
      },
      {
        "icon": "check",
        "title": "Одна удачная точка — ещё не вся проверка"
      },
      {
        "icon": "shield-check",
        "title": "Формула посчитает. Но можно ли ей доверять?"
      },
      {
        "icon": "computer",
        "title": "Построим модель по четырём парам"
      },
      {
        "icon": "check",
        "title": "Выбери, как проверить понимание"
      },
      {
        "icon": "flag",
        "title": "Дескрипторы и итог урока"
      }
    ],
    "10-ЕМН-13-.-СОЧ": [
      {
        "icon": "home",
        "title": "Суммативная работа за четверть"
      },
      {
        "icon": "check",
        "title": "Порядок выполнения СОЧ"
      },
      {
        "icon": "flag",
        "title": "Итоги за 1 четверть"
      }
    ],
    "10emn-3": [
{
        "icon": "home",
        "title": "Основные понятиямашинного обучения"
      },
      {
        "icon": "check",
        "title": "Тест по прошлой теме"
      },
      {
        "icon": "brain",
        "title": "Не прописывать все правила, а находить их"
      },
      {
        "icon": "network",
        "title": "Пять понятий — один процесс"
      },
      {
        "icon": "database",
        "title": "С чего начинается обучение?"
      },
      {
        "icon": "tags",
        "title": "Что известно об объекте?"
      },
      {
        "icon": "refresh",
        "title": "Попытка → ошибка → корректировка"
      },
      {
        "icon": "brain",
        "title": "Что получилось после обучения?"
      },
      {
        "icon": "search",
        "title": "Как модель отвечает для нового объекта?"
      },
      {
        "icon": "computer",
        "title": "ML-детектив · 10 баллов"
      },
      {
        "icon": "flag",
        "title": "Как оценить результат"
      }
    ],
    "10emn-4": [
{
        "icon": "home",
        "title": "Практика:Машинное обучение ML"
      },
      {
        "icon": "network",
        "title": "Короткая схема машинного обучения"
      },
      {
        "icon": "computer",
        "title": "Научите компьютер распознавать изображения, звуки и позы"
      },
      {
        "icon": "flag",
        "title": "Оценивание: 10 баллов"
      }
    ],
    "10emn-5": [
{
        "icon": "home",
        "title": "Перцептрон и егоназначение"
      },
      {
        "icon": "brain",
        "title": "Перцептрон — первый шаг к нейросетям"
      },
      {
        "icon": "network",
        "title": "Схема Перцептрона"
      },
      {
        "icon": "calculator",
        "title": "Сумматор E объединяет сигналы"
      },
      {
        "icon": "settings-sliders",
        "title": "Функция активации φ(net) даёт выход"
      },
      {
        "icon": "triangle-warning",
        "title": "Что умеет перцептрон — и где ошибается"
      },
      {
        "icon": "computer",
        "title": "Нарисуйте и рассчитайте свой перцептрон"
      },
      {
        "icon": "flag",
        "title": "Критерии успеха — 10 баллов"
      }
    ],
    "10emn-6": [
{
        "icon": "home",
        "title": "Перцептронв Excel"
      },
      {
        "icon": "computer",
        "title": "Соберите и подпишите схему перцептрона"
      },
      {
        "icon": "computer",
        "title": "Нарисуйте и рассчитайте свой перцептрон"
      },
      {
        "icon": "computer",
        "title": "Однослойная нейросеть: «Идём в кино?»"
      },
      {
        "icon": "flag",
        "title": "От схемы — к решению в Excel"
      }
    ],
    "10emn-7": [
{
        "icon": "home",
        "title": "Однослойныйперцептронв Excel"
      },
      {
        "icon": "computer",
        "title": "Скачайте документ и выполните задачу в Excel"
      },
      {
        "icon": "flag",
        "title": "Проверка задания: 10 баллов"
      }
    ],
    "10emn-8": [
{
        "icon": "home",
        "title": "Моделимашинного обучения"
      },
      {
        "icon": "brain",
        "title": "Машинное обучение —учимся на примерах"
      },
      {
        "icon": "layers",
        "title": "Три способа научить модель"
      },
      {
        "icon": "tags",
        "title": "Сначала примеры с ответами"
      },
      {
        "icon": "users",
        "title": "Найти похожих без подсказки"
      },
      {
        "icon": "trophy",
        "title": "Пробую → получаю награду → учусь"
      },
      {
        "icon": "arrow-comparison",
        "title": "Как не перепутать виды обучения?"
      },
      {
        "icon": "computer",
        "title": "Запустите умный город"
      },
      {
        "icon": "flag",
        "title": "Ваш проект: 10 баллов"
      }
    ],
    "10emn-9": [
{
        "icon": "home",
        "title": "Управлениежестами"
      },
      {
        "icon": "computer",
        "title": "Научи модель управлять музыкой жестами"
      },
      {
        "icon": "computer",
        "title": "AI-панель: камера → команда"
      },
      {
        "icon": "flag",
        "title": "Дескриптор к практической работе «AI-панель»"
      },
      {
        "icon": "flag",
        "title": "Динозаврик: игра под управлением ИИ"
      }
    ],
    "10ogn-1": [
{
        "icon": "home",
        "title": "История развития искусственного интеллекта"
      },
      {
        "icon": "target",
        "title": "Главная мысль урока"
      },
      {
        "icon": "time-past",
        "title": "Карта развития ИИ: от идеи к массовому инструменту"
      },
      {
        "icon": "book-alt",
        "title": "Разберите этап глубже"
      },
      {
        "icon": "settings-sliders",
        "title": "Лаборатория: почему прорыв случается не всегда?"
      },
      {
        "icon": "snowflake",
        "title": "Почему были “зимы ИИ”?"
      },
      {
        "icon": "database",
        "title": "Как данные изменили ИИ"
      },
      {
        "icon": "microchip",
        "title": "Как технологии изменили ИИ"
      },
      {
        "icon": "comment-alt",
        "title": "Мини-кейс: почему ChatGPT стал возможен?"
      },
      {
        "icon": "check",
        "title": "Проверь анализ"
      },
      {
        "icon": "flag",
        "title": "Итог урока"
      }
    ],
    "10ogn-2": [
{
        "icon": "home",
        "title": "Основные понятиямашинного обучения"
      },
      {
        "icon": "check",
        "title": "Тест по прошлой теме"
      },
      {
        "icon": "brain",
        "title": "Не прописывать все правила, а находить их"
      },
      {
        "icon": "network",
        "title": "Пять понятий — один процесс"
      },
      {
        "icon": "database",
        "title": "С чего начинается обучение?"
      },
      {
        "icon": "tags",
        "title": "Что известно об объекте?"
      },
      {
        "icon": "refresh",
        "title": "Попытка → ошибка → корректировка"
      },
      {
        "icon": "brain",
        "title": "Что получилось после обучения?"
      },
      {
        "icon": "search",
        "title": "Как модель отвечает для нового объекта?"
      },
      {
        "icon": "computer",
        "title": "ML-детектив · 10 баллов"
      },
      {
        "icon": "flag",
        "title": "Как оценить результат"
      }
    ],
    "10ogn-3": [
{
        "icon": "home",
        "title": "Моделимашинного обучения"
      },
      {
        "icon": "brain",
        "title": "Как компьютер может учиться?"
      },
      {
        "icon": "layers",
        "title": "Три способа научить модель"
      },
      {
        "icon": "tags",
        "title": "Размеченные данные показывают ответ"
      },
      {
        "icon": "users",
        "title": "Структура спрятана внутри данных"
      },
      {
        "icon": "trophy",
        "title": "Обучение через действия и последствия"
      },
      {
        "icon": "arrow-comparison",
        "title": "Как не перепутать виды обучения?"
      },
      {
        "icon": "computer",
        "title": "Научите компьютер распознавать изображения, звуки и позы"
      },
      {
        "icon": "flag",
        "title": "Оценивание: 10 баллов"
      }
    ],
    "10ogn-4": [
{
        "icon": "home",
        "title": "Создаюсвою презентацию"
      },
      {
        "icon": "target",
        "title": "Что должно быть готово к звонку?"
      },
      {
        "icon": "layers",
        "title": "Выберите тему"
      },
      {
        "icon": "presentation",
        "title": "Что должно быть на слайдах?"
      },
      {
        "icon": "flag",
        "title": "10 баллов за собственную работу"
      },
      {
        "icon": "flag",
        "title": "Что осталось у вас, а не у нейросети?"
      }
    ],
    "10ogn-5": [
{
        "icon": "home",
        "title": "Перцептрон и егоназначение"
      },
      {
        "icon": "brain",
        "title": "Как компьютер учится на примерах"
      },
      {
        "icon": "network",
        "title": "Схема Перцептрона"
      },
      {
        "icon": "calculator",
        "title": "Сумматор E объединяет сигналы"
      },
      {
        "icon": "settings-sliders",
        "title": "Функция активации φ(net) даёт выход"
      },
      {
        "icon": "triangle-warning",
        "title": "Что умеет перцептрон — и где ошибается"
      },
      {
        "icon": "computer",
        "title": "Нарисуйте и рассчитайте свой перцептрон"
      },
      {
        "icon": "flag",
        "title": "Критерии успеха — 10 баллов"
      }
    ],
    "10ogn-6": [
{
        "icon": "home",
        "title": "Перцептронв Excel"
      },
      {
        "icon": "computer",
        "title": "Соберите и подпишите схему перцептрона"
      },
      {
        "icon": "computer",
        "title": "Нарисуйте и рассчитайте свой перцептрон"
      },
      {
        "icon": "computer",
        "title": "Однослойная нейросеть: «Идём в кино?»"
      },
      {
        "icon": "flag",
        "title": "От схемы — к решению в Excel"
      }
    ],
    "10ogn-7": [
{
        "icon": "home",
        "title": "СОР 1: Перцептрон  и его назначение"
      },
      {
        "icon": "check",
        "title": "Правила проведения суммативной работы"
      },
      {
        "icon": "computer",
        "title": "Практическая работа: «Перцептрон в Excel — Кредитный скоринг»"
      },
      {
        "icon": "flag",
        "title": "Критерии оценивания: «Перцептрон в Excel»"
      }
    ],
    "11-1": [
{
        "icon": "home",
        "title": "Нейронные сети"
      },
      {
        "icon": "brain",
        "title": "Что это такое?"
      },
      {
        "icon": "network",
        "title": "Из чего состоит нейросеть?"
      },
      {
        "icon": "layers",
        "title": "Где это применяется?"
      },
      {
        "icon": "computer",
        "title": "Quick, Draw!"
      },
      {
        "icon": "computer",
        "title": "Moral Machine"
      },
      {
        "icon": "flag",
        "title": "Знаете ли вы?"
      }
    ],
    "11-2": [
{
        "icon": "home",
        "title": "Задачи нейронных сетей"
      },
      {
        "icon": "layers",
        "title": "1. Классификация"
      },
      {
        "icon": "chart-line-up",
        "title": "2. Регрессия"
      },
      {
        "icon": "eye",
        "title": "3. Распознавание образов"
      },
      {
        "icon": "arrow-comparison",
        "title": "Сравним задачи?"
      },
      {
        "icon": "check",
        "title": "Проверь себя"
      },
      {
        "icon": "flag",
        "title": "Практика: Teachable Machine"
      }
    ],
    "11-3": [
      {
        "icon": "home",
        "title": "Классификация задач ИИ"
      },
      {
        "icon": "layers",
        "title": "Смотри на действие с данными"
      },
      {
        "icon": "computer",
        "title": "Создай презентацию: «ИИ в реальной жизни»"
      },
      {
        "icon": "flag",
        "title": "Оценивается не объём текста, а собственное исследование"
      }
    ],
    "11-4": [
{
        "icon": "home",
        "title": "Классификациязадач ИИ"
      },
      {
        "icon": "layers",
        "title": "Пять тем презентаций: что есть что?"
      },
      {
        "icon": "computer",
        "title": "Научите компьютер распознавать изображения, звуки и позы"
      },
      {
        "icon": "flag",
        "title": "Оценивание: 10 баллов"
      }
    ],
    "11-5": [
{
        "icon": "home",
        "title": "Управлениежестами"
      },
      {
        "icon": "computer",
        "title": "Научи модель управлять музыкой жестами"
      },
      {
        "icon": "computer",
        "title": "AI-панель: камера → команда"
      },
      {
        "icon": "flag",
        "title": "Дескриптор к практической работе «AI-панель»"
      },
      {
        "icon": "flag",
        "title": "Динозаврик: игра под управлением ИИ"
      }
    ],
    "11-6": [
{
        "icon": "home",
        "title": "Основы моделированиянейронных сетей"
      },
      {
        "icon": "microchip",
        "title": "Из чего состоит искусственный нейрон?"
      },
      {
        "icon": "network",
        "title": "Как нейроны объединяются в сеть из слоёв?"
      },
      {
        "icon": "computer",
        "title": "Практическая работа: перцептрон и таблица решений"
      },
      {
        "icon": "flag",
        "title": "Критерии оценивания: 10 баллов"
      }
    ],
    "11-7": [
{
        "icon": "home",
        "title": "СОР 1: Моделирование нейронных сетей"
      },
      {
        "icon": "check",
        "title": "Правила проведения суммативной работы"
      },
      {
        "icon": "arrow-right",
        "title": "Прямой проход (Forward Propagation)"
      },
      {
        "icon": "settings-sliders",
        "title": "Функции активации: зачем они нужны?"
      },
      {
        "icon": "refresh",
        "title": "Обратное распространение (Backpropagation)"
      },
      {
        "icon": "computer",
        "title": "Практикум: 4 шага обучения нейрона (Backpropagation)"
      },
      {
        "icon": "flag",
        "title": "Критерии оценивания: 10 баллов"
      }
    ],
    "10ogn-q2-1": [
      {
        "icon": "home",
        "title": "Алгоритмы сортировки"
      },
      {
        "icon": "layers",
        "title": "Что значит «отсортировать»"
      },
      {
        "icon": "list",
        "title": "Списки и сортировка в Python"
      },
      {
        "icon": "binary",
        "title": "Как запускать код в Python IDLE"
      },
      {
        "icon": "computer",
        "title": "Практическая работа в Python"
      },
      {
        "icon": "check",
        "title": "Мини-проверка"
      },
      {
        "icon": "flag",
        "title": "Итоги урока и дескриптор"
      }
    ]
  };

  const aliases = {
    "house": "home",
    "book-open": "book-alt",
    "layer-group": "layers",
    "xmark": "cross",
    "check": "check",
    "arrow-right": "arrow-right",
    "arrow-left": "arrow-left",
    "lightbulb": "bulb",
    "table-cells": "list",
    "toggle-on": "settings-sliders",
    "quote-left": "comments",
    "arrow-pointer": "computer",
    "check-double": "check",
    "ticket": "credit-card",
    "database": "database",
    "microchip": "microchip",
    "check-circle": "check",
    "brain": "brain",
    "chevron-left": "arrow-small-left",
    "chevron-right": "arrow-small-right",
    "desktop": "computer",
    "laptop-code": "computer",
    "language": "language",
    "rotate-left": "refresh",
    "up-right-from-square": "arrow-up-right-from-square",
    "diagram-project": "network",
    "network-wired": "network",
    "truck-fast": "time-fast",
    "project-diagram": "network",
    "comments": "comments",
    "pen": "pen-clip",
    "flag": "flag",
    "flag-checkered": "flag",
    "timeline": "time-past",
    "chart-line": "chart-line-up",
    "sitemap": "sitemap",
    "user-gear": "user-gear",
    "chart-simple": "chart-histogram",
    "wand-magic-sparkles": "magic-wand",
    "triangle-exclamation": "triangle-warning",
    "image": "picture",
    "satellite-dish": "satellite-dish",
    "memory": "memory",
    "gauge-high": "tachometer-fast",
    "cloud": "cloud",
    "server": "database",
    "user-check": "user-check",
    "shield-halved": "shield-check",
    "eye": "eye",
    "play": "play",
    "scale-balanced": "scale",
    "heart-pulse": "heart",
    "school": "school",
    "credit-card": "credit-card",
    "circle-check": "check",
    "sliders": "settings-sliders",
    "user": "user",
    "users": "users",
    "edit": "edit",
    "pen-nib": "pen-nib",
    "award": "trophy",
    "user-graduate": "graduation-cap",
    "list-ol": "list",
    "link": "link",
    "clock-rotate-left": "time-past",
    "bolt": "bolt",
    "graduation-cap": "graduation-cap",
    "notes-medical": "stethoscope",
    "paint-brush": "paint-brush",
    "cloud-sun": "cloud-sun",
    "gamepad": "gamepad",
    "flask": "flask",
    "pencil-alt": "pencil",
    "face-smile": "smile",
    "microphone": "microphone",
    "font": "text",
    "robot": "robot",
    "external-link-alt": "arrow-up-right-from-square",
    "user-shield": "user-shield",
    "people-arrows": "users-alt",
    "user-tie": "user",
    "magnifying-glass-chart": "search",
    "circle-question": "interrogation",
    "person-circle-exclamation": "user",
    "lock-open": "unlock",
    "star": "star",
    "arrow-right-from-bracket": "sign-out-alt",
    "spinner": "loading",
    "arrow-down-1-9": "arrow-comparison",
    "arrow-up-9-1": "arrow-comparison",
    "arrow-down-9-1": "arrow-comparison",
    "arrow-down-a-z": "arrow-comparison",
    "arrow-up-z-a": "arrow-comparison",
    "arrows-up-down": "arrow-comparison",
    "arrows-left-right": "arrow-comparison",
    "sort": "arrow-comparison",
    "sort-up": "arrow-comparison",
    "sort-down": "arrow-comparison",
    "magnifying-glass": "search",
    "search": "search",
    "list-check": "list-check",
    "list": "list",
    "list-ul": "list",
    "repeat": "refresh",
    "rotate": "refresh",
    "arrows-rotate": "refresh",
    "code": "binary",
    "file-code": "edit",
    "file": "edit",
    "file-lines": "book-alt",
    "terminal": "computer",
    "keyboard": "computer",
    "folder": "folder",
    "folder-open": "folder",
    "floppy-disk": "download",
    "save": "download",
    "circle-info": "interrogation",
    "info-circle": "interrogation",
    "wand-magic": "magic-wand",
    "sparkles": "magic-wand",
    "bolt-lightning": "bolt",
    "gears": "settings-sliders",
    "gear": "settings-sliders",
    "cog": "settings-sliders",
    "stop": "cross",
    "circle-stop": "cross",
    "arrow-down-long": "arrow-comparison",
    "arrow-down-short-wide": "arrow-comparison",
    "arrow-down-wide-short": "arrow-comparison",
    "arrow-right-arrow-left": "arrow-comparison",
    "arrow-right-to-bracket": "arrow-right",
    "arrow-trend-down": "chart-line-up",
    "arrow-up": "arrow-right",
    "bug": "triangle-warning",
    "bullhorn": "volume",
    "calculator": "calculator",
    "circle-dot": "target",
    "circle-nodes": "network",
    "crosshairs": "target",
    "bullseye": "target",
    "city": "globe",
    "clipboard-check": "list-check",
    "code-branch": "sitemap",
    "divide": "calculator",
    "dumbbell": "trophy",
    "equals": "calculator",
    "file-pen": "edit",
    "gauge": "tachometer-fast",
    "ghost": "smile",
    "globe": "globe",
    "hand-holding": "heart",
    "key": "unlock",
    "percent": "calculator",
    "plus": "plus",
    "reply": "arrow-comparison",
    "right-left": "arrow-comparison",
    "route": "sitemap",
    "ruler": "settings-sliders",
    "ruler-combined": "settings-sliders",
    "scissors": "pen-clip",
    "shoe-prints": "arrow-right",
    "stopwatch": "time-fast",
    "superscript": "calculator",
    "table": "layers",
    "table-cells-large": "layers",
    "binary": "binary",
    "arrow-down": "arrow-comparison",
    "shield": "shield-check",
    "tree": "sitemap",
    "code-compare": "scale",
    "infinity": "refresh",
    "gem": "star",
    "spell-check": "text",
    "arrows-spin": "refresh",
    "arrows-split-up-and-left": "arrow-comparison",
    "stopwatch-20": "time-fast",
    "pen-ruler": "edit",
    "lock": "lock",
    "compass": "sitemap",
    "hashtag": "calculator"
  };
  const emoji = {
    "💻": "computer",
    "🖥️": "computer",
    "🏠": "home",
    "📶": "wifi",
    "🌍": "globe",
    "🌐": "globe",
    "🧠": "brain",
    "🤖": "robot",
    "🎓": "graduation-cap",
    "🔍": "search",
    "📥": "download",
    "📤": "upload",
    "⚖️": "scale",
    "➕": "plus",
    "⚡": "bolt",
    "🎯": "target",
    "🧪": "flask",
    "📝": "pencil",
    "📚": "book-alt",
    "📊": "chart-histogram",
    "📈": "chart-line-up",
    "🛡️": "shield-check",
    "🔒": "lock",
    "🔓": "unlock",
    "🔄": "refresh",
    "💡": "bulb",
    "✅": "check",
    "🏁": "flag",
    "🏆": "trophy",
    "⭐": "star",
    "📷": "camera",
    "🎤": "microphone",
    "🔊": "volume",
    "🎮": "gamepad",
    "🎨": "paint-brush",
    "📁": "folder",
    "🧩": "puzzle",
    "☁️": "cloud",
    "⏱️": "time-fast",
    "📱": "mobile-notch",
    "🖨️": "print",
    "✓": "check"
  };
  const available = new Set(["home","book-alt","layers","cross","check","arrow-right","arrow-left","bulb","database","microchip","brain","arrow-small-left","arrow-small-right","computer","language","refresh","arrow-up-right-from-square","network","comments","pen-clip","flag","time-past","chart-line-up","sitemap","user-gear","chart-histogram","magic-wand","triangle-warning","picture","satellite-dish","memory","tachometer-fast","cloud","user-check","shield-check","eye","play","scale","heart","school","credit-card","settings-sliders","user","users","edit","pen-nib","trophy","graduation-cap","list","link","bolt","stethoscope","paint-brush","cloud-sun","gamepad","flask","pencil","smile","microphone","text","robot","user-shield","users-alt","search","interrogation","unlock","star","sign-out-alt","loading","comment-alt","globe","binary","puzzle","calculator","target","snowflake","list-check","tags","arrow-comparison","presentation","volume","wifi","download","upload","plus","lock","camera","folder","time-fast","mobile-notch","print"]);

  function markup(icon, className = '') {
    const name = available.has(icon) ? icon : 'book-alt';
    return `<i class="lesson-flaticon ${className}" data-flaticon="${name}" aria-hidden="true"></i>`;
  }

  function stage(lessonId, index) {
    return stages[lessonId]?.[index] || null;
  }

  function decorate(root) {
    if (!(root instanceof Element)) return;
    const legacyIcons = root.matches('i[class]') ? [root] : [...root.querySelectorAll('i[class]')];
    for (const icon of legacyIcons) {
      const name = [...icon.classList].find(value => aliases[value.replace(/^fa-/, '')] && value.startsWith('fa-'));
      if (!name) continue;
      const mapped = aliases[name.slice(3)];
      icon.dataset.flaticon = mapped;
      icon.classList.add('lesson-flaticon');
      if (!icon.hasAttribute('aria-label')) icon.setAttribute('aria-hidden', 'true');
    }
    // Replace decorative emoji only in dedicated icon containers; lesson text and data stay intact.
    const containers = root.matches('.bigicon, .big-icon, .icon, .screen, .flow-icon, .model-icon')
      ? [root] : [...root.querySelectorAll('.bigicon, .big-icon, .icon, .screen, .flow-icon, .model-icon')];
    for (const container of containers) {
      if (container.children.length) continue;
      const name = emoji[container.textContent.trim()];
      if (name) container.innerHTML = markup(name);
    }
  }

  function init() {
    decorate(document.body);

    const observer = new MutationObserver(records => {
      const roots = new Set();
      for (const record of records) {
        if (record.type === 'attributes') {
          if (record.target.matches('i[class]')) {
            const name = [...record.target.classList].find(value => value.startsWith('fa-') && aliases[value.slice(3)]);
            if (name && aliases[name.slice(3)] !== record.target.dataset.flaticon) roots.add(record.target);
          }
        } else {
          for (const node of record.addedNodes) if (node instanceof Element) roots.add(node);
        }
      }
      for (const root of roots) decorate(root);
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  window.AlassterLessonIcons = { markup, stage, stages, decorate };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
