# Вопрос 22. Hibernate как реализация ORM в JPA. Компоненты Hibernate. Запросы на HQL

> **TL;DR.** Hibernate — самая популярная реализация JPA (ORM для Java). Ключевые компоненты: `Configuration`, `SessionFactory`, `Session`, `Transaction`, `Query`, `Criteria`, кэш, `ConnectionProvider`. HQL — объектно-ориентированный язык запросов: работает с именами сущностей и полей, а не таблиц/колонок; поддерживает параметры, join fetch, агрегаты, update/delete.

### Hibernate и JPA

- **JPA** — спецификация (что должно быть).
- **Hibernate** — реализация (как это работает) + собственные возможности (HQL, `Session`, `Criteria`, кэш, `@BatchSize`, фильтры).
- Hibernate может работать напрямую (native API) или как провайдер JPA (`EntityManager`).

### Компоненты Hibernate

| Компонент | Назначение |
|---|---|
| `Configuration` | читает `hibernate.cfg.xml`, аннотации, настройки; строит `SessionFactory` |
| `SessionFactory` | тяжёлая потокобезопасная фабрика; одна на БД/приложение; кэш 2-го уровня |
| `Session` | единица работы: CRUD, кэш 1-го уровня, транзакция; не потокобезопасна |
| `Transaction` | управление транзакцией (`begin`, `commit`, `rollback`) |
| `Query` / `TypedQuery` | выполнение HQL/JPQL, параметры, пагинация |
| `Criteria` | программное построение запросов |
| `ConnectionProvider` | выдача JDBC-соединений (пул) |
| `TransactionFactory` | создание транзакций (JDBC/JTA) |
| `Dialect` | особенности конкретной СУБД |
| Кэш | 1-й уровень (Session), 2-й уровень, query cache |

### HQL

**HQL** похож на SQL, но оперирует сущностями и их полями:

```java
String hql = "from Developer d where d.salary > :min order by d.name";
List<Developer> list = session.createQuery(hql, Developer.class)
    .setParameter("min", 2000)
    .setFirstResult(0)
    .setMaxResults(10)
    .list();
```

**Примеры:**

```java
// выборка полей (проекция)
List<Object[]> rows = session.createQuery(
    "select d.name, d.salary from Developer d", Object.class).list();

// join fetch — решает N+1
List<Author> authors = session.createQuery(
    "select distinct a from Author a join fetch a.books", Author.class).list();

// агрегаты
Long count = session.createQuery(
    "select count(d) from Developer d", Long.class).getSingleResult();

// update/delete (bulk)
int updated = session.createQuery(
    "update Developer d set d.salary = d.salary * 1.1 where d.specialty = :s")
    .setParameter("s", "Java")
    .executeUpdate();
```

**Именованные параметры** (`:name`) безопаснее конкатенации; **позиционные** (`?1`) тоже поддерживаются. Для пагинации — `setFirstResult`/`setMaxResults`.

**HQL vs SQL:** HQL — имена классов/полей, автоматический join по связям, переносимость; SQL — имена таблиц/колонок, полный контроль, native-запросы через `createNativeQuery`.

**HQL vs JPQL:** JPQL — стандарт JPA; HQL — расширение Hibernate (дополнительные функции, `insert ... select`, `@BatchSize` и т.п.). В JPA-коде предпочитают JPQL.
