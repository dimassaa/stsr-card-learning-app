#!/usr/bin/env python3
"""Проверка фактов и карточек СТСР.

python3 tools/validate.py            # все 50 вопросов
python3 tools/validate.py 10 11 12   # только эти вопросы

Выход 1, если есть ошибки. Предупреждения не блокируют, но цель — 0.
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path.cwd()
CONTENT = ROOT / 'content'
CHAPTERS = ROOT / 'tools' / 'chapters.json'

TYPES = {
    'choice4', 'choice8', 'multi', 'cloze', 'input', 'match', 'sort', 'order',
    'truefalse', 'code_build', 'code_cloze', 'code_input'
}
RECOGNITION = {'choice4', 'choice8', 'truefalse'}
ACTIVE = {'multi', 'cloze', 'input', 'match', 'sort', 'order', 'code_build',
          'code_cloze', 'code_input'}
CODE_TYPES = {'code_build', 'code_cloze', 'code_input'}
FACT_TYPES = {'definition', 'list', 'classification', 'code', 'sequence',
              'number', 'comparison', 'other'}
LANGUAGES = {'java', 'xml', 'sql', 'yaml', 'json', 'bash', 'dockerfile', 'html',
             'jsp', 'http', 'gitignore', 'text'}
BANNED = re.compile(r'все (выше)?перечисленн|все варианты|нет правильн|'
                    r'ничего из|оба вариант|ни один из', re.I)
CARD_ID = re.compile(r'^q(\d{2})-c\d+$')
FACT_ID = re.compile(r'^q(\d{2})-f\d+$')

errors, warnings = [], []


def err(message):
    errors.append(message)


def warn(message):
    warnings.append(message)


def norm(value):
    text = str(value).lower().replace('ё', 'е').replace('\u00a0', ' ')
    text = re.sub(r'\s+', ' ', text)
    return text.strip(' .,;:!?«»"\'()[]')


def nonempty(where, value, field):
    if not isinstance(value, str) or not value.strip():
        err(f'{where}: пустое поле {field}')
        return False
    return True


def uniq(where, items, label='элемент'):
    seen = set()
    for item in items:
        key = norm(item)
        if key in seen:
            err(f'{where}: повторяющийся {label}: {item!r}')
        seen.add(key)


def code_blocks(source):
    return [m.group(1).strip('\n') for m in
            re.finditer(r'^```[^\n]*\n(.*?)^```[ \t]*$', source, re.M | re.S)]


def check_fences(where, value):
    if isinstance(value, str):
        if value.count('```') % 2:
            err(f'{where}: непарные ``` в тексте')
    elif isinstance(value, list):
        for item in value:
            check_fences(where, item)
    elif isinstance(value, dict):
        for item in value.values():
            check_fences(where, item)


def load_question(n):
    d = CONTENT / f'q{n:02d}'
    try:
        facts = json.loads((d / 'facts.json').read_text(encoding='utf-8'))
        cards = json.loads((d / 'cards.json').read_text(encoding='utf-8'))
        source = (d / 'source.md').read_text(encoding='utf-8')
    except (OSError, ValueError) as e:
        err(f'q{n:02d}: нет или не читается facts.json/cards.json/source.md ({e})')
        return None
    return facts, cards.get('cards', []), source


def check_facts(n, doc, source):
    where = f'q{n:02d}'
    if doc.get('q') != n:
        err(f'{where}: в facts.json q={doc.get("q")!r}, ожидалось {n}')
    facts = doc.get('facts', []) or []
    if not facts:
        err(f'{where}: нет фактов')
        return []
    ids, texts = set(), set()
    key_count = 0
    for fact in facts:
        if not isinstance(fact, dict):
            err(f'{where}: факт должен быть объектом')
            continue
        fid = fact.get('id', '?')
        if not FACT_ID.match(str(fid)) or not str(fid).startswith(f'q{n:02d}-'):
            err(f'{fid}: id факта должен быть q{n:02d}-fNN')
        if fid in ids:
            err(f'{fid}: повтор id факта')
        ids.add(fid)
        if fact.get('type') not in FACT_TYPES:
            err(f'{fid}: неверный тип факта {fact.get("type")!r}')
        if 'key' in fact and not isinstance(fact.get('key'), bool):
            err(f'{fid}: key должен быть bool')
        if fact.get('key') is True:
            key_count += 1
        if not nonempty(fid, fact.get('text'), 'text'):
            continue
        if len(fact['text'].strip()) < 5:
            err(f'{fid}: факт слишком короткий')
        key = norm(fact['text'])
        if key in texts:
            err(f'{fid}: повтор текста факта')
        texts.add(key)
        check_fences(fid, fact['text'])
    if key_count < 1 or key_count > 3:
        err(f'{where}: ключевых фактов (key:true) должно быть 1–3, сейчас {key_count}')
    # Все блоки кода из source.md должны дословно присутствовать в фактах.
    all_text = '\n'.join(f.get('text', '') for f in facts if isinstance(f, dict))
    for i, block in enumerate(code_blocks(source), 1):
        stripped = block.strip()
        if stripped and stripped not in all_text:
            err(f'{where}: блок кода #{i} из source.md отсутствует в фактах дословно')
    return facts


def check_card(card, n, fact_ids, seen_ids, seen_prompts):
    cid = card.get('id', f'q{n:02d}-?')
    if not CARD_ID.match(str(cid)) or not str(cid).startswith(f'q{n:02d}-'):
        err(f'{cid}: id карточки должен быть q{n:02d}-cNN')
    if cid in seen_ids:
        err(f'{cid}: повтор id карточки')
    seen_ids.add(cid)

    ctype = card.get('type')
    if ctype not in TYPES:
        err(f'{cid}: неизвестный тип {ctype!r}')
        return
    if card.get('level') not in (1, 2):
        err(f'{cid}: level должен быть 1 или 2')
    elif ctype in RECOGNITION and card.get('level') != 1:
        err(f'{cid}: {ctype} — узнавание, level должен быть 1')
    elif ctype in ACTIVE and card.get('level') != 2:
        err(f'{cid}: {ctype} — активное действие, level должен быть 2')

    prompt = card.get('prompt')
    if nonempty(cid, prompt, 'prompt'):
        if len(prompt) > 400:
            warn(f'{cid}: длинный prompt (>400 символов)')
    if not nonempty(cid, card.get('explain'), 'explain'):
        pass
    elif len(card['explain']) > 800:
        warn(f'{cid}: длинный explain (>800 символов)')

    refs = card.get('facts')
    if not isinstance(refs, list) or not refs:
        err(f'{cid}: не указаны facts')
        refs = []
    if len(refs) != len(set(refs)):
        err(f'{cid}: повторяющиеся ссылки на факты')
    for ref in refs:
        if ref not in fact_ids:
            err(f'{cid}: несуществующий факт {ref!r}')

    check_fences(cid, {k: v for k, v in card.items()
                       if k not in ('id', 'type', 'facts', 'level', 'answer',
                                    'tolerance', 'accept')})

    try:
        if ctype in ('choice4', 'choice8', 'multi'):
            options = card['options']
            if not isinstance(options, list) or not all(isinstance(x, str) for x in options):
                raise TypeError('options должен быть списком строк')
            uniq(cid, options, 'вариант')
            if any(BANNED.search(x) for x in options):
                err(f'{cid}: запрещённый вариант ответа')
            if any(not x.strip() for x in options):
                err(f'{cid}: пустой вариант ответа')
            if ctype == 'multi':
                if not 5 <= len(options) <= 8:
                    err(f'{cid}: multi требует 5–8 вариантов')
                answer = card['answer']
                if not (isinstance(answer, list) and 2 <= len(answer) <= 4
                        and len(set(answer)) == len(answer)
                        and all(type(i) is int and 0 <= i < len(options) for i in answer)
                        and len(answer) < len(options)):
                    err(f'{cid}: неверный answer')
            else:
                need = int(ctype[-1])
                if len(options) != need:
                    err(f'{cid}: должно быть {need} вариантов')
                answer = card['answer']
                if type(answer) is not int or not 0 <= answer < len(options):
                    err(f'{cid}: неверный answer')
                else:
                    lens = [len(x) for i, x in enumerate(options) if i != answer]
                    max_other = max(lens) if lens else 0
                    if len(options[answer]) > max_other and len(options[answer]) - max_other >= 15:
                        warn(f'{cid}: правильный вариант заметно длиннее остальных')
        elif ctype == 'truefalse':
            if type(card['answer']) is not bool:
                err(f'{cid}: answer должен быть true/false')
        elif ctype == 'cloze':
            text = card['text']
            if not isinstance(text, str) or not text.strip():
                raise TypeError('text пустой')
            blanks = card['blanks']
            bank = card['bank']
            if not isinstance(blanks, list) or not isinstance(bank, list):
                raise TypeError('blanks/bank должны быть списками')
            if not all(isinstance(x, str) and x.strip() for x in blanks + bank):
                err(f'{cid}: blanks/bank должны быть непустыми строками')
            marks = sorted(int(x) for x in re.findall(r'\{(\d+)\}', text))
            if marks != list(range(len(blanks))):
                err(f'{cid}: метки {{n}} не совпадают с blanks')
            if not 1 <= len(blanks) <= 5:
                err(f'{cid}: cloze требует 1–5 пропусков')
            if not set(blanks) <= set(bank):
                err(f'{cid}: blanks должны быть в bank')
            if len(bank) < len(blanks) + 3:
                err(f'{cid}: в bank нужно минимум 3 лишних слова')
            uniq(cid, bank, 'слово банка')
        elif ctype == 'input':
            accept = card['accept']
            if not isinstance(accept, list) or not accept:
                raise TypeError('accept пустой')
            if len(accept) > 6:
                warn(f'{cid}: больше 6 вариантов accept')
            for value in accept:
                if not isinstance(value, str) or not value.strip():
                    err(f'{cid}: пустой вариант accept')
                elif len(value.split()) > 4:
                    err(f'{cid}: ответ длиннее 4 слов: {value!r}')
            uniq(cid, accept, 'вариант ответа')
        elif ctype == 'match':
            pairs = card['pairs']
            if not isinstance(pairs, list) or not 3 <= len(pairs) <= 5:
                raise TypeError('match требует 3–5 пар')
            for pair in pairs:
                if (not isinstance(pair, list) or len(pair) != 2
                        or not all(isinstance(x, str) and x.strip() for x in pair)):
                    err(f'{cid}: пара должна быть [лево, право] из непустых строк')
            left = [p[0] for p in pairs]
            right = [p[1] for p in pairs]
            extra = card.get('extra', []) or []
            if not isinstance(extra, list):
                raise TypeError('extra должен быть списком')
            uniq(cid, left, 'левая часть')
            uniq(cid, right + extra, 'правая часть')
        elif ctype == 'sort':
            groups = card['groups']
            items = card['items']
            if not isinstance(groups, list) or not 2 <= len(groups) <= 4:
                raise TypeError('sort требует 2–4 группы')
            if not isinstance(items, list) or not 4 <= len(items) <= 10:
                raise TypeError('sort требует 4–10 элементов')
            if any(not isinstance(x, str) or not x.strip() for x in groups):
                err(f'{cid}: названия групп должны быть непустыми строками')
            uniq(cid, groups, 'группа')
            uniq(cid, [i[0] for i in items], 'элемент')
            used = set()
            for item in items:
                if not isinstance(item, list) or len(item) != 2:
                    err(f'{cid}: элемент должен быть [текст, номер группы]')
                    continue
                if not isinstance(item[0], str) or not item[0].strip():
                    err(f'{cid}: текст элемента должен быть непустой строкой')
                if type(item[1]) is not int or not 0 <= item[1] < len(groups):
                    err(f'{cid}: неверный номер группы {item[1]!r}')
                else:
                    used.add(item[1])
            if used != set(range(len(groups))):
                err(f'{cid}: в каждой группе нужен хотя бы один элемент')
        elif ctype == 'order':
            items = card['items']
            if not isinstance(items, list) or not 3 <= len(items) <= 7:
                raise TypeError('order требует 3–7 элементов')
            if any(not isinstance(x, str) or not x.strip() for x in items):
                err(f'{cid}: элементы order должны быть непустыми строками')
            uniq(cid, items, 'элемент')
        elif ctype == 'code_build':
            language = card.get('language')
            if language not in LANGUAGES:
                err(f'{cid}: недопустимый language {language!r}')
            answer = card['answer']
            extra = card['extra']
            if not isinstance(answer, list) or len(answer) < 3:
                raise TypeError('code_build: answer — минимум 3 фрагмента')
            if not isinstance(extra, list) or len(extra) < 2:
                raise TypeError('code_build: extra — минимум 2 фрагмента')
            if any(not isinstance(x, str) or not x for x in answer + extra):
                err(f'{cid}: пустой фрагмент кода')
            chunks = [x.strip() for x in answer + extra]
            if len(chunks) != len(set(chunks)):
                err(f'{cid}: фрагменты answer+extra должны быть уникальными')
            if not ''.join(answer).strip():
                err(f'{cid}: code_build собирает пустой код')
            alt = card.get('alt', []) or []
            if not isinstance(alt, list):
                err(f'{cid}: alt должен быть списком')
                alt = []
            for option in alt:
                if not isinstance(option, list) or sorted(option) != sorted(answer):
                    err(f'{cid}: alt должен содержать ту же последовательность фрагментов, что answer')
        elif ctype == 'code_cloze':
            language = card.get('language')
            if language not in LANGUAGES:
                err(f'{cid}: недопустимый language {language!r}')
            code = card['code']
            if not isinstance(code, str) or not code.strip():
                raise TypeError('code_cloze: code пустой')
            blanks = card['blanks']
            bank = card['bank']
            if not isinstance(blanks, list) or not isinstance(bank, list):
                raise TypeError('blanks/bank должны быть списками')
            if not all(isinstance(x, str) and x.strip() for x in blanks + bank):
                err(f'{cid}: blanks/bank должны быть непустыми строками')
            marks = sorted(int(x) for x in re.findall(r'\{(\d+)\}', code))
            if marks != list(range(len(blanks))):
                err(f'{cid}: метки {{n}} в code не совпадают с blanks')
            if not 1 <= len(blanks) <= 5:
                err(f'{cid}: code_cloze требует 1–5 пропусков')
            if not set(blanks) <= set(bank):
                err(f'{cid}: blanks должны быть в bank')
            if len(bank) < len(blanks) + 3:
                err(f'{cid}: в bank нужно минимум 3 лишних элемента')
            uniq(cid, bank, 'элемент банка')
        elif ctype == 'code_input':
            language = card.get('language')
            if language not in LANGUAGES:
                err(f'{cid}: недопустимый language {language!r}')
            accept = card['accept']
            if not isinstance(accept, list) or not accept:
                raise TypeError('accept пустой')
            if len(accept) > 8:
                err(f'{cid}: code_input: не больше 8 вариантов accept')
            for value in accept:
                if not isinstance(value, str) or not value.strip():
                    err(f'{cid}: пустой вариант accept')
                else:
                    if '\n' in value or '\r' in value:
                        err(f'{cid}: code_input принимает только однострочный ответ: {value!r}')
                    if len(value) > 100:
                        err(f'{cid}: code_input: вариант длиннее 100 символов: {value!r}')
            uniq(cid, accept, 'вариант ответа')
    except (KeyError, TypeError, ValueError, IndexError) as e:
        err(f'{cid}: сломанная структура ({type(e).__name__}: {e})')

    content = json.dumps({
        k: card.get(k) for k in ('options', 'text', 'pairs', 'items', 'answer', 'extra', 'bank')
    }, ensure_ascii=False, sort_keys=True)
    dup_key = (ctype, norm(prompt), norm(content))
    if dup_key in seen_prompts:
        err(f'{cid}: дубль карточки {seen_prompts[dup_key]}')
    else:
        seen_prompts[dup_key] = cid


def check_question(n, seen_ids, seen_prompts, type_counter):
    loaded = load_question(n)
    if not loaded:
        return None
    doc, cards, source = loaded
    start_errors = len(errors)
    facts = check_facts(n, doc, source)
    fact_ids = {f.get('id') for f in facts if isinstance(f, dict)}
    covered = Counter()
    levels_for_fact = {}
    types_for_fact = {}
    key_facts = {f.get('id') for f in facts if isinstance(f, dict) and f.get('key') is True}

    if not cards:
        err(f'q{n:02d}: нет карточек')
    if cards and not 5 <= len(cards) <= 35:
        err(f'q{n:02d}: карточек должно быть 5–35, сейчас {len(cards)}')
    for card in cards:
        check_card(card, n, fact_ids, seen_ids, seen_prompts)
        ctype = card.get('type')
        type_counter[ctype] += 1
        refs = card.get('facts') or []
        for ref in refs:
            covered[ref] += 1
            levels_for_fact.setdefault(ref, set()).add(card.get('level'))
            types_for_fact.setdefault(ref, set()).add(ctype)

    for fid in fact_ids:
        if not covered[fid]:
            err(f'q{n:02d}: факт {fid} не покрыт ни одной карточкой')
        if 2 not in levels_for_fact.get(fid, set()):
            err(f'q{n:02d}: факт {fid} не покрыт карточкой level 2')
        if fid in key_facts:
            if len(types_for_fact.get(fid, set())) < 2:
                err(f'q{n:02d}: ключевой факт {fid} должен иметь карточки минимум 2 разных типов')
    q_types = {c.get('type') for c in cards}
    if len(q_types) < 2:
        err(f'q{n:02d}: в вопросе должен быть минимум 2 разных типа карточек')

    blocks = code_blocks(source)
    max_lines = max((b.count('\n') + 1 for b in blocks), default=0)
    if blocks:
        if not (q_types & CODE_TYPES):
            err(f'q{n:02d}: в вопросе есть код, но нет ни одной кодовой карточки')
        if max_lines >= 4 and 'code_build' not in q_types:
            err(f'q{n:02d}: есть блок кода ≥4 строк — нужна хотя бы одна code_build')
    return len(errors) - start_errors


def main():
    args = sys.argv[1:]
    numbers = [int(x) for x in args] if args else list(range(1, 51))
    chapters = json.loads(CHAPTERS.read_text(encoding='utf-8'))
    all_questions = []
    for ch in chapters:
        all_questions.extend(ch['questions'])
    if sorted(all_questions) != list(range(1, 51)):
        err('chapters.json: вопросы должны покрывать 1..50 без повторов')

    titles = json.loads((CONTENT / 'titles.json').read_text(encoding='utf-8'))
    if sorted(int(k) for k in titles) != list(range(1, 51)):
        err('titles.json: должны быть вопросы 1..50')

    seen_ids, seen_prompts = set(), {}
    type_counter = Counter()
    total_cards = 0
    total_facts = 0
    for n in numbers:
        loaded = load_question(n)
        if loaded:
            total_facts += len(loaded[0].get('facts', []) or [])
        card_doc = None
        try:
            card_doc = json.loads((CONTENT / f'q{n:02d}' / 'cards.json').read_text(encoding='utf-8'))
            total_cards += len(card_doc.get('cards', []) or [])
        except Exception:
            pass
        before = len(errors)
        check_question(n, seen_ids, seen_prompts, type_counter)
        print(f'q{n:02d}: фактов {len(loaded[0].get("facts", [])) if loaded else 0}, '
              f'карточек {len(loaded[1]) if loaded else 0}, ошибок {len(errors) - before}')

    if not args:
        for t in sorted(TYPES):
            if not type_counter[t]:
                err(f'тип {t} не встречается ни в одной карточке')

    print(f'\nВсего: фактов {total_facts}, карточек {total_cards}')
    for t, count in type_counter.most_common():
        print(f'  {t:12s} {count:5d}')
    print('\nПредупреждения:')
    for w in warnings:
        print('  !', w)
    print(f'Ошибок: {len(errors)}, предупреждений: {len(warnings)}')
    if errors:
        print('\nОшибки:')
        for e in errors[:200]:
            print('  -', e)
        sys.exit(1)


if __name__ == '__main__':
    main()
