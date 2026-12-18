# Вопрос 8. JSON: назначение, форматы, специфика применения. Пример маршаллинга на основе Gson

> **TL;DR.** JSON — текстовый формат обмена данными на основе JavaScript-объектов: объекты, массивы, строки, числа, boolean, null. Он компактен и удобен для REST/API. Gson (Google) сериализует/десериализует Java-объекты через reflection: `toJson()` и `fromJson()`, настройка через `GsonBuilder`.

### Формат JSON

```json
{
  "id": 1,
  "name": "Ivan",
  "active": true,
  "salary": 2500.50,
  "skills": ["Java", "SQL"],
  "address": { "city": "Minsk", "zip": "220000" },
  "middleName": null
}
```

**Типы:** object (`{}`), array (`[]`), string (`""`), number, boolean, null. **Правила:** ключи — строки в двойных кавычках; комментариев нет; запятая после последнего элемента запрещена; кодировка обычно UTF-8; MIME-тип `application/json`.

**Применение:** REST-API, AJAX, конфигурации, обмен между сервисами, хранение документов в NoSQL, логи. **Сильные стороны:** компактность, читаемость, нативность для JS, широкая поддержка. **Слабые:** нет встроенной схемы/типов, нет комментариев, числа с плавающей точкой и большие integer требуют осторожности.

### Gson

Зависимость:

```xml
<dependency>
  <groupId>com.google.code.gson</groupId>
  <artifactId>gson</artifactId>
  <version>2.11.0</version>
</dependency>
```

**Сериализация:**

```java
Gson gson = new Gson();
User user = new User("Peter", "Flemming");
String json = gson.toJson(user);
```

**Десериализация:**

```java
String json = "{\"firstName\":\"Tom\",\"lastName\":\"Broody\"}";
User user = gson.fromJson(json, User.class);
```

**Настройка:**

```java
Gson gson = new GsonBuilder()
    .setPrettyPrinting()
    .serializeNulls()
    .setFieldNamingPolicy(FieldNamingPolicy.UPPER_CAMEL_CASE)
    .create();
```

**Аннотации:**

```java
class User {
    @SerializedName("first_name")
    private String firstName;

    @Expose
    private String email;

    private transient String password; // не сериализуется
}
```

`@SerializedName` задаёт имя поля в JSON, `@Expose` работает вместе с `excludeFieldsWithoutExposeAnnotation()`, `transient`/`@Expose` исключают поле.

**Особенности:** Gson не требует геттеров/сеттеров и конструктора по умолчанию (использует reflection/Unsafe), но это может ломать инварианты; для сложных типов (даты, коллекции с generics) нужны адаптеры (`TypeAdapter`, `JsonDeserializer`); `fromJson` для generic-типов — через `TypeToken`.

```java
Type listType = new TypeToken<List<User>>() {}.getType();
List<User> users = gson.fromJson(json, listType);
```
