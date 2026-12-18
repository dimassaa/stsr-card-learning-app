# СТСР — карточки

Офлайн-приложение для подготовки к экзамену по СТСР: 50 вопросов, 908 карточек, задания по коду. Только ПК.

## Запуск

Открыть `app/index.html` в браузере (работает без сервера и интернета).

Или локальный сервер:

```bash
python3 -m http.server 8000 --directory app
```

## Проверка и сборка

```bash
python3 tools/validate.py   # проверка фактов и карточек
node --test tests/          # тесты приложения
python3 tools/build.py      # собрать app/data/cards.js из content/
python3 tools/extract.py    # заново разбить источник на content/qNN/source.md
```

## Структура

```text
app/       приложение: index.html, style.css, js/, data/cards.js, audio/, fonts/
content/   q01…q50: source.md, facts.json, cards.json, issues.md; titles.json
tools/     extract.py, validate.py, build.py, chapters.json
tests/     Node-тесты
PLAN.md    правила содержания и поведения
DESIGN.md  правила интерфейса
СТСР — ответы к экзамену.md  источник (не редактировать)
```

Прогресс хранится в `localStorage` под ключом `stsr-cards-v1`. Треки и лицензии — в `app/audio/`, см. `app/audio/CREDITS.md`. Спорные места источника — в `issues.md`.
