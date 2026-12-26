# 08 · Senior Gaps: Hibernate, Spring Boot 3+, Kafka Prod, Concurrency, Kotlin, PG EXPLAIN, K8s & Testing

> Дополнение к пакам `01`–`07`, закрывающее все ключевые пробелы и устаревшие места для **Senior Java / Kotlin Backend в РФ финтех / бигтех**.
> Актуально на **Java 21–25 · Spring Boot 3.4+ · Hibernate 6 · Apache Kafka 3.7+/4 (KRaft) · PostgreSQL 16–18 · Kotlin 2.x**.
> Отлично подходит для отдельного выпуска **Audio Overview** в NotebookLM.

## Содержание

1. [Hibernate / JPA под капотом](#ch-1)
2. [Spring `@Transactional`, Proxy & Boot 3+ (и правки ошибок из конспектов)](#ch-2)
3. [Apache Kafka на уровне Senior / Production (и правки ошибок из конспектов)](#ch-3)
4. [Java Concurrency & Modern JVM (Java 21–25)](#ch-4)
5. [Kotlin Senior под капотом](#ch-5)
6. [PostgreSQL в проде: `EXPLAIN ANALYZE`, `VACUUM` / Bloat и Zero-Downtime миграции](#ch-6)
7. [Spring Testing, Kubernetes / Helm, Observability & Resilience4j](#ch-7)
8. [JVM-профилирование и сети в проде](#ch-8)
9. [Блиц-шпаргалка: 18 жёстких сеньорских вопросов (ответ за 30–60 секунд)](#ch-9)

---

<a id="ch-1"></a>

## 1. Hibernate / JPA под капотом

### 1.1 `EntityManager` и `Persistence Context`

`Persistence Context` — это **кэш первого уровня (1st-level cache)**, который живёт в рамках одного `EntityManager` (обычно привязан к одной `@Transactional`-сессии). Это `Map<EntityKey, Object>`, гарантирующая **identity**: два `find(User.class, 1L)` в одной транзакции вернут *одну и ту же* ссылку в памяти (и второй SQL-запрос не пойдёт).

Ключевые механизмы:
- **Dirty Checking:** при `flush` (перед коммитом, перед JPQL-запросом, затрагивающим ту же таблицу, или при явном `em.flush()`) Hibernate сравнивает текущие поля каждой `Managed`-сущности со снимком (snapshot), сохранённым при загрузке. Если что-то изменилось — автоматически генерирует `UPDATE`.
- **Порядок операций при `flush` (ActionQueue):** `INSERT` → `UPDATE` → удаление коллекций → обновление коллекций → `DELETE`.
  - **Классическая ловушка:** если в одной транзакции удалить запись с `UNIQUE`-ключом и сразу вставить новую с тем же ключом, `INSERT` выполнится **раньше** `DELETE` и упадёт с `UniqueConstraintViolation`. Лечение — явный `flush()` после удаления (или изменение логики).
- **Транзакционный write-behind:** SQL-запросы откладываются до `flush`, чтобы оптимизировать пакетную запись (если не используется `GenerationType.IDENTITY` — для `IDENTITY` Hibernate обязан делать `INSERT` мгновенно, чтобы узнать сгенерированный ID, что ломает JDBC batching!). В PostgreSQL под batch-вставки используют `GenerationType.SEQUENCE` с `allocationSize = 50`.

### 1.2 Жизненный цикл Entity: `Transient` / `Managed` / `Detached` / `Removed`

| Состояние | В Persistence Context? | Есть в БД? | Что происходит при изменении поля |
| --- | --- | --- | --- |
| `Transient` (`new User()`) | Нет | Нет | Ничего |
| `Managed` (после `find`, `persist`, `merge`) | Да | Да (или запланирован `INSERT`) | Dirty checking → автоматический `UPDATE` на `flush` |
| `Detached` (после закрытия транзакции, `clear`, `detach`) | Нет | Да | Ничего (lazy-поля кинут `LazyInitializationException`) |
| `Removed` (после `remove`) | Да (помечена к удалению) | Пока да | На `flush` выполнится `DELETE` |

**`persist()` vs `merge()`:**
- `persist(entity)` переводит **сам переданный объект** в `Managed`. Работает только для новых сущностей (на `Detached` кинет `PersistentObjectException`).
- `merge(entity)` делает `SELECT` (если нет в L1), копирует поля в `Managed`-копию и **возвращает копию**. Исходный переданный объект остаётся `Detached` — изменения в нём дальше не сохранятся!

### 1.3 Проблема `N+1` и все способы её лечения

Классика: `SELECT * FROM orders LIMIT 50` (1 запрос), затем в цикле обращение к `order.getItems()` для каждого заказа (ещё 50 запросов).

| Способ | Как работает | Подводные камни |
| --- | --- | --- |
| **`JOIN FETCH`** | Один SQL `JOIN`, тянет всё сразу | С коллекциями + `Pageable` Hibernate грузит **ВСЮ таблицу в память** и режет там (`HHH90003004: firstResult/maxResults specified with collection fetch`)! Два `List` (Bag) одновременно дадут `MultipleBagFetchException` (решение: `Set` или два отдельных запроса в одной транзакции). |
| **`@EntityGraph`** | Декларативный `LEFT JOIN FETCH` поверх Spring Data метода | Те же проблемы с пагинацией коллекций, что и у `JOIN FETCH`. |
| **`@BatchSize(size = 50)` / `default_batch_fetch_size`** | Вместо 50 запросов `WHERE order_id = ?` делает 1 запрос `WHERE order_id IN (?, ?, ...)` | Отлично сочетается с пагинацией: сначала страница из 50 заказов, затем 1 `IN`-запрос за айтемами. |
| **Двухфазная пагинация** | 1) `SELECT id ... ORDER BY ... LIMIT 50`; 2) `JOIN FETCH WHERE id IN (:ids)` | Эталон для сложных списков с фильтрами и пагинацией. |
| **DTO-проекции / `jOOQ` / native SQL** | Тянешь ровно нужные колонки без overhead Entity-снимков | Для read-only отчётов и списков почти всегда быстрее и безопаснее ORM. |

### 1.4 `Open Session in View` (OSIV)

`spring.jpa.open-in-view` по умолчанию **`true`**! Spring держит `EntityManager` и **соединение с БД из пула HikariCP** открытым до самого конца HTTP-запроса (включая сериализацию JSON в контроллере и даже рендер).

- **Чем опасно:** под нагрузкой при медленном клиенте или внешнем HTTP-вызове после сервиса пул соединений мгновенно исчерпывается; плюс ленивые связи неявно стреляют SQL прямо в Jackson при сериализации (скрытый `N+1` без транзакции).
- **Стандарт для прода:** всегда `spring.jpa.open-in-view=false`, все нужные данные подгружать явно внутри сервисной транзакции в DTO.

### 1.5 `equals` / `hashCode` в JPA Entity (и почему Lombok `@Data` опасен)

1. Lombok `@Data` генерирует `equals`/`hashCode` **по всем полям**:
   - включает `LAZY`-коллекции и связи → случайный `N+1` или `LazyInitializationException`;
   - при двунаправленной связи (`Order` ↔ `OrderItem`) → `StackOverflowError`;
   - при включении `@Id` меняется `hashCode` после `persist()` (`null` → `42L`) → объект **«теряется» внутри `HashSet` / `HashMap`**.
2. Lombok `@Data` генерирует `toString()` по всем полям → та же проблема с `LAZY` и циклами.
3. **Правильный подход:**
   - либо сравнивать по **бизнес-ключу** (если есть неизменяемый `@NaturalId`, например `UUID`);
   - либо классический JPA-шаблон: `hashCode()` возвращает константу класса (`getClass().hashCode()`), а `equals()` учитывает `HibernateProxy` (сравнивает effective class и `id != null && id.equals(other.id)`).

### 1.6 Optimistic vs Pessimistic Lock и L2-кэш

- **Optimistic Lock (`@Version`):** в таблице есть колонка `version`. Hibernate автоматически генерирует `UPDATE accounts SET balance = ?, version = version + 1 WHERE id = ? AND version = ?`. Если обновилось `0` строк — бросается `OptimisticLockException`. Хорошо, когда конфликты **редкие** (высокая пропускная способность, нет долгих блокировок). При конфликте нужен retry.
- **Pessimistic Lock:**
  - `PESSIMISTIC_READ` → `SELECT ... FOR SHARE`
  - `PESSIMISTIC_WRITE` → `SELECT ... FOR UPDATE`
  - Под очереди и воркеры — `FOR UPDATE SKIP LOCKED` (через hint `jakarta.persistence.lock.timeout = -2` или native SQL / jOOQ / Exposed) либо `NOWAIT` (`timeout = 0`).
  - Хорошо, когда конфликты **частые** (горячие балансы, инвентарь).
- **L2-кэш (Second-Level Cache, например Ehcache/Hazelcast/Redis):** живёт на уровне `SessionFactory`, разделяется между всеми транзакциями и сессиями. В реальном финтехе используется редко (проблемы инвалидации при нескольких инстансах и прямых SQL-запросах мимо Hibernate); обычно кэшируют явно в Redis/Valkey на уровне сервиса.

### 1.7 Мост к твоему опыту (`Exposed` / `jOOQ` vs `Hibernate`)

В `Exposed` и `jOOQ` нет скрытого `Persistence Context`, неявного `flush`, `dirty checking`, `OSIV` и прокси — ты явно контролируешь SQL и границы `transaction { ... }`. Hibernate выгоден на богатых доменных графах с CRUD-изменениями, но на сеньорском интервью в банке спросят именно про его **неявные сайд-эффекты**: `flush order`, `N+1`, `HHH90003004`, `IDENTITY` vs `SEQUENCE`, `OSIV` и `@Version`.

---

<a id="ch-2"></a>

## 2. Spring `@Transactional`, Proxy & Boot 3+ (и правки ошибок из конспектов)

### 2.1 `BeanFactoryPostProcessor` vs `BeanPostProcessor`

- **`BeanFactoryPostProcessor` (BFPP)** работает **до создания экземпляров бинов** — он модифицирует `BeanDefinition` (метаданные). Примеры: `PropertySourcesPlaceholderConfigurer` (подставляет `${...}`), `ConfigurationClassPostProcessor` (разбирает `@Configuration`, `@ComponentScan`, `@Import`, `@EnableAutoConfiguration`).
- **`BeanPostProcessor` (BPP)** работает **с уже созданными экземплярами бинов** (`postProcessBeforeInitialization` → `@PostConstruct` / `afterPropertiesSet` / `initMethod` → `postProcessAfterInitialization`). Именно в `postProcessAfterInitialization` (например, `AbstractAutoProxyCreator`) бин оборачивается в динамический прокси для `@Transactional`, `@Async`, `@Cacheable`, `@Aspect`.

### 2.2 JDK Dynamic Proxy vs CGLIB

- **JDK Dynamic Proxy:** работает через **интерфейсы** (`java.lang.reflect.Proxy`), генерирует класс-реализацию интерфейса. Не может перехватить методы, которых нет в интерфейсе.
- **CGLIB Proxy:** генерирует **подкласс** целевого класса в рантайме. Не может перехватить `final`-классы, `final`-методы и `private`-методы (они не переопределяются).
- **В Spring Boot 2+/3+ по умолчанию включён `spring.aop.proxy-target-class=true` (CGLIB)**, даже если у бина есть интерфейс. *(Примечание: в Kotlin классы и методы по умолчанию `final`, поэтому обязателен плагин `kotlin-spring` / `all-open`.)*

### 2.3 Все 7 режимов `Propagation` (и смертельная ловушка с HikariCP)

| `Propagation` | Если транзакция уже есть | Если транзакции нет | Ключевой риск / кейс |
| --- | --- | --- | --- |
| **`REQUIRED`** *(default)* | Присоединяется к текущей | Создаёт новую | Обычные сервисные вызовы |
| **`REQUIRES_NEW`** | **Приостанавливает** текущую, берёт **второе** соединение из пула, открывает новую транзакцию | Создаёт новую | **Пул-дедлок HikariCP!** Если пул = 10 и 10 потоков войдут во внешнюю `REQUIRED`, а затем вызовут `REQUIRES_NEW` — все 10 будут вечно ждать 11-го соединения до timeout. Нужен для аудита/логов, которые обязаны закоммититься даже при откате основной TX. |
| **`NESTED`** | Создаёт JDBC **`SAVEPOINT`** внутри той же транзакции и того же соединения | Создаёт новую | Работает в PostgreSQL (с `JpaTransactionManager` часто ограничено; лучше с `JdbcTransactionManager` / `DataSourceTransactionManager`). Откат вложенной части не откатывает внешнюю. |
| **`SUPPORTS`** | Присоединяется к текущей | Выполняется **без** транзакции | Редко используют |
| **`NOT_SUPPORTED`** | Приостанавливает текущую и выполняется без TX | Выполняется без TX | Вынос медленного HTTP-вызова наружу (но осторожно — приостановленная TX всё равно держит соединение!) |
| **`MANDATORY`** | Присоединяется к текущей | Кидает `IllegalTransactionStateException` | Защита внутренних методов, обязанных жить внутри TX |
| **`NEVER`** | Кидает исключение | Выполняется без TX | Гарантия отсутствия активной TX |

### 2.4 Ловушки `@Transactional`: почему транзакция «не работает»

1. **Self-invocation:** `this.saveOrder()` внутри того же бина идёт напрямую к `target`, минуя прокси.
   - *Решения:* (а) вынести метод в другой бин; (б) использовать явный `TransactionTemplate` (часто самый чистый способ, особенно для узких границ TX в Kotlin/Java!). Не делай костыльный self-injection (`@Lazy @Autowired private MyService self`).
2. **`private` / `final` / `static` методы:** прокси не может их переопределить → аннотация тихо игнорируется (в IntelliJ лишь предупреждение).
3. **Rollback только на unchecked исключениях:** по умолчанию откат происходит только на `RuntimeException` и `Error`. На **checked** exception (`IOException`, кастомные `Exception extends Exception`) транзакция **ЗАКОММИТИТСЯ**!
   - *Лечение:* `@Transactional(rollbackFor = Exception.class)` (или бросать unchecked).
4. **Проглоченное исключение:** если внутри `@Transactional` сделать `try { ... } catch (RuntimeException e) { log.error(...); }` без проброса — прокси не узнает об ошибке и закоммитит.
5. **Вызов вложенного бина с `REQUIRED`, который кинул и поймал исключение снаружи:** внутренний метод пометил общую TX флагом `rollback-only` → внешний метод при коммите упадёт с **`UnexpectedRollbackException`**.
6. **Сеть внутри транзакции:** никогда не ходи по REST/gRPC/Kafka *внутри* `@Transactional` — долгий таймаут сожрёт весь пул HikariCP и удержит row locks в PostgreSQL.
7. **`@Transactional(readOnly = true)`:**
   - в Hibernate: `FlushMode.MANUAL` → нет создания snapshot и нет dirty checking (меньше памяти и CPU);
   - в Spring/JDBC/PostgreSQL: вызывает `connection.setReadOnly(true)` (подсказка БД + позволяет роутить запрос на read-реплику через routing `DataSource`).

### 2.5 Правка ошибки из конспекта `Spring.md` (Boot 3+ автоконфигурация)

> **Внимание — в `Spring.md` из Notion устаревшее и неточное объяснение:**
> Там написано, что названия `@AutoConfiguration` перечисляются в `spring.factories`, а загружает их якобы `BeanPostProcessor`.

**Как на самом деле в Spring Boot 3+:**
1. Начиная с Spring Boot **2.7 / 3.0**, автоконфигурации регистрируются в файле:
   ```text
   META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
   ```
   (просто по одному FQN класса на строку; `META-INF/spring.factories` для `@AutoConfiguration` в Boot 3 **удалён**!).
2. Загружает их **не** `BeanPostProcessor`, а цепочка на этапе разбора метаданных (`BeanDefinition`):
   `@SpringBootApplication` → `@EnableAutoConfiguration` → `@Import(AutoConfigurationImportSelector.class)` → `ConfigurationClassPostProcessor` (это **`BeanFactoryPostProcessor`**!) читает `AutoConfiguration.imports`, фильтрует кандидатов через условия `@ConditionalOnClass`, `@ConditionalOnMissingBean`, `@ConditionalOnProperty` и регистрирует подходящие `BeanDefinition`.
3. Смысл стартера: одна Maven/Gradle-зависимость, которая транзитивно тянет нужные библиотеки + модуль с `AutoConfiguration.imports` и разумными дефолтами.

---

<a id="ch-3"></a>

## 3. Apache Kafka на уровне Senior / Production (и правки ошибок из конспектов)

### 3.1 Правка ошибки из конспекта `Кафка.md`

> **Внимание — в `Кафка.md` из Notion грубая ошибка:**
> Там сказано: *«каждый поток, отправляющий сообщение, является отдельным новым продюсером»*.

**Как на самом деле:**
- **`KafkaProducer` полностью потокобезопасен** и в приложении создаётся **один на кластер/конфиг** (синглтон). Создавать новый `KafkaProducer` на каждый поток — антипаттерн (убьёт TCP-соединения, память и батчинг).
- Внутри `KafkaProducer` есть буфер `RecordAccumulator` (делится по партициям) и **один фоновый `Sender` thread**, который склеивает записи в батчи (`batch.size` + `linger.ms`), сжимает (`compression.type = lz4/zstd`) и отправляет по сети.

### 3.2 Надёжность записи: `acks`, `ISR`, `min.insync.replicas`

Для финансовых/критичных событий стандарт прод-конфига:

```properties
acks=all                              # лидер ждёт подтверждения от всех реплик в ISR
enable.idempotence=true               # защита от дублей при ретраях продюсера (default в Kafka 3+)
retries=2147483647                    # ретраим пока не истечёт delivery.timeout.ms
max.in.flight.requests.per.connection=5  # при enable.idempotence=true порядок сохраняется до 5!
# На стороне топика / брокера:
replication.factor=3
min.insync.replicas=2                 # минимум 2 живые реплики в ISR, иначе NotEnoughReplicasException
unclean.leader.election.enable=false  # запрещаем выбор отстающей реплики лидером (иначе потеря данных)
```

- **ISR (In-Sync Replicas)** — список реплик, которые не отстают от лидера (по времени `replica.lag.time.max.ms`).
- **Связка `acks=all` + `RF=3` + `min.insync.replicas=2`:** выдерживает падение **1 брокера** без потери данных и без остановки записи; при падении 2 брокеров запись безопасно откажется (CP вместо тихой потери денег).
- **Idempotent Producer:** брокер выдаёт продюсеру `PID` (Producer ID) и отслеживает монотонный `sequence number` на пару `(PID, partition)` — дубли от сетевых ретраев отбрасываются на брокере.

### 3.3 Гарантии доставки: `at-most-once` / `at-least-once` / `exactly-once`

| Гарантия | Как получается | Риск |
| --- | --- | --- |
| **`at-most-once`** | Коммит offset **до** обработки (или `acks=0`) | Потеря сообщений при падении консьюмера |
| **`at-least-once`** *(база прода)* | `acks=all` + ручной коммит offset **строго после** обработки и коммита в БД | **Дубли** (упал после `COMMIT` в PostgreSQL, но до `commitSync` в Kafka) → лечится **идемпотентным консьюмером**! |
| **`exactly-once` (EOS)** | `transactional.id` + транзакции Kafka + `isolation.level=read_committed` | Работает **только внутри Kafka→Kafka** (consume-transform-produce). Для цепочки **Kafka → PostgreSQL** полноценного EOS без 2PC нет — используют `at-least-once` + таблицу `processed_events` (`event_id PK`) или `Idempotency-Key` в той же локальной транзакции БД! |

### 3.4 Consumer Rebalance и ключевые таймауты

Rebalance — перераспределение партиций внутри consumer group при добавлении/падении консьюмера или изменении числа партиций.

- **Eager Rebalance** *(устаревший)*: stop-the-world — все консьюмеры отдают **все** партиции и ждут, пока группа заново их раздаст.
- **Incremental Cooperative Rebalance (`CooperativeStickyAssignor`):** переезжают **только необходимые** партиции, остальные продолжают читаться без пауз.
- **Static Membership (`group.instance.id`):** при быстром рестарте пода (в пределах `session.timeout.ms`) ребаланс вообще не запускается.
- **Два главных таймаута (часто путают!):**
  - `session.timeout.ms` — heartbeat в фоновом потоке (жив ли процесс).
  - `max.poll.interval.ms` — максимальное время между вызовами `poll()` (не зависла ли бизнес-логика). Если обработка батча (`max.poll.records`) дольше `max.poll.interval.ms` → консьюмер вылетает из группы → **rebalance storm** (сообщения крутятся бесконечно).

### 3.5 `KRaft` вместо ZooKeeper

В старых версиях метаданные кластера (топики, лидеры, ISR, ACL) хранил внешний **ZooKeeper** — отдельная система, сложное сопровождение, медленный failover при сотнях тысяч партиций. В **Kafka 3.3+ (production) / Kafka 4.0 (ZooKeeper удалён полностью)** метаданные хранятся прямо в Kafka-топике `__cluster_metadata` с консенсусом **Raft (KRaft)** на контроллер-нодах.

### 3.6 `Transactional Outbox`: Polling (`SKIP LOCKED`) vs Debezium CDC

| Подход | Как работает | Плюсы / минусы |
| --- | --- | --- |
| **Polling publisher** *(твой паттерн из Universe!)* | Воркер раз в N мс делает `SELECT ... FROM outbox WHERE status='NEW' ORDER BY ... FOR UPDATE SKIP LOCKED LIMIT 100`, шлёт в Kafka, помечает `SENT` | Просто, без лишней инфраструктуры, работает из коробки. Минус: лишняя нагрузка на PG при большом RPS и небольшая задержка polling. |
| **CDC (Debezium + Logical Replication)** | Читает **WAL** PostgreSQL (pgoutput) и стримит изменения таблицы `outbox` прямо в Kafka через Kafka Connect | Низкая задержка, нет polling-нагрузки на PG, гарантированный порядок. Минус: сложнее эксплуатировать (Connect, monitoring replication slot — если Debezium умрёт, невычитанный WAL переполнит диск!). |

### 3.7 Обработка ошибок: poison pill, retry-топики и DLQ

- **Poison pill** (невалидный JSON / ошибка десериализации): если не поймать — консьюмер зависнет на одном offset навсегда. Лечение: **`ErrorHandlingDeserializer`** в Spring Kafka (отправляет битое сообщение сразу в DLT/DLQ).
- **Non-blocking retries (`@RetryableTopic` в Spring Kafka):** вместо блокировки всей партиции через `Thread.sleep` сообщение с временной ошибкой перекладывается в цепочку `topic-retry-0` → `topic-retry-1` (с backoff) → `topic-dlt` (Dead Letter Topic). Партиция не стопорится. *(Минус: теряется строгий порядок для переотправленного ключа — если порядок критичен, либо блокирующий ретрай, либо проверка `version/timestamp`.)*

---

<a id="ch-4"></a>

## 4. Java Concurrency & Modern JVM (Java 21–25)

*(Закрывает пробел от отсутствующего `.docx` по Concurrency + современные фичи JVM.)*

### 4.1 `synchronized` vs `ReentrantLock` vs `ReadWriteLock` vs `StampedLock`

- **`synchronized`:** встроенный монитор JVM, автоматический release, bias/lightweight/inflated locks (в новых JVM — без biased locking), **нельзя** прервать ожидание, задать таймаут или fairness.
- **`ReentrantLock`:** явный `lock()`/`unlock()` строго в `try/finally`, поддерживает `tryLock(timeout)`, `lockInterruptibly()`, несколько `Condition` (`await`/`signal`), режим **fairness** (FIFO, но снижает throughput).
- **`ReentrantReadWriteLock`:** много читателей параллельно, один писатель эксклюзивно. Риск starvation писателей под постоянным чтением.
- **`StampedLock` (Java 8+):** добавляет **optimistic reading** (`tryOptimisticRead()` → читаем без блокировки → `validate(stamp)` — если была запись, fallback на обычный read lock). **НЕ реентерабельный!** (повторный `writeLock()` из того же потока → deadlock).

### 4.2 Синхронизаторы `java.util.concurrent`

| Класс | Назначение | Переиспользуемый? |
| --- | --- | --- |
| **`Semaphore(permits)`** | Ограничение числа одновременных доступов к ресурсу (bulkhead, пул коннектов) | Да |
| **`CountDownLatch(N)`** | Поток(и) ждут, пока `N` событий не вызовут `countDown()` (старт сервиса, ожидание N воркеров) | **Нет** (одноразовый) |
| **`CyclicBarrier(N)`** | `N` потоков ждут **друг друга** в точке встречи, затем все идут дальше (можно с barrierAction) | Да (автосброс) |
| **`Phaser`** | Гибкий многофазный барьер с динамическим числом участников (`register` / `arriveAndDeregister`) | Да |

### 4.3 Внутренности `ConcurrentHashMap` (Java 8+)

- **Ушла сегментация (Segment locks из Java 7).** Теперь массив `Node[] table`, как в `HashMap`.
- **`get()` полностью lock-free** (`volatile`-ссылки на ноды и поля `val`/`next`).
- **`put()`:**
  - если бакет пустой — **`CAS`** без блокировки;
  - если бакет не пустой — **`synchronized` только на голове этого конкретного бакета** (связный список или `TreeBin` при ≥8 нод и таблице ≥64).
- **Resizing (cooperative):** потоки помогают друг другу переносить бакеты; перенесённый бакет помечается `ForwardingNode`.
- **`size()` / `mappingCount()`:** не считает всё под локом, а использует **`baseCount` + массив `CounterCell[]`** (идея `LongAdder`) — поэтому `size()` возвращает *примерную* оценку без contention.
- **Важно:** `null`-ключи и `null`-значения **запрещены** (чтобы отличать отсутствие ключа от `null`-значения без race condition между `containsKey` и `get`).
- **Атомарные составные операции:** вместо `if (!map.containsKey(k)) map.put(k, v)` — `putIfAbsent`, `computeIfAbsent` *(осторожно: лямбда выполняется под локом бакета — не делай там рекурсивный `put` в ту же мапу и не ходи в сеть!)*, `merge`.

### 4.4 `CAS`, проблема ABA, `LongAdder` vs `AtomicLong`

- **`CAS` (Compare-And-Swap):** атомарная CPU-инструкция (`cmpxchg` на x86): «если значение равно `expected`, запиши `new`, иначе верни `false`». Основа lock-free алгоритмов.
- **Проблема ABA:** поток 1 прочитал `A`; поток 2 поменял `A → B → A`; поток 1 делает `CAS(A, C)` и думает, что ничего не менялось (опасно в lock-free стеках/очередях с переиспользованием узлов). Решение — **`AtomicStampedReference`** (значение + монотонный int stamp).
- **`AtomicLong` vs `LongAdder`:** под высоким contention `AtomicLong` гоняет все потоки в retry-цикле на одной cache line (cache ping-pong). `LongAdder` распределяет счётчики по массиву `Cell[]` (как `CHM CounterCell`) и суммирует при вызове `sum()`. Для метрик/RPS — всегда `LongAdder`.

### 4.5 `ThreadLocal` утечки vs `ScopedValue`

- В `ThreadLocal` ключ в `Thread.threadLocals` (`ThreadLocalMap`) — **`WeakReference`** на объект `ThreadLocal`, а **значение — `StrongReference`**!
- В пулах потоков (Tomcat, `ExecutorService`) потоки живут вечно → если не вызвать **`threadLocal.remove()`** в `finally`, значения утекают навсегда (либо протекают в чужой HTTP-запрос!).
- **`ScopedValue` (Java 21–24 preview, final в Java 25, JEP 506):** неизменяемая, ограниченная по области видимости (`ScopedValue.where(KEY, val).run(...)`), автоматически очищается при выходе, дешёвая для миллионов **Virtual Threads** (без копирования карты на каждый дочерний поток).

### 4.6 Virtual Threads (Project Loom) и pinning

- **Суть:** лёгкие потоки, управляемые JVM (не ОС), мультиплексируются поверх пула **carrier threads** (`ForkJoinPool`, размер ≈ числу CPU-ядер). При блокирующем I/O (JDBC, HTTP, sleep) JVM **unmount**-ит виртуальный поток со стека carrier-потока и отдаёт carrier другому виртуальному потоку.
- **Не для CPU-bound задач:** для тяжёлых вычислений по-прежнему нужны platform threads размером ≈ CPU cores.
- **Не пулируй виртуальные потоки!** Создавай новый на каждую задачу (`Executors.newVirtualThreadPerTaskExecutor()`), а для ограничения конкурентности (например, не положить БД) используй **`Semaphore`**.
- **Pinning:** в **Java 21–23** виртуальный поток *прилипал* (pinned) к carrier-потоку, если блокировался внутри **`synchronized`-блока/метода** (или native/FFI-кадра) → carrier простаивал, сервис умирал под нагрузкой. Временный фикс: замена `synchronized` на `ReentrantLock`. Диагностика: `-Djdk.tracePinnedThreads=full` (или JFR-событие `jdk.VirtualThreadPinned`).
- **Java 24+ (JEP 491 — Synchronize Virtual Threads without Pinning):** pinning внутри `synchronized` **полностью устранён** на уровне JVM (остаётся только внутри native-методов/JNI).

---

<a id="ch-5"></a>

## 5. Kotlin Senior под капотом

### 5.1 Как работают `suspend`-функции (CPS & State Machine)

Компилятор переписывает каждую `suspend`-функцию в стиль **CPS (Continuation-Passing Style)**:
- В сигнатуру добавляется скрытый параметр `Continuation<T>` (с `context: CoroutineContext` и `resumeWith(Result<T>)`).
- Тело функции превращается в **state machine** с полем `label` (номер точки приостановки) и `switch (label)`.
- В каждой точке приостановки локальные переменные сохраняются в поля объекта `Continuation`, возвращается маркер `COROUTINE_SUSPENDED`, поток **не блокируется**. Когда результат готов, вызывается `resumeWith` → `switch` прыгает на следующий `label`.

### 5.2 Structured Concurrency: `Job`, `SupervisorJob` и главные ловушки

- **`Job` vs `SupervisorJob`:**
  - с обычным `Job` падение *любого* дочернего корутина отменяет **родителя и всех сиблингов**;
  - с `SupervisorJob` падение ребёнка **не отменяет** родителя и остальных детей (важно для независимых воркеров/подписок).
- **`coroutineScope { }` vs `supervisorScope { }`:** первый пробрасывает отмену всем и падает сам; второй изолирует ошибки детей (но сам тоже ждёт завершения всех детей).
- **Классическая сеньорская ловушка — `CancellationException`!**
  Если написать `try { fetch() } catch (e: Exception) { log(e) }`, ты **проглотишь `CancellationException`** и сломаешь отмену корутин (утечка задач, зависание shutdown). Всегда проверяй:
  ```kotlin
  try {
      fetch()
  } catch (e: CancellationException) {
      throw e
  } catch (e: Exception) {
      log.warn("Failed", e)
  }
  ```
- **`CoroutineExceptionHandler`:** срабатывает **только** на корневых `launch` (не на `async`, где исключение сидит в `Deferred.await()`).
- **`withContext(NonCancellable)`:** для гарантированного cleanup-кода с `suspend`-вызовами в блоке `finally`.

### 5.3 Dispatchers и `limitedParallelism`

- **`Dispatchers.Default`:** CPU-bound, пул ≈ `max(2, CPU cores)`.
- **`Dispatchers.IO`:** блокирующий I/O, делит потоки с `Default`, расширяется по умолчанию до `64` (или числа ядер, если их больше).
- **`Dispatchers.IO.limitedParallelism(8)`:** создаёт изолированный «view»-диспетчер с жёстким лимитом в 8 параллельных задач (удобно, чтобы отделить медленный внешний клиент от остального I/O без создания отдельного `ThreadPoolExecutor`). В `kotlinx.coroutines 1.9+` поддерживает эластичное выделение дополнительных потоков, не отбирая лимит у других `limitedParallelism`.

### 5.4 `Flow` vs `SharedFlow` vs `StateFlow`

| Тип | Cold / Hot | Начальное значение | Поведение без подписчиков | Backpressure / ключевые операторы |
| --- | --- | --- | --- | --- |
| **`Flow<T>`** | **Cold** (запускается на каждый `collect`) | Нет | Код не выполняется | `buffer()`, `conflate()` (берёт последнее), `collectLatest {}` (отменяет прошлую обработку) |
| **`SharedFlow<T>`** | **Hot** (вещает всем) | Нет (но есть `replay`) | Эмитит/дропает по `onBufferOverflow` | `replay`, `extraBufferCapacity`, `tryEmit()` |
| **`StateFlow<T>`** | **Hot** (всегда хранит текущее состояние) | **Обязательно** | Хранит последнее `value` | Встроенный `distinctUntilChanged()` + conflated (медленный подписчик пропустит промежуточные) |

### 5.5 `inline`, `noinline`, `crossinline`, `reified` и `@JvmInline value class`

- **`inline`:** тело функции и переданные лямбды подставляются прямо в место вызова → **0 аллокаций** объектов `FunctionN` (критично для hot-path, а для больших функций наоборот раздувает байткод!).
- **`noinline`:** исключает конкретную лямбду из инлайнинга (если её нужно сохранить в переменную или вернуть).
- **`crossinline`:** запрещает *non-local `return`* из лямбды (когда лямбда вызывается из другого контекста, например в `Runnable` или вложенном объекте).
- **`reified`:** работает **только с `inline`** — компилятор подставляет реальный класс в байткод, обходя JVM type erasure (`inline fun <reified T> parseJson(raw: String): T`).
- **`@JvmInline value class Money(val cents: Long)`:** обёртка для типобезопасности **без аллокации** в рантайме (превращается в примитив `long`). **Но boxing всё равно происходит**, когда тип используется как nullable (`Money?`), как generic (`List<Money>`), как интерфейс (`Comparable<Money>`) или хранится в `Any`.

### 5.6 Kotlin + Spring / JPA (грабли на стыке)

- Классы и методы Kotlin `final` по умолчанию → для `@Configuration`, `@Service`, `@Transactional` нужен плагин **`kotlin("plugin.spring")`** (оборачивает `all-open`).
- Для Hibernate/JPA нужен конструктор без аргументов → плагин **`kotlin("plugin.jpa")`** (`no-arg` для `@Entity`, `@Embeddable`).
- **Не используй `data class` для `@Entity`:** ломает `equals`/`hashCode`/`toString` (см. главу 1.5). Используй обычный `class` с ручными `equals`/`hashCode`.

---

<a id="ch-6"></a>

## 6. PostgreSQL в проде: `EXPLAIN ANALYZE`, `VACUUM` / Bloat и Zero-Downtime миграции

### 6.1 Как читать `EXPLAIN (ANALYZE, BUFFERS)`

**Всегда запускай с `BUFFERS`** (и помни: `EXPLAIN ANALYZE` *реально выполняет* запрос — для `UPDATE/DELETE` оборачивай в `BEGIN; ... ROLLBACK;`).

На что смотреть в первую очередь:
1. **`actual time=startup..total rows=N loops=L`:** сравнивай `rows` (реальность) с `plan rows` (оценка планировщика). Расхождение на 1–2 порядка = устаревшая статистика (нужен `ANALYZE`) или коррелированные колонки (`CREATE STATISTICS`). И помни: для вложенных узлов **реальное время = `total * loops`**.
2. **`Buffers: shared hit=X read=Y temp read/written=Z`:**
   - `shared hit` — страницы из `shared_buffers` (RAM);
   - `shared read` — промах в OS page cache / диск (дорого!);
   - **`temp written`** — сортировка или `Hash Join` не влезли в `work_mem` и вылились на диск!
3. **Типы сканирования:**
   - **`Seq Scan`** — полное чтение таблицы. *Норма*, если таблица маленькая или нужно >10–20% строк; беда на миллионной таблице с `WHERE id = ...`.
   - **`Index Scan`** — идёт по индексу, затем за каждой строкой лезет в heap-таблицу.
   - **`Index Only Scan`** — берёт всё прямо из индекса (`covering index` с `INCLUDE (...)`). **Сеньорская деталь:** если строка помечена в **Visibility Map** как видимая всем транзакциям (`Heap Fetches: 0`), в heap вообще не ходит. Если `Heap Fetches` огромный — давно не бегал `VACUUM`.
   - **`Bitmap Index Scan` + `Bitmap Heap Scan`** — собирает карту подходящих страниц и читает heap последовательно (меньше random I/O); отлично комбинирует несколько индексов (`BitmapAnd` / `BitmapOr`).
4. **Типы соединений (JOIN):**
   - **`Nested Loop`** — быстрый, когда внешний набор маленький, а во внутреннем есть индекс. Катастрофа на двух больших наборах без индекса.
   - **`Hash Join`** — строит хеш-таблицу меньшего набора в `work_mem`; хорош на больших несортированных таблицах (под `=`).
   - **`Merge Join`** — эффективен, когда оба набора уже отсортированы (например, по индексу).

### 6.2 MVCC, `dead tuples`, `VACUUM`, HOT-апдейты и Bloat

В PostgreSQL `UPDATE` = создание **новой версии строки** + пометка старой как устаревшей (`xmax`). `DELETE` просто ставит `xmax`. Старые версии (**dead tuples**) занимают место, пока не пройдёт **`VACUUM`**.

- **HOT (Heap-Only Tuple) updates:** если `UPDATE` не меняет индексированные колонки **и** на той же 8 КБ странице есть свободное место (настраивается **`fillfactor = 80..90`** на «горячих» таблицах!), новая версия пишется на ту же страницу **без обновления индексов** — сильно экономит I/O и тормозит bloat.
- **`autovacuum`:** удаляет dead tuples (помечает место переиспользуемым, но **не отдаёт диск ОС**!), обновляет статистику и Visibility Map.
- **`VACUUM FREEZE` и Transaction ID Wraparound:** у каждой транзакции 32-битный XID (~2.1 млрд вперёд / ~2.1 млрд назад). Если `autovacuum` не успевает «заморозить» старые строки (`FrozenXID`), PostgreSQL **остановит запись на всю БД**, чтобы не потерять данные. Критичная метрика для мониторинга!
- **Bloat (раздувание таблиц и индексов):** обычный `VACUUM` оставляет пустые «дырки» внутри файлов.
  - **`VACUUM FULL`** — пересобирает таблицу и возвращает место ОС, но берёт **`AccessExclusiveLock`** (полная остановка чтения и записи на таблицу!).
  - **`pg_repack`** — стандарт для прода: пересобирает таблицу/индекс **онлайн** через теневую таблицу + триггер изменений, с коротким локом только на финальный swap.

### 6.3 Zero-Downtime миграции в PostgreSQL (Flyway / Liquibase)

Самая частая авария на миграции — **очередь блокировок (lock queue)**: `ALTER TABLE` ждёт долгий `SELECT`, чтобы взять `AccessExclusiveLock`, а *все* новые `SELECT` встают в очередь **за ним** → полный даунтайм сервиса за секунды.

1. **Всегда ставь `lock_timeout` и `statement_timeout`** в начале миграции (например, `SET lock_timeout = '2s';`) + retry-цикл.
2. **Создание индекса:** только **`CREATE INDEX CONCURRENTLY`** (не блокирует запись, но выполняется вне транзакции — в Flyway файл с `--` без `BEGIN` / `executeInTransaction=false`; если упадёт — останется `INVALID`-индекс, его нужно удалить через `DROP INDEX CONCURRENTLY`).
3. **Добавление `NOT NULL` / `CHECK` / `FOREIGN KEY` на большой таблице:**
   - сначала `ALTER TABLE ... ADD CONSTRAINT ... CHECK (col IS NOT NULL) NOT VALID;` (мгновенный metadata-лок);
   - потом `ALTER TABLE ... VALIDATE CONSTRAINT ...;` (берёт `ShareUpdateExclusiveLock`, **не блокирует** чтение и запись);
   - на PG 12+ после валидированного `CHECK (col IS NOT NULL)` добавление самого `NOT NULL` проходит мгновенно без полного скана.
4. **Добавление колонки с `DEFAULT`:** начиная с PostgreSQL 11 константный `DEFAULT` (например `0`, `false`, `'ACTIVE'`) пишется **мгновенно** (только в метаданные); *неконстантный* (volatile, вроде `gen_random_uuid()`) перепишет всю таблицу.
5. **Переименование / удаление колонки:** только **expand-and-contract** в 2–3 релиза (добавить новую → писать в обе + backfill → переключить чтение → удалить старую).

---

<a id="ch-7"></a>

## 7. Spring Testing, Kubernetes / Helm, Observability & Resilience4j

### 7.1 Пирамида тестирования в Spring и убийцы скорости CI

1. **Unit-тесты (`JUnit 5`, `Mockito` / `MockK`, `AssertJ`):** чистая бизнес-логика без Spring-контекста (миллисекунды).
2. **Slice-тесты:** поднимают только нужный слой:
   - `@WebMvcTest(OrderController.class)` — `MockMvc`, сериализация, валидация, фильтры безопасности (`@MockitoBean` в Boot 3.4+, ранее `@MockBean`).
   - `@DataJpaTest` — репозитории и SQL. Важно: по умолчанию `@DataJpaTest` подменяет БД на H2! Всегда добавляй `@AutoConfigureTestDatabase(replace = Replace.NONE)` и гоняй против реального **PostgreSQL в `Testcontainers`**.
3. **Интеграционные (`@SpringBootTest` + `Testcontainers` + `@ServiceConnection` + `WireMock`):**
   - `@ServiceConnection` (Spring Boot 3.1+) автоматически прокидывает URL/логин/пароль из контейнера `PostgreSQLContainer` / `KafkaContainer` / `GenericContainer` без ручного `@DynamicPropertySource`.
   - **`WireMock`** — заглушки для внешних HTTP-зависимостей (проверка ретраев, 5xx, таймаутов, Circuit Breaker).
4. **Spring Test Context Caching — почему тесты внезапно идут 15 минут:** Spring кэширует поднятые `ApplicationContext` по ключу (профили, свойства, `@MockBean`/`@MockitoBean`, `@Import`). **Каждый разный набор `@MockBean` поднимает новый полный контекст!** Старайся выносить интеграционные тесты в один базовый класс с общим `@ServiceConnection` и единой конфигурацией.
5. **Ловушка `@Transactional` на интеграционном тесте:** если повесить `@Transactional` на сам тест, вызов контроллера через `MockMvc` или реальный HTTP (`RANDOM_PORT`) либо увидит незакоммиченные данные, либо не поймает реальный `LazyInitializationException`, баги `REQUIRES_NEW` и `flush order`! Для тестов с реальной БД чисти таблицы (`TRUNCATE` / `@Sql`) или изолируй данные уникальными ID.

### 7.2 Kubernetes & Helm для Backend-разработчика

- **Базовые объекты:**
  - `Pod` — эфемерная единица (1+ контейнер с общим network namespace);
  - `Deployment` — управляет `ReplicaSet` и **Rolling Update** (`maxSurge` / `maxUnavailable`);
  - `Service` — стабильный виртуальный IP / DNS (`ClusterIP`, `NodePort`, `LoadBalancer`);
  - `Ingress` (или Gateway API) — L7-маршрутизация HTTP/TLS;
  - `ConfigMap` / `Secret` — конфигурация и секреты;
  - `HPA` — автоскейлинг числа реплик по CPU/RAM или custom-метрикам (например, Kafka consumer lag).
- **`requests` vs `limits`:**
  - `requests` — сколько гарантированно резервируется планировщиком (`kube-scheduler`) при выборе ноды;
  - **CPU `limit` → throttling** (под не убивается, но **резко растёт p99 latency**!). Многие команды на JVM/высокой нагрузке вообще убирают CPU limit, оставляя `requests`;
  - **Memory `limit` → `OOMKilled` (exit code 137)**! Для JVM на контейнерах всегда учитывай off-heap (metaspace, thread stacks, direct buffers, Netty) и задавай **`-XX:MaxRAMPercentage=70..75`** (не `100%`!).
- **Три пробы (частый вопрос!):**
  - **`startupProbe`** — даёт JVM спокойно прогреться и подняться, пока не стартуют `liveness`/`readiness`;
  - **`readinessProbe`** — можно ли лить трафик на под (здесь **можно** проверять готовность БД/зависимостей — под временно уберётся из `Service`);
  - **`livenessProbe`** — жив ли сам процесс (при провале kubelet **рестартит контейнер**). **Никогда не пингуй БД/Kafka в `liveness`!** Если моргнёт БД, Kubernetes одновременно положит и начнёт рестартить *все* поды микросервиса (cascade restart storm).
- **Graceful Shutdown:** `terminationGracePeriodSeconds` + `server.shutdown=graceful` + `preStop: sleep 5..10s` (нужен, чтобы `kube-proxy`/Ingress успели убрать под из балансировки, пока он ещё принимает запросы и не отдаёт 502).
- **Helm:** шаблонизатор манифестов K8s (`Chart.yaml`, `values.yaml`, `templates/`), версионирование релизов и откаты (`helm upgrade --install`, `helm rollback`).

### 7.3 Observability (RED / USE, метрики, логи, трейсинг)

- **Три столпа:**
  1. **Метрики** (`Micrometer` → `Prometheus` → `Grafana`): метод **RED** для сервисов (**R**ate / RPS, **E**rrors, **D**uration — *всегда* перцентили **`p50` / `p95` / `p99`**, а не среднее!) и **USE** для ресурсов (**U**tilization, **S**aturation, **E**rrors). **Важно:** никогда не клади high-cardinality значения (`userId`, `orderId`, сырые URL с ID) в label метрики Prometheus — взорвёт память TSDB.
  2. **Структурированные логи (JSON):** единый формат, поля `traceId`/`spanId` через **MDC**, уровни логирования, без утечки ПДн/токенов.
  3. **Распределённый трейсинг (`OpenTelemetry` → Jaeger / Tempo):** проброс `traceparent` (W3C Trace Context) через HTTP/gRPC/Kafka headers — видно, на каком именно сервисе или SQL-запросе ушло 800 мс.

### 7.4 `Resilience4j` (паттерны отказоустойчивости)

В финтехе стандарт де-факто (пришёл на смену устаревшему Hystrix):
- **`CircuitBreaker`:** 3 состояния — `CLOSED` → (превышен порог ошибок / медленных вызовов) → `OPEN` (fail-fast без ожидания таймаута) → через `waitDurationInOpenState` → `HALF_OPEN` (пропускает N пробных запросов).
- **`Retry`:** экспоненциальный backoff + **jitter** (случайный разброс против thundering herd). **Ретраить можно только идемпотентные операции** (либо с `Idempotency-Key`)! *Порядок декораторов:* снаружи `Retry`, внутри `CircuitBreaker` — иначе при открытом breaker ретраи будут бессмысленно долбить его (или наоборот — внимательно продумывать, должны ли ретраи считаться как отдельные сбои).
- **`TimeLimiter`:** жёсткий таймаут вызова (правило: *нет вызова без connect/read timeout!*).
- **`Bulkhead`:** изоляция ресурсов (семафорный или отдельный thread pool), чтобы один тормозящий внешний сервис не занял все потоки Tomcat.
- **`RateLimiter`:** ограничение числа исходящих/входящих запросов в окно времени.

---

<a id="ch-8"></a>

## 8. JVM-профилирование и сети в проде

### 8.1 JVM-профилирование и диагностика в проде

Когда в проде «тормозит CPU», «растёт heap» или «виснут запросы», сеньор не гадает по коду, а снимает артефакты с минимальным overhead.

#### `async-profiler` vs `JFR` и `safepoint bias`
- **Старые sampling-профайлеры** (и классический `jstack`) снимали стек-трейсы только на **JVM safepoints** → страдали от **safepoint bias** (горячие циклы без safepoint вообще не попадают в профиль, искажая картину).
- **`async-profiler`** использует `perf_events` + `AsyncGetCallTrace` → **без safepoint bias**, работает с минимальным overhead (~1–2%), видит одновременно Java- и native-кадры (JNI, Netty, glibc).
  - Основные режимы (`-e`): `cpu` (где жжётся CPU), `alloc` (кто создаёт больше всего мусора для GC), `lock` (конкуренция за `synchronized`/`ReentrantLock`), **`wall`** (wall-clock: видно и I/O-ожидания, и `sleep`, и блокировки!).
  - **Как читать Flamegraph:** высота — глубина стека (сама по себе не проблема), **ширина «плато» наверху** — доля времени/аллокаций, которую реально ест метод (искать нужно именно широкие *flat tops*!).
- **`JFR` (Java Flight Recorder):** встроен в HotSpot, **~1% overhead**, можно держать включённым постоянно в проде (`continuous` ring buffer) или снимать точечно:
  ```bash
  jcmd <pid> JFR.start name=prod settings=profile duration=60s filename=/tmp/rec.jfr
  jcmd <pid> JFR.dump name=prod filename=/tmp/rec.jfr
  ```
  Умеет ловить GC-паузы, аллокации, I/O, блокировки и **`jdk.VirtualThreadPinned`** — открывается в JDK Mission Control (JMC) или IntelliJ IDEA.

#### Утечки памяти и `Heap Dump`
- В проде всегда ставь флаги на аварийный дамп:
  `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps/` (и не забудь, что файл ≈ размеру `-Xmx`!).
- Снятие вживую: `jcmd <pid> GC.heap_dump /tmp/heap.hprof` *(внимание: вызывает stop-the-world паузу — на огромном heap лучше снимать после вывода пода из балансировки!)*.
- **Анализ в Eclipse MAT:**
  - **Shallow Heap** — размер самого объекта (заголовок + поля/ссылки);
  - **Retained Heap** — сколько памяти освободится, если удалить этот объект и всё, что держится *только* через него;
  - **Dominator Tree** — сразу показывает главных «пожирателей» памяти по `Retained Heap`;
  - **Path to GC Roots** (excluding weak/soft references) — кто именно держит объект и не даёт GC его собрать.

#### `Thread Dump`, GC-логи и 5 видов `OutOfMemoryError`
- **Thread Dump** (`jcmd <pid> Thread.print` или `jstack -l <pid>`): снимай **2–3 дампа с интервалом 5–10 секунд** — по одному снимку не отличить разовый долгий вызов от зависшего потока! Смотри на `BLOCKED` (ждёт монитор), `WAITING`/`TIMED_WAITING` (пул, `await`, I/O), секцию `Found one Java-level deadlock`.
- **GC-логи (Java 11+ Unified Logging):** `-Xlog:gc*,gc+heap=debug:file=/logs/gc.log:time,uptime,level,tags:filecount=5,filesize=50M`.
- **Типы `OutOfMemoryError` (не все лечатся увеличением `-Xmx`!):**
  1. `Java heap space` — утечка или реально мало `-Xmx` (разбор через Heap Dump).
  2. `GC overhead limit exceeded` — GC тратит >98% времени, освобождая <2% heap.
  3. `Metaspace` — утечка classloader'ов / динамическая генерация прокси/скриптов (смотри `-XX:MaxMetaspaceSize`).
  4. `Direct buffer memory` — утечка off-heap буферов (`ByteBuffer.allocateDirect`, **Netty / Ktor**; смотри `-XX:MaxDirectMemorySize` и `release()`).
  5. `unable to create native thread` — упёрлись в `ulimit -u`, `pids.max` в cgroup или память под стеки потоков (`-Xss`, по умолчанию ~1 МБ на поток).

### 8.2 Сети в проде: TCP, TLS 1.3, HTTP/1.1–3 и балансировка gRPC

#### TCP: handshake, teardown и `TIME_WAIT` vs `CLOSE_WAIT`
- **3-way handshake:** `SYN` → `SYN-ACK` → `ACK` (1 RTT до первых данных).
- **4-way teardown:** `FIN` → `ACK` → `FIN` → `ACK`.
- **`TIME_WAIT`** (на стороне, которая **первой активно закрыла** соединение; держится `2×MSL` ≈ 60с на Linux):
  - *Зачем:* чтобы запоздавшие дубли пакетов старого соединения не попали в новое с тем же 4-tuple `(src_ip, src_port, dst_ip, dst_port)` и чтобы последний `ACK` дошёл при потере.
  - *Когда проблема:* если сервис открывает короткие HTTP-соединения **без keep-alive / connection pool** на большой RPS → заканчиваются **ephemeral ports** (`net.ipv4.ip_local_port_range`). Лечение: **HTTP keep-alive / пулинг соединений** (не бездумный `tcp_tw_reuse`).
- **`CLOSE_WAIT`** (на стороне, которой прислали `FIN`, и она ответила `ACK`, **но приложение не вызвало `close()`**):
  - *Диагноз:* **почти всегда баг / утечка сокетов в твоём приложении** (не закрыл `InputStream`, HTTP `response.body`, JDBC/Redis-коннект или забыл `try-with-resources`). Рестарт временно «лечит», но быстро возвращается.
- **Важные опции Linux/TCP:**
  - `TCP_NODELAY` (отключает алгоритм Нейгла — обязателен для low-latency RPC/БД, иначе в связке с Delayed ACK появляются искусственные паузы по 40–200 мс);
  - `TCP keepalive` (нахождение «мёртвых» полуоткрытых соединений после сетевого сбоя / ребута NAT);
  - `somaxconn` / listen backlog (очередь готовых соединений до `accept()` — при переполнении клиенты ловят таймауты/ретраи `SYN`).

#### TLS 1.3
- Рукопожатие занимает **1 RTT** (против 2 RTT в TLS 1.2) + опциональный `0-RTT` (но осторожно: уязвим к **replay attack**, нельзя для небезопасных/платёжных POST!).
- Убраны устаревшие шифры и статический RSA; обязателен **ECDHE** (**Perfect Forward Secrecy** — компрометация приватного ключа сервера не расшифровывает прошлый трафик).
- Шифрование AEAD: `AES-GCM` или `ChaCha20-Poly1305`.
- **SNI** (Server Name Indication) — клиент передаёт имя хоста в `ClientHello`, чтобы один IP мог отдавать разные сертификаты.
- **mTLS** (взаимный TLS) — в финтехе стандарт для service-to-service аутентификации (и клиент, и сервер предъявляют сертификаты).

#### HTTP/1.1 vs HTTP/2 vs HTTP/3

| Протокол | Транспорт | Ключевое отличие | Главная проблема |
| --- | --- | --- | --- |
| **HTTP/1.1** | TCP | Текстовый, 1 активный запрос на соединение одновременно (keep-alive переиспользует TCP, но по очереди) | **HTTP Head-of-Line (HoL) blocking** — медленный запрос стопорит следующие (браузеры держат до 6 TCP-коннектов на домен) |
| **HTTP/2** | TCP | Бинарный фрейминг, **multiplexing** (много потоков в 1 TCP-соединении), сжатие заголовков **HPACK**, основа **gRPC** | **TCP HoL blocking** — потеря 1 TCP-пакета тормозит *все* параллельные HTTP/2-стримы внутри соединения |
| **HTTP/3** | **QUIC (UDP)** | Встроенный TLS 1.3, независимые стримы (нет TCP HoL), **connection migration** (смена Wi-Fi ↔ LTE без разрыва) | Иногда режется/троттлится корпоративными файрволами (fallback на HTTP/2), выше CPU на user-space шифрование |

#### L4 vs L7 балансировка и классическая ловушка **gRPC**
- **L4 (TCP/UDP, например NLB / IPVS / Caddy L4):** балансирует *соединения* по IP:port без разбора HTTP. Очень быстрый, минимальный overhead.
- **L7 (HTTP/gRPC, например Envoy / Nginx / Caddy L7 / Ingress):** парсит запросы, видит пути, заголовки, ретраи, circuit breaking, может балансировать **каждый отдельный запрос**.
- **Классическая ловушка gRPC за L4-балансировщиком:** gRPC работает поверх **долгоживущего HTTP/2 TCP-соединения**. Если клиент подключился к L4-балансировщику и добавил новый под (HPA scale-out) — старое соединение остаётся жить, и **100% новых RPC-вызовов продолжают лететь на старый под**!
  - *Решения:* (1) **L7-балансировка** (Envoy / Istio / Linkerd / Nginx gRPC proxy); (2) **client-side load balancing** (DNS/xDS, например в Spring/K8s headless service); (3) принудительный `MAX_CONNECTION_AGE` на сервере с плавным переподключением.

---

<a id="ch-9"></a>

## 9. Блиц-шпаргалка: 18 жёстких сеньорских вопросов (ответ за 30–60 секунд)

1. **Почему нельзя оставлять `spring.jpa.open-in-view=true` в проде?**
   Соединение из HikariCP держится открытым весь HTTP-запрос (включая сериализацию JSON и ожидание медленного клиента), а ленивые связи стреляют скрытый `N+1` прямо в Jackson без транзакции. Ставим `false` и маппим всё в DTO внутри сервиса.

2. **Почему `JOIN FETCH` с коллекцией + `Pageable` ломает память?**
   Из-за дублирования строк родителя при `JOIN` база не может корректно применить `LIMIT`/`OFFSET` к родительским сущностям. Hibernate выгружает **всю выборку в RAM** и режет её там (`HHH90003004`). Решение: пагинация по `id` в первом запросе + `JOIN FETCH WHERE id IN (:ids)`, либо `@BatchSize`.

3. **Что будет, если `REQUIRED`-метод вызовет `REQUIRES_NEW` под высокой нагрузкой?**
   `REQUIRES_NEW` приостанавливает внешнюю транзакцию (не освобождая её JDBC-соединение!) и запрашивает **второе** соединение из пула. Если все потоки заняты внешними транзакциями — классический **HikariCP pool deadlock** до таймаута.

4. **Почему `@Transactional` не откатывает `IOException`?**
   По умолчанию rollback срабатывает только на `RuntimeException` и `Error`. На checked-исключениях транзакция коммитится — нужен `rollbackFor = Exception.class`.

5. **Как Spring Boot 3+ подгружает автоконфигурации из стартера?**
   Через `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` + `@EnableAutoConfiguration` → `AutoConfigurationImportSelector` → `ConfigurationClassPostProcessor` (`BeanFactoryPostProcessor`), фильтруемый `@Conditional*`. Не `spring.factories` и не `BeanPostProcessor`.

6. **Потокобезопасен ли `KafkaProducer`? Сколько их нужно на сервис?**
   Полностью потокобезопасен, обычно **один синглтон** на кластер/конфиг. Все потоки пишут в общий `RecordAccumulator`, а один фоновый `Sender` thread отправляет батчи (`batch.size` + `linger.ms`).

7. **Что гарантирует связка `acks=all` + `RF=3` + `min.insync.replicas=2` + `unclean.leader.election.enable=false`?**
   Сохранность записанного сообщения при падении 1 брокера. При падении 2 брокеров запись отклонится с ошибкой вместо тихой потери данных.

8. **Почему Kafka EOS не спасает в связке «Kafka → PostgreSQL»?**
   Транзакции Kafka координируют только чтение/запись **внутри Kafka** (и коммит offset). Без 2PC нельзя атомарно закоммитить строку в PostgreSQL и offset в Kafka — поэтому используют `at-least-once` + идемпотентность (`processed_events` / `Idempotency-Key`) в одной локальной транзакции БД.

9. **Чем отличается `session.timeout.ms` от `max.poll.interval.ms` в Kafka?**
   `session.timeout.ms` проверяет heartbeat в фоновом потоке (жив ли процесс); `max.poll.interval.ms` — максимальная пауза между вызовами `poll()` (не зависла ли обработка батча). Превышение любого из них вызывает rebalance.

10. **Почему в `ThreadLocal` возникают утечки в пулах потоков?**
    Ключ в `ThreadLocalMap` — `WeakReference`, а **значение — `StrongReference`**. Поток из пула не умирает → если забыть `remove()` в `finally`, данные висят в памяти и могут протечь в следующий запрос. В Java 21–25 альтернатива — `ScopedValue`.

11. **В чём разница между `pinning` виртуальных потоков в Java 21 и Java 24?**
    В Java 21–23 блокирующий I/O внутри `synchronized` приклеивал виртуальный поток к carrier-потоку (`ForkJoinPool`), убивая масштабируемость — приходилось менять на `ReentrantLock`. В Java 24 (JEP 491) pinning на `synchronized` полностью устранён.

12. **Почему в Kotlin-корутинах нельзя писать пустой `catch (e: Exception)` вокруг `suspend`-вызова?**
    Он проглатывает `CancellationException` и ломает Structured Concurrency — корутина перестаёт отменяться. Нужно либо явно пробрасывать `CancellationException`, либо использовать `runCatching`-безопасные обёртки.

13. **Что значит `Heap Fetches: 0` в `Index Only Scan` PostgreSQL?**
    Все нужные страницы отмечены в **Visibility Map** как видимые всем транзакциям (благодаря своевременному `VACUUM`), поэтому PostgreSQL ответил прямо из индекса, не обращаясь к основной таблице.

14. **Почему нельзя проверять доступность БД в `livenessProbe` Kubernetes?**
    При временной недоступности БД Kubernetes решит, что «зависли» *все* поды сервиса, и начнёт массовый рестарт (restart storm), усугубив аварию. БД проверяют только в `readinessProbe`, чтобы временно снять под с балансировки.

15. **Почему в Prometheus нельзя класть `userId` или `orderId` в label метрики?**
    Каждая уникальная комбинация лейблов создаёт новый time series — высокая кардинальность мгновенно съедает RAM в Prometheus/TSDB. Для ID конкретных запросов используют логи (MDC) и трейсинг (`OpenTelemetry`), а не метрики.

16. **Чем `async-profiler` лучше классических JVM-профайлеров и что смотреть на Flamegraph?**
    Он снимает стеки через `perf_events` / `AsyncGetCallTrace` **без safepoint bias**, видит и Java-, и native-кадры при ~1–2% overhead, и поддерживает режимы `cpu`/`alloc`/`lock`/`wall`. На Flamegraph ищут не самую высокую башню, а **широкие «плато» наверху** (методы, реально съедающие CPU/аллокации).

17. **В чём разница между сотнями `TIME_WAIT` и сотнями `CLOSE_WAIT` в `ss -tan`?**
    `TIME_WAIT` — нормальное состояние на стороне, которая активно закрыла TCP-соединение (`2×MSL`); опасен только при исчерпании ephemeral ports без keep-alive/пулинга. `CLOSE_WAIT` означает, что пир уже закрыл соединение, а **твоё приложение не вызвало `close()`** — это почти всегда утечка сокетов.

18. **Почему добавление новых подов не разгружает gRPC-сервис за L4-балансировщиком?**
    gRPC держит **одно долгоживущее HTTP/2 TCP-соединение** и мультиплексирует по нему все вызовы. L4 балансирует только момент установки TCP-соединения, поэтому старые клиенты продолжат слать 100% трафика на старые поды. Решение: L7-балансировка (Envoy/gRPC proxy), client-side LB или `MAX_CONNECTION_AGE`.
