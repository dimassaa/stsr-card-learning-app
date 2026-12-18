# Вопрос 25. Web-приложение и его назначение. Создание сервлетов и доступ к ним. Жизненный цикл сервлета

> **TL;DR.** Web-приложение — клиент-серверное приложение, обменивающееся данными по HTTP; ресурсы бывают статическими и динамическими. Сервлет — Java-класс, обрабатывающий HTTP-запрос и формирующий ответ. Жизненный цикл: `init()` → `service()` (→ `doGet`/`doPost` и т.д.) → `destroy()`; экземпляр обычно один, запросы обслуживаются в разных потоках.

### Web-приложение

**Определение:** приложение, компоненты которого взаимодействуют по протоколу HTTP; клиент (браузер) отправляет запрос, сервер возвращает ответ. Может быть набором HTML-страниц или web-службой (API, JSON/XML).

**Состав:**

- статические ресурсы (HTML, CSS, JS, изображения);
- динамические ресурсы (сервлеты, JSP, контроллеры);
- конфигурация (`web.xml`, аннотации);
- контекст приложения (`ServletContext`);
- сессии, cookies, фильтры, слушатели;
- БД и внешние сервисы.

**Назначение:** предоставить доступ к бизнес-функциям через браузер/API без установки клиентского ПО; централизованное обновление и управление.

### Сервлет

**Сервлет** — Java-класс, реализующий `jakarta.servlet.Servlet` (обычно наследует `HttpServlet`), который принимает `HttpServletRequest` и формирует `HttpServletResponse`.

**Создание:**

> В старых проектах (Java EE 8 и ниже) используется пакет `javax.servlet.*`; в Jakarta EE 9+ — `jakarta.servlet.*`. Синтаксис аннотаций и классов одинаков.

```java
@WebServlet("/hello")
public class HelloServlet extends HttpServlet {
    @Override
    public void init() throws ServletException {
        // инициализация
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws IOException {
        resp.setContentType("text/html; charset=UTF-8");
        resp.getWriter().write("<h1>Hello, " + req.getParameter("name") + "</h1>");
    }

    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp)
            throws IOException {
        // обработка формы
    }

    @Override
    public void destroy() {
        // освобождение ресурсов
    }
}
```

**Регистрация:**

- аннотация `@WebServlet(urlPatterns = "/hello")` (Servlet 3.0+);
- дескриптор `web.xml`:

```xml
<servlet>
  <servlet-name>hello</servlet-name>
  <servlet-class>by.bsuir.HelloServlet</servlet-class>
</servlet>
<servlet-mapping>
  <servlet-name>hello</servlet-name>
  <url-pattern>/hello</url-pattern>
</servlet-mapping>
```

**Доступ:** по URL, который складывается из контекста приложения + mapping: `http://host:8080/app/hello`.

### Жизненный цикл

1. **Загрузка класса и создание экземпляра** контейнером (обычно один экземпляр).
2. **`init(ServletConfig)`** — один раз после создания; инициализация ресурсов.
3. **`service(request, response)`** — на каждый запрос; базовый `HttpServlet.service()` определяет HTTP-метод и вызывает `doGet`, `doPost`, `doPut`, `doDelete` и т.д.
4. **`destroy()`** — перед удалением сервлета (остановка приложения, undeploy); освобождение ресурсов.
5. **Сборка мусора** — после `destroy()`.

**Важно:** контейнер может обслуживать один экземпляр сервлета параллельно в нескольких потоках → **сервлет не потокобезопасен по умолчанию**. Не хранить состояние запроса в полях; использовать локальные переменные, `request`/`session` атрибуты, синхронизацию.
