# Вопрос 43. Spring Data: интеграция и сравнение с Hibernate. CrudRepository и JpaRepository

> **TL;DR.** Spring Data JPA — абстракция над JPA, которая генерирует реализации репозиториев по интерфейсам: CRUD, пагинация, сортировка, запросы по именам методов, `@Query`. Hibernate — ORM-провайдер под JPA; Spring Data не заменяет его, а упрощает слой доступа. `CrudRepository` — базовый CRUD; `JpaRepository` добавляет JPA-специфичные операции (flush, batch delete, pagination).

### Spring Data JPA

**Что делает:**

- сканирует интерфейсы-репозитории и создаёт реализации;
- реализует CRUD без boilerplate;
- генерирует запросы из имён методов (`findByLastNameAndAgeGreaterThan`);
- поддерживает `@Query` (JPQL/native), пагинацию, сортировку;
- аудит (`@CreatedDate`, `@LastModifiedDate`), `Example`-запросы;
- интеграция с транзакциями Spring.

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
```

```java
public interface UserRepository extends JpaRepository<User, Long> {
    List<User> findByLastName(String lastName);
    Optional<User> findByEmailIgnoreCase(String email);
    Page<User> findByActiveTrue(Pageable pageable);

    @Query("select u from User u where u.age > :age")
    List<User> findOlderThan(@Param("age") int age);

    @Modifying
    @Query("update User u set u.active = false where u.lastLogin < :date")
    int deactivateInactive(@Param("date") LocalDate date);
}
```

### Spring Data vs Hibernate

| Критерий | Hibernate | Spring Data JPA |
|---|---|---|
| Роль | ORM-реализация JPA | абстракция над JPA |
| API | `Session`, `EntityManager`, HQL | интерфейсы репозиториев |
| CRUD | вручную/`Session` | автоматически |
| Запросы | HQL/Criteria/native | derived queries, `@Query`, Criteria |
| Конфигурация | `SessionFactory`, диалект | Boot autoconfig, `spring.jpa.*` |
| Когда | тонкий контроль, сложный ORM | стандартный слой данных |

**Связь:** Spring Data JPA использует Hibernate как провайдер (по умолчанию), но может работать с EclipseLink и др. This is not a replacement — это надстройка.

### CrudRepository

```java
public interface CrudRepository<T, ID> extends Repository<T, ID> {
    <S extends T> S save(S entity);
    <S extends T> Iterable<S> saveAll(Iterable<S> entities);
    Optional<T> findById(ID id);
    boolean existsById(ID id);
    Iterable<T> findAll();
    Iterable<T> findAllById(Iterable<ID> ids);
    long count();
    void deleteById(ID id);
    void delete(T entity);
    void deleteAllById(Iterable<? extends ID> ids);
    void deleteAll(Iterable<? extends T> entities);
    void deleteAll();
}
```

### JpaRepository

```java
public interface JpaRepository<T, ID> extends ListCrudRepository<T, ID>,
        ListPagingAndSortingRepository<T, ID>, QueryByExampleExecutor<T> {
    void flush();
    <S extends T> S saveAndFlush(S entity);
    <S extends T> List<S> saveAllAndFlush(Iterable<S> entities);
    void deleteAllInBatch(Iterable<T> entities);
    void deleteAllByIdInBatch(Iterable<ID> ids);
    void deleteAllInBatch();
    T getReferenceById(ID id); // ранее getOne
    List<T> findAll();
    List<T> findAll(Sort sort);
    Page<T> findAll(Pageable pageable);
    <S extends T> List<S> findAll(Example<S> example);
    long count();
}
```

**Разница:** `CrudRepository` — минимальный CRUD; `JpaRepository` — JPA-специфичные `flush`, batch-удаление, `getReferenceById`, пагинация/сортировка, `Example`. В современных версиях `ListCrudRepository` возвращает `List`, а не `Iterable`.

**Практика:** интерфейс репозитория — в domain/data слое; сервис — транзакции; не возвращать entity в API; для сложных выборок — `@Query`/DTO-проекции; `@Modifying` + `@Transactional` для update/delete.
