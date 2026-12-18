# Вопрос 31. Фильтры сервлетов и Chain of Responsibility. Задачи, FilterChain, порядок вызова, chain.doFilter(). Слушатели и области видимости атрибутов

> **TL;DR.** Фильтр — серверный препроцессор запроса/постпроцессор ответа, реализующий Chain of Responsibility: каждый фильтр вызывает `chain.doFilter(request, response)`, передавая управление следующему; последний элемент цепочки — сервлет. Фильтры применяют для аутентификации, логирования, кодировки, CORS, сжатия. Слушатели реагируют на события жизненного цикла (контекст, сессия, запрос). Атрибуты живут в scope: request, session, application, page.

### Фильтры

**Filter** — объект, через который проходит запрос до сервлета и ответ после него.

```java
@WebFilter("/*")
public class AuthFilter implements Filter {
    @Override
    public void init(FilterConfig config) { }

    @Override
    public void doFilter(ServletRequest req, ServletResponse res, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest request = (HttpServletRequest) req;
        HttpServletResponse response = (HttpServletResponse) res;

        if (request.getSession(false) == null) {
            response.sendRedirect(request.getContextPath() + "/login");
            return; // цепочка прервана, сервлет не вызывается
        }

        chain.doFilter(req, res); // передать дальше
        // здесь можно обработать ответ после сервлета
    }

    @Override
    public void destroy() { }
}
```

**Chain of Responsibility:** запрос передаётся по цепочке; фильтр может:

- изменить request/response;
- пропустить дальше (`chain.doFilter`);
- **прервать** цепочку (не вызывать `doFilter`) и сам сформировать ответ;
- выполнить логику до и после следующего обработчика.

**Порядок вызова:** определяется порядком объявления в `web.xml` (`<filter-mapping>`) или аннотациями (порядок аннотаций не гарантирован — лучше `web.xml`/`@Order` в Spring). Цепочка: Filter1 → Filter2 → ... → Servlet → Filter2 (after) → Filter1 (after).

**Типовые задачи:**

- аутентификация/авторизация;
- логирование и метрики;
- установка кодировки (`CharacterEncodingFilter`);
- CORS;
- сжатие/gzip;
- кэширование;
- защита от XSS/CSRF;
- аудит, request-id.

### Слушатели (Listeners)

**Listener** — объект, получающий события жизненного цикла.

| Интерфейс | Событие |
|---|---|
| `ServletContextListener` | старт/остановка приложения (`contextInitialized`/`contextDestroyed`) |
| `HttpSessionListener` | создание/уничтожение сессии |
| `ServletRequestListener` | начало/конец запроса |
| `ServletContextAttributeListener` | изменение атрибутов контекста |
| `HttpSessionAttributeListener` | изменение атрибутов сессии |
| `HttpSessionBindingListener` | объект привязан/отвязан к сессии |
| `HttpSessionActivationListener` | passivation/activation сессии |

**Применение:** инициализация пулов/конфигурации при старте, очистка при остановке, подсчёт активных сессий, аудит, загрузка кэша.

```java
@WebListener
public class AppListener implements ServletContextListener {
    @Override
    public void contextInitialized(ServletContextEvent sce) {
        sce.getServletContext().setAttribute("startedAt", Instant.now());
    }
    @Override
    public void contextDestroyed(ServletContextEvent sce) { }
}
```

### Области видимости атрибутов

| Scope | Объект | Время жизни | Видимость |
|---|---|---|---|
| **request** | `HttpServletRequest` | один запрос | сервлет + forward + JSP |
| **session** | `HttpSession` | сессия (timeout/инвалидация) | все запросы одного клиента |
| **application** | `ServletContext` | жизнь приложения | все пользователи/сессии |
| **page** | `PageContext` (JSP) | текущая JSP-страница | только страница |

**Потокобезопасность:** application-атрибуты общие для всех потоков — нужна синхронизация/immutable; session может обрабатываться параллельно — осторожно с изменяемыми объектами; request — безопасен в рамках потока.
