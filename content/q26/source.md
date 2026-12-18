# Вопрос 26. Основные подходы к созданию web-архитектуры. Request и Response

> **TL;DR.** Web-архитектура может быть монолитной, слоистой, MVC, SOA, микросервисной, SPA+REST, serverless. В сервлетном API `HttpServletRequest` содержит метод, URI, заголовки, параметры, тело, сессию; `HttpServletResponse` — статус, заголовки, тело, cookies, редирект. Контейнер создаёт оба объекта на каждый запрос.

### Подходы к web-архитектуре

| Подход | Суть | Когда использовать |
|---|---|---|
| **Монолит** | одно приложение, один деплой | небольшие проекты, быстрый старт |
| **Слоистая (Layered)** | presentation → business → persistence | большинство корпоративных приложений |
| **MVC** | разделение модели, представления, контроллера | web с server-side rendering |
| **SOA** | сервисы с контрактами (SOAP/REST) | интеграция систем |
| **Микросервисы** | независимые сервисы, свой деплой и БД | большие команды, масштабирование |
| **SPA + REST** | frontend отдельно, JSON API | интерактивные приложения, мобильные клиенты |
| **Serverless** | функции по запросу | событийные/нерегулярные нагрузки |
| **Гибрид** | SSR + API | SEO + интерактивность |

**Слои типичного web-приложения:** контроллеры/сервлеты → сервисы (бизнес-логика) → репозитории/DAO → БД; плюс DTO, валидация, безопасность, логирование, кэш.

### HttpServletRequest

Создаётся контейнером на каждый запрос. Содержит:

- **метод** (`getMethod()`), **URI** (`getRequestURI()`), **протокол** (`getProtocol()`);
- **заголовки** (`getHeader`, `getHeaders`, `getContentType`);
- **параметры** (`getParameter`, `getParameterValues`, `getParameterMap`);
- **тело** (`getInputStream`, `getReader`) — для POST/PUT;
- **cookies** (`getCookies`);
- **сессию** (`getSession`, `getSession(false)`);
- **атрибуты** (`setAttribute`, `getAttribute`) — для передачи данных внутри запроса;
- path/query параметры, `getContextPath`, `getServletPath`.

```java
String name = request.getParameter("name");
String[] tags = request.getParameterValues("tag");
String auth = request.getHeader("Authorization");
HttpSession session = request.getSession(false);
request.setAttribute("user", user);
```

### HttpServletResponse

- **статус** (`setStatus`, `sendError`);
- **заголовки** (`setHeader`, `addHeader`, `setContentType`);
- **тело** (`getWriter` для текста, `getOutputStream` для бинарных данных);
- **cookies** (`addCookie`);
- **редирект** (`sendRedirect`);
- **буферизация** (`flushBuffer`).

```java
response.setContentType("application/json; charset=UTF-8");
response.setStatus(HttpServletResponse.SC_OK);
response.getWriter().write("{\"ok\":true}");
```

**Жизненный цикл:** контейнер принимает TCP-соединение, парсит HTTP, создаёт `Request`/`Response`, передаёт сервлету/фильтру, затем сериализует ответ и закрывает/переиспользует соединение (keep-alive). Атрибуты request живут только в рамках одного запроса; session — между запросами; application (context) — всё время жизни приложения.
