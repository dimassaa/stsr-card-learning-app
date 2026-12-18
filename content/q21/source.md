# Вопрос 21. Стратегии загрузки данных и примеры. Каскадные операции (CascadeType): PERSIST, MERGE, REMOVE, ALL

> **TL;DR.** `FetchType.EAGER` загружает связь сразу, `LAZY` — по первому обращению через прокси. По умолчанию `@ManyToOne`/`@OneToOne` — EAGER, коллекции `@OneToMany`/`@ManyToMany` — LAZY. Каскады (`PERSIST`, `MERGE`, `REMOVE`, `REFRESH`, `DETACH`, `ALL`) распространяют операцию с родителя на связанные сущности; `orphanRemoval` удаляет «осиротевшие» дочерние записи.

### FetchType

| Стратегия | Поведение | Плюсы | Минусы |
|---|---|---|---|
| **EAGER** | связь загружается вместе с родителем | данные сразу доступны | лишние запросы/данные, N+1, декартово произведение |
| **LAZY** | прокси/коллекция, загрузка при обращении | экономия памяти и запросов | `LazyInitializationException` вне сессии, неожиданные запросы |

**Значения по умолчанию JPA:**

- `@ManyToOne`, `@OneToOne` — **EAGER**;
- `@OneToMany`, `@ManyToMany` — **LAZY**.

```java
@ManyToOne(fetch = FetchType.LAZY)
@JoinColumn(name = "author_id")
private Author author;

@OneToMany(mappedBy = "author", fetch = FetchType.LAZY)
private List<Book> books;
```

### Проблема N+1

Запрос 1: получить N авторов. Затем для каждого автора — отдельный запрос книг → N+1 запросов. Решения:

- `JOIN FETCH` в JPQL:

```java
@Query("select a from Author a join fetch a.books where a.id = :id")
Author findWithBooks(@Param("id") Long id);
```

- `@EntityGraph(attributePaths = "books")`;
- `@BatchSize(size = 20)` / `hibernate.default_batch_fetch_size`;
- DTO-проекции для read-only сценариев;
- отключить `EAGER` на коллекциях.

**LazyInitializationException** возникает при обращении к LAZY-связи после закрытия `EntityManager`/`Session`. Решения: загрузить внутри транзакции, `JOIN FETCH`, DTO, `OpenEntityManagerInView` (осторожно).

### CascadeType

Каскад означает: операция, применённая к родителю, применяется и к связанным сущностям.

| Тип | Что каскадирует |
|---|---|
| `PERSIST` | `persist()` родителя → `persist()` детей |
| `MERGE` | `merge()` родителя → `merge()` детей |
| `REMOVE` | `remove()` родителя → `remove()` детей |
| `REFRESH` | `refresh()` родителя → `refresh()` детей |
| `DETACH` | `detach()` родителя → `detach()` детей |
| `ALL` | все перечисленные |

```java
@OneToMany(mappedBy = "author",
           cascade = CascadeType.ALL,
           orphanRemoval = true)
private List<Book> books = new ArrayList<>();
```

**`orphanRemoval = true`** удаляет дочернюю сущность, если её убрали из коллекции (в отличие от `CascadeType.REMOVE`, который срабатывает при удалении родителя).

**Когда какой каскад:**

- `PERSIST`/`MERGE` — для композиции «родитель владеет детьми»;
- `REMOVE` — только для слабых сущностей, которые не используются отдельно;
- `ALL` — для агрегатов, где дети не живут без родителя;
- **не ставить** `REMOVE`/`ALL` на `@ManyToMany` и на связи с независимыми сущностями (риск массового удаления).

**Пример:**

```java
Author author = new Author("Ivan");
Book b1 = new Book("Java");
Book b2 = new Book("SQL");
author.addBook(b1);
author.addBook(b2);
em.persist(author); // благодаря PERSIST сохранятся и книги
```
