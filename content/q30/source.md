# Вопрос 30. Перенаправление запросов: RequestDispatcher.forward() vs HttpServletResponse.sendRedirect()

> **TL;DR.** `forward` — внутренняя передача запроса другому ресурсу на сервере: один запрос, URL не меняется, атрибуты request сохраняются. `sendRedirect` — ответ 302/303/307 с `Location`, клиент делает **новый** запрос: URL меняется, request-атрибуты теряются, можно уйти на другой домен. После POST используют redirect (PRG), для внутренней навигации — forward.

### forward

```java
RequestDispatcher dispatcher = request.getRequestDispatcher("/WEB-INF/views/user.jsp");
request.setAttribute("user", user);
dispatcher.forward(request, response);
```

- выполняется **на сервере**, клиент не знает о переходе;
- тот же `HttpServletRequest`/`HttpServletResponse`;
- атрибуты request доступны;
- URL в браузере **не меняется**;
- только внутри текущего приложения/контекста;
- один запрос, эффективнее;
- после `forward` нельзя писать в response (будет конфликт/ошибка).

### sendRedirect

```java
response.sendRedirect(request.getContextPath() + "/login");
```

- сервер возвращает `302 Found` (или 303/307) с заголовком `Location`;
- браузер делает **новый** HTTP-запрос;
- URL меняется;
- атрибуты request **теряются** (нужны session/flash/query-параметры);
- можно перенаправить на другой домен/приложение;
- два round-trip, медленнее;
- после redirect код продолжает выполняться — нужен `return`.

### Сравнение

| Критерий | `forward` | `sendRedirect` |
|---|---|---|
| Где выполняется | сервер | клиент (новый запрос) |
| URL | не меняется | меняется |
| Request-атрибуты | сохраняются | теряются |
| Число запросов | 1 | 2 |
| Область | только своё приложение | любой URL |
| Скорость | быстрее | медленнее |
| Когда | MVC view, внутренняя навигация | после POST (PRG), login, внешний ресурс |

**PRG (Post/Redirect/Get):** после успешной обработки POST делают redirect на GET-страницу, чтобы F5 не повторял отправку формы.

**Ошибка:** смешивать `forward` и `sendRedirect` в одном методе; после `sendRedirect` забыть `return`; пытаться forward на внешний URL.
