# Вопрос 18. Транзакции и управление состоянием объекта персистенции. POJO и преобразование в Entity

> **TL;DR.** В JPA сущность проходит состояния: transient (new) → managed (persistent) → detached → removed. Переходы выполняются `persist`, `find`, `merge`, `remove`, `detach`, `clear`. Транзакция — единица работы: `begin/commit/rollback`, декларативно `@Transactional`. POJO превращается в Entity аннотациями `@Entity`, `@Table`, `@Id`, `@Column`.

### Состояния сущности

| Состояние | Признак | Переходы |
|---|---|---|
| **Transient / New** | объект создан `new`, не связан с БД | `persist()` → managed |
| **Managed / Persistent** | находится в persistence context, изменения отслеживаются | `remove()` → removed; `detach()`/`clear()`/закрытие EM → detached |
| **Detached** | есть ID, но не управляется контекстом | `merge()` → managed |
| **Removed** | помечен на удаление | `flush()`/commit → удалён из БД |

**Dirty checking:** Hibernate сравнивает состояние managed-объекта со снимком и при `flush()`/commit генерирует `UPDATE`. **Flush** — синхронизация контекста с БД (не commit).

```java
Developer d = new Developer();          // transient
em.persist(d);                          // managed
d.setSalary(3000);                      // dirty, UPDATE при flush
em.detach(d);                           // detached
Developer merged = em.merge(d);         // снова managed
em.remove(merged);                      // removed
```

### Транзакции

**ACID:** Atomicity, Consistency, Isolation, Durability.

**Программное управление:**

```java
EntityTransaction tx = em.getTransaction();
try {
    tx.begin();
    em.persist(d);
    tx.commit();
} catch (RuntimeException e) {
    if (tx.isActive()) tx.rollback();
    throw e;
}
```

**Декларативное (Spring):**

```java
@Service
public class DeveloperService {
    @Transactional
    public void hire(Developer d) {
        repository.save(d);
        // commit при успехе, rollback при RuntimeException
    }
}
```

`@Transactional` работает через прокси: на public-методах; вызов изнутри того же класса не перехватывается. Настройки: `readOnly`, `propagation`, `isolation`, `rollbackFor`, `timeout`.

**Блокировки:** оптимистическая (`@Version`) — проверка версии при обновлении; пессимистическая (`LockModeType.PESSIMISTIC_WRITE`) — блокировка строки.

### POJO → Entity

**POJO** — обычный Java-класс без наследования от фреймворковых классов: приватные поля, геттеры/сеттеры, конструктор по умолчанию, без бизнес-логики.

**Требования к Entity:**

- `@Entity`, класс не `final` (проксирование);
- публичный/защищённый конструктор без аргументов;
- поля приватные, не `final`;
- `@Id` — первичный ключ;
- `@Table`, `@Column` — при необходимости;
- корректные `equals`/`hashCode` (по бизнес-ключу или ID);
- желательно `implements Serializable` (для detached/передачи).

```java
@Entity
@Table(name = "developers")
public class Developer {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "first_name", nullable = false, length = 50)
    private String firstName;

    private String specialty;
    private int salary;

    public Developer() {}
    // геттеры/сеттеры
}
```
