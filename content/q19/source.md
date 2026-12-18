# Вопрос 19. Требования к Entity-классу и маппинг первичных ключей. Стратегии генерации PK

> **TL;DR.** Entity — класс с `@Entity`, конструктором без аргументов, приватными не-final полями, `@Id` и корректными `equals/hashCode`. PK бывает естественным или суррогатным; стратегии генерации: `AUTO`, `IDENTITY`, `SEQUENCE`, `TABLE`, `UUID`. Выбор влияет на производительность, переносимость и поведение вставок.

### Обязательные требования к Entity

1. Аннотация `@Entity` (или `<entity>` в XML).
2. **Конструктор без аргументов** (public/protected) — Hibernate создаёт прокси/экземпляры.
3. Класс **не final**, методы не final (для прокси).
4. Поля **private**, не final; доступ через геттеры/сеттеры (или field access).
5. **Первичный ключ** `@Id`.
6. `equals()`/`hashCode()` — стабильные, по бизнес-ключу или ID; не включать изменяемые поля.
7. Не хранить тяжёлую бизнес-логику; entity — модель данных.
8. `Serializable` — желательно для detached/сетевой передачи.
9. Явно указывать `@Table`/`@Column`, если имена отличаются от соглашений.
10. Для связей — владелец связи и `mappedBy` (см. вопрос 20).

### Первичный ключ

- **Суррогатный** — генерируемое число/UUID, не имеет бизнес-смысла (предпочтительно).
- **Естественный** — реальное уникальное поле (email, ISBN, ИНН); риск изменения.
- **Составной** — `@IdClass` или `@EmbeddedId`.

```java
@Id
@GeneratedValue(strategy = GenerationType.IDENTITY)
private Long id;
```

### Стратегии генерации

| Стратегия | Как работает | Плюсы | Минусы |
|---|---|---|---|
| `AUTO` | провайдер выбирает по диалекту | переносимость | непредсказуемость, «явное лучше неявного» |
| `IDENTITY` | `AUTO_INCREMENT`/`IDENTITY` колонка | простота, часто в MySQL | вставка требует round-trip; плохо для batch |
| `SEQUENCE` | значение из sequence | эффективно, кэширование, batch | нужна поддержка sequence (Oracle/PostgreSQL) |
| `TABLE` | отдельная таблица-счётчик | переносимость | медленно, транзакция + lock |
| `UUID` | генерируется приложением/БД | глобальная уникальность, распределённость | размер, неупорядоченность (индексы) |

**Оптимизаторы sequence:** `none`, `pooled`, `pooled-lo`, `hilo`. `pooled`/`hilo` уменьшают число обращений к БД, выделяя диапазон ID заранее (`allocationSize`). `hilo` считается устаревшим.

```java
@Id
@GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "dev_seq")
@SequenceGenerator(name = "dev_seq", sequenceName = "developer_seq", allocationSize = 50)
private Long id;
```

**Составной ключ:**

```java
@Embeddable
class DeveloperId implements Serializable {
    private Long companyId;
    private Long employeeId;
    // equals/hashCode
}

@Entity
class Developer {
    @EmbeddedId
    private DeveloperId id;
}
```

**Зачем стратегии:** PK должен быть уникальным, стабильным и генерироваться без гонок; стратегия влияет на batch-вставки, переносимость между СУБД и распределённые системы.
