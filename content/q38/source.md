# Вопрос 38. Spring Boot и его возможности. Конфигурация бина через аннотации Spring Boot

> **TL;DR.** Spring Boot — надстройка над Spring: автоконфигурация, стартеры, встроенный сервер, `application.yml`, Actuator, fat jar, профили. Запуск — `@SpringBootApplication` (= `@Configuration` + `@EnableAutoConfiguration` + `@ComponentScan`). Бины объявляют `@Component`/`@Service`/`@Repository`/`@Controller`, `@Bean`, `@Configuration`, настраивают `@Value`, `@ConfigurationProperties`.

### Возможности Spring Boot

- **Автоконфигурация** — Boot сам создаёт бины по classpath (DataSource, EntityManager, Jackson, DispatcherServlet, Tomcat).
- **Стартеры** — `spring-boot-starter-web`, `-data-jpa`, `-security`, `-test`, `-validation`.
- **Встроенный сервер** — Tomcat/Jetty/Undertow, приложение запускается `java -jar`.
- **Внешняя конфигурация** — `application.properties`/`application.yml`, env, CLI, профили.
- **Actuator** — health, metrics, info, env, mappings.
- **Fat jar** — все зависимости внутри.
- **DevTools** — hot reload.
- **Тестирование** — `@SpringBootTest`, `@WebMvcTest`, `@DataJpaTest`.
- **Banner, logging, validation, error handling** — из коробки.

### Главный класс

```java
@SpringBootApplication
public class DemoApplication {
    public static void main(String[] args) {
        SpringApplication.run(DemoApplication.class, args);
    }
}
```

`@SpringBootApplication` включает:

- `@Configuration` — класс конфигурации;
- `@EnableAutoConfiguration` — автоконфигурация;
- `@ComponentScan` — сканирование пакета и подпакетов.

### Конфигурация бинов аннотациями

```java
@Service
public class UserService {
    private final UserRepository repository;
    public UserService(UserRepository repository) { this.repository = repository; }
}

@Repository
public interface UserRepository extends JpaRepository<User, Long> { }

@RestController
@RequestMapping("/api/users")
public class UserController {
    private final UserService service;
    public UserController(UserService service) { this.service = service; }
}
```

**`@Bean` в `@Configuration`:**

```java
@Configuration
public class AppConfig {
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    @ConditionalOnProperty(name = "app.cache.enabled", havingValue = "true")
    public CacheManager cacheManager() { ... }
}
```

**Внешние значения:**

```java
@Component
@ConfigurationProperties(prefix = "app.mail")
public class MailProperties {
    private String host;
    private int port;
    // геттеры/сеттеры
}
```

```yaml
app:
  mail:
    host: smtp.example.com
    port: 587
```

**Полезные аннотации:** `@Value("${app.name}")`, `@Profile("dev")`, `@ConditionalOnMissingBean`, `@EnableScheduling`, `@EnableAsync`, `@EnableCaching`, `@Transactional`, `@PostConstruct`, `@PreDestroy`.

**Порядок автоконфигурации:** Boot применяет `@ConditionalOn...`; пользовательские бины обычно переопределяют автоконфигурацию (`@ConditionalOnMissingBean`).
