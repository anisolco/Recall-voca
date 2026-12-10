#!/usr/bin/env python3
"""RECALL VOCAB 원본에서 단어·레벨 목록을 뽑아 words.json 으로 저장한다.

사용: python3 tools/coverage/extract_words.py
결과: tools/coverage/words.json  ([{id, word, level}, ...] 7,200개)
"""
import json
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent                      # releases/recall-vocab-web
SRC = ROOT.parent.parent / 'miniapps/recall-vocab'   # 워크스페이스의 miniapps/

FILES = ['index.html', 'words_extra.js', 'words_idioms.js', 'words_essential.js', 'words_advanced.js']
ENTRY = re.compile(r"\{ id:'([^']*)', word:'([^']*)'(.{0,600}?)level:'([a-z]+)'", re.S)


def main():
    words = []
    for fn in FILES:
        text = (SRC / fn).read_text(encoding='utf-8')
        for m in ENTRY.finditer(text):
            words.append({'id': m.group(1), 'word': m.group(2), 'level': m.group(4)})
    out = HERE / 'words.json'
    out.write_text(json.dumps(words, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    counts = {}
    for w in words:
        counts[w['level']] = counts.get(w['level'], 0) + 1
    print('총 %d개' % len(words), counts)


if __name__ == '__main__':
    main()
