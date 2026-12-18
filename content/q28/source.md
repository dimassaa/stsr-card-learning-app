# Вопрос 28. Паттерн MVC и его реализация в web-приложении

> **TL;DR.** MVC разделяет приложение на Model (данные и бизнес-логика), View (отображение) и Controller (обработка запросов). В web: запрос → контроллер → модель → view → HTML/JSON. В Spring MVC центральный компонент — `DispatcherServlet`, который делегирует контроллерам, выбирает view через `ViewResolver` и рендерит ответ.

### Компоненты

| Компонент | Ответственность | В web |
|---|---|---|
| **Model** | данные, состояние, бизнес-правила | сущности, сервисы, репозитории |
| **View** | отображение данных | JSP, Thymeleaf, HTML, JSON |
| **Controller** | приём запроса, вызов модели, выбор view | сервлет, `@Controller` |

**Цель:** разделение ответственности (SoC), слабая связанность, независимое изменение представления и логики, тестируемость.

### Поток запроса

```
браузер → HTTP → Controller → Service/Model → View → HTML → браузер
```

1. Пользователь отправляет запрос.
2. Контроллер разбирает параметры, валидирует, вызывает сервис.
3. Модель обновляется/читается.
4. Контроллер кладёт данные в модель и выбирает view.
5. View рендерит HTML.
6. Ответ уходит клиенту.

### Реализация в Spring MVC

- **`DispatcherServlet`** — front controller, принимает все запросы.
- **`HandlerMapping`** — определяет контроллер по URL/методу.
- **`HandlerAdapter`** — вызывает метод контроллера.
- **`Controller`** — возвращает `ModelAndView`/имя view/`ResponseEntity`.
- **`ViewResolver`** — по имени находит view (например, `/WEB-INF/views/home.jsp`).
- **`View`** — рендерит HTML.

```java
@Controller
public class UserController {
    private final UserService service;

    public UserController(UserService service) { this.service = service; }

    @GetMapping("/users")
    public String users(Model model) {
        model.addAttribute("users", service.findAll());
        return "users"; // → /WEB-INF/views/users.jsp
    }
}
```

### Реализация без Spring

- Сервлет-контроллер: `doGet` → сервис → `request.setAttribute` → `RequestDispatcher.forward("/users.jsp")`.
- JSP — view; JavaBean/сервис — model.
- Фильтры — сквозная логика.

### MVC vs layered

MVC — про **UI-слой**; слоистая архитектура — про всё приложение (presentation/business/persistence). Они дополняют друг друга: контроллер — presentation, сервис — business, DAO — persistence.

**Ошибки:** бизнес-логика в JSP/контроллере, «толстые» контроллеры, SQL в view, отсутствие DTO. Правильно: тонкий контроллер, сервис, репозиторий, view без логики.
