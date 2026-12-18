# Вопрос 2. Конфигурация и порядок использования pom.xml. Основные команды и возможности Maven. Архетипы. Роль плагинов в управлении жизненным циклом

> **TL;DR.** `pom.xml` — корневой манифест проекта: координаты, зависимости, плагины, свойства, профили. Maven выполняет фазы жизненного цикла, а плагины привязывают к фазам конкретные цели (`compile`, `test`, `jar`, `deploy`). Архетип — шаблон структуры нового проекта.

### Структура pom.xml

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>

  <groupId>by.bsuir</groupId>
  <artifactId>demo-app</artifactId>
  <version>1.0.0-SNAPSHOT</version>
  <packaging>jar</packaging> <!-- jar, war, ear, pom -->

  <properties>
    <java.version>17</java.version>
    <maven.compiler.source>${java.version}</maven.compiler.source>
    <maven.compiler.target>${java.version}</maven.compiler.target>
  </properties>

  <dependencies>
    <dependency>
      <groupId>org.hibernate.orm</groupId>
      <artifactId>hibernate-core</artifactId>
      <version>6.5.2.Final</version>
      <scope>compile</scope>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <version>3.13.0</version>
      </plugin>
    </plugins>
  </build>
</project>
```

**Ключевые элементы:** `parent` (наследование настроек), `dependencyManagement` (версии без подключения), `modules` (multi-module), `repositories`, `profiles`, `distributionManagement`.

**Scope зависимости:** `compile` (по умолчанию), `provided` (есть у контейнера), `runtime` (нужна при запуске), `test`, `system` (устаревший, избегать).

### Команды Maven

| Команда | Что делает |
|---|---|
| `mvn clean` | удаляет `target/` |
| `mvn validate` | проверяет корректность проекта |
| `mvn compile` | компилирует `src/main/java` |
| `mvn test` | запускает тесты |
| `mvn package` | собирает jar/war в `target/` |
| `mvn verify` | выполняет проверки после упаковки |
| `mvn install` | кладёт артефакт в локальный репозиторий |
| `mvn deploy` | публикует в удалённый репозиторий |
| `mvn site` | генерирует документацию |
| `mvn dependency:tree` | дерево зависимостей |
| `mvn archetype:generate` | создаёт проект из архетипа |
| `mvn help:effective-pom` | итоговый POM с учётом наследования |
| `mvn -DskipTests package` | собрать без тестов |

### Жизненный цикл и фазы

В лекции перечисляют 9 фаз: `clean → validate → compile → test → package → verify → install → site → deploy`. Строго по спецификации Maven это три независимых жизненных цикла:

- **clean** — `pre-clean`, `clean`, `post-clean`;
- **default** — `validate`, `initialize`, `generate-sources`, `process-sources`, `generate-resources`, `process-resources`, `compile`, `process-classes`, `generate-test-sources`, `process-test-sources`, `generate-test-resources`, `process-test-resources`, `test-compile`, `process-test-classes`, `test`, `prepare-package`, `package`, `pre-integration-test`, `integration-test`, `post-integration-test`, `verify`, `install`, `deploy`;
- **site** — `pre-site`, `site`, `post-site`, `site-deploy`.

Фазы выполняются последовательно: запуск `mvn package` автоматически выполняет `validate`, `compile`, `test` и т.д. У фазы есть **цели (goals)**: стандартные и добавляемые плагинами.

### Архетипы

**Архетип** — стандартный шаблон структуры проекта (web, Swing, multi-module, Spring Boot). Maven создаёт каталоги и базовые файлы:

```bash
mvn archetype:generate -DgroupId=by.bsuir -DartifactId=demo \
  -DarchetypeArtifactId=maven-archetype-quickstart -DinteractiveMode=false
```

### Плагины и их роль

Плагин — единица функциональности Maven. Он содержит **mojo** (goal) и привязывается к фазе:

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-surefire-plugin</artifactId>
  <version>3.2.5</version>
  <executions>
    <execution>
      <phase>test</phase>
      <goals><goal>test</goal></goals>
    </execution>
  </executions>
</plugin>
```

Типовые плагины: `compiler`, `surefire` (тесты), `jar`/`war`, `install`, `deploy`, `resources`, `shade`/`assembly` (fat jar), `checkstyle`, `jacoco`. Плагины превращают абстрактные фазы в реальные действия, поэтому «жизненный цикл» Maven — это фазы + привязанные к ним цели.
