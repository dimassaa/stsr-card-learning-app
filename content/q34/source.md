# Вопрос 34. Spring Core и базовые механизмы фреймворка

> **TL;DR.** Spring Core — ядро фреймворка: IoC-контейнер, DI, жизненный цикл и scope бинов, конфигурация, события, ресурсы, SpEL, AOP, транзакции. Модули `spring-core`, `spring-beans`, `spring-context`, `spring-expression`, `spring-aop`, `spring-tx`. Всё остальное (MVC, Data, Security) строится поверх Core.

### Что входит в Spring Core

| Модуль | Назначение |
|---|---|
| `spring-core` | утилиты, `Resource`, базовая инфраструктура |
| `spring-beans` | `BeanFactory`, описание и создание бинов |
| `spring-context` | `ApplicationContext`, события, i18n, аннотации |
| `spring-expression` | SpEL — язык выражений |
| `spring-aop` | аспектно-ориентированное программирование, прокси |
| `spring-tx` | абстракция транзакций |
| `spring-jdbc`/`spring-orm` | интеграция с БД (не ядро, но рядом) |

### Базовые механизмы

1. **IoC-контейнер** — создаёт и связывает объекты.
2. **DI** — конструктор/сеттер/поле, `@Autowired`.
3. **Component scanning** — поиск `@Component` и стереотипов в пакете.
4. **Java-конфигурация** — `@Configuration` + `@Bean`.
5. **Жизненный цикл** — `@PostConstruct`, `@PreDestroy`, `InitializingBean`, `DisposableBean`, `BeanPostProcessor`.
6. **Scope** — singleton, prototype, request, session, application, websocket.
7. **События** — `ApplicationEventPublisher`, `@EventListener`.
8. **AOP** — аспекты, `@Aspect`, `@Around`, прокси (JDK dynamic/CGLIB).
9. **Транзакции** — `@Transactional`, `PlatformTransactionManager`.
10. **Resource/Environment** — файлы, classpath, properties, profiles.
11. **SpEL** — `@Value("#{...}")`, динамические выражения.
12. **Валидация и data binding** — `Validator`, `@Valid`.

### Пример Java-конфигурации

```java
@Configuration
@ComponentScan("by.bsuir")
@EnableTransactionManagement
public class AppConfig {
    @Bean
    public DataSource dataSource() {
        return DataSourceBuilder.create()
            .url("jdbc:postgresql://localhost:5432/demo")
            .username("postgres")
            .password("postgres")
            .build();
    }

    @Bean
    public PlatformTransactionManager txManager(DataSource ds) {
        return new DataSourceTransactionManager(ds);
    }
}
```

### AOP и прокси

Spring создаёт **прокси** вокруг бина, чтобы добавить сквозную логику (транзакции, безопасность, логирование, кэш). Поэтому:

- `@Transactional` работает на public-методах;
- вызов метода изнутри того же класса не проходит через прокси;
- `@Async` — аналогично;
- для self-invocation можно вынести метод в другой бин или использовать `AopContext.currentProxy()` (не рекомендуется).

**Spring Core vs Spring Boot:** Core — библиотека/контейнер; Boot — автоконфигурация, стартеры, embedded-сервер и запуск «из коробки».
