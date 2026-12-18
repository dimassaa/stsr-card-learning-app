# Вопрос 36. IoC-контейнер и управление жизненным циклом бина

> **TL;DR.** IoC-контейнер читает конфигурацию, создаёт бины, внедряет зависимости, вызывает init-методы, хранит singleton-бины и уничтожает их при остановке. Жизненный цикл: instantiate → populate → aware → BeanPostProcessor.before → `@PostConstruct`/`afterPropertiesSet`/`init-method` → BeanPostProcessor.after → use → `@PreDestroy`/`destroy`/`destroy-method`. Scope определяет количество экземпляров.

### Жизненный цикл бина (Spring)

1. **Загрузка определений** — сканирование/конфигурация (`BeanDefinition`).
2. **Instantiation** — вызов конструктора.
3. **Populate properties** — внедрение зависимостей.
4. **Aware-интерфейсы** — `BeanNameAware`, `BeanFactoryAware`, `ApplicationContextAware`.
5. **`BeanPostProcessor.postProcessBeforeInitialization`**.
6. **Инициализация:**
   - `@PostConstruct`;
   - `InitializingBean.afterPropertiesSet()`;
   - `init-method`.
7. **`BeanPostProcessor.postProcessAfterInitialization`** — здесь создаются AOP-прокси.
8. **Использование** — бин готов.
9. **Уничтожение:**
   - `@PreDestroy`;
   - `DisposableBean.destroy()`;
   - `destroy-method`.
10. **GC** — после удаления из контейнера.

```java
@Component
public class ConnectionPool {
    @PostConstruct
    public void init() {
        // открыть пул
    }

    @PreDestroy
    public void close() {
        // закрыть пул
    }
}
```

### Scope

| Scope | Экземпляров | Где живёт |
|---|---|---|
| **singleton** | один на контейнер (по умолчанию) | всё приложение |
| **prototype** | новый на каждый `getBean`/инъекцию | не управляется после создания (destroy не вызывается) |
| **request** | один на HTTP-запрос | web |
| **session** | один на HTTP-сессию | web |
| **application** | один на `ServletContext` | web |
| **websocket** | один на WebSocket-сессию | web |

```java
@Component
@Scope("prototype")
public class ReportBuilder { }
```

**Lazy vs eager:** singleton по умолчанию создаётся при старте (eager); `@Lazy` откладывает до первого обращения. `@Lazy` также помогает разорвать циклическую зависимость (но лучше рефакторить).

### BeanPostProcessor и прокси

`BeanPostProcessor` — точка расширения: позволяет изменить бин до/после инициализации. На этом механизме работают:

- `@Transactional` — прокси с begin/commit/rollback;
- `@Async` — прокси с пулом потоков;
- `@Cacheable` — прокси с кэшем;
- `@Secured`/`@PreAuthorize` — прокси с проверкой прав;
- внедрение `@Autowired` (`AutowiredAnnotationBeanPostProcessor`).

**Важно:** прокси создаётся вокруг бина; вызовы через `this` не проходят через прокси. Для JDK-прокси нужен интерфейс; CGLIB проксирует класс (не final).

### Контейнер иерархии

В Spring MVC может быть **root context** (сервисы, репозитории) и **child context** DispatcherServlet (контроллеры, view resolver). Дочерний видит бины родителя, но не наоборот.
