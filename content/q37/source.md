# Вопрос 37. Основные концептуальные решения создания бина. Конфигурация на основе XML

> **TL;DR.** Бин можно создать через XML, аннотации + component scan, Java-конфигурацию (`@Configuration`/`@Bean`), Spring Boot auto-config или программно. XML-подход описывает бины, зависимости, scope, init/destroy в `beans.xml`; он явный, но многословный и не проверяется компилятором. В современных проектах чаще используют аннотации/Java-конфиг.

### Способы создания бина

| Способ | Пример | Плюсы | Минусы |
|---|---|---|---|
| **XML** | `<bean id="..." class="...">` | явно, без перекомпиляции, исторический стандарт | многословно, нет типобезопасности |
| **Аннотации + scan** | `@Component`, `@Service` | кратко, рядом с кодом | зависимость от сканирования пакетов |
| **Java-конфиг** | `@Configuration` + `@Bean` | типобезопасно, гибко, тестируемо | код конфигурации |
| **Boot auto-config** | стартеры, `@EnableAutoConfiguration` | минимум настроек | «магия», сложнее отладка |
| **Программно** | `BeanDefinitionRegistry` | полный контроль | сложно, редко |

### XML-конфигурация

```xml
<?xml version="1.0" encoding="UTF-8"?>
<beans xmlns="http://www.springframework.org/schema/beans"
       xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
       xmlns:context="http://www.springframework.org/schema/context"
       xsi:schemaLocation="
         http://www.springframework.org/schema/beans
         https://www.springframework.org/schema/beans/spring-beans.xsd
         http://www.springframework.org/schema/context
         https://www.springframework.org/schema/context/spring-context.xsd">

    <context:component-scan base-package="by.bsuir"/>

    <bean id="dataSource" class="org.apache.commons.dbcp2.BasicDataSource"
          destroy-method="close">
        <property name="url" value="jdbc:postgresql://localhost:5432/demo"/>
        <property name="username" value="postgres"/>
        <property name="password" value="postgres"/>
    </bean>

    <bean id="userRepository" class="by.bsuir.JdbcUserRepository">
        <constructor-arg ref="dataSource"/>
    </bean>

    <bean id="userService" class="by.bsuir.UserService">
        <constructor-arg ref="userRepository"/>
        <property name="email" value="admin@example.com"/>
        <property name="timeout" value="30"/>
    </bean>

    <bean id="prototypeBean" class="by.bsuir.Task" scope="prototype"/>
</beans>
```

**Ключевые элементы:**

- `<bean id class scope init-method destroy-method lazy-init>`;
- `<constructor-arg ref/value/index/type>`;
- `<property name value/ref>`;
- `<list>`, `<set>`, `<map>`, `<props>`;
- `<import resource="..."/>`;
- `<context:component-scan>`, `<context:property-placeholder>`;
- p-namespace (`p:name="value"`), c-namespace (`c:ref="..."`).

**Запуск:**

```java
ApplicationContext ctx = new ClassPathXmlApplicationContext("beans.xml");
UserService service = ctx.getBean("userService", UserService.class);
```

### Аннотации и Java-конфиг (современный подход)

```java
@Configuration
@ComponentScan("by.bsuir")
public class AppConfig {
    @Bean
    public DataSource dataSource() { ... }

    @Bean
    public UserService userService(UserRepository repo) {
        return new UserService(repo);
    }
}
```

**Выбор:** XML — legacy/интеграционные сценарии, явное разделение; аннотации — обычная разработка; Java-конфиг — сложная логика создания; Boot — стандарт для новых приложений. XML и аннотации можно смешивать.
