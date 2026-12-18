# Вопрос 35. Назначение и цели IoC в Spring. Реализация Dependency Injection

> **TL;DR.** IoC (Inversion of Control) — управление созданием объектов и их зависимостями передаётся контейнеру, а не коду приложения. DI (Dependency Injection) — конкретная реализация IoC: контейнер внедряет зависимости через конструктор, сеттер или поле. Цели: слабая связанность, тестируемость, конфигурируемость, единый жизненный цикл.

### IoC

**IoC** — инверсия управления: код не вызывает `new` для зависимостей и не управляет их жизненным циклом; это делает контейнер. «Не вызывайте нас — мы вызовем вас» (Hollywood Principle).

**Без IoC:**

```java
public class UserService {
    private final UserRepository repository = new JdbcUserRepository();
}
```

Проблемы: жёсткая связь, нельзя подменить реализацию, сложно тестировать, дублирование создания.

**С IoC:**

```java
@Service
public class UserService {
    private final UserRepository repository;
    public UserService(UserRepository repository) {
        this.repository = repository;
    }
}
```

### Dependency Injection

**DI** — способ передать зависимости извне.

| Тип | Пример | Плюсы | Минусы |
|---|---|---|---|
| **Конструктор** | `public UserService(UserRepository r)` | иммутабельность, обязательность, тестируемость | много параметров |
| **Сеттер** | `@Autowired setRepository(...)` | опциональность, изменение | объект может быть невалиден |
| **Поле** | `@Autowired private UserRepository r` | кратко | скрытые зависимости, сложнее тестировать, ломает инкапсуляцию |

**Рекомендация:** конструкторная инъекция; поля — только для тестов/простых случаев.

**Аннотации:**

```java
@Service
public class OrderService {
    private final PaymentService payment;
    private final NotificationService notifier;

    public OrderService(PaymentService payment,
                        @Qualifier("emailNotifier") NotificationService notifier) {
        this.payment = payment;
        this.notifier = notifier;
    }
}
```

- `@Autowired` — внедрение по типу (в Spring 4.3+ для единственного конструктора не обязателен);
- `@Qualifier("name")` — выбор бина по имени;
- `@Primary` — приоритетный кандидат;
- `@Resource` — по имени (JSR-250);
- `@Value` — значения из properties.

### Цели IoC/DI

- **Слабая связанность** (loose coupling) — зависимости через интерфейсы.
- **Тестируемость** — подмена mock/stub.
- **Гибкость конфигурации** — разные реализации в разных профилях.
- **Управление жизненным циклом** — singleton, lazy, destroy.
- **Сквозные функции** — AOP, транзакции, security без изменения бизнес-кода.
- **Единый стиль** — зависимости явные, а не спрятанные в `new`.

**Ограничения:** «магия» контейнера, сложность отладки, циклические зависимости, необходимость понимать прокси.
