# Google Play 인앱결제 연결 가이드 — 리리 보카 (RIRI VOCAB) (`rv_pro_90d`)

앱 코드는 이미 **플레이 스토어에서 설치한 앱(TWA)에서만** 결제 버튼이 나타나도록 붙어 있습니다.
일반 웹 브라우저(https://anisolco.github.io/Recall-voca/)에서는 지금처럼 구글 폼으로 코드를 사고
코드를 등록하는 흐름 그대로입니다. 이 문서는 **Play Console에서 남은 작업**을 순서대로 정리한 것입니다.

- 상품 ID: **`rv_pro_90d`** · 소모성(consumable) · 90일 이용권
- 결제 방식: Digital Goods API(`getDigitalGoodsService`) + PaymentRequest API
- 결제가 끝나면 앱이 기기에 90일 이용권을 먼저 주고, 그다음 `consume()`으로 상품을 소모 처리합니다
- 저장 위치: 기존 코드 등록과 같은 `localStorage['rv_license']` (새 키 없음)

---

## 0. 지금 상태

| 항목 | 상태 |
| --- | --- |
| 웹앱 코드 (감지·결제·지급·consume·환불 안내) | 완료 · 배포됨 |
| 일반 브라우저 화면 | 이전과 동일 (Play 버튼 없음 · 구글 폼 링크 그대로) |
| Play Console 계정 · 결제 프로필 | **아직 없음 — 여기서부터 시작** |
| 인앱 상품 `rv_pro_90d` 생성 | **해야 함** |
| TWA(AAB) 업로드 · 테스트 트랙 | **해야 함** |
| 실결제 테스트 | 위 작업 뒤 라이선스 테스터로 확인 |

---

## 1. 준비물

1. **Google Play Console 개발자 계정** — https://play.google.com/console
   - 개인 계정은 가입비 25달러(1회)와 신원 확인이 필요합니다.
   - 개인 개발자 계정은 테스트 트랙에 **최소 12명의 테스터를 14일 이상** 유지해야 프로덕션 출시가 가능합니다(2023년 이후 정책). 처음엔 내부 테스트(internal testing, 최대 100명)로 결제만 확인하면 됩니다.
2. **결제 프로필(판매자 계정)** — Play Console › 설정 › 결제 프로필. 사업자/개인 정보, 세금 정보, 정산 계좌를 넣습니다. **이게 없으면 인앱 상품 가격을 저장할 수 없습니다.**
3. **앱 등록** — TWA로 만든 AAB. 아직 없다면 Bubblewrap으로 이 웹앱 주소를 감싸 만들 수 있습니다.
   - `applicationId` 예: `com.anisolco.recallvocab`
   - `startUrl`: `https://anisolco.github.io/Recall-voca/`
   - Digital Asset Links(`assetlinks.json`)를 `https://anisolco.github.io/.well-known/assetlinks.json`에 올려야 주소창이 사라지고 TWA로 인정됩니다. (GitHub Pages는 `anisolco.github.io` 루트 저장소가 필요합니다.)
4. **개인정보처리방침 URL** — 앱 안의 `개인정보 처리방침` 시트 내용을 페이지로도 올려 두고 Play Console 앱 콘텐츠에 입력합니다.
   - 예: `https://anisolco.github.io/Recall-voca/` 의 약관 링크, 또는 별도 Notion/블로그 페이지

---

## 2. Play Console에서 할 일 (순서대로)

### 2-1. 앱 만들기
Play Console › **앱 만들기** → 앱 이름 `리리 보카 (RIRI VOCAB)`, 기본 언어 `한국어`, 앱/게임 `앱`, 무료.
패키지 이름은 AAB를 올릴 때 정해집니다.

### 2-2. 결제 프로필 연결
Play Console › **설정 › 결제 프로필** → 결제 프로필 만들기 → 판매자 유형(개인/사업자) 선택 →
이름·주소·세금 정보·정산 계좌 입력 → **앱에 연결**.
> 결제 프로필이 승인 대기 중이면 인앱 상품의 가격 저장이 막힙니다. 승인 메일을 기다리세요.

### 2-3. 인앱 상품 만들기
Play Console › 해당 앱 › **수익 창출 › 제품 › 인앱 상품** → **상품 만들기**

| 항목 | 넣을 값 |
| --- | --- |
| 상품 ID | **`rv_pro_90d`** (만든 뒤 **변경 불가**) |
| 이름 | `리리 보카 (RIRI VOCAB) PRO 90일 이용권` (최대 55자) |
| 설명 | `전체 6,000단어와 7·14·30일 복습, 오답 노트·대시보드, 내 단어, JSON 백업을 90일 동안 이용합니다.` |
| 가격 | 대한민국 **₩19,900** (앱은 이 값을 그대로 읽어 표시하므로 앱 코드는 고치지 않아도 됩니다) |
| 상태 | **활성** |

> **소모성 상품**: Play Console에는 "소모성" 체크박스가 따로 없습니다. 소모성/비소모성은 **앱이 `consume()`을
> 호출하는지**로 결정됩니다. 이 앱은 결제 직후 `service.consume(purchaseToken)`을 호출하므로, 사용자는 90일이
> 지난 뒤 같은 상품을 다시 살 수 있습니다. `consume()`을 빼면 다시 살 수 없게 되니 빼지 마세요.

가격을 바꾸고 싶으면 Play Console에서 가격만 바꾸면 됩니다(앱 재배포 불필요).

### 2-4. 앱 버전 올리기
TWA AAB를 **내부 테스트** 트랙에 업로드합니다.
- Play Console › 테스트 › **내부 테스트** › 새 버전 만들기 → AAB 업로드 → 출시 노트 작성 → **검토 후 출시**
- 내부 테스트는 심사 없이 몇 분 안에 배포됩니다.

### 2-5. 테스터 · 라이선스 테스터 등록
- **테스터**: 내부 테스트 › 테스터 탭 › 이메일 목록 만들기 → 테스트에 사용할 Google 계정 추가
- **라이선스 테스터**: 설정 › **라이선스 테스트** → 같은 계정 추가.
  라이선스 테스터는 **실제 결제 없이** 테스트 결제가 됩니다(카드 등록 불필요).
- 테스터 계정으로 테스트 링크(내부 테스트 › 참여 링크)를 열어 앱을 설치합니다.

### 2-6. 테스트 결제
1. 테스트 계정으로 Play 스토어에서 앱 설치
2. 앱 실행 → 홈의 `PRO 이용권` 카드 → `Google Play로 결제` 버튼 확인
3. 버튼을 누르면 Play 결제 시트가 뜹니다. 라이선스 테스터는 `테스트 카드`로 결제됩니다.
4. 결제 후 화면이 `PRO 이용 중 · 남은 기간 D-90`으로 바뀌고, `localStorage['rv_license']`에
   `source: "play"`, `sku: "rv_pro_90d"`, `expiresAt`(90일 뒤)가 남습니다.
5. 같은 계정으로 다시 사려면: 개발자 도구에서 `localStorage.removeItem('rv_license')` 후 새로고침,
   또는 만료된 상태를 만들어 버튼을 다시 누릅니다. (소모 처리되었으므로 재구매가 됩니다.)

**디버그 결제(선택)**: Chrome에서 결제 시트를 실제 카드 없이 띄우고 싶으면
`chrome://flags/#enable-debug-for-store-billing` 을 **Enabled**로 바꾸고 Chrome을 재시작합니다.
(Android WebView/TWA에는 이 플래그가 없으므로, TWA 테스트는 라이선스 테스터 방식을 쓰세요.)

### 2-7. 프로덕션 출시 전
- 앱 콘텐츠: 개인정보처리방침 URL, 광고 여부, 콘텐츠 등급, 대상 연령, 데이터 보안 입력
- 스토어 등록정보: 스크린샷, 아이콘, 설명
- 프로덕션 트랙 출시 (개인 개발자 계정은 12명 테스터 14일 조건 확인)

---

## 3. 앱이 하는 일 (코드 요약)

`releases/recall-vocab-web/app.js` 의 `1-c. Google Play 인앱결제` 절:

1. 부팅 시 `'getDigitalGoodsService' in window` 확인 → `await getDigitalGoodsService('https://play.google.com/billing')`
   - 없거나 실패하면 `supported = false` 로 두고 **화면을 전혀 바꾸지 않습니다**(기존 구글 폼 흐름 유지).
2. 성공하면 `service.getDetails(['rv_pro_90d'])` 로 가격을 읽어 `Intl.NumberFormat('ko-KR', {style:'currency'})` 로 표시.
   - 실패하면 **가격 없이 버튼만** 표시.
3. 버튼 클릭 →
   ```js
   new PaymentRequest(
     [{ supportedMethods: 'https://play.google.com/billing', data: { sku: 'rv_pro_90d' } }],
     { total: { label: 'Total', amount: { currency: 'KRW', value: '0' } } }
   ).show()
   ```
4. 성공 응답 → **먼저** `rv_license` 에 90일 지급(`expiresAt = max(기존 만료일, 오늘+90일)`)
   → 그다음 `service.consume(response.details.purchaseToken)` 을 try/catch로 호출
   → `response.complete('success')`
5. `consume` 이 실패해도 이용권은 회수하지 않고 `consumed:false`, `consumeError`, 토큰 앞 12자
   (`purchaseToken`)를 `rv_license` 와 콘솔 경고에 남깁니다. 고객 문의 때 이 값으로 확인합니다.

---

## 4. 자주 막히는 지점

| 증상 | 원인 · 해결 |
| --- | --- |
| 앱에 `Google Play로 결제` 버튼이 안 보인다 | ① 브라우저로 열었다(정상) ② Play에서 설치한 앱이 아니다 ③ `getDigitalGoodsService` 호출이 거부됐다(콘솔의 `[play-billing]` 경고 확인) |
| `getDetails` 가 빈 배열 | 상품 ID 오타(`rv_pro_90d`), 상품이 **활성**이 아님, 앱 버전이 아직 테스트 트랙에 배포되지 않음, 결제 프로필 미승인 |
| 결제 시트는 뜨는데 `purchaseToken` 이 없다 | Play 결제 응답 형식 문제. 이 앱은 토큰이 없어도 지급하고 `consumeError` 에 남깁니다 — 콘솔 로그를 확인하세요 |
| 결제했는데 또 살 수 있다 / 또 결제된다 | `consume()` 이 실패한 경우입니다. `rv_license.consumed=false`·`consumeError` 확인. Play Console › 주문 관리에서 주문 상태를 보고, 필요하면 Google Play 고객센터에 문의 |
| 가격이 앱에 안 나온다 | `getDetails` 실패. 버튼은 정상 동작하므로 결제는 됩니다. 상품 활성 상태·앱 배포 상태를 확인 |
| 테스트 결제가 실제로 청구된다 | 라이선스 테스터에 계정이 없습니다. 설정 › 라이선스 테스트에 추가하세요 |
| `Digital Goods API requires a secure context` | `https://` 로 열려야 합니다(GitHub Pages는 https, OK) |
| 결제 후에도 예전 화면이 보인다 | 서비스 워커 캐시. 이번 배포에서 `sw.js` CACHE를 v20으로 올렸습니다(이후 v21). 그래도 남으면 브라우저 데이터 삭제 또는 앱 재설치 |
| 주소창이 그대로다(TWA 아님) | `assetlinks.json` 누락/오타. `https://anisolco.github.io/.well-known/assetlinks.json` 이 200으로 열리는지 확인 |

---

## 5. 환불

- 결제·환불은 **Google Play**가 처리합니다. 앱 안 결제 버튼 아래에
  "결제는 Google Play를 통해 처리되며, 환불은 Google Play 고객센터에서 요청할 수 있습니다" 안내가 있습니다.
- 사용자가 환불하면 Play가 주문을 취소합니다. **앱은 서버가 없어 환불을 자동으로 감지하지 못합니다.**
  (그래서 기기에 준 이용권은 그대로 남습니다.) 환불이 잦아지면 Play Console › 주문 관리에서 확인하고,
  필요하면 이후 버전에서 서버 검증을 붙이세요.
- 기존 코드 판매(구글 폼)의 환불 정책은 앱 안 `이용약관 · 환불정책` 시트 그대로입니다.

---

## 6. 검증

```bash
# 두 앱의 Play 결제(모의) 검증 — 74개 항목
python3 "handoffs/🔐-인앱결제-플레이-빌링-연동-모듈-준비/verify/play_billing_check.py"

# 일반 브라우저 화면이 이전과 같은지(픽셀 비교) 스크린샷
python3 "handoffs/🔐-인앱결제-플레이-빌링-연동-모듈-준비/verify/shots.py" /workspace/releases/recall-vocab-web after-rv
```

- `window.RV_PLAY.state()` — 감지·가격 상태 확인(검증용)
- `window.RV_PLAY.grant(token)` — 90일 지급만 실행(검증용, 화면에서 쓰지 않음)

---

## 7. 되돌리기

- 결제 버튼을 급히 없애려면 `app.js` 의 `playReady()` 를 `return false` 로 바꿔 배포하면 됩니다
  (일반 브라우저 화면과 같아집니다).
- 상품을 내리려면 Play Console › 인앱 상품 › `rv_pro_90d` › **비활성화**.
  이미 산 사용자의 90일 이용권은 기기에 남아 있으므로 회수되지 않습니다.
