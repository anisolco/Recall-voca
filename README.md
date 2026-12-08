# RECALL VOCAB — 판매용 웹앱

영어 단어 6,000개를 에빙하우스 1·3·7·14·30일 복습으로 외우는 **웹앱(PWA)** 입니다.
피클 앱 안의 미니앱(`miniapps/recall-vocab/`)은 그대로 두고, **판매·배포용으로 따로 만든 복사본**입니다.

- 무료 체험: 기초(Level 1) 단어 **60개** — 학습 · 예문 빈칸 시험 · 1일/3일 단기 복습
- PRO 이용권: **등록일부터 90일(3개월)** — 전체 6,000단어 · 7·14·30일 복습 · 오답 노트/대시보드 · 내 단어 · JSON 백업
- 마스터 코드 `ANISOL-MASTER-2026`: 기간 제한 없음(검수·시연용, 판매 금지)

## 첫 실행 온보딩 (4단계)

처음 접속하면(진행 기록이 없을 때) 자동으로 이어집니다. 진행 상태는 저장하지 않고, 마치면 `introSeen`만 남깁니다.

1. **에빙하우스 이론** — 하루면 70%를 잊는 망각곡선 + 1·3·7·14·30일 인출 자극을 쉬운 말로 설명
2. **이론 퀴즈** — 방금 읽은 내용 3문제(정답 해설 포함, 우측 상단 `건너뛰기`)
3. **레벨 테스트** — 20문제 진단으로 내 수준 확인(`레벨 테스트 건너뛰기` 제공). **무료 체험에서는 PRO 기능이라 이 단계를 건너뜁니다.**
4. **사용법** — STEP 1 단어 익히기 · STEP 2 예문 빈칸 시험(3회 오답 시 1일차) · STEP 3 1·3·7·14·30일 복습 → `무료 체험 시작하기`/`학습 시작하기`로 본 화면 진입

이미 본 사용자는 홈 아래쪽 **`학습 원리 보기`** 링크나 설정의 같은 항목에서 탭(이론 · 이론 퀴즈 · 사용법)으로 다시 열 수 있습니다. 기존 학습 기록(`rv_p_*`·`rv_d_*`)과 이용권(`rv_license`)은 그대로 둡니다.

## 홈 바로 시작 — 오늘 복습 + 새 단어

앱을 열면 홈 **맨 위**에 오늘 할 학습이 가장 크게 뜨고, 큰 버튼 하나로 바로 시작합니다.

- 히어로 카드: `오늘 복습 N` + `새 단어 M` 숫자와 `오늘 N+M개` 표시, 큰 파란 버튼 **`복습 N개 + 새 단어 M개 바로 시작`**
- 큰 버튼: 복습이 있으면 **복습(회상 테스트)부터** 시작하고, 복습이 끝나면 같은 흐름에서 **오늘 새 단어 학습 → 예문 빈칸 시험**으로 자동 연결됩니다. 복습이 0개면 새 단어 학습으로 바로 시작합니다.
- 카드 아래 작은 보조 버튼 `복습만 · N개` / `새 단어만 · M개`로 따로 시작할 수 있습니다.
- 오늘 목표를 채운 날에는 `＋10개 더 외우기`, 레벨 단어를 다 만난 날에는 `단어장 보기`로 바뀝니다.
- 기존에 홈 맨 위를 차지하던 `학습 원리 · 사용법` 안내는 홈 아래쪽의 작은 링크로 내려 첫 화면 시선을 가리지 않습니다.

이 폴더는 **배포본만** 담습니다. 빌드·코드 발급 스크립트는 작업 폴더(`work/recall-vocab-web/build/`)에 있고 저장소에는 넣지 않았습니다.

## 파일

```
index.html            화면 뼈대 + PWA/OG 메타
styles.css            실버 픽셀 테마 (miniapps/recall-vocab 스타일 + PRO 화면)
app.js                학습 엔진 + PRO 잠금 + SHA-256 이용권 검증 (코드 원본 없음, 해시만)
words_extra.js        확장 단어 5,700개 (app.js의 기본 300개와 합쳐 6,000)
silver-heart.jpg      실버 픽셀 하트 캐릭터
fonts/Galmuri11.woff2 픽셀 폰트(SIL OFL 1.1, fonts/OFL.txt)
icons/                홈 화면 아이콘 (딥네이비+실버 하트+'단어 정복' 풀블리드, maskable 포함 · 원본 downloads/rv_icon_fusion_1_pixel.png)
og-image.png          링크 공유 카드 1200×630
manifest.json         PWA 매니페스트
sw.js                 오프라인 캐시 (파일 수정 시 CACHE 이름의 v 숫자를 올릴 것)
```

## 공개 주소

- 저장소: **https://github.com/anisolco/Recall-voca** (`main` 브랜치에 배포본이 올라가 있음)
- 앱 주소(예정): **https://anisolco.github.io/Recall-voca/** — GitHub Pages를 켜면 이 주소로 열립니다.
- Pages 켜기: https://github.com/anisolco/Recall-voca/settings/pages → Branch `main` / `/ (root)` → Save
- `index.html`의 `canonical`·`og:url`·`og:image`, `manifest.json`의 `id`가 위 주소에 맞춰져 있습니다.

## 로컬에서 열기

`file://`로 열면 서비스 워커는 동작하지 않지만 앱은 그대로 쓸 수 있습니다. 확인은 로컬 서버를 권합니다.

```bash
cd releases/recall-vocab-web
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

## 배포

- **GitHub Pages**: `anisolco/Recall-voca`의 `main` 브랜치가 이 폴더 내용입니다. Settings → Pages → Branch `main` / `/ (root)`를 한 번 켜면 https://anisolco.github.io/Recall-voca/ 로 배포됩니다. `.nojekyll` 포함됨.
- **Netlify / Cloudflare Pages**: 폴더를 그대로 드래그하거나 빌드 없이 배포.
- 다른 주소로 옮기면 `index.html`의 `og:url`·`canonical`·`og:image`와 `manifest.json`의 `id`를 그 주소로 함께 바꿔 주세요.

## 예문 따라 읽기 (실시간 밑줄)

예문 빈칸 시험에서 보기를 고르면 완성된 예문이 화면에 남고, 발음(TTS)이 읽는 단어에 **밑줄이 실시간으로 그어지며 따라갑니다**. 지나간 단어는 밑줄이 남고, 지금 읽는 단어는 살짝 하이라이트됩니다.

- 시험 피드백 화면: 정답이 채워진 예문 + 정답 단어 강조 + `예문 듣기` 버튼(다시 읽기)
- 학습 완료 화면의 **오답 노트** `예문 보기`: 예문 문장 + `예문 듣기`, `전체 오답 연속 듣기` 중 예문 차례에도 따라갑니다
- 단어 상세(단어장 › 단어 탭)의 예문도 같은 방식으로 읽습니다
- `SpeechSynthesisUtterance`의 `boundary`(word, `charIndex`)로 정확히 맞추고, 250ms 안에 `boundary`가 없는 안드로이드 WebView·기기에서는 글자 수 가중치 타이머가 대신 따라갑니다. 다음 문제로 넘어가거나 다시 들으면 타이머·발화가 함께 정리됩니다.
- 자동재생이 켜져 있으면 예문을 다 읽을 때까지 피드백 화면을 붙잡습니다(최대 5.2초, 화면을 탭하면 바로 다음 문제).

## PRO 설정

1. **구매처 연결**: `app.js`의 `var PRO_BUY_URL`은 RECALL VOCAB PRO 3개월(90일) 이용권 신청 구글 폼의 공개 제출 링크(`https://docs.google.com/forms/d/e/1FAIpQLSdCuAgvHVkgWU6YbHzTGdb76Y-btIOuHDF-pAX6ff-r3UyFww/viewform`)로 연결되어 있습니다. 앱의 PRO 화면과 PRO 카드는 이 주소로 **PRO 이용권 구매 (3개월 · 5,900원)** 버튼을 띄웁니다. 비워 두면 "판매처 연결 준비 중입니다" 안내가 나갑니다. 폼을 새로 만들었을 때만 `build.py`의 `PRO_BUY_URL`을 바꾸고 다시 빌드하세요.
2. **코드 발급/해시**: `work/recall-vocab-web/build/make_codes.py`가 `RV-XXXX-XXXX` 50개와 SHA-256 해시를 만들어
   - `work/recall-vocab-web/build/codes.json` (해시 원본)
   - `downloads/recall_vocab_pro_codes.md` (판매자 보관용 코드표)
   를 갱신합니다. 그다음 `build.py`를 다시 실행하면 해시가 `app.js`에 들어갑니다.
3. **앱 다시 만들기**: `python3 work/recall-vocab-web/build/build.py` — 원본 미니앱 `index.html`을 읽어 이 폴더의 `index.html`·`styles.css`·`app.js`를 다시 만듭니다(직접 고친 부분은 `build.py`에 반영해야 유지됩니다).
4. **아이콘·OG 이미지**: `python3 work/recall-vocab-web/build/make_assets.py`
5. **캐시 갱신**: `sw.js`의 `CACHE = 'recall-vocab-web-v6'` 숫자를 올리세요. 아이콘·매니페스트 주소에는 `?v=3` 캐시 버스팅이 붙어 있습니다.

## 이용권 동작

| 상태 | 화면 | 기능 |
|---|---|---|
| 무료 | 상단 `무료 체험`, 홈에 PRO 카드 | 기초 60단어 학습·시험·1·3일 복습 |
| PRO (3개월) | 상단 `PRO D-77` | 전체 기능, 설정·이용권 화면에 "PRO 이용 중 · 남은 기간 D-77 · 2028.03.07까지" |
| 만료 | 상단 `기간 만료`, 홈에 "3개월 이용권 기간이 만료되었습니다" | 무료 체험 상태로 복귀(학습 기록 유지), 새 코드 등록 안내 |
| 마스터 | 상단 `PRO`, "기간 제한 없음" | 전체 기능, 만료 없음 |

- 코드는 대문자·공백을 정리한 뒤 SHA-256으로 비교하며, 저장되는 것은 해시뿐입니다(`rv_license`).
- 같은 기기에서 이미 쓴 코드는 `rv_used_codes`에 남아 재등록되지 않습니다.
- 백업(JSON)에는 이용권이 포함되지 않아, 백업 파일을 나눠 써도 PRO가 따라가지 않습니다.

## 검증

`python3 work/recall-vocab-web/build/smoke.py` — 로컬 서버 + Playwright 크로미움으로
390×844 · 320×568, 라이트/다크에서 **첫 실행 온보딩 4단계(이론 → 퀴즈 → 레벨 테스트 → 사용법)** · 무료 체험 ·
PRO 잠금 · 코드 등록 · 90일 표시 · 만료 복귀 · 백업/복원 · 콘솔 에러 0 · 가로 넘침 0을 확인하고
`work/recall-vocab-web/shots/`에 스크린샷을 남깁니다(2026-12-08 기준 **253/253 통과**).
결과 요약은 `work/recall-vocab-web/smoke-results.json`.

예문 따라 읽기(실시간 밑줄)는 `python3 work/recall-vocab-web/build/test_reading.py web` —
음성 엔진이 없는 헤드리스 환경에서 `speechSynthesis`를 가짜로 바꿔 **boundary 경로와 fallback 타이머 경로**를
각각 확인합니다(390 라이트 · 320 다크 · 단어 상세 · 오답 노트, 2026-12-08 기준 **33/33 통과**).
`miniapp` 인자로 같은 검사를 `miniapps/recall-vocab/` 원본에 돌립니다.
스크린샷은 `work/recall-vocab-web/shots/reading/`·`reading-web/` 에 있습니다.

홈 바로 시작은 `python3 work/recall-vocab-web/build/verify_home_start_web.py` — 390×844에서 히어로가 스크롤 없이 첫 화면에 있는지,
큰 버튼이 복습 → 새 단어로 이어지는지, 무료 체험·PRO 카드·7·14·30일 잠금이 그대로인지 확인합니다.
스크린샷은 `work/recall-vocab-web/shots/home-start/`.

## 알아 둘 점

- 인증이 브라우저 안에서 이뤄지는 오프라인 방식이라, 같은 코드를 **다른 기기**에서 다시 등록하면 그 기기에서도 90일이 열립니다(같은 기기 재등록은 차단). 판매량이 늘면 서버 검증이나 1회용 코드로 바꾸는 것을 권합니다.
- 학습 기록은 브라우저 `localStorage`에만 저장되고 서버로 보내지 않습니다.
- 원본 `miniapps/recall-vocab/`이 이 웹앱의 소스입니다. 기능은 미니앱에 먼저 넣고 `build.py`로 이 폴더를 다시 만듭니다.
