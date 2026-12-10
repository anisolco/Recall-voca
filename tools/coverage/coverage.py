#!/usr/bin/env python3
"""RECALL VOCAB — 레벨별 수능 지문 커버리지 계산 (최종).

자료
  · 평가원 수능 영어 2014~2022학년도(듣기 제외) 전체 토큰 98,143개
    recu3125/2014-2022_CSAT-eng-word-frequency (data/allwords.csv)
  · 앱 단어 7,200개 — miniapps/recall-vocab/{index.html,words_extra.js,words_idioms.js}
  · 표제어: spaCy en_core_web_sm lemmatizer (실패 시 simplemma → 불규칙 보정표)
  · 기능어: NLTK 영어 불용어 198개

계산
  커버리지(L) = (기능어 토큰 + 표제어가 레벨 1..L 누적 목록에 있는 내용어 토큰) / 전체 토큰
  숙어는 구성 내용어(account for → account)로 센다.

출력 coverage.json + 표
"""
import json, pathlib, re, collections, statistics

HERE = pathlib.Path(__file__).resolve().parent
DATA = HERE / 'data'
LEVELS = ['basic', 'beginner', 'intermediate', 'advanced', 'expert', 'idiom', 'essential', 'hard']

import spacy
from nltk.corpus import stopwords
import nltk

FUNC = set(stopwords.words('english'))
FUNC_SRC = 'NLTK English stopwords (%d개, nltk %s)' % (len(FUNC), nltk.__version__)

IRREG = {
    'went': 'go', 'gone': 'go', 'saw': 'see', 'seen': 'see', 'took': 'take', 'taken': 'take',
    'came': 'come', 'got': 'get', 'gotten': 'get', 'gave': 'give', 'given': 'give', 'found': 'find',
    'thought': 'think', 'told': 'tell', 'became': 'become', 'left': 'leave', 'felt': 'feel',
    'brought': 'bring', 'began': 'begin', 'begun': 'begin', 'kept': 'keep', 'held': 'hold',
    'wrote': 'write', 'written': 'write', 'stood': 'stand', 'heard': 'hear', 'meant': 'mean',
    'met': 'meet', 'ran': 'run', 'paid': 'pay', 'sat': 'sit', 'spoke': 'speak', 'led': 'lead',
    'grew': 'grow', 'grown': 'grow', 'lost': 'lose', 'fell': 'fall', 'fallen': 'fall', 'sent': 'send',
    'built': 'build', 'understood': 'understand', 'drew': 'draw', 'drawn': 'draw', 'broke': 'break',
    'broken': 'break', 'spent': 'spend', 'rose': 'rise', 'risen': 'rise', 'drove': 'drive',
    'driven': 'drive', 'bought': 'buy', 'wore': 'wear', 'worn': 'wear', 'chose': 'choose',
    'chosen': 'choose', 'ate': 'eat', 'eaten': 'eat', 'flew': 'fly', 'flown': 'fly', 'sold': 'sell',
    'swam': 'swim', 'taught': 'teach', 'caught': 'catch', 'fought': 'fight', 'sought': 'seek',
    'threw': 'throw', 'thrown': 'throw', 'knew': 'know', 'known': 'know', 'children': 'child',
    'men': 'man', 'women': 'woman', 'feet': 'foot', 'teeth': 'tooth', 'mice': 'mouse',
    'geese': 'goose', 'better': 'good', 'best': 'good', 'worse': 'bad', 'worst': 'bad',
    'further': 'far', 'farther': 'far', 'data': 'datum', 'criteria': 'criterion',
    'phenomena': 'phenomenon', 'analyses': 'analysis', 'was': 'be', 'were': 'be', 'is': 'be',
    'are': 'be', 'am': 'be', 'been': 'be', 'being': 'be', 'has': 'have', 'had': 'have',
    'does': 'do', 'did': 'do', 'done': 'do',
}

nlp = spacy.load('en_core_web_sm', disable=['parser', 'ner'])
_lem_cache = {}


def lemma(tok):
    if tok in _lem_cache:
        return _lem_cache[tok]
    t = tok.lower().strip("'-")
    if t in IRREG:
        _lem_cache[tok] = IRREG[t]
        return IRREG[t]
    d = nlp(t)
    l = d[0].lemma_ if len(d) == 1 and d[0].lemma_ else t
    l = IRREG.get(l, l)
    _lem_cache[tok] = l
    return l


# ── 코퍼스 ──────────────────────────────────────────────────
tokens = [l.strip().lower().replace('’', "'") for l in open(DATA / 'allwords.csv', encoding='utf-8') if l.strip()]
TOTAL = len(tokens)
FUNC_TOK = sum(1 for t in tokens if t in FUNC)
content_lemmas = [lemma(t) for t in tokens if t not in FUNC]
FREQ = collections.Counter(content_lemmas)
RANK = {w: i + 1 for i, (w, _) in enumerate(FREQ.most_common())}
N_CONTENT = sum(FREQ.values())

# ── 공개 분석 커브 재현(파이프라인 검증) ────────────────────
repro = []
cum = 0
for i, (w, n) in enumerate(FREQ.most_common(), 1):
    cum += n
    if i in (100, 500, 1000, 2000, 3000, 3895, 5891):
        repro.append({'rank': i, 'coverage': round(100 * (FUNC_TOK + cum) / TOTAL, 1)})

# ── 앱 단어 ────────────────────────────────────────────────
words = json.load(open(HERE / 'words.json', encoding='utf-8'))


def content_lemmas_of(entry):
    out = []
    for p in re.findall(r"[a-zA-Z][a-zA-Z'\-]*", entry['word']):
        l = lemma(p)
        if l and l not in FUNC:
            out.append(l)
    return out


cum_set = set()
rows = []
for lv in LEVELS:
    added = set()
    for w in words:
        if w['level'] == lv:
            added.update(content_lemmas_of(w))
    new = added - cum_set
    cum_set |= added
    covered = sum(n for w, n in FREQ.items() if w in cum_set)
    ranks = sorted(RANK[w] for w in added if w in FREQ)
    rows.append({
        'level': lv,
        'entries': sum(1 for w in words if w['level'] == lv),
        'cum_lemmas': len(cum_set),
        'new_lemmas': len(new),
        'lemmas_in_corpus': len(ranks),
        'coverage': round(100 * (FUNC_TOK + covered) / TOTAL, 1),
        'coverage_pct_int': int(round(100 * (FUNC_TOK + covered) / TOTAL, 1) + 0.5),
        'added_pp': round(100 * covered / TOTAL, 1),
        'median_rank': statistics.median(ranks) if ranks else None,
        'q1_rank': ranks[len(ranks) // 4] if ranks else None,
        'q3_rank': ranks[3 * len(ranks) // 4] if ranks else None,
        'share_top1000': round(100 * sum(1 for r in ranks if r <= 1000) / max(1, len(ranks)), 1),
        'share_top3000': round(100 * sum(1 for r in ranks if r <= 3000) / max(1, len(ranks)), 1),
    })

# added_pp: 이 레벨이 새로 더한 커버리지(중복 제외) — 누적 차이로 다시 계산
prev = None
for r in rows:
    r['added_pp'] = round(r['coverage'] - (prev['coverage'] if prev else round(100 * FUNC_TOK / TOTAL, 1)), 1)
    prev = r

out = {
    'corpus': '평가원 수능 영어 2014~2022학년도(듣기 제외) — 98,143토큰, 9,465표현, 6,686표제어',
    'corpus_source': 'github.com/recu3125/2014-2022_CSAT-eng-word-frequency (allwords.csv)',
    'lemmatizer': 'spaCy en_core_web_sm + simplemma + 불규칙 보정표',
    'function_source': FUNC_SRC,
    'total_tokens': TOTAL,
    'function_tokens': FUNC_TOK,
    'function_share': round(100 * FUNC_TOK / TOTAL, 1),
    'content_tokens': N_CONTENT,
    'content_lemmas': len(FREQ),
    'reproduce_curve': repro,
    'levels': rows,
}
json.dump(out, open(HERE / 'coverage.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

print('총 토큰', TOTAL, '· 기능어', FUNC_TOK, '(%.1f%%)' % (100 * FUNC_TOK / TOTAL),
      '· 내용어 표제어', len(FREQ))
print('재현 커브:', [(c['rank'], c['coverage']) for c in repro])
for r in rows:
    print('%-12s 커버리지 %4.1f%% (+%4.1f) 표제어 %4d/코퍼스 %4d 중앙순위 %s' %
          (r['level'], r['coverage'], r['added_pp'], r['cum_lemmas'], r['lemmas_in_corpus'], r['median_rank']))
