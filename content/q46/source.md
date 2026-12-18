# Вопрос 46. Компоненты платформы Docker. Клиент-серверная архитектура. Роли Docker Client, dockerd, containerd, runc и Registry при docker run

> **TL;DR.** Docker — клиент-серверная платформа: CLI (`docker`) отправляет команды через REST API/socket демону `dockerd`; тот управляет образами, сетями, томами и через `containerd` запускает контейнеры; `runc` создаёт процесс с namespace/cgroups по OCI-спецификации. Registry (Docker Hub) хранит образы; при `docker run` отсутствующий образ скачивается из registry.

### Компоненты

| Компонент | Роль |
|---|---|
| **Docker Client** | CLI/API-клиент: `docker build`, `run`, `pull`, `push`; общается с демоном по Unix socket/TCP |
| **Docker Daemon (dockerd)** | фоновый процесс: API, управление образами/контейнерами/сетями/томами, аутентификация registry |
| **containerd** | высокоуровневый runtime: жизненный цикл контейнеров, образы, snapshots, задачи |
| **runc** | низкоуровневый OCI-runtime: создаёт процесс, namespace, cgroups, mounts, capabilities |
| **Docker Registry** | хранилище образов (Docker Hub, GHCR, ECR, Harbor); теги и digest’ы |
| **Image** | неизменяемый шаблон из слоёв |
| **Container** | запущенный экземпляр образа + writable layer |
| **Volume** | постоянное хранилище вне контейнера |
| **Network** | bridge/host/overlay/macvlan, DNS-имена контейнеров |
| **Compose** | декларативное управление несколькими контейнерами |

### Архитектура

```
docker CLI → dockerd (REST API) → containerd → runc → container
                     ↓
                Registry (pull/push)
```

Docker использует **client-server**: клиент может быть на другой машине (`DOCKER_HOST`), демон — локально или удалённо.

### Что происходит при `docker run nginx:latest`

1. **CLI** парсит команду и отправляет запрос демону (`POST /containers/create`, затем `/start`).
2. **dockerd** проверяет локальный образ; если нет — обращается в **Registry**, аутентифицируется и скачивает слои (по digest).
3. **containerd** создаёт snapshot/rootfs из слоёв, готовит OCI-спеку (namespaces, cgroups, mounts, env, cmd).
4. **runc** создаёт процесс: `clone` с namespace, применяет cgroups/limits, pivots root, запускает entrypoint/cmd.
5. **dockerd** подключает сеть (bridge/veth), пробрасывает порты (`-p`), монтирует volumes.
6. Контейнер работает; логи/статус идут через containerd/dockerd; CLI может подключиться (`logs`, `exec`).
7. При остановке — SIGTERM, затем SIGKILL; writable layer удаляется (если не volume).

**Проверка:**

```bash
docker version
docker info
docker images
docker ps -a
docker run -d -p 8080:80 --name web nginx:latest
docker logs -f web
docker exec -it web sh
docker stop web && docker rm web
```

**Ключевое:** Docker Client ничего не запускает сам; dockerd — оркестратор верхнего уровня; containerd — менеджер lifecycle; runc — фактический создатель процесса; registry — источник образов.
