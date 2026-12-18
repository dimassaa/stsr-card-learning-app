# Вопрос 20. Типы связей и владелец связи (mappedBy). @OneToOne, @OneToMany, @ManyToOne, @ManyToMany. Промежуточная таблица

> **TL;DR.** В JPA связь имеет **владельца** — сторону, которая управляет внешним ключом/промежуточной таблицей. На обратной стороне указывают `mappedBy`. `@ManyToOne` — FK на стороне «многие»; `@OneToMany` — обратная сторона с `mappedBy`; `@OneToOne` — FK на одной стороне; `@ManyToMany` — промежуточная таблица `@JoinTable`.

### Владелец связи

- **Owning side** — сторона, которая определяет, как связь хранится в БД: содержит `@JoinColumn` (FK) или `@JoinTable`.
- **Inverse side** — сторона с `mappedBy = "имяПоляНаВладельце"`; только читает связь, не обновляет FK.
- Двунаправленная связь должна синхронизироваться в коде (добавлять в обе коллекции).

### @ManyToOne (владелец)

```java
@Entity
class Book {
    @Id private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id", nullable = false)
    private Author author;
}
```

В таблице `book` появляется колонка `author_id` — внешний ключ.

### @OneToMany (обратная сторона)

```java
@Entity
class Author {
    @Id private Long id;

    @OneToMany(mappedBy = "author", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Book> books = new ArrayList<>();
}
```

`mappedBy = "author"` означает: FK хранится в `Book.author`, эта сторона не владеет. Без `mappedBy` Hibernate создаст **третью таблицу** для односторонней `@OneToMany`.

### @OneToOne

```java
@Entity
class Author {
    @Id private Long id;

    @OneToOne
    @JoinColumn(name = "book_id", unique = true)
    private Book book; // владелец
}

@Entity
class Book {
    @Id private Long id;

    @OneToOne(mappedBy = "book")
    private Author author; // обратная сторона
}
```

FK `book_id` в `author`, уникальный индекс. Обратная сторона — `mappedBy`.

### @ManyToMany

```java
@Entity
class Author {
    @Id private Long id;

    @ManyToMany
    @JoinTable(
        name = "author_book",
        joinColumns = @JoinColumn(name = "author_id"),
        inverseJoinColumns = @JoinColumn(name = "book_id")
    )
    private Set<Book> books = new HashSet<>(); // владелец
}

@Entity
class Book {
    @Id private Long id;

    @ManyToMany(mappedBy = "books")
    private Set<Author> authors = new HashSet<>(); // обратная сторона
}
```

Создаётся промежуточная таблица `author_book(author_id, book_id)` с составным PK/FK. Владелец — `Author`; `Book` только читает.

### Сводная таблица

| Связь | Где FK | Аннотации |
|---|---|---|
| `@ManyToOne` | таблица «многие» | `@JoinColumn` |
| `@OneToMany` | таблица «многие» | `mappedBy` на «одной» стороне |
| `@OneToOne` | одна из таблиц | `@JoinColumn` + `unique`, `mappedBy` на обратной |
| `@ManyToMany` | промежуточная таблица | `@JoinTable` у владельца, `mappedBy` у обратной |

**Типичные ошибки:** забыть `mappedBy` → лишняя таблица/колонка; обновлять только inverse-сторону → FK не меняется; `CascadeType.REMOVE` на `@ManyToMany` → удаление связанных сущностей; `EAGER` на коллекциях → N+1/декартово произведение.
