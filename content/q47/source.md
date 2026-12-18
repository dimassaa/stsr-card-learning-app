# Вопрос 47. Dockerfile и docker build. Назначение, базовые команды сборки образа

> **TL;DR.** Dockerfile — текстовый рецепт образа: базовый образ, зависимости, файлы, команда запуска. `docker build` выполняет инструкции по слоям и кэширует их; результат — image. Основные инструкции: `FROM`, `WORKDIR`, `COPY`, `RUN`, `ENV`, `EXPOSE`, `USER`, `CMD`, `ENTRYPOINT`. Для Java используют multi-stage build.

### Dockerfile: назначение

- Описывает **как собрать образ** воспроизводимо.
- Каждая инструкция создаёт **слой**; слои кэшируются.
- Позволяет версионировать окружение вместе с кодом.
- `docker build` читает Dockerfile и контекст (текущий каталог), собирает image.

### Основные инструкции

| Инструкция | Назначение |
|---|---|
| `FROM` | базовый образ (`eclipse-temurin:21-jre`) |
| `WORKDIR` | рабочий каталог |
| `COPY` | скопировать файлы из контекста |
| `ADD` | как COPY + tar/URL (лучше не злоупотреблять) |
| `RUN` | выполнить команду при сборке (установка пакетов) |
| `ENV` | переменная окружения |
| `ARG` | аргумент сборки (`--build-arg`) |
| `EXPOSE` | документирует порт (не публикует) |
| `USER` | запуск от непривилегированного пользователя |
| `VOLUME` | точка монтирования |
| `CMD` | команда по умолчанию (переопределяется) |
| `ENTRYPOINT` | основная команда (не переопределяется так легко) |
| `HEALTHCHECK` | проверка здоровья |
| `LABEL` | метаданные |
| `SHELL` | изменить shell для RUN |

### Пример: Spring Boot (multi-stage)

```dockerfile
# stage 1 — сборка
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B clean package -DskipTests

# stage 2 — runtime
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 1001 appuser
COPY --from=build /app/target/app.jar app.jar
USER appuser
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
```

**Почему multi-stage:** в финальный образ не попадают Maven, исходники и кэш — образ меньше и безопаснее.

### Сборка

```bash
docker build -t myapp:1.0 .
docker build -t myapp:1.0 -f Dockerfile.prod .
docker build --no-cache -t myapp:1.0 .
docker build --build-arg VERSION=1.0 -t myapp:1.0 .
docker build --target build -t myapp:build .
docker images
docker run -p 8080:8080 myapp:1.0
docker push registry.example.com/myapp:1.0
```

`-t` — имя и тег; `.` — контекст сборки. **`.dockerignore`** исключает лишние файлы из контекста (`target/`, `.git/`, `node_modules/`), ускоряет сборку и уменьшает образ.

### Кэш и порядок слоёв

Docker кэширует слой, если не изменилась инструкция и входные файлы. Поэтому:

1. Сначала копируют `pom.xml`/`package.json` и ставят зависимости.
2. Потом копируют исходники.
3. Часто меняющиеся слои — в конце.

### Best practices

- Минимальный базовый образ (alpine/distroless/slim), фиксированная версия.
- Не запускать от root (`USER`).
- Один процесс на контейнер.
- Не хранить секреты в образе (использовать secrets/env).
- `HEALTHCHECK`, `EXPOSE`, labels.
- `.dockerignore`.
- Сканирование уязвимостей (Trivy, Grype).
