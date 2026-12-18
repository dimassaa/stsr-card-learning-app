# Вопрос 5. Возможности интерфейсов Statement, PreparedStatement, CallableStatement. Назначение и методы

> **TL;DR.** `Statement` — статический SQL без параметров; `PreparedStatement` — предкомпилированный SQL с `?`-параметрами, защита от SQL-инъекций и повторное использование; `CallableStatement` — вызов хранимых процедур с параметрами IN/OUT/INOUT. Все три создаются из `Connection` и возвращают `ResultSet`/счётчик строк.

### Иерархия

```
Statement
  └── PreparedStatement
        └── CallableStatement
```

### Statement

Для статических SQL-запросов, собираемых вручную.

```java
Statement st = connection.createStatement();
ResultSet rs = st.executeQuery("SELECT * FROM developers");
int rows = st.executeUpdate("UPDATE developers SET salary = 3000 WHERE id = 1");
boolean hasResult = st.execute("SELECT * FROM developers");
```

| Метод | Назначение |
|---|---|
| `boolean execute(String sql)` | любой SQL; `true`, если есть `ResultSet` (DDL, динамический SQL) |
| `int executeUpdate(String sql)` | `INSERT/UPDATE/DELETE/DDL`; возвращает число затронутых строк |
| `ResultSet executeQuery(String sql)` | `SELECT`; возвращает набор строк |

**Минусы:** SQL-инъекции при конкатенации, нет предкомпиляции, неудобно для повторяющихся запросов.

### PreparedStatement

Наследует `Statement`. SQL с параметрами `?` компилируется/кэшируется драйвером, значения подставляются безопасно.

```java
String sql = "UPDATE developers SET salary = ? WHERE specialty = ?";
PreparedStatement ps = connection.prepareStatement(sql);
ps.setInt(1, 3000);
ps.setString(2, "Java");
int updated = ps.executeUpdate();
```

**Методы:** `setInt`, `setString`, `setDate`, `setNull`, `setObject`; `addBatch()` + `executeBatch()`; `clearParameters()`; `executeQuery()`, `executeUpdate()`, `execute()`.

**Преимущества:** защита от SQL-инъекций, производительность при повторном использовании, читаемость, работа с типами Java, batch-операции.

### CallableStatement

Наследует `PreparedStatement`. Предназначен для **хранимых процедур/функций**.

```java
CallableStatement cs = connection.prepareCall("{call getDeveloperName(?, ?)}");
cs.setInt(1, 1);                              // IN
cs.registerOutParameter(2, Types.VARCHAR);    // OUT
cs.execute();
String name = cs.getString(2);
```

**Типы параметров:**

- **IN** — входной, задаётся `setXxx()`;
- **OUT** — выходной, регистрируется `registerOutParameter()`, читается `getXxx()`;
- **INOUT** — входной и выходной одновременно.

**Методы:** `prepareCall`, `registerOutParameter`, `getXxx`, `execute`, плюс унаследованные `setXxx`.

**Важно:** `PreparedStatement` использует только IN-параметры; `CallableStatement` — все три типа. `ResultSet` и `Statement` нужно закрывать (try-with-resources), иначе утечка соединений.
