#!/usr/bin/env python3
"""Собирает app/data/cards.js из content/.

Запуск из корня проекта: python3 tools/build.py
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path.cwd()
CONTENT = ROOT / 'content'
APP_DATA = ROOT / 'app' / 'data'


def fail(message):
    sys.exit(f'ОШИБКА СБОРКИ: {message}')


def read_json(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError) as e:
        fail(f'не читается {path}: {e}')


def main():
    chapters = read_json(ROOT / 'tools' / 'chapters.json')
    titles = read_json(CONTENT / 'titles.json')
    if sorted(int(k) for k in titles) != list(range(1, 51)):
        fail('titles.json должен содержать ровно вопросы 1–50')
    if any(not str(value).strip() for value in titles.values()):
        fail('в titles.json есть пустые названия')

    seen_questions = []
    cards_out = []
    seen_ids = set()

    for chapter in chapters:
        ch_id = chapter['id']
        for n in chapter['questions']:
            seen_questions.append(n)
            folder = CONTENT / f'q{n:02d}'
            facts_doc = read_json(folder / 'facts.json')
            cards_doc = read_json(folder / 'cards.json')
            cards = cards_doc.get('cards', [])
            if facts_doc.get('q') != n:
                fail(f'q{n:02d}: в facts.json q={facts_doc.get("q")!r}')
            if cards_doc.get('q') != n:
                fail(f'q{n:02d}: в cards.json q={cards_doc.get("q")!r}')
            if not cards:
                fail(f'q{n:02d}: нет карточек')
            fact_ids = {f['id'] for f in facts_doc.get('facts', [])}

            for card in cards:
                cid = card.get('id')
                if not cid or cid in seen_ids:
                    fail(f'q{n:02d}: пустой или повторяющийся id карточки {cid!r}')
                seen_ids.add(cid)
                refs = card.get('facts') or []
                if not refs:
                    fail(f'{cid}: нет facts')
                for ref in refs:
                    if ref not in fact_ids:
                        fail(f'{cid}: факт {ref} не найден в q{n:02d}')
                out = dict(card)
                out['q'] = n
                out['chapter'] = ch_id
                cards_out.append(out)

    expected = list(range(1, 51))
    if sorted(seen_questions) != expected:
        missing = sorted(set(expected) - set(seen_questions))
        doubled = sorted({n for n in seen_questions if seen_questions.count(n) > 1})
        fail(f'главы покрывают вопросы неверно; нет {missing}, дубли {doubled}')

    data = {
        'meta': {
            'version': 1,
            'builtAt': datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'counts': {'cards': len(cards_out), 'questions': len(titles)}
        },
        'chapters': chapters,
        'questions': titles,
        'cards': cards_out
    }
    APP_DATA.mkdir(parents=True, exist_ok=True)
    target = APP_DATA / 'cards.js'
    target.write_text('window.DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n',
                      encoding='utf-8')
    print(f'Карточек: {len(cards_out)}')
    print(f'Вопросов: {len(titles)}')
    print(f'Файл: {target}')


if __name__ == '__main__':
    main()
