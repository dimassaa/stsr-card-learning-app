# Вопрос 48. Docker Compose: назначение, преимущество перед docker run, имя файла и формат YAML

> **TL;DR.** Docker Compose — инструмент для описания и запуска многоконтейнерного приложения в одном YAML-файле (`compose.yaml` или `docker-compose.yml`). Вместо десятков `docker run` — один `docker compose up`, общая сеть, порядок запуска, тома, переменные. Это декларативно, воспроизводимо и удобно для локальной разработки/тестов.

### Назначение

- Описать **сервисы** (контейнеры), их образы/сборку, порты, переменные, тома, зависимости.
- Поднять всё одной командой.
- Создать общую сеть, чтобы сервисы видели друг друга по именам.
- Управлять lifecycle: `up`, `down`, `restart`, `logs`, `ps`, `exec`.
- Использовать в CI/локальной разработке для интеграционных тестов.

### Преимущество перед `docker run`

| `docker run` вручную | Docker Compose |
|---|---|
| много команд, легко ошибиться | один YAML + одна команда |
| нужно вручную создавать сеть | сеть создаётся автоматически |
| порядок запуска вручную | `depends_on`/healthcheck |
| параметры не сохраняются | конфигурация версионируется |
| сложно воспроизвести окружение | воспроизводимо у всей команды |
| тома/переменные вручную | декларативно |

### Имя файла и формат

- Современное имя: **`compose.yaml`** (рекомендуется) или `compose.yml`.
- Историческое: `docker-compose.yml` (поддерживается).
- Формат — **YAML**; верхний уровень `services`, `networks`, `volumes`, `configs`, `secrets`; ключ `version` в новых версиях не обязателен (Compose Spec).

```yaml
services:
  app:
    build: .
    ports:
      - "8080:8080"
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/demo
      SPRING_DATASOURCE_USERNAME: postgres
      SPRING_DATASOURCE_PASSWORD: postgres
    depends_on:
      db:
        condition: service_healthy
    networks:
      - backend

  db:
    image: postgres:16
    environment:
      POSTGRES_DB: demo
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 5
    networks:
      - backend

volumes:
  pgdata:

networks:
  backend:
```

### Команды

```bash
docker compose up -d          # собрать и запустить в фоне
docker compose ps             # статус
docker compose logs -f app    # логи
docker compose exec app sh    # shell в контейнере
docker compose build          # пересобрать
docker compose down           # остановить и удалить контейнеры/сеть
docker compose down -v        # + удалить тома (осторожно)
docker compose restart
```

**Ключевые возможности:** `build`/`image`, `ports`, `environment`/`env_file`, `volumes`, `networks`, `depends_on`, `healthcheck`, `restart`, `profiles`, `scale`, `configs`/`secrets`.

**Ограничение:** Compose — для одного хоста; для кластера/продакшена — Kubernetes/Docker Swarm.
