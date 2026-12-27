# 01b · Modern Java (17 → 25 LTS) & Kotlin (2.0 → 2.5)

> Практический добор к `01-java-kotlin-jvm-core.md` — закрывает всё, что появилось в **Java 17–25 LTS** и **Kotlin 2.0–2.5** (актуально на конец 2026 года).
> Отлично подходит для отдельного выпуска **Audio Overview** и **Quiz** в блокноте `☕ Senior Prep • Tech Core`.

## Содержание

1. [Эволюция Java: 17 LTS → 21 LTS → 22–24 → 25 LTS](#ch-1)
2. [Эволюция Kotlin: 2.0 (K2) → 2.1 → 2.2 → 2.3 → 2.4 → 2.5](#ch-2)
3. [Java 25 vs Kotlin 2.5 глазами Senior Backend-инженера](#ch-3)
4. [Блиц: 12 вопросов по новым фичам Java и Kotlin (ответ за 30 секунд)](#ch-4)

---

<a id="ch-1"></a>

## 1. Эволюция Java: 17 LTS → 21 LTS → 22–24 → 25 LTS

На собеседованиях в 2026 году регулярно проверяют не только «знаешь ли ты фичу», но и **понимаешь ли её статус (Final vs Preview)** и **какую реальную проблему в проде она решает**.

### 1.1 Базовый фундамент: Java 17 LTS (сентябрь 2021)

- **`record` (JEP 395):** неизменяемые носители данных (`final` класс, канонический конструктор, `equals`/`hashCode`/`toString` и accessor-ы по имени поля без `get`). Нельзя наследовать от другого класса (но можно реализовывать интерфейсы).
- **`sealed` классы и интерфейсы (JEP 409):** замкнутая иерархия (`permits ...`) — фундамент алгебраических типов (ADT) и исчерпывающего `switch`.
- **`switch` expressions (JEP 361):** стрелочный синтаксис без fall-through, возврат значения, `yield`.
- **Pattern matching for `instanceof` (JEP 394):** `if (obj instanceof String s && !s.isBlank())`.
- **Text blocks (JEP 378):** многострочные строки `"""..."""`.
- **Strong encapsulation of JDK internals (JEP 403):** закрыт доступ к `sun.*` без явных `--add-opens`.

### 1.2 Облачная эра: Java 21 LTS (сентябрь 2023)

- **Virtual Threads (JEP 444, Final):** лёгкие потоки JVM поверх `ForkJoinPool` carrier threads — масштабирование блокирующего I/O без реактивной сложности. *(Подробно про pinning — ниже в Java 24 JEP 491.)*
- **Record Patterns (JEP 440, Final) & Pattern Matching for `switch` (JEP 441, Final):**
  ```java
  sealed interface PaymentResult permits Approved, Declined {}
  record Approved(long txId, long amount) implements PaymentResult {}
  record Declined(String reason) implements PaymentResult {}

  String describe(PaymentResult res) {
      return switch (res) {
          case Approved(var txId, var amount) when amount > 100_000 ->
              "High-value tx #" + txId;
          case Approved(var txId, _) -> // '_' стал Final в Java 22 (JEP 456)
              "Approved tx #" + txId;
          case Declined(var reason) ->
              "Declined: " + reason;
      };
  }
  ```
  - Работает с `null` прямо внутри `switch` (`case null -> ...`).
  - При `sealed` иерархии `default` не нужен — компилятор гарантирует exhaustiveness (при добавлении новой ветки код не соберётся!).
- **Sequenced Collections (JEP 431, Final):** единые интерфейсы `SequencedCollection`, `SequencedSet`, `SequencedMap` (`getFirst()`, `getLast()`, `reversed()`). Больше не нужно писать `list.get(list.size() - 1)`!
- **Generational ZGC (JEP 439, opt-in в 21):** раздельные поколения young/old для ultra-low-latency GC (субмиллисекундные паузы).

### 1.3 Мост к Java 25: что стабилизировалось в Java 22, 23 и 24

Если проект обновляется с **Java 21 LTS на Java 25 LTS**, он наследует все фичи промежуточных релизов:

#### Java 22 (март 2024)
- **Foreign Function & Memory (FFM) API (JEP 454, Final):** безопасная, быстрая замена JNI для работы с off-heap памятью (`MemorySegment`, `Arena`) и вызова C-библиотек без boilerplate на C.
- **Unnamed Variables & Patterns `_` (JEP 456, Final):** явное обозначение неиспользуемых переменных в `catch (Exception _)`, лямбдах, циклах и record patterns.
- **Region Pinning for G1 (JEP 423, Final):** JNI critical regions больше не останавливают весь G1 GC — пинуется только конкретный регион.

#### Java 23 (сентябрь 2024)
- **ZGC: Generational Mode by Default (JEP 474):** поколенческий режим ZGC стал режимом по умолчанию.
- **Markdown Documentation Comments (JEP 467, Final):** Javadoc на Markdown через `///` вместо шумного HTML `<p><code>...</code></p>`.

#### Java 24 (март 2025)
- **Stream Gatherers (JEP 485, Final):** кастомные **промежуточные** операции в Stream API (`Stream::gather`) — то, чего 10 лет не хватало рядом с `Collector`!
  ```java
  // Готовые встроенные Gatherers:
  var windows = Stream.of(1, 2, 3, 4, 5)
      .gather(Gatherers.windowFixed(2))   // [[1, 2], [3, 4], [5]]
      .toList();

  var sliding = Stream.of(1, 2, 3, 4)
      .gather(Gatherers.windowSliding(2)) // [[1, 2], [2, 3], [3, 4]]
      .toList();

  // scan (бегущая свёртка), fold, mapConcurrent(maxConcurrency, mapper)
  ```
- **Synchronize Virtual Threads without Pinning (JEP 491, Final):** огромный прорыв для Project Loom — блокирующий I/O внутри **`synchronized`** больше **НЕ приклеивает** виртуальный поток к carrier-потоку! (Старый совет «срочно перепиши весь `synchronized` на `ReentrantLock`» актуален только для Java 21–23.)
- **Class-File API (JEP 484, Final):** официальный стандартный API в JDK для чтения/генерации/трансформации байткода (постепенная замена внешнего ASM).
- **Ahead-of-Time Class Loading & Linking (JEP 483, Final, Project Leyden):** кэш загруженных и слинкованных классов после training run — ощутимо ускоряет холодный старт JVM без правок кода.
- **ZGC: Remove Non-Generational Mode (JEP 490):** старый непоколенческий режим ZGC удалён.
- **Permanently Disable Security Manager (JEP 486):** `SecurityManager` отключён навсегда.

### 1.4 Java 25 LTS (сентябрь 2025)

#### Финализированные фичи языка (Final)
- **Flexible Constructor Bodies (JEP 513, Final):** теперь до вызова `super(...)` или `this(...)` можно валидировать и готовить аргументы (главное — не обращаться к ещё не инициализированному `this`!).
  ```java
  class PositiveAmount extends Amount {
      PositiveAmount(long cents) {
          if (cents <= 0) throw new IllegalArgumentException("Must be > 0");
          super(cents); // раньше super() обязан был быть первой строкой!
      }
  }
  ```
- **Module Import Declarations (JEP 511, Final):** `import module java.base;` — импортирует все публичные пакеты модуля одной строкой (удобно для скриптов и прототипов; в больших сервисах аккуратнее с конфликтами имён вроде `java.util.Date` vs `java.sql.Date`).
- **Compact Source Files and Instance Main Methods (JEP 512, Final):** упрощённый вход `void main()` без `public static void main(String[] args)` и обёртки класса + новый helper `java.lang.IO` (`IO.println(...)`).

#### Финализированные фичи Concurrency, Runtime и Performance (Final / Product)
- **Scoped Values (JEP 506, Final):** второй столп Project Loom — неизменяемая, ограниченная по времени жизни замена **`ThreadLocal`**, специально под миллионы виртуальных потоков:
  ```java
  static final ScopedValue<String> TRACE_ID = ScopedValue.newInstance();

  ScopedValue.where(TRACE_ID, "req-42").run(() -> {
      // видно во всём стеке вызовов и дочерних StructuredTaskScope
      log.info("trace={}", TRACE_ID.get());
  });
  // здесь уже недоступно — утечек памяти в пулах потоков нет!
  ```
- **Compact Object Headers (JEP 519, Product):** заголовок объекта на 64-bit HotSpot сжимается с **96 до 64 бит** (экономия **~10–20% heap** на приложениях с кучей мелких объектов + лучшая cache locality!).
- **Generational Shenandoah (JEP 521, Product):** поколенческий режим Shenandoah стал production-ready.
- **Project Leyden AOT в Java 25:**
  - **AOT Command-Line Ergonomics (JEP 514):** простая запись/чтение кэша через единый флаг `-XX:AOTCacheOutput=app.aot`.
  - **AOT Method Profiling (JEP 515):** кэширование профилей выполнения методов для быстрого прогрева JIT прямо со старта.
- **JFR (Java Flight Recorder):**
  - **JFR Cooperative Sampling (JEP 518):** безопасный stack-walking без нестабильных прерываний.
  - **JFR Method Timing & Tracing (JEP 520):** точный подсчёт вызовов и длительностей для конкретных методов без пересборки кода.
- **Key Derivation Function (KDF) API (JEP 510, Final):** стандартный крипто-API для вывода ключей (например, `HKDF`).

#### Что в Java 25 всё ещё PREVIEW / INCUBATOR (не путай на собесе!)
| JEP | Фича | Статус в Java 25 |
| --- | --- | --- |
| **JEP 505** | **Structured Concurrency** | **6th Preview** *(в проде без `--enable-preview` нет!)* |
| **JEP 507** | **Primitive Types in Patterns, `instanceof`, `switch`** | **3rd Preview** |
| **JEP 502** | **Stable Values** *(lazy-константы, оптимизируемые JIT как `final`)* | **Preview** |
| **JEP 470** | **PEM Encodings of Cryptographic Objects** | **Preview** |
| **JEP 508** | **Vector API (SIMD)** | **10th Incubator** |

> **Отличный сеньорский нюанс:** если спросят «вы уже тащите Structured Concurrency в Java 25?», правильный ответ — «в Java 25 `ScopedValue` (JEP 506) уже **Final**, а `Structured Concurrency` (JEP 505) всё ещё **6th Preview**, поэтому в классическом Java-проде не используем (в отличие от Kotlin Coroutines, где structured concurrency стабильна с 2018 года)».

---

<a id="ch-2"></a>

## 2. Эволюция Kotlin: 2.0 (K2) → 2.1 → 2.2 → 2.3 → 2.4 → 2.5

### 2.1 Kotlin 2.0 (май 2024) — эпоха K2 Compiler

- **K2 Compiler (новый фронтенд FIR — Frontend Intermediate Representation):**
  - единый фронтенд для JVM, Native, JS и Wasm;
  - ускорение компиляции в **~1.5–2×** на крупных многомодульных проектах;
  - более умные **smart casts** (после присваивания локальных переменных, в булевых выражениях `val hasError = x is Error`, внутри inline-лямбд и `catch`).

### 2.2 Kotlin 2.1 (конец 2024) → 2.2 (середина 2025)

Все три главные фичи 2.1 стали **Stable в Kotlin 2.2**:

- **Guard Conditions in `when` (Stable в 2.2):**
  ```kotlin
  when (result) {
      is PaymentResult.Ok if result.amount > 100_000 -> reviewManually(result)
      is PaymentResult.Ok -> approve(result)
      is PaymentResult.Error -> reject(result.code)
  }
  ```
- **Non-local `break` and `continue` (Stable в 2.2):** можно делать `break` / `continue` для внешнего цикла прямо внутри `inline`-лямбд (`list.forEach { if (...) continue }`).
- **Multi-dollar String Interpolation (Stable в 2.2):** спасение для JSON, regex, SQL и OpenAPI-шаблонов без уродливого `${'$'}`:
  ```kotlin
  val schema = $$"""
      { "$schema": "https://json-schema.org", "id": "$$id" }
  """.trimIndent()
  ```
- **Dataflow-based exhaustiveness checks для `when`** и стабилизация `Base64` / `HexFormat` в stdlib.

### 2.3 Kotlin 2.3 (конец 2025)

- **Nested type aliases (Stable):** можно объявлять `typealias` прямо внутри классов и интерфейсов (не только на top-level).
- **Улучшения context-sensitive resolution** и снятие ограничений на `return` в expression bodies локальных функций.
- Старт в experimental двух крупных фич: **Explicit Backing Fields** и **Unused Return Value Checker** (обе дошли до Stable в 2.4 и 2.5 соответственно).

### 2.4 Kotlin 2.4 (середина 2026)

- **Context Parameters (Stable!)** — официальная замена старых `context receivers`. Позволяют передавать неявный контекст (логгер, транзакцию, scope) с **именем параметра** вместо анонимного `this`:
  ```kotlin
  context(tx: TransactionContext, logger: Logger)
  fun debit(accountId: AccountId, amount: Long) {
      logger.info("Debiting $amount from $accountId")
      tx.record(accountId, -amount)
  }
  ```
  *Зачем:* чистая замена части DI/ThreadLocal-магии в DSL и доменном слое, с полной типобезопасностью на этапе компиляции!
- **Explicit Backing Fields (Stable!):** убирает вечный boilerplate с приватным `_items` в сервисах, репозиториях и ViewModel:
  ```kotlin
  // Было:
  // private val _items = mutableListOf<String>()
  // val items: List<String> get() = _items

  // Стало в Kotlin 2.4+:
  val items: List<String>
      field = mutableListOf<String>()

  fun add(item: String) {
      items.add(item) // smart cast к MutableList внутри класса, наружу — только List!
  }
  ```
- **`kotlin.uuid.Uuid` (Stable!)** — кроссплатформенный UUID прямо в стандартной библиотеке.
- **Collection Literals (Experimental):** компактный синтаксис вроде `val list = ["a", "b"]` без `listOf(...)`.
- **JVM-совместимость:** полная поддержка целевого байткода до Java 26.

### 2.5 Kotlin 2.5 (декабрь 2026)

- **Kotlin/Wasm (Stable!):** таргет WebAssembly вышел в стабильный релиз.
- **Name-Based Destructuring (Stable, only-syntax mode):** решает один из самых коварных багов Kotlin — **тихое перепутывание полей при позиционной деструктуризации** `data class` после рефакторинга:
  ```kotlin
  data class Transfer(val from: String, val to: String, val amount: Long)

  // Старая позиционная деструктуризация (ОПАСНО при перестановке полей!):
  val (from, to) = transfer

  // Новая именованная деструктуризация в Kotlin 2.5:
  (val to, val from) = transfer // привязка по ИМЕНИ свойства, порядок не ломает логику!
  ```
- **Unused Return Value Checker (Stable / включён по умолчанию):** компилятор предупреждает, если ты вызвал функцию с полезным возвращаемым значением (например, `Result`, `BigDecimal.add()`, копию immutable-коллекции) и молча выбросил результат! Для финтеха (потерянный `BigDecimal.add` или `Either`/`Result`) — бесценная защита.
- **Расширенные compile-time константы (`const`):** поддержка операций над unsigned-типами, строковых утилит (`lowercase()`, `uppercase()`) и имён `enum`-констант.
- **Новые stdlib-утилиты:** компактные хелперы `onTrue`, `onFalse`, `ifOrNull` для читаемых цепочек.

---

<a id="ch-3"></a>

## 3. Java 25 vs Kotlin 2.5 глазами Senior Backend-инженера

| Аспект | Java 25 LTS | Kotlin 2.5 |
| --- | --- | --- |
| **Конкурентность** | Virtual Threads (**Final**, без `synchronized` pinning с 24); Structured Concurrency (**6th Preview**); `ScopedValue` (**Final**) | Coroutines + Flow (**Stable** с 2018), Structured Concurrency, `SupervisorJob`, отмена |
| **Неизменяемые DTO и ADT** | `record` + `sealed` + `switch` с record patterns и `when` guards | `data class` + `sealed interface` + `when` с `if` guards + **name-based destructuring** |
| **Null-safety** | Нет в языке (внешние аннотации **JSpecify** / NullAway) | Встроенная в систему типов (`T` vs `T?`), компилятор запрещает NPE |
| **Потоковая обработка** | `Stream` + **`Stream::gather` (JEP 485)** для windowing/scan/fold | Богатые коллекции + `Sequence` + `Flow` (`windowed`, `chunked`, `scan`, `map`) |
| **Типобезопасные обёртки** | Нет пока (ждём Project Valhalla value classes) | **`@JvmInline value class`** (zero-overhead кроме boxing в generics/nullable/`Any`) |
| **Неявный контекст** | **`ScopedValue` (Final, JEP 506)** — runtime | **`context parameters` (Stable в 2.4)** — compile-time + `CoroutineContext` |
| **Защита от потерянного результата** | Нет на уровне языка (нужны SpotBugs / ErrorProne `@CheckReturnValue`) | **Unused Return Value Checker (default в 2.5)** |
| **Старт и память JVM** | **Compact Object Headers (64-bit, JEP 519)** + **Project Leyden AOT (JEP 514/515)** | Работает на той же JVM 25 и бесплатно получает все эти оптимизации! |

---

<a id="ch-4"></a>

## 4. Блиц: 12 вопросов по новым фичам Java и Kotlin (ответ за 30 секунд)

1. **В чём разница между `Collector` и `Stream Gatherer` (Java 24, JEP 485)?**
   `Collector` — **терминальная** операция (сводит стрим в итог: `List`, `Map`). `Gatherer` — кастомная **промежуточная** операция (`Stream::gather`), позволяющая делать `windowFixed`, `windowSliding`, `scan`, `fold`, `mapConcurrent` прямо в середине пайплайна.

2. **Почему в Java 25 больше не обязательно переписывать `synchronized` на `ReentrantLock` ради Virtual Threads?**
   Потому что в Java 24 вышел **JEP 491**, который полностью убрал pinning виртуальных потоков внутри `synchronized` (pinning остался только в native/JNI-кадрах). Для Java 21–23 рекомендация заменять на `ReentrantLock` всё ещё в силе.

3. **Что такое `ScopedValue` (Java 25, JEP 506) и чем он лучше `ThreadLocal`?**
   Неизменяемое значение с жёстко ограниченной областью видимости (`ScopedValue.where(...).run(...)`). Не утекает в пулах потоков (не нужен `remove()` в `finally`) и дёшево шарится между миллионами виртуальных потоков.

4. **Какой статус у `Structured Concurrency` в Java 25 LTS?**
   **6th Preview (JEP 505)** — в production без `--enable-preview` ещё не финализирована.

5. **Зачем нужен `Flexible Constructor Bodies` (Java 25, JEP 513)?**
   Позволяет выполнять валидацию, проверки аргументов и расчёты **до** вызова `super(...)` / `this(...)` (пока не затрагивается неинициализированный `this`).

6. **Что дают `Compact Object Headers` (Java 25, JEP 519)?**
   Уменьшают заголовок объекта на 64-bit HotSpot с **96 до 64 бит**, снижая потребление heap на ~10–20% и улучшая локальность кэша CPU.

7. **Что делает `FFM API` (Java 22, JEP 454) и `Class-File API` (Java 24, JEP 484)?**
   `FFM API` — безопасная и быстрая замена JNI для off-heap памяти и native-вызовов. `Class-File API` — официальный API в JDK для чтения/генерации байткода вместо внешнего ASM.

8. **Чем `Context Parameters` (Kotlin 2.4) лучше старых `context receivers`?**
   У каждого контекстного параметра есть **явное имя** (вместо неявного `this`), нет конфликтов при нескольких параметрах одного типа и гораздо проще чтение/разрешение вызовов. Фича стала **Stable в Kotlin 2.4**.

9. **Какую проблему решают `Explicit Backing Fields` (Kotlin 2.4)?**
   Избавляют от пары `private val _state` + `val state`: пишешь `val items: List<String> field = mutableListOf()`, внутри класса работает как `MutableList`, снаружи виден только read-only `List`.

10. **Зачем нужен `Name-Based Destructuring` в Kotlin 2.5?**
    Позиционная деструктуризация `val (from, to) = transfer` молча перепутает значения, если кто-то переставит поля в `data class`. Именованная деструктуризация `(val to, val from) = transfer` привязывается по **имени свойства**, а не по позиции.

11. **Что ловит `Unused Return Value Checker` (по умолчанию в Kotlin 2.5)?**
    Случайное игнорирование возвращаемого значения (например, `bigDecimal.add(x)` без присваивания или потерянный `Result`), которое раньше проходило без единого предупреждения компилятора.

12. **Что дают `guard conditions` в `when` (Kotlin 2.2) и `multi-dollar interpolation` (Kotlin 2.2)?**
    `guard conditions` позволяют писать `is Ok if amount > 100 -> ...` прямо в ветках `when` без вложенных `if`. `multi-dollar interpolation` (`$$"..."`) позволяет использовать буквальный `$` в JSON/regex/шаблонах без экранирования `${'$'}`.
