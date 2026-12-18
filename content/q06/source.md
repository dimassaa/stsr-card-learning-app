# Вопрос 6. Цель и возможности управления персистентностью. Назначение и способы управления транзакциями в JDBC

> **TL;DR.** Управление персистентностью обеспечивает согласованное сохранение объектов и их состояние между БД и приложением: идентичность, кэш, ленивую загрузку, каскады, транзакции. В JDBC по умолчанию включён autocommit; для группы операций его отключают (`setAutoCommit(false)`), затем вызывают `commit()` или `rollback()`; точки сохранения задаются `setSavepoint()`.

### Цель управления персистентностью

- Сохранять состояние объектов между запусками приложения.
- Поддерживать **идентичность** (один объект ↔ одна строка).
- Обеспечивать **согласованность** при параллельном доступе.
- Скрывать детали SQL/БД за API (ORM).
- Управлять **жизненным циклом** объектов: transient → persistent → detached → removed.
- Кэшировать, откладывать запись (dirty checking, flush), лениво загружать связи.
- Управлять **транзакциями** и откатами.

### Транзакции в JDBC

**Транзакция** — логическая единица работы: либо все операции применяются, либо ни одна (ACID: Atomicity, Consistency, Isolation, Durability).

По умолчанию `Connection` работает в **autocommit**: каждый SQL фиксируется сразу. Для транзакции:

```java
Connection connection = DriverManager.getConnection(url, user, password);
try {
    connection.setAutoCommit(false);

    try (PreparedStatement ps = connection.prepareStatement(
            "UPDATE accounts SET balance = balance - ? WHERE id = ?")) {
        ps.setBigDecimal(1, amount);
        ps.setLong(2, fromId);
        ps.executeUpdate();
    }

    try (PreparedStatement ps = connection.prepareStatement(
            "UPDATE accounts SET balance = balance + ? WHERE id = ?")) {
        ps.setBigDecimal(1, amount);
        ps.setLong(2, toId);
        ps.executeUpdate();
    }

    connection.commit();
} catch (SQLException e) {
    connection.rollback();
    throw e;
} finally {
    connection.setAutoCommit(true);
    connection.close();
}
```

**Точки сохранения (savepoints):**

```java
Savepoint sp = connection.setSavepoint("beforeInsert");
try {
    // несколько операций
} catch (SQLException e) {
    connection.rollback(sp); // откат только части транзакции
}
```

**Уровни изоляции:** `READ_UNCOMMITTED`, `READ_COMMITTED`, `REPEATABLE_READ`, `SERIALIZABLE`; устанавливаются `setTransactionIsolation()`. Более высокий уровень — меньше аномалий, но больше блокировок.

**Распределённые транзакции:** JTA + XA-ресурсы (в Java EE); в Spring — `JtaTransactionManager`.

**Важно:** соединения нужно брать из пула (DataSource), а не открывать на каждый запрос; транзакция должна быть как можно короче.
