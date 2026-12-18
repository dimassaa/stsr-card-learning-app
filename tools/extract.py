#!/usr/bin/env python3
"""Режет `СТСР — ответы к экзамену.md` на 50 вопросов.

Результат:
  content/titles.json
  content/qNN/source.md  (текст вопроса без оглавления и якорей)

Запуск из корня проекта: python3 tools/extract.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path.cwd()
SOURCE = ROOT / 'СТСР — ответы к экзамену.md'
CONTENT = ROOT / 'content'


def fail(message):
    sys.exit(f'ОШИБКА ИЗВЛЕЧЕНИЯ: {message}')


def clean_body(text):
    # Убираем якоря и ссылки «↑ К оглавлению», хвостовые разделители.
    text = re.sub(r'<a id="q\d+"></a>\s*', '', text)
    text = re.sub(r'\s*<a href="#oglavlenie">[^<]*</a>\s*', '\n', text)
    text = re.sub(r'\n---\s*(?=\n|$)', '\n', text)
    text = re.sub(r'[ \t]+\n', '\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip() + '\n'


def main():
    if not SOURCE.is_file():
        fail(f'нет файла {SOURCE}')
    text = SOURCE.read_text(encoding='utf-8')

    # Заголовок вопроса: <a id="qN"></a>\n## Вопрос N. Title
    pattern = re.compile(
        r'<a id="q(\d+)"></a>\s*\n## Вопрос (\d+)\.\s*([^\n]+)\n(.*?)(?=\n<a id="q\d+"></a>|\Z)',
        re.S)
    matches = list(pattern.finditer(text))
    if len(matches) != 50:
        fail(f'ожидалось 50 вопросов, найдено {len(matches)}')

    titles = {}
    qs = []
    for match in matches:
        anchor_n = int(match.group(1))
        head_n = int(match.group(2))
        if anchor_n != head_n or head_n in titles:
            fail(f'несовпадение/дубль номера вопроса: anchor={anchor_n}, heading={head_n}')
        title = match.group(3).strip()
        if not title:
            fail(f'пустой заголовок у вопроса {head_n}')
        titles[str(head_n)] = title
        qs.append((head_n, title, match.group(4)))

    expected = list(range(1, 51))
    if sorted(int(k) for k in titles) != expected:
        fail(f'вопросы не 1..50: {sorted(titles, key=int)}')
    if [n for n, _, _ in qs] != expected:
        fail('вопросы идут не по порядку')

    CONTENT.mkdir(parents=True, exist_ok=True)
    (CONTENT / 'titles.json').write_text(
        json.dumps(titles, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

    code_blocks = 0
    for n, title, body in qs:
        qdir = CONTENT / f'q{n:02d}'
        qdir.mkdir(parents=True, exist_ok=True)
        cleaned = clean_body(body)
        source_md = f'# Вопрос {n}. {title}\n\n{cleaned}'
        (qdir / 'source.md').write_text(source_md, encoding='utf-8')
        code_blocks += len(re.findall(r'^```', source_md, re.M)) // 2

    print(f'Готово: 50 вопросов, content/titles.json, content/q01..q50/source.md; блоков кода: {code_blocks}')


if __name__ == '__main__':
    main()
