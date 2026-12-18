# Вопрос 40. Создание классов Controller и привязка к контексту ПО

> **TL;DR.** Контроллер — класс с `@Controller` (возвращает view) или `@RestController` (возвращает тело). Он регистрируется component scan’ом или `@Bean`, получает зависимости через конструктор, обрабатывает запросы методами с `@GetMapping`/`@PostMapping` и т.д. Привязка к контексту — это регистрация бина в `ApplicationContext` и маппинг URL через `@RequestMapping`.

### Виды контроллеров

| Аннотация | Назначение | Возврат |
|---|---|---|
| `@Controller` | MVC-контроллер | имя view / `ModelAndView` |
| `@RestController` | REST-контроллер (`@Controller` + `@ResponseBody`) | объект → JSON/XML |
| `@ControllerAdvice` | глобальные обработчики/`@ModelAttribute` | — |

```java
@Controller
@RequestMapping("/users")
public class UserController {

    private final UserService service;

    // конструкторная инъекция — рекомендуемый способ
    public UserController(UserService service) {
        this.service = service;
    }

    @GetMapping
    public String list(Model model) {
        model.addAttribute("users", service.findAll());
        return "users/list"; // → шаблон
    }

    @GetMapping("/{id}")
    public String view(@PathVariable Long id, Model model) {
        model.addAttribute("user", service.findById(id));
        return "users/view";
    }

    @PostMapping
    public String create(@ModelAttribute UserForm form) {
        service.create(form);
        return "redirect:/users"; // PRG
    }
}
```

### Привязка к контексту

1. **Component scan:** класс в пакете, который сканируется (`@SpringBootApplication` сканирует свой пакет и подпакеты).
2. **`@Bean`:** явное создание в `@Configuration`.
3. **XML:** `<bean class="...">`.
4. **Регистрация в `DispatcherServlet` context** — Boot делает автоматически.

```java
@Configuration
public class WebConfig {
    @Bean
    public UserController userController(UserService service) {
        return new UserController(service);
    }
}
```

### Привязка параметров запроса

| Аннотация | Источник |
|---|---|
| `@PathVariable` | часть URL (`/users/{id}`) |
| `@RequestParam` | query/form параметр (`?page=1`) |
| `@RequestBody` | тело запроса (JSON → объект, Jackson) |
| `@RequestHeader` | заголовок |
| `@CookieValue` | cookie |
| `@ModelAttribute` | поля формы → объект |
| `@Valid` | валидация Bean Validation |
| `BindingResult` | результаты валидации |

```java
@PostMapping("/search")
public List<UserDto> search(@RequestParam String q,
                            @RequestParam(defaultValue = "0") int page) {
    return service.search(q, page);
}
```

**Обработка ошибок:**

```java
@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(NotFoundException.class)
    public ResponseEntity<ErrorDto> notFound(NotFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
            .body(new ErrorDto(e.getMessage()));
    }
}
```

**Правила:** контроллер тонкий — только приём запроса, валидация, вызов сервиса, формирование ответа; бизнес-логика — в сервисах; не внедрять `EntityManager` в контроллер; не возвращать entity напрямую (использовать DTO).
