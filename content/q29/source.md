# Вопрос 29. Взаимодействие сервлетов с представлением. JSP, Bootstrap, Thymeleaf, JSTL

> **TL;DR.** Сервлет обрабатывает запрос, кладёт данные в `request`/`session` и делает `forward` на JSP/шаблон. JSP — шаблон, компилируемый в сервлет; JSTL заменяет scriptlets тегами. Bootstrap — CSS-фреймворк для адаптивного UI. Thymeleaf — современный серверный шаблонизатор, естественные HTML-шаблоны и интеграция со Spring.

### Связка сервлет → представление

```java
@WebServlet("/users")
public class UserServlet extends HttpServlet {
    protected void doGet(HttpServletRequest req, HttpServletResponse resp)
            throws ServletException, IOException {
        req.setAttribute("users", userService.findAll());
        req.getRequestDispatcher("/WEB-INF/views/users.jsp").forward(req, resp);
    }
}
```

**Ключевые моменты:** данные передаются через атрибуты request (живут до конца запроса) или session; `forward` сохраняет request; JSP находится в `WEB-INF`, чтобы нельзя было открыть напрямую.

### JSP (JavaServer Pages)

**JSP** — текстовый шаблон с HTML + Java-вставками, компилируется контейнером в сервлет. Назначение — отделить представление от логики (в идеале).

**Элементы:**

- директивы `<%@ page %>`, `<%@ taglib %>`, `<%@ include %>`;
- scriptlet `<% ... %>` (устаревший, избегать);
- выражение `<%= ... %>`;
- комментарий `<%-- ... --%>`;
- implicit objects: `request`, `response`, `session`, `application`, `out`, `pageContext`, `config`, `page`, `exception`.

```jsp
<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<html>
<body>
  <h1>Пользователи</h1>
  <c:forEach var="u" items="${users}">
    <p>${u.name} — ${u.email}</p>
  </c:forEach>
</body>
</html>
```

**Плюсы:** простота, прямой доступ к Java, проверенная технология. **Минусы:** смешение логики и разметки, сложность поддержки, ошибки компиляции, устаревание; в Spring Boot JSP требует WAR и не поддерживается в embedded Tomcat «из коробки» так же удобно, как Thymeleaf.

### JSTL (JSP Standard Tag Library)

Набор тегов вместо scriptlets:

- **core** (`c:if`, `c:choose`, `c:forEach`, `c:set`, `c:url`, `c:out`);
- **fmt** (форматирование, i18n);
- **fn** (строковые функции);
- **sql**, **xml** (редко, не рекомендуется).

Подключение:

```jsp
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<%@ taglib prefix="fmt" uri="jakarta.tags.fmt" %>
```

В старых проектах JSTL 1.2 URI выглядит как `http://java.sun.com/jsp/jstl/core`; в Jakarta JSTL 3 — `jakarta.tags.core`.

`c:out` экранирует HTML — защита от XSS; EL `${...}` удобен для доступа к атрибутам.

### Bootstrap

**Bootstrap** — CSS/JS-фреймворк для адаптивной вёрстки: сетка (12 колонок), компоненты (navbar, cards, modal, forms), утилиты. Подключается через CDN или локальные файлы; не является шаблонизатором — только оформление.

```html
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<div class="container">
  <div class="row">
    <div class="col-md-6">Левая колонка</div>
    <div class="col-md-6">Правая колонка</div>
  </div>
</div>
```

### Thymeleaf

**Thymeleaf** — серверный шаблонизатор, работает с обычным HTML (шаблон можно открыть в браузере). Атрибуты `th:*`:

```html
<table>
  <tr th:each="u : ${users}">
    <td th:text="${u.name}">Имя</td>
    <td th:text="${u.email}">Email</td>
  </tr>
</table>
```

- `th:text`, `th:utext` (без экранирования — осторожно), `th:each`, `th:if`, `th:href`, `th:action`, `th:object`, `th:field`;
- интеграция со Spring (`SpringTemplateEngine`, `th:field` для форм);
- автоматическое экранирование — защита от XSS;
- рекомендуется в Spring Boot; шаблоны в `src/main/resources/templates`.

**JSP vs Thymeleaf:** JSP компилируется в сервлет, требует контейнера; Thymeleaf — чистый HTML-шаблон, удобнее для Spring Boot и дизайнеров.
