# Вопрос 27. Дескриптор развёртывания и маппинг классов. Назначение cookies и cache

> **TL;DR.** `web.xml` — дескриптор развёртывания: описывает сервлеты, фильтры, слушатели, параметры контекста, сессии, welcome-файлы, ошибки, безопасность. Маппинг задаёт URL → сервлет (аннотацией или XML). Cookies — клиентское хранилище небольших данных (сессия, предпочтения); cache — временное хранение ответов/данных для ускорения.

### Дескриптор развёртывания

**`WEB-INF/web.xml`** — XML-конфигурация web-приложения (Servlet spec). Может дополняться/заменяться аннотациями (`@WebServlet`, `@WebFilter`, `@WebListener`).

```xml
<web-app xmlns="https://jakarta.ee/xml/ns/jakartaee" version="6.0">
  <display-name>Demo</display-name>

  <context-param>
    <param-name>appName</param-name>
    <param-value>DemoApp</param-value>
  </context-param>

  <servlet>
    <servlet-name>hello</servlet-name>
    <servlet-class>by.bsuir.HelloServlet</servlet-class>
    <init-param>
      <param-name>greeting</param-name>
      <param-value>Hello</param-value>
    </init-param>
  </servlet>

  <servlet-mapping>
    <servlet-name>hello</servlet-name>
    <url-pattern>/hello</url-pattern>
  </servlet-mapping>

  <filter>
    <filter-name>auth</filter-name>
    <filter-class>by.bsuir.AuthFilter</filter-class>
  </filter>
  <filter-mapping>
    <filter-name>auth</filter-name>
    <url-pattern>/*</url-pattern>
  </filter-mapping>

  <listener>
    <listener-class>by.bsuir.AppContextListener</listener-class>
  </listener>

  <session-config>
    <session-timeout>30</session-timeout>
    <cookie-config>
      <http-only>true</http-only>
      <secure>true</secure>
    </cookie-config>
  </session-config>

  <welcome-file-list>
    <welcome-file>index.html</welcome-file>
  </welcome-file-list>

  <error-page>
    <error-code>404</error-code>
    <location>/404.html</location>
  </error-page>
</web-app>
```

**Маппинг URL:**

- точный: `/hello`;
- path: `/api/*`;
- расширение: `*.jsp`;
- default: `/` (обрабатывает всё, что не совпало).

Порядок: точное совпадение → самый длинный path → расширение → default.

### Cookies

**Cookie** — небольшой фрагмент данных, который сервер отправляет клиенту, а браузер хранит и возвращает в заголовке `Cookie`.

**Атрибуты:**

- `name=value`;
- `Domain`, `Path` — область действия;
- `Max-Age`/`Expires` — срок жизни (сессионная без срока);
- `Secure` — только HTTPS;
- `HttpOnly` — недоступна из JavaScript (защита от XSS);
- `SameSite=Strict/Lax/None` — защита от CSRF.

**Применение:** идентификатор сессии (`JSESSIONID`), аутентификация (remember-me), предпочтения, аналитика. **Ограничения:** размер ~4 КБ, количество на домен, передаются с каждым запросом, пользователь может удалить/подменить; не хранить секреты в открытом виде.

```java
Cookie cookie = new Cookie("theme", "dark");
cookie.setMaxAge(7 * 24 * 3600);
cookie.setHttpOnly(true);
cookie.setSecure(true);
response.addCookie(cookie);
```

### Cache

**Кэш** — временное хранилище данных/ответов для ускорения и снижения нагрузки.

- **Браузерный кэш:** `Cache-Control`, `Expires`, `ETag`, `Last-Modified`; 304 Not Modified.
- **Прокси/CDN:** кэширование ответов на границе.
- **Серверный кэш данных:** Hibernate 1-й/2-й уровень, Redis, Caffeine.
- **Кэш вывода:** сохранение готового HTML/Response.

**Заголовки:**

```http
Cache-Control: public, max-age=3600
ETag: "abc123"
Last-Modified: Wed, 21 Oct 2026 07:28:00 GMT
```

**Риски:** устаревшие данные, инвалидация, утечка приватных данных через общий кэш. Для приватных ответов — `Cache-Control: no-store`.
