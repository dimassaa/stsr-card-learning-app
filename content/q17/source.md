# Вопрос 17. Применение EntityManager и SessionFactory при взаимодействии с источником данных

> **TL;DR.** `EntityManager` — интерфейс JPA для работы с persistence context: `persist`, `merge`, `remove`, `find`, `createQuery`, транзакции. `SessionFactory` — тяжёлая потокобезопасная фабрика Hibernate (аналог `EntityManagerFactory`), создаётся один раз на приложение/БД и порождает `Session` (аналог `EntityManager`). `Session` лёгкая, не потокобезопасная, живёт в рамках запроса/транзакции.

### EntityManager (JPA)

**Persistence context** — набор управляемых сущностей, в котором гарантируется уникальность объекта по идентификатору (identity map). Приложение работает через `EntityManager`.

```java
EntityManager em = emf.createEntityManager();
em.getTransaction().begin();

Developer d = new Developer();
d.setName("Ivan");
em.persist(d);              // transient -> managed

Developer found = em.find(Developer.class, 1L);
found.setSalary(3000);      // dirty checking, UPDATE при flush/commit

em.remove(found);           // managed -> removed
em.getTransaction().commit();
em.close();
```

| Метод | Назначение |
|---|---|
| `persist(entity)` | сохранить новую сущность |
| `merge(entity)` | обновить/влить detached-сущность |
| `remove(entity)` | удалить управляемую сущность |
| `find(Class, id)` | найти по PK (сразу) |
| `getReference(Class, id)` | прокси-ссылка (ленивая) |
| `createQuery(...)` | JPQL-запрос |
| `createNativeQuery(...)` | native SQL |
| `flush()` | синхронизировать с БД |
| `refresh(entity)` | перечитать из БД |
| `contains(entity)` | в persistence context? |
| `clear()` | очистить контекст |

**Типы:** container-managed (в Java EE/Spring — `@PersistenceContext`) и application-managed (`EntityManagerFactory.createEntityManager()`). `EntityManager` **не потокобезопасен**: один экземпляр на запрос/транзакцию.

### SessionFactory и Session (Hibernate)

- **SessionFactory** — тяжёлый, потокобезопасный, создаётся один раз при старте; хранит метаданные, кэш 2-го уровня, настройки подключения. Аналог `EntityManagerFactory`.
- **Session** — лёгкая, не потокобезопасная, обёртка над JDBC-соединением и persistence context; создаётся на единицу работы. Аналог `EntityManager`.
- **Configuration** — читает `hibernate.cfg.xml`/аннотации, строит `SessionFactory`.

```java
Configuration cfg = new Configuration().configure();
SessionFactory factory = cfg.buildSessionFactory(); // один раз
try (Session session = factory.openSession()) {
    Transaction tx = session.beginTransaction();
    session.persist(developer);
    tx.commit();
}
```

### Соответствие понятий

| JPA | Hibernate |
|---|---|
| `EntityManagerFactory` | `SessionFactory` |
| `EntityManager` | `Session` |
| `PersistenceContext` | `Session` + persistence context |
| `EntityTransaction` | `Transaction` |
| JPQL | HQL (надмножество JPQL) |

**Практика:** фабрику/`EntityManagerFactory` держат singleton (Spring создаёт bean), а `EntityManager`/`Session` получают на время запроса; закрывать в `finally`/try-with-resources.
