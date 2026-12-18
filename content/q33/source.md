# Вопрос 33. Spring: назначение и интеграция. ApplicationContext и его роль. Понятие бина и пример объявления

> **TL;DR.** Spring — IoC/DI-фреймворк и экосистема для Java: ядро, MVC, Data, Security, Boot. `ApplicationContext` — IoC-контейнер, хранилище бинов, управляет их созданием, связыванием и жизненным циклом. **Bean** — объект, созданный и управляемый Spring. Объявление: `@Component`/`@Service`/`@Repository`/`@Controller` или `@Bean` в `@Configuration`.

### Spring: назначение

- **IoC/DI** — контейнер создаёт объекты и внедряет зависимости.
- **Модульность:** Spring Core, MVC, Data JPA, Security, Transaction, AOP, Test, Boot.
- **Интеграция:** JDBC/JPA, JMS, Kafka, REST, Security, кэш, планировщик.
- **Упрощение enterprise-кода:** меньше boilerplate, декларативные транзакции, конфигурация.
- **Тестируемость:** подмена зависимостей, `@SpringBootTest`, mock.

### ApplicationContext

**ApplicationContext** — центральный интерфейс IoC-контейнера (расширяет `BeanFactory`). Что делает:

- читает конфигурацию (аннотации, XML, Java-конфиг);
- создаёт и регистрирует бины;
- внедряет зависимости;
- управляет scope и жизненным циклом;
- публикует события (`ApplicationEventPublisher`);
- даёт доступ к ресурсам, Environment, MessageSource;
- создаёт AOP-прокси (транзакции, безопасность).

**Реализации:** `AnnotationConfigApplicationContext`, `ClassPathXmlApplicationContext`, `GenericApplicationContext`, в Boot — `AnnotationConfigServletWebServerApplicationContext` (или reactive).

```java
ApplicationContext ctx =
    new AnnotationConfigApplicationContext(AppConfig.class);
UserService service = ctx.getBean(UserService.class);
```

**BeanFactory vs ApplicationContext:** `BeanFactory` — ленивая инициализация, минимум возможностей; `ApplicationContext` — eager-инициализация singleton-бинов, события, i18n, AOP, интеграция.

### Bean

**Spring Bean** — объект, который создан, собран и управляется контейнером (а не через `new` в бизнес-коде).

**Способы объявления:**

```java
@Component
public class UserService {
    private final UserRepository repository;
    public UserService(UserRepository repository) {
        this.repository = repository;
    }
}
```

```java
@Configuration
public class AppConfig {
    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    public UserService userService(UserRepository repo) {
        return new UserService(repo);
    }
}
```

**Стереотипы:** `@Component` — общий; `@Service` — бизнес-логика; `@Repository` — доступ к данным (+ трансляция исключений); `@Controller`/`@RestController` — web.

**Имя бина:** по умолчанию — имя класса с маленькой буквы (`userService`); можно задать (`@Component("svc")`, `@Bean("clock")`).

**Получение:** инъекция в конструктор/поле/сеттер, `ApplicationContext.getBean`, `@Qualifier` при неоднозначности.
