# 리리 보카 선생님 대시보드 · 학원(구글 시트) 연동 안내

학원 선생님·원장님이 **반별 학생의 오늘 학습·남은 복습·누적 단어**를 한눈에 보고, 독려 문구와 주간 시험지를 바로 만들 수 있는 화면입니다.
구글 계정만 있으면 **비용 0원**으로 실제 학원 데이터를 붙일 수 있습니다.

- 선생님 대시보드: <https://anisolco.github.io/Recall-voca/teacher.html>
- 학생 앱: <https://anisolco.github.io/Recall-voca/>
- 구성 파일: `teacher.html` · `teacher.css` · `teacher.js` (학생 앱 `index.html`/`app.js`와 분리)

---

## 1. 3분 요약

```
[학생 폰]  리리 보카 앱 → 설정 → 🏫 학원·선생님 연동 (URL·반·이름 저장)
     │   앱을 열 때 / 하루 학습을 마칠 때
     ▼
[구글 시트]  Apps Script 웹 앱(doPost) → learning 시트에 학생별 최신 한 줄
     ▲
     │   대시보드가 1분마다 읽기(JSONP, doGet)
[선생님]  teacher.html → 반 필터 · KPI · 학생 표 · 독려 문구 · 시험지
```

- 처음 열면 **샘플 학생 12명**이 보입니다. 지인 원장님께는 이 화면 그대로 시연하면 됩니다.
- `[실제 학원 연동]`에서 웹 앱 URL을 넣으면 그때부터 **실제 학생 데이터**로 바뀝니다.
- 학생이 연동을 넣지 않으면 **아무것도 전송되지 않습니다**(기존과 동일하게 기기 안에만 저장).

---

## 2. 구글 시트 + Apps Script 설정 (한 번만)

1. <https://sheets.new> 로 **새 스프레드시트**를 만듭니다. (이름 예: `리리 보카 학원 학습 현황`)
2. 메뉴 **확장 프로그램 → Apps Script**를 엽니다.
3. 아래 코드를 **전부 붙여넣고** 저장(Ctrl/Cmd+S)합니다.
4. 오른쪽 위 **배포 → 새 배포**
   - 유형: **웹 앱**
   - 설명: `리리 보카 학원 연동`
   - 다음 사용자로 실행: **나**
   - 액세스 권한이 있는 사용자: **모든 사용자**  ← 이게 아니면 대시보드가 읽지 못합니다.
   - **배포** → 권한 승인 → 나온 **웹 앱 URL**(`https://script.google.com/macros/s/AKfy…/exec`)을 복사합니다.
5. 대시보드에서 `[실제 학원 연동]` → **연동 URL**에 붙여넣고 → `[연결 테스트]` → `[저장하고 불러오기]`.
6. `[학생 안내 문구 복사]`로 나온 문구를 카톡으로 학생들에게 보냅니다. 학생은 앱 설정에서 같은 URL과 반·이름을 넣으면 끝입니다.

> 코드를 고친 뒤에는 **배포 → 배포 관리 → 수정 → 새 버전**으로 다시 배포해야 반영됩니다.

### Apps Script 코드 (Code.gs)

```javascript
/** 리리 보카 (RIRI VOCAB) — 학원 학습 현황 시트
 *  설치: 구글 시트 → 확장 프로그램 → Apps Script → 이 코드 붙여넣기 → 저장
 *        → 배포 → 새 배포 → 웹 앱 / 실행: 나 / 액세스: 모든 사용자 → 배포
 *        → 나온 웹 앱 URL(…/exec)을 선생님 대시보드와 학생 앱에 붙여넣기
 */
const SHEET_NAME = 'learning';
const TOKEN = '';  // 학원 코드를 쓰면 같은 값을 넣으세요(비우면 검사 안 함)

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['updatedAt','academy','className','studentName','todayDone','dueCount','totalMastered','streak','todayNew','todayReviews']);
    sh.setFrozenRows(1);
    sh.getRange('A1:J1').setFontWeight('bold').setBackground('#E4EDFC');
  }
  return sh;
}

function truthy_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const name = String(body.studentName || '').trim();
    if (!name) return out_({ ok: false, error: 'studentName' });
    if (TOKEN && String(body.academy || '') !== TOKEN) return out_({ ok: false, error: 'academy' });
    const sh = sheet_();
    const row = [
      new Date(), String(body.academy || ""), String(body.className || ""), name,
      truthy_(body.todayDone), Number(body.dueCount) || 0, Number(body.totalMastered) || 0,
      Number(body.streak) || 0, Number(body.todayNew) || 0, Number(body.todayReviews) || 0
    ];
    const last = sh.getLastRow();
    let target = 0;
    if (last >= 2) {
      const vals = sh.getRange(2, 2, last - 1, 3).getValues();
      for (let i = 0; i < vals.length; i++) {
        if (String(vals[i][0]) === row[1] && String(vals[i][1]) === row[2] && String(vals[i][2]) === row[3]) { target = i + 2; break; }
      }
    }
    if (target) sh.getRange(target, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
    return out_({ ok: true, student: name });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const cb = String(p.callback || '').replace(/[^A-Za-z0-9_.$]/g, '').slice(0, 64);
  let data;
  try {
    const sh = sheet_();
    const last = sh.getLastRow();
    const rows = last >= 2 ? sh.getRange(2, 1, last - 1, 10).getValues() : [];
    if (p.action === 'ping') {
      data = { ok: true, count: rows.length };
    } else {
      const academy = String(p.academy || "");
      const map = {};
      rows.forEach(function (r) {
        const name = String(r[3] || '').trim();
        if (!name) return;
        if (academy && String(r[1] || '') !== academy) return;
        const item = {
          updatedAt: (r[0] instanceof Date) ? r[0].toISOString() : String(r[0]),
          academy: String(r[1] || ""), className: String(r[2] || ""), studentName: name,
          todayDone: truthy_(r[4]), dueCount: Number(r[5]) || 0,
          totalMastered: Number(r[6]) || 0, streak: Number(r[7]) || 0,
          todayNew: Number(r[8]) || 0, todayReviews: Number(r[9]) || 0
        };
        const k = item.academy + "|" + item.className + "|" + name;
        if (!map[k] || new Date(item.updatedAt) > new Date(map[k].updatedAt)) map[k] = item;
      });
      data = { ok: true, students: Object.keys(map).map(function (k) { return map[k]; }), serverTime: new Date().toISOString() };
    }
  } catch (err) {
    data = { ok: false, error: String(err) };
  }
  if (!cb) return out_(data);
  return ContentService.createTextOutput(cb + '(' + JSON.stringify(data) + ');')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}
```

### 시트 열

| 열 | 내용 |
| --- | --- |
| A `updatedAt` | 마지막 전송 시각(학생 기기 기준, ISO) |
| B `academy` | 학원 코드(학생이 넣은 값) |
| C `className` | 반 |
| D `studentName` | 학생 이름 |
| E `todayDone` | 오늘 학습 완료 여부(새 단어 목표 + 복습 0) |
| F `dueCount` | 오늘 남은 복습 단어 수 |
| G `totalMastered` | 누적 외운 단어 수 |
| H `streak` | 연속 학습일 |
| I `todayNew` | 오늘 새 단어 수 |
| J `todayReviews` | 오늘 복습 결과 수 |

학생 한 명 = **한 줄**로 갱신됩니다(이력이 필요하면 `appendRow`로 바꿔 쌓으면 됩니다).

---

## 3. 학생 앱 쪽 동작

- 위치: **설정(≡) → 🏫 학원·선생님 연동** — 조용히 한 줄로만 들어가 있습니다.
- 입력: `학원/시트 연결 URL`, `학원 코드(선택)`, `반`, `학생 이름`.
- 전송 시점: **앱을 열 때 1회** + **학습/복습 세션을 마칠 때마다**.
- 전송 방식: `fetch(mode:'no-cors', keepalive)` — 실패해도 학습 기록·화면에는 영향이 없습니다(마지막 전송 결과만 시트에 표시).
- 전송 항목: 학원 코드·반·이름·오늘 학습 여부·남은 복습 수·누적 단어 수·연속 학습일·오늘 새 단어/복습 수·접속 시각.
  **어떤 단어를 틀렸는지, 내 단어, 정답 기록은 보내지 않습니다.**
- `연동 끊기`를 누르면 즉시 전송이 중단되고, 기존 학습 기록은 그대로 남습니다.
- 무료 체험(PRO 미등록) 학생도 연동은 됩니다.

---

## 4. 대시보드 사용법

| 영역 | 설명 |
| --- | --- |
| 상단 KPI | 전체 학생 수 · 오늘 학습 완료율 · 복습 미완료 인원 · 평균 누적 단어 |
| 반 칩 | `전체 / 고1A / 고2A / 중3심화 …` — 시트에 있는 반이 자동으로 생깁니다 |
| 학생 표 | 학생·반·오늘 학습(✅/🔴)·남은 복습(0개/N개)·누적 암기·연속·최근 접속 |
| 미완료 학생만 | 오늘 학습 전이거나 복습이 남은 학생만 (옆에 인원 표시) |
| 💬 독려 문구 복사 | `[안내] ○○ 학생 오늘 리리 보카 복습 N개 남았어요! 3분만 투자해서 마무리해 주세요 😊` |
| 미완료 전체 문구 복사 | 미완료 학생 전원을 한 번에 카톡 붙여넣기용으로 |
| 학원 단어장 | `단어 뜻` 줄바꿈 붙여넣기 → 세트 저장(최대 20개) |
| 시험지 | 레벨/붙여넣은 단어/저장 세트 · 20~50문항 · 단어→뜻 / 뜻→단어 · 정답지 → 인쇄·PDF |

### 시험지
- A4 2단, 상단에 학원·반·날짜·이름/점수 칸.
- `단어 → 뜻`과 `뜻 → 단어`를 함께 고르면 **같은 단어를 양방향으로** 냅니다(문항 수는 총합).
- `정답지 포함`을 켜면 두 번째 장에 정답지가 인쇄됩니다.
- 미리보기에서 `🖨 인쇄 / PDF 저장` → 브라우저 인쇄 창에서 **PDF로 저장**을 고르면 파일로 받을 수 있습니다.

---

## 5. 문제 해결

| 증상 | 원인 / 해결 |
| --- | --- |
| 대시보드에 “시트를 읽지 못했어요” | 배포 액세스가 **모든 사용자**인지, URL이 `…/exec`인지 확인. 코드 수정 후 **새 버전으로 재배포** 필요 |
| 연결 테스트는 되는데 학생이 안 보임 | 학생이 앱에서 URL·반·이름을 저장했는지 확인. 학원 코드를 시트 `TOKEN`과 똑같이 넣었는지 확인 |
| 학생이 보냈는데 시트가 비어 있음 | 시트 이름이 `learning`인지, 같은 스프레드시트에 붙인 스크립트인지 확인 |
| 학생이 이름을 바꿔 입력 | 시트에 새 줄이 생깁니다(이름이 키). 이름은 정확히 한 번만 넣게 안내 |
| 반 이름이 다름 | 반은 학생이 입력한 글자 그대로입니다(`고1A` vs `고1 A`). 안내 문구로 통일 |

---

## 6. 지금 버전의 한계 (B2B 확장 메모)

- 인증이 없는 **비밀 URL 방식**입니다. 학원 코드(`TOKEN`)로 학원 간 분리는 되지만, 링크를 아는 사람은 읽을 수 있습니다.
- 시트 1개 = 학원 1곳(또는 `academy` 열로 구분). 여러 학원에 팔려면 학원별 시트/코드 발급 + Supabase 등 계정 기반으로 옮기는 편이 안전합니다.
- 대시보드는 **읽기 + 시험지 생성**만 합니다. 숙제·레벨 지정을 학생 앱에 내려보내는 기능은 다음 단계입니다.
