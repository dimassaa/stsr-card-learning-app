# Вопрос 39. Особенности Spring Boot и Spring MVC. Обработка запросов в контексте MVC

> **TL;DR.** Spring Boot автоматически настраивает Spring MVC: `DispatcherServlet`, Jackson, ViewResolver, статические ресурсы, embedded Tomcat, обработку ошибок. Запрос проходит: `DispatcherServlet` → `HandlerMapping` → `HandlerAdapter` → контроллер → `ModelAndView` → `ViewResolver` → view → ответ. Для REST контроллер возвращает объект, который Jackson сериализует в JSON.

### Что даёт Boot для MVC

- авторегистрация `DispatcherServlet` на `/`;
- `InternalResourceViewResolver`/`ThymeleafViewResolver` (по зависимости);
- `MappingJackson2HttpMessageConverter` для JSON;
- статические ресурсы из `classpath:/static`, `/public`, `/resources`, `/META-INF/resources`;
- embedded Tomcat/Jetty/Undertow;
- `BasicErrorController` и `/error`;
- конфигурация через `spring.mvc.*`, `spring.web.*`;
- `@EnableWebMvc` не нужен (Boot делает сам); при его добавлении автоконфигурация MVC отключается.

### Поток обработки запроса

1. **`DispatcherServlet`** принимает HTTP-запрос (front controller).
2. **`HandlerMapping`** находит handler (метод контроллера) по URL, методу, заголовкам.
3. **`HandlerAdapter`** вызывает метод, преобразует параметры (`@RequestParam`, `@PathVariable`, `@RequestBody`).
4. **Controller** выполняет бизнес-логику через сервисы, возвращает:
   - имя view (`String`) + `Model`;
   - `ModelAndView`;
   - `ResponseEntity`/объект (`@ResponseBody`).
5. **`ViewResolver`** по имени находит view (JSP/Thymeleaf).
6. **View** рендерит HTML; для REST — `HttpMessageConverter` (Jackson) пишет JSON.
7. **`HandlerInterceptor`** — pre/post обработка (после контроллера, после view).
8. **`Filter`** — до/после `DispatcherServlet`.
9. Ответ уходит клиенту.

```java
@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserService service;
    public UserController(UserService service) { this.service = service; }

    @GetMapping("/{id}")
    public ResponseEntity<UserDto> get(@PathVariable Long id) {
        return ResponseEntity.ok(service.findDto(id));
    }

    @PostMapping
    public ResponseEntity<UserDto> create(@Valid @RequestBody UserDto dto) {
        UserDto created = service.create(dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}
```

### Контексты

- **Root context** — сервисы, репозитории, инфраструктура (создаётся `ContextLoaderListener`/Boot).
- **Child context** `DispatcherServlet` — контроллеры, `HandlerMapping`, `ViewResolver`, `HandlerAdapter`.
- Дочерний видит родительские бины; родитель не видит дочерние.

**Spring MVC vs Spring WebFlux:** MVC — блокирующий, сервлетный, один поток на запрос; WebFlux — реактивный, неблокирующий, Netty, `Mono`/`Flux`. Для обычных CRUD-приложений MVC проще.
