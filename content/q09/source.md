# Вопрос 9. JSON: назначение, форматы, специфика применения. Пример маршаллинга на основе Jackson

> **TL;DR.** Jackson — основная JSON-библиотека в Java/Spring: `ObjectMapper` преобразует объекты в JSON и обратно, поддерживает аннотации, дерево `JsonNode`, streaming, модули для дат. В Spring Boot Jackson настроен по умолчанию и автоматически сериализует ответы `@RestController`.

### Jackson: базовое использование

```xml
<dependency>
  <groupId>com.fasterxml.jackson.core</groupId>
  <artifactId>jackson-databind</artifactId>
  <version>2.17.1</version>
</dependency>
```

```java
ObjectMapper mapper = new ObjectMapper();

User user = new User("Peter", "Flemming");
String json = mapper.writeValueAsString(user);
// {"firstName":"Peter","lastName":"Flemming"}

User restored = mapper.readValue(json, User.class);
```

**Чтение/запись файлов и потоков:** `writeValue(File, obj)`, `readValue(File, Class)`, `writeValueAsBytes`, `readTree`.

### Аннотации Jackson

| Аннотация | Назначение |
|---|---|
| `@JsonProperty("surname")` | переименовать поле |
| `@JsonIgnore` | исключить поле |
| `@JsonInclude(NON_NULL)` | не выводить null |
| `@JsonPropertyOrder(alphabetic = true)` | порядок полей |
| `@JsonCreator` + `@JsonProperty` | конструктор для десериализации |
| `@JsonFormat(pattern = "yyyy-MM-dd")` | формат даты |
| `@JsonIgnoreProperties(ignoreUnknown = true)` | игнорировать лишние поля |
| `@JsonSerialize` / `@JsonDeserialize` | кастомные сериализаторы |

```java
class User {
    private String firstName;

    @JsonProperty("surname")
    private String lastName;

    @JsonIgnore
    private String password;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String middleName;
}
```

### Дерево и streaming

```java
JsonNode root = mapper.readTree(json);
String name = root.get("firstName").asText();

try (JsonGenerator gen = mapper.getFactory().createGenerator(System.out)) {
    gen.writeStartObject();
    gen.writeStringField("name", "Ivan");
    gen.writeEndObject();
}
```

**Streaming API** (`JsonParser`/`JsonGenerator`) не строит объектную модель — эффективен для больших документов.

### JSON в Spring

```java
@RestController
public class UserController {
    @GetMapping("/users/{id}")
    public User getUser(@PathVariable long id) {
        return userService.findById(id); // Jackson сериализует автоматически
    }
}
```

Spring Boot использует Jackson через `MappingJackson2HttpMessageConverter`; настройки — в `application.yml` (`spring.jackson.*`) или через `ObjectMapper` bean. Для дат Java 8 подключается `JavaTimeModule`; в Boot он регистрируется автоматически.

**Gson vs Jackson:** Gson проще и меньше, Jackson мощнее (аннотации, дерево, модули, streaming), лучше интегрирован со Spring. Для новых Spring-проектов обычно Jackson.
