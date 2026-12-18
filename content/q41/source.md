# Вопрос 41. Маршрутизация запросов (@RequestMapping) и её варианты. Привязка метода контроллера к URL и HTTP-методу

> **TL;DR.** `@RequestMapping` связывает URL, HTTP-метод, заголовки, параметры и типы контента с классом/методом контроллера. Его специализированные варианты: `@GetMapping`, `@PostMapping`, `@PutMapping`, `@PatchMapping`, `@DeleteMapping`. Путь класса и метода складываются; параметры URL извлекаются `@PathVariable`, query — `@RequestParam`.

### @RequestMapping

```java
@RestController
@RequestMapping("/api/users") // префикс для всех методов
public class UserController {

    @RequestMapping(value = "/{id}", method = RequestMethod.GET)
    public UserDto get(@PathVariable Long id) { ... }

    @RequestMapping(value = "/search", method = RequestMethod.GET,
                    params = "name", produces = "application/json")
    public List<UserDto> search(@RequestParam String name) { ... }
}
```

**Атрибуты:**

| Атрибут | Назначение |
|---|---|
| `value` / `path` | URL (можно несколько) |
| `method` | HTTP-метод (`GET`, `POST`, ...) |
| `params` | обязательные/запрещённые параметры (`"name"`, `"!debug"`) |
| `headers` | обязательные заголовки (`"X-API-VERSION=1"`) |
| `consumes` | тип тела запроса (`application/json`) |
| `produces` | тип ответа (`application/json`) |

### Специализированные аннотации

| Аннотация | HTTP-метод |
|---|---|
| `@GetMapping` | GET |
| `@PostMapping` | POST |
| `@PutMapping` | PUT |
| `@PatchMapping` | PATCH |
| `@DeleteMapping` | DELETE |
| `@RequestMapping` | любой/указанный |

```java
@GetMapping("/{id}")
public UserDto get(@PathVariable Long id) { ... }

@PostMapping
public ResponseEntity<UserDto> create(@RequestBody @Valid UserDto dto) { ... }

@PutMapping("/{id}")
public UserDto update(@PathVariable Long id, @RequestBody UserDto dto) { ... }

@DeleteMapping("/{id}")
public ResponseEntity<Void> delete(@PathVariable Long id) {
    service.delete(id);
    return ResponseEntity.noContent().build();
}
```

### Составной путь

```java
@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    @GetMapping("/{id}/orders") // итоговый URL: /api/v1/users/{id}/orders
    public List<OrderDto> orders(@PathVariable Long id) { ... }
}
```

### Привязка параметров

```java
@GetMapping("/filter")
public List<UserDto> filter(
        @RequestParam(required = false) String name,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        @RequestHeader("Authorization") String token) { ... }
```

- `@PathVariable` — сегмент URL;
- `@RequestParam` — query/form;
- `@RequestBody` — тело (JSON);
- `@RequestHeader`, `@CookieValue`;
- `@MatrixVariable` — матричные параметры (`/users;region=EU`).

### Правила и нюансы

- Более специфичный mapping имеет приоритет; конфликтующие mapping → ошибка старта.
- `@RequestMapping` на классе задаёт префикс; на методе — остаток.
- `produces`/`consumes` позволяют версионировать API и выбирать формат.
- Для REST соблюдать семантику методов: GET — чтение, POST — создание, PUT — полная замена, PATCH — частичное, DELETE — удаление.
- CORS — `@CrossOrigin` или глобальная конфигурация.
- Валидация — `@Valid` + `BindingResult`/`@ExceptionHandler`.
