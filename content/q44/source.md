# Вопрос 44. Spring Security: разграничение прав доступа пользователей

> **TL;DR.** Spring Security — фреймворк аутентификации (кто пользователь) и авторизации (что ему можно). Работает как цепочка фильтров вокруг запросов, хранит аутентификацию в `SecurityContext`, использует `UserDetailsService`, `PasswordEncoder`, роли/полномочия. Поддерживает form login, HTTP Basic, JWT, OAuth2, method security (`@PreAuthorize`), CSRF/CORS, сессии.

### Основные понятия

- **Authentication** — установление личности (логин/пароль, токен, сертификат).
- **Authorization** — проверка прав на операцию/ресурс.
- **Principal** — текущий пользователь.
- **GrantedAuthority** — право (`ROLE_ADMIN`, `READ_USERS`).
- **SecurityContextHolder** — хранит `Authentication` для текущего потока.
- **FilterChain** — цепочка security-фильтров до `DispatcherServlet`.

### Базовая конфигурация (Spring Boot 3)

```java
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable()) // для stateless API; для форм оставить
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/login", "/css/**", "/js/**").permitAll()
                .requestMatchers("/admin/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/users/**").hasAnyRole("USER", "ADMIN")
                .anyRequest().authenticated()
            )
            .formLogin(form -> form.loginPage("/login").permitAll())
            .logout(logout -> logout.logoutSuccessUrl("/"))
            .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    public UserDetailsService userDetailsService(PasswordEncoder encoder) {
        UserDetails user = User.withUsername("user")
            .password(encoder.encode("password"))
            .roles("USER")
            .build();
        UserDetails admin = User.withUsername("admin")
            .password(encoder.encode("admin"))
            .roles("ADMIN")
            .build();
        return new InMemoryUserDetailsManager(user, admin);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
```

### Аутентификация из БД

```java
@Service
public class JpaUserDetailsService implements UserDetailsService {
    private final UserRepository repository;

    @Override
    public UserDetails loadUserByUsername(String username) {
        User user = repository.findByUsername(username)
            .orElseThrow(() -> new UsernameNotFoundException(username));
        return org.springframework.security.core.userdetails.User
            .withUsername(user.getUsername())
            .password(user.getPasswordHash())
            .roles(user.getRole())
            .build();
    }
}
```

### Авторизация на методах

```java
@PreAuthorize("hasRole('ADMIN')")
public void deleteUser(Long id) { ... }

@PreAuthorize("#userId == authentication.principal.id or hasRole('ADMIN')")
public UserDto getProfile(Long userId) { ... }

@PostAuthorize("returnObject.owner == authentication.name")
public Document getDocument(Long id) { ... }
```

- `@Secured("ROLE_ADMIN")` — проще;
- `@RolesAllowed` — JSR-250;
- `@PreAuthorize`/`@PostAuthorize` — SpEL, гибко.

### JWT / stateless API

- клиент получает токен при логине;
- каждый запрос: `Authorization: Bearer <token>`;
- фильтр валидирует подпись/срок, устанавливает `Authentication`;
- сессия не создаётся (`SessionCreationPolicy.STATELESS`);
- refresh-токены, отзыв, blacklist.

### Защита

- **CSRF** — для cookie-сессий; для stateless JWT обычно отключают, но нужна правильная политика.
- **CORS** — настроить явно.
- **Пароли** — BCrypt/Argon2, никогда не хранить открыто.
- **HTTPS**, `Secure`/`HttpOnly` cookies.
- **Метод-уровневая защита** — не полагаться только на URL.
- **Принцип наименьших привилегий**, аудит, логирование.

**Роли vs authorities:** роль — групповой префикс `ROLE_`; authority — конкретное право. `hasRole("ADMIN")` ожидает `ROLE_ADMIN`; `hasAuthority("READ_USERS")` — точное имя.
