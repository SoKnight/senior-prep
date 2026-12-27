# senior-prep

Чистая рабочая база для подготовки к позиции **Senior Java / Kotlin Backend (РФ финтех / бигтех)** и выхода на рынок.

> **Приватный репозиторий:** внутри лежат личное резюме, `handoff`, STAR-истории и материалы менторства — держи репозиторий строго **private**.

Вся теория собрана без потерь: **52 страницы из Notion** (со всеми 154 схемами в `obsidian/notion/assets/`), **16 переименованных `.docx`-конспектов**, **5 текстовых файлов + 6 PDF-слайдов курса System Design**, сеньорский добор **`08-senior-gaps.md`** (Hibernate, Spring Boot 3+, Kafka Prod, Concurrency, Kotlin, PG `EXPLAIN`, K8s, Testing, JVM Profiling & Net), резюме, хендофф, референсы, планы практики и скрипты для `hh.ru`.

*(Видеокурсы ~8.2 ГБ `.mp4` и `DocsForBackgroundCheck/` сюда намеренно не копировались — при необходимости остаются в `notion-exporter/yandex.disk/`.)*

---

## Структура

```text
senior-prep/
├── .gitignore                     # Игнор OS/IDE/Obsidian cache, секретов и случайных аудио/видео в interviews/
├── .gitattributes                 # LF для текстов, binary для PDF/картинок/MKV
├── README.md
├── notebooklm/                    # 10 готовых .md-паков (1 пак = 1 тематический Audio Overview)
│   ├── 01-java-kotlin-jvm-core.md
│   ├── 01b-modern-java-25-kotlin-2.5.md # Новые фичи Java 17–25 LTS и Kotlin 2.0–2.5
│   ├── 02-concurrency-and-jmm.md
│   ├── 03-databases-sql-transactions.md
│   ├── 04-spring-webflux-kafka-microservices.md
│   ├── 05-system-design.md
│   ├── 05b-system-design-cases.md # 6 боевых разборов SD (расчёты, схемы, Staff follow-ups)
│   ├── 06-architecture-review-algos-infra.md
│   ├── 07-roadmap-checklist-employment.md
│   ├── 08-senior-gaps.md          # Сеньорский добор + правки ошибок из конспектов + JVM Profiling & Net
│   └── system-design-pdfs/        # 6 PDF-слайдов курса SD с чистыми именами
├── obsidian/                      # Полный локальный Vault (схемы, правка заметок)
│   ├── 01b-modern-java-25-kotlin-2.5.md # Зеркало modern Java/Kotlin пака
│   ├── 05b-system-design-cases.md # Зеркало разборов SD
│   ├── 08-senior-gaps.md          # Зеркало 8-го пака
│   ├── notion/                    # Копия export/ (52 .md + 154 assets/ + manifest.json)
│   ├── notes-docx-md/             # 16 отдельных .md из .docx-конспектов
│   └── system-design-course/      # 5 .md (ДЗ 1–4 + итоговый проект) + pdfs/
├── resume/                        # Актуальное резюме PDF, handoff и референсы
│   └── references/
├── hh-tools/                      # Сбор вакансий, автооткликер и видео-инструкция
└── interviews/                    # Планы практики, STAR-истории и шаблон разбора собесов
    ├── practice-roadmap.md        # План практики по System Design и Алгоритмам / лайвкодингу
    ├── star-stories.md            # 8 STAR-историй (на реальных проектах и истории коммитов)
    └── template-interview-notes.md
```

---

## Паки для NotebookLM (100% покрытие без дублей)

| Файл | Тема | Источников | Слов | Размер |
| --- | --- | ---: | ---: | ---: |
| `01-java-kotlin-jvm-core.md` | 01 · Java, Kotlin & JVM Core | 8 | 28 288 | 362.1 КБ |
| `01b-modern-java-25-kotlin-2.5.md` | 01b · Modern Java (17 → 25 LTS) & Kotlin (2.0 → 2.5) | 1 | 2 514 | 23.9 КБ |
| `02-concurrency-and-jmm.md` | 02 · Concurrency & Java Memory Model | 8 | 6 941 | 90.7 КБ |
| `03-databases-sql-transactions.md` | 03 · Databases, SQL & Transactions | 8 | 16 538 | 209.5 КБ |
| `04-spring-webflux-kafka-microservices.md` | 04 · Spring, WebFlux, Kafka & Microservices | 12 | 24 859 | 321.9 КБ |
| `05-system-design.md` | 05 · System Design (Этап 2 + ДЗ и итоговый проект) | 13 | 9 247 | 114.2 КБ |
| `05b-system-design-cases.md` | 05b · System Design: 6 боевых разборов (расчёты, схемы, follow-ups) | 1 | 4 152 | 43.8 КБ |
| `06-architecture-review-algos-infra.md` | 06 · Patterns, Algorithms, Code Review & Infra | 10 | 19 862 | 246.2 КБ |
| `07-roadmap-checklist-employment.md` | 07 · Roadmap, Чек-лист & Трудоустройство (Этап 3) | 14 | 8 367 | 104.4 КБ |
| `08-senior-gaps.md` | 08 · Senior Gaps (Hibernate, Boot 3+, Kafka Prod, Concurrency, Kotlin, PG, K8s, Testing, JVM Profiling & Net) | 1 | 7 028 | 76.6 КБ |
| **Итого** | **10 паков (52 Notion + 16 `.docx` + 5 SD `.docx` + Modern JVM + SD кейсы + Senior добор)** | **76** | **127 796** | **1593.4 КБ** |

---

## Конфигурация 3 блокнотов в NotebookLM

| Блокнот | Что загрузить |
| --- | --- |
| **`☕ Tech Core`** | `01`, `01b`, `02`, `03`, `04`, `06`, `08` + твоё резюме **PDF** |
| **`🗺️ System Design`** | `05-system-design.md` + `05b-system-design-cases.md` + 6 PDF-слайдов из `notebooklm/system-design-pdfs/` + `interviews/practice-roadmap.md` |
| **`💼 Interviews & HH`** | `07-roadmap-checklist-employment.md` + `interviews/star-stories.md` + твоё резюме **PDF** *(+ будущие выгрузки вакансий с `hh.ru` и заполненные разборы собесов)* |

**Правила работы:**
- Для **Audio Overview** отмечай чекбоксом **только 1 нужный файл**, чтобы подкаст был сфокусированным и не мешал теорию с чекбоксами/историями.
- **`handoff-*.md`** и пустой **`template-interview-notes.md`** в NotebookLM **не грузи**.
- Чужие резюме из **`resume/references/*.pdf`** подключай только в `💼 Interviews & HH` на этапе рефакторинга резюме.
- Схемы и диаграммы смотри локально в **`obsidian/`** (NotebookLM локальные `../assets/*.png` из Markdown не подтягивает).

---

## 5 готовых промптов для NotebookLM

### 1. Поиск пробелов под твой уровень (`☕ Tech Core`)
```text
Я 7 лет пишу на JVM (основной прод-стек: Kotlin, Ktor, Exposed, PostgreSQL, Valkey, ClickHouse, Gradle), готовлюсь на Senior Java/Kotlin Backend в РФ финтех/бигтех. Выбери из отмеченного источника 12 самых частых и коварных вопросов, на которых может срезаться практик, учившийся без классического Java-курса. Сначала дай список вопросов без ответов, потом разбирай мои ответы.
```

### 2. Жёсткий сеньор-интервьюер (`☕ Tech Core`)
```text
Веди техническое собеседование на позицию Senior Java/Kotlin Backend (300–350к+ net). Опирайся на загруженные источники и моё резюме. Задавай по ОДНОМУ вопросу, копай follow-up на 2–3 уровня вглубь. После моего ответа оцени его (Strong / Middle / Gap) и покажи точную формулировку из источников (или укажи, если в конспекте устаревшая/неточная инфа).
```

### 3. Мост от твоего прод-опыта к банковскому стеку (`☕ Tech Core`)
```text
Сравни мой опыт из резюме (Ktor, Exposed, PostgreSQL FOR UPDATE SKIP LOCKED, append-only ledger, Valkey Streams, advisory locks, Idempotency-Key) с материалами источников по Spring, Kafka и распределённым транзакциям. Сделай таблицу: «Что уже делал» → «Как называется в банках» → «Какой вопрос прилетит» → «Короткий ответ за 40 секунд».
```

### 4. Аудит конспектов на устаревшие места и дыры (`☕ Tech Core`)
```text
Проверь отмеченный `.md`-файл и выпиши: (1) вопросы, оставленные без ответов (или пустые ячейки таблиц), (2) потенциально устаревшие или неточные формулировки (например, старый spring.factories вместо AutoConfiguration.imports в Spring Boot 3+ или ошибки по потокобезопасности KafkaProducer).
```

### 5. Hiring Manager / софтовые интервью (`💼 Interviews & HH`)
```text
Задавай по одному вопросу из Софтовые вопросы.md (в паке 07). Оценивай мои ответы с опорой на star-stories.md и моё резюме: копай 2–3 уточняющих вопроса («что конкретно сделал ты?», «почему не выбрали другой вариант?», «какой системный вывод?»). После каждого ответа отмечай, где вода, где звучу слишком резко/некомандно или где не хватает сеньорской зрелости.
```

---

## Дальнейший план действий

### Уже сделано
- [x] Анкета и актуальный PDF резюме отправлены Кате Кондратьевой
- [x] Выгружены все 52 страницы Notion + 154 схемы в `obsidian/notion/`
- [x] Наведён порядок в `.docx`-конспектах (переименованы по реальным темам, дубли вычищены)
- [x] Собраны 8 тематических `.md`-паков для NotebookLM + 6 PDF-слайдов курса System Design
- [x] Подготовлены `interviews/practice-roadmap.md` и `interviews/star-stories.md` (8 готовых STAR-историй)

### Фаза 1 — До промежуточного мока (1–2 недели)
- [ ] Прогнать паки `01`–`04` и **`08-senior-gaps.md`** в `☕ Tech Core` (Audio Overview + Quiz + режим интервьюера)
- [ ] 1–2 раза проговорить **вслух** `interviews/star-stories.md` (фокус на #3, #5, #6, #7, #8) и прогнать через `💼 Interviews & HH` / Gemini Live
- [ ] Бегло освежить в коде Universe 3 модуля (append-only леджер, журнал доставки `SKIP LOCKED`, курсоры Valkey Streams)
- [ ] Решать по 1 алгозадаче в день (первые 4 паттерна из `interviews/practice-roadmap.md`)
- [ ] Провериться по чек-листу из `07-roadmap-checklist-employment.md` и написать в чат менторства «готов к промежуточному моку» *(важно: при провале пересдача только через **2 недели**)*

### Фаза 2 — После промежуточного мока (2–3 недели)
- [ ] Посмотреть видео-уроки 5–6 курса System Design с диска (`yandex.disk/Курсы/Курс System Design/`) + разобрать `07-итоговый-проект.md`
- [ ] Прогнать 4–6 System Design кейсов по таймеру 45 мин и разобрать схемы в `🗺️ System Design`
- [ ] Добить алгопаттерны 5–8 из `interviews/practice-roadmap.md`

### Фаза 3 — Выход на рынок
- [ ] Проверить доступ к каналу **«Лутаем собесы»** *(свежие вопросы с собеседований удобно докидывать в `💼 Interviews & HH`)*
- [ ] Собрать ~50 живых Senior Java/Kotlin вакансий через `hh-tools/hh_сбор_вакансий.js`
- [ ] Залить выгрузку в `💼 Interviews & HH`, выделить частые требования и ключевые слова
- [ ] Финально пересобрать резюме (1 или 2 версии: Kotlin vs Java/Spring)
- [ ] Начать отклики; каждый мок/реальный собес фиксировать в `interviews/YYYY-MM-DD-<company>-<stage>.md` по шаблону `template-interview-notes.md`

---

## Памятка по Git

Весь репозиторий весит **~71 МБ** (самый крупный файл — `9.2 МБ` PDF, спокойно проходит в обычный GitHub без LFS).

```bash
git add .
git commit -m "chore: initial senior-prep knowledge base"
git remote add origin https://github.com/SoKnight/senior-prep.git
git push -u origin main
```

---

## Полезный нюанс по исходникам

- **`Этап 0`** (`Полезные материалы` + 2 базовых видеокурса Алишева по Git/Java) уже полностью учтён: все текстовые `.docx`-конспекты переименованы по реальным темам и целиком вшиты в паки `01`, `03`, `04` и `06`.
- В папке с Яндекс Диска среди 16 уникальных `.docx`-конспектов нет отдельного файла **Java Concurrency** — но вся тема многопоточности, lock/синхронизаторов, `ConcurrentHashMap`, `ThreadLocal`/`ScopedValue`, Virtual Threads и JMM полностью закрыта в `02-concurrency-and-jmm.md` и `08-senior-gaps.md`.
