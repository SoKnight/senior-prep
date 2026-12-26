# Влад (Senior)

пыт: 6 лет 3 месяца

ISTRA

Senior Java Backend Developer

Опыт работы: 05.2023 — настоящее время (3 года 2 месяца)

#### Проект

Финтех-платформа подбора микрозаймов, агрегирующая предложения различных МФО и формирующая персонализированную витрину офферов. Система обеспечивает маршрутизацию кредитных заявок, отправку уведомлений, асинхронную обработку бизнес-событий и сбор аналитики по эффективности партнёров и рекламных каналов.

Agile команда: 4 backend-разработчика, 2 frontend-разработчика, QA, DevOps, системный аналитик и Product Owner.

#### Достижения

- Спроектировал и разработал отказоустойчивые Event-Driven интеграции с МФО через Apache Kafka и REST API. Применил Transactional Outbox, идемпотентные consumers, Retry, Circuit Breaker и DLQ. Обеспечил at-least-once delivery без потери сообщений и повторной обработки кредитных заявок.

- В рамках архитектурного проектирования микросервисной системы декомпозировал монолитную модель данных PostgreSQL по принципам DDD и Database per Service, снизив связанность сервисов и ускорив поставку изменений в production на 20%.

- Спроектировал высоконагруженный аналитический backend-контур на ClickHouse для обработки миллионов событий в реальном времени, сократив построение ресурсоёмких отчётов с 30–40 до 1–2 секунд.

- Спроектировал и провёл zero-downtime миграцию более 200 ГБ данных из PostgreSQL в S3-совместимое хранилище MinIO по паттерну Strangler Fig. Выделил файловый микросервис и применил Bulkhead и Graceful Degradation, снизив нагрузку на PostgreSQL на 30%.

- Автоматизировал unit-, integration- и component-тестирование микросервисов с использованием JUnit 5, Mockito, WireMock и Testcontainers. Интегрировал тесты в GitLab CI/CD и сборки Maven/Gradle, сократив регрессионное тестирование с 8 до 3 часов.

- Разработал Event-Driven платформу A/B-тестирования на Java, Spring Boot и Apache Kafka с использованием Feature Flags, сократив цикл проверки продуктовых гипотез с 2 дней до 40 минут и увеличив конверсию на 15%.

- Спроектировал распределённое кэширование и CQRS read model на Redis для витрины персонализированных предложений. Реализовал TTL, инвалидацию кэша и защиту от cache stampede, снизив нагрузку на PostgreSQL и latency формирования витрины при пиковых запросах.

#### Стек

Java 17/21, Spring Framework, Spring Boot, Spring Cloud, Spring Data JPA, Hibernate, PostgreSQL, Apache Kafka, ClickHouse, Redis, MinIO/S3, REST API, OpenAPI/Swagger, Docker, Kubernetes, Maven/Gradle, GitLab CI/CD, JUnit 5/Mockito/WireMock/Testcontainers.

## Сбер

**Java Backend Developer**

Опыт работы: **03.2020 — 04.2023 (3 года 1 месяц)**

#### Проект

Высоконагруженная банковская Enterprise-платформа автоматизации финансовых и операционных процессов. Система выполняла регламентные расчёты, формировала аналитическую отчётность, обрабатывала бизнес-события в реальном времени и асинхронные ресурсоёмкие задачи, а также интегрировалась со смежными системами банка.

Команда: Team Lead, 7 backend-разработчиков, QA-инженер, системный аналитик, DevOps и Product Owner.

#### Достижения

- Провёл system design и декомпозицию высоконагруженного банковского монолита на микросервисы по DDD с выделением Bounded Contexts. Стандартизировал REST/gRPC API и OpenAPI/Swagger-контракты, снизив количество интеграционных дефектов на 25%.

- Разработал и оркестрировал в Camunda Event-Driven процессы финансовых расчётов и отчётности на Apache Kafka и RabbitMQ. Реализовал управление состояниями, таймауты, Retry, компенсационные операции, идемпотентность, DLQ и Circuit Breaker, обеспечив пиковую нагрузку без потери событий и повторного выполнения финансовых операций.

- Снизил p95 latency критичных банковских операций с 480 до 230 мс за счёт перевода интеграционных вызовов на Spring WebFlux и оптимизации работы с PostgreSQL и Oracle через Hibernate/JPA. Устранил проблему N+1 с помощью fetch join и EntityGraph, добавил индексы и оптимизировал сложные SQL-запросы.

- Увеличил throughput обработки событий Apache Kafka в 3 раза за счёт batch processing, настройки consumer concurrency и многопоточной обработки на Java Core с использованием ExecutorService и CompletableFuture.

- В рамках сопровождения микросервисов в production внедрил observability и мониторинг на базе OpenTelemetry, Prometheus, Grafana и ELK: метрики, централизованное логирование, distributed tracing и Correlation ID. Сократил MTTR production-инцидентов с нескольких часов до 30 минут.

- Мигрировал часть критичных банковских микросервисов с Java/Spring Boot на Kotlin и Micronaut. Провёл профилирование JVM, анализ GC-логов и настройку heap/GC-параметров, снизив потребление RAM на 40% и ускорив cold start в три раза.

- Внедрил централизованную аутентификацию и ролевую авторизацию микросервисов на базе Keycloak, Spring Security, OAuth 2.0 и OpenID Connect. Настроил RBAC, JWT validation и service-to-service authentication для внутренних REST API.

#### Стек

Java 11, Kotlin, Spring Framework, Spring Boot, Spring WebFlux, Spring Security, Micronaut, PostgreSQL/Liquibase, Hibernate/JPA, Apache Kafka, RabbitMQ, REST API, gRPC, OpenAPI/Swagger, Keycloak/OAuth 2.0/OIDC, Docker/Kubernetes, OpenTelemetry/Prometheus/Grafana/ELK, JVM Profiling/GC Tuning.

О себе:

Senior Java Backend Developer с 6+ годами опыта разработки высоконагруженных распределённых систем в FinTech и Enterprise.  Пишу unit-, integration- и component-тесты на JUnit 5, Mockito, WireMock и Testcontainers. Настраиваю observability через OpenTelemetry, Prometheus, Grafana и ELK. Участвую в архитектурных ревью, code review, production support, разборе инцидентов и менторстве; работаю по Agile/Scrum с использованием Jira и Confluence.

Ключевые навыки в резюме:

Java, Kotlin, Java Core, Spring Framework, Spring Boot, Spring Data JPA, Spring Security, Hibernate, PostgreSQL, SQL, Apache Kafka, RabbitMQ, Redis, ClickHouse, REST API, gRPC, OpenAPI/Swagger, Microservices, Distributed Systems, Highload, Event-Driven Architecture, System Design, Java Concurrency, Docker, Kubernetes, Git, Maven/Gradle, CI/CD, JUnit 5, Code Review

Контакты:

- Telegram:

- Телефон:

- Email:

Образование

Высшее техническое образование — бакалавриат, 2018

МИРЭА — Российский технологический университет, Москва

Институт искусственного интеллекта

Направление: «Прикладная математика и информатика»

Дополнительное образование

Английский язык — B2, Upper-Intermediate.
