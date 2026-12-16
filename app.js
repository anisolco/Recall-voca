(function(){
  'use strict';

  /* ═══════════════ 1. 단어 데이터 ═══════════════ */

  /* grade = 수록 단어 난이도에 맞춘 초1~고3 학년 수준. 마스터 레벨(Lv.1~6)과는 별개다.
     cov = 이 레벨까지 마쳤을 때 평가원 수능 영어 지문에서 덮이는 단어 비율(%).
     계산 방법·자료는 docs/suneung-coverage.md 에 있다. 학년대와 커버리지 모두 참고용 추정치다. */
  var LEVELS = [
    { key:'basic',        en:'Basic',        ko:'기초', grade:'초1~초4', cov:68 },
    { key:'beginner',     en:'Beginner',     ko:'초급', grade:'초5~중1', cov:81 },
    { key:'intermediate', en:'Intermediate', ko:'중급', grade:'중2~고1', cov:85 },
    { key:'advanced',     en:'Advanced',     ko:'고급', grade:'고2~고3', cov:86 },
    { key:'expert',       en:'Expert',       ko:'심화', grade:'고3 심화', cov:87 }
  ];

  /* 레벨 6 숙어·구동사 — words_idioms.js 가 읽혀 있을 때만 목록에 더한다.
     (파일이 없거나 테스트처럼 읽지 않는 경우에는 기존 5레벨 그대로 동작한다.) */
  if (typeof window !== 'undefined' && window.RV_IDIOMS && window.RV_IDIOMS.length) {
    LEVELS.push({ key:'idiom', en:'Idioms', ko:'숙어', grade:'수능 숙어', cov:88 });
  }

  /* 레벨 7 필수 보충 — 평가원 수능 기출 상위 빈도인데 앱에 없던 411단어.
     words_essential.js 가 읽혀 있을 때만 목록에 더한다. */
  if (typeof window !== 'undefined' && window.RV_ESSENTIAL && window.RV_ESSENTIAL.length) {
    LEVELS.push({ key:'essential', en:'Essential', ko:'필수', grade:'수능 빈출', cov:92 });
  }

  /* 레벨 8 고난도 — 평가원 수능 기출 2,601위 이후 미수록 고난도 1,140단어.
     words_advanced.js 가 읽혀 있을 때만 목록에 더한다. */
  if (typeof window !== 'undefined' && window.RV_ADVANCED && window.RV_ADVANCED.length) {
    LEVELS.push({ key:'hard', en:'Advanced+', ko:'고난도', grade:'수능 고난도', cov:93 });
  }

  var LEVEL_MAP = {};
  for (var li = 0; li < LEVELS.length; li++) { LEVEL_MAP[LEVELS[li].key] = LEVELS[li]; }


  /* ═══════════════ 방문 통계 (GoatCounter) ═══════════════
     쿠키·개인 식별자는 쓰지 않고 퍼널 단계 이름만 셉니다.
     광고 차단기·오프라인·count.js 미로드 상태에서도 오류 없이 넘어갑니다. */
  var TRACK_SEEN = {};
  function trackEvent(ev, key) {
    try {
      if (!ev) return;
      if (key !== undefined && key !== null) {
        var k = ev + ':' + key;
        if (TRACK_SEEN[k]) return;
        TRACK_SEEN[k] = true;
      }
      var gc = (typeof window !== 'undefined') ? window.goatcounter : null;
      if (gc && typeof gc.count === 'function') {
        gc.count({ path: ev, title: ev, event: true });
      }
    } catch (e) { /* 통계 실패는 앱 동작에 영향을 주지 않습니다 */ }
  }

  /* ═══════════════ 1-b. PRO 이용권 (판매용) ═══════════════ */

  /* 구매처 주소. 리리 보카(RIRI VOCAB) PRO 3개월(90일) 이용권 신청 구글 폼(공개 제출 링크).
     비어 있으면 앱은 "판매처 연결 준비 중" 안내를 보여 줍니다. */
  var PRO_BUY_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdCuAgvHVkgWU6YbHzTGdb76Y-btIOuHDF-pAX6ff-r3UyFww/viewform';

  /* 무료 체험: 레벨 테스트로 진단된 내 레벨의 처음 60개(아직 진단 전이면 기초).
     학습·예문 빈칸 시험·1일차/3일차 단기 복습까지 열려 있습니다. */
  var FREE_WORD_LIMIT = 60;

  /* 판매용 코드는 모두 등록일부터 90일(3개월) 이용권이다.
     검수용 마스터 코드는 배포본에서 완전히 뺐다 — 코드 원본도, 그 해시도 두지 않는다. */
  var TERM_DAYS = 90;

  var LICENSE_KEY = 'rv_license';
  var USED_KEY = 'rv_used_codes';
  var PRO_FEATURES = [
    { key:'words',  title:'전체 8,751단어', desc:'기초·초급·중급·고급·심화·숙어·필수·고난도 8개 레벨 전부 해금' },
    { key:'custom', title:'내 단어 추가', desc:'업무·전공 단어를 직접 넣고 같은 방식으로 복습' },
    { key:'review', title:'오답 복습 · 장기기억 대시보드', desc:'오답 노트, 7·14·30일 복습, 통계 대시보드' },
    { key:'backup', title:'JSON 백업 · 복원', desc:'기기를 바꿔도 학습 기록·복습 일정 그대로' }
  ];

  var SVG_LOCK = '<svg class="ico-px" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="3" y="1" width="6" height="1"/><rect x="2" y="2" width="1" height="3"/><rect x="9" y="2" width="1" height="3"/>' +
    '<rect x="1" y="5" width="10" height="6"/><rect x="5" y="6" width="2" height="3" fill="#F7FBFF"/><rect x="5" y="9" width="2" height="1" fill="#F7FBFF"/></svg>';

  /* 앱에는 코드 원본이 아니라 SHA-256 해시만 넣는다. 원본 목록은 판매자 보관용 문서에 있다. */
  var PRO_CODE_SHA256 = [
    '49ebca4704e1345e14033c3c380de0f975af02e038f2401e696533c2cd05f2ba',
    'c09c25220586f57a811d9c8d1ce993226da4c010057669500a8a4e57c26d400a',
    '0edcc24e3e8c60007e51dccd407958c4d178f3ce9bb222e120832e70ee1b5b62',
    '9bd8516c2ad617f02a5158127c1f847be0b8244fa057588b09a402a85a32ba3f',
    '3b8d9d0b3d3f72ced1d548986f0deaf0925b969a5e8699a792f3077c3db5ee39',
    '6788eb6ce8ef73881672745ccbeaef99055b20b1443c1c6cbff84cc13ff3fcad',
    '544ecc058622491e6a328427db90609eb9cec88c712698e44efa2da7a3314ab3',
    '48f87b58f0ef047cf1ca355ab9bcdfa5d414df041bb05b29dbc8ecc30a4f225d',
    '8f128318e733995948233c9f432e047e4eff77a090ee1b38ea23f533b31468aa',
    '42e4e9cc5974cb19d0cba6f0d3128f73d7849cc2463bc44e62c2311f73015bd1',
    '34fe1a52f3f41150ebe4431e525c92eaa175c4b8ee0a70035ab551c930e051a3',
    'd6940797280cc022204b6abfaeb9d5d510ff3765b009eee7b69d6109c73a829e',
    'cc8976424e9887e694f9fdcefdda39ac3fd4af903083d77ee85365c360b1ec75',
    '984351111fef29dfd689b41fb80b84313bab8e39f24905d750dbea748f226c68',
    'fe88c5832ec2c3b7e021634039735e86e2f7a6545dd1bdd7a4954d092fc14c0c',
    'afe8483ed0957c1633e55c448a86277d8c0012d7f55b5f6f5165edf0c862dd03',
    'e5a3c57a95b24133601010a548e4151992bea2c667a2f16c4f2c9950f2073dc7',
    '640f5439575cbe685aed575913e06f3d8ada140c4a65985d8dedbfb0844877ba',
    '9766b511ccbe99a331237ad1515ab3daa62afae1354fdf611733eb1ba5590f91',
    '8583572e6fd5568af9692bed674e30338658c5cf4bfa32d872ceb0a71ec98770',
    '22522566f9335aefb3d79ec9f7263ff18a642d072ed6a46d99e56de378c6b915',
    '940e1cfcfb85183861626b7d7d169c7e393e113c2f8663d7ed4dd40769b8deb6',
    '3341336ecaeacc37b87df907423dad5cf5017069b16c6be1e98bce641d1ed700',
    '08d40b2922c919cef5929e4511046c8ea18ca250f99439b8f3ca8d0d9668a08b',
    '449e4bff8d7a0605e55201bab885f1b7d420f9223af0fab45c95dff5e0d00d09',
    'fa7a37502d62a1d953bae375276604fe203eed530401fae17c6854173b9a1909',
    '2ad47b333cd21827b1cdbe017507dcba05003ccd16a0a5aee9ca07b73488e949',
    'e87d982c59cc5c5c15978dd03e230af827a9c70fdd8aa912b0873858461567e0',
    'f38e7fb7e1f778e3ebe1b06d882a3e41d19c09d444510d4d0dbfe5f06d9c2ff1',
    '86ecf958460a158cfd7ac56ff5d8cd1af0837123cc9cdae3d0c84f6fc68a87ca',
    '0909e970604b798b8b95c760c30ba4ea093a23e4d349e0a3c1039e017a2746e6',
    'dd4d5205389f78f5dceff38177bab9ee9955f84bdaa14e515662b59d41ca6b73',
    '68ecaa1d0ffcd164ac10681d458dfd6a6d05aa675e15ec519feca39236bc2e9b',
    '876452d7938eff1c7b07653d3260ee0f765071693c3d1918e259e836b61335ce',
    '42ac3edce69d065dadd4be9d8ade7f0d36b7db81e2f421f1d26ff1202b010a63',
    'e1068f4656585306617d316ce8d110efb8f2e3db74f2f62caa9edc4aaa3c9758',
    '773504e402c107b8279318f7a5bdbbbaf740da0fcdeb4496fc4bf774a30c2064',
    'abca5079c62e11351a664e2bbbb4c1cb02b9dce20a49f5b170fbf710ea729e30',
    '1e3ddbe2a3962624ea4d667240f1da0b1ab203e83adf6f24af581df797b7f986',
    'a840d281af8d47f55d61a3e10fc7cba5a3d6ff845c972ea5704da5e655db3a99',
    '3878b36767d993ff7a794ec41716b3231f74fdb86f1e1df1cceb8fde1b880644',
    '7f44391dbe08a1fa4cb66d4be2549349ade0d8ee1122c2bfcc69fc027b4cd5c2',
    'a3446240d775ee9cbbf73994c573ee529bc49bcc8645d6dae8ed848ad5024cc8',
    '687520b2f6c71efffc072c03c2be458062049c0b846d48d9faf6b954b199bff1',
    '5cbf6e40d2d42e17ac226bd7862b6373bda264ff5ea1a840785188fae027aa27',
    '2f4fcc7ca2b9b273312fc089b25e17e5c6b468aa55a8c72c70e79612f802367d',
    '76b225230a25849668c837697423a1939e68e1fe620b509edd178567030438b4',
    '8016968b85a9c8f87f12f7fa51e55cf4ef6d597cd100800cc188b27f459d3092',
    '875bbb2cb523859ba6fedbdfe3ef86ab6e8fbb1791e33eb49e7ceebbc66a4051',
    '5aadd371c066afa78fc2ae7d83a663d7737f4923752f91a0c019da8ebb12ad0d'
  ];

  /* SHA-256 (순수 JS). file:// 로 열어도 검증되도록 crypto.subtle 없이 계산한다. */
  function sha256Hex(text) {
    var K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var bytes = [], i;
    for (i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63)); }
      else if (c < 0xd800 || c >= 0xe000) { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); }
      else {
        i += 1;
        c = 0x10000 + (((c & 0x3ff) << 10) | (text.charCodeAt(i) & 0x3ff));
        bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var sh = 56; sh >= 0; sh -= 8) bytes.push(Math.floor(bitLen / Math.pow(2, sh)) & 0xff);

    function ror(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var off = 0; off < bytes.length; off += 64) {
      var w = [];
      for (var t = 0; t < 16; t++) {
        w[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
      }
      for (var t2 = 16; t2 < 64; t2++) {
        var s0 = ror(w[t2 - 15], 7) ^ ror(w[t2 - 15], 18) ^ (w[t2 - 15] >>> 3);
        var s1 = ror(w[t2 - 2], 17) ^ ror(w[t2 - 2], 19) ^ (w[t2 - 2] >>> 10);
        w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], cc = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t3 = 0; t3 < 64; t3++) {
        var S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[t3] + w[t3]) | 0;
        var S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
        var maj = (a & b) ^ (a & cc) ^ (b & cc);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0; d = cc; cc = b; b = a; a = (temp1 + temp2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    function hex(n) { var s = (n >>> 0).toString(16); while (s.length < 8) s = '0' + s; return s; }
    var out = '';
    for (var k = 0; k < 8; k++) out += hex(H[k]);
    return out;
  }

  function normalizeProCode(code) {
    return String(code === null || code === undefined ? '' : code).trim().toUpperCase();
  }
  function proCodeHash(code) { return sha256Hex(normalizeProCode(code)); }

  /* 저장된 이용권. 해시가 목록에 있고 기간이 남아 있을 때만 PRO로 인정한다
     (저장값을 손으로 바꿔도 목록에 없는 해시는 열리지 않는다). */
  var license = null;
  var usedCodes = {};
  function loadLicense() {
    var saved = STORE.get(LICENSE_KEY, null);
    license = (saved && typeof saved === 'object' && typeof saved.hash === 'string') ? saved : null;
    var used = STORE.get(USED_KEY, null);
    usedCodes = (used && typeof used === 'object') ? used : {};
  }
  function nowMs() { return (new Date()).getTime(); }
  function isLifetime() { return !!(license && license.lifetime === true); }
  function expiryMs() {
    if (!license || !license.expiresAt) return 0;
    var t = Date.parse(license.expiresAt);
    return isFinite(t) ? t : 0;
  }
  function isPro() {
    if (!license || license.plan !== 'pro') return false;
    /* 이미 기기에 저장된 「기간 제한 없음」 이용권은 그대로 인정한다(새로 넣는 경로는 없다). */
    if (isLifetime()) return true;
    /* 인앱결제(Google Play)로 산 이용권은 코드 해시가 없고 source가 'play'다. 만료일만 본다. */
    if (license.source === 'play') return expiryMs() > nowMs();
    if (PRO_CODE_SHA256.indexOf(license.hash) < 0) return false;
    return expiryMs() > nowMs();
  }
  /* 기간이 끝난 이용권(새 코드를 넣어야 하는 상태) */
  function licenseExpired() {
    return !!(license && license.plan === 'pro' && !isLifetime() && expiryMs() > 0 && expiryMs() <= nowMs());
  }
  function daysLeft() {
    if (!isPro() || isLifetime() || !expiryMs()) return 0;
    return Math.max(0, Math.ceil((expiryMs() - nowMs()) / 86400000));
  }
  function fmtDotISO(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (!isFinite(d.getTime())) {
      var p = String(iso).slice(0, 10).split('-');
      return p.length === 3 ? (p[0] + '.' + p[1] + '.' + p[2]) : '';
    }
    /* 사용자 기기 시간대 기준 날짜로 보여 준다. */
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  }
  function licenseDateText() { return license ? fmtDotISO(license.activatedAt) : ''; }
  function licenseExpiryText() { return license ? fmtDotISO(license.expiresAt) : ''; }
  /* 「PRO 이용 중 · 남은 기간 D-77」 처럼 보여 줄 한 줄 */
  function licenseTermText() {
    if (!license) return '';
    if (isLifetime()) return 'PRO 이용 중 · 기간 제한 없음';
    if (isPro()) return 'PRO 이용 중 · 남은 기간 D-' + daysLeft();
    return '3개월 이용권 만료';
  }
  function markCodeUsed(h) {
    if (!h) return;
    if (!usedCodes[h]) usedCodes[h] = { firstAt: new Date().toISOString() };
    STORE.set(USED_KEY, usedCodes);
  }

  function applyProCode(raw) {
    var code = normalizeProCode(raw);
    if (!code) return { ok: false, msg: '이용권 코드를 입력해 주세요.' };
    if (isPro()) {
      return { ok: false, msg: '이미 PRO 이용 중이에요' + (isLifetime() ? ' (기간 제한 없음).' : ' · 남은 기간 D-' + daysLeft() + '.') +
        ' 기간이 끝난 뒤에 새 코드를 등록해 주세요.' };
    }
    var h = sha256Hex(code);
    if (PRO_CODE_SHA256.indexOf(h) < 0) {
      return { ok: false, msg: '코드를 확인해 주세요. 판매처에서 받은 코드를 그대로 입력해야 해요.' };
    }
    var now = new Date();
    if (usedCodes[h]) {
      return { ok: false, msg: '이미 사용한 이용권 코드예요(' + fmtDotISO(usedCodes[h].firstAt) + ' 등록). 기간이 끝나면 새 코드를 등록해 주세요.' };
    }
    var end = new Date(now.getTime() + TERM_DAYS * 86400000);
    license = { plan: 'pro', hash: h, activatedAt: now.toISOString(), expiresAt: end.toISOString(), lifetime: false };
    markCodeUsed(h);
    STORE.set(LICENSE_KEY, license);
    settings.premium_status = true;
    saveSettings();
    rebuildWords();
    syncProChip();
    renderAllViews();
    return { ok: true, msg: '3개월 이용권이 활성화되었어요. ' + licenseExpiryText() + '까지 전체 8,751단어가 열립니다.' };
  }

  function renderAllViews() {
    renderHome();
    renderLearn();
    renderList();
    renderStats();
  }

  function syncProChip() {
    var el = document.getElementById('pro-chip');
    var label = document.getElementById('pro-chip-label');
    var pro = isPro();
    var expired = licenseExpired();
    if (el) {
      el.className = 'pro-chip' + (pro ? (isLifetime() ? ' is-pro is-lifetime' : ' is-pro') : (expired ? ' is-expired' : ''));
      el.setAttribute('aria-label', pro ? (licenseTermText()) : (expired ? '3개월 이용권 기간 만료 · 새 이용권 등록' : 'PRO 이용권 안내'));
    }
    if (label) {
      if (pro) label.textContent = isLifetime() ? 'PRO' : 'PRO D-' + daysLeft();
      else label.textContent = expired ? '기간 만료' : '무료 체험';
    }
  }

  /* 이용권 기간이 화면을 켜 둔 사이 끝나면 잠금 상태로 되돌린다. */
  var expiryNotified = false;
  function watchLicenseExpiry() {
    setInterval(function () {
      if (expiryNotified) return;
      if (!licenseExpired()) return;
      expiryNotified = true;
      rebuildWords();
      syncProChip();
      renderAllViews();
      toast('3개월 이용권 기간이 만료되었습니다. 새 이용권을 입력해 주세요.');
    }, 30000);
  }


  /* ═══════════════ 1-c. Google Play 인앱결제 (Digital Goods API + PaymentRequest) ═══════════════

     * 일반 웹 브라우저에서는 아무 것도 달라지지 않는다. 'getDigitalGoodsService'가 있는 환경
       (플레이 스토어에서 설치한 앱 · TWA)에서만 PRO 화면에 「Google Play로 결제」가 나타난다.
     * 상품은 소모성 90일 이용권 rv_pro_90d 하나. 가격은 Play Console이 정하므로 여기에 적지 않고
       getDetails()가 돌려준 값을 Intl.NumberFormat으로 그때그때 보여 준다.
     * 결제가 끝나면 코드 등록과 똑같은 rv_license 키에 같은 모양(plan·activatedAt·expiresAt)으로
       이용권을 남긴다. 그래서 코드로 연 이용권과 인앱결제로 산 이용권이 같은 방식으로 동작한다.
     * 소모 처리(consume)가 실패해도 이미 준 이용권은 회수하지 않고, 토큰 앞자리와 실패 시각을
       라이선스 기록과 콘솔에 남겨 고객 문의 때 확인할 수 있게 한다. */

  var PLAY_SKU = 'rv_pro_90d';
  var PLAY_SERVICE_ID = 'https://play.google.com/billing';
  var PLAY_METHOD = 'https://play.google.com/billing';
  var PLAY_REFUND_NOTE = '결제는 Google Play를 통해 처리되며, 환불은 Google Play 고객센터에서 요청할 수 있습니다';

  var play = { checked: false, supported: false, service: null, details: null, busy: false, msg: '', msgType: '' };
  var proSheetFeature = '';

  function playReady() {
    return !!(play.checked && play.supported && play.service);
  }

  /* getDetails()의 price({currency, value})를 화면 문구로. 값이 없으면 빈 문자열. */
  function playPriceText() {
    var price = play.details && play.details.price;
    if (!price || price.value === null || price.value === undefined || price.value === '') return '';
    var value = Number(price.value);
    if (!isFinite(value)) return '';
    var currency = price.currency || 'KRW';
    try {
      return new Intl.NumberFormat('ko-KR', { style: 'currency', currency: currency, maximumFractionDigits: 0 }).format(value);
    } catch (e) {
      return (currency === 'KRW') ? value.toLocaleString('ko-KR') + '원' : (String(price.value) + ' ' + currency);
    }
  }

  /* 기능 감지 — 없거나 실패하면 supported=false로 두고 화면은 지금과 똑같이 둔다. */
  function detectPlayBilling() {
    if (typeof window === 'undefined' || !('getDigitalGoodsService' in window)) {
      play.checked = true;
      play.supported = false;
      return;
    }
    var pending;
    try {
      pending = window.getDigitalGoodsService(PLAY_SERVICE_ID);
    } catch (e) {
      play.checked = true;
      play.supported = false;
      console.warn('[play-billing] getDigitalGoodsService 예외 — 웹 결제 흐름을 그대로 씁니다', e);
      return;
    }
    if (!pending || typeof pending.then !== 'function') {
      play.checked = true;
      play.supported = false;
      return;
    }
    pending.then(function (service) {
      play.service = service || null;
      play.supported = !!(service && typeof service.consume === 'function');
      play.checked = true;
      return loadPlayDetails();
    }, function (err) {
      play.service = null;
      play.supported = false;
      play.checked = true;
      console.warn('[play-billing] 이 환경에서는 Play 결제를 쓸 수 없어요 — 웹 결제 흐름을 그대로 씁니다', err);
    }).then(function () {
      refreshPlaySheet();
    }, function () {
      refreshPlaySheet();
    });
  }

  /* 상품 정보(가격·이름). 실패하면 가격 없이 버튼만 둔다. */
  function loadPlayDetails() {
    var service = play.service;
    if (!service || typeof service.getDetails !== 'function') return;
    var pending;
    try {
      pending = service.getDetails([PLAY_SKU]);
    } catch (e) {
      console.warn('[play-billing] getDetails 예외 — 가격 없이 버튼만 표시', e);
      return;
    }
    if (!pending || typeof pending.then !== 'function') return;
    return pending.then(function (list) {
      var item = (list && list.length) ? list[0] : null;
      play.details = item || null;
    }, function (err) {
      play.details = null;
      console.warn('[play-billing] 상품 정보를 가져오지 못했어요 — 가격 없이 버튼만 표시', err);
    });
  }

  /* 감지·결제 상태가 바뀌면 열려 있는 PRO 시트만 다시 그린다(입력하던 코드는 살린다). */
  function refreshPlaySheet() {
    if (sheetMode !== 'pro') return;
    if (!document.getElementById('sheet-body')) return;
    var input = document.getElementById('pro-code-input');
    var keep = input ? input.value : '';
    document.getElementById('sheet-body').innerHTML = proSheetHTML(proSheetFeature);
    var next = document.getElementById('pro-code-input');
    if (next && keep) next.value = keep;
    bindProCodeInput();
  }

  function bindProCodeInput() {
    var input = document.getElementById('pro-code-input');
    if (input && input.addEventListener) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submitProCode(); }
      });
    }
  }

  /* 결제 성공 → 1) 이 기기에 먼저 90일 지급(만료일은 max(기존 만료일, 오늘+90일)) */
  function playGrantLicense(token) {
    var t = nowMs();
    var base = 0;
    if (license && license.plan === 'pro' && !isLifetime()) {
      var prev = expiryMs();
      if (prev > t) base = prev;
    }
    var end = Math.max(base, t + TERM_DAYS * 86400000);
    var rec = {
      plan: 'pro', hash: '', source: 'play', sku: PLAY_SKU,
      activatedAt: new Date(t).toISOString(),
      expiresAt: new Date(end).toISOString(),
      lifetime: false,
      purchaseToken: token ? String(token).slice(0, 12) : '',
      consumed: false
    };
    license = rec;
    STORE.set(LICENSE_KEY, license);
    settings.premium_status = true;
    saveSettings();
    rebuildWords();
    syncProChip();
    renderAllViews();
    return rec;
  }

  /* 2) 그다음 consume. 실패해도 지급한 이용권은 회수하지 않고 기록만 남긴다. */
  function playConsumeToken(token, rec, response) {
    var head = token ? String(token).slice(0, 12) : '';
    function completePayment() {
      if (!response || typeof response.complete !== 'function') return;
      try { response.complete('success'); } catch (e) { /* 결제 창 정리는 실패해도 넘어간다 */ }
    }
    function done(ok, err) {
      if (license === rec) {
        rec.consumed = !!ok;
        if (head) rec.purchaseToken = head;
        if (!ok) {
          rec.consumeError = new Date().toISOString() + ' ' +
            (err && (err.name || err.message) ? String(err.name || err.message) : 'consume 실패');
        }
        STORE.set(LICENSE_KEY, license);
      }
      if (!ok) {
        console.warn('[play-billing] consume 실패 — 이용권은 그대로 두고 기록만 남깁니다 · purchaseToken 앞자리 ' +
          (head || '(없음)') + ' · ' + (err && err.message ? err.message : err), err);
      }
    }
    if (!token) { done(false, new Error('purchaseToken 없음')); completePayment(); return; }
    var pending;
    try {
      pending = play.service.consume(token);
    } catch (e) {
      done(false, e); completePayment(); return;
    }
    if (!pending || typeof pending.then !== 'function') { done(true, null); completePayment(); return; }
    pending.then(function () {
      done(true, null); completePayment();
    }, function (err) {
      done(false, err); completePayment();
    });
  }

  /* 「Google Play로 결제」 — PaymentRequest.show() → 지급 → consume */
  function playBuyPro() {
    if (play.busy || !playReady()) return;
    if (typeof window === 'undefined' || typeof window.PaymentRequest !== 'function') return;
    play.busy = true;
    play.msg = 'Google Play 결제 창을 여는 중이에요…';
    play.msgType = '';
    refreshPlaySheet();
    var request;
    try {
      request = new window.PaymentRequest(
        [{ supportedMethods: PLAY_METHOD, data: { sku: PLAY_SKU } }],
        { total: { label: 'Total', amount: { currency: 'KRW', value: '0' } } }
      );
    } catch (e) {
      play.busy = false;
      play.msg = '결제를 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      play.msgType = 'err';
      console.warn('[play-billing] PaymentRequest 생성 실패', e);
      refreshPlaySheet();
      return;
    }
    request.show().then(function (response) {
      var token = (response && response.details && response.details.purchaseToken) ? String(response.details.purchaseToken) : '';
      var rec = playGrantLicense(token);
      play.busy = false;
      play.msg = '';
      play.msgType = '';
      openProSheet('');
      toast('Google Play 결제가 끝났어요. ' + licenseExpiryText() + '까지 PRO가 열립니다.');
      playConsumeToken(token, rec, response);
    }, function (err) {
      play.busy = false;
      var canceled = !!(err && (err.name === 'AbortError' || err.code === 2 || /cancel/i.test(String(err.message || ''))));
      play.msg = canceled ? '결제를 취소했어요. 필요할 때 다시 눌러 주세요.'
                          : '결제를 마치지 못했어요. 잠시 뒤 다시 시도해 주세요.';
      play.msgType = canceled ? '' : 'err';
      if (!canceled) console.warn('[play-billing] 결제 실패', err);
      refreshPlaySheet();
    });
  }

  /* 검증용 읽기 창구 (window.RV_SFX_LOG·RV_GAME과 같은 결). 화면은 이 값을 쓰지 않는다. */
  try {
    if (typeof window !== 'undefined') {
      window.RV_PLAY = {
        sku: PLAY_SKU,
        state: function () {
          return { checked: play.checked, supported: play.supported, hasService: !!play.service,
                   busy: play.busy, price: playPriceText(), details: play.details };
        },
        grant: function (token) { return playGrantLicense(token || ''); },
        consume: function (token) { /* 검증에서는 쓰지 않는다 */ }
      };
    }
  } catch (e_play) {}

  /* 단어 난이도 레벨 옆에 붙는 학년 수준 태그. */
  function gradeTag(key) {
    var l = LEVEL_MAP[key];
    if (!l || !l.grade) return '';
    return '<i class="grade">' + l.grade + '</i>';
  }

  /* 수능 지문 커버리지 태그 — 레벨 카드·칩·학습 화면에 작게 붙는다. */
  function covTag(key) {
    var l = LEVEL_MAP[key];
    if (!l || !l.cov) return '';
    return '<i class="cov">수능 약 ' + l.cov + '%</i>';
  }
  function covNoteHTML() {
    return '<p class="cov-note">학년대는 참고용 추정이에요 · 수능 커버리지는 평가원 기출 어휘로 계산했어요</p>';
  }

  /* 기본 단어 300개 — 레벨별 60개(기존 71개 + 추가 229개). 기존 단어의 id·내용은 그대로 둔다. */
  var BASE_WORDS = [
    /* ── Basic · 기초 ───────────────────────── */
    { id:'big', word:'big', pronunciation:'bɪɡ', pos:'형용사', meaning:'큰', synonyms:['large','huge'],
      example:'They live in a big house near the river.', exampleKo:'그들은 강 근처의 큰 집에 산다.', level:'basic' },
    { id:'small', word:'small', pronunciation:'smɔːl', pos:'형용사', meaning:'작은', synonyms:['little','tiny'],
      example:'He keeps a small notebook in his pocket.', exampleKo:'그는 주머니에 작은 공책을 넣고 다닌다.', level:'basic' },
    { id:'happy', word:'happy', pronunciation:'ˈhæpi', pos:'형용사', meaning:'행복한, 기쁜', synonyms:['glad','joyful'],
      example:'She felt happy after hearing the good news.', exampleKo:'그녀는 좋은 소식을 듣고 행복했다.', level:'basic' },
    { id:'fast', word:'fast', pronunciation:'fæst', pos:'형용사', meaning:'빠른', synonyms:['quick','rapid'],
      example:'A fast train runs to the city every hour.', exampleKo:'매시간 도시로 가는 빠른 기차가 다닌다.', level:'basic' },
    { id:'cold', word:'cold', pronunciation:'koʊld', pos:'형용사', meaning:'추운, 차가운', synonyms:['chilly','freezing'],
      example:'The water was too cold to swim in.', exampleKo:'물이 너무 차가워서 수영할 수 없었다.', level:'basic' },
    { id:'begin', word:'begin', pronunciation:'bɪˈɡɪn', pos:'동사', meaning:'시작하다', synonyms:['start','commence'],
      example:'The meeting will begin at nine.', exampleKo:'회의는 9시에 시작된다.', level:'basic' },
    { id:'buy', word:'buy', pronunciation:'baɪ', pos:'동사', meaning:'사다', synonyms:['purchase','acquire'],
      example:'I need to buy some milk on the way home.', exampleKo:'집에 가는 길에 우유를 좀 사야 한다.', level:'basic' },
    { id:'help', word:'help', pronunciation:'help', pos:'동사', meaning:'돕다', synonyms:['assist','aid'],
      example:'Can you help me carry these boxes?', exampleKo:'이 상자들을 옮기는 것을 도와줄 수 있나요?', level:'basic' },
    { id:'clean', word:'clean', pronunciation:'kliːn', pos:'형용사·동사', meaning:'깨끗한, 청소하다', synonyms:['tidy','spotless'],
      example:'Please keep your desk clean.', exampleKo:'책상을 깨끗하게 유지하세요.', level:'basic' },
    { id:'easy', word:'easy', pronunciation:'ˈiːzi', pos:'형용사', meaning:'쉬운', synonyms:['simple','effortless'],
      example:'The test was easier than I expected.', exampleKo:'시험은 내가 생각한 것보다 쉬웠다.', level:'basic' },
    { id:'quiet', word:'quiet', pronunciation:'ˈkwaɪət', pos:'형용사', meaning:'조용한', synonyms:['silent','calm'],
      example:'The library is a quiet place to study.', exampleKo:'도서관은 공부하기에 조용한 곳이다.', level:'basic' },
    { id:'strong', word:'strong', pronunciation:'strɔːŋ', pos:'형용사', meaning:'강한, 튼튼한', synonyms:['powerful','sturdy'],
      example:'He is strong enough to lift the box alone.', exampleKo:'그는 혼자서 그 상자를 들 만큼 힘이 세다.', level:'basic' },
    { id:'busy', word:'busy', pronunciation:'ˈbɪzi', pos:'형용사', meaning:'바쁜, 붐비는', synonyms:['occupied','hectic'],
      example:'She was busy cooking dinner all evening.', exampleKo:'그녀는 저녁 내내 저녁 준비로 바빴다.', level:'basic' },
    { id:'remember', word:'remember', pronunciation:'rɪˈmembər', pos:'동사', meaning:'기억하다', synonyms:['recall','memorize'],
      example:'I still remember my first day at school.', exampleKo:'나는 아직도 학교에서의 첫날을 기억한다.', level:'basic' },

    /* ── Beginner · 초급 ────────────────────── */
    { id:'improve', word:'improve', pronunciation:'ɪmˈpruːv', pos:'동사', meaning:'향상시키다, 나아지다', synonyms:['enhance','upgrade'],
      example:'Reading every day will improve your writing.', exampleKo:'매일 읽으면 글쓰기가 향상될 것이다.', level:'beginner' },
    { id:'decide', word:'decide', pronunciation:'dɪˈsaɪd', pos:'동사', meaning:'결정하다', synonyms:['determine','choose'],
      example:'We decided to take the early bus.', exampleKo:'우리는 이른 버스를 타기로 결정했다.', level:'beginner' },
    { id:'compare', word:'compare', pronunciation:'kəmˈper', pos:'동사', meaning:'비교하다', synonyms:['contrast','match'],
      example:'Let us compare the two recipes before we bake.', exampleKo:'굽기 전에 두 레시피를 비교해 보자.', level:'beginner' },
    { id:'gather', word:'gather', pronunciation:'ˈɡæðər', pos:'동사', meaning:'모으다, 모이다', synonyms:['collect','assemble'],
      example:'They gathered wood for the campfire.', exampleKo:'그들은 모닥불을 피울 나무를 모았다.', level:'beginner' },
    { id:'avoid', word:'avoid', pronunciation:'əˈvɔɪd', pos:'동사', meaning:'피하다', synonyms:['evade','dodge'],
      example:'He avoided the busy road on his bike.', exampleKo:'그는 자전거를 타고 붐비는 길을 피했다.', level:'beginner' },
    { id:'curious', word:'curious', pronunciation:'ˈkjʊriəs', pos:'형용사', meaning:'호기심이 많은', synonyms:['inquisitive','interested'],
      example:'The child was curious about how the machine worked.', exampleKo:'그 아이는 기계가 어떻게 작동하는지 궁금해했다.', level:'beginner' },
    { id:'sturdy', word:'sturdy', pronunciation:'ˈstɜːrdi', pos:'형용사', meaning:'튼튼한', synonyms:['robust','solid'],
      example:'This table is sturdy enough for heavy books.', exampleKo:'이 탁자는 무거운 책을 올려도 될 만큼 튼튼하다.', level:'beginner' },
    { id:'price', word:'price', pronunciation:'praɪs', pos:'명사', meaning:'가격', synonyms:['cost','value'],
      example:'The price of vegetables rose this month.', exampleKo:'이번 달 채소 가격이 올랐다.', level:'beginner' },
    { id:'habit', word:'habit', pronunciation:'ˈhæbɪt', pos:'명사', meaning:'습관', synonyms:['routine','custom'],
      example:'Drinking water in the morning is a good habit.', exampleKo:'아침에 물을 마시는 것은 좋은 습관이다.', level:'beginner' },
    { id:'effort', word:'effort', pronunciation:'ˈefərt', pos:'명사', meaning:'노력', synonyms:['exertion','attempt'],
      example:'She put a lot of effort into the project.', exampleKo:'그녀는 그 프로젝트에 많은 노력을 쏟았다.', level:'beginner' },
    { id:'remind', word:'remind', pronunciation:'rɪˈmaɪnd', pos:'동사', meaning:'상기시키다', synonyms:['prompt','nudge'],
      example:'Please remind me to call the dentist.', exampleKo:'치과에 전화하라고 나를 다시 알려 줘.', level:'beginner' },
    { id:'empty', word:'empty', pronunciation:'ˈempti', pos:'형용사', meaning:'빈', synonyms:['vacant','blank'],
      example:'The bottle was empty by noon.', exampleKo:'그 병은 정오쯤이면 비어 있었다.', level:'beginner' },
    { id:'gentle', word:'gentle', pronunciation:'ˈdʒentəl', pos:'형용사', meaning:'부드러운, 온화한', synonyms:['mild','tender'],
      example:'Use a gentle touch when you hold the puppy.', exampleKo:'강아지를 안을 때는 부드럽게 안아라.', level:'beginner' },
    { id:'ordinary', word:'ordinary', pronunciation:'ˈɔːrdəneri', pos:'형용사', meaning:'평범한', synonyms:['usual','common'],
      example:'It was an ordinary Tuesday, nothing special.', exampleKo:'특별할 것 없는 평범한 화요일이었다.', level:'beginner' },
    { id:'allow', word:'allow', pronunciation:'əˈlaʊ', pos:'동사', meaning:'허락하다', synonyms:['permit','let'],
      example:'The hotel does not allow pets.', exampleKo:'그 호텔은 반려동물을 허락하지 않는다.', level:'beginner' },

    /* ── Intermediate · 중급 ────────────────── */
    { id:'maintain', word:'maintain', pronunciation:'meɪnˈteɪn', pos:'동사', meaning:'유지하다', synonyms:['sustain','preserve'],
      example:'It is hard to maintain a tidy kitchen with a dog.', exampleKo:'강아지와 함께 깔끔한 부엌을 유지하기는 어렵다.', level:'intermediate' },
    { id:'achieve', word:'achieve', pronunciation:'əˈtʃiːv', pos:'동사', meaning:'달성하다, 이루다', synonyms:['attain','accomplish'],
      example:'She achieved her goal before the deadline.', exampleKo:'그녀는 마감 전에 목표를 달성했다.', level:'intermediate' },
    { id:'significant', word:'significant', pronunciation:'sɪɡˈnɪfɪkənt', pos:'형용사', meaning:'중요한, 상당한', synonyms:['important','considerable'],
      example:'There was a significant change in the schedule.', exampleKo:'일정에 상당한 변화가 있었다.', level:'intermediate' },
    { id:'assume', word:'assume', pronunciation:'əˈsuːm', pos:'동사', meaning:'가정하다, 추정하다', synonyms:['suppose','presume'],
      example:'Do not assume everyone knows the rule.', exampleKo:'모두가 그 규칙을 안다고 가정하지 마라.', level:'intermediate' },
    { id:'reveal', word:'reveal', pronunciation:'rɪˈviːl', pos:'동사', meaning:'드러내다, 밝히다', synonyms:['disclose','uncover'],
      example:'The report revealed a problem in the system.', exampleKo:'그 보고서는 시스템의 문제를 드러냈다.', level:'intermediate' },
    { id:'reluctant', word:'reluctant', pronunciation:'rɪˈlʌktənt', pos:'형용사', meaning:'꺼리는, 마지못한', synonyms:['unwilling','hesitant'],
      example:'He was reluctant to ask for help.', exampleKo:'그는 도움을 청하기를 꺼렸다.', level:'intermediate' },
    { id:'sufficient', word:'sufficient', pronunciation:'səˈfɪʃənt', pos:'형용사', meaning:'충분한', synonyms:['adequate','enough'],
      example:'We have sufficient time to finish the work.', exampleKo:'우리에게는 그 일을 끝낼 충분한 시간이 있다.', level:'intermediate' },
    { id:'obvious', word:'obvious', pronunciation:'ˈɑːbviəs', pos:'형용사', meaning:'명백한', synonyms:['clear','evident'],
      example:'The reason for the delay was obvious.', exampleKo:'지연된 이유는 명백했다.', level:'intermediate' },
    { id:'persuade', word:'persuade', pronunciation:'pərˈsweɪd', pos:'동사', meaning:'설득하다', synonyms:['convince','urge'],
      example:'She persuaded her friend to join the class.', exampleKo:'그녀는 친구를 설득해 수업에 함께 다니게 했다.', level:'intermediate' },
    { id:'fragile', word:'fragile', pronunciation:'ˈfrædʒəl', pos:'형용사', meaning:'깨지기 쉬운, 연약한', synonyms:['delicate','breakable'],
      example:'Handle the glass jar carefully, it is fragile.', exampleKo:'유리병을 조심히 다뤄라. 깨지기 쉽다.', level:'intermediate' },
    { id:'endure', word:'endure', pronunciation:'ɪnˈdʊr', pos:'동사', meaning:'견디다, 지속되다', synonyms:['withstand','bear'],
      example:'The tent endured the strong wind all night.', exampleKo:'그 텐트는 밤새 강한 바람을 견뎌 냈다.', level:'intermediate' },
    { id:'acquire', word:'acquire', pronunciation:'əˈkwaɪər', pos:'동사', meaning:'얻다, 습득하다', synonyms:['obtain','gain'],
      example:'Children acquire language faster than adults.', exampleKo:'아이들은 어른보다 언어를 더 빨리 습득한다.', level:'intermediate' },
    { id:'involve', word:'involve', pronunciation:'ɪnˈvɑːlv', pos:'동사', meaning:'포함하다, 관련시키다', synonyms:['include','entail'],
      example:'The recipe involves three simple steps.', exampleKo:'그 레시피는 세 가지 간단한 단계를 포함한다.', level:'intermediate' },
    { id:'modest', word:'modest', pronunciation:'ˈmɑːdɪst', pos:'형용사', meaning:'겸손한, 적당한', synonyms:['humble','moderate'],
      example:'He was modest about his success.', exampleKo:'그는 자신의 성공에 대해 겸손했다.', level:'intermediate' },

    /* ── Advanced · 고급 ────────────────────── */
    { id:'ambiguous', word:'ambiguous', pronunciation:'æmˈbɪɡjuəs', pos:'형용사', meaning:'애매한, 모호한', synonyms:['vague','unclear'],
      example:'His answer was ambiguous, so we asked again.', exampleKo:'그의 대답이 모호해서 우리는 다시 물었다.', level:'advanced' },
    { id:'resilient', word:'resilient', pronunciation:'rɪˈzɪljənt', pos:'형용사', meaning:'회복력 있는', synonyms:['tough','adaptable'],
      example:'Children are often more resilient than we think.', exampleKo:'아이들은 종종 우리가 생각하는 것보다 회복력이 강하다.', level:'advanced' },
    { id:'meticulous', word:'meticulous', pronunciation:'məˈtɪkjələs', pos:'형용사', meaning:'꼼꼼한, 세심한', synonyms:['careful','thorough'],
      example:'She keeps meticulous notes of every recipe.', exampleKo:'그녀는 모든 레시피를 꼼꼼하게 기록해 둔다.', level:'advanced' },
    { id:'inevitable', word:'inevitable', pronunciation:'ɪnˈevɪtəbəl', pos:'형용사', meaning:'피할 수 없는', synonyms:['unavoidable','certain'],
      example:'A few mistakes are inevitable when you learn.', exampleKo:'배울 때 몇 가지 실수는 피할 수 없다.', level:'advanced' },
    { id:'substantial', word:'substantial', pronunciation:'səbˈstænʃəl', pos:'형용사', meaning:'상당한, 탄탄한', synonyms:['considerable','sizable'],
      example:'The project needs a substantial budget.', exampleKo:'그 프로젝트에는 상당한 예산이 필요하다.', level:'advanced' },
    { id:'coherent', word:'coherent', pronunciation:'koʊˈhɪrənt', pos:'형용사', meaning:'일관성 있는, 조리 있는', synonyms:['logical','consistent'],
      example:'Try to write one coherent paragraph.', exampleKo:'일관성 있는 한 단락을 써 보라.', level:'advanced' },
    { id:'versatile', word:'versatile', pronunciation:'ˈvɜːrsətəl', pos:'형용사', meaning:'다재다능한, 다용도의', synonyms:['adaptable','flexible'],
      example:'A cast-iron pan is a versatile kitchen tool.', exampleKo:'무쇠 팬은 다용도 주방 도구다.', level:'advanced' },
    { id:'scrutinize', word:'scrutinize', pronunciation:'ˈskruːtənaɪz', pos:'동사', meaning:'면밀히 조사하다', synonyms:['examine','inspect'],
      example:'Please scrutinize the contract before signing.', exampleKo:'서명하기 전에 계약서를 면밀히 살펴보세요.', level:'advanced' },
    { id:'compelling', word:'compelling', pronunciation:'kəmˈpelɪŋ', pos:'형용사', meaning:'설득력 있는', synonyms:['persuasive','gripping'],
      example:'She made a compelling case for the plan.', exampleKo:'그녀는 그 계획에 대해 설득력 있는 근거를 댔다.', level:'advanced' },
    { id:'alleviate', word:'alleviate', pronunciation:'əˈliːvieɪt', pos:'동사', meaning:'완화하다, 줄여 주다', synonyms:['ease','relieve'],
      example:'A short walk can alleviate stress.', exampleKo:'짧은 산책이 스트레스를 완화해 줄 수 있다.', level:'advanced' },
    { id:'arbitrary', word:'arbitrary', pronunciation:'ˈɑːrbətreri', pos:'형용사', meaning:'임의의, 자의적인', synonyms:['random','unreasonable'],
      example:'The rule felt arbitrary and unfair.', exampleKo:'그 규칙은 자의적이고 불공평하게 느껴졌다.', level:'advanced' },
    { id:'pragmatic', word:'pragmatic', pronunciation:'præɡˈmætɪk', pos:'형용사', meaning:'실용적인', synonyms:['practical','realistic'],
      example:'She took a pragmatic approach to the problem.', exampleKo:'그녀는 문제에 실용적으로 접근했다.', level:'advanced' },
    { id:'plausible', word:'plausible', pronunciation:'ˈplɔːzəbəl', pos:'형용사', meaning:'그럴듯한', synonyms:['believable','credible'],
      example:'That sounds like a plausible explanation.', exampleKo:'그럴듯한 설명처럼 들린다.', level:'advanced' },
    { id:'redundant', word:'redundant', pronunciation:'rɪˈdʌndənt', pos:'형용사', meaning:'불필요한, 중복된', synonyms:['unnecessary','surplus'],
      example:'Remove the redundant words from the sentence.', exampleKo:'문장에서 불필요한 단어를 지워라.', level:'advanced' },

    /* ── Expert · 심화 ──────────────────────── */
    { id:'ubiquitous', word:'ubiquitous', pronunciation:'juːˈbɪkwɪtəs', pos:'형용사', meaning:'어디에나 있는', synonyms:['omnipresent','widespread'],
      example:'Smartphones are ubiquitous in daily life.', exampleKo:'스마트폰은 일상에서 어디에나 있다.', level:'expert' },
    { id:'ephemeral', word:'ephemeral', pronunciation:'ɪˈfemərəl', pos:'형용사', meaning:'덧없는, 순간적인', synonyms:['fleeting','transient'],
      example:'The beauty of the sunset was ephemeral.', exampleKo:'노을의 아름다움은 덧없었다.', level:'expert' },
    { id:'tacit', word:'tacit', pronunciation:'ˈtæsɪt', pos:'형용사', meaning:'암묵적인', synonyms:['implicit','unspoken'],
      example:'They had a tacit agreement to share the cost.', exampleKo:'그들은 비용을 나누기로 암묵적인 합의가 있었다.', level:'expert' },
    { id:'ostensibly', word:'ostensibly', pronunciation:'ɑːˈstensəbli', pos:'부사', meaning:'표면상으로는', synonyms:['seemingly','apparently'],
      example:'He was ostensibly calm, but his hands were shaking.', exampleKo:'그는 표면상 침착했지만 손이 떨리고 있었다.', level:'expert' },
    { id:'juxtapose', word:'juxtapose', pronunciation:'ˈdʒʌkstəpoʊz', pos:'동사', meaning:'나란히 놓다, 대비시키다', synonyms:['contrast','compare'],
      example:'The exhibit juxtaposes old and new photographs.', exampleKo:'그 전시는 옛 사진과 새 사진을 나란히 놓는다.', level:'expert' },
    { id:'idiosyncratic', word:'idiosyncratic', pronunciation:'ˌɪdioʊsɪŋˈkrætɪk', pos:'형용사', meaning:'독특한, 기벽적인', synonyms:['peculiar','distinctive'],
      example:'Her cooking has an idiosyncratic style.', exampleKo:'그녀의 요리는 독특한 스타일이 있다.', level:'expert' },
    { id:'mitigate', word:'mitigate', pronunciation:'ˈmɪtɪɡeɪt', pos:'동사', meaning:'완화하다', synonyms:['lessen','alleviate'],
      example:'Planting trees can mitigate summer heat.', exampleKo:'나무를 심는 것은 여름 더위를 완화할 수 있다.', level:'expert' },
    { id:'discern', word:'discern', pronunciation:'dɪˈsɜːrn', pos:'동사', meaning:'식별하다, 분간하다', synonyms:['perceive','distinguish'],
      example:'It was hard to discern the path in the fog.', exampleKo:'안개 속에서 길을 분간하기 어려웠다.', level:'expert' },
    { id:'integral', word:'integral', pronunciation:'ˈɪntɪɡrəl', pos:'형용사', meaning:'필수적인, 통합된', synonyms:['essential','inherent'],
      example:'Trust is integral to a good friendship.', exampleKo:'신뢰는 좋은 우정에 필수적이다.', level:'expert' },
    { id:'conceivably', word:'conceivably', pronunciation:'kənˈsiːvəbli', pos:'부사', meaning:'어쩌면, 상정컨대', synonyms:['possibly','arguably'],
      example:'The plan could conceivably fail.', exampleKo:'그 계획은 어쩌면 실패할 수도 있다.', level:'expert' },
    { id:'poignant', word:'poignant', pronunciation:'ˈpɔɪnjənt', pos:'형용사', meaning:'가슴 아픈, 절절한', synonyms:['moving','touching'],
      example:'The letter had a poignant ending.', exampleKo:'그 편지에는 가슴 아픈 결말이 있었다.', level:'expert' },
    { id:'rigorous', word:'rigorous', pronunciation:'ˈrɪɡərəs', pos:'형용사', meaning:'엄격한, 철저한', synonyms:['strict','thorough'],
      example:'The study used a rigorous method.', exampleKo:'그 연구는 엄격한 방법을 사용했다.', level:'expert' },
    { id:'pervasive', word:'pervasive', pronunciation:'pərˈveɪsɪv', pos:'형용사', meaning:'만연한, 널리 퍼진', synonyms:['widespread','prevalent'],
      example:'Social media has a pervasive influence.', exampleKo:'소셜 미디어는 널리 퍼진 영향력을 갖는다.', level:'expert' },
    { id:'equivocal', word:'equivocal', pronunciation:'ɪˈkwɪvəkəl', pos:'형용사', meaning:'모호한, 애매한', synonyms:['ambiguous','vague'],
      example:'The results were equivocal and needed review.', exampleKo:'결과가 애매해서 검토가 필요했다.', level:'expert' },

    /* ── Basic · 기초 · 확장 ─────────────────────────── */
    { id:'apple', word:'apple', phonetic:'ˈæpəl', pos:'명사', meaning:'사과', synonyms:['fruit','produce'],
      example:'She sliced an apple for a snack.', exampleKo:'그녀는 간식으로 사과를 잘랐다.', level:'basic' },
    { id:'water', word:'water', phonetic:'ˈwɔːtər', pos:'명사', meaning:'물', synonyms:['liquid','drink'],
      example:'Please drink some water after running.', exampleKo:'달린 뒤에 물을 좀 마셔라.', level:'basic' },
    { id:'book', word:'book', phonetic:'bʊk', pos:'명사', meaning:'책', synonyms:['volume','text'],
      example:'This book has many pictures.', exampleKo:'이 책에는 그림이 많다.', level:'basic' },
    { id:'school', word:'school', phonetic:'skuːl', pos:'명사', meaning:'학교', synonyms:['academy','institute'],
      example:'Our school starts at eight.', exampleKo:'우리 학교는 8시에 시작한다.', level:'basic' },
    { id:'friend', word:'friend', phonetic:'frend', pos:'명사', meaning:'친구', synonyms:['buddy','pal'],
      example:'My best friend lives next door.', exampleKo:'내 가장 친한 친구는 옆집에 산다.', level:'basic' },
    { id:'family', word:'family', phonetic:'ˈfæməli', pos:'명사', meaning:'가족', synonyms:['household','kin'],
      example:'My family eats dinner together.', exampleKo:'우리 가족은 함께 저녁을 먹는다.', level:'basic' },
    { id:'run', word:'run', phonetic:'rʌn', pos:'동사', meaning:'달리다', synonyms:['jog','sprint'],
      example:'I run in the park every morning.', exampleKo:'나는 매일 아침 공원에서 달린다.', level:'basic' },
    { id:'walk', word:'walk', phonetic:'wɔːk', pos:'동사', meaning:'걷다', synonyms:['stroll','step'],
      example:'We walk to the market together.', exampleKo:'우리는 함께 시장까지 걷는다.', level:'basic' },
    { id:'eat', word:'eat', phonetic:'iːt', pos:'동사', meaning:'먹다', synonyms:['consume','devour'],
      example:'We eat rice and soup for lunch.', exampleKo:'우리는 점심으로 밥과 국을 먹는다.', level:'basic' },
    { id:'drink', word:'drink', phonetic:'drɪŋk', pos:'동사', meaning:'마시다', synonyms:['sip','swallow'],
      example:'Drink warm tea when you are cold.', exampleKo:'추울 때는 따뜻한 차를 마셔라.', level:'basic' },
    { id:'sleep', word:'sleep', phonetic:'sliːp', pos:'동사', meaning:'자다', synonyms:['rest','doze'],
      example:'Babies sleep many hours a day.', exampleKo:'아기들은 하루에 많은 시간을 잔다.', level:'basic' },
    { id:'play', word:'play', phonetic:'pleɪ', pos:'동사', meaning:'놀다', synonyms:['enjoy','amuse'],
      example:'The children play outside after school.', exampleKo:'아이들은 방과 후에 밖에서 논다.', level:'basic' },
    { id:'read', word:'read', phonetic:'riːd', pos:'동사', meaning:'읽다', synonyms:['study','peruse'],
      example:'I read one story before bed.', exampleKo:'나는 자기 전에 이야기 하나를 읽는다.', level:'basic' },
    { id:'write', word:'write', phonetic:'raɪt', pos:'동사', meaning:'쓰다', synonyms:['note','record'],
      example:'Please write your name here.', exampleKo:'여기에 이름을 써 주세요.', level:'basic' },
    { id:'sing', word:'sing', phonetic:'sɪŋ', pos:'동사', meaning:'노래하다', synonyms:['chant','hum'],
      example:'They sing a song together in class.', exampleKo:'그들은 수업 시간에 함께 노래를 부른다.', level:'basic' },
    { id:'dance', word:'dance', phonetic:'dæns', pos:'동사', meaning:'춤추다', synonyms:['sway','twirl'],
      example:'She likes to dance to music.', exampleKo:'그녀는 음악에 맞춰 춤추는 것을 좋아한다.', level:'basic' },
    { id:'swim', word:'swim', phonetic:'swɪm', pos:'동사', meaning:'수영하다', synonyms:['paddle','float'],
      example:'We swim in the sea in summer.', exampleKo:'우리는 여름에 바다에서 수영한다.', level:'basic' },
    { id:'jump', word:'jump', phonetic:'dʒʌmp', pos:'동사', meaning:'뛰어오르다', synonyms:['leap','hop'],
      example:'The dog can jump very high.', exampleKo:'그 개는 아주 높이 뛸 수 있다.', level:'basic' },
    { id:'open', word:'open', phonetic:'ˈoʊpən', pos:'동사', meaning:'열다', synonyms:['unlock','unfold'],
      example:'Can you open the window?', exampleKo:'창문을 열어 줄래?', level:'basic' },
    { id:'close', word:'close', phonetic:'kloʊz', pos:'동사', meaning:'닫다', synonyms:['shut','seal'],
      example:'Please close the door quietly.', exampleKo:'문을 조용히 닫아 주세요.', level:'basic' },
    { id:'sit', word:'sit', phonetic:'sɪt', pos:'동사', meaning:'앉다', synonyms:['settle','perch'],
      example:'Come and sit next to me.', exampleKo:'와서 내 옆에 앉아.', level:'basic' },
    { id:'stand', word:'stand', phonetic:'stænd', pos:'동사', meaning:'서다', synonyms:['rise','remain'],
      example:'Please stand in line here.', exampleKo:'여기서 줄을 서 주세요.', level:'basic' },
    { id:'look', word:'look', phonetic:'lʊk', pos:'동사', meaning:'보다', synonyms:['watch','glance'],
      example:'Look at the picture on the wall.', exampleKo:'벽에 있는 그림을 봐.', level:'basic' },
    { id:'listen', word:'listen', phonetic:'ˈlɪsən', pos:'동사', meaning:'듣다', synonyms:['hear','heed'],
      example:'Listen to the teacher carefully.', exampleKo:'선생님 말씀을 잘 들어라.', level:'basic' },
    { id:'speak', word:'speak', phonetic:'spiːk', pos:'동사', meaning:'말하다', synonyms:['talk','tell'],
      example:'Please speak slowly for me.', exampleKo:'저를 위해 천천히 말해 주세요.', level:'basic' },
    { id:'wash', word:'wash', phonetic:'wɑːʃ', pos:'동사', meaning:'씻다', synonyms:['rinse','cleanse'],
      example:'Wash your hands before dinner.', exampleKo:'저녁 먹기 전에 손을 씻어라.', level:'basic' },
    { id:'cook', word:'cook', phonetic:'kʊk', pos:'동사', meaning:'요리하다', synonyms:['prepare','boil'],
      example:'My father can cook noodles.', exampleKo:'아버지는 국수를 요리할 수 있다.', level:'basic' },
    { id:'rain', word:'rain', phonetic:'reɪn', pos:'명사', meaning:'비', synonyms:['shower','drizzle'],
      example:'The rain stopped before noon.', exampleKo:'비는 정오 전에 그쳤다.', level:'basic' },
    { id:'snow', word:'snow', phonetic:'snoʊ', pos:'명사', meaning:'눈', synonyms:['flurry','sleet'],
      example:'White snow covered the roof.', exampleKo:'흰 눈이 지붕을 덮었다.', level:'basic' },
    { id:'sun', word:'sun', phonetic:'sʌn', pos:'명사', meaning:'해', synonyms:['sunlight','sunshine'],
      example:'The sun is bright this morning.', exampleKo:'오늘 아침 해가 밝다.', level:'basic' },
    { id:'moon', word:'moon', phonetic:'muːn', pos:'명사', meaning:'달', synonyms:['moonlight','crescent'],
      example:'The moon is round tonight.', exampleKo:'오늘 밤 달은 둥글다.', level:'basic' },
    { id:'tree', word:'tree', phonetic:'triː', pos:'명사', meaning:'나무', synonyms:['plant','sapling'],
      example:'A tall tree stands by the gate.', exampleKo:'문 옆에 키 큰 나무가 서 있다.', level:'basic' },
    { id:'flower', word:'flower', phonetic:'ˈflaʊər', pos:'명사', meaning:'꽃', synonyms:['blossom','bloom'],
      example:'This flower smells very sweet.', exampleKo:'이 꽃은 향기가 아주 달다.', level:'basic' },
    { id:'bird', word:'bird', phonetic:'bɜːrd', pos:'명사', meaning:'새', synonyms:['fowl','songbird'],
      example:'A small bird sat on the fence.', exampleKo:'작은 새가 울타리에 앉았다.', level:'basic' },
    { id:'fish', word:'fish', phonetic:'fɪʃ', pos:'명사', meaning:'물고기', synonyms:['seafood','catch'],
      example:'We saw a fish in the pond.', exampleKo:'우리는 연못에서 물고기를 보았다.', level:'basic' },
    { id:'milk', word:'milk', phonetic:'mɪlk', pos:'명사', meaning:'우유', synonyms:['dairy','cream'],
      example:'I drink milk with breakfast.', exampleKo:'나는 아침밥에 우유를 마신다.', level:'basic' },
    { id:'bread', word:'bread', phonetic:'bred', pos:'명사', meaning:'빵', synonyms:['loaf','toast'],
      example:'She bought fresh bread this morning.', exampleKo:'그녀는 오늘 아침 갓 구운 빵을 샀다.', level:'basic' },
    { id:'rice', word:'rice', phonetic:'raɪs', pos:'명사', meaning:'쌀, 밥', synonyms:['grain','cereal'],
      example:'We eat rice almost every day.', exampleKo:'우리는 거의 매일 밥을 먹는다.', level:'basic' },
    { id:'door', word:'door', phonetic:'dɔːr', pos:'명사', meaning:'문', synonyms:['gate','entrance'],
      example:'Someone is knocking on the door.', exampleKo:'누군가 문을 두드리고 있다.', level:'basic' },
    { id:'window', word:'window', phonetic:'ˈwɪndoʊ', pos:'명사', meaning:'창문', synonyms:['pane','opening'],
      example:'The window is open for fresh air.', exampleKo:'신선한 공기를 위해 창문이 열려 있다.', level:'basic' },
    { id:'chair', word:'chair', phonetic:'tʃer', pos:'명사', meaning:'의자', synonyms:['seat','stool'],
      example:'Put the bag on the chair.', exampleKo:'가방을 의자 위에 놓아라.', level:'basic' },
    { id:'table', word:'table', phonetic:'ˈteɪbəl', pos:'명사', meaning:'탁자', synonyms:['desk','counter'],
      example:'The soup is on the table.', exampleKo:'국이 탁자 위에 있다.', level:'basic' },
    { id:'bag', word:'bag', phonetic:'bæɡ', pos:'명사', meaning:'가방', synonyms:['sack','pouch'],
      example:'My bag is full of books.', exampleKo:'내 가방은 책으로 가득하다.', level:'basic' },
    { id:'hat', word:'hat', phonetic:'hæt', pos:'명사', meaning:'모자', synonyms:['cap','beanie'],
      example:'He wears a hat when it is sunny.', exampleKo:'그는 햇볕이 강할 때 모자를 쓴다.', level:'basic' },
    { id:'morning', word:'morning', phonetic:'ˈmɔːrnɪŋ', pos:'명사', meaning:'아침', synonyms:['dawn','daybreak'],
      example:'I stretch every morning at seven.', exampleKo:'나는 매일 아침 7시에 기지개를 켠다.', level:'basic' },
    { id:'night', word:'night', phonetic:'naɪt', pos:'명사', meaning:'밤', synonyms:['evening','dark'],
      example:'The stars come out at night.', exampleKo:'밤에는 별이 나온다.', level:'basic' },

    /* ── Beginner · 초급 · 확장 ─────────────────────────── */
    { id:'borrow', word:'borrow', phonetic:'ˈbɑːroʊ', pos:'동사', meaning:'빌리다', synonyms:['loan','take'],
      example:'May I borrow your pencil for a moment?', exampleKo:'잠깐 연필을 빌려도 될까요?', level:'beginner' },
    { id:'careful', word:'careful', phonetic:'ˈkerfəl', pos:'형용사', meaning:'조심스러운', synonyms:['cautious','watchful'],
      example:'Be careful with the hot pan.', exampleKo:'뜨거운 팬을 조심해라.', level:'beginner' },
    { id:'celebrate', word:'celebrate', phonetic:'ˈseləbreɪt', pos:'동사', meaning:'기념하다', synonyms:['commemorate','honor'],
      example:'We celebrate her birthday at home.', exampleKo:'우리는 집에서 그녀의 생일을 기념한다.', level:'beginner' },
    { id:'choose', word:'choose', phonetic:'tʃuːz', pos:'동사', meaning:'고르다', synonyms:['select','pick'],
      example:'Please choose one color from the box.', exampleKo:'상자에서 색 하나를 골라 주세요.', level:'beginner' },
    { id:'common', word:'common', phonetic:'ˈkɑːmən', pos:'형용사', meaning:'흔한', synonyms:['usual','routine'],
      example:'That name is common in Korea.', exampleKo:'그 이름은 한국에서 흔하다.', level:'beginner' },
    { id:'connect', word:'connect', phonetic:'kəˈnekt', pos:'동사', meaning:'연결하다', synonyms:['link','join'],
      example:'Connect the cable to the TV.', exampleKo:'케이블을 TV에 연결해라.', level:'beginner' },
    { id:'continue', word:'continue', phonetic:'kənˈtɪnjuː', pos:'동사', meaning:'계속하다', synonyms:['proceed','resume'],
      example:'Let us continue the lesson after lunch.', exampleKo:'점심 후에 수업을 계속하자.', level:'beginner' },
    { id:'cover', word:'cover', phonetic:'ˈkʌvər', pos:'동사', meaning:'덮다', synonyms:['hide','shelter'],
      example:'Cover the bowl with a lid.', exampleKo:'그릇을 뚜껑으로 덮어라.', level:'beginner' },
    { id:'create', word:'create', phonetic:'kriˈeɪt', pos:'동사', meaning:'만들다', synonyms:['make','produce'],
      example:'She can create a short video alone.', exampleKo:'그녀는 혼자 짧은 영상을 만들 수 있다.', level:'beginner' },
    { id:'danger', word:'danger', phonetic:'ˈdeɪndʒər', pos:'명사', meaning:'위험', synonyms:['risk','hazard'],
      example:'The red sign means danger.', exampleKo:'빨간 표지판은 위험을 뜻한다.', level:'beginner' },
    { id:'describe', word:'describe', phonetic:'dɪˈskraɪb', pos:'동사', meaning:'묘사하다', synonyms:['portray','depict'],
      example:'Describe the room in three words.', exampleKo:'그 방을 세 단어로 묘사해 봐.', level:'beginner' },
    { id:'develop', word:'develop', phonetic:'dɪˈveləp', pos:'동사', meaning:'개발하다', synonyms:['build','grow'],
      example:'They develop new games every year.', exampleKo:'그들은 매년 새 게임을 개발한다.', level:'beginner' },
    { id:'discover', word:'discover', phonetic:'dɪˈskʌvər', pos:'동사', meaning:'발견하다', synonyms:['find','uncover'],
      example:'We discover a small cafe behind the shop.', exampleKo:'우리는 가게 뒤에서 작은 카페를 발견한다.', level:'beginner' },
    { id:'discuss', word:'discuss', phonetic:'dɪˈskʌs', pos:'동사', meaning:'논의하다', synonyms:['debate','talk'],
      example:'Let us discuss the plan tonight.', exampleKo:'오늘 밤 그 계획을 논의하자.', level:'beginner' },
    { id:'doubt', word:'doubt', phonetic:'daʊt', pos:'동사', meaning:'의심하다', synonyms:['question','suspect'],
      example:'I doubt that the shop is open now.', exampleKo:'그 가게가 지금 열었는지 의심스럽다.', level:'beginner' },
    { id:'enter', word:'enter', phonetic:'ˈentər', pos:'동사', meaning:'들어가다', synonyms:['join','penetrate'],
      example:'Please enter the room quietly.', exampleKo:'조용히 방에 들어가 주세요.', level:'beginner' },
    { id:'escape', word:'escape', phonetic:'ɪˈskeɪp', pos:'동사', meaning:'탈출하다', synonyms:['flee','avoid'],
      example:'The cat tried to escape from the box.', exampleKo:'고양이는 상자에서 탈출하려 했다.', level:'beginner' },
    { id:'expect', word:'expect', phonetic:'ɪkˈspekt', pos:'동사', meaning:'예상하다', synonyms:['anticipate','await'],
      example:'I expect rain this afternoon.', exampleKo:'나는 오늘 오후에 비가 올 것으로 예상한다.', level:'beginner' },
    { id:'explain', word:'explain', phonetic:'ɪkˈspleɪn', pos:'동사', meaning:'설명하다', synonyms:['clarify','interpret'],
      example:'Can you explain the rule again?', exampleKo:'그 규칙을 다시 설명해 줄래?', level:'beginner' },
    { id:'famous', word:'famous', phonetic:'ˈfeɪməs', pos:'형용사', meaning:'유명한', synonyms:['renowned','celebrated'],
      example:'This bakery is famous for its bread.', exampleKo:'이 빵집은 빵으로 유명하다.', level:'beginner' },
    { id:'finally', word:'finally', phonetic:'ˈfaɪnəli', pos:'부사', meaning:'마침내', synonyms:['eventually','lastly'],
      example:'She finally finished the book last night.', exampleKo:'그녀는 어젯밤 마침내 그 책을 끝냈다.', level:'beginner' },
    { id:'forget', word:'forget', phonetic:'fərˈɡet', pos:'동사', meaning:'잊다', synonyms:['overlook','omit'],
      example:'Do not forget your umbrella.', exampleKo:'우산을 잊지 마라.', level:'beginner' },
    { id:'forgive', word:'forgive', phonetic:'fərˈɡɪv', pos:'동사', meaning:'용서하다', synonyms:['pardon','excuse'],
      example:'Please forgive me for being late.', exampleKo:'늦어서 용서해 주세요.', level:'beginner' },
    { id:'future', word:'future', phonetic:'ˈfjuːtʃər', pos:'명사', meaning:'미래', synonyms:['tomorrow','prospect'],
      example:'She saves money for the future.', exampleKo:'그녀는 미래를 위해 돈을 모은다.', level:'beginner' },
    { id:'guess', word:'guess', phonetic:'ɡes', pos:'동사', meaning:'추측하다', synonyms:['estimate','suppose'],
      example:'Guess how many apples are in the box.', exampleKo:'상자에 사과가 몇 개 있는지 추측해 봐.', level:'beginner' },
    { id:'honest', word:'honest', phonetic:'ˈɑːnɪst', pos:'형용사', meaning:'정직한', synonyms:['truthful','sincere'],
      example:'He is honest about his mistakes.', exampleKo:'그는 자기 실수를 정직하게 인정한다.', level:'beginner' },
    { id:'imagine', word:'imagine', phonetic:'ɪˈmædʒɪn', pos:'동사', meaning:'상상하다', synonyms:['picture','envision'],
      example:'Imagine a room full of green plants.', exampleKo:'초록 식물로 가득한 방을 상상해 봐.', level:'beginner' },
    { id:'include', word:'include', phonetic:'ɪnˈkluːd', pos:'동사', meaning:'포함하다', synonyms:['contain','cover'],
      example:'The price will include delivery.', exampleKo:'가격에 배송이 포함될 것이다.', level:'beginner' },
    { id:'invite', word:'invite', phonetic:'ɪnˈvaɪt', pos:'동사', meaning:'초대하다', synonyms:['ask','welcome'],
      example:'We invite our neighbors for dinner.', exampleKo:'우리는 이웃을 저녁 식사에 초대한다.', level:'beginner' },
    { id:'join', word:'join', phonetic:'dʒɔɪn', pos:'동사', meaning:'참여하다', synonyms:['enter','unite'],
      example:'Will you join us for a walk?', exampleKo:'우리 산책에 참여할래?', level:'beginner' },
    { id:'knock', word:'knock', phonetic:'nɑːk', pos:'동사', meaning:'두드리다', synonyms:['tap','rap'],
      example:'Please knock before you enter.', exampleKo:'들어가기 전에 두드려 주세요.', level:'beginner' },
    { id:'learn', word:'learn', phonetic:'lɜːrn', pos:'동사', meaning:'배우다', synonyms:['study','master'],
      example:'Children learn new words quickly.', exampleKo:'아이들은 새 단어를 빨리 배운다.', level:'beginner' },
    { id:'lend', word:'lend', phonetic:'lend', pos:'동사', meaning:'빌려주다', synonyms:['loan','advance'],
      example:'Can you lend me a pen?', exampleKo:'펜을 하나 빌려줄 수 있어?', level:'beginner' },
    { id:'lucky', word:'lucky', phonetic:'ˈlʌki', pos:'형용사', meaning:'운이 좋은', synonyms:['fortunate','blessed'],
      example:'We were lucky to find a seat.', exampleKo:'우리는 자리를 찾아서 운이 좋았다.', level:'beginner' },
    { id:'mistake', word:'mistake', phonetic:'mɪˈsteɪk', pos:'명사', meaning:'실수', synonyms:['error','slip'],
      example:'Everyone makes a mistake now and then.', exampleKo:'누구나 가끔 실수를 한다.', level:'beginner' },
    { id:'notice', word:'notice', phonetic:'ˈnoʊtɪs', pos:'동사', meaning:'알아차리다', synonyms:['observe','spot'],
      example:'Did you notice the new sign?', exampleKo:'새 표지판을 알아차렸어?', level:'beginner' },
    { id:'offer', word:'offer', phonetic:'ˈɔːfər', pos:'동사', meaning:'제공하다', synonyms:['provide','propose'],
      example:'The shop will offer a free bag today.', exampleKo:'그 가게는 오늘 무료 가방을 제공할 것이다.', level:'beginner' },
    { id:'order', word:'order', phonetic:'ˈɔːrdər', pos:'동사', meaning:'주문하다', synonyms:['request','reserve'],
      example:'Let us order two bowls of noodles.', exampleKo:'우리 국수 두 그릇을 주문하자.', level:'beginner' },
    { id:'polite', word:'polite', phonetic:'pəˈlaɪt', pos:'형용사', meaning:'예의 바른', synonyms:['courteous','respectful'],
      example:'She is polite to every customer.', exampleKo:'그녀는 모든 손님에게 예의 바르다.', level:'beginner' },
    { id:'practice', word:'practice', phonetic:'ˈpræktɪs', pos:'명사', meaning:'연습', synonyms:['training','rehearsal'],
      example:'Daily practice makes your voice stronger.', exampleKo:'매일 하는 연습이 목소리를 더 강하게 만든다.', level:'beginner' },
    { id:'prepare', word:'prepare', phonetic:'prɪˈper', pos:'동사', meaning:'준비하다', synonyms:['arrange','ready'],
      example:'I prepare breakfast for two every morning.', exampleKo:'나는 매일 아침 둘을 위한 아침을 준비한다.', level:'beginner' },
    { id:'protect', word:'protect', phonetic:'prəˈtekt', pos:'동사', meaning:'보호하다', synonyms:['guard','defend'],
      example:'A hat can protect your face from the sun.', exampleKo:'모자는 햇볕에서 얼굴을 보호할 수 있다.', level:'beginner' },
    { id:'proud', word:'proud', phonetic:'praʊd', pos:'형용사', meaning:'자랑스러운', synonyms:['pleased','honored'],
      example:'Her parents are proud of her work.', exampleKo:'그녀의 부모는 그녀의 일을 자랑스러워한다.', level:'beginner' },
    { id:'receive', word:'receive', phonetic:'rɪˈsiːv', pos:'동사', meaning:'받다', synonyms:['get','obtain'],
      example:'I receive a letter from my aunt every month.', exampleKo:'나는 매달 이모에게서 편지를 받는다.', level:'beginner' },
    { id:'repair', word:'repair', phonetic:'rɪˈper', pos:'동사', meaning:'수리하다', synonyms:['fix','mend'],
      example:'He will repair the old chair.', exampleKo:'그는 그 낡은 의자를 수리할 것이다.', level:'beginner' },

    /* ── Intermediate · 중급 · 확장 ─────────────────────────── */
    { id:'accurate', word:'accurate', phonetic:'ˈækjərət', pos:'형용사', meaning:'정확한', synonyms:['precise','exact'],
      example:'The weather report was surprisingly accurate.', exampleKo:'일기 예보가 놀랍도록 정확했다.', level:'intermediate' },
    { id:'adapt', word:'adapt', phonetic:'əˈdæpt', pos:'동사', meaning:'적응하다', synonyms:['adjust','modify'],
      example:'It took a week to adapt to the new schedule.', exampleKo:'새 일정에 적응하는 데 일주일이 걸렸다.', level:'intermediate' },
    { id:'admire', word:'admire', phonetic:'ədˈmaɪər', pos:'동사', meaning:'존경하다', synonyms:['respect','esteem'],
      example:'I admire her patience with the dog.', exampleKo:'나는 개를 대하는 그녀의 인내심을 존경한다.', level:'intermediate' },
    { id:'admit', word:'admit', phonetic:'ədˈmɪt', pos:'동사', meaning:'인정하다', synonyms:['confess','grant'],
      example:'He will admit that the plan was too risky.', exampleKo:'그는 그 계획이 너무 위험하다고 인정할 것이다.', level:'intermediate' },
    { id:'affect', word:'affect', phonetic:'əˈfekt', pos:'동사', meaning:'영향을 주다', synonyms:['influence','impact'],
      example:'Lack of sleep can affect your mood.', exampleKo:'잠이 부족하면 기분에 영향을 줄 수 있다.', level:'intermediate' },
    { id:'analyze', word:'analyze', phonetic:'ˈænəlaɪz', pos:'동사', meaning:'분석하다', synonyms:['examine','study'],
      example:'We analyze the chart before the meeting.', exampleKo:'우리는 회의 전에 도표를 분석한다.', level:'intermediate' },
    { id:'announce', word:'announce', phonetic:'əˈnaʊns', pos:'동사', meaning:'발표하다', synonyms:['declare','broadcast'],
      example:'The bakery will announce a new menu soon.', exampleKo:'그 빵집은 곧 새 메뉴를 발표할 것이다.', level:'intermediate' },
    { id:'anxious', word:'anxious', phonetic:'ˈæŋkʃəs', pos:'형용사', meaning:'불안한', synonyms:['worried','uneasy'],
      example:'She felt anxious before her first class.', exampleKo:'그녀는 첫 수업 전에 불안했다.', level:'intermediate' },
    { id:'apply', word:'apply', phonetic:'əˈplaɪ', pos:'동사', meaning:'신청하다', synonyms:['request','use'],
      example:'I want to apply for the cooking class.', exampleKo:'나는 요리 수업에 신청하고 싶다.', level:'intermediate' },
    { id:'appreciate', word:'appreciate', phonetic:'əˈpriːʃieɪt', pos:'동사', meaning:'감사하다', synonyms:['value','treasure'],
      example:'I really appreciate your help today.', exampleKo:'오늘 도와줘서 정말 감사해요.', level:'intermediate' },
    { id:'argue', word:'argue', phonetic:'ˈɑːrɡjuː', pos:'동사', meaning:'주장하다', synonyms:['insist','contend'],
      example:'Some experts argue that the rule is unnecessary.', exampleKo:'일부 전문가는 그 규칙이 불필요하다고 주장한다.', level:'intermediate' },
    { id:'arrange', word:'arrange', phonetic:'əˈreɪndʒ', pos:'동사', meaning:'정리하다', synonyms:['organize','sort'],
      example:'Please arrange the books by color.', exampleKo:'책을 색깔별로 정리해 주세요.', level:'intermediate' },
    { id:'attach', word:'attach', phonetic:'əˈtætʃ', pos:'동사', meaning:'첨부하다', synonyms:['fasten','join'],
      example:'I will attach the photo to the message.', exampleKo:'그 사진을 메시지에 첨부할게요.', level:'intermediate' },
    { id:'attitude', word:'attitude', phonetic:'ˈætɪtuːd', pos:'명사', meaning:'태도', synonyms:['manner','outlook'],
      example:'Her attitude toward work is positive.', exampleKo:'일에 대한 그녀의 태도는 긍정적이다.', level:'intermediate' },
    { id:'attract', word:'attract', phonetic:'əˈtrækt', pos:'동사', meaning:'끌어들이다', synonyms:['draw','lure'],
      example:'Bright colors attract children.', exampleKo:'밝은 색은 아이들을 끌어들인다.', level:'intermediate' },
    { id:'available', word:'available', phonetic:'əˈveɪləbəl', pos:'형용사', meaning:'이용 가능한', synonyms:['accessible','obtainable'],
      example:'The room is available after six.', exampleKo:'그 방은 6시 이후에 이용 가능하다.', level:'intermediate' },
    { id:'aware', word:'aware', phonetic:'əˈwer', pos:'형용사', meaning:'인식하는', synonyms:['conscious','mindful'],
      example:'She is aware of the risk.', exampleKo:'그녀는 그 위험을 인식하고 있다.', level:'intermediate' },
    { id:'balance', word:'balance', phonetic:'ˈbæləns', pos:'명사', meaning:'균형', synonyms:['steadiness','harmony'],
      example:'Good balance makes walking easier.', exampleKo:'좋은 균형은 걷기를 쉽게 만든다.', level:'intermediate' },
    { id:'benefit', word:'benefit', phonetic:'ˈbenɪfɪt', pos:'명사', meaning:'이점', synonyms:['advantage','gain'],
      example:'Walking has a clear benefit for your heart.', exampleKo:'걷기는 심장에도 분명한 이점이 있다.', level:'intermediate' },
    { id:'blame', word:'blame', phonetic:'bleɪm', pos:'동사', meaning:'탓하다', synonyms:['accuse','fault'],
      example:'Do not blame the dog for the mess.', exampleKo:'그 난장판을 개 탓으로 하지 마라.', level:'intermediate' },
    { id:'brief', word:'brief', phonetic:'briːf', pos:'형용사', meaning:'짧은', synonyms:['short','succinct'],
      example:'He gave a brief answer and left.', exampleKo:'그는 짧게 대답하고 떠났다.', level:'intermediate' },
    { id:'capable', word:'capable', phonetic:'ˈkeɪpəbəl', pos:'형용사', meaning:'유능한', synonyms:['able','skilled'],
      example:'She is capable of fixing it alone.', exampleKo:'그녀는 그것을 혼자 고칠 능력이 있다.', level:'intermediate' },
    { id:'capture', word:'capture', phonetic:'ˈkæptʃər', pos:'동사', meaning:'포착하다', synonyms:['seize','catch'],
      example:'The photo can capture the morning light.', exampleKo:'그 사진은 아침 빛을 포착할 수 있다.', level:'intermediate' },
    { id:'challenge', word:'challenge', phonetic:'ˈtʃælɪndʒ', pos:'명사', meaning:'도전', synonyms:['test','difficulty'],
      example:'Learning to sew was a fun challenge.', exampleKo:'바느질을 배우는 것은 재미있는 도전이었다.', level:'intermediate' },
    { id:'claim', word:'claim', phonetic:'kleɪm', pos:'동사', meaning:'주장하다', synonyms:['assert','state'],
      example:'They claim the soup is sugar free.', exampleKo:'그들은 그 수프가 무설탕이라고 주장한다.', level:'intermediate' },
    { id:'complex', word:'complex', phonetic:'kəmˈpleks', pos:'형용사', meaning:'복잡한', synonyms:['complicated','intricate'],
      example:'The recipe looks complex but is simple.', exampleKo:'그 레시피는 복잡해 보이지만 간단하다.', level:'intermediate' },
    { id:'concentrate', word:'concentrate', phonetic:'ˈkɑːnsəntreɪt', pos:'동사', meaning:'집중하다', synonyms:['focus','attend'],
      example:'I cannot concentrate with the TV on.', exampleKo:'TV가 켜져 있으면 집중할 수 없다.', level:'intermediate' },
    { id:'conclude', word:'conclude', phonetic:'kənˈkluːd', pos:'동사', meaning:'결론짓다', synonyms:['decide','finish'],
      example:'We conclude that the plan works.', exampleKo:'우리는 그 계획이 효과가 있다고 결론짓는다.', level:'intermediate' },
    { id:'confident', word:'confident', phonetic:'ˈkɑːnfɪdənt', pos:'형용사', meaning:'자신감 있는', synonyms:['assured','certain'],
      example:'She sounds confident about the test.', exampleKo:'그녀는 시험에 대해 자신감 있어 들린다.', level:'intermediate' },
    { id:'consider', word:'consider', phonetic:'kənˈsɪdər', pos:'동사', meaning:'고려하다', synonyms:['weigh','ponder'],
      example:'Please consider the cost before you buy.', exampleKo:'사기 전에 비용을 고려해 주세요.', level:'intermediate' },
    { id:'constant', word:'constant', phonetic:'ˈkɑːnstənt', pos:'형용사', meaning:'끊임없는', synonyms:['steady','continuous'],
      example:'The constant noise made me tired.', exampleKo:'끊임없는 소음이 나를 지치게 했다.', level:'intermediate' },
    { id:'contain', word:'contain', phonetic:'kənˈteɪn', pos:'동사', meaning:'함유하다', synonyms:['hold','include'],
      example:'This bread may contain nuts.', exampleKo:'이 빵은 견과류를 함유할 수 있다.', level:'intermediate' },
    { id:'contribute', word:'contribute', phonetic:'kənˈtrɪbjuːt', pos:'동사', meaning:'기여하다', synonyms:['donate','add'],
      example:'Small habits contribute to good health.', exampleKo:'작은 습관이 건강에 기여한다.', level:'intermediate' },
    { id:'convince', word:'convince', phonetic:'kənˈvɪns', pos:'동사', meaning:'설득하다', synonyms:['persuade','satisfy'],
      example:'He tried to convince me to join.', exampleKo:'그는 나를 설득해 참여시키려 했다.', level:'intermediate' },
    { id:'cooperate', word:'cooperate', phonetic:'koʊˈɑːpəreɪt', pos:'동사', meaning:'협력하다', synonyms:['collaborate','assist'],
      example:'The two teams cooperate on the project.', exampleKo:'두 팀이 그 프로젝트에서 협력한다.', level:'intermediate' },
    { id:'crucial', word:'crucial', phonetic:'ˈkruːʃəl', pos:'형용사', meaning:'결정적인', synonyms:['critical','vital'],
      example:'Sleep is crucial for memory.', exampleKo:'잠은 기억에 결정적이다.', level:'intermediate' },
    { id:'decline', word:'decline', phonetic:'dɪˈklaɪn', pos:'동사', meaning:'감소하다', synonyms:['decrease','drop'],
      example:'Sales decline every winter.', exampleKo:'매출은 매 겨울 감소한다.', level:'intermediate' },
    { id:'define', word:'define', phonetic:'dɪˈfaɪn', pos:'동사', meaning:'정의하다', synonyms:['specify','explain'],
      example:'Can you define the word in one line?', exampleKo:'그 단어를 한 줄로 정의해 줄래?', level:'intermediate' },
    { id:'demand', word:'demand', phonetic:'dɪˈmænd', pos:'명사', meaning:'수요', synonyms:['need','request'],
      example:'There is high demand for the class.', exampleKo:'그 수업에 대한 수요가 높다.', level:'intermediate' },
    { id:'deserve', word:'deserve', phonetic:'dɪˈzɜːrv', pos:'동사', meaning:'자격이 있다', synonyms:['merit','earn'],
      example:'You deserve a rest after that work.', exampleKo:'그 일을 하고 나면 쉴 자격이 있다.', level:'intermediate' },
    { id:'determine', word:'determine', phonetic:'dɪˈtɜːrmɪn', pos:'동사', meaning:'결정하다', synonyms:['decide','settle'],
      example:'The test will determine your level.', exampleKo:'그 시험이 당신의 레벨을 결정할 것이다.', level:'intermediate' },
    { id:'distinguish', word:'distinguish', phonetic:'dɪˈstɪŋɡwɪʃ', pos:'동사', meaning:'구별하다', synonyms:['differentiate','separate'],
      example:'It is hard to distinguish the twins.', exampleKo:'그 쌍둥이를 구별하기 어렵다.', level:'intermediate' },
    { id:'efficient', word:'efficient', phonetic:'ɪˈfɪʃənt', pos:'형용사', meaning:'효율적인', synonyms:['effective','productive'],
      example:'This method is more efficient.', exampleKo:'이 방법이 더 효율적이다.', level:'intermediate' },
    { id:'emphasize', word:'emphasize', phonetic:'ˈemfəsaɪz', pos:'동사', meaning:'강조하다', synonyms:['stress','highlight'],
      example:'The teacher will emphasize the key point.', exampleKo:'선생님은 핵심을 강조할 것이다.', level:'intermediate' },
    { id:'encourage', word:'encourage', phonetic:'ɪnˈkɜːrɪdʒ', pos:'동사', meaning:'격려하다', synonyms:['support','inspire'],
      example:'Her friends encourage her to sing.', exampleKo:'그녀의 친구들은 그녀에게 노래하라고 격려한다.', level:'intermediate' },
    { id:'establish', word:'establish', phonetic:'ɪˈstæblɪʃ', pos:'동사', meaning:'설립하다', synonyms:['found','build'],
      example:'They establish a small shop in Busan.', exampleKo:'그들은 부산에 작은 가게를 설립한다.', level:'intermediate' },

    /* ── Advanced · 고급 · 확장 ─────────────────────────── */
    { id:'abundant', word:'abundant', phonetic:'əˈbʌndənt', pos:'형용사', meaning:'풍부한', synonyms:['plentiful','ample'],
      example:'The garden has abundant green leaves.', exampleKo:'그 정원에는 풍부한 초록 잎이 있다.', level:'advanced' },
    { id:'accelerate', word:'accelerate', phonetic:'əkˈseləreɪt', pos:'동사', meaning:'가속하다', synonyms:['hasten','quicken'],
      example:'Heat can accelerate the cooking process.', exampleKo:'열은 조리 과정을 가속할 수 있다.', level:'advanced' },
    { id:'acknowledge', word:'acknowledge', phonetic:'əkˈnɑːlɪdʒ', pos:'동사', meaning:'인정하다', synonyms:['admit','confess'],
      example:'Please acknowledge the mistake at once.', exampleKo:'즉시 실수를 인정해 주세요.', level:'advanced' },
    { id:'adequate', word:'adequate', phonetic:'ˈædɪkwət', pos:'형용사', meaning:'충분한', synonyms:['sufficient','ample'],
      example:'The room has adequate light for reading.', exampleKo:'그 방은 독서에 충분한 빛이 있다.', level:'advanced' },
    { id:'advocate', word:'advocate', phonetic:'ˈædvəkeɪt', pos:'동사', meaning:'옹호하다', synonyms:['support','promote'],
      example:'Many doctors advocate daily walking.', exampleKo:'많은 의사가 매일 걷기를 옹호한다.', level:'advanced' },
    { id:'aesthetic', word:'aesthetic', phonetic:'esˈθetɪk', pos:'형용사', meaning:'미적인', synonyms:['artistic','tasteful'],
      example:'The shelf has an aesthetic appeal.', exampleKo:'그 선반은 미적인 매력이 있다.', level:'advanced' },
    { id:'anticipate', word:'anticipate', phonetic:'ænˈtɪsɪpeɪt', pos:'동사', meaning:'예상하다', synonyms:['expect','foresee'],
      example:'We anticipate a busy weekend.', exampleKo:'우리는 바쁜 주말을 예상한다.', level:'advanced' },
    { id:'apparent', word:'apparent', phonetic:'əˈpærənt', pos:'형용사', meaning:'분명한', synonyms:['clear','evident'],
      example:'It became apparent that he was tired.', exampleKo:'그가 피곤하다는 것이 분명해졌다.', level:'advanced' },
    { id:'articulate', word:'articulate', phonetic:'ɑːrˈtɪkjələt', pos:'형용사', meaning:'명확한', synonyms:['eloquent','fluent'],
      example:'She gave an articulate answer.', exampleKo:'그녀는 명확한 대답을 했다.', level:'advanced' },
    { id:'assess', word:'assess', phonetic:'əˈses', pos:'동사', meaning:'평가하다', synonyms:['evaluate','judge'],
      example:'The teacher will assess your speaking.', exampleKo:'선생님은 당신의 말하기를 평가할 것이다.', level:'advanced' },
    { id:'attribute', word:'attribute', phonetic:'əˈtrɪbjuːt', pos:'동사', meaning:'~의 공으로 돌리다', synonyms:['credit','ascribe'],
      example:'People attribute his success to habit.', exampleKo:'사람들은 그의 성공을 습관 덕분으로 돌린다.', level:'advanced' },
    { id:'authentic', word:'authentic', phonetic:'ɔːˈθentɪk', pos:'형용사', meaning:'진짜의', synonyms:['genuine','real'],
      example:'This restaurant serves authentic Thai food.', exampleKo:'이 식당은 진짜 태국 음식을 낸다.', level:'advanced' },
    { id:'bias', word:'bias', phonetic:'ˈbaɪəs', pos:'명사', meaning:'편견', synonyms:['prejudice','partiality'],
      example:'The survey shows a small bias.', exampleKo:'그 조사는 작은 편견을 보여 준다.', level:'advanced' },
    { id:'cohesive', word:'cohesive', phonetic:'koʊˈhiːsɪv', pos:'형용사', meaning:'응집력 있는', synonyms:['unified','connected'],
      example:'A cohesive team works faster.', exampleKo:'응집력 있는 팀이 더 빨리 일한다.', level:'advanced' },
    { id:'commodity', word:'commodity', phonetic:'kəˈmɑːdəti', pos:'명사', meaning:'상품', synonyms:['goods','merchandise'],
      example:'Water is a precious commodity here.', exampleKo:'여기서 물은 귀한 상품이다.', level:'advanced' },
    { id:'compensate', word:'compensate', phonetic:'ˈkɑːmpenseɪt', pos:'동사', meaning:'보상하다', synonyms:['offset','repay'],
      example:'Nothing can compensate for lost time.', exampleKo:'잃은 시간을 보상할 것은 없다.', level:'advanced' },
    { id:'comprehensive', word:'comprehensive', phonetic:'ˌkɑːmprɪˈhensɪv', pos:'형용사', meaning:'포괄적인', synonyms:['thorough','complete'],
      example:'The guide is comprehensive and clear.', exampleKo:'그 안내서는 포괄적이고 명확하다.', level:'advanced' },
    { id:'comprise', word:'comprise', phonetic:'kəmˈpraɪz', pos:'동사', meaning:'구성하다', synonyms:['consist','include'],
      example:'Five levels comprise this course.', exampleKo:'다섯 레벨이 이 과정을 구성한다.', level:'advanced' },
    { id:'contradict', word:'contradict', phonetic:'ˌkɑːntrəˈdɪkt', pos:'동사', meaning:'반박하다', synonyms:['oppose','deny'],
      example:'The two reports contradict each other.', exampleKo:'두 보고서는 서로 반박한다.', level:'advanced' },
    { id:'controversial', word:'controversial', phonetic:'ˌkɑːntrəˈvɜːrʃəl', pos:'형용사', meaning:'논란이 많은', synonyms:['disputed','debatable'],
      example:'The new rule is controversial.', exampleKo:'그 새 규칙은 논란이 많다.', level:'advanced' },
    { id:'conventional', word:'conventional', phonetic:'kənˈvenʃənəl', pos:'형용사', meaning:'전통적인', synonyms:['traditional','standard'],
      example:'She avoided the conventional design.', exampleKo:'그녀는 전통적인 디자인을 피했다.', level:'advanced' },
    { id:'credible', word:'credible', phonetic:'ˈkredəbəl', pos:'형용사', meaning:'신뢰할 수 있는', synonyms:['believable','reliable'],
      example:'The source seems credible.', exampleKo:'그 출처는 신뢰할 수 있어 보인다.', level:'advanced' },
    { id:'deteriorate', word:'deteriorate', phonetic:'dɪˈtɪriəreɪt', pos:'동사', meaning:'악화되다', synonyms:['worsen','decay'],
      example:'The old chair began to deteriorate.', exampleKo:'그 낡은 의자가 악화되기 시작했다.', level:'advanced' },
    { id:'devise', word:'devise', phonetic:'dɪˈvaɪz', pos:'동사', meaning:'고안하다', synonyms:['design','invent'],
      example:'We devise a simple plan for the week.', exampleKo:'우리는 그 주를 위한 간단한 계획을 고안한다.', level:'advanced' },
    { id:'diminish', word:'diminish', phonetic:'dɪˈmɪnɪʃ', pos:'동사', meaning:'줄어들다', synonyms:['lessen','shrink'],
      example:'Interest in the game will diminish.', exampleKo:'그 게임에 대한 관심은 줄어들 것이다.', level:'advanced' },
    { id:'discrepancy', word:'discrepancy', phonetic:'dɪˈskrepənsi', pos:'명사', meaning:'불일치', synonyms:['difference','gap'],
      example:'There is a discrepancy in the numbers.', exampleKo:'숫자에 불일치가 있다.', level:'advanced' },
    { id:'distort', word:'distort', phonetic:'dɪˈstɔːrt', pos:'동사', meaning:'왜곡하다', synonyms:['twist','warp'],
      example:'The photo can distort the shape.', exampleKo:'그 사진은 모양을 왜곡할 수 있다.', level:'advanced' },
    { id:'diverse', word:'diverse', phonetic:'daɪˈvɜːrs', pos:'형용사', meaning:'다양한', synonyms:['varied','assorted'],
      example:'The city has diverse food.', exampleKo:'그 도시는 다양한 음식이 있다.', level:'advanced' },
    { id:'elaborate', word:'elaborate', phonetic:'ɪˈlæbərət', pos:'형용사', meaning:'정교한', synonyms:['detailed','intricate'],
      example:'She made an elaborate cake.', exampleKo:'그녀는 정교한 케이크를 만들었다.', level:'advanced' },
    { id:'empirical', word:'empirical', phonetic:'ɪmˈpɪrɪkəl', pos:'형용사', meaning:'경험적인', synonyms:['experimental','observed'],
      example:'The claim needs empirical proof.', exampleKo:'그 주장은 경험적인 증거가 필요하다.', level:'advanced' },
    { id:'exceed', word:'exceed', phonetic:'ɪkˈsiːd', pos:'동사', meaning:'초과하다', synonyms:['surpass','outdo'],
      example:'Do not exceed the daily limit.', exampleKo:'하루 한도를 초과하지 마라.', level:'advanced' },
    { id:'explicit', word:'explicit', phonetic:'ɪkˈsplɪsɪt', pos:'형용사', meaning:'명시적인', synonyms:['clear','definite'],
      example:'The rules are explicit about time.', exampleKo:'규칙은 시간에 대해 명시적이다.', level:'advanced' },
    { id:'exploit', word:'exploit', phonetic:'ɪkˈsplɔɪt', pos:'동사', meaning:'활용하다', synonyms:['utilize','harness'],
      example:'We can exploit the small space well.', exampleKo:'우리는 그 작은 공간을 잘 활용할 수 있다.', level:'advanced' },
    { id:'facilitate', word:'facilitate', phonetic:'fəˈsɪlɪteɪt', pos:'동사', meaning:'촉진하다', synonyms:['ease','assist'],
      example:'A checklist can facilitate the work.', exampleKo:'체크리스트는 일을 촉진할 수 있다.', level:'advanced' },
    { id:'feasible', word:'feasible', phonetic:'ˈfiːzəbəl', pos:'형용사', meaning:'실현 가능한', synonyms:['possible','workable'],
      example:'The plan is feasible in one month.', exampleKo:'그 계획은 한 달 안에 실현 가능하다.', level:'advanced' },
    { id:'foster', word:'foster', phonetic:'ˈfɔːstər', pos:'동사', meaning:'육성하다', synonyms:['nurture','cultivate'],
      example:'Good habits foster strong memory.', exampleKo:'좋은 습관이 강한 기억을 육성한다.', level:'advanced' },
    { id:'fundamental', word:'fundamental', phonetic:'ˌfʌndəˈmentəl', pos:'형용사', meaning:'근본적인', synonyms:['basic','essential'],
      example:'Sleep is a fundamental need.', exampleKo:'잠은 근본적인 욕구다.', level:'advanced' },
    { id:'hierarchy', word:'hierarchy', phonetic:'ˈhaɪərɑːrki', pos:'명사', meaning:'위계', synonyms:['ranking','order'],
      example:'The company has a flat hierarchy.', exampleKo:'그 회사는 평평한 위계를 가진다.', level:'advanced' },
    { id:'hypothesis', word:'hypothesis', phonetic:'haɪˈpɑːθəsɪs', pos:'명사', meaning:'가설', synonyms:['theory','assumption'],
      example:'The test supports our hypothesis.', exampleKo:'그 실험은 우리 가설을 뒷받침한다.', level:'advanced' },
    { id:'implicit', word:'implicit', phonetic:'ɪmˈplɪsɪt', pos:'형용사', meaning:'암묵적인', synonyms:['implied','unspoken'],
      example:'There was an implicit promise between them.', exampleKo:'그들 사이에는 암묵적인 약속이 있었다.', level:'advanced' },
    { id:'incentive', word:'incentive', phonetic:'ɪnˈsentɪv', pos:'명사', meaning:'유인, 동기', synonyms:['motive','reward'],
      example:'A small reward is a strong incentive.', exampleKo:'작은 보상은 강한 동기다.', level:'advanced' },
    { id:'incorporate', word:'incorporate', phonetic:'ɪnˈkɔːrpəreɪt', pos:'동사', meaning:'포함하다', synonyms:['integrate','absorb'],
      example:'We incorporate your ideas into the plan.', exampleKo:'우리는 당신의 아이디어를 계획에 포함한다.', level:'advanced' },
    { id:'infer', word:'infer', phonetic:'ɪnˈfɜːr', pos:'동사', meaning:'추론하다', synonyms:['deduce','gather'],
      example:'From the note we infer his plan.', exampleKo:'그 메모로부터 우리는 그의 계획을 추론한다.', level:'advanced' },
    { id:'inherent', word:'inherent', phonetic:'ɪnˈhɪrənt', pos:'형용사', meaning:'내재된', synonyms:['intrinsic','innate'],
      example:'There is an inherent risk in the trip.', exampleKo:'그 여행에는 내재된 위험이 있다.', level:'advanced' },
    { id:'legitimate', word:'legitimate', phonetic:'lɪˈdʒɪtɪmət', pos:'형용사', meaning:'정당한', synonyms:['valid','lawful'],
      example:'She has a legitimate reason to rest.', exampleKo:'그녀는 쉴 정당한 이유가 있다.', level:'advanced' },
    { id:'manipulate', word:'manipulate', phonetic:'məˈnɪpjuleɪt', pos:'동사', meaning:'조작하다', synonyms:['handle','control'],
      example:'Do not manipulate the data.', exampleKo:'데이터를 조작하지 마라.', level:'advanced' },

    /* ── Expert · 심화 · 확장 ─────────────────────────── */
    { id:'aberration', word:'aberration', phonetic:'ˌæbəˈreɪʃən', pos:'명사', meaning:'일탈, 예외적인 것', synonyms:['anomaly','deviation'],
      example:'The cold summer was an aberration.', exampleKo:'추운 여름은 예외적인 일이었다.', level:'expert' },
    { id:'acquiesce', word:'acquiesce', phonetic:'ˌækwiˈes', pos:'동사', meaning:'묵인하다', synonyms:['comply','consent'],
      example:'He chose to acquiesce to the request.', exampleKo:'그는 그 요청을 묵인하기로 했다.', level:'expert' },
    { id:'adamant', word:'adamant', phonetic:'ˈædəmənt', pos:'형용사', meaning:'단호한', synonyms:['firm','unyielding'],
      example:'She was adamant about the deadline.', exampleKo:'그녀는 마감일에 대해 단호했다.', level:'expert' },
    { id:'admonish', word:'admonish', phonetic:'ədˈmɑːnɪʃ', pos:'동사', meaning:'훈계하다', synonyms:['warn','reprimand'],
      example:'The coach will admonish the noisy players.', exampleKo:'코치는 떠드는 선수들을 훈계할 것이다.', level:'expert' },
    { id:'aggregate', word:'aggregate', phonetic:'ˈæɡrɪɡət', pos:'명사', meaning:'총계', synonyms:['total','sum'],
      example:'The aggregate of the scores is high.', exampleKo:'점수의 총계가 높다.', level:'expert' },
    { id:'altruistic', word:'altruistic', phonetic:'ˌæltruˈɪstɪk', pos:'형용사', meaning:'이타적인', synonyms:['selfless','generous'],
      example:'Her altruistic act helped many people.', exampleKo:'그녀의 이타적인 행동은 많은 사람을 도왔다.', level:'expert' },
    { id:'anomaly', word:'anomaly', phonetic:'əˈnɑːməli', pos:'명사', meaning:'변칙', synonyms:['irregularity','exception'],
      example:'The result is an anomaly in the data.', exampleKo:'그 결과는 데이터의 변칙이다.', level:'expert' },
    { id:'apathy', word:'apathy', phonetic:'ˈæpəθi', pos:'명사', meaning:'무관심', synonyms:['indifference','unconcern'],
      example:'Voters showed apathy this year.', exampleKo:'유권자들은 올해 무관심을 보였다.', level:'expert' },
    { id:'appease', word:'appease', phonetic:'əˈpiːz', pos:'동사', meaning:'달래다', synonyms:['pacify','soothe'],
      example:'She tried to appease the angry child.', exampleKo:'그녀는 화난 아이를 달래려 했다.', level:'expert' },
    { id:'ascertain', word:'ascertain', phonetic:'ˌæsərˈteɪn', pos:'동사', meaning:'확인하다', synonyms:['determine','verify'],
      example:'We must ascertain the exact time.', exampleKo:'우리는 정확한 시간을 확인해야 한다.', level:'expert' },
    { id:'austere', word:'austere', phonetic:'ɔːˈstɪr', pos:'형용사', meaning:'간소한', synonyms:['plain','severe'],
      example:'The room was austere but clean.', exampleKo:'그 방은 간소하지만 깨끗했다.', level:'expert' },
    { id:'benevolent', word:'benevolent', phonetic:'bəˈnevələnt', pos:'형용사', meaning:'자애로운', synonyms:['kind','charitable'],
      example:'A benevolent neighbor brought soup.', exampleKo:'자애로운 이웃이 수프를 가져왔다.', level:'expert' },
    { id:'candor', word:'candor', phonetic:'ˈkændər', pos:'명사', meaning:'솔직함', synonyms:['honesty','frankness'],
      example:'He spoke with candor about the failure.', exampleKo:'그는 그 실패에 대해 솔직하게 말했다.', level:'expert' },
    { id:'capricious', word:'capricious', phonetic:'kəˈprɪʃəs', pos:'형용사', meaning:'변덕스러운', synonyms:['fickle','unpredictable'],
      example:'The weather here is capricious.', exampleKo:'이곳의 날씨는 변덕스럽다.', level:'expert' },
    { id:'censure', word:'censure', phonetic:'ˈsenʃər', pos:'동사', meaning:'비난하다', synonyms:['criticize','condemn'],
      example:'The report will censure the company.', exampleKo:'그 보고서는 회사를 비난할 것이다.', level:'expert' },
    { id:'circumvent', word:'circumvent', phonetic:'ˌsɜːrkəmˈvent', pos:'동사', meaning:'우회하다', synonyms:['bypass','evade'],
      example:'They found a way to circumvent the rule.', exampleKo:'그들은 그 규칙을 우회할 방법을 찾았다.', level:'expert' },
    { id:'coalesce', word:'coalesce', phonetic:'ˌkoʊəˈles', pos:'동사', meaning:'합쳐지다', synonyms:['merge','unite'],
      example:'The small groups coalesce into one team.', exampleKo:'작은 모임들이 하나의 팀으로 합쳐진다.', level:'expert' },
    { id:'cogent', word:'cogent', phonetic:'ˈkoʊdʒənt', pos:'형용사', meaning:'설득력 있는', synonyms:['convincing','persuasive'],
      example:'She presented a cogent argument.', exampleKo:'그녀는 설득력 있는 논거를 제시했다.', level:'expert' },
    { id:'complacent', word:'complacent', phonetic:'kəmˈpleɪsənt', pos:'형용사', meaning:'안주하는', synonyms:['smug','self-satisfied'],
      example:'Do not become complacent after one win.', exampleKo:'한 번 이겼다고 안주하지 마라.', level:'expert' },
    { id:'concede', word:'concede', phonetic:'kənˈsiːd', pos:'동사', meaning:'인정하다', synonyms:['admit','yield'],
      example:'He had to concede that she was right.', exampleKo:'그는 그녀가 옳다는 것을 인정해야 했다.', level:'expert' },
    { id:'condone', word:'condone', phonetic:'kənˈdoʊn', pos:'동사', meaning:'용인하다', synonyms:['excuse','overlook'],
      example:'The school will not condone late work.', exampleKo:'그 학교는 늦은 과제를 용인하지 않을 것이다.', level:'expert' },
    { id:'conundrum', word:'conundrum', phonetic:'kəˈnʌndrəm', pos:'명사', meaning:'난제', synonyms:['puzzle','dilemma'],
      example:'The missing key was a real conundrum.', exampleKo:'사라진 열쇠는 정말 난제였다.', level:'expert' },
    { id:'corroborate', word:'corroborate', phonetic:'kəˈrɑːbəreɪt', pos:'동사', meaning:'입증하다', synonyms:['confirm','support'],
      example:'Two witnesses corroborate his story.', exampleKo:'두 목격자가 그의 이야기를 입증한다.', level:'expert' },
    { id:'cynical', word:'cynical', phonetic:'ˈsɪnɪkəl', pos:'형용사', meaning:'냉소적인', synonyms:['skeptical','distrustful'],
      example:'He gave a cynical smile.', exampleKo:'그는 냉소적인 미소를 지었다.', level:'expert' },
    { id:'deference', word:'deference', phonetic:'ˈdefərəns', pos:'명사', meaning:'존중', synonyms:['respect','regard'],
      example:'She spoke with deference to the elder.', exampleKo:'그녀는 어른에게 존중을 담아 말했다.', level:'expert' },
    { id:'denounce', word:'denounce', phonetic:'dɪˈnaʊns', pos:'동사', meaning:'규탄하다', synonyms:['condemn','attack'],
      example:'The group will denounce the policy.', exampleKo:'그 단체는 그 정책을 규탄할 것이다.', level:'expert' },
    { id:'despondent', word:'despondent', phonetic:'dɪˈspɑːndənt', pos:'형용사', meaning:'낙담한', synonyms:['hopeless','dejected'],
      example:'He looked despondent after the news.', exampleKo:'그는 그 소식 후 낙담해 보였다.', level:'expert' },
    { id:'dichotomy', word:'dichotomy', phonetic:'daɪˈkɑːtəmi', pos:'명사', meaning:'이분법', synonyms:['division','contrast'],
      example:'The debate created a false dichotomy.', exampleKo:'그 논쟁은 거짓 이분법을 만들었다.', level:'expert' },
    { id:'discreet', word:'discreet', phonetic:'dɪˈskriːt', pos:'형용사', meaning:'신중한', synonyms:['careful','tactful'],
      example:'Please be discreet about the plan.', exampleKo:'그 계획에 대해 신중해 주세요.', level:'expert' },
    { id:'disparate', word:'disparate', phonetic:'ˈdɪspərət', pos:'형용사', meaning:'이질적인', synonyms:['different','distinct'],
      example:'The room mixes disparate styles.', exampleKo:'그 방은 이질적인 스타일을 섞는다.', level:'expert' },
    { id:'dissent', word:'dissent', phonetic:'dɪˈsent', pos:'명사', meaning:'반대 의견', synonyms:['disagreement','objection'],
      example:'One member voiced dissent.', exampleKo:'한 구성원이 반대 의견을 냈다.', level:'expert' },
    { id:'dogmatic', word:'dogmatic', phonetic:'dɔːɡˈmætɪk', pos:'형용사', meaning:'독단적인', synonyms:['rigid','opinionated'],
      example:'His dogmatic view blocked the talk.', exampleKo:'그의 독단적인 시각이 대화를 막았다.', level:'expert' },
    { id:'eclectic', word:'eclectic', phonetic:'ɪˈklektɪk', pos:'형용사', meaning:'절충적인', synonyms:['varied','wide-ranging'],
      example:'The shelf shows an eclectic mix.', exampleKo:'그 선반은 절충적인 조합을 보여 준다.', level:'expert' },
    { id:'elusive', word:'elusive', phonetic:'iˈluːsɪv', pos:'형용사', meaning:'포착하기 어려운', synonyms:['evasive','slippery'],
      example:'The answer remained elusive.', exampleKo:'그 답은 포착하기 어려운 채로 남았다.', level:'expert' },
    { id:'emulate', word:'emulate', phonetic:'ˈemjuleɪt', pos:'동사', meaning:'모방하다', synonyms:['imitate','mimic'],
      example:'Young singers emulate her style.', exampleKo:'젊은 가수들이 그녀의 스타일을 모방한다.', level:'expert' },
    { id:'eradicate', word:'eradicate', phonetic:'ɪˈrædɪkeɪt', pos:'동사', meaning:'근절하다', synonyms:['eliminate','remove'],
      example:'We hope to eradicate the habit.', exampleKo:'우리는 그 습관을 근절하기를 바란다.', level:'expert' },
    { id:'esoteric', word:'esoteric', phonetic:'ˌesəˈterɪk', pos:'형용사', meaning:'난해한', synonyms:['obscure','arcane'],
      example:'The lecture was too esoteric.', exampleKo:'그 강의는 너무 난해했다.', level:'expert' },
    { id:'exemplify', word:'exemplify', phonetic:'ɪɡˈzemplɪfaɪ', pos:'동사', meaning:'전형적으로 보여 주다', synonyms:['illustrate','represent'],
      example:'This dish can exemplify her cooking.', exampleKo:'이 요리는 그녀의 요리를 전형적으로 보여 준다.', level:'expert' },
    { id:'fastidious', word:'fastidious', phonetic:'fæˈstɪdiəs', pos:'형용사', meaning:'까다로운', synonyms:['fussy','particular'],
      example:'He is fastidious about clean cups.', exampleKo:'그는 깨끗한 컵에 까다롭다.', level:'expert' },
    { id:'fortuitous', word:'fortuitous', phonetic:'fɔːrˈtuːɪtəs', pos:'형용사', meaning:'우연한', synonyms:['accidental','chance'],
      example:'Their meeting was fortuitous.', exampleKo:'그들의 만남은 우연했다.', level:'expert' },
    { id:'futile', word:'futile', phonetic:'ˈfjuːtəl', pos:'형용사', meaning:'헛된', synonyms:['useless','pointless'],
      example:'Arguing with the alarm is futile.', exampleKo:'알람과 다투는 것은 헛된 일이다.', level:'expert' },
    { id:'impede', word:'impede', phonetic:'ɪmˈpiːd', pos:'동사', meaning:'방해하다', synonyms:['hinder','obstruct'],
      example:'Cold weather can impede the work.', exampleKo:'추운 날씨는 그 작업을 방해할 수 있다.', level:'expert' },
    { id:'impervious', word:'impervious', phonetic:'ɪmˈpɜːrviəs', pos:'형용사', meaning:'영향받지 않는', synonyms:['immune','resistant'],
      example:'He is impervious to small setbacks.', exampleKo:'그는 작은 좌절에 영향받지 않는다.', level:'expert' },
    { id:'inadvertent', word:'inadvertent', phonetic:'ˌɪnədˈvɜːrtənt', pos:'형용사', meaning:'부주의한', synonyms:['accidental','unintended'],
      example:'An inadvertent click deleted the file.', exampleKo:'부주의한 클릭이 파일을 지웠다.', level:'expert' },
    { id:'indispensable', word:'indispensable', phonetic:'ˌɪndɪˈspensəbəl', pos:'형용사', meaning:'필수적인', synonyms:['essential','vital'],
      example:'A good knife is indispensable in the kitchen.', exampleKo:'좋은 칼은 부엌에서 필수적이다.', level:'expert' },
    { id:'intransigent', word:'intransigent', phonetic:'ɪnˈtrænzɪdʒənt', pos:'형용사', meaning:'완고한', synonyms:['stubborn','uncompromising'],
      example:'The manager remained intransigent.', exampleKo:'그 관리자는 완고한 채로 남았다.', level:'expert' },
  ];

  /* 확장 단어 5,700개 — words_extra.js 가 먼저 읽혀 window.RV_WORDS_EXTRA 에 담긴다.
     (파일을 읽지 못해도 기본 300단어는 그대로 동작한다.) */
  var EXTRA_WORDS = (typeof window !== 'undefined' && window.RV_WORDS_EXTRA) ? window.RV_WORDS_EXTRA : [];

  /* 레벨 6 숙어·구동사 1,200개 — words_idioms.js 가 먼저 읽혀 window.RV_IDIOMS 에 담긴다. */
  var IDIOM_WORDS = (typeof window !== 'undefined' && window.RV_IDIOMS) ? window.RV_IDIOMS : [];

  /* 레벨 7 필수 보충 411개 — words_essential.js 가 먼저 읽혀 window.RV_ESSENTIAL 에 담긴다. */
  var ESSENTIAL_WORDS = (typeof window !== 'undefined' && window.RV_ESSENTIAL) ? window.RV_ESSENTIAL : [];

  /* 레벨 8 고난도 1,140개 — words_advanced.js 가 먼저 읽혀 window.RV_ADVANCED 에 담긴다. */
  var ADVANCED_WORDS = (typeof window !== 'undefined' && window.RV_ADVANCED) ? window.RV_ADVANCED : [];

  /* 3회(7일차) 복습용 두 번째 예문 — ex2.js 가 먼저 읽혀 window.RV_EX2_RAW 에 담긴다.
     "단어ID\t영어 예문\t한글 해석" 줄바꿈 목록. 파일이 없으면 기본 예문으로 폴백한다. */
  var EX2_MAP = {};
  var EX2_LOADED = false;
  function secondExampleMap() {
    if (EX2_LOADED) return EX2_MAP;
    EX2_LOADED = true;
    var raw = (typeof window !== 'undefined' && typeof window.RV_EX2_RAW === 'string') ? window.RV_EX2_RAW : '';
    if (!raw) return EX2_MAP;
    var lines = raw.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (!ln) continue;
      var a = ln.indexOf('\t');
      if (a < 0) continue;
      var b = ln.indexOf('\t', a + 1);
      if (b < 0) continue;
      var en = ln.slice(a + 1, b);
      var ko = ln.slice(b + 1);
      if (en) EX2_MAP[ln.slice(0, a)] = [en, ko];
    }
    return EX2_MAP;
  }

  /* 4·5회(14·30일차) 복습용 영영 뜻 — en2.js 가 먼저 읽혀 window.RV_EN_RAW 에 담긴다.
     "단어ID\t영어 뜻풀이" 줄바꿈 목록. 파일이 없거나 그 단어가 없으면 예문 빈칸으로 폴백한다. */
  var EN_MAP = {};
  var EN_LOADED = false;
  function englishDefinitionMap() {
    if (EN_LOADED) return EN_MAP;
    EN_LOADED = true;
    var raw = (typeof window !== 'undefined' && typeof window.RV_EN_RAW === 'string') ? window.RV_EN_RAW : '';
    if (!raw) return EN_MAP;
    var lines = raw.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (!ln) continue;
      var a = ln.indexOf('\t');
      if (a < 0) continue;
      var def = ln.slice(a + 1);
      if (def) EN_MAP[ln.slice(0, a)] = def;
    }
    return EN_MAP;
  }

  /* 그 단어의 영영 뜻(없으면 '') — 내 단어·데이터 없는 단어는 빈 값. */
  function englishDefinition(w) {
    if (!w) return '';
    var m = englishDefinitionMap();
    var d = m[w.id];
    if (typeof d !== 'string') d = (typeof w.enDef === 'string') ? w.enDef : '';
    return d;
  }

  /* ── 단어 인덱스 (기본 300 + 확장 5,700 + 내가 추가한 단어) ─────────────
     WORDS·WORD_MAP은 기본 단어와 사용자가 추가한 단어를 합친 목록이다.
     모든 단어는 word · phonetic · pos · meaning · synonyms · example · exampleKo · level을 갖춘다. */
  var CUSTOM_KEY = 'rv_custom_words';
  var customWords = [];
  var WORDS = [];        /* 지금 이 이용권으로 쓸 수 있는 단어 */
  var ALL_WORDS = [];    /* 8,751단어 전체 + 내 단어 */
  var WORD_MAP = {};

  function normalizeWord(ww) {
    if (!ww || typeof ww !== 'object') return ww;
    if (typeof ww.phonetic !== 'string' || !ww.phonetic) {
      ww.phonetic = (typeof ww.pronunciation === 'string') ? ww.pronunciation : '';
    }
    if (typeof ww.pronunciation !== 'string' || !ww.pronunciation) ww.pronunciation = ww.phonetic;
    if (typeof ww.pos !== 'string') ww.pos = '';
    if (Object.prototype.toString.call(ww.synonyms) !== '[object Array]') ww.synonyms = [];
    if (typeof ww.example !== 'string') ww.example = '';
    if (typeof ww.exampleKo !== 'string') ww.exampleKo = '';
    if (!LEVEL_MAP[ww.level]) ww.level = 'basic';
    ww.levelEn = LEVEL_MAP[ww.level].en;
    ww.levelKo = LEVEL_MAP[ww.level].ko;
    return ww;
  }

  /* 무료 체험에서 쓸 수 있는 레벨: 레벨 테스트로 진단된 내 레벨. 진단 전에는 기초.
     숙어·필수(레벨 6·7)는 24문제 진단 대상이 아니므로 무료 체험 레벨로 쓰지 않는다. */
  function isTrialLevel(key) {
    return !!key && !!LEVEL_MAP[key] && key !== 'idiom' && key !== 'essential' && key !== 'hard';
  }
  function freeLevelKey() {
    /* 스크립트를 읽는 시점(loadSettings 전)에도 rebuildWords가 돌기 때문에 settings가 비어 있을 수 있다. */
    var st = settings || {};
    if (st.levelTested === true && isTrialLevel(st.levelTestLevel)) return st.levelTestLevel;
    if (isTrialLevel(st.selectedLevel)) return st.selectedLevel;
    return 'basic';
  }
  function freeLevelKo() {
    var lv = LEVEL_MAP[freeLevelKey()];
    return lv ? lv.ko : '기초';
  }

  /* 무료 체험에서 쓸 수 있는 단어장: 내 레벨 앞 60개. PRO면 전체. */
  function visibleWords(all) {
    if (isPro()) return all.slice();
    var lv = freeLevelKey();
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var w = all[i];
      if (w.custom) continue;
      if (w.level !== lv) continue;
      out.push(w);
      if (out.length >= FREE_WORD_LIMIT) break;
    }
    return out;
  }

  /* 전체 단어 수(내 단어 제외, 숙어·필수·고난도 포함) — 8,751 */
  function baseWordCount() {
    var n = 0;
    for (var i = 0; i < ALL_WORDS.length; i++) { if (!ALL_WORDS[i].custom) n += 1; }
    return n;
  }

  /* 레벨 6 숙어·구동사 수 — 1,200 */
  function idiomCount() {
    var n = 0;
    for (var i = 0; i < ALL_WORDS.length; i++) { if (!ALL_WORDS[i].custom && ALL_WORDS[i].level === 'idiom') n += 1; }
    return n;
  }

  function rebuildWords() {
    var list = [];
    for (var i = 0; i < BASE_WORDS.length; i++) list.push(normalizeWord(BASE_WORDS[i]));
    for (var e = 0; e < EXTRA_WORDS.length; e++) list.push(normalizeWord(EXTRA_WORDS[e]));
    for (var d = 0; d < IDIOM_WORDS.length; d++) list.push(normalizeWord(IDIOM_WORDS[d]));
    for (var s = 0; s < ESSENTIAL_WORDS.length; s++) list.push(normalizeWord(ESSENTIAL_WORDS[s]));
    for (var h = 0; h < ADVANCED_WORDS.length; h++) list.push(normalizeWord(ADVANCED_WORDS[h]));
    for (var j = 0; j < customWords.length; j++) list.push(normalizeWord(customWords[j]));
    /* 두 번째 예문을 붙인다. 없는 단어(내 단어·생성 실패)는 그대로 두고 기본 예문으로 낸다. */
    var ex2map = secondExampleMap();
    for (var q = 0; q < list.length; q++) {
      var pair = ex2map[list[q].id];
      if (pair) { list[q].ex2 = pair[0]; list[q].ex2Ko = pair[1]; }
    }
    ALL_WORDS = list;
    WORDS = visibleWords(list);
    var map = {};
    /* 검색 인덱스: 단어·뜻·동의어를 미리 소문자로 합쳐 둔다. (8,751개 검색을 가볍게)
       무료 체험에서도 레벨 테스트·오답 보기가 전체 레벨 단어를 쓸 수 있도록 ALL_WORDS를 인덱싱한다. */
    for (var k = 0; k < ALL_WORDS.length; k++) {
      var w = ALL_WORDS[k];
      map[w.id] = w;
      w._q = (w.word + ' ' + w.meaning + ' ' + w.synonyms.join(' ')).toLowerCase();
    }
    /* 보기 고르기에서 단어마다 정규식을 새로 만들지 않도록 미리 캐시한다. (6,000단어 대비) */
    for (var k2 = 0; k2 < ALL_WORDS.length; k2++) {
      var w2 = ALL_WORDS[k2];
      var forms = wordForms(w2.word);
      var alts = [];
      for (var f = 0; f < forms.length; f++) alts.push(forms[f].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      w2._re = new RegExp('\\b(?:' + alts.join('|') + ')\\b', 'i');
    }
    WORD_MAP = map;
  }

  /* 저장된 내 단어를 읽어 customWords에 채운다. (부팅에서는 저장하지 않는다) */
  function loadCustomWords() {
    var saved = STORE.get(CUSTOM_KEY, null);
    var list = [];
    if (Object.prototype.toString.call(saved) === '[object Array]') {
      for (var i = 0; i < saved.length; i++) {
        var c = saved[i];
        if (!c || typeof c !== 'object') continue;
        var wd = String(c.word === undefined || c.word === null ? '' : c.word).trim();
        if (!wd) continue;
        var lv = LEVEL_MAP[c.level] ? c.level : 'basic';
        list.push({
          id: (typeof c.id === 'string' && c.id) ? c.id : newCustomId(),
          word: wd,
          phonetic: String(c.phonetic || ''),
          pronunciation: String(c.phonetic || ''),
          pos: String(c.pos || ''),
          meaning: String(c.meaning || ''),
          synonyms: Object.prototype.toString.call(c.synonyms) === '[object Array]' ? c.synonyms.slice(0, 4) : [],
          example: String(c.example || ''),
          exampleKo: String(c.exampleKo || ''),
          level: lv,
          custom: true,
          createdAt: String(c.createdAt || '')
        });
      }
    }
    customWords = list;
  }

  function newCustomId() {
    return 'rv_c_' + (new Date().getTime()).toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  /* 스크립트를 읽는 시점에 기본 300단어 인덱스를 만들어 둔다. (저장값을 건드리지 않는다) */
  rebuildWords();

  var STATUS_FILTERS = [
    { key:'all', label:'전체' }, { key:'none', label:'미학습' }, { key:'short', label:'단기' },
    { key:'review', label:'복습중' }, { key:'long', label:'장기기억' }, { key:'skipped', label:'건너뜀' }
  ];

  /* 에빙하우스 복습 단계: 0 → 1 → 3 → 7 → 14 → 30일 */
  var STEPS = [0, 1, 3, 7, 14, 30];
  var BUCKETS = [
    { key:'today', label:'오늘 복습', short:'오늘', desc:'예정일이 오늘이거나 지난 단어', color:'#0F172A' },
    { key:'d1',    label:'1일차',    short:'1일',  desc:'1일 후 · 가장 먼저 흐려지는 구간', color:'#1D4ED8' },
    { key:'d3',    label:'3일차',    short:'3일',  desc:'2~3일 후', color:'#3B82F6' },
    { key:'d7',    label:'7일차',    short:'7일',  desc:'4~7일 후', color:'#77A7E8' },
    { key:'d14',   label:'14일차',   short:'14일', desc:'8~14일 후', color:'#A9C1DA' },
    { key:'d30',   label:'30일차+',  short:'30일+', desc:'장기기억 · 15일 이상', color:'#A2781D' }
  ];
  var BUCKET_MAP = {};
  for (var bki = 0; bki < BUCKETS.length; bki++) { BUCKET_MAP[BUCKETS[bki].key] = BUCKETS[bki]; }
  var BUCKET_ORDER = ['today', 'd1', 'd3', 'd7', 'd14', 'd30'];

  /* ═══════════════ 2. 저장 · 날짜 유틸 ═══════════════ */

  var SET_KEY = 'rv_settings';
  var SETTINGS_REV = 2;                 /* 2 = 하루 신규 목표 20개 개편 (10·20·30·50 + 직접 입력) */
  var TARGET_OPTIONS = [10, 20, 30, 50];
  var TARGET_MIN = 5, TARGET_MAX = 100;  /* 직접 입력할 수 있는 하루 목표 범위 */
  var DEFAULT_SETTINGS = { selectedLevel:'all', dailyTarget:20, reviewNotifyTime:'09:00', autoSpeak:true, premium_status:false,
    levelTested:false, levelTestScore:null, levelTestLevel:'', levelTestDate:'', levelTestPer:null, levelTestSize:0,
    unlockedMasterLevel:1, equippedCharId:'', introSeen:false, sfx:true,
    hourlyNotify:null, hourlyNotifyLast:0 };

  var STORE = {
    get: function(key, fallback) {
      try {
        var raw = localStorage.getItem(key);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
    },
    remove: function(key) {
      try { localStorage.removeItem(key); } catch (e) {}
    }
  };

  var settings = {};
  function loadSettings() {
    var saved = STORE.get(SET_KEY, null);
    settings = {
      selectedLevel: DEFAULT_SETTINGS.selectedLevel,
      dailyTarget: DEFAULT_SETTINGS.dailyTarget,
      reviewNotifyTime: DEFAULT_SETTINGS.reviewNotifyTime,
      autoSpeak: DEFAULT_SETTINGS.autoSpeak,
      premium_status: false,
      levelTested: false,
      levelTestScore: null,
      levelTestLevel: '',
      levelTestDate: '',
      levelTestPer: null,
      levelTestSize: 0,
      unlockedMasterLevel: 1,
      equippedCharId: '',
      introSeen: false,
      /* 몬스터 보스전 RPG — EXP·코인·처치 기록은 설정과 함께 저장한다(새 저장 키를 만들지 않는다). */
      rpgExp: 0,
      rpgCoins: 0,
      rpgKills: 0,
      rpgBossKills: 0,
      rpgBestCombo: 0,
      rpgDex: {},
      rpgFx: true,
      /* ⚡ 타임어택 — 문제마다 제한 시간을 둘지(기본 ON). */
      rpgTimer: true,
      /* 🔊 효과음 — 콤보·타임어택·배틀 8비트 효과음(기본 ON). */
      sfx: true,
      /* ⏰ 1시간 알림 — 켠 적/끈 적이 없으면(null) 알림 허용 여부로 정한다. */
      hourlyNotify: null,
      hourlyNotifyLast: 0,
      settingsRev: 0
    };
    if (saved && typeof saved === 'object') {
      if (typeof saved.selectedLevel === 'string') settings.selectedLevel = saved.selectedLevel;
      if (typeof saved.dailyTarget === 'number') settings.dailyTarget = Math.round(saved.dailyTarget);
      /* 복습 알림 시간은 저장값이 있을 때만 읽는다. 없으면 메모리상 기본 09:00. */
      if (isValidTime(saved.reviewNotifyTime)) settings.reviewNotifyTime = saved.reviewNotifyTime;
      /* 발음 자동재생도 저장값이 있을 때만 읽는다. 없으면 메모리상 기본 켜짐. */
      if (typeof saved.autoSpeak === 'boolean') settings.autoSpeak = saved.autoSpeak;
      if (typeof saved.premium_status === 'boolean') settings.premium_status = saved.premium_status;
      if (typeof saved.levelTested === 'boolean') settings.levelTested = saved.levelTested;
      if (typeof saved.levelTestScore === 'number') settings.levelTestScore = saved.levelTestScore;
      if (typeof saved.levelTestLevel === 'string') settings.levelTestLevel = saved.levelTestLevel;
      if (typeof saved.levelTestDate === 'string') settings.levelTestDate = saved.levelTestDate;
      if (Object.prototype.toString.call(saved.levelTestPer) === '[object Array]') settings.levelTestPer = saved.levelTestPer.slice();
      /* 진단 만점(문항 수) — 없던 저장값(문항 20개 시절 기록)은 0으로 두고 화면에서 20으로 보여 준다. */
      if (typeof saved.levelTestSize === 'number' && saved.levelTestSize > 0) settings.levelTestSize = saved.levelTestSize;
      /* 30일 마스터 레벨 해금 · 대표 캐릭터 (저장값이 있을 때만 읽는다) */
      if (typeof saved.unlockedMasterLevel === 'number' && saved.unlockedMasterLevel >= 1) {
        settings.unlockedMasterLevel = Math.round(saved.unlockedMasterLevel);
      }
      if (typeof saved.equippedCharId === 'string') settings.equippedCharId = saved.equippedCharId;
      /* 학습 원리(인트로)를 이미 본 사용자인지. 저장값이 있을 때만 읽는다. */
      if (typeof saved.introSeen === 'boolean') settings.introSeen = saved.introSeen;
      /* RPG 진행 — 없던 저장값(구버전)은 0/기본값으로 읽는다. */
      if (typeof saved.rpgExp === 'number' && saved.rpgExp >= 0) settings.rpgExp = Math.round(saved.rpgExp);
      if (typeof saved.rpgCoins === 'number' && saved.rpgCoins >= 0) settings.rpgCoins = Math.round(saved.rpgCoins);
      if (typeof saved.rpgKills === 'number' && saved.rpgKills >= 0) settings.rpgKills = Math.round(saved.rpgKills);
      if (typeof saved.rpgBossKills === 'number' && saved.rpgBossKills >= 0) settings.rpgBossKills = Math.round(saved.rpgBossKills);
      if (typeof saved.rpgBestCombo === 'number' && saved.rpgBestCombo >= 0) settings.rpgBestCombo = Math.round(saved.rpgBestCombo);
      if (saved.rpgDex && typeof saved.rpgDex === 'object' && Object.prototype.toString.call(saved.rpgDex) !== '[object Array]') {
        settings.rpgDex = saved.rpgDex;
      }
      if (typeof saved.rpgFx === 'boolean') settings.rpgFx = saved.rpgFx;
      if (typeof saved.rpgTimer === 'boolean') settings.rpgTimer = saved.rpgTimer;
      if (typeof saved.sfx === 'boolean') settings.sfx = saved.sfx;
      /* 1시간 알림 — 저장값이 있을 때만 읽는다(없으면 알림 허용 여부로 정한다). */
      if (typeof saved.hourlyNotify === 'boolean') settings.hourlyNotify = saved.hourlyNotify;
      if (typeof saved.hourlyNotifyLast === 'number' && saved.hourlyNotifyLast > 0) settings.hourlyNotifyLast = saved.hourlyNotifyLast;
      if (typeof saved.settingsRev === 'number') settings.settingsRev = saved.settingsRev;
    }
    /* 개편 전에 저장된 기본값(10개)은 새 기본값 20개로 읽는다. 페이지 로드 때는 저장하지 않는다. */
    if (settings.dailyTarget === 10 && settings.settingsRev < SETTINGS_REV) settings.dailyTarget = 20;
    var validLevel = settings.selectedLevel === 'all';
    for (var i = 0; i < LEVELS.length; i++) { if (LEVELS[i].key === settings.selectedLevel) validLevel = true; }
    if (!validLevel) settings.selectedLevel = 'all';
    /* 10·20·30·50 칩과 5~100 직접 입력을 모두 목표로 받는다. */
    if (!isValidTarget(settings.dailyTarget)) settings.dailyTarget = DEFAULT_SETTINGS.dailyTarget;
    settings.settingsRev = SETTINGS_REV;
  }
  function saveSettings() { STORE.set(SET_KEY, settings); }

  /* 하루 목표는 5~100 사이 정수만 받는다. (기본 20 · 칩은 10·20·30·50) */
  function isValidTarget(n) {
    return typeof n === 'number' && isFinite(n) && Math.round(n) === n && n >= TARGET_MIN && n <= TARGET_MAX;
  }

  /* ═══════════════ 2-e. 단어 레벨 테스트(진단) ═══════════════ */

  /* 레벨별 문항 수. 고급(Advanced)·심화(Expert)는 6문제씩 두어 상위 레벨 판정이 흔들리지 않게 한다. */
  var LT_PER_LEVEL_BY = [4, 4, 4, 6, 6];        /* 기초 4 · 초급 4 · 중급 4 · 고급 6 · 심화 6 */
  var LT_LEVEL_COUNT = LT_PER_LEVEL_BY.length;  /* 진단은 기초~심화 5레벨만 (숙어 레벨 제외) */
  var LT_SIZE = 0;                              /* 총 문항 수 = 4+4+4+6+6 = 24 */
  for (var ltSi = 0; ltSi < LT_PER_LEVEL_BY.length; ltSi++) LT_SIZE += LT_PER_LEVEL_BY[ltSi];
  var LT_SIZE_LEGACY = 20;                      /* 문항을 늘리기 전 진단 기록의 만점 (저장값에 크기가 없을 때) */
  var LT_FEEDBACK_MS = 560;                     /* 정답/오답 표시 후 자동 진행 */
  var ltState = null;                           /* 진행 중인 진단은 메모리에만 둔다 */
  var ltTimer = null;
  var ltReturnTab = 'home';
  var lastLtCardKey = '';                       /* 진단 화면에 마지막으로 그린 문항의 키 */

  function ltShuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var r = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[r]; a[r] = t;
    }
    return a;
  }

  function ltMeaningKey(m) {
    return String(m === null || m === undefined ? '' : m)
      .replace(/\s+/g, '').replace(/[,./·ㆍ]/g, '');
  }

  /* 기초 → 심화 순으로 레벨별 문항 수(4·4·4·6·6)만큼, 총 24문제 */
  function ltBuildQuestions() {
    var qs = [];
    for (var li = 0; li < LT_LEVEL_COUNT; li++) {
      var pool = [];
      for (var i = 0; i < ALL_WORDS.length; i++) {
        if (ALL_WORDS[i].level === LEVELS[li].key && !ALL_WORDS[i].custom) pool.push(ALL_WORDS[i].id);
      }
      var pick = ltShuffle(pool);
      for (var k = 0; k < LT_PER_LEVEL_BY[li] && k < pick.length; k++) {
        qs.push({ id: pick[k], level: LEVELS[li].key });
      }
    }
    return qs;
  }

  function ltLevelIndex(key) {
    for (var i = 0; i < LEVELS.length; i++) { if (LEVELS[i].key === key) return i; }
    return 0;
  }

  /* 오답 보기 3개는 다른 단어의 한국어 뜻에서, 같은 뜻이 겹치지 않게 고른다. */
  function ltOptionsFor(id) {
    var w = WORD_MAP[id];
    if (!w) return [];
    var used = {};
    used[ltMeaningKey(w.meaning)] = 1;
    var out = [id];
    var pool = ltShuffle(ALL_WORDS);
    for (var i = 0; i < pool.length && out.length < 4; i++) {
      var o = pool[i];
      if (!o || o.id === id) continue;
      var mk = ltMeaningKey(o.meaning);
      if (used[mk]) continue;
      used[mk] = 1;
      out.push(o.id);
    }
    return ltShuffle(out);
  }

  /* 총점(24점 만점) → 시작 레벨. 레벨별 문항 수의 누적(4·8·12·18·24)으로 구간을 잡고,
     바로 위 레벨 문항을 모두 맞히면 한 단계 위로 올린다. */
  function ltLevelOfScore(score, per) {
    var band = LT_LEVEL_COUNT - 1, cum = 0;
    for (var i = 0; i < LT_LEVEL_COUNT; i++) {
      cum += LT_PER_LEVEL_BY[i];
      if (score <= cum) { band = i; break; }
    }
    if (band >= 1 && band < LT_LEVEL_COUNT - 1 && per && per[band + 1] >= LT_PER_LEVEL_BY[band + 1]) band += 1;
    return LEVELS[band].key;
  }

  function ltOpen(returnTab) {
    ltReturnTab = returnTab || activeTab || 'home';
    if (ltTimer) { clearTimeout(ltTimer); ltTimer = null; }
    closeSheet();
    stopSpeech();
    cancelAutoNext();
    ltState = {
      phase: 'intro', qs: [], index: 0, options: null, picked: null,
      result: null, checked: false, correct: 0,
      per: [0, 0, 0, 0, 0], results: [], decided: null
    };
    renderLevelTest();
  }

  function ltStart() {
    if (!ltState) return;
    ltState.qs = ltBuildQuestions();
    ltState.phase = 'q';
    ltState.index = 0;
    ltState.options = null;
    ltState.picked = null;
    ltState.result = null;
    ltState.checked = false;
    ltState.correct = 0;
    ltState.per = [0, 0, 0, 0, 0];
    ltState.results = [];
    ltState.decided = null;
    renderLevelTest();
  }

  function ltPick(idx) {
    if (!ltState || ltState.phase !== 'q' || ltState.checked) return;
    var q = ltState.qs[ltState.index];
    var opts = ltState.options || [];
    var picked = opts[idx];
    if (!q || !picked || !WORD_MAP[picked]) return;
    ltState.picked = picked;
    ltState.checked = true;
    var ok = (picked === q.id);
    ltState.result = ok ? 'correct' : 'wrong';
    var li = ltLevelIndex(q.level);
    if (ok) { ltState.correct += 1; ltState.per[li] += 1; }
    ltState.results[ltState.index] = ok ? 1 : 0;
    renderLevelTest();
    if (ltTimer) clearTimeout(ltTimer);
    ltTimer = setTimeout(ltNext, LT_FEEDBACK_MS);
  }

  /* 「모름」 — 찍지 않고 오답(0점)으로 넘긴다. */
  function ltPickUnknown() {
    if (!ltState || ltState.phase !== 'q' || ltState.checked) return;
    var q = ltState.qs[ltState.index];
    if (!q) return;
    ltState.picked = null;
    ltState.unknown = true;
    ltState.checked = true;
    ltState.result = 'wrong';
    ltState.results[ltState.index] = 0;
    renderLevelTest();
    if (ltTimer) clearTimeout(ltTimer);
    ltTimer = setTimeout(ltNext, LT_FEEDBACK_MS);
  }

  function ltNext() {
    if (!ltState || ltState.phase !== 'q' || !ltState.checked) return;
    ltTimer = null;
    var next = ltState.index + 1;
    if (next >= ltState.qs.length) {
      ltState.phase = 'result';
      ltState.decided = ltLevelOfScore(ltState.correct, ltState.per);
      ltTimer = null;
      renderLevelTest();
      return;
    }
    ltState.index = next;
    ltState.options = null;
    ltState.picked = null;
    ltState.result = null;
    ltState.checked = false;
    renderLevelTest();
  }

  function ltSkipWait() {
    if (ltTimer) { clearTimeout(ltTimer); ltTimer = null; }
    ltNext();
  }

  /* 결과 저장은 사용자가 결과 화면에서 고를 때만 한다. 학습 기록(rv_p_*·rv_d_*)은 건드리지 않는다. */
  function ltApply(levelKey, openPicker) {
    var key = (levelKey && LEVEL_MAP[levelKey]) ? levelKey : 'all';
    settings.selectedLevel = key;
    settings.levelTested = true;
    if (ltState) {
      settings.levelTestScore = ltState.correct;
      settings.levelTestPer = ltState.per.slice();
      settings.levelTestSize = LT_SIZE;
    }
    settings.levelTestLevel = key;
    settings.levelTestDate = todayKey();
    saveSettings();
    if (!isPro()) { rebuildWords(); renderAllViews(); syncProChip(); }
    var ko = LEVEL_MAP[key] ? LEVEL_MAP[key].ko : '';
    ltExit();
    if (openPicker) {
      openSettings();
      toast('레벨을 저장했어요. 설정에서 원하는 레벨을 고르세요.');
    } else {
      toast(ko ? (ko + ' · ' + LEVEL_MAP[key].grade + ' 레벨로 시작할게요.') : '레벨을 저장했어요.');
    }
  }

  /* 건너뛰고 직접 고르기: 이때 처음 levelTested를 저장한다. */
  function ltSkipManual() {
    settings.levelTested = true;
    settings.levelTestLevel = '';
    saveSettings();
    if (!isPro()) { rebuildWords(); renderAllViews(); syncProChip(); }
    var inOnboard = onboardStep === 'leveltest';
    ltExit();
    if (inOnboard) return;   /* 온보딩에서는 4단계(사용법)로 이어진다 */
    openSettings();
    toast('원하는 레벨을 직접 골라 주세요.');
  }

  function ltExit() {
    if (ltTimer) { clearTimeout(ltTimer); ltTimer = null; }
    stopSpeech();
    ltState = null;
    var v = document.getElementById('view-leveltest');
    if (v && v.classList) v.classList.remove('active');
    var nav = document.getElementById('tabbar');
    if (nav) nav.hidden = false;
    var main = document.getElementById('main');
    if (main && main.style) main.style.paddingBottom = '';
    /* 첫 실행 온보딩 3단계로 연 레벨 테스트는 끝나면 4단계(사용법)로 잇는다. */
    if (onboardStep === 'leveltest') { openOnboardingHowto(); return; }
    setTab(ltReturnTab || 'home');
  }

  function ltLevelPills() {
    var html = '';
    for (var i = 0; i < LT_LEVEL_COUNT; i++) {
      html += '<span>' + LEVELS[i].ko + '<em>' + LEVELS[i].en + '</em>' +
        '<i class="lt-grade">' + LEVELS[i].grade + '</i>' +
        (LEVELS[i].cov ? '<i class="lt-cov">수능 약 ' + LEVELS[i].cov + '%</i>' : '') + '</span>';
    }
    return html;
  }

  function ltDotStrip() {
    var html = '<div class="lt-dots" aria-hidden="true">';
    for (var i = 0; i < LT_SIZE; i++) {
      var cls = 'lt-dot';
      if (i < ltState.results.length) cls += ltState.results[i] ? ' ok' : ' no';
      else if (ltState.phase === 'q' && i === ltState.index) cls += ' now';
      html += '<i class="' + cls + '"></i>';
    }
    return html + '</div>';
  }

  function ltIntroHTML() {
    var tested = settings.levelTested === true;
    var cur = LEVEL_MAP[settings.selectedLevel] || null;
    var html = '';
    html += '<section class="lt-card">' +
      '<div class="lt-mascot">' + MASCOT_ART +
        '<span class="hs a">' + SVG_SPARK + '</span><span class="hs b">' + SVG_SPARK + '</span>' +
      '</div>' +
      '<span class="lt-kicker">' + SVG_HEART + '실버 하트의 ' + LT_SIZE + '문제 진단</span>' +
      '<h1 class="lt-title">단어 레벨<br><b>테스트</b></h1>' +
      '<p class="lt-sub">' + (tested
        ? (cur
            ? '지금은 ' + cur.en + ' · ' + cur.ko + ', ' + cur.grade + ' 수준으로 학습 중이에요.<br>' + LT_SIZE + '문제로 내 단어 수준을 다시 진단해 볼까요?'
            : '지금은 전체 레벨로 학습 중이에요.<br>' + LT_SIZE + '문제로 내 단어 수준을 다시 진단해 볼까요?')
        : '총 ' + LT_SIZE + '문제로 내 단어 수준을 진단하고,<br>기초→심화 중 딱 맞는 레벨에서 시작해요.') + '</p>' +
      '<div class="lt-levels">' + ltLevelPills() + '</div>' +
      '<div class="lt-meta"><span><b>' + LT_SIZE + '</b>문제</span><span>' + LT_LEVEL_COUNT + '단계</span><span>약 <b>2~3</b>분</span></div>' +
      '<div class="lt-actions">' +
        '<button class="btn primary" data-action="lt-start">레벨 테스트 시작하기</button>' +
        (tested
          ? '<button class="lt-skip" data-action="lt-close">그냥 돌아가기</button>'
          : '<button class="lt-skip" data-action="lt-skip">' + (onboardStep === 'leveltest' ? '레벨 테스트 건너뛰기 ›' : '건너뛰고 직접 고르기') + '</button>') +
        '<button class="lt-skip" data-action="open-guide">학습 원리 보기 · 에빙하우스 복습 방식</button>' +
      '</div>' +
      '</section>';
    html += '<p class="home-note">테스트는 진단용이라 학습 기록(복습 일정·통계)은 그대로 남아요. 언제든 홈이나 설정에서 다시 볼 수 있어요.</p>';
    return html;
  }

  function ltQuestionHTML() {
    var q = ltState.qs[ltState.index];
    if (!q) return '';
    var w = WORD_MAP[q.id];
    if (!w) return '';
    if (Object.prototype.toString.call(ltState.options) !== '[object Array]' || ltState.options.length < 4) {
      ltState.options = ltOptionsFor(q.id);
    }
    var opts = ltState.options;
    var checked = !!ltState.checked;
    var ok = (ltState.result === 'correct');
    var lv = LEVELS[ltLevelIndex(q.level)];
    var html = '';
    html += '<div class="lt-prog"><span class="eye">단어 레벨 테스트</span>' +
      '<span class="lt-count">' + (ltState.index + 1) + ' / ' + LT_SIZE + '</span></div>';
    html += ltDotStrip();
    html += '<section class="card learn-card lt-q' + (checked ? ' skippable' : '') + '"' +
      (checked ? ' data-action="lt-skip-wait"' : '') + '>' +
      '<div class="learn-top"><span class="badges">' + SVG_HEART +
        '<span class="badge">' + lv.en + '</span></span>' +
        '<span class="count">' + (ltState.index + 1) + ' / ' + LT_SIZE + '</span></div>' +
      '<div class="headword lt-word">' + sylWordHTML(w.word) + '</div>' +
      /* 진단 문항에는 품사를 쓰지 않는다 — 발음기호만 두어 뜻을 유추할 힌트를 줄인다. */
      '<div class="lt-under"><span class="phon">/' + esc(w.pronunciation) + '/</span>' +
        speakBtn(w.word, '발음 듣기') + '</div>' +
      '<p class="lt-q-label">뜻으로 알맞은 것을 고르세요</p>' +
      '<div class="opts lt-opts">';

    for (var i = 0; i < opts.length; i++) {
      var ow = WORD_MAP[opts[i]];
      if (!ow) continue;
      var cls = 'opt lt-opt';
      var mark = '';
      if (checked) {
        if (opts[i] === q.id) { cls += ' correct'; mark = '<span class="opt-mark" aria-hidden="true">✓</span>'; }
        else if (opts[i] === ltState.picked) { cls += ' wrong'; mark = '<span class="opt-mark" aria-hidden="true">✕</span>'; }
        else { cls += ' dim'; }
      }
      html += '<' + (checked ? 'div' : 'button') + ' class="' + cls + '"' +
        (checked ? '' : ' data-action="lt-pick" data-opt="' + i + '"') + '>' +
        '<span class="opt-key" aria-hidden="true">' + String.fromCharCode(65 + i) + '</span>' +
        '<span class="opt-word">' + esc(ow.meaning) + '</span>' + mark +
        '</' + (checked ? 'div' : 'button') + '>';
    }
    html += '</div>';

    if (checked) {
      html += ok
        ? '<div class="fb ok"><span aria-hidden="true">✓</span><span>정답 · <b class="fb-word">' + esc(w.word) + '</b> · ' + esc(w.meaning) + '</span></div>'
        : '<div class="fb bad"><span aria-hidden="true">✕</span><span>' +
          (ltState.unknown ? '건너뛰었어요 · ' : '') +
          '정답은 <b class="fb-word">' + esc(w.word) + '</b> · ' + esc(w.meaning) + '</span></div>';
      html += '<div class="auto-track ' + (ok ? 'ok' : 'bad') + '"><i style="animation-duration:' + LT_FEEDBACK_MS + 'ms"></i></div>' +
        '<p class="auto-hint">이어서 다음 문제로 넘어가요 · 화면을 탭하면 바로</p>';
    } else {
      /* 모르는 단어는 찍지 않고 「모르겠어요」로 넘긴다 — 0점 처리, 다음 문항으로. */
      html += '<button class="lt-unknown" data-action="lt-unknown" aria-label="모르겠어요 — 0점으로 넘어가요">' +
        '<span>모르겠어요</span></button>';
      html += '<p class="lt-q-note">점수는 마지막에 한 번에 알려드려요. 편하게 골라 주세요.</p>';
    }
    html += '</section>';
    return html;
  }

  function ltResultHTML() {
    var score = ltState.correct || 0;
    var per = ltState.per || [0, 0, 0, 0, 0];
    var decided = ltState.decided || ltLevelOfScore(score, per);
    var lv = LEVEL_MAP[decided] || LEVELS[0];
    var bars = '';
    for (var i = 0; i < LT_LEVEL_COUNT; i++) {
      bars += '<div class="lt-bar' + (per[i] ? ' hit' : '') + '">' +
        '<span class="lt-bar-name">' + LEVELS[i].en + '</span><span class="lt-bar-cells">';
      for (var k = 0; k < LT_PER_LEVEL_BY[i]; k++) bars += '<i class="' + (k < per[i] ? 'on' : '') + '"></i>';
      bars += '</span><span class="lt-bar-num">' + per[i] + '/' + LT_PER_LEVEL_BY[i] + '</span></div>';
    }
    var html = '';
    html += '<section class="lt-card lt-result">' +
      '<div class="lt-mascot">' + MASCOT_ART +
        '<span class="hs a">' + SVG_SPARK + '</span><span class="hs b">' + SVG_SPARK + '</span>' +
      '</div>' +
      '<span class="lt-kicker">' + SVG_HEART + '진단 완료</span>' +
      '<p class="lt-res-label">내 단어 레벨은</p>' +
      '<div class="lt-res-level">' + lv.en + '<em>' + lv.ko + '</em>' +
        '<span class="lt-res-grade">' + lv.grade + ' 수준</span></div>' +
      '<div class="lt-res-score"><b>' + score + '</b><span>/ ' + LT_SIZE + ' 정답</span></div>' +
      ltDotStrip() +
      '<div class="lt-bars">' + bars + '</div>' +
      '<div class="lt-actions">' +
        '<button class="btn primary" data-action="lt-apply">' + lv.ko + ' 레벨로 학습 시작하기</button>' +
        '<button class="lt-skip" data-action="lt-pick-level">다른 레벨 직접 고르기</button>' +
      '</div>' +
      '</section>';
    html += '<p class="home-note">' + (isPro() ? '' : '무료 체험은 ' + lv.ko + ' ' + FREE_WORD_LIMIT + '단어까지 열려요. ') + '레벨은 학습하면서 언제든 바꿀 수 있어요. 홈의 레벨 카드나 설정에서 다시 진단할 수 있어요.</p>';
    return html;
  }

  function renderLevelTest() {
    var view = document.getElementById('view-leveltest');
    if (!view) return;
    if (!ltState) { lastLtCardKey = ''; view.innerHTML = ''; return; }
    /* 문항이 바뀌면 지난 문항의 발음 낭독을 끊는다(같은 문항의 피드백 화면은 그대로). */
    var ltKey = ltState.phase + '|' + ltState.index + '|' + ((ltState.qs[ltState.index] && ltState.qs[ltState.index].id) || '');
    if (ltKey !== lastLtCardKey) {
      lastLtCardKey = ltKey;
      stopSpeech();
    }
    var html = '';
    if (ltState.phase === 'intro') html = ltIntroHTML();
    else if (ltState.phase === 'result') html = ltResultHTML();
    else html = ltQuestionHTML();
    view.innerHTML = html;
    var tabs = ['home', 'learn', 'list', 'stats'];
    for (var i = 0; i < tabs.length; i++) {
      var v = document.getElementById('view-' + tabs[i]);
      if (v && v.classList) v.classList.remove('active');
    }
    if (view.classList && view.classList.add) view.classList.add('active');
    var nav = document.getElementById('tabbar');
    if (nav) nav.hidden = true;
    var main = document.getElementById('main');
    if (main && main.style) main.style.paddingBottom = 'calc(30px + env(safe-area-inset-bottom, 0px))';
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* 진단 점수의 만점 — 문항을 늘리기 전(20문항)에 본 기록은 그때 만점으로 보여 준다. */
  function ltScoreMax() {
    var n = settings ? settings.levelTestSize : null;
    return (typeof n === 'number' && n > 0) ? n : LT_SIZE_LEGACY;
  }

  function ltRecheckHTML() {
    var tested = settings.levelTested === true;
    var lv = LEVEL_MAP[settings.selectedLevel] || null;
    var score = (typeof settings.levelTestScore === 'number') ? settings.levelTestScore : null;
    var label = lv ? lv.en : 'LV';
    var txt;
    if (lv) {
      txt = '내 레벨 <b>' + lv.ko + '</b>' +
        (score === null ? '' : ' · 진단 <b>' + score + ' / ' + ltScoreMax() + '</b>') +
        ' · 다시 진단하기';
    } else if (tested) {
      txt = '전체 레벨로 학습 중 · <b>레벨 테스트 보기</b>';
    } else {
      txt = '<b>' + LT_SIZE + '문제로 내 레벨 진단하기</b>';
    }
    return '<button class="lt-recheck" data-action="lt-retake">' +
      '<span class="lt-recheck-lv' + (lv ? '' : ' none') + '">' + label +
        (lv ? '<em>' + lv.grade + '</em>' : '') + '</span>' +
      '<span class="lt-recheck-txt">' + txt + '</span>' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>' +
      '</button>';
  }

  /* ═══════════════ 2-f. 학습 원리 (첫 실행 인트로) ═══════════════ */

  /* 처음 켠 사용자에게는 24문제 레벨 테스트보다 먼저 에빙하우스 망각곡선과 이 앱의 복습 방식을
     설명한다. 부팅만으로는 아무것도 저장하지 않고, 시작 버튼을 눌렀을 때만 introSeen을 남긴다. */
  var guideFrom = 'boot';

  function guideHTML() {
    var tested = settings.levelTested === true;
    /* 첫 실행 온보딩 중에는 닫기를 감춘다. 그 밖에(홈·설정·레벨 테스트)는 언제든 닫을 수 있다. */
    var canClose = !onboardRunning();
    var html = '';
    html += '<div class="gd-wrap">';
    html += '<div class="gd-head">' +
      '<span class="gd-kicker">' + SVG_HEART + '기억의 원리</span>' +
      '<h1 class="gd-title">잊어버리는 건<br><b>당연한 일</b>이에요</h1>' +
      '<p class="gd-sub">그래서 <b>잊힐 때쯤</b> 다시 만나면<br>기억이 훨씬 오래 남아요.</p>' +
      '</div>';

    html += '<section class="gd-card">' +
      '<h2 class="gd-h">' + SVG_SPARK + '에빙하우스 망각곡선</h2>' +
      '<p class="gd-p">사람은 배운 직후부터 빠르게 잊어버려요. <b>하루만 지나면 70% 가까이</b> 잊어버리죠. ' +
      '그런데 잊힐 무렵 한 번 더 떠올리면 기억이 <b>거의 100%</b>로 회복되고, 그다음부터는 더 천천히 잊어요.</p>' +
      '<div class="gd-curve">' + curveSVG(0) + '</div>' +
      '<p class="gd-cap">1·3·7·14·30일, 복습할 때마다 기억이 다시 100%로 올라가요.</p>' +
      '</section>';

    html += '<section class="gd-card">' +
      '<h2 class="gd-h">' + SVG_HEART + '단기기억 → 장기기억, 이렇게 넘어가요</h2>' +
      '<div class="gd-steps">' +
        '<div class="gd-step"><span class="gd-num">1</span><span class="gd-step-b">' +
          '<b>하루만 지나도 70%를 잊어요</b>' +
          '<span>뇌가 「안 쓰는 정보」라고 판단하면 지워 버려요. 잊는 건 게을러서가 아니에요.</span></span></div>' +
        '<div class="gd-step"><span class="gd-num">2</span><span class="gd-step-b">' +
          '<b>잊기 직전에 꺼내면 다시 100%</b>' +
          '<span>완전히 까먹기 직전, 머릿속에서 억지로 꺼내 보는 순간 기억이 되살아나요.</span></span></div>' +
        '<div class="gd-step"><span class="gd-num">3</span><span class="gd-step-b">' +
          '<b>1·3·7·14·30일, 다섯 번이면 장기기억</b>' +
          '<span>이 간격으로 다시 꺼내면 단기기억이 오래 가는 장기기억으로 넘어가요.</span></span></div>' +
      '</div>' +
      '<p class="gd-p" style="margin-top:10px;">아는 단어는 학습 화면에서 <b>「아는 단어 · 건너뛰기」</b>를 누르면 오늘 목표에서 빠지고, ' +
      '그 자리는 다음 새 단어로 채워져요. ' + (isPro() ? '나만의 단어는 단어장에서 직접 추가할 수 있어요.' : '나만의 단어 추가·전체 단어장은 3개월 이용권(PRO)에 들어 있어요.') + '</p>' +
      '</section>';

    html += '<div class="gd-actions">' +
      '<button class="btn primary" data-action="intro-tab" data-intro="quiz">다음 · 이론 퀴즈 풀기 ›</button>' +
      (canClose ? '<button class="btn ghost" data-action="guide-close">닫기</button>' : '') +
      '</div>';
    html += '<p class="gd-note">' +
      (isPro()
        ? (tested
          ? '이 화면은 홈의 <b>학습 원리 · 사용법</b>와 설정에서 언제든 다시 볼 수 있어요.'
          : '레벨 테스트는 ' + LT_SIZE + '문제예요. 이 화면은 홈의 <b>학습 원리 · 사용법</b>에서 다시 볼 수 있어요.')
        : '지금은 <b>' + freeLevelKo() + ' ' + FREE_WORD_LIMIT + '단어 무료 체험</b>이에요. 이 화면은 홈의 <b>학습 원리 · 사용법</b>에서 다시 볼 수 있어요.') +
      '</p>';
    html += '</div>';
    return html;
  }

  function renderGuide() {
    var view = document.getElementById('view-intro');
    if (!view) return;
    view.innerHTML = introShellHTML();
    var views = ['home', 'learn', 'list', 'stats', 'leveltest'];
    for (var i = 0; i < views.length; i++) {
      var v = document.getElementById('view-' + views[i]);
      if (v && v.classList) v.classList.remove('active');
    }
    if (view.classList && view.classList.add) view.classList.add('active');
    var nav = document.getElementById('tabbar');
    if (nav) nav.hidden = true;
    var main = document.getElementById('main');
    if (main && main.style) main.style.paddingBottom = 'calc(30px + env(safe-area-inset-bottom, 0px))';
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function openGuide(from) {
    guideFrom = from || 'home';
    closeSheet();
    stopSpeech();
    cancelAutoNext();
    /* 열 때는 늘 1단계(이론 설명)부터. 퀴즈는 처음부터 다시 풀 수 있게 초기화한다. */
    introTab = 'guide';
    introQuiz = null;
    onboardStep = '';
    renderGuide();
  }

  function hideGuideView() {
    var view = document.getElementById('view-intro');
    if (view && view.classList) view.classList.remove('active');
    var nav = document.getElementById('tabbar');
    if (nav) nav.hidden = false;
    var main = document.getElementById('main');
    if (main && main.style) main.style.paddingBottom = '';
  }

  /* 인트로의 「레벨 테스트 시작하기」: 이때 처음 introSeen을 저장하고 진단 화면으로 넘어간다. */
  function startFromGuide() {
    if (settings.introSeen !== true) {
      settings.introSeen = true;
      saveSettings();
    }
    var back = (guideFrom === 'lt' || guideFrom === 'boot') ? 'home' : activeTab;
    hideGuideView();
    ltOpen(back);
  }

  /* 이미 레벨 테스트를 마친 사용자가 내용만 확인하고 닫을 때 */
  function closeGuide() {
    hideGuideView();
    if (guideFrom === 'lt' && ltState) { renderLevelTest(); return; }
    if (guideFrom === 'boot' && settings.levelTested !== true) {
      /* 무료도 레벨 테스트로 자기 레벨 60단어를 받는다. 인트로는 여기서 닫힌 것으로 본다. */
      if (settings.introSeen !== true) { settings.introSeen = true; saveSettings(); }
      ltOpen('home');
      return;
    }
    setTab(activeTab || 'home');
  }

  function guideActive() {
    var v = document.getElementById('view-intro');
    return !!(v && v.classList && v.classList.contains('active'));
  }

  /* ═══════════════ 2-g. 첫 실행 온보딩 (이론 → 이론 퀴즈 → 사용법) ═══════════════ */

  /* view-intro 한 화면을 세 탭으로 나눠 쓴다.
     1단계 guide(쉬운 이론 설명) → 2단계 quiz(3문제) → 3단계 howto(사용법) 순서가 첫 실행 흐름이다.
     퀴즈·사용법을 봤다는 사실은 저장하지 않는다(기존 저장값·학습 기록은 그대로). */
  var introTab = 'guide';
  var introQuiz = null;
  /* 첫 실행 온보딩 진행 상태: '' | 'leveltest' | 'howto'
     이론 → 이론 퀴즈 → 레벨 테스트 → 사용법 순서로 이어진다. 저장하지 않는다. */
  var onboardStep = '';

  var INTRO_QUIZ = [
    {
      q: '에빙하우스 망각곡선에 따르면, 외운 단어를 복습하지 않으면 <b>하루 만에 약 몇 %</b>를 잊어버릴까요?',
      opts: ['약 10%', '약 30%', '약 70%'],
      answer: 2,
      exp: '뇌가 「안 쓰는 정보」라고 판단해서 하루 만에 약 <b>70%</b>를 지워 버려요. 그래서 하루 뒤 첫 복습이 가장 중요해요.'
    },
    {
      q: '단기기억을 오래 남는 <b>장기기억</b>으로 넘기는 가장 좋은 방법은?',
      opts: ['한 번에 50번 깜빡이듯 읽기', '까먹기 직전 간격(1·3·7·14·30일)으로 직접 떠올리기'],
      answer: 1,
      exp: '완전히 잊기 직전에 머릿속에서 <b>억지로 꺼내는 인출 자극</b>이 장기기억을 만들어요.'
    },
    {
      q: '리리 보카(RIRI VOCAB)에서 예문 빈칸 시험을 <b>3번 틀리면</b> 어떻게 될까요?',
      opts: ['그냥 통과', '1일차로 돌아가 처음부터 다시 복습'],
      answer: 1,
      exp: '기억이 약한 단어는 <b>1일차부터 다시 다져야</b> 진짜 내 단어가 됩니다.'
    }
  ];

  var QUIZ_MARK = ['①', '②', '③'];

  function introTabsHTML() {
    /* 어디서 열었든 탭으로 세 화면을 오갈 수 있게 한다. 레벨 테스트에서 잠깐 열었을 때는 숨긴다. */
    if (guideFrom === 'lt') return '';
    var tabs = [
      { key: 'guide', label: '이론' },
      { key: 'quiz', label: '이론 퀴즈' },
      { key: 'howto', label: '사용법' }
    ];
    var html = '<div class="gd-tabs" role="tablist">';
    for (var i = 0; i < tabs.length; i++) {
      var on = introTab === tabs[i].key;
      html += '<button class="gd-tab' + (on ? ' active' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') +
        '" data-action="intro-tab" data-intro="' + tabs[i].key + '">' + tabs[i].label + '</button>';
    }
    return html + '</div>';
  }

  function introShellHTML() {
    var body = introTab === 'quiz' ? introQuizHTML() : (introTab === 'howto' ? introHowtoHTML() : guideHTML());
    return '<div class="gd-wrap">' + introTabsHTML() + body + '</div>';
  }

  /* 첫 실행 온보딩 흐름 중인지. view-intro를 'boot'로 열었을 때만 온보딩이다. */
  function onboardRunning() {
    return guideFrom === 'boot' &&
      (onboardStep === 'leveltest' || onboardStep === 'howto' || settings.levelTested !== true);
  }

  /* 판매용 웹 빌드에서 무료 상태면 레벨 테스트가 잠겨 있다(build.py의 isPro). */
  function levelTestAvailable() {
    return true;
  }

  /* 3단계: 레벨 테스트. 여기서 레벨을 진단하고, 마치면 4단계(사용법)로 이어진다. */
  function onboardingLevelTest() {
    if (settings.introSeen !== true) { settings.introSeen = true; saveSettings(); }
    if (!levelTestAvailable()) { openOnboardingHowto(); return; }
    onboardStep = 'leveltest';
    hideGuideView();
    ltOpen('onboard');
  }

  /* 4단계: 사용법. 레벨 테스트를 마치거나 건너뛰면 이 화면을 보여 준다. */
  function openOnboardingHowto() {
    onboardStep = 'howto';
    guideFrom = 'boot';
    introTab = 'howto';
    introQuiz = null;
    ltState = null;
    renderGuide();
  }

  function setIntroTab(tab) {
    if (tab !== 'quiz' && tab !== 'guide' && tab !== 'howto') return;
    introTab = tab;
    if (tab === 'quiz' && !introQuiz) startIntroQuiz();
    renderGuide();
  }

  /* ── 2단계: 이론 퀴즈 (3문제) ── */

  function startIntroQuiz() {
    introQuiz = { index: 0, picked: -1, correct: 0, done: false };
  }

  function introQuizHTML() {
    if (!introQuiz) startIntroQuiz();
    var total = INTRO_QUIZ.length;
    var q = INTRO_QUIZ[introQuiz.index];
    var picked = introQuiz.picked;
    var answered = picked >= 0;
    var html = '';

    html += '<div class="gd-head">' +
      '<span class="gd-kicker">' + SVG_SPARK + '장기기억 이론 테스트</span>' +
      '<h1 class="gd-title">방금 읽은 이론,<br><b>3문제</b>로 확인해요</h1>' +
      '<p class="gd-sub">몰라도 괜찮아요. 누르면 바로 <b>이유</b>를 알려 드려요.</p>' +
      '</div>';

    html += '<section class="gd-card qz-card">';
    html += '<div class="qz-top">' +
      '<span class="qz-step">' + (introQuiz.done ? '결과' : 'Q' + (introQuiz.index + 1) + ' / ' + total) + '</span>' +
      '<span class="qz-dots">';
    for (var d = 0; d < total; d++) {
      var dotOn = introQuiz.done || d < introQuiz.index || (d === introQuiz.index && answered);
      html += '<i class="qz-dot' + (dotOn ? ' on' : '') + '"></i>';
    }
    html += '</span>';
    if (!introQuiz.done) html += '<button class="qz-skip" data-action="quiz-skip">건너뛰기 ›</button>';
    html += '</div>';

    if (introQuiz.done) {
      html += quizResultHTML();
    } else {
      html += '<p class="qz-q">' + q.q + '</p><div class="qz-opts">';
      for (var i = 0; i < q.opts.length; i++) {
        var cls = 'qz-opt';
        if (answered) {
          if (i === q.answer) cls += ' correct';
          else if (i === picked) cls += ' wrong';
        }
        html += '<button class="' + cls + '"' + (answered ? ' disabled' : '') +
          ' data-action="quiz-pick" data-opt="' + i + '">' +
          '<span class="qz-mark">' + QUIZ_MARK[i] + '</span><span>' + q.opts[i] + '</span></button>';
      }
      html += '</div>';
      if (answered) {
        html += '<div class="qz-exp' + (picked === q.answer ? ' ok' : '') + '">' +
          '<b>' + (picked === q.answer ? '정답이에요!' : '아쉬워요 · 정답은 ' + QUIZ_MARK[q.answer]) + '</b>' +
          '<p>' + q.exp + '</p></div>';
      }
    }
    html += '</section>';

    if (answered && !introQuiz.done) {
      html += '<div class="gd-actions"><button class="btn primary" data-action="quiz-next">' +
        (introQuiz.index + 1 < total ? '다음 문제' : '결과 보기') + '</button></div>';
    }
    if (introQuiz.done) {
      html += '<div class="gd-actions">' +
        '<button class="btn primary" data-action="onboard-leveltest">' +
        (levelTestAvailable() ? '다음 · 레벨 테스트 ›' : '다음 · 사용법 보기 ›') + '</button>' +
        '<button class="btn ghost" data-action="quiz-retry">다시 풀기</button>' +
        (onboardRunning() ? '' : '<button class="btn ghost" data-action="guide-close">닫기</button>') +
        '</div>' +
        '<p class="gd-note">이 퀴즈는 점수에 들어가지 않아요. 상단 <b>이론 퀴즈</b> 탭에서 언제든 다시 풀 수 있어요.</p>';
    }
    return html;
  }

  function quizResultHTML() {
    var n = introQuiz.correct;
    var line = n === 3 ? '완벽해요. 이론은 이제 마스터예요!'
      : (n === 2 ? '거의 다 왔어요. 하나만 더 기억하면 완벽해요.'
        : '괜찮아요. 이제부터 앱이 대신 챙겨 줄게요.');
    return '<div class="qz-result">' +
      '<p class="qz-result-label">3문제 중</p>' +
      '<p class="qz-score">' + n + '<small> / 3</small></p>' +
      '<p class="qz-result-line">' + line + '</p>' +
      '</div>';
  }

  function quizPick(opt) {
    if (!introQuiz || introQuiz.done || introQuiz.picked >= 0) return;
    var q = INTRO_QUIZ[introQuiz.index];
    if (!(opt >= 0 && opt < q.opts.length)) return;
    introQuiz.picked = opt;
    if (opt === q.answer) introQuiz.correct = introQuiz.correct + 1;
    renderGuide();
  }

  function quizNext() {
    if (!introQuiz || introQuiz.done || introQuiz.picked < 0) return;
    if (introQuiz.index + 1 < INTRO_QUIZ.length) {
      introQuiz.index = introQuiz.index + 1;
      introQuiz.picked = -1;
      renderGuide();
      return;
    }
    introQuiz.done = true;
    renderGuide();
  }

  function quizSkip() {
    if (onboardRunning()) { onboardingLevelTest(); return; }
    introTab = 'howto';
    renderGuide();
  }

  /* ── 3단계: 사용법 ── */

  /* 판매용 웹 빌드(build.py)에는 isPro()가 들어 있다. 무료 상태에서는 레벨 테스트가 잠겨 있으므로
     마지막 버튼이 무료 체험 홈으로 이어진다(미니앱에는 isPro가 없어 항상 startFromGuide). */
  function onboardingStartLabel() {
    if (typeof isPro === 'function' && !isPro()) return '무료 체험 시작하기';
    return '학습 시작하기';
  }

  /* 4단계 완료: 온보딩을 닫고 홈(본 화면)으로. 레벨은 이미 3단계에서 정해졌다. */
  function onboardingStart() {
    if (settings.introSeen !== true) { settings.introSeen = true; saveSettings(); }
    onboardStep = '';
    if (typeof isPro === 'function' && !isPro()) { closeGuide(); return; }
    hideGuideView();
    setTab('home');
  }

  function introHowtoHTML() {
    var firstRun = onboardRunning();
    var html = '';
    html += '<div class="gd-head">' +
      '<span class="gd-kicker">' + SVG_HEART + '사용법</span>' +
      '<h1 class="gd-title">딱 <b>3단계</b>면 끝나요</h1>' +
      '<p class="gd-sub">하루 20개, 5분이면 충분해요.<br>제일 중요한 건 <b>2단계 시험</b>이에요.</p>' +
      '</div>';

    html += '<section class="gd-card">' +
      '<h2 class="gd-h">' + SVG_SPARK + '이렇게 쓰면 돼요</h2>' +
      '<div class="hw-steps">' +
        '<div class="hw-step"><span class="hw-num">1</span><span class="hw-body">' +
          '<em class="hw-step-label">STEP 1</em><b>오늘 단어 익히기</b>' +
          '<span>발음 · 뜻 · 예문을 보며 가볍게 눈도장만 찍어요. 하루 20개가 기본이고 홈에서 목표를 바꿀 수 있어요.</span></span></div>' +
        '<div class="hw-step"><span class="hw-num">2</span><span class="hw-body">' +
          '<em class="hw-step-label">STEP 2</em><b>예문 빈칸 시험</b>' +
          '<span>문맥 속에서 직접 떠올려요. 기회는 <em>3번</em>, 3회 오답이면 그 단어는 <em>1일차</em>로 돌아가 다시 다져요.</span></span></div>' +
        '<div class="hw-step"><span class="hw-num">3</span><span class="hw-body">' +
          '<em class="hw-step-label">STEP 3</em><b>1·3·7·14·30일 복습</b>' +
          '<span>복습 날짜에 맞춰 <em>5분씩</em>만 다시 꺼내 보면 장기기억 완성. 30일을 넘긴 단어는 캐릭터 도감이 열려요. ' +
          '<em>1일차(1회)</em>는 뜻 → 영어 단어, <em>7일차(3회)</em>는 새 예문 빈칸, ' +
          '<em>14일차(4회)</em>는 영어 단어 → 한글 뜻, <em>30일차(5회)</em>는 영영 뜻이 잘못 연결된 단어 찾기로 나와요. ' +
          '3일차(2회)는 배운 예문 빈칸이에요.</span></span></div>' +
      '</div>' +
      '<p class="gd-p" style="margin-top:10px;">아는 단어는 <b>「아는 단어 · 건너뛰기」</b>로 빼면 오늘 목표에서 빠져요. ' +
      '복습 알림은 <b>설정</b>에서 시간을 정할 수 있어요.</p>' +
      '</section>';

    if (firstRun) {
      html += '<div class="gd-actions">' +
        '<button class="btn primary" data-action="onboard-start">' + onboardingStartLabel() + '</button>' +
        '<button class="btn ghost" data-action="intro-tab" data-intro="guide">이론 다시 보기</button>' +
        '</div>';
    } else {
      html += '<div class="gd-actions">' +
        '<button class="btn primary" data-action="intro-tab" data-intro="guide">이론 다시 보기</button>' +
        '<button class="btn ghost" data-action="guide-close">닫기</button>' +
        '</div>';
    }
    html += '<p class="gd-note">홈의 <b>학습 원리 · 사용법</b>과 설정에서 언제든 다시 볼 수 있어요.</p>';
    return html;
  }

  /* ═══════════════ 2-b. 복습 알림 시간 ═══════════════ */

  var TIME_PRESETS = ['08:00', '09:00', '12:00', '18:00', '21:00', '22:00'];

  function isValidTime(v) {
    return typeof v === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v);
  }
  function reviewTime() {
    return isValidTime(settings.reviewNotifyTime) ? settings.reviewNotifyTime : DEFAULT_SETTINGS.reviewNotifyTime;
  }
  function fmtTime12(v) {
    if (!isValidTime(v)) return '';
    var h = Number(v.slice(0, 2));
    var m = v.slice(3, 5);
    var ampm = h < 12 ? '오전' : '오후';
    var hh = h % 12;
    if (hh === 0) hh = 12;
    return ampm + ' ' + hh + ':' + m;
  }

  /* ═══════════════ 2-d. 완료 전까지 1시간마다 알림 ═══════════════ */

  /* 오늘 복습·새 단어가 남아 있는 동안 1시간 간격으로 앱이 직접 알려 준다.
     · 시작: 설정의 「복습 알림 시간」(기본 오전 9:00) 부터
     · 조용한 시간: 밤 11시 ~ 아침 8시에는 울리지 않는다
     · 오늘 몫(복습 + 새 단어 목표)을 다 하면 그날은 그치고, 다음 날 다시 시작한다
     · 마지막 알림 시각은 설정(rv_settings)에 남겨 앱을 다시 열어도 1시간 간격을 지킨다
     시스템 알림을 쓸 수 없는 화면(피클 미니앱 등)에서는 화면 안 배너로 알린다. */
  var HOURLY_GAP_MS = 60 * 60 * 1000;   /* 1시간 */
  var HOURLY_TICK_MS = 60 * 1000;       /* 1분마다 확인 */
  var HOURLY_FROM_HOUR = 8;             /* 아침 8시부터 */
  var HOURLY_TO_HOUR = 23;              /* 밤 11시 전까지 */
  var hourlyTimer = null;
  var hourlyOpenedAt = 0;               /* 이번에 앱을 연 시각 — 저장하지 않는다 */
  var hourlyBannerTimer = null;

  function notifySupported() {
    try { return typeof window !== 'undefined' && typeof window.Notification !== 'undefined'; } catch (e) { return false; }
  }
  function notifyPermission() {
    try { return notifySupported() ? window.Notification.permission : 'unsupported'; } catch (e) { return 'unsupported'; }
  }
  /* 사용자가 켠 적이 있으면 켬, 끈 적이 있으면 끔, 고른 적이 없으면 이미 알림을 허용한 기기에서만 켬 */
  function hourlyOn() {
    if (settings.hourlyNotify === true) return true;
    if (settings.hourlyNotify === false) return false;
    return notifyPermission() === 'granted';
  }
  /* 오늘 아직 남은 일 — 도래한 복습 + 채우지 못한 새 단어 목표.
     새 단어는 실제로 배울 수 있는 후보가 있을 때만 센다(무료 체험 60단어를 다 쓴 경우 등). */
  function hourlyRemaining() {
    var goal = goalState();
    var available = newCandidates().length;
    var newLeft = Math.min(Math.max(0, goal.target - goal.done), available);
    var reviewLeft = dueWords().length;
    return { newLeft: newLeft, reviewLeft: reviewLeft, total: newLeft + reviewLeft };
  }
  function hourlyBody(rem) {
    var parts = [];
    if (rem.reviewLeft) parts.push('복습 ' + rem.reviewLeft + '개');
    if (rem.newLeft) parts.push('새 단어 ' + rem.newLeft + '개');
    return parts.join(' · ') + '가 아직 남아 있어요.';
  }
  function hourlyWindowOpen(d) {
    var h = d.getHours();
    return h >= HOURLY_FROM_HOUR && h < HOURLY_TO_HOUR;
  }
  /* 설정한 알림 시간(기본 오전 9:00) 전에는 울리지 않는다. */
  function hourlyStarted(d) {
    var t = reviewTime();
    var startMin = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    return d.getHours() * 60 + d.getMinutes() >= startMin;
  }
  function hourlyLastAt() {
    return Math.max(Number(settings.hourlyNotifyLast) || 0, hourlyOpenedAt || 0);
  }
  function hourlyTick() {
    if (!hourlyOn()) return;
    var now = new Date();
    if (!hourlyWindowOpen(now) || !hourlyStarted(now)) return;
    var rem = hourlyRemaining();
    if (!rem.total) return;                     /* 오늘 몫을 다 했으면 그날은 그친다 */
    if (!hourlyLastAt()) { hourlyOpenedAt = Date.now(); return; }
    if (Date.now() - hourlyLastAt() < HOURLY_GAP_MS) return;
    /* 학습 중에는 방해하지 않는다 — 화면을 나오면 다음 확인(1분)에서 알린다. */
    if (session && (session.phase === 'learn' || session.phase === 'recall')) return;
    hourlyFire(rem);
  }
  function hourlyFire(rem) {
    var body = hourlyBody(rem);
    settings.hourlyNotifyLast = Date.now();
    saveSettings();
    var visible = true;
    try { visible = (document.visibilityState === 'visible'); } catch (e) { visible = true; }
    /* 앱을 보고 있지 않을 때만 휴대폰(브라우저) 알림을 띄운다. 보고 있으면 화면 안 배너로 충분하다. */
    if (!visible) hourlyNotify('리리 보카 · 오늘 할 단어가 남았어요', body);
    showHourlyBanner(body, visible);
  }
  function hourlyNotify(title, body) {
    var opts = {
      body: body, icon: 'riri-icon.png', badge: 'icons/icon-192.png',
      tag: 'riri-hourly', renotify: true, lang: 'ko-KR'
    };
    try {
      if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) {
            try { reg.showNotification(title, opts); return; } catch (e) {}
          }
          plainNotify(title, body);
        }).catch(function () { plainNotify(title, body); });
        return true;
      }
    } catch (e) {}
    return plainNotify(title, body);
  }
  function plainNotify(title, body) {
    try {
      if (!notifySupported() || notifyPermission() !== 'granted') return false;
      new window.Notification(title, { body: body, icon: 'riri-icon.png', tag: 'riri-hourly' });
      return true;
    } catch (e) { return false; }
  }
  function showHourlyBanner(body, autoHide) {
    var el = document.getElementById('hourly-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hourly-banner';
      el.className = 'hourly-banner';
      el.setAttribute('role', 'status');
      el.innerHTML = '<span class="hb-bell">' + SVG_BELL + '</span>' +
        '<span class="hb-body"><b>리리 보카 · 1시간 알림</b><span id="hourly-banner-text"></span></span>' +
        '<button class="hb-go" data-action="start-today">지금 하기</button>' +
        '<button class="hb-close" data-action="hourly-dismiss" aria-label="알림 닫기">✕</button>';
      document.body.appendChild(el);
    }
    var txt = document.getElementById('hourly-banner-text');
    if (txt) txt.textContent = body;
    el.classList.add('show');
    if (hourlyBannerTimer) { clearTimeout(hourlyBannerTimer); hourlyBannerTimer = null; }
    /* 보고 있을 때만 15초 뒤 스스로 사라진다. 앱을 내려 둔 사이에 왔으면 돌아왔을 때 보이게 둔다. */
    if (autoHide) hourlyBannerTimer = setTimeout(closeHourlyBanner, 15000);
  }
  function closeHourlyBanner() {
    var el = document.getElementById('hourly-banner');
    if (el) el.classList.remove('show');
    if (hourlyBannerTimer) { clearTimeout(hourlyBannerTimer); hourlyBannerTimer = null; }
  }
  /* 알림 권한은 사용자가 토글을 누른 순간에만 묻는다(브라우저 정책). */
  function askNotifyPermission(cb) {
    if (!notifySupported()) { cb('unsupported'); return; }
    var p = notifyPermission();
    if (p === 'granted' || p === 'denied' || p === 'unsupported') { cb(p); return; }
    var done = false;
    var finish = function (state) { if (done) return; done = true; cb(state || 'default'); };
    try {
      var r = window.Notification.requestPermission(finish);
      if (r && typeof r.then === 'function') r.then(finish);
    } catch (e) { finish('unsupported'); }
  }
  function toggleHourly() {
    if (hourlyOn()) {
      settings.hourlyNotify = false;
      saveSettings();
      if (sheetMode === 'settings') openSettings();
      toast('1시간 알림을 껐어요.');
      return;
    }
    settings.hourlyNotify = true;
    hourlyOpenedAt = Date.now();          /* 켠 시각부터 1시간 뒤에 첫 알림 */
    saveSettings();
    if (sheetMode === 'settings') openSettings();
    askNotifyPermission(function (state) {
      if (state === 'granted') toast('🔔 켰어요. 오늘 복습·새 단어가 남아 있으면 1시간마다 알려드려요.');
      else if (state === 'denied') toast('브라우저가 알림을 막고 있어요. 주소창의 사이트 설정에서 알림을 허용하면 앱 밖에서도 알려드려요.');
      else toast('앱을 열어 둔 동안 화면 안 알림으로 1시간마다 알려드려요.');
    });
  }
  function hourlyInit() {
    hourlyOpenedAt = Date.now();
    /* 타이머가 없는 화면(자바스크립트 테스트 스텁·아주 오래된 웹뷰)에서는 조용히 넘어간다. */
    if (typeof setInterval !== 'function') return;
    if (hourlyTimer) { clearInterval(hourlyTimer); hourlyTimer = null; }
    hourlyTimer = setInterval(hourlyTick, HOURLY_TICK_MS);
    try {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') hourlyTick();
      });
    } catch (e) {}
  }

  /* ═══════════════ 2-c. 발음 듣기 ═══════════════ */

  var speechState = null;

  function speechSupported() {
    try {
      return typeof window !== 'undefined' && !!window.speechSynthesis &&
        typeof SpeechSynthesisUtterance !== 'undefined';
    } catch (e) { return false; }
  }

  function setSpeakLabel(btn, text) {
    if (!btn) return;
    try {
      if (btn.querySelector) {
        var s = btn.querySelector('.sp-label');
        if (s) { s.textContent = text; return; }
      }
      btn.textContent = text;
    } catch (e) {}
  }

  function clearSpeechUi() {
    if (!speechState) return;
    var st = speechState;
    speechState = null;
    if (st.btn) {
      try { if (st.btn.classList) st.btn.classList.remove('playing'); } catch (e) {}
      setSpeakLabel(st.btn, st.label);
    }
  }

  function stopSpeech() {
    stopPlaySeq();                    /* 진행 중이던 「발음 3회 · 예문 2회」 반복과 타이머를 함께 끊는다 */
    speechEndHook = null;
    clearSpeechUi();
    stopReadTrack();
    sylStop();
    if (!speechSupported()) return;
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }

  /* trackId를 주면 그 id의 예문 위에서 읽는 단어에 밑줄이 따라간다. */
  function speakEnglish(text, btn, label, trackId) {
    var labelText = label || '발음 듣기';
    var say = String(text === null || text === undefined ? '' : text).trim();
    if (!say) return;
    if (!speechSupported()) {
      toast('이 기기에서는 음성 재생을 지원하지 않아요');
      return;
    }
    stopSpeech();
    var u;
    try {
      u = new SpeechSynthesisUtterance(say);
    } catch (e) {
      toast('이 기기에서는 음성 재생을 지원하지 않아요');
      return;
    }
    u.lang = 'en-US';
    u.rate = 0.92;
    var state = { btn: btn || null, label: labelText, u: u, started: false };
    speechState = state;
    if (btn) {
      try { if (btn.classList) btn.classList.add('playing'); } catch (e) {}
      setSpeakLabel(btn, '재생 중…');
    }
    u.onstart = function () {
      if (speechState === state) state.started = true;
      readNoteStart(u);
      sylNoteStart(u);
    };
    u.onboundary = function (ev) { readNoteBoundary(u, ev); sylNoteBoundary(u, ev); };
    u.onend = function () {
      if (speechState === state) clearSpeechUi();
      readNoteEnd(u, true);
      sylStop();
      fireSpeechEndHook();
    };
    u.onerror = function () {
      if (speechState === state) clearSpeechUi();
      readNoteEnd(u, false);
      sylStop();
      fireSpeechEndHook();
    };
    if (trackId) startReadTrack(trackId, u);
    sylStart(say, u);
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch (e) {
      clearSpeechUi();
      stopReadTrack();
      toast('음성을 재생하지 못했어요');
    }
  }

  function speakBtn(text, label, extraClass, trackId) {
    var lab = label || '발음 듣기';
    return '<button class="speak' + (extraClass ? ' ' + extraClass : '') + '" data-action="speak"' +
      ' data-text="' + esc(text) + '" data-label="' + esc(lab) + '" aria-label="' + esc(lab) + '"' +
      (trackId ? ' data-track="' + esc(trackId) + '"' : '') + '>' +
      '<span class="sp-ico" aria-hidden="true">' + SVG_SOUND + '</span><span class="sp-label">' + esc(lab) + '</span></button>';
  }

  /* ═══════════════ 2-c-2. 예문 따라 읽기 (실시간 밑줄) ═══════════════
     TTS가 읽는 단어에 밑줄이 그어지며 따라간다.
     - boundary 이벤트(대부분의 크롬·WebView)는 charIndex로 정확히 맞춘다.
     - boundary가 안 오는 기기는 250ms 뒤 글자 수 가중치 타이머로 대신 따라간다.
     - 지나간 단어는 밑줄을 남기고(누적), 지금 읽는 단어는 살짝 하이라이트한다. */

  var READ_WORD_RE = /[A-Za-z\u00C0-\u024F0-9]+(?:['\u2019-][A-Za-z\u00C0-\u024F0-9]+)*/g;
  var READ_BOUNDARY_GRACE = 250;   /* 이 안에 boundary가 없으면 fallback 타이머 시작 */
  var READ_MS_PER_CHAR = 64;       /* rate 0.92 기준 대략의 발화 속도 */
  var readTrack = null;

  function readWordInner(word, at, hitStart, hitEnd, cls) {
    if (hitStart < 0 || hitEnd < 0) return esc(word);
    var a = hitStart - at, b = hitEnd - at;
    if (a < 0) a = 0;
    if (b > word.length) b = word.length;
    if (b <= a) return esc(word);
    return (a > 0 ? esc(word.slice(0, a)) : '') +
      '<span class="' + cls + '">' + esc(word.slice(a, b)) + '</span>' +
      (b < word.length ? esc(word.slice(b)) : '');
  }

  /* 예문을 단어별 span(.rd)으로 감싼 HTML. hit 구간(정답 단어)은 hitCls로 강조한다. */
  function readSentenceHTML(text, hitStart, hitEnd, hitCls) {
    var s = String(text === null || text === undefined ? '' : text);
    var cls = hitCls || 'blank filled';
    var hs = typeof hitStart === 'number' ? hitStart : -1;
    var he = typeof hitEnd === 'number' ? hitEnd : -1;
    var out = '', last = 0, m;
    READ_WORD_RE.lastIndex = 0;
    while ((m = READ_WORD_RE.exec(s)) !== null) {
      if (!m[0]) { READ_WORD_RE.lastIndex++; continue; }
      if (m.index > last) out += esc(s.slice(last, m.index));
      out += '<span class="rd" data-cs="' + m.index + '">' +
        readWordInner(m[0], m.index, he > hs ? hs : -1, he > hs ? he : -1, cls) + '</span>';
      last = m.index + m[0].length;
    }
    if (last < s.length) out += esc(s.slice(last));
    return out;
  }

  /* 예문에서 목표 단어(활용형 포함)가 있는 구간 */
  function exampleHitRange(w, text) {
    var ex = String((text === undefined || text === null) ? ((w && w.example) || '') : text);
    var wd = String((w && w.word) || '').trim();
    if (!ex || !wd) return null;
    var m = wordFormRegex(wd).exec(ex);
    return m ? { s: m.index, e: m.index + m[0].length } : null;
  }

  function readNowMs() {
    return (typeof Date !== 'undefined' && Date.now) ? Date.now() : new Date().getTime();
  }

  function readWordsIn(el) {
    var out = [];
    if (!el || !el.querySelectorAll) return out;
    var list = el.querySelectorAll('.rd');
    for (var i = 0; i < list.length; i++) out.push(list[i]);
    return out;
  }

  function readClearUI(t) {
    if (!t || !t.words) return;
    for (var i = 0; i < t.words.length; i++) {
      var el = t.words[i];
      if (!el || !el.classList) continue;
      el.classList.remove('rd-done');
      el.classList.remove('rd-now');
    }
  }

  function stopReadTrack() {
    var t = readTrack;
    readTrack = null;
    if (!t) return;
    if (t.grace) { clearTimeout(t.grace); t.grace = null; }
    if (t.tick) { clearInterval(t.tick); t.tick = null; }
    if (t.fade) { clearTimeout(t.fade); t.fade = null; }
    readClearUI(t);
  }

  /* 단어마다 (글자 수 + 문장부호 쉼) 가중치를 매겨 예상 발화 시간을 나눈다. */
  function readBuildTiming(t) {
    var total = 0;
    t.cum = [];
    for (var i = 0; i < t.words.length; i++) {
      var txt = t.words[i].textContent || '';
      var len = txt.length || 4;
      var pause = /[,;:]\s*$/.test(txt) ? 3 : (/[.?!]\s*$/.test(txt) ? 5 : 1);
      total += len + pause;
      t.cum.push(total);
    }
    t.weightTotal = total || 1;
    t.totalMs = Math.max(700, Math.round(t.weightTotal * READ_MS_PER_CHAR));
  }

  function readSetWord(t, idx) {
    if (!t || !t.words || !t.words.length) return;
    var max = t.words.length - 1;
    if (idx > max) idx = max;
    if (idx < 0) idx = 0;
    for (var i = 0; i < t.words.length; i++) {
      var el = t.words[i];
      if (!el || !el.classList) continue;
      if (i <= idx) el.classList.add('rd-done');
      else el.classList.remove('rd-done');
      if (i === idx) el.classList.add('rd-now');
      else el.classList.remove('rd-now');
    }
    t.idx = idx;
  }

  function readStartTick(t) {
    if (!t || readTrack !== t || t.tick || t.boundary) return;
    if (!t.startedAt) t.startedAt = readNowMs();
    t.tick = setInterval(function () {
      if (readTrack !== t || t.boundary) return;
      var elapsed = readNowMs() - t.startedAt;
      var idx = 0;
      for (var i = 0; i < t.cum.length; i++) {
        var at = i === 0 ? 0 : Math.round(t.totalMs * t.cum[i - 1] / t.weightTotal);
        if (elapsed >= at) idx = i;
        else break;
      }
      if (idx !== t.idx) readSetWord(t, idx);
    }, 55);
  }

  /* 말하기 직전에 호출: 화면의 예문 단어를 찾아 첫 단어를 짚고, boundary/타이머를 기다린다. */
  function startReadTrack(id, u) {
    stopReadTrack();
    var el = null;
    try { el = document.getElementById(id); } catch (e) { el = null; }
    if (!el) return null;
    var words = readWordsIn(el);
    if (!words.length) return null;
    var t = { id: id, el: el, words: words, u: u || null, idx: -1,
      startedAt: 0, boundary: false, tick: null, grace: null, fade: null,
      cum: [], weightTotal: 1, totalMs: 0 };
    readTrack = t;
    readBuildTiming(t);
    readSetWord(t, 0);
    t.grace = setTimeout(function () {
      t.grace = null;
      if (readTrack !== t || t.boundary) return;
      readStartTick(t);
    }, READ_BOUNDARY_GRACE);
    return t;
  }

  function readNoteStart(u) {
    var t = readTrack;
    if (!t || t.u !== u) return;
    if (!t.startedAt) t.startedAt = readNowMs();
    /* fallback 타이머가 먼저 돌고 있었다면 실제 발화 시작 시각으로 다시 맞춘다. */
    if (t.tick && !t.boundary) t.startedAt = readNowMs();
  }

  function readNoteBoundary(u, ev) {
    var t = readTrack;
    if (!t || t.u !== u) return;
    if (ev && ev.name && ev.name !== 'word' && ev.name !== 'sentence') return;
    var ci = (ev && typeof ev.charIndex === 'number') ? ev.charIndex : -1;
    if (ci < 0) return;
    if (t.grace) { clearTimeout(t.grace); t.grace = null; }
    t.boundary = true;
    if (t.tick) { clearInterval(t.tick); t.tick = null; }
    var idx = 0;
    for (var i = 0; i < t.words.length; i++) {
      var cs = Number(t.words[i].getAttribute('data-cs'));
      if (!isNaN(cs) && cs <= ci) idx = i;
    }
    readSetWord(t, idx);
  }

  function readNoteEnd(u, complete) {
    var t = readTrack;
    if (!t || t.u !== u) return;
    if (t.grace) { clearTimeout(t.grace); t.grace = null; }
    if (t.tick) { clearInterval(t.tick); t.tick = null; }
    if (!complete) { stopReadTrack(); return; }
    /* 끝까지 읽었으면 밑줄을 모두 남긴 뒤 잠시 후 지운다. */
    for (var i = 0; i < t.words.length; i++) {
      if (t.words[i] && t.words[i].classList) {
        t.words[i].classList.add('rd-done');
        t.words[i].classList.remove('rd-now');
      }
    }
    t.fade = setTimeout(function () {
      t.fade = null;
      if (readTrack === t) stopReadTrack();
    }, 900);
  }

/* ═══════════════ 2-c-2c. 단어 음절 분할·발음 강조 ═══════════════ */
  /* 발음이 시작되면 단어의 음절 밑줄이 발음 순서대로 파란색으로 지나간다.
     - 삼성 인터넷·안드로이드 WebView 는 단어 안쪽 음절 경계(boundary)를 주지 않으므로,
       utterance.rate 와 음절 글자 수 비중으로 만든 타이머가 기본이다.
     - boundary 가 들어오면(단어 단위) 앞으로만 맞춰 준다.
     - 카드 이동·재생 취소·다른 단어 재생에서 타이머와 강조가 통째로 정리된다. */

  var SYL_MIN_MS = 430;        /* 한 단어를 읽는 최소 시간 */
  var SYL_MS_PER_CHAR = 96;    /* rate 0.92 기준 글자당 대략의 발화 시간 */
  var SYL_TICK_MS = 26;

  var sylTrack = null;

  /* 화면에 있는 같은 단어의 음절 상자(.syls)를 모두 찾는다 */
  function sylNodes(word) {
    var key = String(word === null || word === undefined ? '' : word).toLowerCase().replace(/\s+/g, ' ').replace(/^ | $/g, '');
    var out = [];
    if (!key) return out;
    var list = null;
    try { list = document.querySelectorAll('.syls'); } catch (e) { return out; }
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-word') === key) out.push(list[i]);
    }
    return out;
  }

  function sylClearUI(t) {
    if (!t || !t.items) return;
    for (var i = 0; i < t.items.length; i++) {
      try { if (t.items[i].classList) t.items[i].classList.remove('on'); } catch (e) {}
    }
  }

  function sylStop() {
    var t = sylTrack;
    sylTrack = null;
    if (!t) return;
    if (t.tick) { clearInterval(t.tick); t.tick = null; }
    sylClearUI(t);
  }

  /* 음절마다 발음 시간 비중 — 글자 수 + 모음 수 + 마지막 음절 꼬리 */
  function sylTiming(texts) {
    var starts = [], sum = 0, i, k, s, v, wgt;
    for (i = 0; i < texts.length; i++) {
      s = String(texts[i] || '');
      v = 0;
      for (k = 0; k < s.length; k++) if ('aeiouy'.indexOf(s.charAt(k).toLowerCase()) >= 0) v++;
      wgt = 1.0 + s.length * 0.55 + v * 0.75;
      if (i === texts.length - 1) wgt += 0.9;
      starts.push(sum);
      sum += wgt;
    }
    return { starts: starts, total: sum || 1 };
  }

  function sylSet(t, idx) {
    if (!t || t.idx === idx) return;
    t.idx = idx;
    for (var i = 0; i < t.items.length; i++) {
      var el = t.items[i];
      if (!el || !el.classList) continue;
      if (Number(el.getAttribute('data-i')) === idx) el.classList.add('on');
      else el.classList.remove('on');
    }
  }

  function sylTick(t) {
    if (sylTrack !== t) return;
    var elapsed = readNowMs() - t.startedAt;
    var idx = 0, i;
    for (i = 0; i < t.starts.length; i++) {
      if (elapsed >= t.starts[i]) idx = i;
      else break;
    }
    sylSet(t, idx);
    /* 발화가 끝났다는 신호를 못 받아도 마지막 음절 뒤에서 스스로 정리한다. */
    if (elapsed > t.totalMs + 900) sylStop();
  }

  function sylStartSweep(t) {
    if (!t) return;
    if (t.tick) { clearInterval(t.tick); t.tick = null; }
    t.startedAt = readNowMs();
    t.tick = setInterval(function () { sylTick(t); }, SYL_TICK_MS);
  }

  /* 말하기 직전에 호출 — 같은 단어를 보여 주는 음절 상자를 찾아 첫 음절을 짚는다. */
  function sylStart(word, u) {
    sylStop();
    var nodes = sylNodes(word);
    if (!nodes.length) return null;
    var items = [], texts = [], i, j, list;
    for (i = 0; i < nodes.length; i++) {
      list = nodes[i].querySelectorAll('.syl');
      for (j = 0; j < list.length; j++) {
        items.push(list[j]);
        if (i === 0) texts.push(list[j].textContent || '');
      }
    }
    if (!items.length) return null;
    var chars = 0;
    for (i = 0; i < texts.length; i++) chars += String(texts[i] || '').length;
    var rate = (u && u.rate) ? u.rate : 0.92;
    var timing = sylTiming(texts);
    var totalMs = Math.max(SYL_MIN_MS, Math.round(chars * SYL_MS_PER_CHAR * (0.92 / rate)));
    var t = { items: items, idx: -1, startedAt: 0, tick: null, u: u || null,
      texts: texts, totalMs: totalMs,
      starts: (function () { var a = [], k; for (k = 0; k < timing.starts.length; k++) a.push(timing.starts[k] * totalMs / timing.total); return a; })() };
    sylTrack = t;
    sylSet(t, 0);
    sylStartSweep(t);
    return t;
  }

  /* 실제 발화가 시작된 시각으로 타이머를 다시 맞춘다. */
  function sylNoteStart(u) {
    var t = sylTrack;
    if (!t || t.u !== u) return;
    sylSet(t, 0);
    sylStartSweep(t);
  }

  /* boundary 가 오면(주로 단어 단위) 뒤로 가지 않고 앞으로만 맞춘다. */
  function sylNoteBoundary(u, ev) {
    var t = sylTrack;
    if (!t || t.u !== u) return;
    if (!ev || typeof ev.charIndex !== 'number') return;
    var ci = ev.charIndex, at = 0, idx = -1, i;
    for (i = 0; i < t.texts.length; i++) {
      if (at <= ci) idx = i;
      at += String(t.texts[i] || '').length + 1;
    }
    if (idx > t.idx) sylSet(t, idx);
  }

  /* 단어를 음절별 span 으로 — 발음할 때 이 상자를 찾아 밑줄을 옮긴다. */
  function sylWordHTML(word) {
    var raw = String(word === null || word === undefined ? '' : word);
    var parts = sylParts(raw);
    var out = '<span class="syls" data-word="' + esc(raw.toLowerCase().replace(/\s+/g, ' ').replace(/^ | $/g, '')) + '">';
    var idx = 0, i, j, p, off, piece;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      if (i > 0) out += ' ';
      out += '<span class="syl-w">';
      off = 0;
      for (j = 0; j < p.syls.length; j++) {
        piece = p.raw.substr(off, p.syls[j].length) || p.syls[j];
        off += p.syls[j].length;
        out += '<span class="syl" data-i="' + idx + '">' + esc(piece) + '</span>';
        idx++;
      }
      out += '</span>';
    }
    out += '</span>';
    return out;
  }

  /* 검증·디버깅용 읽기 전용 창구 (window.RV_GAME 과 같은 결) */
  try {
    if (typeof window !== 'undefined') {
      window.RV_SYL = {
        split: syllabify,
        html: sylWordHTML,
        active: function () {
          var el = null;
          try { el = document.querySelector('.syls .syl.on'); } catch (e) { return null; }
          return el ? { i: Number(el.getAttribute('data-i')), text: el.textContent } : null;
        },
        count: function (word) {
          var n = sylNodes(word);
          return n.length ? n[0].querySelectorAll('.syl').length : 0;
        }
      };
    }
  } catch (e_rvsyl) {}

  var SYL_ONSET2 = {
    bl: 1, br: 1, ch: 1, cl: 1, cr: 1, dr: 1, dw: 1, fl: 1, fr: 1, gl: 1, gr: 1,
    kn: 1, ph: 1, pl: 1, pr: 1, qu: 1, sc: 1, sh: 1, sk: 1, sl: 1, sm: 1, sn: 1,
    sp: 1, st: 1, sw: 1, th: 1, tr: 1, tw: 1, wh: 1, wr: 1
  };
  var SYL_ONSET3 = { scr: 1, spl: 1, spr: 1, squ: 1, str: 1, shr: 1, thr: 1, sch: 1, phr: 1, chr: 1 };
  var SYL_CODA_PAIR = { ck: 1, ng: 1, gh: 1, dg: 1, tch: 1, dge: 1 };
  var SYL_DOUBLE = 'bcdfgklmnprstvz';
  var SYL_GLIDE = 'ieu';           /* 모음 덩어리 첫 글자가 이 셋이면 다음 음절은 시작자음이 없다 */
  var SYL_IO_KEEP = 'lntscgh';     /* 이 자음 뒤의 io·iu 는 한 덩어리로 읽힌다 (opin·ion, mil·lion) */
  var SYL_COMPOUND = ['some', 'any', 'every', 'never', 'other', 'over', 'under', 'out', 'up',
    'down', 'back', 'after', 'fore', 'well', 'home', 'work', 'life', 'water', 'hand', 'head',
    'book', 'sun', 'moon', 'day', 'night', 'week', 'year', 'school', 'class', 'room', 'self',
    'half', 'mid', 'near', 'time', 'no'];
  
  function sylIsV(ch) { return ch === 'a' || ch === 'e' || ch === 'i' || ch === 'o' || ch === 'u'; }
  function sylHasV(w) {
    for (var i = 0; i < w.length; i++) if (sylIsV(w.charAt(i)) || w.charAt(i) === 'y') return true;
    return false;
  }
  
  /* 모음 핵 표시 — y 는 앞이 자음일 때만 모음, qu·gu 뒤의 u 는 반모음 */
  function sylMarks(w) {
    var n = w.length, out = [], i, c, p, nx;
    for (i = 0; i < n; i++) {
      c = w.charAt(i);
      var v = sylIsV(c);
      if (!v && c === 'y' && i > 0) {
        p = w.charAt(i - 1);
        v = !sylIsV(p) && p !== 'y';
      }
      if (v && c === 'u' && i > 0) {
        p = w.charAt(i - 1);
        nx = i + 1 < n ? w.charAt(i + 1) : '';
        if ((p === 'q' || p === 'g') && (sylIsV(nx) || nx === 'y')) v = false;
      }
      out.push(v);
    }
    return out;
  }
  
  /* 자음군에서 다음 음절이 가져갈 시작자음 수 */
  function sylOnsetTake(cl) {
    var L = cl.length, t3, t2, t1;
    if (L <= 0) return 0;
    if (L === 1) return cl === 'x' ? 0 : 1;
    if (SYL_CODA_PAIR[cl]) return 0;
    if (L === 2 && cl.charAt(0) === cl.charAt(1) && SYL_DOUBLE.indexOf(cl.charAt(0)) >= 0) return 1;
    if (L >= 3) {
      t3 = cl.slice(L - 3);
      if (SYL_ONSET3[t3]) return 3;
    }
    t2 = cl.slice(L - 2);
    if (SYL_ONSET2[t2]) return 2;
    t1 = cl.charAt(L - 1);
    if (t1 === 'x') return 0;
    return 1;
  }
  
  /* 접미사 꼬리 — [꼬리, 최소 길이, 앞 글자가 자음이어야 하는지] */
  var SYL_TAILS = [
    { t: 'tion', min: 5 }, { t: 'sion', min: 5 }, { t: 'cian', min: 5 },
    { t: 'tious', min: 6 }, { t: 'cious', min: 6 }, { t: 'tial', min: 5 }, { t: 'cial', min: 5 },
    { t: 'ment', min: 7 }, { t: 'ness', min: 6 }, { t: 'less', min: 6 }, { t: 'able', min: 6, stem: 4 },
    { t: 'ful', min: 6 }, { t: 'ship', min: 6 }, { t: 'hood', min: 6 },
    { t: 'ward', min: 6 }, { t: 'some', min: 7 }, { t: 'wise', min: 6 },
    { t: 'ly', min: 5, cons: 1 }
  ];
  
  function sylConsAt(w, i) {
    var c = w.charAt(i);
    return !!c && !sylIsV(c) && c !== 'y';
  }
  
  /* 모음 덩어리 안에서 음절이 갈리는 자리 (i+o/a/u, u+a/o) — 없으면 -1 */
  function sylHiatus(w, s, e) {
    var i = s, a = w.charAt(s), b = w.charAt(s + 1);
    if (e <= s) return -1;
    var prev = s > 0 ? w.charAt(s - 1) : '';
    if (!prev || sylIsV(prev) || prev === 'y') return -1;
    if (a === 'i') {
      if (b !== 'o' && b !== 'a' && b !== 'u') return -1;
      if ((b === 'o' || b === 'u') && SYL_IO_KEEP.indexOf(prev) >= 0) return -1;
      return s + 1;
    }
    if (a === 'u') {
      if (b !== 'a' && b !== 'o') return -1;
      if (prev === 'q' || prev === 'g') return -1;
      return s + 1;
    }
    return -1;
  }
  
  /* 한 단어(공백 없음)를 음절 배열로 */
  function sylCore(w) {
    var n = w.length;
    if (n <= 2) return [w];
  
    var i, tail, stem, before, cut;
    /* 꼬리 접미사 떼기 */
    for (i = 0; i < SYL_TAILS.length; i++) {
      tail = SYL_TAILS[i];
      if (n < tail.min || w.slice(n - tail.t.length) !== tail.t) continue;
      before = n - tail.t.length;
      if (before < 2) continue;
      stem = w.slice(0, before);
      if (!sylHasV(stem)) continue;
      if (tail.stem && stem.length < tail.stem) continue;
      if (tail.cons && !sylConsAt(stem, stem.length - 1)) continue;
      return sylCore(stem).concat([tail.t]);
    }
    /* 합성어 첫머리 (some·thing, every·body, night·mare) */
    for (i = 0; i < SYL_COMPOUND.length; i++) {
      stem = SYL_COMPOUND[i];
      if (w.length <= stem.length + 2 || w.slice(0, stem.length) !== stem) continue;
      var rest = w.slice(stem.length);
      if (!sylHasV(rest)) continue;
      return sylCore(stem).concat(sylCore(rest));
    }
    /* -ed (want·ed / need·ed / decid·ed) */
    if (n >= 4 && w.slice(n - 2) === 'ed') {
      before = w.charAt(n - 3);
      if (before === 't' || before === 'd') return sylCore(w.slice(0, n - 2)).concat(['ed']);
    }
    /* -es (box·es / watch·es / wish·es) */
    if (n >= 4 && w.slice(n - 2) === 'es') {
      stem = w.slice(0, n - 2);
      if (/[sxz]$/.test(stem) || /(ch|sh)$/.test(stem)) return sylCore(stem).concat(['es']);
    }
    /* -ing — 앞이 모음이면 따로 (go·ing / see·ing) */
    if (n >= 5 && w.slice(n - 3) === 'ing' && sylIsV(w.charAt(n - 4))) {
      return sylCore(w.slice(0, n - 3)).concat(['ing']);
    }
    /* -Cle (lit·tle / ta·ble / sim·ple / pos·si·ble) */
    if (n >= 4 && w.slice(n - 2) === 'le' && sylConsAt(w, n - 3)) {
      stem = w.slice(0, n - 3);
      if (sylHasV(stem)) return sylCore(stem).concat([w.slice(n - 3)]);
    }
  
    var marks = sylMarks(w);
    /* 마지막 무음 e — 앞에 모음이 있고 바로 앞이 자음일 때만 */
    if (marks[n - 1] && w.charAt(n - 1) === 'e' && !sylIsV(w.charAt(n - 2))) {
      var hasV = false;
      for (i = 0; i < n - 2; i++) if (marks[i]) { hasV = true; break; }
      if (hasV) marks[n - 1] = false;
    }
  
    var nuclei = [], s;
    i = 0;
    while (i < n) {
      if (!marks[i]) { i++; continue; }
      s = i;
      while (i + 1 < n && marks[i + 1]) i++;
      nuclei.push({ s: s, e: i });
      i++;
    }
    /* 모음 덩어리 갈림 (ra·di·o, dub·i·ous) */
    var split = [];
    for (i = 0; i < nuclei.length; i++) {
      cut = sylHiatus(w, nuclei[i].s, nuclei[i].e);
      if (cut > 0) {
        split.push({ s: nuclei[i].s, e: cut - 1 });
        nuclei[i] = { s: cut, e: nuclei[i].e };
      }
      split.push(nuclei[i]);
    }
    nuclei = split;
  
    if (nuclei.length <= 1) return [w];
  
    var cuts = [];
    for (i = 0; i + 1 < nuclei.length; i++) {
      var A = nuclei[i], B = nuclei[i + 1];
      var from = A.e + 1, to = B.s - 1, cl = w.slice(from, to + 1);
      var at;
      if (!cl) {
        at = B.s;                                   /* 모음이 맞닿은 경우 (hiatus) */
      } else if (cl.length === 1 && B.e > B.s && SYL_GLIDE.indexOf(w.charAt(B.s)) >= 0) {
        at = B.s;                                   /* ient·ion·eo 앞 자음은 앞 음절 받침 */
      } else {
        at = B.s - sylOnsetTake(cl);
      }
      if (at <= A.e) at = A.e + 1;
      if (at >= B.e + 1) at = B.e;
      cuts.push(at);
    }
  
    var out = [], prev = 0;
    for (i = 0; i < cuts.length; i++) {
      out.push(w.slice(prev, cuts[i]));
      prev = cuts[i];
    }
    out.push(w.slice(prev));
    return out;
  }
  
  /* 모음이 없는 조각은 앞 조각에 붙인다 (st + able → stable) */
  function sylFix(syls) {
    var out = [], i;
    for (i = 0; i < syls.length; i++) {
      var s = syls[i];
      if (!s) continue;
      if (out.length && !sylHasV(s)) out[out.length - 1] += s;
      else out.push(s);
    }
    if (out.length > 1 && !sylHasV(out[0])) { out[1] = out[0] + out[1]; out.shift(); }
    return out;
  }
  
  var SYL_CACHE = {};
  
  /* 띄어 쓴 숙어·구동사는 단어별로 나누고, 단어 사이는 그대로 둔다. */
  function sylParts(word) {
    var raw = String(word === null || word === undefined ? '' : word);
    var key = raw.toLowerCase();
    if (SYL_CACHE[key]) return SYL_CACHE[key];
    var words = raw.split(/\s+/), parts = [], i;
    for (i = 0; i < words.length; i++) {
      if (!words[i]) continue;
      var w = words[i];
      var low = w.toLowerCase();
      var syls = /^[a-z]+$/.test(low) ? sylFix(sylCore(low)) : [low];
      parts.push({ raw: w, low: low, syls: syls });
    }
    if (!parts.length) parts.push({ raw: raw, low: key, syls: [key] });
    SYL_CACHE[key] = parts;
    return parts;
  }
  
  /* 평평한 음절 목록 (검증·타이머용) */
  function syllabify(word) {
    var parts = sylParts(word), out = [], i, j;
    for (i = 0; i < parts.length; i++) {
      for (j = 0; j < parts[i].syls.length; j++) out.push(parts[i].syls[j]);
    }
    return out;
  }
  
  /* ═══════════════ 2-c-3. 1일차 따라 말하기 — 발음 3회 · 예문 2회 ═══════════════
     새 단어 카드가 열리거나 다음 단어로 넘어가면 단어 발음을 세 번(짧은 간격) 들려주고,
     이어서 예문을 두 번 읽어 준다. 예문은 기존 실시간 밑줄 따라 읽기(rd-learn)와 함께 읽는다.
     - 단계·타이머를 token 하나로 묶어, 카드 이동·수동 발음·화면 이탈에서 통째로 취소한다.
     - 브라우저·WebView 가 첫 발화를 막으면 조용히 접고, 카드의 「소리내어 따라해보세요」
       줄을 탭하면 그때 바로 다시 읽는다. */

  var LEARN_SEQ_WORD = 3;          /* 단어 발음 반복 횟수 */
  var LEARN_SEQ_EX = 2;            /* 예문 반복 횟수 */
  var LEARN_SEQ_GAP_WORD = 480;    /* 같은 단어를 다시 읽기까지 */
  var LEARN_SEQ_GAP_EX = 620;      /* 같은 예문을 다시 읽기까지 */
  var LEARN_SEQ_GAP_SWITCH = 700;  /* 단어 → 예문으로 넘어가기까지 */

  var playSeq = { token: 0, timer: null, steps: [], idx: 0, active: false, u: null };

  function learnSeqHasExample(w) {
    return !!String((w && w.example) || '').trim();
  }

  /* 배지 기본 문구: 이 카드가 몇 번 읽어 주는지 */
  function learnSeqIdleText(w) {
    return '발음 ' + LEARN_SEQ_WORD + (learnSeqHasExample(w) ? ' · 예문 ' + LEARN_SEQ_EX : '');
  }

  function setSeqBadge(text) {
    var el = null;
    try { el = document.getElementById('seq-badge'); } catch (e0) { el = null; }
    if (!el) return;
    var t = text || '';
    try { el.textContent = t; } catch (e1) {}
    try { if (el.classList) { if (t) el.classList.add('on'); else el.classList.remove('on'); } } catch (e2) {}
    try { el.hidden = !t; } catch (e3) {}
  }

  /* 진행 표시를 이 카드의 기본 문구로 되돌린다(학습 화면이 아니면 숨긴다). */
  function resetSeqBadge() {
    var w = (session && session.phase === 'learn') ? currentSessionWord() : null;
    setSeqBadge(w ? learnSeqIdleText(w) : '');
  }

  /* 반복 시퀀스를 통째로 취소한다. stopSpeech() 가 먼저 부르므로 수동 발음·화면 이탈도 함께 막힌다. */
  function stopPlaySeq() {
    playSeq.token++;
    if (playSeq.timer) { clearTimeout(playSeq.timer); playSeq.timer = null; }
    playSeq.steps = [];
    playSeq.idx = 0;
    playSeq.active = false;
    playSeq.u = null;
    resetSeqBadge();
  }

  /* 시작 버튼을 누른 그 탭에서 음성 엔진을 미리 깨워 둔다.
     일부 안드로이드 WebView 는 사용자 제스처 전의 speak() 를 막고, 목소리 목록이 늦게
     도착하면 첫 발화가 무시되기도 해서 getVoices() 로 미리 불러온다. */
  function speechWarmUp() {
    if (!speechSupported()) return;
    try { if (window.speechSynthesis.getVoices) window.speechSynthesis.getVoices(); } catch (e) {}
    try { if (window.speechSynthesis.paused && window.speechSynthesis.resume) window.speechSynthesis.resume(); } catch (e2) {}
  }

  function learnSeqSteps(w) {
    var steps = [];
    var word = String((w && w.word) || '').trim();
    if (!word) return steps;
    var i;
    for (i = 0; i < LEARN_SEQ_WORD; i++) {
      steps.push({ kind: 'word', text: word, no: i + 1, total: LEARN_SEQ_WORD });
    }
    var ex = String((w && w.example) || '').trim();
    if (ex) {
      for (i = 0; i < LEARN_SEQ_EX; i++) {
        steps.push({ kind: 'ex', text: ex, no: i + 1, total: LEARN_SEQ_EX, track: 'rd-learn' });
      }
    }
    return steps;
  }

  /* force=true 면 자동재생 설정이 꺼져 있어도 한 번 읽는다(따라하기 줄을 탭했을 때). */
  function startLearnSequence(w, force) {
    if (!w) return false;
    if (!settings.autoSpeak && !force) return false;
    if (!speechSupported()) {
      if (force) toast('이 기기에서는 음성 재생을 지원하지 않아요');
      speakRevealCta();            /* 음성 엔진이 없어도 「말해 보기」는 내민다 */
      return false;
    }
    var steps = learnSeqSteps(w);
    if (!steps.length) { speakRevealCta(); return false; }
    stopSpeech();                     /* 앞 카드의 낭독·밑줄·타이머를 정리하고 token 을 올린다 */
    playSeq.steps = steps;
    playSeq.idx = 0;
    playSeq.active = true;
    var token = playSeq.token;
    /* cancel() 직후 같은 tick 에서 speak() 하면 무시하는 브라우저가 있어 한 박자 뒤에 시작한다. */
    playSeq.timer = setTimeout(function () {
      playSeq.timer = null;
      if (token !== playSeq.token) return;
      playSeqStep(token);
    }, 60);
    return true;
  }

  function playSeqStep(token) {
    if (token !== playSeq.token) return;
    var step = playSeq.steps[playSeq.idx];
    if (!step) { playSeq.active = false; resetSeqBadge(); return; }
    setSeqBadge((step.kind === 'word' ? '발음 ' : '예문 ') + step.no + '/' + step.total);
    var u;
    try {
      u = new SpeechSynthesisUtterance(step.text);
    } catch (e0) {
      stopPlaySeq();
      return;
    }
    u.lang = 'en-US';
    u.rate = 0.92;
    playSeq.u = u;
    if (step.track) startReadTrack(step.track, u);
    sylStart(step.text, u);
    u.onstart = function () {
      if (token !== playSeq.token) return;
      readNoteStart(u);
      sylNoteStart(u);
    };
    u.onboundary = function (ev) {
      if (token !== playSeq.token) return;
      readNoteBoundary(u, ev);
      sylNoteBoundary(u, ev);
    };
    u.onend = function () {
      readNoteEnd(u, true);
      if (token === playSeq.token) sylStop();
      if (token !== playSeq.token) return;
      playSeqAdvance(token, step.kind);
    };
    u.onerror = function () {
      readNoteEnd(u, false);
      if (token !== playSeq.token) return;
      /* 정책 차단·음성 엔진 오류는 조용히 접는다. 따라하기 줄을 탭하면 그때 다시 읽는다. */
      sylStop();
      stopPlaySeq();
      speakRevealCta();
    };
    try {
      if (window.speechSynthesis.paused && window.speechSynthesis.resume) window.speechSynthesis.resume();
      window.speechSynthesis.speak(u);
    } catch (e1) {
      stopPlaySeq();
    }
  }

  function playSeqAdvance(token, fromKind) {
    playSeq.idx++;
    var next = playSeq.steps[playSeq.idx];
    if (!next) {
      playSeq.active = false;
      /* 발음 3회 · 예문 2회가 끝난 뒤에 「말해 보기」를 내민다. */
      speakRevealCta();
      /* 마지막 예문의 밑줄이 사라질 시간을 조금 두고 진행 표시를 되돌린다. */
      playSeq.timer = setTimeout(function () {
        playSeq.timer = null;
        if (token === playSeq.token) resetSeqBadge();
      }, 900);
      return;
    }
    var gap = LEARN_SEQ_GAP_SWITCH;
    if (next.kind === fromKind) gap = (next.kind === 'word') ? LEARN_SEQ_GAP_WORD : LEARN_SEQ_GAP_EX;
    playSeq.timer = setTimeout(function () {
      playSeq.timer = null;
      if (token !== playSeq.token) return;
      playSeqStep(token);
    }, gap);
  }

  /* 새 단어 카드의 「소리내어 따라해보세요」 줄 — 탭하면 발음 3회·예문 2회를 다시 들려준다. */
  function followSeqHTML(w) {
    var n = '발음 ' + LEARN_SEQ_WORD + '회' + (learnSeqHasExample(w) ? ' · 예문 ' + LEARN_SEQ_EX + '회' : '');
    return '<button class="follow-seq' + (settings.autoSpeak ? ' auto' : '') + '" data-action="replay-seq"' +
      ' aria-label="소리내어 따라해보세요 — ' + n + '를 들려줘요">' +
      '<span class="fs-ico" aria-hidden="true">' + SVG_SOUND + '</span>' +
      '<span class="fs-txt">소리내어 따라해보세요</span>' +
      '<span class="fs-badge" id="seq-badge">' + esc(learnSeqIdleText(w)) + '</span>' +
      '</button>';
  }

  /* ═══════════════ 2-d. 발음 자동재생 ═══════════════ */

  var sessionSeq = 0;
  var autoSpeakReady = false;    /* 첫 렌더(부팅)에는 읽지 않고 기준만 잡는다 */
  var lastSpokenKey = '';
  var lastLearnCardKey = '';     /* 학습 화면에 마지막으로 그린 카드의 키 */

  /* 지금 화면에 보이는 카드(단어·문제)의 정체성.
     자동재생 1회 판단과 「카드가 바뀌면 지난 낭독을 끊는다」 판단에 함께 쓴다.
     인덱스만 쓰면 아는 단어를 건너뛰어 같은 인덱스에 다른 단어가 들어와도 키가 그대로라
     지난 단어의 반복 낭독이 이어진다 — 그래서 단어 id까지 넣는다. */
  function autoSpeakKey() {
    if (!session) return '';
    var sid = session.sid || 'r';
    if (session.phase === 'learn') return sid + '|learn|' + session.learnIndex + '|' + (session.queue[session.learnIndex] || '');
    if (session.phase === 'recall') {
      /* 문제 화면(q)과 정답 공개 화면(r)을 다른 키로 두어, 공개될 때 한 번만 읽는다. */
      return sid + '|recall|' + session.recallIndex + '|' + (session.recallQueue[session.recallIndex] || '') + (session.checked ? '|r' : '|q');
    }
    return sid + '|' + session.phase;
  }

  function currentSessionWord() {
    if (!session) return null;
    if (session.phase === 'learn') return WORD_MAP[session.queue[session.learnIndex]] || null;
    if (session.phase === 'recall') return WORD_MAP[session.recallQueue[session.recallIndex]] || null;
    return null;
  }

  /* 렌더 후 호출: 새 문제/새 단어일 때만 한 번 읽는다.
     객관식 문제 화면에서는 정답을 미리 읽지 않고, 보기를 고른 뒤 완성된 예문을 읽어 준다. */
  function autoSpeakAfterRender() {
    var ak = autoSpeakKey();
    if (!autoSpeakReady) { autoSpeakReady = true; lastSpokenKey = ak; return; }
    if (!session || !settings.autoSpeak) { lastSpokenKey = ak; return; }
    if (!ak || ak === lastSpokenKey) { lastSpokenKey = ak; return; }
    lastSpokenKey = ak;
    if (session.phase === 'recall' && !session.checked) return;
    var w = currentSessionWord();
    if (!w) return;
    if (session.phase === 'recall') speakEnglish(sentenceOf(w, modeAt(session, session.recallIndex)).en, null, '예문 듣기', 'rd-quiz');
    else startLearnSequence(w);       /* 1일차: 발음 3회 → 예문 2회 */
  }

  function setAutoSpeak(on) {
    settings.autoSpeak = !!on;
    saveSettings();
    if (!settings.autoSpeak) stopSpeech();
    renderTab(activeTab);
    if (settings.autoSpeak && session) {
      var w = currentSessionWord();
      var revealed = (session.phase !== 'recall') || session.checked;
      if (w && revealed) {
        lastSpokenKey = autoSpeakKey();
        if (session.phase === 'recall') speakEnglish(sentenceOf(w, modeAt(session, session.recallIndex)).en, null, '예문 듣기', 'rd-quiz');
        else startLearnSequence(w);
      }
    }
    if (sheetMode === 'settings') openSettings();
    toast(settings.autoSpeak
      ? '발음 자동재생을 켰어요. 새 단어와 정답 공개 화면에서 자동으로 읽어 줘요.'
      : '발음 자동재생을 껐어요. 발음 듣기 버튼으로 언제든 들을 수 있어요.');
  }

  function autoChipHTML() {
    var on = !!settings.autoSpeak;
    var sfx = settings.sfx !== false;
    return '<div class="chip-row">' +
      '<button class="auto-chip' + (on ? ' on' : '') + '" data-action="toggle-auto" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      '<span class="dot" aria-hidden="true"></span>' + SVG_SOUND + ' 자동재생 ' + (on ? 'ON' : 'OFF') + '</button>' +
      '<button class="auto-chip sfx-chip' + (sfx ? ' on' : '') + '" data-action="toggle-sfx" aria-pressed="' + (sfx ? 'true' : 'false') + '">' +
      '<span class="dot" aria-hidden="true"></span>' + SVG_SOUND + ' 효과음 ' + (sfx ? 'ON' : 'OFF') + '</button>' +
      '</div>';
  }

  /* ═══════════════ 2-e. 효과음 — 8비트 합성 (Web Audio) ═══════════════
     오디오 파일 없이 오실레이터로 만든다. 오프라인·PWA 에서도 그대로 울리고,
     AudioContext 가 없는 화면(구버전 WebView·일부 인앱 브라우저)에서는 조용히 넘어간다. */

  var SFX_LOG = [];                       /* 최근 재생 기록(최대 60개) — 검증·디버깅용 */
  var sfx = { ctx: null, master: null, broken: false, unlocked: false };

  /* 정답 일반 타격 · FAST/크리티컬 · 콤보 마일스톤 · 처치/레벨업 · 오답 · 시간 초과 · 카운트다운 틱 */
  var SFX_TONES = {
    hit:    { type: 'square',   gain: 0.10, notes: [[720, 0, 0.07], [980, 0.075, 0.09]] },
    fast:   { type: 'triangle', gain: 0.13, notes: [[880, 0, 0.08], [1320, 0.06, 0.09], [1760, 0.12, 0.12]] },
    combo:  { type: 'square',   gain: 0.09, notes: [[1046, 0.13, 0.07], [1318, 0.20, 0.07], [1568, 0.27, 0.11]] },
    kill:   { type: 'square',   gain: 0.12, notes: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.09], [1046, 0.27, 0.20]] },
    levelup:{ type: 'triangle', gain: 0.13, notes: [[659, 0, 0.08], [880, 0.08, 0.08], [1046, 0.16, 0.10], [1318, 0.26, 0.20]] },
    miss:   { type: 'sawtooth', gain: 0.11, notes: [[300, 0, 0.08], [220, 0.07, 0.10], [146, 0.15, 0.14]] },
    timeout:{ type: 'sawtooth', gain: 0.12, notes: [[260, 0, 0.09], [180, 0.08, 0.12], [120, 0.17, 0.16]] },
    tick:   { type: 'square',   gain: 0.07, notes: [[1200, 0, 0.045]] }
  };

  function sfxOn() { return settings.sfx !== false; }

  function sfxAudio() {
    if (sfx.broken) return null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { sfx.broken = true; return null; }
      if (!sfx.ctx) {
        sfx.ctx = new AC();
        sfx.master = sfx.ctx.createGain();
        sfx.master.gain.value = 0.9;
        sfx.master.connect(sfx.ctx.destination);
      }
      /* 모바일은 사용자 제스처 전까지 suspended 상태다 — 누를 때마다 깨워 본다. */
      if (sfx.ctx.state === 'suspended' && sfx.ctx.resume) {
        try {
          var p = sfx.ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (e2) {}
      }
      return sfx.ctx;
    } catch (e) { sfx.broken = true; return null; }
  }

  /* 사용자의 첫 탭(문제 선택·시작 버튼)에서 오디오를 깨운다. */
  function sfxUnlock() {
    if (sfx.unlocked) return;
    sfx.unlocked = true;
    sfxAudio();
  }

  function sfxNote(ctx, freq, at, dur, type, gain) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    o.connect(g);
    g.connect(sfx.master || ctx.destination);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /* 이름 하나로 짧은 효과음 하나를 낸다. OFF 거나 오디오를 못 만들면 아무 일도 없다. */
  function sfxPlay(name) {
    if (!sfxOn()) return;
    SFX_LOG.push(name);
    if (SFX_LOG.length > 60) SFX_LOG.shift();
    try { if (typeof window !== 'undefined') window.RV_SFX_LOG = SFX_LOG; } catch (e0) {}
    var ctx = sfxAudio();
    var tone = SFX_TONES[name];
    if (!ctx || !tone) return;
    try {
      var t0 = ctx.currentTime + 0.01;
      for (var i = 0; i < tone.notes.length; i++) {
        var n = tone.notes[i];
        sfxNote(ctx, n[0], t0 + n[1], n[2], tone.type, tone.gain);
      }
    } catch (e) {}
  }

  function toggleSfx() {
    settings.sfx = (settings.sfx === false);
    saveSettings();
    if (settings.sfx) { sfxUnlock(); sfxPlay('hit'); }
    if (activeTab === 'learn') renderLearn();
    if (sheetMode === 'settings') openSettings();
    else if (sheetMode === 'rpg') document.getElementById('sheet-body').innerHTML = rpgSheetHTML();
    toast(settings.sfx
      ? '🔊 효과음을 켰어요. 정답·콤보·타임어택에서 짧게 울려요.'
      : '효과음을 껐어요. 발음·예문 소리는 그대로 들려요.');
  }

  /* 첫 탭에서 오디오 잠금 해제 (안드로이드 WebView·모바일 브라우저 정책) */
  (function () {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    var wake = function () { sfxUnlock(); };
    document.addEventListener('pointerdown', wake, true);
    document.addEventListener('touchstart', wake, true);
    document.addEventListener('keydown', wake, true);
  })();

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDate(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function parseKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  function todayKey() { return fmtDate(new Date()); }
  function addDays(key, n) {
    var d = parseKey(key);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }
  function diffDays(fromKey, toKey) {
    return Math.round((parseKey(toKey).getTime() - parseKey(fromKey).getTime()) / 86400000);
  }
  function fmtDateLong(key) {
    var d = parseKey(key);
    var week = ['일','월','화','수','목','금','토'][d.getDay()];
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + week + '요일';
  }
  function fmtDot(key) {
    return String(key).slice(5).replace('-', '.');
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      if (c === '&') return '&amp;';
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '"') return '&quot;';
      return '&#39;';
    });
  }

  /* 진행도: 단어별 키 rv_p_<id> / 하루 기록: 날짜별 키 rv_d_<YYYY-MM-DD>
     이미 아는 단어로 건너뛴 단어는 rv_p_<id>에 { skipped:true } 로만 남긴다. */
  var progress = {};
  /* 저장된 학습 기록(rv_p_*)만 골라 읽는다. 6,000단어를 하나씩 조회하지 않아 부팅이 가볍다.
     localStorage.length/key를 쓸 수 없는 환경에서는 예전처럼 단어를 훑는다. */
  function loadProgress() {
    var seen = {};
    var n = 0;
    try { n = localStorage.length; } catch (e) { n = 0; }
    if (typeof n === 'number' && n > 0) {
      for (var i = 0; i < n; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('rv_p_') !== 0) continue;
        var p = STORE.get(k, null);
        if (p && typeof p === 'object') { progress[k.slice(5)] = p; seen[k.slice(5)] = 1; }
      }
      return;
    }
    for (var j = 0; j < WORDS.length; j++) {
      var id = WORDS[j].id;
      if (seen[id]) continue;
      var q = STORE.get('rv_p_' + id, null);
      if (q && typeof q === 'object') progress[id] = q;
    }
  }

  /* 이미 아는 단어로 건너뛴 상태인지 */
  function isSkipped(id) {
    var p = progress[id];
    return !!(p && p.skipped === true);
  }
  function skippedIds() {
    var out = [];
    for (var i = 0; i < WORDS.length; i++) { if (isSkipped(WORDS[i].id)) out.push(WORDS[i].id); }
    return out;
  }

  var dailyCache = {};
  /* 하루 기록 형식
       newIds       그날 처음 배운 단어 id
       reviews      그날 복습한 횟수(재시험 포함)
       grades/success  채점 횟수·정답 횟수
       reviewSteps  회차(1~5)별로 복습한 단어 수 — 달력의 회차별 체크가 읽는다 (이번 개선에서 추가)
       reviewStepIds 회차별 복습 단어 id(같은 단어를 두 번 세지 않으려고 함께 남긴다)
     옛 기록에는 reviewSteps·reviewStepIds 가 없다. 없으면 붙이지 않고 그대로 둔다(저장 형식 보존). */
  function daily(key) {
    if (!dailyCache[key]) {
      var saved = STORE.get('rv_d_' + key, null);
      var base = { newIds: [], reviews: 0, grades: 0, success: 0 };
      if (saved && typeof saved === 'object') {
        if (Object.prototype.toString.call(saved.newIds) === '[object Array]') base.newIds = saved.newIds;
        if (typeof saved.reviews === 'number') base.reviews = saved.reviews;
        if (typeof saved.grades === 'number') base.grades = saved.grades;
        if (typeof saved.success === 'number') base.success = saved.success;
        if (saved.reviewSteps && typeof saved.reviewSteps === 'object' && Object.prototype.toString.call(saved.reviewSteps) !== '[object Array]') base.reviewSteps = saved.reviewSteps;
        if (saved.reviewStepIds && typeof saved.reviewStepIds === 'object' && Object.prototype.toString.call(saved.reviewStepIds) !== '[object Array]') base.reviewStepIds = saved.reviewStepIds;
      }
      dailyCache[key] = base;
    }
    return dailyCache[key];
  }
  function saveDaily(key) { STORE.set('rv_d_' + key, dailyCache[key]); }

  /* ═══════════════ 3. 계산 ═══════════════ */

  /* 현재 복습 단계(0~5). 기존 기록(intervalDays)도 같은 단계로 읽는다. */
  function stepOf(p) {
    if (!p) return -1;
    if (typeof p.step === 'number' && p.step >= 0) {
      if (p.step > STEPS.length - 1) return STEPS.length - 1;
      return Math.round(p.step);
    }
    var iv = typeof p.intervalDays === 'number' ? p.intervalDays : 0;
    if (iv <= 0) return 0;
    var best = 0;
    for (var i = 0; i < STEPS.length; i++) { if (iv >= STEPS[i]) best = i; }
    return best;
  }

  /* 복습 일자별 카테고리: 예정일이 오늘로부터 며칠 뒤인지로 나눈다. */
  function bucketKeyOf(p) {
    if (!p) return 'none';
    if (p.skipped === true) return 'skipped';
    if (typeof p.nextReviewDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.nextReviewDate)) {
      var dd = diffDays(todayKey(), p.nextReviewDate);
      if (dd <= 0) return 'today';
      if (dd === 1) return 'd1';
      if (dd <= 3) return 'd3';
      if (dd <= 7) return 'd7';
      if (dd <= 14) return 'd14';
      return 'd30';
    }
    var st = stepOf(p);
    if (st <= 0) return 'today';
    return BUCKET_ORDER[st];
  }

  function bucketWords(key) {
    var out = [];
    for (var i = 0; i < WORDS.length; i++) {
      if (bucketKeyOf(progress[WORDS[i].id]) === key) out.push(WORDS[i]);
    }
    return out;
  }

  function bucketCounts() {
    var c = { today:0, d1:0, d3:0, d7:0, d14:0, d30:0, none:0 };
    for (var i = 0; i < WORDS.length; i++) {
      var k = bucketKeyOf(progress[WORDS[i].id]);
      if (typeof c[k] === 'number') c[k] += 1;
    }
    return c;
  }

  function stageOf(p) {
    if (!p) return 'none';
    if (p.skipped === true) return 'skipped';
    var st = stepOf(p);
    if (st >= 5) return 'long';
    if (st >= 2) return 'review';
    return 'short';
  }

  /* 에빙하우스 단계에 맞춘 다음 복습일 */
  function nextSchedule(prev, grade) {
    var step = stepOf(prev);
    if (step < 0) step = 0;
    var newStep;
    if (grade === 'again') newStep = 0;
    else if (grade === 'hard') newStep = Math.max(1, step);
    else if (grade === 'easy') newStep = Math.min(STEPS.length - 1, step + 2);
    else newStep = Math.min(STEPS.length - 1, step + 1);

    var interval = STEPS[newStep];
    var ef = (prev && typeof prev.easeFactor === 'number') ? prev.easeFactor : 2.5;
    var reps = (prev && typeof prev.repetitions === 'number') ? prev.repetitions : 0;
    if (grade === 'again') {
      ef = Math.max(1.3, Math.round((ef - 0.2) * 100) / 100);
      reps = 0;
    } else if (grade === 'hard') {
      ef = Math.max(1.3, Math.round((ef - 0.05) * 100) / 100);
      reps = reps + 1;
    } else if (grade === 'easy') {
      ef = Math.min(3, Math.round((ef + 0.1) * 100) / 100);
      reps = reps + 1;
    } else {
      reps = reps + 1;
    }

    return {
      step: newStep,
      intervalDays: interval,
      easeFactor: ef,
      repetitions: reps,
      stage: newStep >= 4 ? 'long' : (newStep >= 2 ? 'review' : 'short'),
      nextReviewDate: addDays(todayKey(), interval),
      label: interval === 0 ? '오늘 다시' : interval + '일 후'
    };
  }

  /* 재시험 통과 단어는 한 번에 1일차를 넘지 않게 잡는다. (틀린 직후 3·7일차로 건너뛰지 않도록) */
  function scheduleFor(prev, grade, capOne) {
    var s = nextSchedule(prev, grade);
    if (capOne && s.step > 1) {
      s.step = 1;
      s.intervalDays = STEPS[1];
      s.stage = 'short';
      s.nextReviewDate = addDays(todayKey(), STEPS[1]);
      s.label = STEPS[1] + '일 후';
    }
    return s;
  }

  /* 3회 오답 → 다음 복습 단계인 1일차로 넘긴다. (오답 페널티는 그대로 반영) */
  function nextStageSchedule(prev) {
    var s = nextSchedule(prev, 'again');
    s.step = 1;
    s.intervalDays = STEPS[1];
    s.stage = 'short';
    s.nextReviewDate = addDays(todayKey(), STEPS[1]);
    s.label = STEPS[1] + '일 후';
    return s;
  }

  function wordLevelWords() {
    if (settings.selectedLevel === 'all') return WORDS.slice();
    var out = [];
    for (var i = 0; i < WORDS.length; i++) { if (WORDS[i].level === settings.selectedLevel) out.push(WORDS[i]); }
    return out;
  }
  function dueWords() {
    var t = todayKey();
    var out = [];
    for (var i = 0; i < WORDS.length; i++) {
      var p = progress[WORDS[i].id];
      if (p && typeof p.nextReviewDate === 'string' && p.nextReviewDate <= t) out.push(WORDS[i]);
    }
    return out;
  }
  function newCandidates() {
    var t = todayKey();
    var seen = daily(t).newIds;
    var pool = wordLevelWords();
    var out = [];
    for (var i = 0; i < pool.length; i++) {
      var w = pool[i];
      if (progress[w.id]) continue;          /* 학습했거나 건너뛴 단어 */
      if (seen.indexOf(w.id) >= 0) continue;
      out.push(w);
    }
    return out;
  }
  function quotaLeft() {
    return Math.max(0, (settings.dailyTarget || 20) - daily(todayKey()).newIds.length);
  }

  /* 오늘 목표 상태: done/목표, 목표를 넘긴 추가 개수, 달성 여부.
     추가 학습(+10·+20)은 목표와 별개로 오늘 신규 기록에 그대로 쌓인다. */
  function goalState() {
    var done = daily(todayKey()).newIds.length;
    var target = settings.dailyTarget || 20;
    return { done: done, target: target, extra: Math.max(0, done - target), reached: done >= target };
  }

  /* 홈·학습 대기·완료 화면 상단의 「30 / 20 달성! (+10 추가)」 표기 */
  function goalBadgesHTML(st) {
    if (!st.reached) return '';
    return '<em class="goal-tag reached">달성!</em>' +
      (st.extra ? '<em class="goal-tag extra">(+' + st.extra + ' 추가)</em>' : '');
  }

  /* ── 오늘 목표를 채운 뒤: 더 할 일을 직접 고르는 카드 ──────────
     홈 · 학습 대기 · 완료 화면에서 같은 카드를 쓴다.
     context: 'home' | 'idle' | 'done' (done은 맨 아래 홈으로 버튼까지 포함) */
  function extraBtnHTML(n, available) {
    var on = available > 0;
    return '<button class="extra-btn"' +
      (on ? ' data-action="extra-start" data-extra="' + n + '"' : ' disabled') +
      ' aria-label="추가 단어 ' + n + '개 더 외우기">' +
      '<b>+' + n + '개</b><span>' + (on ? '추가 단어 더 외우기' : '새 단어 없음') + '</span></button>';
  }

  function extraPicksHTML(context) {
    var st = goalState();
    var due = dueWords().length;
    var available = newCandidates().length;
    var html = '<div class="goal-picks ' + (context || 'home') + '">' +
      '<p class="gp-title">' + SVG_SPARK + '오늘 목표 ' + st.target + '개 달성!' +
      (st.extra ? ' <em>+' + st.extra + '</em>' : '') + '</p>' +
      '<p class="gp-sub">' + (st.extra
        ? '목표보다 ' + st.extra + '개 더 외웠어요. 조금 더 이어갈까요?'
        : '더 하고 싶다면 아래에서 골라 이어가요.') + '</p>' +
      '<div class="gp-extra">' + extraBtnHTML(10, available) + extraBtnHTML(20, available) + '</div>';
    if (!available) {
      html += '<p class="gp-note">이 레벨에서 새 단어를 모두 꺼냈어요. 위 레벨 칩에서 다른 레벨을 고르면 더 외울 수 있어요.</p>';
    }
    html += '<div class="stack">';
    if (due) html += '<button class="btn primary" data-action="start-review">오늘 복습 단어 풀기 · ' + due + '개</button>';
    else html += '<button class="btn ghost" data-action="go-list">복습할 단어가 없어요 · 단어장 보기</button>';
    html += '<button class="btn ghost" data-action="go-list">단어장 · 1일차~30일차 복습 둘러보기</button>';
    if (context === 'done') html += '<button class="btn primary" data-action="finish-session">홈으로</button>';
    html += '</div></div>';
    return html;
  }

  /* 목표 단어량 칩: 10·20·30·50 + 직접 정한 값이면 그 값도 활성 칩으로 */
  function targetChipsHTML() {
    var target = settings.dailyTarget || 20;
    var html = '';
    var found = false;
    for (var i = 0; i < TARGET_OPTIONS.length; i++) {
      var n = TARGET_OPTIONS[i];
      if (n === target) found = true;
      html += '<button class="chip ' + (target === n ? 'active' : '') + '" data-target="' + n + '">' + n + '개</button>';
    }
    if (!found) html += '<button class="chip active" data-target="' + target + '">' + target + '개</button>';
    return html;
  }
  function learnedIds() {
    var out = [];
    for (var i = 0; i < WORDS.length; i++) {
      var p = progress[WORDS[i].id];
      if (p && p.skipped !== true) out.push(WORDS[i].id);
    }
    return out;
  }
  function overallAccuracy() {
    var ids = learnedIds(), grades = 0, success = 0;
    for (var i = 0; i < ids.length; i++) {
      var p = progress[ids[i]];
      grades += typeof p.totalReviews === 'number' ? p.totalReviews : 0;
      success += typeof p.successCount === 'number' ? p.successCount : 0;
    }
    return { pct: grades ? Math.round(success / grades * 100) : 0, grades: grades };
  }
  function recentAccuracy() {
    var g = 0, s = 0, t = todayKey();
    for (var i = 0; i < 7; i++) {
      var d = daily(addDays(t, -i));
      g += d.grades || 0;
      s += d.success || 0;
    }
    if (g > 0) return { pct: Math.round(s / g * 100), grades: g };
    return overallAccuracy();
  }

  /* ═══════════════ 4. 상태 ═══════════════ */

  var activeTab = 'home';
  var listQuery = '';
  var listStatus = 'all';
  var listView = 'schedule';
  /* 단어장은 6,000개를 한 번에 그리지 않고 60개씩 나눠 그린다. */
  var LIST_PAGE = 60;
  var listLimit = LIST_PAGE;
  function resetListLimit() { listLimit = LIST_PAGE; }
  var sheetMode = null;
  var lastDetailId = '';                        /* 단어 정보 시트에 마지막으로 띄운 단어 */
  var session = null;
  var toastTimer = null;

  /* ── 원터치 자동 진행 ─────────────────────────
     보기를 고르면 잠깐 피드백만 보여 주고 스스로 다음 문제로 넘어간다.
     정답 650ms(최대 900ms) · 오답 1,000ms. 탭하면 기다리지 않고 바로 넘어간다. */
  var AUTO_MIN_CORRECT = 650;
  var AUTO_WRONG = 1000;
  /* 자동재생이 예문을 실제로 읽고 있으면 다 읽을 때까지 화면을 붙잡는다(화면을 탭하면 바로). */
  var AUTO_READ_MAX = 5200;
  /* 한 단어당 시험은 세 번까지(첫 시험 + 재시험 두 번).
     3회차까지 틀리면 세션에서 더 묻지 않고 1일차 복습으로 넘긴다. */
  var MAX_ATTEMPTS = 3;
  var autoNext = { timer:null, pending:false, correct:false };
  var speechEndHook = null;

  function fireSpeechEndHook() {
    var hook = speechEndHook;
    speechEndHook = null;
    if (!hook) return;
    try { hook(); } catch (e) {}
  }

  function cancelAutoNext() {
    if (autoNext.timer) { clearTimeout(autoNext.timer); autoNext.timer = null; }
    autoNext.pending = false;
    speechEndHook = null;
  }

  function runAutoNext() {
    if (!autoNext.pending) return;
    cancelAutoNext();
    if (!session || session.phase !== 'recall' || !session.checked) return;
    advanceAfterFeedback();
  }

  function armAutoNext(missed) {
    /* 학원이 말하기 필수를 켰으면, 이 단어를 말해 보기 전에는 자동으로 넘기지 않는다. */
    if (speakGateBlocked()) { cancelAutoNext(); return; }
    cancelAutoNext();
    autoNext.pending = true;
    autoNext.correct = !missed;
    var minMs = missed ? AUTO_WRONG : AUTO_MIN_CORRECT;
    var rb = session ? session.rpg : null;
    if (rb && !missed) {
      if (rb.levelUp) minMs = Math.max(minMs, 1700);
      else if (rb.last === 'kill') minMs = Math.max(minMs, 1450);
      else if (rb.last === 'crit') minMs = Math.max(minMs, 850);
    }
    var maxMs = AUTO_READ_MAX;
    autoNext.timer = setTimeout(function () {
      autoNext.timer = null;
      if (!autoNext.pending) return;
      /* 자동재생이 실제로 읽고 있으면 끝나는 대로, 늦어도 maxMs 안에 넘어간다. */
      if (speechState && speechState.started) {
        speechEndHook = function () { runAutoNext(); };
        autoNext.timer = setTimeout(function () {
          autoNext.timer = null;
          speechEndHook = null;
          runAutoNext();
        }, Math.max(60, maxMs - minMs));
        return;
      }
      runAutoNext();
    }, minMs);
  }

  function advanceAfterFeedback() {
    if (!session || session.phase !== 'recall' || !session.checked) return;
    var wrong = (session.result === 'wrong');
    var round = session.recallRounds[session.recallIndex] || 0;
    var isRetest = round > 0;
    /* 오답이라도 3회차(마지막 시험)면 큐에 다시 넣지 않는다. */
    if (wrong) advanceRecall(null, isRetest, !!session.lastRequeued);
    else advanceRecall('good', isRetest, false);
  }

  /* 이번 문제가 몇 번째 시험인지 (1 ~ MAX_ATTEMPTS) */
  function attemptNo(round) {
    var n = (typeof round === 'number' && round > 0) ? round + 1 : 1;
    return n > MAX_ATTEMPTS ? MAX_ATTEMPTS : n;
  }
  /* 재시험 배지 문구: 재시험 2/3 · 마지막 시험 3/3 */
  function attemptTagOf(round) {
    var n = attemptNo(round);
    return (n >= MAX_ATTEMPTS ? '마지막 시험 ' : '재시험 ') + n + '/' + MAX_ATTEMPTS;
  }

  var SESSION_KEY = 'rv_session';
  function saveSession() {
    try {
      if (session && session.phase !== 'done') sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }
  function loadSession() {
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !s.queue || !s.recallQueue) return null;
      if (s.queue.length === 0 && s.recallQueue.length === 0) return null;
      for (var i = 0; i < s.queue.length; i++) { if (!WORD_MAP[s.queue[i]]) return null; }
      for (var j = 0; j < s.recallQueue.length; j++) { if (!WORD_MAP[s.recallQueue[j]]) return null; }
      return ensureSession(s);
    } catch (e) { return null; }
  }

  /* 재시험(Re-test): 세션 안에서 틀린 단어를 최대 두 번 더 물어보고(한 단어 3회까지),
     마지막 시험까지 틀리면 큐에서 빼서 1일차 복습으로 넘긴다. */
  function roundsFor(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(0);
    return out;
  }
  function ensureSession(s) {
    if (!s) return s;
    if (Object.prototype.toString.call(s.recallRounds) !== '[object Array]') s.recallRounds = [];
    while (s.recallRounds.length < s.recallQueue.length) s.recallRounds.push(0);
    /* 문제 유형(뜻 → 영어 / 예문 빈칸). 예전 세션에는 없으니 단어 기록에서 채운다. */
    if (Object.prototype.toString.call(s.recallModes) !== '[object Array]') s.recallModes = [];
    for (var mi = 0; mi < s.recallQueue.length; mi++) {
      var mv = s.recallModes[mi];
      if (mv !== 'm2w' && mv !== 'ex' && mv !== 'ex2' && mv !== 'w2m' && mv !== 'en_mismatch' && mv !== 'match') {
        s.recallModes[mi] = questionModeFor(s.recallQueue[mi]);
      }
    }
    if (s.recallModes.length > s.recallQueue.length) s.recallModes.length = s.recallQueue.length;
    /* 저장된 세션이 3회 제한을 넘긴 회차를 들고 있으면 마지막 시도로 읽는다. */
    for (var ri = 0; ri < s.recallRounds.length; ri++) {
      var rv = s.recallRounds[ri];
      if (typeof rv !== 'number' || rv < 0) s.recallRounds[ri] = 0;
      else if (rv > MAX_ATTEMPTS - 1) s.recallRounds[ri] = MAX_ATTEMPTS - 1;
    }
    if (typeof s.retestAttempts !== 'number') s.retestAttempts = 0;
    if (typeof s.skippedCount !== 'number' || s.skippedCount < 0) s.skippedCount = 0;
    if (Object.prototype.toString.call(s.nextStageIds) !== '[object Array]') s.nextStageIds = [];
    /* 예전 세션에는 오답 목록이 없다. 새로 만들되 저장된 값은 그대로 읽는다. */
    if (Object.prototype.toString.call(s.wrongIds) !== '[object Array]') s.wrongIds = [];
    if (typeof s.lastRequeued !== 'boolean') s.lastRequeued = false;
    if (typeof s.lastFinal !== 'boolean') s.lastFinal = false;
    /* ⚡ 타임어택 — 예전 세션에는 없다. */
    if (typeof s.timeout !== 'boolean') s.timeout = false;
    if (typeof s.ttFast !== 'boolean') s.ttFast = false;
    if (typeof s.ttLeftMs !== 'number' || s.ttLeftMs < 0) s.ttLeftMs = 0;
    if (typeof s.graded !== 'number') s.graded = 0;
    if (typeof s.correct !== 'number') s.correct = 0;
    if (!s.seen || typeof s.seen !== 'object') s.seen = {};
    if (typeof s.saved !== 'boolean') s.saved = false;
    if (typeof s.picked !== 'string') s.picked = null;
    if (typeof s.enPair !== 'string') s.enPair = '';
    if (Object.prototype.toString.call(s.options) !== '[object Array]' || s.options.length < 4) s.options = null;
    /* 예전 뜻 입력 방식으로 저장된 세션은 다시 문제 화면으로 읽는다. */
    if (s.checked && !s.picked) { s.checked = false; s.result = null; }
    if (s.result !== 'correct' && s.result !== 'wrong') s.result = null;
    s.sid = -1;   /* 복원된 세션은 새 세션과 구분되는 키를 쓴다(자동재생 1회 판단용) */
    return s;
  }
  function countKeys(o) {
    var n = 0;
    for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) n += 1; }
    return n;
  }
  function retestLeftIn(from) {
    if (!session || !session.recallRounds) return 0;
    var n = 0;
    for (var i = from; i < session.recallRounds.length; i++) {
      if ((session.recallRounds[i] || 0) > 0) n += 1;
    }
    return n;
  }

  /* ═══════════════ 5. 작은 UI 헬퍼 ═══════════════ */

  /* 실버 픽셀 테마 장식 아이콘(인라인 SVG) */
  var SVG_SPARK = '<svg class="px-spark" viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="3" y="0" width="1" height="7"/><rect x="0" y="3" width="7" height="1"/><rect x="2" y="2" width="3" height="3"/></svg>';
  var SVG_SOUND = '<svg class="ico-px" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="1" y="4" width="2" height="4"/><rect x="3" y="3" width="2" height="6"/><rect x="5" y="2" width="2" height="8"/>' +
    '<rect x="8" y="4" width="1" height="1"/><rect x="9" y="5" width="1" height="2"/><rect x="8" y="7" width="1" height="1"/></svg>';
  var SVG_BELL = '<svg class="ico-px" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="5" y="1" width="2" height="1"/><rect x="4" y="2" width="4" height="1"/><rect x="3" y="3" width="6" height="1"/>' +
    '<rect x="2" y="4" width="8" height="2"/><rect x="1" y="6" width="10" height="1"/><rect x="3" y="7" width="6" height="1"/>' +
    '<rect x="5" y="8" width="2" height="1"/></svg>';
  var SVG_HEART = '<svg class="px-heart" viewBox="0 0 9 8" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="1" y="0" width="2" height="1"/><rect x="6" y="0" width="2" height="1"/>' +
    '<rect x="0" y="1" width="4" height="1"/><rect x="5" y="1" width="4" height="1"/>' +
    '<rect x="0" y="2" width="9" height="2"/><rect x="1" y="4" width="7" height="1"/>' +
    '<rect x="2" y="5" width="5" height="1"/><rect x="3" y="6" width="3" height="1"/>' +
    '<rect x="4" y="7" width="1" height="1"/></svg>';
  var SVG_PLAY = '<svg class="ico-px ts-play" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="3" y="1" width="2" height="10"/><rect x="5" y="2" width="2" height="8"/>' +
    '<rect x="7" y="3" width="2" height="6"/><rect x="9" y="4" width="2" height="4"/></svg>';
  var MASCOT_ART = '<img src="silver-heart.jpg" alt="실버 픽셀 하트 캐릭터" loading="eager" decoding="async">';

  function cheerLine(text) {
    return '<p class="cheer">' + SVG_HEART + '<span>' + text + '</span>' + SVG_SPARK + '</p>';
  }

  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function levelChips() {
    var html = '<button class="chip ' + (settings.selectedLevel === 'all' ? 'active' : '') + '" data-level="all">전체</button>';
    for (var i = 0; i < LEVELS.length; i++) {
      var l = LEVELS[i];
      var locked = !isPro() && l.key !== freeLevelKey();
      html += '<button class="chip' + (locked ? ' chip-locked' : '') + (settings.selectedLevel === l.key ? ' active' : '') +
        '" data-level="' + l.key + '">' + l.ko + '<i class="grade">' + l.grade + '</i>' + covTag(l.key) +
        (locked ? '<i class="chip-lock">' + SVG_LOCK + '</i>' : '') + '</button>';
    }
    return html;
  }
  function statusChips() {
    var html = '';
    for (var i = 0; i < STATUS_FILTERS.length; i++) {
      var s = STATUS_FILTERS[i];
      html += '<button class="chip tiny ' + (listStatus === s.key ? 'active' : '') + '" data-status="' + s.key + '">' + s.label + '</button>';
    }
    return html;
  }
  function bucketBadge(w) {
    var key = bucketKeyOf(progress[w.id]);
    var label;
    if (key === 'none') label = '미학습';
    else if (key === 'skipped') label = '건너뜀';
    else label = BUCKET_MAP[key].short;
    return '<span class="w-stage st-' + key + '">' + label + '</span>';
  }
  function wordRow(w) {
    return '<button class="wrow" data-word="' + w.id + '">' +
      '<span class="w-main"><b>' + esc(w.word) + '</b>' + (w.custom ? '<span class="w-custom">내 단어</span>' : '') +
      '<em>' + esc(w.meaning) + '</em></span>' +
      bucketBadge(w) +
      '</button>';
  }
  function skippedRow(w) {
    return '<div class="skipped-row">' + wordRow(w) +
      '<button class="restore-btn" data-action="restore-word" data-word="' + w.id + '">다시 학습</button></div>';
  }
  function currentLevelLabel() {
    if (settings.selectedLevel === 'all') return '전체 레벨';
    var l = LEVEL_MAP[settings.selectedLevel];
    if (!l) return '전체 레벨';
    return l.en + ' · ' + l.ko + ' · ' + l.grade + ' · 수능 약 ' + l.cov + '%';
  }
  function railHTML(p) {
    var step = p ? stepOf(p) : -1;
    var html = '<div class="rail">';
    for (var i = 0; i < STEPS.length; i++) {
      var cls = i <= step ? 'on' : '';
      if (i === step) cls += ' current';
      html += '<div class="rail-step ' + cls + '">' +
        '<span class="rail-dot"></span>' +
        '<span class="rail-label">' + (i === 0 ? '오늘' : STEPS[i] + '일') + '</span>' +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  /* ═══════════════ 5-e. 30일 장기기억 마스터 레벨 · 캐릭터 도감 ═══════════════ */

  /* 30일 복습(6단계)까지 마친 단어 수에 따라 주어지는 6단계 마스터 레벨.
     각 레벨에는 직접 그린 24×20 도트(16×16 계열) 실버 픽셀 하트 캐릭터가 딸려 있다. */
  var MASTER_LEVELS = [
    { id:'sprout', lv:1, name:'새싹 하트',        need:0,  cond:'기본 지급',                  accent:'#4E9F5B' },
    { id:'ribbon', lv:2, name:'리본 하트',        need:5,  cond:'30일 복습 5개 달성 시 GET',   accent:'#E48DB4' },
    { id:'prof',   lv:3, name:'안경 박사 하트',   need:15, cond:'30일 복습 15개 달성 시 GET',  accent:'#2563EB' },
    { id:'cape',   lv:4, name:'별빛 망토 하트',   need:30, cond:'30일 복습 30개 달성 시 GET',  accent:'#4C5FD7' },
    { id:'crown',  lv:5, name:'왕관 하트',        need:50, cond:'30일 복습 50개 달성 시 GET',  accent:'#A2781D' },
    { id:'king',   lv:6, name:'홀로그램 킹 하트', need:70, cond:'30일 복습 70개 달성 시 GET',  accent:'#7C5BD6' }
  ];

  var MPX = {
    edge:'#3A4A61', hi:'#FFFFFF', l1:'#F4F8FD', l2:'#DEE8F4', m:'#C1CFDF', s:'#98AAC0', d:'#71849D',
    eye:'#2B3A4E', white:'#FFFFFF', blush:'#F4A8BF',
    leafA:'#86D07E', leafB:'#4E9F5B', stem:'#3F7F49',
    pinkA:'#F9C2D4', pinkB:'#E48DB4', pinkC:'#C4698F', ice:'#A9DCF2',
    navyA:'#3A4A78', navyB:'#28345C', navyC:'#1E2848', star:'#FFE08A',
    goldA:'#FFDE8A', goldB:'#F0BC46', goldC:'#B98515', ruby:'#E4657A', sapp:'#79AEF2',
    wingA:'#F7FCFF', wingB:'#D6EAFB', wingC:'#ADD3F2', aura:'#FFE9A8'
  };

  /* 하트 실루엣: [y, x시작, x끝] — 20×20 도트 그리드 */
  var HEART_ROWS = [
    [5,4,7],[5,12,15],
    [6,3,8],[6,11,16],
    [7,2,9],[7,10,17],
    [8,1,18],[9,1,18],[10,1,18],
    [11,2,17],[12,3,16],[13,4,15],[14,5,14],
    [15,6,13],[16,7,12],[17,8,11]
  ];

  function mpRect(x, y, w, h, f) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + f + '"/>';
  }
  function mpSpark(x, y, c) {
    return mpRect(x, y + 1, 3, 1, c) + mpRect(x + 1, y, 1, 3, c);
  }

  /* 은빛 픽셀 하트 음영: 왼쪽 위는 하이라이트, 오른쪽 아래는 그림자 */
  function heartShade(x, y) {
    var v = (10 - y) * 0.72 - (x - 9.5) * 0.26;
    if (v >= 2.6) return MPX.hi;
    if (v >= 1.5) return MPX.l1;
    if (v >= 0.4) return MPX.l2;
    if (v >= -0.8) return MPX.m;
    if (v >= -2.4) return MPX.s;
    return MPX.d;
  }

  function heartCells() {
    var cells = {};
    for (var i = 0; i < HEART_ROWS.length; i++) {
      var r = HEART_ROWS[i];
      for (var x = r[1]; x <= r[2]; x++) cells[x + ',' + r[0]] = 1;
    }
    return cells;
  }

  function heartBodySVG() {
    var cells = heartCells();
    var edgeCells = {};
    var key;
    for (key in cells) {
      var parts = key.split(',');
      var x = Number(parts[0]);
      var y = Number(parts[1]);
      if (!cells[(x - 1) + ',' + y]) edgeCells[(x - 1) + ',' + y] = 1;
      if (!cells[(x + 1) + ',' + y]) edgeCells[(x + 1) + ',' + y] = 1;
      if (!cells[x + ',' + (y - 1)]) edgeCells[x + ',' + (y - 1)] = 1;
      if (!cells[x + ',' + (y + 1)]) edgeCells[x + ',' + (y + 1)] = 1;
    }
    var out = '';
    for (key in edgeCells) {
      var ep = key.split(',');
      out += mpRect(Number(ep[0]), Number(ep[1]), 1, 1, MPX.edge);
    }
    for (key in cells) {
      var cp = key.split(',');
      out += mpRect(Number(cp[0]), Number(cp[1]), 1, 1, heartShade(Number(cp[0]), Number(cp[1])));
    }
    return out;
  }

  function faceSVG() {
    return mpRect(5, 9, 2, 2, MPX.eye) + mpRect(5, 9, 1, 1, MPX.white) +
      mpRect(13, 9, 2, 2, MPX.eye) + mpRect(13, 9, 1, 1, MPX.white) +
      mpRect(3, 11, 1, 1, MPX.blush) + mpRect(16, 11, 1, 1, MPX.blush) +
      mpRect(8, 12, 1, 1, MPX.eye) + mpRect(11, 12, 1, 1, MPX.eye) +
      mpRect(9, 13, 2, 1, MPX.eye);
  }

  /* 하트 뒤로 흘러내리는 별빛 망토 (하트 좌표계) */
  function capeSVG() {
    var rows = [
      [9,1,18,MPX.navyA],[10,1,18,MPX.navyA],[11,1,18,MPX.navyA],
      [12,1,18,MPX.navyA],[13,1,18,MPX.navyB],[14,2,17,MPX.navyB],
      [15,2,17,MPX.navyC],[16,3,16,MPX.navyC],[17,3,16,MPX.navyC],[18,4,15,MPX.goldB]
    ];
    var s = '';
    for (var i = 0; i < rows.length; i++) {
      s += mpRect(rows[i][1], rows[i][0], rows[i][2] - rows[i][1] + 1, 1, rows[i][3]);
    }
    s += mpRect(1, 11, 1, 1, MPX.star) + mpRect(18, 11, 1, 1, MPX.star);
    s += mpRect(2, 14, 1, 1, MPX.star) + mpRect(17, 14, 1, 1, MPX.star);
    s += mpRect(4, 17, 1, 1, MPX.star) + mpRect(15, 17, 1, 1, MPX.star);
    s += mpRect(6, 18, 1, 1, MPX.star) + mpRect(13, 18, 1, 1, MPX.star);
    return s;
  }

  function crownSVG() {
    var s = '';
    s += mpRect(9, 1, 2, 2, MPX.goldA);
    s += mpRect(5, 2, 1, 1, MPX.goldA) + mpRect(14, 2, 1, 1, MPX.goldA);
    s += mpRect(5, 3, 10, 1, MPX.goldA);
    s += mpRect(5, 4, 10, 1, MPX.goldB);
    s += mpRect(6, 3, 1, 1, MPX.white);
    s += mpRect(7, 3, 1, 1, MPX.ruby) + mpRect(12, 3, 1, 1, MPX.sapp) + mpRect(9, 3, 1, 1, MPX.goldC);
    return s;
  }

  /* 천사 날개 — 머리 옆으로 펼쳐지는 모양 (viewBox 절대 좌표) */
  function wingsSVG() {
    var s = '';
    s += mpRect(5, 2, 1, 1, MPX.wingC);
    s += mpRect(4, 3, 1, 1, MPX.wingB) + mpRect(5, 3, 1, 1, MPX.wingA);
    s += mpRect(3, 4, 1, 1, MPX.wingC) + mpRect(4, 4, 1, 1, MPX.wingB) + mpRect(5, 4, 1, 1, MPX.wingA);
    s += mpRect(1, 5, 1, 1, MPX.wingB) + mpRect(2, 5, 3, 1, MPX.wingA);
    s += mpRect(0, 6, 1, 1, MPX.wingC) + mpRect(1, 6, 1, 1, MPX.wingB) + mpRect(2, 6, 2, 1, MPX.wingA);
    s += mpRect(0, 7, 1, 1, MPX.wingC) + mpRect(1, 7, 1, 1, MPX.wingB) + mpRect(2, 7, 2, 1, MPX.wingA);
    s += mpRect(1, 8, 1, 1, MPX.wingB) + mpRect(2, 8, 1, 1, MPX.wingA);
    s += mpRect(2, 9, 1, 1, MPX.wingA);
    s += mpRect(18, 2, 1, 1, MPX.wingC);
    s += mpRect(19, 3, 1, 1, MPX.wingB) + mpRect(18, 3, 1, 1, MPX.wingA);
    s += mpRect(20, 4, 1, 1, MPX.wingC) + mpRect(19, 4, 1, 1, MPX.wingB) + mpRect(18, 4, 1, 1, MPX.wingA);
    s += mpRect(22, 5, 1, 1, MPX.wingB) + mpRect(19, 5, 3, 1, MPX.wingA);
    s += mpRect(23, 6, 1, 1, MPX.wingC) + mpRect(22, 6, 1, 1, MPX.wingB) + mpRect(20, 6, 2, 1, MPX.wingA);
    s += mpRect(23, 7, 1, 1, MPX.wingC) + mpRect(22, 7, 1, 1, MPX.wingB) + mpRect(20, 7, 2, 1, MPX.wingA);
    s += mpRect(22, 8, 1, 1, MPX.wingB) + mpRect(21, 8, 1, 1, MPX.wingA);
    s += mpRect(21, 9, 1, 1, MPX.wingA);
    return s;
  }

  /* 하트 위에 얹히는 장식 (하트 좌표계) */
  function frontSVG(id) {
    var s = '';
    if (id === 'sprout') {
      s += mpRect(9, 2, 1, 3, MPX.stem);
      s += mpRect(7, 2, 2, 1, MPX.leafA) + mpRect(7, 3, 1, 1, MPX.leafB);
      s += mpRect(10, 2, 2, 1, MPX.leafA) + mpRect(11, 3, 1, 1, MPX.leafB);
      s += mpSpark(2, 6, '#D6E6F7');
    } else if (id === 'ribbon') {
      s += mpRect(7, 2, 2, 1, MPX.pinkA) + mpRect(11, 2, 2, 1, MPX.pinkA);
      s += mpRect(6, 3, 3, 1, MPX.pinkB) + mpRect(11, 3, 3, 1, MPX.pinkB);
      s += mpRect(6, 4, 2, 1, MPX.pinkB) + mpRect(12, 4, 2, 1, MPX.pinkB);
      s += mpRect(9, 3, 2, 2, MPX.pinkC);
      s += mpRect(6, 3, 1, 1, MPX.pinkA) + mpRect(13, 3, 1, 1, MPX.pinkA);
      s += mpRect(8, 5, 1, 2, MPX.ice) + mpRect(11, 5, 1, 2, MPX.ice);
      s += mpRect(7, 2, 1, 1, MPX.white) + mpRect(12, 2, 1, 1, MPX.white);
      s += mpSpark(2, 7, '#D6E6F7');
    } else if (id === 'prof') {
      s += mpRect(4, 8, 5, 1, MPX.eye) + mpRect(4, 11, 5, 1, MPX.eye);
      s += mpRect(4, 8, 1, 4, MPX.eye) + mpRect(8, 8, 1, 4, MPX.eye);
      s += mpRect(11, 8, 5, 1, MPX.eye) + mpRect(11, 11, 5, 1, MPX.eye);
      s += mpRect(11, 8, 1, 4, MPX.eye) + mpRect(15, 8, 1, 4, MPX.eye);
      s += mpRect(9, 9, 2, 1, MPX.eye) + mpRect(3, 9, 1, 1, MPX.eye) + mpRect(16, 9, 1, 1, MPX.eye);
      s += mpRect(6, 9, 1, 1, '#EAF3FD') + mpRect(14, 9, 1, 1, '#EAF3FD');
      s += mpSpark(2, 6, '#D6E6F7');
    } else if (id === 'cape') {
      s += mpSpark(3, 3, MPX.star);
      s += mpRect(15, 2, 1, 1, '#FFF3C9') + mpRect(14, 3, 1, 1, '#FFF3C9');
    } else if (id === 'crown') {
      s += crownSVG();
      s += mpSpark(2, 4, '#D6E6F7') + mpSpark(18, 5, '#D6E6F7');
    } else if (id === 'king') {
      s += crownSVG();
      s += mpRect(4, 2, 1, 1, MPX.aura) + mpRect(17, 2, 1, 1, MPX.aura);
    }
    return s;
  }

  var CHAR_CACHE = {};
  function charSVG(id) {
    if (CHAR_CACHE[id]) return CHAR_CACHE[id];
    var inner = '';
    if (id === 'king') {
      inner += mpSpark(11, 0, MPX.aura) + mpSpark(1, 1, '#FFF3C9') + mpSpark(22, 1, '#FFF3C9');
      inner += wingsSVG();
    }
    inner += '<g transform="translate(2,0)">';
    if (id === 'cape' || id === 'king') inner += capeSVG();
    inner += heartBodySVG() + faceSVG() + frontSVG(id);
    inner += '</g>';
    if (id === 'king') {
      inner += mpSpark(0, 16, '#FFF3C9') + mpSpark(22, 17, '#FFF3C9');
    }
    var svg = '<svg viewBox="0 0 24 20" shape-rendering="crispEdges" aria-hidden="true" focusable="false">' + inner + '</svg>';
    CHAR_CACHE[id] = svg;
    return svg;
  }

  function masterIndexById(id) {
    for (var i = 0; i < MASTER_LEVELS.length; i++) { if (MASTER_LEVELS[i].id === id) return i; }
    return -1;
  }
  function masterIndexOfCount(n) {
    var idx = 0;
    for (var i = 0; i < MASTER_LEVELS.length; i++) { if (n >= MASTER_LEVELS[i].need) idx = i; }
    return idx;
  }

  /* 30일 복습을 마친(에빙하우스 6단계) 단어 수 — 예전 intervalDays 기록도 함께 센다. */
  function longTermCount() {
    var n = 0;
    for (var i = 0; i < WORDS.length; i++) {
      var p = progress[WORDS[i].id];
      if (!p || p.skipped === true) continue;
      var st = stepOf(p);
      var iv = (typeof p.intervalDays === 'number') ? p.intervalDays : 0;
      if (st >= 5 || iv >= 15) n++;
    }
    return n;
  }
  function currentMasterIndex() { return masterIndexOfCount(longTermCount()); }
  function storedMasterIndex() {
    var lv = (typeof settings.unlockedMasterLevel === 'number') ? Math.round(settings.unlockedMasterLevel) : 1;
    if (lv < 1) lv = 1;
    if (lv > MASTER_LEVELS.length) lv = MASTER_LEVELS.length;
    return lv - 1;
  }
  function unlockedMasterIndex() { return Math.max(currentMasterIndex(), storedMasterIndex()); }

  /* 해금한 캐릭터 중 대표 캐릭터. 잠긴 값이 저장돼 있으면 현재 최고 레벨로 돌아간다. */
  function equippedMaster() {
    var limit = unlockedMasterIndex();
    var ei = settings.equippedCharId ? masterIndexById(settings.equippedCharId) : -1;
    if (ei >= 0 && ei <= limit) return MASTER_LEVELS[ei];
    return MASTER_LEVELS[limit];
  }
  /* 아직 저장 전인 새 해금이 있는지 — 부팅만으로는 저장하지 않는다. */
  function masterFresh() { return currentMasterIndex() > storedMasterIndex(); }

  var masterFlashLevel = 0;   /* 방금 해금한 레벨 — 완료 화면 축하 배지용(메모리 전용) */
  function syncMasterLevel(persist) {
    var idx = currentMasterIndex();
    if (idx <= storedMasterIndex()) return false;
    masterFlashLevel = idx + 1;
    if (persist) {
      settings.unlockedMasterLevel = idx + 1;
      saveSettings();
    }
    return true;
  }

  function masterProgressOf() {
    var count = longTermCount();
    var idx = unlockedMasterIndex();
    var next = MASTER_LEVELS[idx + 1] || null;
    var base = MASTER_LEVELS[idx].need;
    var pct = next ? Math.round((count - base) / (next.need - base) * 100) : 100;
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    return { count: count, idx: idx, level: MASTER_LEVELS[idx], next: next, pct: pct,
      left: next ? Math.max(0, next.need - count) : 0 };
  }

  function masterCardHTML() {
    if (!isPro()) return lockedMasterCardHTML();
    var m = masterProgressOf();
    var eq = equippedMaster();
    var html = '<button class="lv-card" data-action="open-dex" aria-label="내 기억 레벨과 캐릭터 도감 열기">';
    html += '<span class="lv-art" data-char="' + eq.id + '">' + charSVG(eq.id) + '</span>';
    html += '<span class="lv-body">';
    html += '<span class="lv-kicker">내 기억 레벨 · 캐릭터 도감 ›</span>';
    html += '<span class="lv-top"><span class="lv-badge">Lv.' + m.level.lv + '</span>' +
      '<span class="lv-name">' + m.level.name + '</span>' +
      (masterFresh() ? '<span class="lv-new">NEW GET!</span>' : '') + '</span>';
    html += '<span class="lv-count">30일 복습 완료 <b>' + m.count + '</b>개</span>';
    html += '<span class="lv-bar"><i style="width:' + m.pct + '%"></i></span>';
    if (m.next) {
      html += '<span class="lv-next">다음 \'' + m.next.name + '\'까지 <em>' + m.left + '개 남음</em></span>';
    } else {
      html += '<span class="lv-next max">모든 캐릭터를 모았어요<em>도감 보기 ›</em></span>';
    }
    html += '</span></button>';
    return html;
  }

  function dexHTML() {
    var m = masterProgressOf();
    var eq = equippedMaster();
    var html = '';
    html += '<div class="dex-hero">' +
      '<span class="dex-hero-art" data-char="' + eq.id + '">' + charSVG(eq.id) + '</span>' +
      '<span class="dex-hero-body">' +
      '<span class="dex-kicker">' + ((masterFresh() || masterFlashLevel) ? 'NEW CHARACTER GET!' : 'MY MEMORY LEVEL') + '</span>' +
      '<b class="dex-hero-name">Lv.' + m.level.lv + ' ' + m.level.name + '</b>' +
      '<span class="dex-hero-sub">30일 복습 완료 ' + m.count + '개 · 해금 ' + (m.idx + 1) + ' / ' + MASTER_LEVELS.length + '</span>' +
      '<span class="dex-bar"><i style="width:' + m.pct + '%"></i></span>' +
      (m.next
        ? '<span class="dex-next">다음 \'' + m.next.name + '\'까지 <em>' + m.left + '개</em> 남음</span>'
        : '<span class="dex-next"><em>모든 캐릭터를 모았어요!</em></span>') +
      '</span></div>';
    html += '<p class="sheet-sub">30일 복습을 마친 단어가 쌓일수록 기억 캐릭터가 하나씩 열려요. 열린 캐릭터를 탭해 대표로 세워 두면 홈 히어로에 함께 서요.</p>';
    html += '<div class="dex-grid">';
    for (var i = 0; i < MASTER_LEVELS.length; i++) {
      var lv = MASTER_LEVELS[i];
      var on = i <= m.idx;
      var isEq = on && eq.id === lv.id;
      html += '<div class="dex-card ' + (on ? 'on' : 'locked') + (isEq ? ' equipped' : '') + '">';
      html += '<span class="dex-art" data-char="' + lv.id + '">' + charSVG(lv.id) + '</span>';
      html += on ? '<span class="dex-get">GET!</span>' : '<span class="dex-lock" aria-hidden="true">🔒</span>';
      html += '<b class="dex-name">Lv.' + lv.lv + ' ' + lv.name + '</b>';
      html += '<span class="dex-cond">' + (on ? (i === 0 ? '기본 지급' : '30일 복습 ' + lv.need + '개 달성') : lv.cond) + '</span>';
      if (on) {
        html += isEq ? '<span class="dex-btn on">장착 중</span>'
          : '<button class="dex-btn" data-action="equip-char" data-char="' + lv.id + '">대표로 장착</button>';
      } else {
        html += '<span class="dex-btn lockbtn">' + (lv.need - m.count) + '개 더 모으면 GET</span>';
      }
      html += '</div>';
    }
    html += '</div>';
    html += '<p class="sheet-note">30일 복습은 단어가 에빙하우스 6단계(1·3·7·14·30일)를 모두 지나 장기기억에 들어간 상태예요. 한 번 열린 캐릭터는 그대로 남아요.</p>';
    return html;
  }

  function openDex() {
    if (!isPro()) { openProSheet('review'); return; }
    var got = syncMasterLevel(true);
    sheetMode = 'dex';
    document.getElementById('sheet-title').textContent = '캐릭터 도감';
    document.getElementById('sheet-body').innerHTML = dexHTML();
    showSheet();
    if (got) renderTab(activeTab);
    if (got) {
      var lv = MASTER_LEVELS[currentMasterIndex()];
      toast('🎉 Lv.' + lv.lv + ' ' + lv.name + ' GET! 새 캐릭터가 도감에 도착했어요');
    }
  }

  function equipChar(id) {
    var ei = masterIndexById(id);
    if (ei < 0) return;
    if (ei > unlockedMasterIndex()) {
      toast('아직 잠긴 캐릭터예요. 30일 복습 ' + MASTER_LEVELS[ei].need + '개를 채우면 열려요.');
      return;
    }
    settings.equippedCharId = MASTER_LEVELS[ei].id;
    saveSettings();
    openDex();
    renderTab(activeTab);
    toast(MASTER_LEVELS[ei].name + '를 대표 캐릭터로 장착했어요');
  }

  /* 학습 완료 화면의 새 캐릭터 축하 배지 */
  function masterFlashBannerHTML() {
    if (!masterFlashLevel) return '';
    var lv = MASTER_LEVELS[masterFlashLevel - 1];
    if (!lv) return '';
    return '<button class="lv-flash" data-action="open-dex">' +
      '<span class="lv-flash-art" data-char="' + lv.id + '" aria-hidden="true">' + charSVG(lv.id) + '</span>' +
      '<span class="lv-flash-txt"><b>NEW CHARACTER GET!</b>Lv.' + lv.lv + ' ' + lv.name + ' 해금!</span>' +
      '<i>도감 보기 ›</i></button>';
  }

  /* ═══════════════ 6. 홈 ═══════════════ */

  /* 인라인 SVG · 에빙하우스 망각곡선 (복습 시점마다 기억이 100%로 회복) */
  function curveSVG(dueCount) {
    var x0 = 42, x1 = 318, yTop = 44, yBot = 132, i;
    var xs = [];
    for (i = 0; i < 6; i++) xs.push(x0 + (x1 - x0) * i / 5);
    var floors = [0.60, 0.50, 0.41, 0.33, 0.25];
    function yFor(p) { return yTop + (yBot - yTop) * (1 - p); }
    function n(v) { return Math.round(v * 10) / 10; }

    var line = 'M' + n(xs[0]) + ',' + yTop;
    for (i = 0; i < 5; i++) {
      var xa = xs[i], xb = xs[i + 1], yf = yFor(floors[i]);
      line += ' C' + n(xa + (xb - xa) * 0.40) + ',' + n(yTop + (yf - yTop) * 0.52) +
        ' ' + n(xa + (xb - xa) * 0.68) + ',' + n(yf) +
        ' ' + n(xb) + ',' + n(yf) +
        ' L' + n(xb) + ',' + yTop;
    }

    var svg = '<div class="eb-graph">' +
      '<svg class="eb-curve" viewBox="0 0 340 158" role="img" aria-label="에빙하우스 망각곡선. 1일, 3일, 7일, 14일, 30일 복습 시점마다 기억이 100퍼센트로 회복되는 그래프.">';

    for (i = 0; i < 6; i++) {
      svg += '<line x1="' + n(xs[i]) + '" y1="' + yTop + '" x2="' + n(xs[i]) + '" y2="' + yBot + '" stroke="#E7EDF6" stroke-width="1"/>';
    }
    svg += '<line x1="30" y1="' + yTop + '" x2="' + x1 + '" y2="' + yTop + '" stroke="#D3E0EF" stroke-width="1" stroke-dasharray="3 4"/>';
    svg += '<line x1="30" y1="' + yBot + '" x2="' + x1 + '" y2="' + yBot + '" stroke="#DFE7F2" stroke-width="1"/>';
    svg += '<text x="28" y="' + (yTop + 3.5) + '" text-anchor="end" font-size="9" font-weight="700" fill="#8A9CB3">100%</text>';
    svg += '<text x="28" y="' + (yBot + 3.5) + '" text-anchor="end" font-size="9" font-weight="700" fill="#AEBCCE">0%</text>';
    svg += '<text x="' + x1 + '" y="' + (yTop - 13) + '" text-anchor="end" font-size="9.5" font-weight="800" letter-spacing="0.06em" fill="#A2781D">장기기억</text>';
    svg += '<path d="' + line + '" fill="none" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';

    for (i = 0; i < 6; i++) {
      var col = (i === 5) ? '#A2781D' : (i === 0 ? '#0F172A' : '#2563EB');
      if (i === 0 && dueCount > 0) {
        svg += '<circle cx="' + n(xs[i]) + '" cy="' + yTop + '" r="9.5" fill="#3B82F6" fill-opacity="0.14"/>';
      }
      svg += '<circle cx="' + n(xs[i]) + '" cy="' + yTop + '" r="4.6" fill="#FFFFFF" stroke="' + col + '" stroke-width="2"/>';
      svg += '<text x="' + n(xs[i]) + '" y="' + (yBot + 19) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' +
        (i === 0 ? '#0F172A' : '#7C90A8') + '">' + (i === 0 ? '오늘' : STEPS[i] + '일') + '</text>';
    }

    svg += '</svg></div>';
    return svg;
  }

  /* 오늘 바로 시작할 양: 도래한 복습 수 + 오늘 새로 배울 수 있는 수 */
  function todayPlan() {
    var due = dueWords().length;
    var left = quotaLeft();
    var available = newCandidates().length;
    return { due: due, left: left, available: available, fresh: Math.min(left, available) };
  }

  /* 홈 최상단 히어로: 「오늘 복습 N개 + 새 단어 M개 바로 시작」.
     앱을 열자마자 스크롤 없이 보이고, 큰 버튼 하나로 학습을 시작한다. */
  function todayStartCardHTML() {
    var p = todayPlan();
    var goal = goalState();
    var total = p.due + p.fresh;
    var subText = '';
    var ctaLabel = '';
    var ctaAttr = '';
    var ctaGhost = false;
    var playIcon = SVG_PLAY;

    if (p.due && p.fresh) {
      subText = '복습을 먼저 하고, 이어서 오늘 새 단어 학습으로 넘어가요.';
      ctaLabel = '복습 ' + p.due + '개 + 새 단어 ' + p.fresh + '개 바로 시작';
      ctaAttr = 'data-action="start-today"';
    } else if (p.due) {
      subText = p.left <= 0
        ? '오늘 새 단어 목표를 채웠어요. 오늘 도래한 복습만 마무리하면 돼요.'
        : '오늘 도래한 복습 단어만 남았어요. 끝나면 오늘 학습이 마무리돼요.';
      ctaLabel = '오늘 복습 ' + p.due + '개 바로 시작';
      ctaAttr = 'data-action="start-today"';
    } else if (p.fresh) {
      subText = '오늘 복습할 단어는 없어요. 새 단어를 외우고 바로 시험까지 봐요.';
      ctaLabel = '오늘 새 단어 ' + p.fresh + '개 바로 시작';
      ctaAttr = 'data-action="start-today"';
    } else if (p.available > 0) {
      subText = '오늘 목표 ' + goal.target + '개를 채웠어요. 조금 더 외우고 싶다면 +10개로 이어가요.';
      ctaLabel = '＋10개 더 외우기';
      ctaAttr = 'data-action="extra-start" data-extra="10"';
      ctaGhost = true;
      playIcon = SVG_SPARK;
    } else {
      subText = '이 레벨에서 새 단어를 모두 만났어요. 단어장에서 복습 일정을 볼 수 있어요.';
      ctaLabel = '단어장 보기 · 복습 일정';
      ctaAttr = 'data-action="go-list"';
      ctaGhost = true;
      playIcon = SVG_HEART;
    }

    /* 보조 시작 버튼은 둘 다 있을 때만: 하나만 남으면 큰 버튼이 그 역할을 한다. */
    var miniRow = (p.due && p.fresh)
      ? '<div class="ts-mini-row">' +
        '<button class="ts-mini" data-action="start-review">복습만 · ' + p.due + '개</button>' +
        '<button class="ts-mini" data-action="start-new">새 단어만 · ' + p.fresh + '개</button>' +
        '</div>'
      : '';

    var html = '';
    html += '<section class="ts-hero" aria-label="오늘의 학습 시작">' +
      '<div class="ts-top">' +
        '<span class="ts-kicker">TODAY · ' + fmtDot(todayKey()) + '</span>' +
        '<span class="ts-badge">' + (total ? '오늘 할 일' : '오늘 완료') + '</span>' +
      '</div>' +
      '<div class="ts-counts">' +
        '<div class="ts-count' + (p.due ? '' : ' zero') + '"><b>' + p.due + '</b><span>오늘 복습</span></div>' +
        '<span class="ts-op" aria-hidden="true">+</span>' +
        '<div class="ts-count' + (p.fresh ? '' : ' zero') + '"><b>' + p.fresh + '</b><span>새 단어</span></div>' +
        (total ? '<span class="ts-total">오늘 ' + total + '개</span>' : '') +
      '</div>' +
      '<p class="ts-sub">' + esc(subText) + '</p>' +
      '<button class="ts-cta' + (ctaGhost ? ' ghost' : '') + '" ' + ctaAttr + '>' +
        (ctaGhost ? '' : playIcon) + '<span>' + esc(ctaLabel) + '</span>' +
      '</button>' +
      miniRow +
    '</section>';
    return html;
  }

  function renderHome() {
    var t = todayKey();
    var d = daily(t);
    var target = settings.dailyTarget || 20;
    var doneToday = d.newIds.length;
    var due = dueWords().length;
    var counts = bucketCounts();
    var available = newCandidates().length;
    var total = learnedIds().length;
    var longTerm = longTermCount();
    var eqChar = equippedMaster();
    var acc = recentAccuracy();
    var pct = Math.min(100, Math.round(doneToday / target * 100));
    var goal = goalState();
    var overdue = 0;
    for (var i = 0; i < WORDS.length; i++) {
      var pp = progress[WORDS[i].id];
      if (pp && typeof pp.nextReviewDate === 'string' && pp.nextReviewDate < t) overdue++;
    }

    var html = '';
    html += todayStartCardHTML();
    html += '<section class="hero">' +
      '<div class="hero-body">' +
        '<p class="hero-eye">' + fmtDateLong(t) + '</p>' +
        '<h1 class="hero-title">' + (goal.reached ? (goal.extra ? '오늘 목표를 채우고 더 외웠어요.' : '오늘 목표를 채웠어요.') : (doneToday > 0 ? '오늘도 한 단어씩, 좋아요.' : '오늘도 한 단어씩.')) + '</h1>' +
        '<div class="hero-goal"><span class="hero-num">' + doneToday + '<small> / ' + target + '</small></span>' +
          '<span class="hero-goal-label">오늘의 신규 목표' + goalBadgesHTML(goal) + '</span>' +
          '<button class="goal-edit" data-action="open-target" aria-label="하루 목표 단어량 바꾸기">목표 변경</button></div>' +
        '<div class="progress" role="img" aria-label="오늘 진행률 ' + pct + '%"><i style="width:' + pct + '%"></i></div>' +
      '</div>' +
      '<div class="hero-mascot">' + MASCOT_ART +
        '<span class="hero-char" data-char="' + eqChar.id + '" aria-hidden="true">' + charSVG(eqChar.id) + '</span>' +
        '<span class="hs a">' + SVG_SPARK + '</span>' +
        '<span class="hs b">' + SVG_SPARK + '</span>' +
        '<span class="hs c">' + SVG_SPARK + '</span>' +
      '</div>' +
      '<button class="notify-chip" data-action="open-time" data-return="home">' + SVG_BELL + ' 매일 ' +
        fmtTime12(reviewTime()) + (hourlyOn() ? ' · 1시간마다' : '') + ' 알림<i>변경</i></button>' +
      '</section>';
    html += rpgMiniHTML();
    html += gxHubCardHTML();
    html += trialStripHTML();
    html += masterCardHTML();
    html += '<div class="chip-scroll">' + levelChips() + '</div>';
    html += ltRecheckHTML();

    html += '<section class="card eb-card">' +
      '<div class="eb-top"><div><h2>복습 일자별</h2>' +
      '<p class="sub">에빙하우스 망각곡선 · 1·3·7·14·30일</p></div>' +
      '<div class="eb-total"><b>' + total + '</b><span>학습한 단어</span></div></div>' +
      curveSVG(due) +
      '<p class="eb-cap">복습하면 기억이 다시 100%로 올라가요. 흐려질 때 다시 만나요.</p>' +
      '<div class="eb-list">';

    for (var bi = 0; bi < BUCKETS.length; bi++) {
      var b = BUCKETS[bi];
      var n = counts[b.key];
      var sub = b.desc;
      if (b.key === 'today') {
        sub = overdue ? (overdue + '개는 예정일이 지났어요') : (n ? '지금 회상할 차례예요' : '지금 복습할 단어가 없어요');
      }
      if (lockedBucket(b.key)) {
        html += '<button class="eb-row locked" data-action="open-pro" data-feature="review">' +
          '<span class="eb-node" style="--node:#C7D2DF"></span>' +
          '<span class="eb-body"><b>' + b.label + '</b><em>PRO 이용권에서 열려요</em></span>' +
          '<span class="eb-count lock-count">' + SVG_LOCK + '</span>' +
          '<svg class="eb-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>' +
          '</button>';
        continue;
      }
      html += '<button class="eb-row' + (n ? ' has' : '') + '" data-bucket="' + b.key + '">' +
        '<span class="eb-node" style="--node:' + b.color + '"></span>' +
        '<span class="eb-body"><b>' + b.label + '</b><em>' + esc(sub) + '</em></span>' +
        '<span class="eb-count">' + n + '</span>' +
        '<svg class="eb-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>' +
        '</button>';
    }

    html += '</div>';
    if (total === 0) {
      html += '<p class="eb-hint">첫 단어를 배우면 1일차부터 복습 일정이 차곡차곡 쌓여요.</p>';
    }
    html += '</section>';

    html += '<section class="card today">' +
      '<div class="row"><span class="label">오늘의 신규 학습 목표' +
      '<button class="goal-mini" data-action="open-target">' + target + '개 · 변경</button></span>' +
      '<span class="num">' + doneToday + '<small> / ' + target + '</small>' +
      (goal.extra ? '<em class="num-extra">+' + goal.extra + '</em>' : '') + '</span></div>' +
      '<div class="progress" role="img" aria-label="오늘 진행률 ' + pct + '%"><i style="width:' + pct + '%"></i></div>' +
      '<div class="today-meta"><span>복습 예정 <b>' + due + '</b></span><span>오늘 복습 <b>' + (d.reviews || 0) + '</b></span>' +
      '<span>남은 신규 <b>' + Math.max(0, target - doneToday) + '</b></span></div>' +
      (goal.reached
        ? extraPicksHTML('home')
        : '<div class="stack">' +
          '<button class="btn primary" data-action="start-new"' + (!available ? ' disabled' : '') + '>' +
          (available ? '모르는 단어 ' + Math.min(target - doneToday, available) + '개 학습 시작' : '배울 단어가 없어요') + '</button>' +
          '<button class="btn ghost" data-action="start-review"' + (due ? '' : ' disabled') + '>' +
          (due ? '복습 시작 · ' + due + '개' : '지금은 복습할 단어가 없어요') + '</button>' +
          '</div>') +
      '</section>';

    html += proCardHTML();
    if (!isPro() && !available) html += freePoolDoneHTML();
    html += '<div class="stat-grid" style="margin-top:12px">' +
      '<div class="stat"><b>' + total + '</b><span>총 학습 단어</span></div>' +
      '<div class="stat"><b>' + (acc.grades ? acc.pct + '%' : '—') + '</b><span>최근 회상 정확도</span></div>' +
      '<div class="stat"><b>' + longTerm + '</b><span>장기기억 단어</span></div>' +
      '</div>';

    html += '<button class="gd-link" data-action="open-guide">' + SVG_HEART +
      ' 학습 원리 보기 · 사용법 · 장기기억 복습 방식 ›</button>';
    html += '<p class="home-note">아는 단어는 학습 화면에서 <b>「아는 단어 · 건너뛰기」</b>를 누르면 오늘 목표에서 빠지고, 그 자리는 다음 새 단어로 채워져요. ' +
      '모르는 단어 ' + target + '개가 모이면 한 번에 예문 빈칸 테스트를 봐요. ' +
      '빈칸에 들어갈 단어를 4개 보기에서 고르면 바로 채점되고 잠깐 뒤 다음 문제로 넘어가요. 틀린 단어는 오늘 복습으로 들어가 세션 끝에 최대 두 번 더 시험 쳐요(한 단어 3회까지). 3번 틀리면 1일차 복습으로 넘겨요. ' +
      '일자를 탭하면 그 구간의 단어를 모아 보거나 바로 복습할 수 있어요. ' +
      '1일차는 뜻 → 영어, 7일차는 배운 것과 다른 새 예문 빈칸으로 한 번 더 확인해요.</p>';
    html += legalFooterHTML();

    document.getElementById('view-home').innerHTML = html;
  }

  /* ═══════════════ 7. 학습 · 회상 ═══════════════ */

  function startRecall(ids) {
    cancelAutoNext();
    session.phase = 'recall';
    session.recallQueue = ids.slice();
    session.recallRounds = roundsFor(ids.length);
    session.recallModes = modesFor(ids);
    session.recallIndex = 0;
    session.options = null;
    session.picked = null;
    session.result = null;
    session.checked = false;
    session.saved = false;
    saveSession();
  }

  function startNewSession() {
    speechWarmUp();
    cancelAutoNext();
    resetWrongReview();
    var left = quotaLeft();
    if (left <= 0) {
      /* 오늘 목표를 채운 상태. 더 외우려면 목표 달성 카드의 +10·+20을 고른다. */
      toast('오늘 목표를 채웠어요. +10개·+20개를 골라 더 외울 수 있어요.');
      renderTab(activeTab);
      return false;
    }
    var pool = newCandidates();
    if (pool.length === 0) {
      toast('이 레벨에서 새로 배울 단어가 없어요. 다른 레벨을 골라 보세요.');
      return false;
    }
    var take = Math.min(left, pool.length);
    var ids = [];
    for (var i = 0; i < take; i++) ids.push(pool[i].id);
    session = {
      kind: 'new', phase: 'learn', queue: ids, learnIndex: 0, skippedCount: 0,
      recallQueue: [], recallRounds: [], recallIndex: 0, graded: 0, correct: 0,
      retestAttempts: 0, seen: {}, nextStageIds: [], wrongIds: [], lastRequeued: false, lastFinal: false,
      sid: ++sessionSeq, extra: false,
      options: null, picked: null, result: null, checked: false, saved: false, notice: ''
    };
    saveSession();
    closeSheet();
    setTab('learn');
    renderLearn();
    return true;
  }

  /* 오늘 목표를 채운 뒤 고르는 추가 학습: 오늘 목표와 별개로 모르는 새 단어 n개를
     똑같이 외우고 빈칸 테스트까지 진행한다. 건너뛰기도 그대로 동작한다. */
  function startExtraSession(n) {
    speechWarmUp();
    var want = Math.round(Number(n));
    if (!(want > 0)) return false;
    cancelAutoNext();
    resetWrongReview();
    var pool = newCandidates();
    if (pool.length === 0) {
      toast('이 레벨에서 새로 배울 단어가 없어요. 레벨 칩에서 다른 레벨을 골라 보세요.');
      renderTab(activeTab);
      return false;
    }
    var take = Math.min(want, pool.length);
    var ids = [];
    for (var i = 0; i < take; i++) ids.push(pool[i].id);
    session = {
      kind: 'new', phase: 'learn', queue: ids, learnIndex: 0, skippedCount: 0,
      recallQueue: [], recallRounds: [], recallIndex: 0, graded: 0, correct: 0,
      retestAttempts: 0, seen: {}, nextStageIds: [], wrongIds: [], lastRequeued: false, lastFinal: false,
      sid: ++sessionSeq, extra: true, extraAsked: want,
      options: null, picked: null, result: null, checked: false, saved: false, notice: ''
    };
    saveSession();
    closeSheet();
    setTab('learn');
    renderLearn();
    toast(take < want
      ? ('새 단어가 ' + take + '개 남아 있어 ' + take + '개만 더 외워요.')
      : ('추가로 ' + take + '개 더 외워 볼게요.'));
    return true;
  }

  function shuffleIds(ids) {
    for (var k = ids.length - 1; k > 0; k--) {
      var r = Math.floor(Math.random() * (k + 1));
      var tmp = ids[k]; ids[k] = ids[r]; ids[r] = tmp;
    }
    return ids;
  }

  function startBucketSession(key) {
    speechWarmUp();
    cancelAutoNext();
    resetWrongReview();
    var arr = (key === 'today') ? dueWords() : bucketWords(key);
    if (!arr.length) { toast('이 구간에는 아직 복습할 단어가 없어요.'); return; }
    var ids = [];
    for (var i = 0; i < arr.length; i++) ids.push(arr[i].id);
    shuffleIds(ids);
    session = {
      kind: 'review', phase: 'recall', queue: ids.slice(), learnIndex: -1,
      recallQueue: ids.slice(), recallRounds: roundsFor(ids.length), recallModes: modesFor(ids), recallIndex: 0, graded: 0, correct: 0,
      retestAttempts: 0, seen: {}, nextStageIds: [], wrongIds: [], lastRequeued: false, lastFinal: false,
      sid: ++sessionSeq,
      options: null, picked: null, result: null, checked: false, saved: false, notice: ''
    };
    saveSession();
    closeSheet();
    setTab('learn');
    renderLearn();
  }

  function startReviewSession() {
    var due = dueWords();
    if (!due.length) {
      toast('지금은 복습할 단어가 없어요. 새 단어를 배우면 내일부터 복습이 시작돼요.');
      renderLearn();
      return;
    }
    startBucketSession('today');
  }

  /* 홈 히어로의 큰 버튼: 오늘 복습 + 새 단어를 한 번에 시작한다.
     복습이 있으면 복습부터, 끝나면 같은 흐름에서 새 단어 학습으로 이어진다. */
  function startTodaySession() {
    /* 하던 학습이 남아 있으면 그 흐름을 이어 준다. (진행 중인 세션을 덮어쓰지 않는다) */
    if (session && session.phase !== 'done') {
      setTab('learn');
      toast('하던 학습을 이어서 볼게요.');
      return true;
    }
    var p = todayPlan();
    if (p.due > 0) {
      var chain = p.fresh > 0;
      startBucketSession('today');
      if (!session) return false;
      session.chainNew = chain;
      saveSession();
      toast(chain
        ? ('오늘 복습 ' + p.due + '개부터 시작해요. 끝나면 새 단어 ' + p.fresh + '개로 이어져요.')
        : ('오늘 복습 ' + p.due + '개를 시작해요.'));
      return true;
    }
    if (p.fresh > 0) return startNewSession();
    toast('오늘 할 학습을 모두 마쳤어요.');
    return false;
  }

  /* 복습 세션을 마친 뒤 오늘 새 단어 학습으로 바로 이어 준다. */
  function chainToNewAfterReview() {
    if (!session || !session.chainNew) return false;
    session.chainNew = false;
    var p = todayPlan();
    if (p.fresh <= 0) return false;
    var ok = startNewSession();
    if (ok) toast('복습을 마쳤어요. 이어서 오늘 새 단어 ' + p.fresh + '개를 볼게요.');
    return ok;
  }

  function startSingleWord(id) {
    if (!WORD_MAP[id]) return;
    cancelAutoNext();
    resetWrongReview();
    session = {
      kind: 'review', phase: 'recall', queue: [id], learnIndex: -1,
      recallQueue: [id], recallRounds: [0], recallModes: modesFor([id]), recallIndex: 0, graded: 0, correct: 0,
      retestAttempts: 0, seen: {}, nextStageIds: [], wrongIds: [], lastRequeued: false, lastFinal: false,
      sid: ++sessionSeq,
      options: null, picked: null, result: null, checked: false, saved: false, notice: ''
    };
    saveSession();
    closeSheet();
    setTab('learn');
    renderLearn();
  }

  function renderLearn() {
    var view = document.getElementById('view-learn');
    /* 카드가 바뀌면(다음 단어·아는 단어 건너뛰기·테스트 전환·세션 종료) 지난 카드의
       발음 3회·예문 2회 반복과 낭독을 화면을 갈아 끼우기 전에 즉시 끊는다. */
    var cardKey = autoSpeakKey();
    if (cardKey !== lastLearnCardKey) {
      lastLearnCardKey = cardKey;
      stopSpeech();
    }
    if (!session) { ttStop(); view.innerHTML = idleHTML(); autoSpeakAfterRender(); return; }
    if (session.phase === 'done') trackEvent('vocab-session-done', session.sid);
    else trackEvent('vocab-learn-start', session.sid);
    if (session.phase === 'learn') view.innerHTML = learnHTML();
    else if (session.phase === 'recall') view.innerHTML = recallHTML();
    else view.innerHTML = doneHTML();
    autoSpeakAfterRender();
    /* 채점된 화면이 타이머 없이 남아 있으면(탭 복귀·새로 고침) 자동 전환을 다시 건다. */
    if (session.phase === 'recall' && session.checked && !autoNext.pending) {
      armAutoNext(session.result === 'wrong');
    }
    /* 새 문제면 제한 시간을 만땅에서 다시 시작하고, 피드백 중이면 멈춘다. */
    ttSync();
    /* ⚡ 2회차 짝 맞추기 판의 시계도 화면에 맞춰 정리한다. */
    matchSync();
  }

  function idleHTML() {
    var t = todayKey();
    var d = daily(t);
    var target = settings.dailyTarget || 20;
    var left = Math.max(0, target - d.newIds.length);
    var due = dueWords().length;
    var available = newCandidates().length;
    var goal = goalState();
    var todays = [];
    for (var i = 0; i < d.newIds.length; i++) {
      if (WORD_MAP[d.newIds[i]]) todays.push(WORD_MAP[d.newIds[i]]);
    }

    var html = '';
    html += '<div class="view-head"><h1>학습</h1><p class="sub">' + fmtDateLong(t) + ' · ' + currentLevelLabel() + '</p></div>';
    html += autoChipHTML();
    html += cheerLine('실버 하트가 함께 외워요');
    html += '<section class="card">' +
      '<div class="row" style="margin-bottom:6px;"><span class="label" style="font-size:13.5px;font-weight:700;color:var(--muted)">오늘 배운 신규 단어' +
      '<button class="goal-mini" data-action="open-target">' + target + '개 · 변경</button></span>' +
      '<b style="font-size:15px;">' + d.newIds.length + ' / ' + target +
      (goal.extra ? ' <em class="num-extra">+' + goal.extra + '</em>' : '') + '</b></div>' +
      '<div class="progress"><i style="width:' + Math.min(100, Math.round(d.newIds.length / target * 100)) + '%"></i></div>' +
      '<div class="today-meta"><span>복습 예정 <b>' + due + '</b></span><span>오늘 복습 <b>' + (d.reviews || 0) + '</b></span>' +
      '<span>남은 신규 <b>' + left + '</b></span></div>' +
      (goal.reached
        ? extraPicksHTML('idle')
        : '<div class="stack" style="margin-top:16px;">' +
          '<button class="btn primary" data-action="start-new"' + (left && available ? '' : ' disabled') + '>' +
          (left && available ? '모르는 단어 ' + Math.min(left, available) + '개 학습 시작' : (left ? '배울 단어가 없어요' : '오늘 신규 목표를 채웠어요')) + '</button>' +
          '<button class="btn ghost" data-action="start-review"' + (due ? '' : ' disabled') + '>' +
          (due ? '복습 시작 · ' + due + '개' : '지금은 복습할 단어가 없어요') + '</button>' +
          (left && available ? '<p class="learn-hint">아는 단어는 <b>건너뛰기</b>로 빼면 오늘 목표에서 빠지고, 모르는 단어 ' + target + '개를 채워 외워요.</p>' : '') +
          '</div>') +
      '</section>';

    html += '<button class="gx-link" data-action="open-game" data-game="">🎮 게임 챌린지 · 배운 단어로 한 판</button>';

    if (!isPro() && !available) html += freePoolDoneHTML();
    if (todays.length) {
      html += '<section class="card"><div class="card-head"><h2>오늘 배운 단어</h2><span class="count">' + todays.length + '개</span></div>' +
        '<div class="wlist">';
      for (var j = 0; j < todays.length; j++) html += wordRow(todays[j]);
      html += '</div></section>';
    }

    if (!due) {
      html += '<section class="card"><div class="card-head"><h2>복습에 대해</h2></div>' +
        '<p style="font-size:13.5px; color:var(--muted); line-height:1.7;">' +
        '새 단어를 배우면 예문 빈칸에 들어갈 단어를 4개 보기에서 골라 회상합니다. ' +
        '보기를 고르면 바로 채점되고, 정답은 자동으로 다음 단계(1일 → 3일 → 7일 → 14일 → 30일)로 넘어가요. ' +
        '틀린 단어는 오늘 복습으로 바로 들어가고, 세션 끝에 최대 두 번 더 시험 쳐요(한 단어 3회까지). ' +
        '세 번 모두 틀린 단어는 1일차 복습으로 넘겨 내일 다시 만나요. ' +
        '장기기억 단계까지 가면 한 달 간격으로 남습니다.</p></section>';
    }

    return html;
  }

  function learnHTML() {
    var id = session.queue[session.learnIndex];
    var w = WORD_MAP[id];
    if (!w) return '<div class="empty"><p>단어를 찾지 못했어요.</p><span>학습을 다시 시작해 주세요.</span></div>';
    var total = session.queue.length;
    var notice = session.notice || '';
    session.notice = '';
    var syns = '';
    for (var i = 0; i < w.synonyms.length; i++) syns += '<i>' + esc(w.synonyms[i]) + '</i>';
    var phonTxt = w.phonetic ? '/' + esc(w.phonetic) + '/' : '';
    var posTxt = esc(w.pos);
    /* 예문은 단어마다 span을 씌워 두어 발음이 읽는 단어에 밑줄이 따라간다. */
    var exHTML = '';
    if (w.example) {
      var exHit = exampleHitRange(w);
      exHTML = '<div class="ex"><p id="rd-learn">' +
        readSentenceHTML(w.example, exHit ? exHit.s : -1, exHit ? exHit.e : -1, 'rd-hit') + '</p>' +
        speakBtn(w.example, '예문 듣기', '', 'rd-learn') +
        (w.exampleKo ? '<p class="ko">' + esc(w.exampleKo) + '</p>' : '') + '</div>';
    }

    var html = '';
    if (notice) html += '<div class="notice">' + notice + '</div>';
    html += '<div class="view-head"><h1>새 단어 학습</h1><p class="sub">' +
      '내 레벨 ' + currentLevelLabel() + ' · 아는 단어는 건너뛰고 모르는 단어만 외워요</p></div>';
    html += autoChipHTML();
    html += learnGoalHTML();
    html += cheerLine('실버 하트가 함께 외워요');
    html += '<section class="card learn-card">' +
      '<div class="learn-top"><span class="badges"><span class="badge">' + w.levelEn + '</span>' + gradeTag(w.level) + '</span>' +
      '<span class="count">' + (session.learnIndex + 1) + ' / ' + total + '</span></div>' +
      '<div class="hw-row"><div class="headword">' + sylWordHTML(w.word) + '</div>' +
        speakBtn(w.word, '단어 듣기') + '</div>' +
      followSeqHTML(w) +
      ((phonTxt || posTxt) ? '<div class="phon">' + phonTxt + (phonTxt && posTxt ? ' · ' : '') + posTxt + '</div>' : '') +
      '<div class="meaning">' + esc(w.meaning) + '</div>' +
      (w.example ? exHTML : '') +
      (syns ? '<div class="syn">유의어 ' + syns + '</div>' : '') +
      '</section>';
    html += speakCtaHTML('first', w, (w.example || w.word), !settings.autoSpeak);
    html += '<div class="learn-acts">' +
      '<button class="btn primary" data-action="next-word">' +
      (session.learnIndex + 1 < total ? '모르는 단어 · 외우기' : '빈칸 테스트 시작') + '</button>' +
      '<button class="btn ghost skipknow" data-action="skip-word">아는 단어 · 건너뛰기</button>' +
      '</div>';
    html += '<div class="learn-sub">' +
      '<button class="link" data-action="to-recall">바로 빈칸 테스트</button>' +
      '<span class="dot" aria-hidden="true">·</span>' +
      '<button class="link" data-action="quit-session">학습 그만두기</button>' +
      '</div>';
    return html;
  }

  /* 이번 세션 큐에 아직 없는 새 단어가 몇 개 남았는지(건너뛴 자리를 채울 수 있는 수) */
  function queueRefillCount() {
    var pool = newCandidates();
    var n = 0;
    for (var i = 0; i < pool.length; i++) {
      if (session.queue.indexOf(pool[i].id) < 0) n++;
    }
    return n;
  }

  /* 학습 화면 상단 진행 표시: 모르는 단어 몇 번째인지 + 이번 세션에서 건너뛴 단어 수 */
  function learnGoalHTML() {
    var total = session.queue.length;
    var pos = Math.min(session.learnIndex + 1, total);
    var skipped = session.skippedCount || 0;
    var pct = total ? Math.round(pos / total * 100) : 0;
    var refill = queueRefillCount();
    return '<div class="learn-goal">' +
      '<div class="lg-top">' +
      '<span class="lg-num">모르는 단어 ' + pos + ' / ' + total + '</span>' +
      (session.extra ? '<span class="lg-extra">추가 학습</span>' : '') +
      (skipped
        ? '<span class="lg-skip">건너뜀 ' + skipped + '개</span>'
        : '<span class="lg-hint">' + (refill ? '건너뛰면 다음 새 단어로 채워요' : '이 레벨 새 단어를 다 꺼냈어요') + '</span>') +
      '</div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
      '</div>';
  }

  /* ── 예문 빈칸 만들기 ───────────────────────── */

  /* 목표 단어의 굴절형(-s/-es/-ed/-d/-ing/-er/-est/-ies …)까지 찾는 후보 목록 */
  var FORM_CACHE = {};
  function wordForms(word) {
    var w = String(word === null || word === undefined ? '' : word).toLowerCase();
    if (!FORM_CACHE) FORM_CACHE = {};          /* 스크립트를 읽는 시점(rebuildWords)에도 쓸 수 있게 */
    if (FORM_CACHE[w]) return FORM_CACHE[w];
    var seen = {};
    function add(f) { if (f && f.length > 1 && !seen[f]) seen[f] = 1; }
    /* 두 단어 이상(숙어·구동사)은 첫 단어의 굴절형까지 함께 찾는다. account for → accounts for */
    var sp = w.indexOf(' ');
    if (sp > 0) {
      var head = w.slice(0, sp), tail = w.slice(sp + 1);
      var heads = wordForms(head);
      for (var hh = 0; hh < heads.length; hh++) add(heads[hh] + ' ' + tail);
      var plist = [];
      for (var pk in seen) { if (Object.prototype.hasOwnProperty.call(seen, pk)) plist.push(pk); }
      plist.sort(function (a, b) { return b.length - a.length; });
      FORM_CACHE[w] = plist;
      return plist;
    }
    add(w);
    var last = w.slice(-1);
    var stem = w.slice(0, -1);
    add(w + 's'); add(w + 'es'); add(w + 'ed'); add(w + 'd'); add(w + 'ing');
    add(w + 'er'); add(w + 'est'); add(w + 'ly'); add(w + 'ness');
    if (last === 'e') {
      add(stem + 'ing'); add(stem + 'ed'); add(stem + 'er'); add(stem + 'est'); add(stem + 'y');
    }
    if (last === 'y') {
      add(stem + 'ies'); add(stem + 'ied'); add(stem + 'ier'); add(stem + 'iest');
      add(stem + 'ily'); add(stem + 'iness');
    }
    /* 짧은 단모음 + 자음 끝: begin → beginning, big → bigger */
    if (/[^aeiou][aeiou][bdglmnprst]$/.test(w)) {
      add(w + last + 'ing'); add(w + last + 'ed'); add(w + last + 'er'); add(w + last + 'est');
    }
    var list = [];
    for (var k in seen) { if (Object.prototype.hasOwnProperty.call(seen, k)) list.push(k); }
    list.sort(function (a, b) { return b.length - a.length; });
    FORM_CACHE[w] = list;
    return list;
  }

  function wordFormRegex(word) {
    var list = wordForms(word);
    var alts = [];
    for (var i = 0; i < list.length; i++) alts.push(list[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp('\\b(?:' + alts.join('|') + ')\\b', 'gi');
  }

  /* 예문에서 목표 단어를 찾아 빈칸으로 바꾸는 문장 HTML. reveal이면 찾은 형태를 그대로 채운다.
     text를 주지 않으면 기본 예문(w.example)을 쓴다. */
  function blankSentenceHTML(w, reveal, text) {
    var ex = String((text === undefined || text === null) ? (w.example || '') : text);
    var m = wordFormRegex(w.word).exec(ex);
    if (reveal) {
      if (!m) return esc(ex) + ' <span class="blank filled">' + esc(w.word) + '</span>';
      return readSentenceHTML(ex, m.index, m.index + m[0].length, 'blank filled');
    }
    var blank = '<span class="blank" role="img" aria-label="빈칸"></span>';
    if (!m) return esc(ex) + ' ' + blank;
    return esc(ex.slice(0, m.index)) + blank + esc(ex.slice(m.index + m[0].length));
  }

  /* 예문에 그 단어(활용형 포함)가 들어 있는지 — 없으면 「뜻 맞추기」 문제로 출제한다. */
  function exampleHasWord(w, text) {
    if (!w) return false;
    var ex = String((text === undefined || text === null) ? (w.example || '') : text);
    var wd = String(w.word || '').trim();
    if (!ex || !wd) return false;
    wordFormRegex(wd).lastIndex = 0;
    return wordFormRegex(wd).test(ex);
  }

  /* 3회 복습(7일차)에 쓸 두 번째 예문. 데이터·단어 포함 여부를 확인해, 어긋나면 null을 준다. */
  function secondExample(w) {
    if (!w || typeof w.ex2 !== 'string' || !w.ex2) return null;
    if (typeof w.ex2Ko !== 'string' || !w.ex2Ko) return null;
    if (String(w.ex2).trim() === String(w.example || '').trim()) return null;
    if (!exampleHasWord(w, w.ex2)) return null;
    return { en: w.ex2, ko: w.ex2Ko };
  }

  /* 이 문제에 쓸 문장. mode가 'ex2'이고 두 번째 예문이 준비되어 있으면 그것을, 아니면 기본 예문을 준다. */
  function sentenceOf(w, mode) {
    if (mode === 'ex2') {
      var s = secondExample(w);
      if (s) return s;
    }
    return { en: String((w && w.example) || ''), ko: String((w && w.exampleKo) || '') };
  }

  /* 뜻 맞추기 보기: 같은 품사 · 비슷한 레벨을 앞세우고, 의미가 겹치지 않게 3개를 고른다. */
  function meaningOptionsFor(w) {
    var used = {};
    used[ltMeaningKey(w.meaning)] = 1;
    var buckets = [[], [], [], []];
    for (var i = 0; i < WORDS.length; i++) {
      var d = WORDS[i];
      if (!d || d.id === w.id) continue;
      var mk = ltMeaningKey(d.meaning);
      if (!mk || used[mk]) continue;
      var gap = levelGap(d, w);
      var score = samePos(d, w) ? (gap <= 1 ? 0 : 1) : (gap <= 1 ? 2 : 3);
      buckets[score].push(d.id);
    }
    var out = [w.id];
    for (var b = 0; b < buckets.length && out.length < 4; b++) {
      shuffleIds(buckets[b]);
      for (var k = 0; k < buckets[b].length && out.length < 4; k++) {
        var cand = buckets[b][k];
        var cw = WORD_MAP[cand];
        if (!cw) continue;
        var ck = ltMeaningKey(cw.meaning);
        if (!ck || used[ck]) continue;
        used[ck] = 1;
        out.push(cand);
      }
    }
    return shuffleIds(out);
  }

  function posTokens(pos) {
    var parts = String(pos === null || pos === undefined ? '' : pos).split(/[·,\/]/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (p) out.push(p);
    }
    return out;
  }
  function samePos(a, b) {
    var ta = posTokens(a.pos), tb = posTokens(b.pos);
    for (var i = 0; i < ta.length; i++) {
      for (var j = 0; j < tb.length; j++) { if (ta[i] === tb[j]) return true; }
    }
    return false;
  }
  var LEVEL_ORDER = [];
  for (var lvlI = 0; lvlI < LEVELS.length; lvlI++) LEVEL_ORDER.push(LEVELS[lvlI].key);
  function levelGap(a, b) {
    var ia = LEVEL_ORDER.indexOf(a.level), ib = LEVEL_ORDER.indexOf(b.level);
    if (ia < 0 || ib < 0) return 9;
    return Math.abs(ia - ib);
  }
  /* 정답 1개 + 오답 3개: 같은 품사 · 비슷한 레벨 순으로 고르고, 문제 문장에 이미 보이는 단어는 뺀다. */
  function optionsFor(w, text) {
    var sent = String((text === undefined || text === null) ? (w.example || '') : text);
    var buckets = [[], [], [], []];
    for (var i = 0; i < WORDS.length; i++) {
      var d = WORDS[i];
      if (!d || d.id === w.id || d.word === w.word) continue;
      if (w.synonyms.indexOf(d.word) >= 0 || d.synonyms.indexOf(w.word) >= 0) continue;
      if ((d._re || wordFormRegex(d.word)).test(sent)) continue;
      var gap = levelGap(d, w);
      var score = samePos(d, w) ? (gap <= 1 ? 0 : 1) : (gap <= 1 ? 2 : 3);
      buckets[score].push(d.id);
    }
    var picks = [];
    for (var b = 0; b < buckets.length && picks.length < 3; b++) {
      shuffleIds(buckets[b]);
      for (var k = 0; k < buckets[b].length && picks.length < 3; k++) picks.push(buckets[b][k]);
    }
    var ids = [w.id];
    for (var p = 0; p < picks.length; p++) ids.push(picks[p]);
    return shuffleIds(ids);
  }

  /* ── 복습 문제 유형 ──────────────────────────────────
     1회(1일차, step 1)  : 「뜻 → 영어」 선택형 ('m2w')
     2회(3일차, step 2)  : 기본 예문 빈칸 ('ex')
     3회(7일차, step 3)  : 두 번째 예문 빈칸 ('ex2')
     4회(14일차, step 4) : 「영어 → 한글 뜻」 4지선다 ('w2m')
     5회(30일차, step 5) : 영영 뜻이 잘못 연결된 단어 찾기 ('en_mismatch')
     새 단어 학습과 0일(오늘 다시)은 기본 예문 빈칸으로 낸다. */
  function isFirstReviewStep(p) {
    return !!p && p.skipped !== true && stepOf(p) === 1;
  }
  /* 2회차(3일차, step 2) — ⚡ 스피드 짝 맞추기 */
  function isSecondReviewStep(p) {
    return !!p && p.skipped !== true && stepOf(p) === 2;
  }
  function isThirdReviewStep(p) {
    return !!p && p.skipped !== true && stepOf(p) === 3;
  }
  function isFourthReviewStep(p) {
    return !!p && p.skipped !== true && stepOf(p) === 4;
  }
  function isFifthReviewStep(p) {
    return !!p && p.skipped !== true && stepOf(p) === 5;
  }

  /* 이 단어를 지금 어떤 유형으로 낼지:
     'm2w'(뜻 → 영어) · 'match'(2회차 · 스피드 짝 맞추기) · 'ex2'(두 번째 예문 빈칸) ·
     'w2m'(영어 → 한글 뜻) · 'en_mismatch'(영영 뜻이 잘못 연결된 단어) · 'ex'(예문 빈칸).
     예문·뜻·영영 뜻이 없는 내 단어는 기존 예문 빈칸으로 안전하게 나간다. */
  function questionModeFor(id) {
    var w = WORD_MAP[id];
    if (!w) return 'ex';
    if (isFirstReviewStep(progress[id]) && exampleHasWord(w)) return 'm2w';
    if (isSecondReviewStep(progress[id]) && w.word && String(w.meaning || '')) return 'match';
    if (isThirdReviewStep(progress[id]) && secondExample(w)) return 'ex2';
    if (isFourthReviewStep(progress[id]) && String(w.meaning || '')) return 'w2m';
    if (isFifthReviewStep(progress[id]) && englishDefinition(w)) return 'en_mismatch';
    return 'ex';
  }
  function modesFor(ids) {
    var out = [];
    for (var i = 0; i < ids.length; i++) out.push(questionModeFor(ids[i]));
    return out;
  }
  /* 세션에 적힌 유형을 읽는다. 적힌 값이 없으면(예전 세션) 지금 기록으로 정한다. */
  function modeAt(s, i) {
    if (!s || !s.recallQueue) return 'ex';
    var modes = s.recallModes;
    if (Object.prototype.toString.call(modes) === '[object Array]' && typeof modes[i] === 'string') {
      if (modes[i] === 'm2w') return 'm2w';
      if (modes[i] === 'ex2') return 'ex2';
      if (modes[i] === 'w2m') return 'w2m';
      if (modes[i] === 'en_mismatch') return 'en_mismatch';
      if (modes[i] === 'match') return 'match';
      return 'ex';
    }
    return questionModeFor(s.recallQueue[i]);
  }
  /* 오답 복습 노트에서 그 단어에 실제로 냈던 문장 */
  function sentenceForWrongNote(w) {
    var mode = 'ex';
    if (w && session && Object.prototype.toString.call(session.recallQueue) === '[object Array]') {
      for (var i = 0; i < session.recallQueue.length; i++) {
        if (session.recallQueue[i] === w.id) { mode = modeAt(session, i); break; }
      }
    }
    return sentenceOf(w, mode);
  }

  /* 뜻 → 영어 보기 3개: 같은 품사 · 비슷한 레벨의 다른 단어.
     정답 단어와 뜻이 겹치는 단어(동의어·같은 뜻)는 정답이 둘이 되므로 뺀다. */
  function wordOptionsFor(w) {
    var used = {};
    used[ltMeaningKey(w.meaning)] = 1;
    var buckets = [[], [], [], []];
    for (var i = 0; i < WORDS.length; i++) {
      var d = WORDS[i];
      if (!d || d.id === w.id || d.word === w.word) continue;
      if (w.synonyms.indexOf(d.word) >= 0 || d.synonyms.indexOf(w.word) >= 0) continue;
      var mk = ltMeaningKey(d.meaning);
      if (!mk || used[mk]) continue;
      var gap = levelGap(d, w);
      var score = samePos(d, w) ? (gap <= 1 ? 0 : 1) : (gap <= 1 ? 2 : 3);
      buckets[score].push(d.id);
    }
    var picks = [];
    for (var b = 0; b < buckets.length && picks.length < 3; b++) {
      shuffleIds(buckets[b]);
      for (var k = 0; k < buckets[b].length && picks.length < 3; k++) {
        var cid = buckets[b][k];
        var cw = WORD_MAP[cid];
        if (!cw) continue;
        var ck = ltMeaningKey(cw.meaning);
        if (!ck || used[ck]) continue;      /* 앞서 고른 보기와 뜻이 겹치면 건너뛴다 */
        used[ck] = 1;
        picks.push(cid);
      }
    }
    var ids = [w.id];
    for (var p = 0; p < picks.length; p++) ids.push(picks[p]);
    return shuffleIds(ids);
  }

  /* 5회(30일차) 복습 — 영영 뜻이 잘못 연결된 단어 찾기 보기.
     보기 4개는 「단어 + 그 단어의 영영 뜻」 짝이고, 그중 3개는 자기 자신의 올바른 뜻,
     출제 대상 단어 자리에만 보기에 없는 다른 단어의 뜻이 붙는다.
     (그 다른 단어를 보기에 또 넣으면 같은 뜻이 두 번 보여 정답이 티나므로 넣지 않는다.)
     · 오답 3개는 같은 품사 · 비슷한 레벨을 앞세우고, 뜻풀이가 서로 겹치지 않게 고른다.
     · 붙일 뜻풀이는 정답 단어의 뜻과 같지 않고, 정답 단어를 가리키지도 않아야 한다.
     만들 수 없으면 null을 주고, 문제는 예문 빈칸으로 안전하게 폴백한다. */
  function enMismatchOptionsFor(w) {
    var targetDef = englishDefinition(w);
    if (!targetDef) return null;
    var used = {};
    used[ltMeaningKey(w.meaning)] = 1;
    var buckets = [[], [], [], []];
    for (var i = 0; i < WORDS.length; i++) {
      var d = WORDS[i];
      if (!d || d.id === w.id || d.word === w.word) continue;
      if (w.synonyms.indexOf(d.word) >= 0 || d.synonyms.indexOf(w.word) >= 0) continue;
      var mk = ltMeaningKey(d.meaning);
      if (!mk || used[mk]) continue;
      var def = englishDefinition(d);
      if (!def || def === targetDef) continue;
      var gap = levelGap(d, w);
      var score = samePos(d, w) ? (gap <= 1 ? 0 : 1) : (gap <= 1 ? 2 : 3);
      buckets[score].push(d.id);
    }
    var picks = [];
    var defs = {};
    defs[targetDef] = 1;
    for (var b = 0; b < buckets.length && picks.length < 3; b++) {
      shuffleIds(buckets[b]);
      for (var k = 0; k < buckets[b].length && picks.length < 3; k++) {
        var cid = buckets[b][k];
        var cw = WORD_MAP[cid];
        if (!cw) continue;
        var ck = ltMeaningKey(cw.meaning);
        if (!ck || used[ck]) continue;
        var cdef = englishDefinition(cw);
        if (!cdef || defs[cdef]) continue;      /* 앞서 고른 보기와 뜻풀이가 겹치면 건너뛴다 */
        used[ck] = 1;
        defs[cdef] = 1;
        picks.push(cid);
      }
    }
    if (picks.length < 3) return null;
    /* 정답 자리에 붙일 뜻: 보기에 없는 다른 단어의 뜻풀이. */
    var pair = '';
    var pairDef = '';
    var order = [];
    for (var p2 = 0; p2 < buckets.length; p2++) {
      for (var q2 = 0; q2 < buckets[p2].length; q2++) order.push(buckets[p2][q2]);
    }
    for (var r = 0; r < order.length; r++) {
      var pid = order[r];
      if (picks.indexOf(pid) >= 0) continue;      /* 보기에 이미 있는 단어는 피한다 */
      var pw = WORD_MAP[pid];
      if (!pw) continue;
      if (ltMeaningKey(pw.meaning) === ltMeaningKey(w.meaning)) continue;
      var pd = englishDefinition(pw);
      if (!pd || pd === targetDef || defs[pd]) continue;
      if (wordFormRegex(w.word).test(pd)) continue;   /* 그 뜻이 정답 단어를 그대로 담으면 헷갈린다 */
      pair = pid;
      pairDef = pd;
      break;
    }
    if (!pair) return null;
    var ids = [w.id];
    for (var q = 0; q < picks.length; q++) ids.push(picks[q]);
    return { ids: shuffleIds(ids), pair: pair, pairDef: pairDef };
  }

  function recallHTML() {
    var id = session.recallQueue[session.recallIndex];
    var w = WORD_MAP[id];
    if (!w) return '<div class="empty"><p>단어를 찾지 못했어요.</p><span>학습을 다시 시작해 주세요.</span></div>';
    var total = session.recallQueue.length;
    var round = session.recallRounds[session.recallIndex] || 0;
    var isRetest = round > 0;
    var attempt = attemptNo(round);
    var attemptTag = attemptTagOf(round);
    var finalAttempt = attempt >= MAX_ATTEMPTS;
    var retestLeft = retestLeftIn(session.recallIndex);
    if (session.checked && !session.picked) { session.checked = false; session.result = null; }
    var checked = !!session.checked;
    var wrong = (session.result === 'wrong');
    /* 이 문제에 쓸 문장 — 3회(7일차) 복습은 두 번째 예문, 나머지는 기본 예문. */
    var mode = modeAt(session, session.recallIndex);
    /* ⚡ 2회차(3일차) 복습은 4쌍 스피드 짝 맞추기로 낸다.
       짝을 이룰 단어가 하나뿐이면(재시험 마지막 등) 아래 4지선다로 안전하게 낸다. */
    if (mode === 'match') {
      if (matchGroupAt(session.recallIndex).length >= 2) return matchScreenHTML();
      mode = 'ex';
    }
    var sent = sentenceOf(w, mode);
    /* 예문이 없거나 예문에 단어가 없는 내 단어는 「뜻 맞추기」 문제로 낸다. */
    var meaningQuiz = !sent.en || !exampleHasWord(w, sent.en);
    /* 1회(1일차) 복습 단어는 뜻을 보여 주고 영어 단어를 고르게 한다. */
    var m2w = !meaningQuiz && mode === 'm2w';
    /* 3회(7일차) 복습은 또 다른 예문으로 빈칸 문제를 낸다. */
    var ex2Mode = !meaningQuiz && mode === 'ex2';
    /* 4회(14일차) 복습은 영어 단어를 보여 주고 올바른 한글 뜻을 고르게 한다. */
    var w2m = !meaningQuiz && mode === 'w2m' && !!String(w.meaning || '');
    /* 5회(30일차) 복습은 영영 뜻이 잘못 연결된 영단어를 찾는다. */
    var enMis = !meaningQuiz && mode === 'en_mismatch' && !!englishDefinition(w);
    var opts = session.options;
    var pairId = session.enPair || '';
    /* 보기 유형이 바뀌었거나(예전 세션·폴백) 보기가 모자라면 새로 만든다. */
    var style = enMis ? 'en_mismatch' : (w2m ? 'w2m' : (m2w ? 'm2w' : (meaningQuiz ? 'meaning' : (ex2Mode ? 'ex2' : 'ex'))));
    var stale = (Object.prototype.toString.call(opts) !== '[object Array]' || opts.length < 4 || session.optStyle !== style);
    if (stale) {
      pairId = '';
      if (enMis) {
        var built = enMismatchOptionsFor(w);
        if (built) { opts = built.ids; pairId = built.pair; }
        else { enMis = false; style = 'ex'; }      /* 데이터가 모자라면 예문 빈칸으로 안전하게 폴백 */
      }
      if (!enMis) {
        opts = meaningQuiz ? meaningOptionsFor(w)
          : (m2w ? wordOptionsFor(w)
            : (w2m ? meaningOptionsFor(w) : optionsFor(w, sent.en)));
      }
      session.options = opts;
      session.enPair = pairId;
      session.optStyle = style;
      saveSession();
    }

    var sub = (session.recallIndex + 1) + ' / ' + total + ' · ';
    var modeTag = m2w ? ' · 뜻 → 영어' : (ex2Mode ? ' · 새 예문' : (w2m ? ' · 영어 → 뜻' : (enMis ? ' · 영영 뜻 찾기' : '')));
    sub += isRetest
      ? (attemptTag + ' · 남은 재시험 ' + retestLeft + '개' + modeTag)
      : (m2w ? '뜻을 보고 올바른 영어 단어를 고르세요'
        : (w2m ? '단어를 보고 올바른 한글 뜻을 고르세요'
          : (enMis ? '영영 뜻이 잘못 연결된 영단어를 고르세요'
            : (meaningQuiz ? '뜻으로 알맞은 것을 고르세요'
              : (ex2Mode ? '새 예문의 빈칸에 들어갈 단어를 고르세요' : '빈칸에 들어갈 단어를 고르세요')))));

    var html = '';
    html += '<div class="view-head"><h1>회상 테스트</h1><p class="sub">' + sub + '</p></div>';
    html += autoChipHTML();
    html += rpgArenaHTML();
    html += ttBarHTML();
    if (isRetest) {
      html += '<div class="retest-banner"><b>' + attemptTag + '</b>' +
        (finalAttempt
          ? '마지막 시험이에요. 이번에도 틀리면 1일차 복습으로 넘어가요.'
          : (w2m ? '방금 틀린 단어예요. 이번엔 뜻에 맞는 한글 뜻을 골라 볼까요?'
            : (enMis ? '방금 틀린 단어예요. 단어와 영영 뜻을 다시 짝지어 볼까요?'
              : (m2w ? '방금 틀린 단어예요. 이번엔 뜻에 맞는 영어 단어를 골라 볼까요?'
                : (ex2Mode ? '방금 틀린 단어예요. 같은 새 예문으로 한 번 더 볼까요?'
                  : '방금 틀린 단어예요. 이번엔 빈칸에 맞는 보기를 골라 볼까요?'))))) +
        '<span>남은 재시험 ' + retestLeft + '개</span></div>';
    }
    html += '<section class="card learn-card quiz' + (checked ? ' skippable' : '') + '"' +
      (checked ? ' data-action="skip-wait"' : '') + '>' +
      '<div class="learn-top"><span class="badges">' + SVG_HEART +
      (isRetest ? '<span class="badge retest">' + attemptTag + '</span>' : '') +
      (m2w ? '<span class="badge rev1">1회 복습</span>' : '') +
      (ex2Mode ? '<span class="badge rev3">3회 복습 · 새 예문</span>' : '') +
      (w2m ? '<span class="badge rev4">4회 복습 · 뜻 고르기</span>' : '') +
      (enMis ? '<span class="badge rev5">5회 복습 · 영영 뜻 찾기</span>' : '') +
      '<span class="badge">' + w.levelEn + '</span>' + gradeTag(w.level) + '</span>' +
      '<span class="count">' + (session.recallIndex + 1) + ' / ' + total + '</span></div>' +
      (w2m && !checked
        ? '<div class="quiz-w2m">' +
            (w.pos ? '<span class="pos-badge">' + esc(w.pos) + '</span>' : '') +
          '</div>' +
          '<div class="hw-row"><div class="headword">' + sylWordHTML(w.word) + '</div>' +
            speakBtn(w.word, '단어 듣기') + '</div>' +
          (w.phonetic ? '<div class="phon">/' + esc(w.phonetic) + '/</div>' : '') +
          '<p class="quiz-ko">이 단어의 뜻으로 알맞은 것을 고르세요</p>'
        : (enMis && !checked
          ? '<p class="quiz-ask">영영 뜻이 잘못 연결된 <b>영단어</b>를 고르세요</p>' +
            '<p class="quiz-ko">보기 4개 중 3개는 단어와 뜻이 맞고, 1개만 뜻이 다른 단어의 것이에요.</p>'
          : (m2w && !checked
            ? '<div class="quiz-mean">' +
                (w.pos ? '<span class="pos-badge">' + esc(w.pos) + '</span>' : '') +
                '<p class="mean-text">' + esc(w.meaning) + '</p>' +
              '</div>' +
              '<p class="quiz-ko">이 뜻을 가진 영어 단어를 고르세요</p>'
            : '<p class="quiz-sentence' + (meaningQuiz ? ' mq' : '') + '"' + (meaningQuiz ? '' : ' id="rd-quiz"') + '>' +
                (meaningQuiz ? '<b class="mq-word">' + esc(w.word) + '</b>' : blankSentenceHTML(w, checked, sent.en)) + '</p>' +
              '<p class="quiz-ko">' + (meaningQuiz ? '이 단어의 뜻으로 알맞은 것을 고르세요' : esc(sent.ko)) + '</p>'))) +
      '<div class="opts">';

    for (var i = 0; i < opts.length; i++) {
      var ow = WORD_MAP[opts[i]];
      if (!ow) continue;
      var cls = 'opt';
      var mark = '';
      if (checked) {
        if (opts[i] === id) { cls += ' correct'; mark = '<span class="opt-mark" aria-hidden="true">✓</span>'; }
        else if (opts[i] === session.picked) { cls += ' wrong'; mark = '<span class="opt-mark" aria-hidden="true">✕</span>'; }
        else { cls += ' dim'; }
      }
      var key = '<span class="opt-key" aria-hidden="true">' + String.fromCharCode(65 + i) + '</span>';
      if (enMis) {
        /* 보기 = 단어 + 그 단어의 영영 뜻. 출제 대상 단어 자리에만 다른 단어의 뜻을 붙인다. */
        var defText = (opts[i] === id && WORD_MAP[pairId]) ? englishDefinition(WORD_MAP[pairId]) : englishDefinition(ow);
        cls += ' opt-pair';
        html += '<' + (checked ? 'div' : 'button') + ' class="' + cls + '"' +
          (checked ? '' : ' data-action="pick-option" data-opt="' + i + '"') + '>' + key +
          '<span class="opt-pair-body"><span class="opt-word">' + esc(ow.word) + '</span>' +
          '<span class="opt-def">' + esc(defText) + '</span></span>' + mark +
          '</' + (checked ? 'div' : 'button') + '>';
      } else {
        html += '<' + (checked ? 'div' : 'button') + ' class="' + cls + '"' +
          (checked ? '' : ' data-action="pick-option" data-opt="' + i + '"') + '>' + key +
          '<span class="opt-word">' + esc((meaningQuiz || w2m) ? ow.meaning : ow.word) + '</span>' + mark +
          '</' + (checked ? 'div' : 'button') + '>';
      }
    }
    html += '</div>';

    if (checked) {
      var nextLabel = session.lastLabel || '';
      var targetDef = englishDefinition(w);
      var pairWord = (enMis && WORD_MAP[pairId]) ? WORD_MAP[pairId] : null;
      if (wrong) {
        var why;
        if (finalAttempt) {
          why = ' — 3회 오답, 1일차 복습으로 넘겨 내일 다시 시험 쳐요.';
        } else if (isRetest) {
          why = ' — 오늘 복습에 저장했어요. 마지막 시험 ' + MAX_ATTEMPTS + '/' + MAX_ATTEMPTS + '에서 한 번 더 물어볼게요.';
        } else {
          why = ' — 오늘 복습에 저장했어요. ' + attemptTagOf(round + 1) + '에서 다시 물어볼게요.';
        }
        html += '<div class="fb bad"><span aria-hidden="true">✕</span>' +
          '<span>정답은 <b class="fb-word">' + esc(w.word) + '</b> · ' + esc(w.meaning) + why + '</span></div>';
        if (enMis && targetDef) {
          html += '<p class="fb-def">' + (pairWord ? '보기에 붙은 뜻은 <b>' + esc(pairWord.word) + '</b>의 것이에요. ' : '') +
            '<b>' + esc(w.word) + '</b>의 영영 뜻 · “' + esc(targetDef) + '”</p>';
        }
      } else {
        html += '<div class="fb ok"><span aria-hidden="true">✓</span>' +
          '<span>' + (enMis
            ? '정답 · <b class="fb-word">' + esc(w.word) + '</b> <span class="fb-mean">' + esc(w.meaning) + '</span>'
            : (m2w
              ? '정답 · <b class="fb-word">' + esc(w.word) + '</b> <span class="fb-mean">' + esc(w.meaning) + '</span>'
              : '정답 · <b>' + esc(w.meaning) + '</b>')) +
          (nextLabel ? ' · 다음 복습 ' + esc(nextLabel) : '') + '</span></div>';
        if (enMis && targetDef) {
          html += '<p class="fb-def"><b>' + esc(w.word) + '</b>의 영영 뜻 · “' + esc(targetDef) + '”</p>';
        }
      }
      /* 완성된 예문을 다시 들으며 밑줄 따라 읽기 */
      if (!meaningQuiz && sent.en) {
        html += '<div class="fb-read">' + speakBtn(sent.en, '예문 듣기', 'read-btn', 'rd-quiz') +
          '<span class="fb-read-tip">읽는 단어에 밑줄이 그어져요</span></div>';
      }
      /* 정답이 공개된 화면에서 목표 예문을 한 번 읽어 본다(단계명을 붙여 기록). */
      html += speakCtaHTML(session.lastStage || 'first', w, (sent && sent.en) ? sent.en : (w.example || w.word), true);
      html += '<div class="auto-track ' + (wrong ? 'bad' : 'ok') + '">' +
        '<i style="animation-duration:' + (wrong ? AUTO_WRONG : AUTO_MIN_CORRECT) + 'ms"></i></div>' +
        '<p class="auto-hint">이어서 다음 문제로 넘어가요 · 화면을 탭하면 바로</p>';
    }

    html += '</section>';

    return html;
  }


  function doneHTML() {
    var graded = session.graded || 0;
    var correct = session.correct || 0;
    var skippedNow = session.skippedCount || 0;
    if (!graded && skippedNow && (!session.queue || session.queue.length === 0)) return skippedAllHTML(skippedNow);
    var rate = graded ? Math.round(correct / graded * 100) : 0;
    var due = dueWords().length;
    var retests = session.retestAttempts || 0;
    var wordCount = countKeys(session.seen || {});
    if (!wordCount) wordCount = graded;
    var moved = nextStageWords();
    var wrongList = wrongWords();
    var goal = goalState();
    var stackHTML = goal.reached
      ? '<div style="margin-top:12px">' + extraPicksHTML('done') + '</div>'
      : '<div class="stack"' + (wrongList.length ? ' style="margin-top:12px"' : '') + '>' +
        (due ? '<button class="btn ghost" data-action="start-review">복습 이어서 하기 · ' + due + '개</button>' : '') +
        '<button class="btn primary" data-action="finish-session">홈으로</button>' +
        '</div>';
    var html = '';
    html += '<div class="view-head"><h1>학습 완료</h1><p class="sub">오늘의 기록에 저장했어요</p></div>';
    html += '<section class="card done">' +
      '<div class="done-mascot">' + MASCOT_ART +
        '<span class="hs a">' + SVG_SPARK + '</span>' +
        '<span class="hs b">' + SVG_SPARK + '</span>' +
      '</div>' +
      '<p class="done-cheer">' + SVG_HEART + '실버 하트가 축하해요' + SVG_SPARK + '</p>' +
      '<div class="done-big">' + wordCount + '</div>' +
      '<p class="done-sub">총 ' + wordCount + '개 완료' +
      (moved.length
        ? ' · <b class="done-next">' + moved.length + '개는 1일차 복습으로 넘겼어요</b>'
        : (retests ? ' · <b class="done-retest">재시험 ' + retests + '회 거쳐 전부 통과!</b>' : '')) +
      '</p>' +
      '<div class="stat-grid">' +
      '<div class="stat"><b>' + rate + '%</b><span>이번 세션 정확도</span></div>' +
      '<div class="stat"><b>' + due + '</b><span>남은 복습</span></div>' +
      '<div class="stat"><b>' + goal.done + '</b><span>오늘 신규' + (goal.extra ? ' (+' + goal.extra + ' 추가)' : '') + '</span></div>' +
      '</div>' +
      rpgDoneHTML() +
      masterFlashBannerHTML() +
      (moved.length ? movedWordsHTML(moved) : '') +
      (moved.length
        ? '<p class="grade-note" style="margin-top:14px;">세 번까지 틀린 단어는 더 묻지 않고 1일차 복습으로 넘겼어요. 내일 다시 시험 쳐요.</p>'
        : (retests ? '<p class="grade-note" style="margin-top:14px;">틀린 단어는 오늘 복습에 넣고 세션 안에서 다시 시험 쳤어요.</p>' : '')) +
      (graded && !wrongList.length ? wrongCleanHTML() : '') +
      (wrongList.length ? '' : stackHTML) +
      '</section>' +
      speakListHTML(speakSessionIds()) +
      wrongReviewHTML() +
      (wrongList.length ? stackHTML : '');
    return html;
  }

  /* 세션의 새 단어를 전부 「아는 단어」로 건너뛰어 시험 볼 단어가 하나도 남지 않았을 때 */
  function skippedAllHTML(skipped) {
    var due = dueWords().length;
    var left = newCandidates().length;
    var goal = goalState();
    return '<div class="view-head"><h1>학습 마치기</h1><p class="sub">아는 단어 ' + skipped + '개를 건너뛰었어요</p></div>' +
      '<section class="card done">' +
      '<div class="done-mascot">' + MASCOT_ART +
        '<span class="hs a">' + SVG_SPARK + '</span>' +
        '<span class="hs b">' + SVG_SPARK + '</span>' +
      '</div>' +
      '<p class="done-cheer">' + SVG_HEART + '실버 하트가 응원해요' + SVG_SPARK + '</p>' +
      '<p class="done-sub">' +
        (left
          ? '새 단어 학습을 다시 시작하면 모르는 단어로 다시 채워져요.'
          : '이 레벨에서 남은 새 단어가 없어요. 다른 레벨을 골라 보세요.') +
      '</p>' +
      '<p class="grade-note" style="margin-top:12px;">건너뛴 단어는 <b>단어장 › 건너뜀</b>에서 되돌릴 수 있어요.</p>' +
      (goal.reached ? '<div style="margin-top:12px">' + extraPicksHTML('done') + '</div>' : '') +
      (goal.reached ? '' : '<div class="stack">' +
        (left ? '<button class="btn ghost" data-action="start-new">새 단어 학습 다시 시작</button>' : '') +
        (due ? '<button class="btn ghost" data-action="start-review">복습 이어서 하기 · ' + due + '개</button>' : '') +
        '<button class="btn primary" data-action="finish-session">홈으로</button>' +
        '</div>') +
      '</section>';
  }

  /* 3회 오답으로 1일차 복습에 넘긴 단어들 */
  function nextStageWords() {
    var out = [];
    if (!session || Object.prototype.toString.call(session.nextStageIds) !== '[object Array]') return out;
    for (var i = 0; i < session.nextStageIds.length; i++) {
      var w = WORD_MAP[session.nextStageIds[i]];
      if (w) out.push(w);
    }
    return out;
  }

  function movedWordsHTML(words) {
    var chips = '';
    for (var i = 0; i < words.length; i++) {
      chips += '<span class="done-chip"><b>' + esc(words[i].word) + '</b>' + esc(words[i].meaning) + '</span>';
    }
    return '<div class="done-moved">' +
      '<p class="done-moved-label">1일차 복습으로 넘긴 단어</p>' +
      '<div class="done-chips">' + chips + '</div>' +
      '<p class="done-moved-note">내일 다시 만나요.</p></div>';
  }

  /* ═══════════════ 7-c. 오답 복습 노트 (테스트 직후) ═══════════════ */

  var wrongOpen = {};                        /* 예문을 펼친 오답 단어 id */
  var wrongPlay = { on: false, queue: [] };  /* 전체 오답 연속 듣기 */

  /* 이번 시험에서 한 번이라도 틀린 단어 id를 순서대로, 중복 없이 남긴다.
     재시험에서 맞혀 통과해도 테스트 직후 한 번 더 짚고 넘어갈 수 있게 한다. */
  function addWrongId(id) {
    if (!session || !id) return;
    if (Object.prototype.toString.call(session.wrongIds) !== '[object Array]') session.wrongIds = [];
    if (session.wrongIds.indexOf(id) < 0) session.wrongIds.push(id);
  }

  function wrongWords() {
    var out = [];
    if (!session || Object.prototype.toString.call(session.wrongIds) !== '[object Array]') return out;
    for (var i = 0; i < session.wrongIds.length; i++) {
      var w = WORD_MAP[session.wrongIds[i]];
      if (w) out.push(w);
    }
    return out;
  }

  function resetWrongReview() {
    wrongOpen = {};
    stopWrongPlay();
  }

  function stopWrongPlay() {
    wrongPlay.on = false;
    wrongPlay.queue = [];
  }

  function toggleWrongEx(id) {
    if (!WORD_MAP[id]) return;
    wrongOpen[id] = !wrongOpen[id];
    renderLearn();
  }

  /* 단어 → 예문 순서로 끊지 않고 이어 읽는다. 한 발화가 끝나면 다음 것으로 넘어간다. */
  function wrongPlayNext() {
    if (!wrongPlay.on) return;
    if (!wrongPlay.queue.length) {
      stopWrongPlay();
      renderLearn();
      toast('오답 단어를 끝까지 들었어요.');
      return;
    }
    var item = wrongPlay.queue.shift();
    var text = (item && item.text) ? item.text : item;
    var track = (item && item.track) ? item.track : '';
    speakEnglish(text, null, '연속 듣기', track);
    /* 재생이 시작된 경우에만 다음 발화를 이어 붙인다. */
    speechEndHook = speechState ? wrongPlayNext : null;
  }

  function toggleWrongPlay() {
    if (wrongPlay.on) {
      stopWrongPlay();
      stopSpeech();
      renderLearn();
      toast('연속 듣기를 멈췄어요.');
      return;
    }
    var words = wrongWords();
    if (!words.length) return;
    if (!speechSupported()) { toast('이 기기에서는 음성 재생을 지원하지 않아요'); return; }
    wrongPlay.on = true;
    wrongPlay.queue = [];
    for (var i = 0; i < words.length; i++) {
      wrongPlay.queue.push({ text: words[i].word, track: '' });
      var ws = sentenceForWrongNote(words[i]);
      if (ws.en) wrongPlay.queue.push({ text: ws.en, track: 'rd-w-' + words[i].id });
    }
    renderLearn();
    wrongPlayNext();
  }

  function wrongRowHTML(w, movedIds) {
    var open = !!wrongOpen[w.id];
    var wsent = sentenceForWrongNote(w);
    var badge = (movedIds.indexOf(w.id) >= 0)
      ? '<span class="wr-badge next">1일차 복습</span>'
      : '<span class="wr-badge">오늘 복습</span>';
    var phon = w.phonetic ? '/' + esc(w.phonetic) + '/' : '';
    var pos = esc(w.pos || '');
    var html = '<div class="wr-row">' +
      '<button class="wr-main" data-word="' + w.id + '">' +
        '<span class="wr-top"><span class="wr-word">' + esc(w.word) + '</span>' + badge + '</span>' +
        (phon || pos ? '<span class="wr-phon">' + phon + (phon && pos ? ' · ' : '') + pos + '</span>' : '') +
        '<span class="wr-mean">' + esc(w.meaning) + '</span>' +
      '</button>' +
      '<div class="wr-acts">' + speakBtn(w.word, '발음') +
        (wsent.en ? '<button class="wr-ex-btn" data-action="toggle-wrong-ex" data-word="' + w.id + '">' +
          (open ? '예문 닫기' : '예문 보기') + '</button>' : '') +
      '</div>';
    if (wsent.en && open) {
      var hit = exampleHitRange(w, wsent.en);
      html += '<div class="wr-ex">' +
        '<p class="wr-ex-en" id="rd-w-' + esc(w.id) + '">' +
          readSentenceHTML(wsent.en, hit ? hit.s : -1, hit ? hit.e : -1, 'rd-hit') + '</p>' +
        speakBtn(wsent.en, '예문 듣기', '', 'rd-w-' + esc(w.id)) +
        (wsent.ko ? '<p class="ko">' + esc(wsent.ko) + '</p>' : '') +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  function wrongReviewHTML() {
    var words = wrongWords();
    if (!words.length) return '';
    if (!isPro()) return lockedWrongReviewHTML(words);
    var movedIds = Object.prototype.toString.call(session.nextStageIds) === '[object Array]' ? session.nextStageIds : [];
    var rows = '';
    for (var i = 0; i < words.length; i++) rows += wrongRowHTML(words[i], movedIds);
    return '<section class="wrong-review" aria-label="이번에 틀린 단어 복습">' +
      '<span class="wr-kicker">RIRI CHECK</span>' +
      '<span class="wr-title">이번에 틀린 단어 <b>' + words.length + '</b>개 · 바로 복습하기</span>' +
      '<p class="wr-note">뜻과 발음을 한 번 더 듣고, 예문으로 쓰임을 확인해 보세요.</p>' +
      '<button class="wr-play' + (wrongPlay.on ? ' on' : '') + '" data-action="listen-wrongs" aria-pressed="' +
        (wrongPlay.on ? 'true' : 'false') + '">' + SVG_SOUND +
        (wrongPlay.on ? '오답 단어 듣는 중… · 멈추기' : '전체 오답 연속 듣기') + '</button>' +
      '<div class="wr-list">' + rows + '</div>' +
      '<p class="wr-foot">단어를 탭하면 상세 정보가 열려요. 학습 기록은 그대로예요.</p>' +
      '</section>';
  }

  function wrongCleanHTML() {
    return '<div class="wr-clean"><i aria-hidden="true">✓</i><span>이번 테스트는 오답 없이 모두 맞혔어요!</span></div>';
  }

  /* ── 즉시 채점 ─────────────────────────────── */

  function pickOption(idx) {
    if (!session || session.phase !== 'recall' || session.checked) return;
    /* 이전 문제의 자동 전환 타이머가 남아 있으면 먼저 정리한다. */
    cancelAutoNext();
    /* ⚡ 남은 시간으로 FAST 보너스를 판정하고 시계를 멈춘다. */
    ttOnPick();
    var id = session.recallQueue[session.recallIndex];
    var opts = session.options || [];
    var picked = opts[idx];
    if (!picked || !WORD_MAP[picked]) return;
    session.picked = picked;
    session.checked = true;
    session.result = (picked === id) ? 'correct' : 'wrong';
    if (session.result === 'wrong') {
      /* 오답은 고르는 즉시 오늘 복습(0일)으로 저장하고 세션 마지막 재시험 큐에 넣는다. */
      applyGrade('again', true);
      return;
    }
    /* 정답은 「좋음(Good)」으로 자동 저장하고 0→1→3→7→14→30일 다음 단계로 넘긴다. */
    applyGrade('good', true);
  }

  function applyGrade(grade, hold, quiet) {
    if (!session || session.phase !== 'recall') return;
    var id = session.recallQueue[session.recallIndex];
    var round = session.recallRounds[session.recallIndex] || 0;
    var isRetest = round > 0;
    var attempt = attemptNo(round);
    var finalMiss = false;
    var missed = (session.result === 'wrong');
    /* 전투: 정답이면 공격, 오답이면 반격. 학습 저장 로직은 그대로 둔다. */
    rpgOnAnswer(missed);
    var prev = progress[id] || null;
    /* 이번 시험이 몇 일차 복습인지 — 말하기 기록의 단계명이 된다. */
    session.lastStage = speakStageOfStep(prev ? stepOf(prev) : -1);

    /* 이번 시험에서 한 번이라도 틀린 단어는 재시험에서 맞혀도 오답 노트에 남긴다. */
    if (missed) addWrongId(id);

    /* 3회차(마지막 시험)까지 틀리면 세션에서 더 묻지 않고 다음 복습 단계인 1일차로 넘긴다. */
    finalMiss = missed && attempt >= MAX_ATTEMPTS;

    /* 오답은 기억 정도와 상관없이 오늘 복습(0일) 단계로 바로 저장하고,
       재시험에서 맞히면 고른 평가대로 (최대 1일차까지) 다시 잡는다. */
    var s = missed
      ? (finalMiss ? nextStageSchedule(prev) : nextSchedule(prev, 'again'))
      : scheduleFor(prev, grade, isRetest);
    var t = todayKey();

    session.lastLabel = s.label;
    var entry = {
      step: s.step,
      repetitions: s.repetitions,
      intervalDays: s.intervalDays,
      easeFactor: s.easeFactor,
      nextReviewDate: s.nextReviewDate,
      stage: s.stage,
      lastResult: missed ? 'again' : grade,
      lastReviewed: t,
      firstLearned: (prev && prev.firstLearned) ? prev.firstLearned : t,
      totalReviews: ((prev && typeof prev.totalReviews === 'number') ? prev.totalReviews : 0) + 1,
      successCount: ((prev && typeof prev.successCount === 'number') ? prev.successCount : 0) + ((!missed && (grade === 'good' || grade === 'easy')) ? 1 : 0)
    };
    progress[id] = entry;
    STORE.set('rv_p_' + id, entry);

    var d = daily(t);
    if (!prev) {
      if (d.newIds.indexOf(id) < 0) d.newIds.push(id);
    } else {
      d.reviews = (d.reviews || 0) + 1;
      /* 이번에 마친 회차(1·3·7·14·30일 중 어느 단계였는지)를 하루 기록에 남긴다.
         달력이 그날 「1회차 복습 4개」를 ✓로 바꾸는 근거다. */
      var rvRound = stepOf(prev);
      if (rvRound >= 1 && rvRound <= 5) {
        if (!d.reviewStepIds || typeof d.reviewStepIds !== 'object') d.reviewStepIds = {};
        var rvIds = d.reviewStepIds[rvRound];
        if (Object.prototype.toString.call(rvIds) !== '[object Array]') rvIds = d.reviewStepIds[rvRound] = [];
        if (rvIds.indexOf(id) < 0) rvIds.push(id);
        if (!d.reviewSteps || typeof d.reviewSteps !== 'object') d.reviewSteps = {};
        d.reviewSteps[rvRound] = rvIds.length;
      }
    }
    d.grades = (d.grades || 0) + 1;
    if (!missed && (grade === 'good' || grade === 'easy')) d.success = (d.success || 0) + 1;
    saveDaily(t);

    /* 저장 직후 30일 마스터 레벨을 반영한다. (부팅 시에는 저장하지 않는다) */
    syncMasterLevel(true);

    if (!session.seen || typeof session.seen !== 'object') session.seen = {};
    session.seen[id] = 1;
    session.graded = (session.graded || 0) + 1;
    if (!missed && (grade === 'good' || grade === 'easy')) session.correct = (session.correct || 0) + 1;

    /* 재시험 큐 편입: 마지막 시험 전까지의 오답은 큐 뒤로 보내 다시 묻는다.
       3회차 오답은 큐에서 빼고 1일차 복습으로 넘긴다. */
    var requeue = (missed || grade === 'again') && !finalMiss;
    if (requeue) {
      /* 재시험도 같은 유형으로 낸다 — 1회 복습(뜻 → 영어) 단어는 재시험도 뜻 → 영어. */
      var keepMode = modeAt(session, session.recallIndex);
      session.recallQueue.push(id);
      session.recallRounds.push(round + 1);
      if (Object.prototype.toString.call(session.recallModes) !== '[object Array]') session.recallModes = [];
      session.recallModes.push(keepMode);
    }
    if (finalMiss) {
      if (Object.prototype.toString.call(session.nextStageIds) !== '[object Array]') session.nextStageIds = [];
      if (session.nextStageIds.indexOf(id) < 0) session.nextStageIds.push(id);
    }
    session.lastRequeued = !!requeue;
    session.lastFinal = !!finalMiss;
    if (isRetest) session.retestAttempts = (session.retestAttempts || 0) + 1;

    if (hold) {
      /* 저장만 하고 화면은 정답 공개 상태로 둔다. renderLearn이 자동 전환을 건다.
         quiet(짝 맞추기)는 판 전체를 채점한 뒤 한 번만 그린다. */
      session.saved = true;
      saveSession();
      if (!quiet) renderLearn();
      return;
    }
    advanceRecall(grade, isRetest, requeue);
  }

  function advanceRecall(grade, isRetest, requeue) {
    cancelAutoNext();
    if (session && session.rpg) { session.rpg.last = ''; session.rpg.banner = ''; session.rpg.dmg = 0; session.rpg.speed = 0; }
    var passedNow = !!(grade && grade !== 'again');
    var wasFinal = !!session.lastFinal;
    session.lastFinal = false;
    session.lastRequeued = false;
    session.picked = null;
    session.options = null;
    session.enPair = '';
    session.optStyle = '';
    session.result = null;
    session.checked = false;
    session.saved = false;
    session.timeout = false;
    session.ttFast = false;
    session.ttLeftMs = 0;

    if (session.recallIndex + 1 < session.recallQueue.length) {
      session.recallIndex = session.recallIndex + 1;
    } else if (session.kind === 'new' && session.learnIndex + 1 < session.queue.length) {
      session.phase = 'learn';
      session.learnIndex = session.learnIndex + 1;
      session.recallQueue = [];
      session.recallRounds = [];
      session.recallIndex = 0;
      session.notice = '빈칸 회상 테스트를 마쳤어요. 이어서 남은 새 단어를 볼게요.';
    } else {
      /* 홈의 큰 버튼으로 시작한 세션이라면 복습 뒤 바로 새 단어 학습으로 잇는다. */
      if (chainToNewAfterReview()) return;
      session.phase = 'done';
      rpgSessionBonus();
      /* 학원 연동을 켠 학생은 세션을 마칠 때마다 현황을 보낸다(실패해도 학습에는 영향 없음). */
      academySend('session');
    }
    saveSession();
    renderLearn();

    if (wasFinal) {
      toast('3회 오답이에요. 1일차 복습으로 넘겨 내일 다시 시험 쳐요.');
    } else if (isRetest) {
      toast(passedNow ? '재시험 통과! 이 단어는 세션에서 마쳤어요.'
        : (attemptNo(session.recallRounds[session.recallIndex] || 0) >= MAX_ATTEMPTS
          ? '아직이에요. 마지막 시험은 다음에요.'
          : '아직이에요. 마지막 시험에서 한 번 더 물어볼게요.'));
    } else if (requeue) {
      toast('이 단어는 세션 마지막에 다시 물어볼게요.');
    }
  }



  /* ═══════════════ 8. 단어장 ═══════════════ */

  /* 1,000 이상은 6,000처럼 쉼표로 보여 준다. */
  function numTxt(n) {
    var t = String(n), out = '', c = 0;
    for (var i = t.length - 1; i >= 0; i--) {
      out = t.charAt(i) + out;
      c += 1;
      if (c % 3 === 0 && i > 0) out = ',' + out;
    }
    return out;
  }

  function renderList() {
    var html = '';
    var curLv = LEVEL_MAP[settings.selectedLevel] || null;
    var customCount = 0;
    for (var ci = 0; ci < WORDS.length; ci++) { if (WORDS[ci].custom) customCount += 1; }
    html += '<div class="view-head"><h1>단어장</h1><p class="sub">' +
      (isPro() ? numTxt(baseWordCount() - idiomCount()) + '개 단어' + (idiomCount() ? ' + 숙어 ' + numTxt(idiomCount()) + '개' : '') + ' · ' + LEVELS.length + '개 레벨'
               : numTxt(WORDS.length) + '개 체험 단어(' + freeLevelKo() + ') · 전체 ' + numTxt(baseWordCount()) + '단어는 PRO') +
      (customCount ? ' · 내 단어 ' + numTxt(customCount) + '개' : '') +
      (curLv ? '<br>내 단어 레벨 <b>' + curLv.ko + '</b> ' + gradeTag(curLv.key) : '') + '</p></div>';
    html += isPro()
      ? '<button class="btn ghost add-word-btn" data-action="open-add-word">＋ 단어 추가</button>'
      : '<button class="btn ghost add-word-btn locked" data-action="open-pro" data-feature="custom">＋ 단어 추가' +
        '<span class="lock-inline">' + SVG_LOCK + 'PRO</span></button>';
    html += '<div class="search-wrap">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
      '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.2 4.2"/></svg>' +
      '<input id="search-input" class="search-input" type="text" autocomplete="off" spellcheck="false" placeholder="영단어 또는 뜻으로 검색" value="' + esc(listQuery) + '" aria-label="단어 검색">' +
      '</div>';
    html += '<div class="seg">' +
      '<button class="' + (listView === 'schedule' ? 'active' : '') + '" data-action="list-view" data-view="schedule">복습 일자별</button>' +
      '<button class="' + (listView === 'level' ? 'active' : '') + '" data-action="list-view" data-view="level">레벨별</button>' +
      '</div>';
    html += '<div class="chip-scroll">' + levelChips() + '</div>';
    html += covNoteHTML();
    html += '<div class="chip-scroll">' + statusChips() + '</div>';
    var skN = skippedIds().length;
    if (skN) {
      html += '<button class="skip-note" data-status="skipped">' + SVG_HEART +
        ' 건너뛴 단어 <b>' + skN + '</b>개 · 다시 학습하기<i>보기 ›</i></button>';
    }
    html += '<div id="list-results"></div>';
    document.getElementById('view-list').innerHTML = html;

    var si = document.getElementById('search-input');
    if (si) {
      si.addEventListener('input', function () { listQuery = si.value; resetListLimit(); renderResults(); });
    }
    renderResults();
  }

  function renderResults() {
    var box = document.getElementById('list-results');
    if (!box) return;
    var q = listQuery.trim().toLowerCase();
    var arr = [];
    for (var i = 0; i < WORDS.length; i++) {
      var w = WORDS[i];
      if (settings.selectedLevel !== 'all' && w.level !== settings.selectedLevel) continue;
      if (q) {
        if ((w._q || w.word.toLowerCase()).indexOf(q) < 0) continue;
      }
      var p = progress[w.id];
      var isSk = !!(p && p.skipped === true);
      if (listStatus === 'skipped') {
        if (!isSk) continue;
      } else {
        if (isSk) continue;                       /* 건너뛴 단어는 「건너뜀」 필터에서만 보인다 */
        if (listStatus !== 'all' && stageOf(p) !== listStatus) continue;
      }
      arr.push(w);
    }

    /* 내가 추가한 단어는 목록 맨 앞에 모아 둔다. (페이지 나눔에서도 먼저 보이도록) */
    if (arr.length) {
      var mine = [], rest = [];
      for (var ci2 = 0; ci2 < arr.length; ci2++) (arr[ci2].custom ? mine : rest).push(arr[ci2]);
      if (mine.length) arr = mine.concat(rest);
    }

    if (arr.length === 0) {
      box.innerHTML = '<div class="empty"><p>' + (listStatus === 'skipped' ? '건너뛴 단어가 없어요.' : '조건에 맞는 단어가 없어요.') +
        '</p><span>' + (listStatus === 'skipped' ? '새 단어 학습에서 「이미 아는 단어」를 누르면 여기 모여요.' : '검색어나 필터를 바꿔 보세요.') + '</span></div>';
      return;
    }

    if (listStatus === 'skipped') {
      var rows = '';
      var sv = arr.slice(0, listLimit);
      for (var s = 0; s < sv.length; s++) rows += skippedRow(sv[s]);
      box.innerHTML = '<p class="result-count">' + numTxt(arr.length) + '개 단어 · 건너뜀</p>' +
        '<section class="grp-group"><h2><i class="grp-dot" style="background:#B7CFEF"></i>' +
        '건너뛴 단어 <em>이미 아는 단어로 표시</em><span>' + arr.length + '</span></h2>' +
        '<div class="wlist">' + rows + '</div></section>' +
        moreButtonHTML(arr.length, sv.length) +
        '<p class="sheet-note">「다시 학습」을 누르면 새 단어 목록과 복습 큐에 다시 들어와요.</p>';
      return;
    }

    var vis = arr.slice(0, listLimit);
    var html = '<p class="result-count">' + numTxt(arr.length) + '개 단어' +
      (arr.length > vis.length ? ' · ' + numTxt(vis.length) + '개 표시' : '') + '</p>';

    if (listView === 'schedule') {
      for (var g = 0; g < BUCKET_ORDER.length; g++) {
        var bk = BUCKET_ORDER[g];
        var bd = BUCKET_MAP[bk];
        var items = [];
        for (var j = 0; j < vis.length; j++) { if (bucketKeyOf(progress[vis[j].id]) === bk) items.push(vis[j]); }
        if (!items.length) continue;
        html += '<section class="grp-group"><h2><i class="grp-dot" style="background:' + bd.color + '"></i>' +
          bd.label + ' <em>' + bd.desc + '</em><span>' + items.length + '</span></h2><div class="wlist">';
        for (var k = 0; k < items.length; k++) html += wordRow(items[k]);
        html += '</div></section>';
      }
      var fresh = [];
      for (var m = 0; m < vis.length; m++) { if (!progress[vis[m].id]) fresh.push(vis[m]); }
      if (fresh.length) {
        html += '<section class="grp-group"><h2><i class="grp-dot" style="background:#C7D2DF"></i>' +
          '미학습 <em>아직 학습 전</em><span>' + fresh.length + '</span></h2><div class="wlist">';
        for (var n2 = 0; n2 < fresh.length; n2++) html += wordRow(fresh[n2]);
        html += '</div></section>';
      }
    } else {
      for (var l = 0; l < LEVELS.length; l++) {
        var lv = LEVELS[l];
        var litems = [];
        for (var p = 0; p < vis.length; p++) { if (vis[p].level === lv.key) litems.push(vis[p]); }
        if (litems.length === 0) continue;
        html += '<section class="lvl-group"><h2>' + lv.en + ' <em>' + lv.ko + '</em>' + gradeTag(lv.key) + covTag(lv.key) +
          '<span>' + litems.length + '</span></h2><div class="wlist">';
        for (var q2 = 0; q2 < litems.length; q2++) html += wordRow(litems[q2]);
        html += '</div></section>';
      }
    }
    html += moreButtonHTML(arr.length, vis.length);
    box.innerHTML = html;
  }

  /* 「더 보기」 — 남은 단어를 60개씩 더 그린다. */
  function moreButtonHTML(total, shown) {
    if (total <= shown) return '';
    var left = total - shown;
    return '<button class="btn ghost more-btn" data-action="list-more">' +
      '더 보기 (' + numTxt(left) + '개 남음)</button>';
  }

  /* ═══════════════ 8-b. 이미 아는 단어 건너뛰기 ═══════════════ */

  /* 새 단어 학습 화면의 「이미 아는 단어 (건너뛰기)」.
     rv_p_<id>에 skipped:true만 남기고 오늘 신규 20개 카운트에는 넣지 않는다.
     빈 자리는 다음 새 단어로 당겨 와서 진짜 외워야 할 20개를 채울 수 있게 한다. */
  function skipNewWord() {
    if (!session || session.phase !== 'learn') return;
    var id = session.queue[session.learnIndex];
    var w = WORD_MAP[id];
    if (!w) return;
    var prev = progress[id];
    if (prev && prev.skipped !== true) { toast('이미 학습한 단어예요. 학습 기록이 있는 단어는 건너뛸 수 없어요.'); return; }
    /* 같은 인덱스에 다음 단어가 들어오므로 렌더 키만으로는 늦다 — 누르는 즉시 지난 단어 낭독을 끊는다. */
    stopSpeech();
    progress[id] = { skipped: true, skippedAt: todayKey() };
    STORE.set('rv_p_' + id, progress[id]);
    session.skippedCount = (session.skippedCount || 0) + 1;
    session.queue.splice(session.learnIndex, 1);
    var pool = newCandidates();
    for (var i = 0; i < pool.length; i++) {
      if (session.queue.indexOf(pool[i].id) < 0) { session.queue.push(pool[i].id); break; }
    }
    if (session.queue.length === 0) {
      session.phase = 'done';
      saveSession();
      renderLearn();
      renderHome();
      renderList();
      toast('"' + w.word + '"는 이미 아는 단어로 표시했어요. 학습할 새 단어가 더 없어요.');
      return { id: id, skipped: true };
    }
    if (session.learnIndex >= session.queue.length) {
      /* 마지막 단어까지 건너뛰어 더 볼 단어가 없으면, 앞에서 본 모르는 단어로 바로 빈칸 테스트 */
      saveSession();
      startRecall(session.queue.slice());
      renderLearn();
      renderHome();
      renderList();
      toast('"' + w.word + '"는 이미 아는 단어로 표시했어요. 남은 ' + session.recallQueue.length + '개로 빈칸 테스트를 시작해요.');
      return { id: id, skipped: true };
    }
    saveSession();
    renderLearn();
    renderHome();
    renderList();
    toast('"' + w.word + '"는 이미 아는 단어로 표시했어요. 단어장 › 건너뜀에서 되돌릴 수 있어요.');
    return { id: id, skipped: true };
  }

  /* 건너뛴 단어 되돌리기 — 저장된 rv_p_<id>를 지워 새 단어·복습 큐로 돌려놓는다. */
  function restoreSkipped(id) {
    if (!isSkipped(id)) return false;
    var w = WORD_MAP[id];
    STORE.remove('rv_p_' + id);
    delete progress[id];
    renderHome();
    renderList();
    if (activeTab === 'stats') renderStats();
    renderLearn();
    if (sheetMode === 'detail' && w) { openDetail(id); return true; }
    toast((w ? '"' + w.word + '"' : '단어') + '를 다시 학습 목록에 넣었어요.');
    return true;
  }

  /* ═══════════════ 8-c. 나만의 단어 추가 · 삭제 ═══════════════ */

  function levelOptionsHTML(sel) {
    var html = '';
    for (var i = 0; i < LEVELS.length; i++) {
      var l = LEVELS[i];
      html += '<option value="' + l.key + '"' + (sel === l.key ? ' selected' : '') + '>' +
        l.ko + ' · ' + l.grade + (l.cov ? ' · 수능 약 ' + l.cov + '%' : '') + '</option>';
    }
    return html;
  }

  function addWordSheetHTML() {
    var html = '';
    html += '<p class="sheet-sub">내가 만난 단어를 직접 넣어 두면 학습·객관식 테스트·에빙하우스 복습 일정에 그대로 함께해요.</p>';
    html += '<div class="cw-grid">' +
      '<div class="cw-field"><label for="cw-word">영단어 *</label>' +
        '<input id="cw-word" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="예: serendipity"></div>' +
      '<div class="cw-field"><label for="cw-meaning">뜻 *</label>' +
        '<input id="cw-meaning" type="text" autocomplete="off" placeholder="예: 뜻밖의 행운"></div>' +
      '<div class="cw-row">' +
        '<div class="cw-field"><label for="cw-pos">품사 (선택)</label>' +
          '<input id="cw-pos" type="text" autocomplete="off" placeholder="예: 명사"></div>' +
        '<div class="cw-field"><label for="cw-level">레벨</label>' +
          '<select id="cw-level">' + levelOptionsHTML(settings.selectedLevel === 'all' ? 'basic' : settings.selectedLevel) + '</select></div>' +
      '</div>' +
      '<div class="cw-field"><label for="cw-example">예문 (선택)</label>' +
        '<textarea id="cw-example" placeholder="예: Meeting you here was pure serendipity."></textarea></div>' +
      '<div class="cw-field"><label for="cw-example-ko">예문 해석 (선택)</label>' +
        '<input id="cw-example-ko" type="text" placeholder="예: 여기서 너를 만난 건 순수한 행운이었다."></div>' +
      '</div>';
    html += '<div class="stack" style="margin-top:14px;">' +
      '<button class="btn primary" data-action="save-custom-word">단어 추가하기</button>' +
      '</div>';
    html += '<p class="sheet-note">예문을 비워 두어도 괜찮아요. 그때는 「뜻 맞추기」 문제로 출제돼요. 예문에 그 단어가 들어 있으면 빈칸 문제로 나가요.</p>';
    return html;
  }

  function openAddWord() {
    if (!isPro()) { openProSheet('custom'); return; }
    sheetMode = 'addword';
    document.getElementById('sheet-title').textContent = '단어 추가';
    document.getElementById('sheet-body').innerHTML = addWordSheetHTML();
    showSheet();
  }

  function fieldValue(id) {
    var el = document.getElementById(id);
    if (!el) return '';
    var v = (el.value === undefined || el.value === null) ? '' : String(el.value);
    return v.replace(/^\s+|\s+$/g, '');
  }

  function saveCustomWords() {
    var out = [];
    for (var i = 0; i < customWords.length; i++) {
      var c = customWords[i];
      out.push({
        id: c.id, word: c.word, phonetic: c.phonetic || '', pos: c.pos || '', meaning: c.meaning || '',
        synonyms: (c.synonyms || []).slice(0, 4), example: c.example || '', exampleKo: c.exampleKo || '',
        level: c.level, createdAt: c.createdAt || ''
      });
    }
    STORE.set(CUSTOM_KEY, out);
  }

  /* 단어장의 「＋ 단어 추가」 저장: 입력값을 검사해 rv_custom_words에 넣고
     WORDS·WORD_MAP을 다시 만들어 학습·테스트·복습 큐에 바로 통합한다. */
  function saveCustomWord() {
    if (!isPro()) { openProSheet('custom'); return null; }
    var word = fieldValue('cw-word');
    var meaning = fieldValue('cw-meaning');
    var pos = fieldValue('cw-pos');
    var level = fieldValue('cw-level');
    var example = fieldValue('cw-example');
    var exampleKo = fieldValue('cw-example-ko');
    if (!word) { toast('영단어를 입력해 주세요.'); return null; }
    if (!meaning) { toast('뜻을 입력해 주세요.'); return null; }
    if (!/^[A-Za-z][A-Za-z\- ]*$/.test(word)) { toast('영단어는 알파벳으로만 입력해 주세요.'); return null; }
    var lower = word.toLowerCase();
    for (var i = 0; i < WORDS.length; i++) {
      if (String(WORDS[i].word).toLowerCase() === lower) {
        toast('이미 단어장에 있는 단어예요 · ' + WORDS[i].word);
        return null;
      }
    }
    if (!LEVEL_MAP[level]) level = 'basic';
    var entry = {
      id: newCustomId(), word: word, phonetic: '', pronunciation: '', pos: pos, meaning: meaning,
      synonyms: [], example: example, exampleKo: exampleKo, level: level, custom: true,
      createdAt: (new Date()).toISOString()
    };
    customWords.push(entry);
    saveCustomWords();
    rebuildWords();
    closeSheet();
    renderHome();
    renderList();
    renderLearn();
    if (activeTab === 'stats') renderStats();
    toast('"' + entry.word + '"를 내 단어장에 추가했어요.');
    return entry;
  }

  function dropWordFromSession(id) {
    if (!session) return;
    if (Object.prototype.toString.call(session.queue) === '[object Array]') {
      var qi = session.queue.indexOf(id);
      if (qi >= 0) {
        session.queue.splice(qi, 1);
        if (session.learnIndex >= session.queue.length) session.learnIndex = Math.max(0, session.queue.length - 1);
        if (session.queue.length === 0 && session.phase === 'learn') session.phase = 'done';
      }
    }
    if (Object.prototype.toString.call(session.recallQueue) === '[object Array]') {
      var ri = session.recallQueue.indexOf(id);
      while (ri >= 0) {
        session.recallQueue.splice(ri, 1);
        if (Object.prototype.toString.call(session.recallRounds) === '[object Array]') session.recallRounds.splice(ri, 1);
        ri = session.recallQueue.indexOf(id);
      }
      if (session.recallIndex >= session.recallQueue.length) {
        session.recallIndex = Math.max(0, session.recallQueue.length - 1);
        if (session.recallQueue.length === 0) session.phase = 'done';
      }
    }
    saveSession();
  }

  function openDeleteCustom(id) {
    var w = WORD_MAP[id];
    if (!w || !w.custom) return;
    sheetMode = 'deleteword';
    document.getElementById('sheet-title').textContent = '단어 삭제';
    document.getElementById('sheet-body').innerHTML =
      '<p class="sheet-sub">「' + esc(w.word) + '」를 내 단어장에서 지울까요? 이 단어의 학습 기록도 함께 사라져요.</p>' +
      '<div class="stack" style="margin-top:14px;">' +
      '<button class="btn primary danger" data-action="delete-custom-word" data-word="' + w.id + '">삭제하기</button>' +
      '<button class="btn ghost" data-action="cancel-delete-word" data-word="' + w.id + '">그대로 두기</button>' +
      '</div>';
    showSheet();
  }

  function deleteCustomWord(id) {
    var w = WORD_MAP[id];
    if (!w || !w.custom) return false;
    var kept = [];
    for (var i = 0; i < customWords.length; i++) { if (customWords[i].id !== id) kept.push(customWords[i]); }
    customWords = kept;
    saveCustomWords();
    rebuildWords();
    STORE.remove('rv_p_' + id);
    delete progress[id];
    dropWordFromSession(id);
    closeSheet();
    renderHome();
    renderList();
    renderLearn();
    if (activeTab === 'stats') renderStats();
    toast('"' + w.word + '"를 삭제했어요.');
    return true;
  }

  /* ═══════════════ 9. 통계 ═══════════════ */

  function renderStats() {
    if (!isPro()) { document.getElementById('view-stats').innerHTML = freeStatsHTML(); return; }
    var ids = learnedIds();
    var total = ids.length;
    var counts = bucketCounts();
    var longTerm = longTermCount();
    var eqChar = equippedMaster();
    var acc = overallAccuracy();

    var t = todayKey();
    var days = [];
    for (var d = 6; d >= 0; d--) {
      var key = addDays(t, -d);
      var rec = daily(key);
      days.push({
        key: key,
        newCount: rec.newIds.length,
        rev: rec.reviews || 0,
        label: ['일','월','화','수','목','금','토'][parseKey(key).getDay()],
        today: d === 0
      });
    }
    var maxV = 1;
    for (var m = 0; m < days.length; m++) {
      var sum = days[m].newCount + days[m].rev;
      if (sum > maxV) maxV = sum;
    }

    var todayDue = 0, tomorrow = 0, weekRange = 0;
    for (var j = 0; j < ids.length; j++) {
      var p = progress[ids[j]];
      if (!p || !p.nextReviewDate) continue;
      var dd = diffDays(t, p.nextReviewDate);
      if (dd <= 0) todayDue++;
      else if (dd === 1) tomorrow++;
      else if (dd <= 7) weekRange++;
    }

    var html = '';
    var curLv = LEVEL_MAP[settings.selectedLevel] || null;
    html += '<div class="view-head"><h1>통계</h1><p class="sub">지금까지의 기억 기록' +
      '<br>내 단어 레벨 <b>' + (curLv ? curLv.ko : '전체') + '</b>' +
      (curLv ? ' ' + gradeTag(curLv.key) : '') + '</p></div>';
    html += '<div class="stat-grid">' +
      '<div class="stat"><b>' + total + '</b><span>총 학습 단어</span></div>' +
      '<button class="stat stat-dex" data-action="open-dex" aria-label="내 기억 레벨 캐릭터 도감 열기">' +
        '<span class="stat-dex-art" data-char="' + eqChar.id + '" aria-hidden="true">' + charSVG(eqChar.id) + '</span>' +
        '<b>' + longTerm + '</b><span>장기기억 단어</span>' +
        '<em>Lv.' + eqChar.lv + ' ' + eqChar.name + ' ›</em>' +
      '</button>' +
      '<div class="stat"><b>' + (acc.grades ? acc.pct + '%' : '—') + '</b><span>복습 성공률</span></div>' +
      '</div>';

    html += calCardHTML();

    html += '<section class="card" style="margin-top:12px;"><div class="card-head"><h2>최근 7일</h2>' +
      '<div class="legend"><i class="lg-new"></i>새 단어<i class="lg-rev"></i>복습</div></div>';
    html += '<div class="chart">';
    for (var a = 0; a < days.length; a++) {
      var day = days[a];
      var nh = Math.round(84 * day.newCount / maxV);
      var rh = Math.round(84 * day.rev / maxV);
      var bars = (day.newCount + day.rev) > 0
        ? '<i class="bar-new" style="height:' + nh + 'px"></i><i class="bar-rev" style="height:' + rh + 'px"></i>'
        : '<i class="bar-zero"></i>';
      html += '<div class="chart-col"><div class="chart-bars">' + bars + '</div>' +
        '<span class="chart-day' + (day.today ? ' today' : '') + '">' + day.label + '</span></div>';
    }
    html += '</div></section>';

    html += '<section class="card"><div class="card-head"><h2>복습 구간 분포</h2><span class="count">' + total + '개 학습</span></div>';
    for (var o = 0; o < BUCKETS.length; o++) {
      var b = BUCKETS[o];
      var cnt = counts[b.key];
      var pct = total ? Math.round(cnt / total * 100) : 0;
      html += '<div class="dist-row"><span class="dist-label">' + b.short + '</span>' +
        '<div class="dist-track"><i style="width:' + pct + '%; background:' + b.color + '"></i></div>' +
        '<b>' + cnt + '</b></div>';
    }
    if (counts.none) html += '<p class="dist-foot">아직 학습 전 ' + counts.none + '개</p>';
    if (!total) html += '<p class="dist-foot">첫 단어를 학습하면 구간별로 쌓여요.</p>';
    html += '</section>';

    html += '<section class="card"><div class="card-head"><h2>복습 예정</h2></div>' +
      '<div class="tl-row">' +
      '<div class="tl"><b>' + todayDue + '</b><span>오늘</span></div>' +
      '<div class="tl"><b>' + tomorrow + '</b><span>내일</span></div>' +
      '<div class="tl"><b>' + weekRange + '</b><span>이번 주</span></div>' +
      '</div></section>';

    html += rpgStatsHTML();

    document.getElementById('view-stats').innerHTML = html;
  }

  /* ═══════════════ 9-d. 학습 달력 ═══════════════
     하루 기록(rv_d_<YYYY-MM-DD>)과 단어별 복습 일정(rv_p_<id>의 nextReviewDate·step)을 읽어서 그린다.
     새 저장 키를 만들지 않고 형식도 그대로 둔다(읽기 전용).

     판정 기준
       · 학습한 날  = 그날 새 단어나 복습 기록이 하나라도 있는 날
       · 목표 달성  = 그날 새 단어 수 ≥ 지금 하루 목표(settings.dailyTarget)
                      (하루 기록에는 그날의 목표가 저장돼 있지 않아, 지금 목표로 판정한다)
       · 연속 학습일 = 오늘(오늘 기록이 없으면 어제)부터 거슬러 올라가며 학습한 날이 이어진 일수
       · 예정 복습  = 아직 학습하지 않은 앞날의 rv_p_* 중 nextReviewDate 가 그날인 단어를 회차(step)별로 묶은 것
                      (오늘은 예정일이 지난 단어도 오늘 할 일로 묶는다)
       · 회차 완료  = 그날 rv_d_*.reviewSteps 에 남은 회차별 복습 단어 수(기록이 없으면 reviews 수로 대신한다)
  */

  var CAL_WEEK = ['일','월','화','수','목','금','토'];
  /* 달력이 보여 주는 달(YYYY-MM). null 이면 오늘 달. */
  var calMonth = null;
  /* 상세를 보여 주는 날(YYYY-MM-DD). null 이면 오늘. */
  var calSel = null;

  /* 회차 이름: step 1 = 1일차, 2 = 3일차, 3 = 7일차, 4 = 14일차, 5 = 30일차. step 0 은 같은 날 재시험. */
  var CAL_ROUND = {
    0: '재시험',
    1: '1회차(1일차)',
    2: '2회차(3일차)',
    3: '3회차(7일차)',
    4: '4회차(14일차)',
    5: '5회차(30일차)'
  };
  function calRoundLabel(step) { return CAL_ROUND[step] || (step + '회차'); }

  /* 그날 예정된 복습을 회차(step)별로 묶는다 → { step: [단어 id, ...] }
     includeOverdue 가 참이면(오늘) 예정일이 지난 단어도 그날 할 일로 본다. */
  function calPlanOf(key, includeOverdue) {
    var out = {};
    for (var id in progress) {
      if (!Object.prototype.hasOwnProperty.call(progress, id)) continue;
      var p = progress[id];
      if (!p || p.skipped === true) continue;
      if (typeof p.nextReviewDate !== 'string' || p.nextReviewDate.length !== 10) continue;
      var hit = includeOverdue ? (p.nextReviewDate <= key) : (p.nextReviewDate === key);
      if (!hit) continue;
      var st = stepOf(p);
      if (st < 0) continue;
      if (!out[st]) out[st] = [];
      out[st].push(id);
    }
    return out;
  }

  function calPlanCount(plan) {
    var n = 0;
    for (var k in plan) {
      if (Object.prototype.hasOwnProperty.call(plan, k)) n += plan[k].length;
    }
    return n;
  }

  /* 그 달에 예정된 복습 단어 수(달 안내 문구용). */
  function calMonthPlanCount(month) {
    var n = 0;
    for (var id in progress) {
      if (!Object.prototype.hasOwnProperty.call(progress, id)) continue;
      var p = progress[id];
      if (!p || p.skipped === true) continue;
      if (typeof p.nextReviewDate === 'string' && p.nextReviewDate.indexOf(month + '-') === 0) n += 1;
    }
    return n;
  }

  /* 할 일 한 줄: 끝낸 일은 ✓, 남은 일은 ○ */
  function calTodoRow(on, text) {
    return '<div class="cd-todo-row' + (on ? ' on' : '') + '">' +
      '<i class="cd-mark">' + (on ? '✓' : '○') + '</i>' +
      '<span>' + esc(text) + '</span></div>';
  }

  function calMonthOf(key) { return String(key).slice(0, 7); }
  function calTodayMonth() { return calMonthOf(todayKey()); }
  function calShownMonth() { return calMonth || calTodayMonth(); }
  function calMonthLabel(month) { return month.slice(0, 4) + '. ' + Number(month.slice(5, 7)); }
  function calDayNum(key) { return Number(key.slice(8, 10)); }
  function calDayKey(month, day) { return month + '-' + pad2(day); }
  /* 그 달의 마지막 날(윤년·월 경계는 Date 가 계산한다) */
  function calDaysInMonth(month) {
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    return new Date(y, m, 0).getDate();
  }

  /* 그날의 기록 요약 */
  function calDay(key) {
    var rec = daily(key);
    var target = settings.dailyTarget || 20;
    var newCount = rec.newIds.length;
    var reviews = rec.reviews || 0;
    var grades = rec.grades || 0;
    var success = rec.success || 0;
    return {
      key: key,
      newCount: newCount,
      reviews: reviews,
      grades: grades,
      success: success,
      target: target,
      studied: (newCount + reviews) > 0,
      done: newCount >= target,
      rate: grades > 0 ? Math.round(success / grades * 100) : null
    };
  }

  /* 오늘(오늘 기록이 없으면 어제)부터 이어진 학습일 수 */
  function calStreak() {
    var t = todayKey();
    var key = calDay(t).studied ? t : addDays(t, -1);
    var n = 0;
    /* 기록이 깨져 있어도 멈추도록 10년(3,660일) 상한을 둔다. */
    while (n < 3660 && calDay(key).studied) {
      n++;
      key = addDays(key, -1);
    }
    return n;
  }

  /* 그 달 요약 */
  function calSummary(month) {
    var days = calDaysInMonth(month);
    var studyDays = 0, doneDays = 0, newWords = 0, reviews = 0;
    for (var d = 1; d <= days; d++) {
      var info = calDay(calDayKey(month, d));
      if (info.studied) studyDays++;
      if (info.done) doneDays++;
      newWords += info.newCount;
      reviews += info.reviews;
    }
    return {
      month: month, days: days,
      studyDays: studyDays, doneDays: doneDays,
      newWords: newWords, reviews: reviews,
      streak: calStreak()
    };
  }

  /* 달력 격자: 일요일 시작, 7칸씩 주 단위. 그 달이 아닌 칸은 null. */
  function calGrid(month) {
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    var lead = new Date(y, m - 1, 1).getDay();
    var days = calDaysInMonth(month);
    var cells = [];
    var i;
    for (i = 0; i < lead; i++) cells.push(null);
    for (i = 1; i <= days; i++) cells.push(calDayKey(month, i));
    while (cells.length % 7 !== 0) cells.push(null);
    var weeks = [];
    for (i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  /* 저장된 하루 기록 날짜 키만 모은다(6,000단어를 훑지 않는다). */
  function calRecordKeys() {
    var out = [];
    var n = 0;
    try { n = localStorage.length; } catch (e) { n = 0; }
    if (typeof n === 'number' && n > 0) {
      for (var i = 0; i < n; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('rv_d_') === 0) out.push(k.slice(5));
      }
    }
    return out;
  }

  /* 기록이 하나라도 있는지 (없으면 달력 대신 안내를 보여 준다) */
  function calHasAnyRecord() {
    var keys = calRecordKeys();
    for (var i = 0; i < keys.length; i++) { if (calDay(keys[i]).studied) return true; }
    for (var k in dailyCache) {
      if (Object.prototype.hasOwnProperty.call(dailyCache, k) && calDay(k).studied) return true;
    }
    return false;
  }

  /* 달 이동. 그 달이 이번 달이면 오늘을 고르고, 다른 달이면 선택을 비운다. */
  function calShift(n) {
    var month = calShownMonth();
    var y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
    var d = new Date(y, m - 1 + n, 1);
    calMonth = d.getFullYear() + '-' + pad2(d.getMonth() + 1);
    /* 이번 달로 오면 오늘을, 다른 달이면 선택을 비워 그 달 요약만 보여 준다. */
    calSel = (calMonth === calTodayMonth()) ? todayKey() : null;
    calRender();
  }

  function calGoToday() {
    calMonth = null;
    calSel = todayKey();
    calRender();
  }

  function calPick(key) {
    if (!key) return;
    calMonth = calMonthOf(key);
    calSel = key;
    calRender();
  }

  /* 카드 안쪽만 다시 그린다(달 이동·날짜 선택 때 화면 스크롤이 튀지 않게). */
  function calRender() {
    var el = document.getElementById('cal-card');
    if (el) el.innerHTML = calCardInnerHTML();
  }

  function calCardHTML() {
    return '<section class="card cal-card" id="cal-card">' + calCardInnerHTML() + '</section>';
  }

  function calCardInnerHTML() {
    var month = calShownMonth();
    var today = todayKey();
    var thisMonth = calTodayMonth();
    var html = '';
    html += '<div class="card-head"><h2>학습 달력</h2>' +
      (month === thisMonth
        ? '<span class="count">하루 목표 ' + (settings.dailyTarget || 20) + '개</span>'
        : '<button class="cal-today-btn" data-action="cal-now">이번 달로</button>') +
      '</div>';

    /* 기록이 하나도 없을 때 */
    if (!calHasAnyRecord()) {
      html += '<div class="cal-empty"><b>아직 기록이 없어요.</b>' +
        '<span>오늘 학습을 시작하면 달력에 체크가 쌓여요.</span></div>';
      return html;
    }

    html += '<div class="cal-nav">' +
      '<button class="cal-arrow" data-action="cal-prev" aria-label="이전 달">‹</button>' +
      '<b class="cal-month">' + calMonthLabel(month) + '</b>' +
      '<button class="cal-arrow" data-action="cal-next" aria-label="다음 달">›</button>' +
      '</div>';

    html += '<div class="cal-week">';
    for (var w = 0; w < 7; w++) {
      html += '<span' + (w === 0 ? ' class="sun"' : (w === 6 ? ' class="sat"' : '')) + '>' + CAL_WEEK[w] + '</span>';
    }
    html += '</div>';

    var weeks = calGrid(month);
    html += '<div class="cal-grid">';
    for (var r = 0; r < weeks.length; r++) {
      for (var c = 0; c < 7; c++) {
        var key = weeks[r][c];
        if (!key) { html += '<span class="cal-cell cal-blank" aria-hidden="true"></span>'; continue; }
        var info = calDay(key);
        var future = key > today;
        /* 앞날은 그날 예정된 복습 수를 점으로 보여 준다 — 기록이 없는 날도 눌러 볼 수 있다.
           오늘은 아직 남은 복습을 같은 빈 점으로 보여 준다(끝낸 날은 ✓ 그대로). */
        var planN = future ? calPlanCount(calPlanOf(key, false)) : 0;
        var todayPlanN = (!future && key === today) ? calPlanCount(calPlanOf(key, true)) : 0;
        var cls = 'cal-cell';
        if (future) {
          cls += ' cal-future';
          if (planN > 0) cls += ' cal-plan';
        }
        else if (info.done) cls += ' cal-done';
        else if (info.studied) cls += ' cal-part';
        else cls += ' cal-rest';
        if (!future && !info.done && todayPlanN > 0) cls += ' cal-plan';
        if (key === today) cls += ' cal-today';
        if (key === calSel) cls += ' cal-sel';
        var state = future
          ? (planN > 0 ? '복습 예정 ' + planN + '개' : '아직 오지 않은 날')
          : (info.done ? '목표 달성' : (todayPlanN > 0 ? '복습 남음 ' + todayPlanN + '개'
            : (info.studied ? '일부 학습' : '쉼')));
        var aria = (Number(key.slice(5, 7))) + '월 ' + calDayNum(key) + '일 ' +
          CAL_WEEK[parseKey(key).getDay()] + '요일 · ' + state;
        html += '<button class="' + cls + '"' +
          ' data-action="cal-day" data-day="' + key + '"' +
          (key === today ? ' aria-current="date"' : '') +
          ' aria-label="' + esc(aria) + '">' +
          '<span class="cal-num">' + calDayNum(key) + '</span>' +
          (future
            ? (planN > 0 ? '<i class="cal-dot cal-dot-plan"></i>' : '')
            : (info.done ? '<span class="cal-mk">✓</span>'
              : (todayPlanN > 0 ? '<i class="cal-dot cal-dot-plan"></i>'
                : (info.studied ? '<i class="cal-dot"></i>' : '')))) +
          '</button>';
      }
    }
    html += '</div>';

    html += '<div class="cal-legend">' +
      '<span><i class="clb clb-done">✓</i>완료</span>' +
      '<span><i class="clb clb-part"></i>일부</span>' +
      '<span><i class="clb clb-rest"></i>쉼</span>' +
      '<span><i class="clb clb-plan"></i>복습 예정</span>' +
      '</div>';

    var sum = calSummary(month);
    html += '<div class="cal-sum">' +
      '<div><b>' + sum.studyDays + '</b><span>' + Number(month.slice(5, 7)) + '월 학습일</span></div>' +
      '<div><b>' + sum.streak + '</b><span>연속 학습일</span></div>' +
      '<div><b>' + numTxt(sum.newWords) + '</b><span>새 단어</span></div>' +
      '</div>';

    if (calSel && calMonthOf(calSel) === month) html += calDetailHTML(calSel, today);
    else {
      var monthPlans = calMonthPlanCount(month);
      if (sum.studyDays === 0 && monthPlans === 0) html += '<p class="cal-hint">이 달에는 기록이 없어요.</p>';
      else if (sum.studyDays === 0) html += '<p class="cal-hint">예정된 복습 ' + monthPlans + '개가 있어요. 날짜를 누르면 그날 할 일을 볼 수 있어요.</p>';
      else html += '<p class="cal-hint">날짜를 누르면 그날 할 일을 볼 수 있어요.</p>';
    }

    return html;
  }

  /* 날짜를 눌렀을 때 그날 할 일과 완료 여부.
     과거·오늘은 기록(rv_d_*)과 남은 예정(rv_p_*)을, 앞날은 예정만 보여 준다. */
  function calDetailHTML(key, today) {
    var d = parseKey(key);
    var head = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + CAL_WEEK[d.getDay()] + ')';
    var future = key > today;
    var info = calDay(key);
    var target = info.target;

    /* 앞날: 그날이 예정일인 단어만. 오늘: 예정일이 지난 단어까지 오늘 할 일로. 과거: 예정 대신 기록만. */
    var plan = calPlanOf(key, key === today);
    var planned = calPlanCount(plan);

    /* 그날 이미 마친 회차별 복습 수 */
    var done = {}, doneTotal = 0, legacyReviews = 0;
    if (!future) {
      var rec = daily(key);
      if (rec.reviewSteps && typeof rec.reviewSteps === 'object') {
        for (var rk in rec.reviewSteps) {
          if (!Object.prototype.hasOwnProperty.call(rec.reviewSteps, rk)) continue;
          var rn = Number(rec.reviewSteps[rk]);
          if (rn > 0) { done[Number(rk)] = rn; doneTotal += rn; }
        }
      }
      if (rec.reviews > 0) legacyReviews = rec.reviews;
    }

    /* ── 할 일 목록 ── */
    var rows = '';
    if (future) {
      rows += calTodoRow(false, '새 단어 (목표 ' + target + '개)');
    } else if (info.done) {
      rows += calTodoRow(true, '새 단어 목표 달성 (' + info.newCount + '/' + target + ')');
    } else {
      rows += calTodoRow(false, '새 단어 (' + info.newCount + '/' + target + ')');
    }
    for (var st = 1; st <= 5; st++) {
      var dn = done[st] || 0;
      var pn = (plan[st] && plan[st].length) ? plan[st].length : 0;
      if (dn > 0) rows += calTodoRow(true, calRoundLabel(st) + ' 복습 ' + dn + '개');
      if (pn > 0) rows += calTodoRow(false, calRoundLabel(st) + ' 복습 ' + pn + '개');
    }
    if (plan[0] && plan[0].length) rows += calTodoRow(false, calRoundLabel(0) + ' 복습 ' + plan[0].length + '개');
    /* 회차별 내역이 없는 옛 기록은 복습 횟수만으로 완료를 보여 준다. */
    if (!future && doneTotal === 0 && legacyReviews > 0) {
      rows += calTodoRow(true, '복습 ' + legacyReviews + '개 완료');
    }

    /* ── 머리 배지 ── */
    var badge;
    if (future) {
      badge = planned > 0
        ? '<span class="cd-badge cd-plan">복습 예정 ' + planned + '개</span>'
        : '<span class="cd-badge cd-rest">예정</span>';
    } else if (info.done) {
      badge = '<span class="cd-badge cd-done">✓ 목표 달성</span>';
    } else if (planned > 0) {
      badge = '<span class="cd-badge cd-part">복습 남음 ' + planned + '개</span>';
    } else if (info.studied) {
      badge = '<span class="cd-badge cd-part">일부 학습</span>';
    } else {
      badge = '<span class="cd-badge cd-rest">쉼</span>';
    }

    var html = '<div class="cal-detail">' +
      '<div class="cd-head"><b>' + head + '</b>' + badge + '</div>' +
      '<div class="cd-todo">' + rows + '</div>';

    if (future) {
      html += planned === 0
        ? '<p class="cd-note">이 날은 예정된 복습이 없어요. 새 단어 ' + target + '개를 배우는 날이에요.</p>'
        : '<p class="cd-note">예정된 복습은 그날 홈의 「오늘 복습」에 뜹니다. 학습 결과에 따라 일정은 바뀔 수 있어요.</p>';
      return html + '</div>';
    }

    if (info.studied) {
      html += '<div class="cd-rows">' +
        '<div class="cd-row"><span>새 단어</span><b>' + info.newCount + '개</b></div>' +
        '<div class="cd-row"><span>복습</span><b>' + info.reviews + '개</b></div>' +
        '<div class="cd-row"><span>정답률</span><b>' + (info.rate === null ? '—' : info.rate + '%') + '</b></div>' +
        '</div>';
      var pct = Math.min(100, Math.round(info.newCount / info.target * 100));
      var left = Math.max(0, info.target - info.newCount);
      var goalNote = info.done
        ? (info.newCount > info.target ? '+' + (info.newCount - info.target) + '개 더 했어요' : '목표를 채웠어요')
        : left + '개 남았어요';
      html += '<div class="cd-goal">' +
        '<div class="cd-goal-top"><span>목표 ' + info.target + '개 중 ' + info.newCount + '개</span>' +
        '<em>' + goalNote + '</em></div>' +
        '<div class="cd-bar"><i style="width:' + pct + '%"></i></div>' +
        '</div>';
    } else if (planned > 0) {
      html += key === today
        ? '<p class="cd-empty">아직 시작하지 않았어요. 홈의 「오늘 복습」에서 ' + planned + '개를 복습할 수 있어요.</p>'
        : '<p class="cd-empty">이 날 복습 ' + planned + '개가 아직 남아 있어요. 홈의 「오늘 복습」에서 이어서 할 수 있어요.</p>';
    } else {
      html += '<p class="cd-empty">이 날은 학습 기록이 없어요.</p>';
    }

    return html + '</div>';
  }

  /* ═══════════════ 9-c. 몬스터 보스전 RPG ═══════════════
     회상 테스트를 「단어 몬스터와의 배틀」로 바꾼다. 학습·복습 저장 로직은 건드리지 않고
     정답/오답 이벤트에 전투 상태(콤보·EXP·코인·처치)만 얹는다. */

  /* EXP로 오르는 모험가 레벨. 30일 복습으로 열리는 마스터 캐릭터 레벨(1~6)과는 별개다. */
  var RPG_TITLES = [
    { lv:1, name:'수습 기사',       need:0 },
    { lv:2, name:'단어 탐험가',     need:100 },
    { lv:3, name:'기억 수호자',     need:280 },
    { lv:4, name:'어원 연금술사',   need:560 },
    { lv:5, name:'몬스터 사냥꾼',   need:980 },
    { lv:6, name:'어휘 기사단장',   need:1560 },
    { lv:7, name:'전설의 단어왕',   need:2320 },
    { lv:8, name:'무한기억의 군주', need:3300 }
  ];
  var RPG_HIT = 35;            /* 정답 1회 기본 데미지 */
  var RPG_HEART_MAX = 3;       /* 내 하트 HP */

  var RPG_MONSTERS = {
    slime:  { key:'slime',  name:'망각 슬라임',   hits:2, exp:14, coin:3 },
    goblin: { key:'goblin', name:'흐림 고블린',   hits:2, exp:16, coin:4 },
    bat:    { key:'bat',    name:'스펠링 박쥐',   hits:2, exp:18, coin:4 },
    golem:  { key:'golem',  name:'숙어 골렘',     hits:3, exp:24, coin:6 },
    dragon: { key:'dragon', name:'망각 드래곤',   hits:2, exp:55, coin:18, boss:true },
    knight: { key:'knight', name:'30일 암흑기사', hits:2, exp:70, coin:24, boss:true }
  };
  var RPG_ORDER = ['slime', 'goblin', 'bat', 'golem'];

  /* 16×16(보스 18×18) 도트 — 글자 하나가 1픽셀이다. */
  var RPG_ART = {
    slime: [
      '................', '................', '.....oooooo.....', '...ooaaaaaaoo...',
      '..oaaaaaaaaaao..', '.oaaaaaaaaaaaao.', 'oaaaywaaaaywaaao', 'oaaaweaaaaweaaao',
      'obbbbbbbbbbbbbbo', 'obbpbbebbebbpbbo', 'obbbbbbeebbbbbbo', 'obbbbbbbbbbbbbbo',
      'obbbbbbbbbbbbbbo', '.occcccccccccco.', '.occocoooococco.', '..oo.o....o.oo..'
    ],
    goblin: [
      '................', '...o........o...', '..oyo......oyo..', '..oyyooooooyyo..',
      '.oooaaaaaaaaooo.', 'obbaaaaaaaaaabbo', '.obaaweaaaweabo.', '..oaawabbawaao..',
      '..oapaabaaapao..', '..oaaaeeeeaaao..', '.oaoaaaaaaaaoao.', 'ocaoaaaaaaaaoaco',
      '.oo.oaaaaaao.oo.', '....occoocco....', '.....oo..oo.....', '................'
    ],
    bat: [
      '................', '......o..o......', '.....oaooao.....', '...oooaooaooo...',
      '..obaobbbboabo..', '.obaaobbbboaabo.', 'obaaaowbbwoaaabo', 'obaaaoebbeoaaabo',
      'baaaaobbbboaaaab', 'accaoobeebooacca', 'oooo.obwwbo.oooo', '......occo......',
      '.......oo.......', '................', '................', '................'
    ],
    golem: [
      '................', '.....oooooo.....', '....oaaaaaao....', '...ooaewweaoo...',
      '..oaaaaaaaaaao..', '.oaaaaaaaaaaaao.', '.oboaaeeeeaaobo.', '.obpaaaaaaaaobo.',
      '.oboaaaacaaaobo.', '.oboaaaaccaaobo.', '.oboaaaccaaapbo.', '.oboapaacaaaobo.',
      '.obooaaaaapoobo.', 'occcoccooccoccco', '.ooooccooccoooo.', '.....oo..oo.....'
    ],
    dragon: [
      '..................', '....o........o....', '...oyooooooooyo...', '....oyaaaaaayo....',
      '.ooooaaaaaaaaoooo.', 'obbbaaweaaewaabbbo', 'obbbaaaaaaaaaabbbo', 'obbbaaaaaaaaaabbbo',
      'obbbaaaaeeaaaabbbo', '.occcowaaaawoccco.', '.occcccccccccccco.', '..oaaaaaaaaaaaaao.',
      '...oaaaaaaaaaao...', '...oaaaaaaaaaao...', '...occcoooccco....', '....oo......oo....',
      '..................', '..................'
    ],
    knight: [
      '..................', '....o........o....', '...oyo......oyo...', '...oyyo....oyyo...',
      '..oooooooooooooo..', '.oaaaaaaaaaaaaao.', '.oaaaaaaaaaaaaao.', '.occwwccwwcccco...',
      '.occewccwwescco...', '.oaaaaaaaaaaaaao.', '.oaaaayyaaaaaao...', '.oaaaayyaaaaaao...',
      'ooaaaaaaaaaaaaaaoo', 'obbbbbbbbbbbbbbbo.', 'occccccccccccccco.', '.ooo..oooo..oooo..',
      '..................', '..................'
    ]
  };
  var RPG_PAL = {
    slime:  { o:'#16253A', a:'#B7E8A2', b:'#86CF74', c:'#4F9B55', w:'#FFFFFF', e:'#1B2A3D', p:'#F0A0BA', y:'#EFFFF2' },
    goblin: { o:'#221735', a:'#C1A6EA', b:'#9878CB', c:'#6B4C9C', w:'#FFFFFF', e:'#20142F', p:'#F0A0C0', y:'#F6E4B0' },
    bat:    { o:'#171029', a:'#9481EE', b:'#54449A', c:'#463A8C', w:'#FFFFFF', e:'#171029', p:'#FFDA74', y:'#CFC0FF' },
    golem:  { o:'#1B2432', a:'#C2CDDB', b:'#9AA8BB', c:'#6B7A8D', w:'#FFFFFF', e:'#16202F', p:'#7CBF77', y:'#EAF2FB' },
    dragon: { o:'#2A0F16', a:'#EF7B70', b:'#C64A47', c:'#8C2C39', w:'#FFFFFF', e:'#2A0F16', p:'#FFD45E', y:'#FFE3A3' },
    knight: { o:'#0C101A', a:'#616C8C', b:'#3F4864', c:'#262D44', w:'#F0E6FF', e:'#B78CF5', p:'#7A5AC8', y:'#CBB0FF' }
  };
  var RPG_SVG_CACHE = {};

  function rpgMonsterSVG(key) {
    if (RPG_SVG_CACHE[key]) return RPG_SVG_CACHE[key];
    var art = RPG_ART[key] || RPG_ART.slime;
    var pal = RPG_PAL[key] || RPG_PAL.slime;
    var out = '';
    for (var y = 0; y < art.length; y++) {
      var row = art[y], x = 0;
      while (x < row.length) {
        var ch = row.charAt(x);
        if (!pal[ch]) { x += 1; continue; }
        var run = 1;
        while (x + run < row.length && row.charAt(x + run) === ch) run += 1;
        out += '<rect x="' + x + '" y="' + y + '" width="' + run + '" height="1" fill="' + pal[ch] + '"/>';
        x += run;
      }
    }
    var svg = '<svg viewBox="0 0 ' + art[0].length + ' ' + art.length +
      '" shape-rendering="crispEdges" aria-hidden="true" focusable="false">' + out + '</svg>';
    RPG_SVG_CACHE[key] = svg;
    return svg;
  }

  /* ── 레벨·기록 ─────────────────────────────── */

  function rpgSaveFx() { saveSettings(); }

  function rpgExp() {
    var n = settings.rpgExp;
    return (typeof n === 'number' && n > 0) ? Math.round(n) : 0;
  }
  function rpgLevelIdx(exp) {
    var v = (typeof exp === 'number' && exp > 0) ? exp : 0;
    var idx = 0;
    for (var i = 0; i < RPG_TITLES.length; i++) { if (v >= RPG_TITLES[i].need) idx = i; }
    return idx;
  }
  function rpgInfo() {
    var exp = rpgExp();
    var idx = rpgLevelIdx(exp);
    var cur = RPG_TITLES[idx];
    var next = RPG_TITLES[idx + 1] || null;
    var pct = next ? Math.round((exp - cur.need) / (next.need - cur.need) * 100) : 100;
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    return { exp: exp, idx: idx, lv: cur.lv, name: cur.name, next: next, pct: pct,
      left: next ? Math.max(0, next.need - exp) : 0, max: !next };
  }
  function rpgDeck() {
    var d = settings.rpgDex;
    return (d && typeof d === 'object' && Object.prototype.toString.call(d) !== '[object Array]') ? d : {};
  }
  function rpgKillsOf(key) {
    var n = rpgDeck()[key];
    return (typeof n === 'number' && n > 0) ? Math.round(n) : 0;
  }
  function rpgTotalKills() {
    var d = rpgDeck(), n = 0;
    for (var k in d) { if (Object.prototype.hasOwnProperty.call(d, k) && typeof d[k] === 'number') n += d[k]; }
    return n;
  }
  function rpgNum(n) {
    n = (typeof n === 'number' && isFinite(n)) ? Math.round(n) : 0;
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* EXP를 더하고 레벨이 올랐으면 새 레벨 번호를 돌려준다. 저장은 호출한 쪽에서 한 번. */
  function rpgAddExp(n) {
    var before = rpgLevelIdx(rpgExp());
    settings.rpgExp = rpgExp() + Math.max(0, Math.round(n));
    var after = rpgLevelIdx(settings.rpgExp);
    return after > before ? after + 1 : 0;
  }

  /* ── 세션 전투 상태 ─────────────────────────── */

  function rpgNewBattle() {
    return { q: -1, mon: null, hp: RPG_HEART_MAX, maxhp: RPG_HEART_MAX, combo: 0, peakCombo: 0,
      kills: 0, bossKills: 0, exp: 0, coins: 0, last: '', dmg: 0, mult: 1, levelUp: 0,
      revived: 0, banner: '', speed: 0, fastHits: 0, timeouts: 0 };
  }

  function rpgBattle() {
    if (!session) return null;
    var b = session.rpg;
    if (!b || typeof b !== 'object') { b = rpgNewBattle(); session.rpg = b; }
    if (typeof b.hp !== 'number' || b.hp < 0 || b.hp > RPG_HEART_MAX) b.hp = RPG_HEART_MAX;
    if (typeof b.maxhp !== 'number' || b.maxhp < 1) b.maxhp = RPG_HEART_MAX;
    if (typeof b.combo !== 'number' || b.combo < 0) b.combo = 0;
    if (typeof b.peakCombo !== 'number' || b.peakCombo < 0) b.peakCombo = 0;
    if (typeof b.kills !== 'number') b.kills = 0;
    if (typeof b.bossKills !== 'number') b.bossKills = 0;
    if (typeof b.exp !== 'number') b.exp = 0;
    if (typeof b.coins !== 'number') b.coins = 0;
    if (typeof b.last !== 'string') b.last = '';
    if (typeof b.banner !== 'string') b.banner = '';
    if (typeof b.speed !== 'number' || b.speed < 0) b.speed = 0;
    if (typeof b.fastHits !== 'number') b.fastHits = 0;
    if (typeof b.timeouts !== 'number') b.timeouts = 0;
    if (typeof b.mult !== 'number' || b.mult < 1) b.mult = 1;
    if (!b.mon || typeof b.mon !== 'object' || typeof b.mon.hp !== 'number' ||
        typeof b.mon.max !== 'number' || !b.mon.max) b.mon = null;
    return b;
  }

  function rpgQuestion() {
    if (!session || !session.recallQueue) return null;
    var q = session.recallIndex;
    var id = session.recallQueue[q];
    var w = id ? WORD_MAP[id] : null;
    if (!w) return null;
    var p = progress[w.id] || null;
    var round = (session.recallRounds && session.recallRounds[q]) || 0;
    var total = session.recallQueue.length;
    return { id: id, word: w, step: p ? stepOf(p) : 0, round: round, total: total, last: (q >= total - 1) };
  }

  function rpgSpawn(key, hits, banner) {
    var b = rpgBattle();
    var m = RPG_MONSTERS[key] || RPG_MONSTERS.slime;
    var h = (typeof hits === 'number' && hits > 0) ? hits : m.hits;
    b.mon = { key: key, name: m.name, boss: !!m.boss, hp: h * RPG_HIT, max: h * RPG_HIT };
    b.q = session.recallIndex;
    b.banner = banner || '';
  }

  /* 지금 문제에 맞는 몬스터를 보장한다.
     - 재시험(오답) 문제 → 보스(망각 드래곤 / 14·30일 단어는 30일 암흑기사)
     - 세션 마지막 문제 → 마무리 보스
     - 그 밖에는 일반 몬스터가 2~3대 버티고, 죽으면 다음 몬스터가 나온다. */
  function rpgEnsureMonster() {
    var b = rpgBattle();
    if (!b) return;
    /* 처치 연출 중에는 쓰러진 몬스터를 그대로 보여 준다. 다음 문제에서 새 몬스터가 나온다. */
    if (b.last === 'kill') return;
    var qi = rpgQuestion();
    if (!qi) return;
    var bossKey = (qi.round > 0 || qi.last) ? (qi.step >= 4 ? 'knight' : 'dragon') : '';
    var bossHits = qi.last ? 1 : 2;
    if (b.mon && b.mon.hp > 0) {
      if (bossKey && !b.mon.boss) rpgSpawn(bossKey, bossHits, 'boss');
      return;
    }
    if (bossKey) { rpgSpawn(bossKey, bossHits, 'boss'); return; }
    var key = RPG_ORDER[(b.kills + session.recallIndex) % RPG_ORDER.length];
    rpgSpawn(key, 0, 'new');
  }

  /* 정답/오답 순간의 전투 처리 — 저장은 applyGrade가 한다. */
  function rpgOnAnswer(missed) {
    var b = rpgBattle();
    if (!b) return;
    rpgEnsureMonster();
    b.healed = false;
    var expGain = 0;
    if (missed) {
      b.combo = 0; b.mult = 1; b.dmg = 0;
      b.hp -= 1;
      if (b.hp <= 0) {
        b.hp = b.maxhp;
        b.last = 'revive';
        b.revived = (b.revived || 0) + 1;
      } else {
        b.last = (session && session.timeout) ? 'timeout' : 'miss';
        if (session && session.timeout) b.timeouts = (b.timeouts || 0) + 1;
      }
      sfxPlay((session && session.timeout) ? 'timeout' : 'miss');
      return;
    }
    b.combo += 1;
    if (b.combo > b.peakCombo) b.peakCombo = b.combo;
    if (b.combo > (typeof settings.rpgBestCombo === 'number' ? settings.rpgBestCombo : 0)) {
      settings.rpgBestCombo = b.combo;
    }
    var mult = b.combo >= 6 ? 3 : (b.combo >= 3 ? 2 : 1);
    b.mult = mult;
    /* ⚡ FAST! 추가 데미지 — 콤보 배율과 함께 들어간다. */
    b.speed = (session && session.ttFast) ? TT_SPEED_DMG : 0;
    if (b.speed) b.fastHits = (b.fastHits || 0) + 1;
    b.dmg = (RPG_HIT + b.speed) * mult;
    b.last = mult > 1 ? 'crit' : 'hit';
    if (b.mon) b.mon.hp = Math.max(0, b.mon.hp - b.dmg);
    expGain = mult > 1 ? 12 : 8;
    b.exp += expGain;
    var lvUp = rpgAddExp(expGain);
    if (b.mon && b.mon.hp <= 0) {
      var mk = b.mon.key;
      var m = RPG_MONSTERS[mk] || RPG_MONSTERS.slime;
      b.last = 'kill';
      b.kills += 1;
      b.exp += m.exp;
      b.coins += m.coin;
      settings.rpgCoins = (typeof settings.rpgCoins === 'number' ? settings.rpgCoins : 0) + m.coin;
      var lvKill = rpgAddExp(m.exp);
      if (lvKill) lvUp = lvKill;
      settings.rpgKills = (typeof settings.rpgKills === 'number' ? settings.rpgKills : 0) + 1;
      if (m.boss) settings.rpgBossKills = (typeof settings.rpgBossKills === 'number' ? settings.rpgBossKills : 0) + 1;
      if (m.boss) b.bossKills += 1;
      if (!settings.rpgDex || typeof settings.rpgDex !== 'object') settings.rpgDex = {};
      settings.rpgDex[mk] = rpgKillsOf(mk) + 1;
      if (b.hp < b.maxhp) { b.hp += 1; b.healed = true; }   /* 몬스터를 쓰러뜨리면 하트 1칸 회복 */
    }
    if (lvUp) b.levelUp = lvUp;
    /* 🔊 효과음 — 처치·레벨업은 팡파레, FAST 는 맑은 상승음, 그 밖에는 짧은 타격음. */
    if (b.last === 'kill') sfxPlay('kill');
    else if (session && session.ttFast) sfxPlay('fast');
    else sfxPlay('hit');
    if (b.combo === 3 || b.combo === 6 || b.combo === 10) sfxPlay('combo');
    if (lvUp && b.last !== 'kill') sfxPlay('levelup');
    saveSettings();
  }

  /* 세션을 끝까지 마쳤을 때 보너스 EXP */
  function rpgSessionBonus() {
    if (!session || session.phase !== 'done' || session.rpgBonus) return;
    var b = rpgBattle();
    if (!b) return;
    session.rpgBonus = true;
    if (!b.kills && !b.exp) return;    /* 아무 문제도 풀지 않은 세션은 제외 */
    var gain = 25 + b.kills * 2;
    var lv = rpgAddExp(gain);
    b.exp += gain;
    if (lv) b.levelUp = lv;
    saveSettings();
  }

  /* ── 화면 ─────────────────────────────────── */

  function rpgHeartsHTML(hp) {
    var s = '';
    for (var i = 0; i < RPG_HEART_MAX; i++) {
      s += '<i class="ar-heart' + (i < hp ? ' on' : '') + '"></i>';
    }
    return s;
  }

  function rpgHeartsText(hp) {
    var s = '';
    for (var i = 0; i < RPG_HEART_MAX; i++) s += (i < hp ? '♥' : '♡');
    return s;
  }

  function rpgComboChip(b) {
    if (!b.combo) return '<span class="ar-combo">READY</span>';
    /* 3 · 6 · 10연속에서 배지가 한 단계씩 화려해진다. */
    var tier = b.combo >= 10 ? ' ultra' : (b.combo >= 6 ? ' blaze' : (b.combo >= 3 ? ' hot' : ''));
    return '<span class="ar-combo' + tier + '">COMBO ' + b.combo +
      (b.combo >= 10 ? '<i>MAX</i>' : '') + '</span>';
  }

  function rpgArenaHTML() {
    if (!session || session.phase !== 'recall') return '';
    var b = rpgBattle();
    if (!b) return '';
    rpgEnsureMonster();
    var lv = rpgInfo();
    var eq = equippedMaster();
    var m = b.mon || { key:'slime', name:'망각 슬라임', hp:RPG_HIT, max:RPG_HIT, boss:false };
    var pct = Math.max(0, Math.min(100, Math.round(m.hp / (m.max || 1) * 100)));
    var fx = settings.rpgFx !== false;

    if (!fx) {
      return '<section class="arena-lite" aria-label="몬스터 배틀 상태">' +
        '<span class="al-lv">Lv.' + lv.lv + '</span>' +
        '<span class="al-foe">' + esc(m.name) + (m.boss ? ' · BOSS' : '') + '</span>' +
        '<span class="al-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="al-hp">' + rpgHeartsText(b.hp) + '</span>' +
        '<button class="al-fx" data-action="toggle-rpg" aria-label="배틀 연출 켜기">연출 OFF</button>' +
        rpgFlashHTML() +
        '</section>';
    }

    var cls = 'arena' + (m.boss ? ' boss' : '') + (b.last ? ' ar-' + b.last : '') +
      ((b.speed > 0 && (b.last === 'hit' || b.last === 'crit' || b.last === 'kill')) ? ' ar-fast' : '');
    var html = '<section class="' + cls + '" aria-label="몬스터 배틀 · ' + esc(m.name) + ' 체력 ' + pct + '%">';
    html += '<div class="ar-top">' +
      '<span class="ar-kicker">BATTLE <b>WAVE ' + (b.kills + 1) + '</b></span>' +
      rpgComboChip(b) +
      '<button class="ar-fx" data-action="toggle-rpg" aria-label="배틀 연출 끄기">연출 ON</button>' +
      '</div>';
    html += '<div class="ar-field">';
    html += '<div class="ar-side me">' +
      '<span class="ar-art me-art" data-char="' + eq.id + '">' + charSVG(eq.id) + '</span>' +
      '<span class="ar-tag">Lv.' + lv.lv + ' ' + esc(lv.name) + '</span>' +
      '<span class="ar-hp" aria-label="내 하트 ' + b.hp + '/' + b.maxhp + '">' + rpgHeartsHTML(b.hp) + '</span>' +
      '</div>';
    html += '<div class="ar-mid"><span class="ar-vs">VS</span>' +
      (b.combo >= 3 ? '<span class="ar-crit-chip">CRIT x' + (b.combo >= 6 ? 3 : 2) + '</span>' : '') +
      '</div>';
    html += '<div class="ar-side foe">' +
      '<span class="ar-art foe-art">' + rpgMonsterSVG(m.key) + '</span>' +
      '<span class="ar-tag">' + esc(m.name) + (m.boss ? ' <i class="ar-boss">BOSS</i>' : '') + '</span>' +
      '<span class="ar-hpbar"><span><i style="width:' + pct + '%"></i></span><em>' +
        Math.max(0, Math.round(m.hp)) + '/' + m.max + '</em></span>' +
      '</div>';
    html += '</div>';

    html += '<div class="ar-pops" aria-hidden="true">';
    if (b.last === 'hit' || b.last === 'crit') {
      html += '<span class="ar-pop dmg' + (b.last === 'crit' ? ' crit' : '') + '">-' + b.dmg + '!' +
        (b.speed > 0 ? '<em class="dmg-fast">FAST +' + b.speed + '</em>' : '') + '</span>';
    }
    if (b.last === 'crit') html += '<span class="ar-pop critlbl">CRITICAL! x' + b.mult + '</span>';
    if (b.last === 'kill') html += '<span class="ar-pop kill">처치!</span>';
    if (b.last === 'miss') {
      html += '<span class="ar-pop counter">반격!</span><span class="ar-pop hpdown">-1</span>';
    }
    if (b.last === 'timeout') {
      html += '<span class="ar-pop counter">선제 반격!</span><span class="ar-pop hpdown">-1</span>' +
        '<span class="ar-pop tolose">시간 초과!</span>';
    }
    if (b.last === 'revive') {
      html += '<span class="ar-pop revive">부활!</span>';
    }
    if (b.banner === 'boss' && !b.last) html += '<span class="ar-banner">BOSS 등장!</span>';
    html += '</div>';
    html += rpgFlashHTML();
    html += '</section>';

    /* 연출을 끈 채로도 하트가 0이 되면 응원 문구를 카드 아래에 남긴다. */
    return html;
  }

  function rpgFlashHTML() {
    if (!session || session.phase !== 'recall') return '';
    var b = session.rpg;
    if (!b) return '';
    var lv = rpgInfo();
    var parts = [];
    var cls = '';
    if (b.last === 'kill') {
      var mk = b.mon ? b.mon.key : '';
      var m = RPG_MONSTERS[mk];
      cls = 'kill';
      parts.push('<b>' + esc(b.mon ? b.mon.name : '몬스터') + ' 처치!</b>' +
        (m ? ' +' + m.exp + ' EXP · +' + m.coin + ' COIN' : ''));
      if (b.healed) parts.push('하트 회복');
    }
    if (b.last === 'timeout') {
      cls = 'timeout';
      parts.push('<b>시간 초과!</b> 몬스터가 선제 반격했어요 — 하트 1칸을 잃고 콤보가 초기화됐어요. 이 단어는 세션 끝에 다시 물어봐요.');
    }
    if (b.last === 'revive') {
      cls = 'revive';
      parts.push('<b>부활!</b> 하트를 모두 회복했어요. 학습은 계속돼요 — 천천히 이어가면 돼요.');
    }
    if (b.levelUp) {
      var t = RPG_TITLES[b.levelUp - 1];
      cls = cls ? cls + ' lvup' : 'lvup';
      parts.push('<b>LEVEL UP!</b> Lv.' + b.levelUp + ' ' + (t ? esc(t.name) : '') + ' 달성');
    }
    if (!parts.length) return '';
    return '<p class="rpg-flash ' + cls + '">' + SVG_SPARK + '<span>' + parts.join('<i>·</i>') + '</span></p>';
  }

  function rpgMiniHTML() {
    var lv = rpgInfo();
    var coins = (typeof settings.rpgCoins === 'number') ? settings.rpgCoins : 0;
    var html = '<button class="rpg-mini" data-action="open-rpg" aria-label="몬스터 도감과 내 레벨 열기">' +
      '<span class="rm-badge">Lv.' + lv.lv + '</span>' +
      '<span class="rm-main">' +
        '<span class="rm-top"><b>' + esc(lv.name) + '</b>' +
          (lv.next ? '<em>' + rpgNum(lv.exp) + ' / ' + rpgNum(lv.next.need) + ' EXP</em>'
                   : '<em>MAX LEVEL</em>') +
        '</span>' +
        '<span class="rm-bar"><i style="width:' + lv.pct + '%"></i></span>' +
      '</span>' +
      '<span class="rm-side"><b>' + rpgNum(coins) + '</b><span>COIN</span></span>' +
      '<span class="rm-go" aria-hidden="true">›</span>' +
      '</button>';
    return html;
  }

  function rpgSheetHTML() {
    var lv = rpgInfo();
    var eq = equippedMaster();
    var coins = (typeof settings.rpgCoins === 'number') ? settings.rpgCoins : 0;
    var best = (typeof settings.rpgBestCombo === 'number') ? settings.rpgBestCombo : 0;
    var html = '';
    html += '<div class="rpg-hero">' +
      '<div class="rpg-hero-top">' +
        '<span class="rpg-hero-art" data-char="' + eq.id + '">' + charSVG(eq.id) + '</span>' +
        '<span class="rpg-hero-body">' +
          '<span class="rpg-kicker">MONSTER BATTLE · ADVENTURER</span>' +
          '<b class="rpg-hero-name"><i>Lv.' + lv.lv + '</i>' + esc(lv.name) + '</b>' +
          '<span class="rpg-hero-exp">' + (lv.next
            ? 'EXP ' + rpgNum(lv.exp) + ' / ' + rpgNum(lv.next.need) + ' · 다음 \'' + esc(lv.next.name) + '\'까지 ' + rpgNum(lv.left)
            : 'EXP ' + rpgNum(lv.exp) + ' · 최고 레벨') + '</span>' +
          '<span class="rpg-bar"><i style="width:' + lv.pct + '%"></i></span>' +
        '</span>' +
        '<span class="rpg-coin"><b>' + rpgNum(coins) + '</b><span>COIN</span></span>' +
      '</div>' +
      '<div class="rpg-record">' +
        '<div><b>' + rpgNum(rpgTotalKills()) + '</b><span>처치한 몬스터</span></div>' +
        '<div><b>' + rpgNum(settings.rpgBossKills || 0) + '</b><span>보스 처치</span></div>' +
        '<div><b>' + rpgNum(best) + '</b><span>최고 콤보</span></div>' +
      '</div>' +
    '</div>';
    html += '<p class="sheet-sub">단어를 맞히면 하트 기사가 몬스터를 공격하고, 틀리면 반격당해요. 콤보 3부터 회심의 일격(CRITICAL)으로 데미지가 커져요. 몬스터를 쓰러뜨리면 EXP·코인과 함께 하트 1칸을 회복해요.</p>';
    html += '<div class="rpg-dex">';
    var order = ['slime', 'goblin', 'bat', 'golem', 'dragon', 'knight'];
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      var mon = RPG_MONSTERS[k];
      var got = rpgKillsOf(k);
      html += '<div class="rpg-mon' + (got ? ' got' : '') + '">' +
        '<span class="rpg-mon-art">' + rpgMonsterSVG(k) + '</span>' +
        '<b>' + esc(mon.name) + '</b>' +
        '<span>' + (got ? got + '회 처치' : '아직 못 만남') + '</span>' +
        (mon.boss ? '<span class="rpg-mon-boss">BOSS</span>' : '') +
        '</div>';
    }
    html += '</div>';
    html += '<p class="sheet-note">보스는 재시험(오답) 문제와 세션 마지막 문제에 등장해요. 14·30일 장기기억 단어는 \'30일 암흑기사\'가 나와요.</p>';
    html += '<button class="setting-row" data-action="toggle-timer" aria-pressed="' + (ttOn() ? 'true' : 'false') + '" style="margin-top:8px;">' +
      '<span>⚡ 타임어택</span><span class="switch' + (ttOn() ? ' on' : '') + '"><i></i></span></button>';
    html += '<button class="setting-row" data-action="toggle-rpg" aria-pressed="' + (settings.rpgFx !== false ? 'true' : 'false') + '" style="margin-top:8px;">' +
      '<span>배틀 연출</span><span class="switch' + (settings.rpgFx !== false ? ' on' : '') + '"><i></i></span></button>';
    html += '<p class="sheet-note">연출을 끄면 문제 화면 위에 얇은 전투 상태 줄만 남아 조용히 집중할 수 있어요. 학습 기록과 복습 일정은 그대로예요.</p>';
    return html;
  }

  function openRpg() {
    sheetMode = 'rpg';
    document.getElementById('sheet-title').textContent = '몬스터 도감';
    document.getElementById('sheet-body').innerHTML = rpgSheetHTML();
    showSheet();
  }

  function toggleRpgFx() {
    settings.rpgFx = (settings.rpgFx === false);
    saveSettings();
    if (activeTab === 'learn') renderLearn();
    if (sheetMode === 'rpg') {
      document.getElementById('sheet-body').innerHTML = rpgSheetHTML();
    }
    toast(settings.rpgFx ? '배틀 연출을 켰어요.' : '배틀 연출을 껐어요. 조용히 학습할 수 있어요.');
  }

  function rpgDoneHTML() {
    if (!session) return '';
    var b = session.rpg;
    if (!b || (!b.kills && !b.exp)) return '';
    var lv = rpgInfo();
    var html = '<div class="done-battle">' +
      '<div class="db-top"><b>BATTLE RESULT</b><span>Lv.' + lv.lv + ' ' + esc(lv.name) + '</span></div>' +
      '<div class="db-row">' +
        '<span>처치 <b>' + b.kills + '</b></span>' +
        '<span>보스 <b>' + (b.bossKills || 0) + '</b></span>' +
        '<span>최고 콤보 <b>' + (b.peakCombo || 0) + '</b></span>' +
        (b.fastHits ? '<span>FAST <b>' + b.fastHits + '</b></span>' : '') +
        (b.timeouts ? '<span>시간 초과 <b>' + b.timeouts + '</b></span>' : '') +
        '<span>EXP <b>+' + rpgNum(b.exp) + '</b></span>' +
        '<span>COIN <b>+' + rpgNum(b.coins) + '</b></span>' +
      '</div>';
    if (b.levelUp) {
      var t = RPG_TITLES[b.levelUp - 1];
      html += '<div class="db-lv">LEVEL UP! Lv.' + b.levelUp + ' ' + (t ? esc(t.name) : '') + ' 달성</div>';
    } else {
      var left = lv.next ? '다음 \'' + esc(lv.next.name) + '\'까지 ' + rpgNum(lv.left) + ' EXP' : '최고 레벨이에요';
      html += '<div class="db-row" style="margin-top:5px;"><span>' + left + '</span></div>';
    }
    html += '</div>';
    return html;
  }

  function rpgStatsHTML() {
    var lv = rpgInfo();
    var best = (typeof settings.rpgBestCombo === 'number') ? settings.rpgBestCombo : 0;
    var order = ['slime', 'goblin', 'bat', 'golem', 'dragon', 'knight'];
    var html = '<section class="card" style="margin-top:12px;">' +
      '<div class="card-head"><h2>몬스터 처치 전적</h2>' +
      '<button class="goal-mini" data-action="open-rpg">도감 ›</button></div>' +
      '<div class="stat-grid">' +
        '<div class="stat"><b>' + rpgNum(rpgTotalKills()) + '</b><span>처치한 몬스터</span></div>' +
        '<div class="stat"><b>' + rpgNum(settings.rpgBossKills || 0) + '</b><span>보스 처치</span></div>' +
        '<div class="stat"><b>' + rpgNum(best) + '</b><span>최고 콤보</span></div>' +
      '</div>' +
      '<div class="rpg-dex" style="margin-top:10px;">';
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      var got = rpgKillsOf(k);
      html += '<div class="rpg-mon' + (got ? ' got' : '') + '">' +
        '<span class="rpg-mon-art">' + rpgMonsterSVG(k) + '</span>' +
        '<b>' + esc(RPG_MONSTERS[k].name) + '</b>' +
        '<span>' + (got ? got + '회' : '—') + '</span></div>';
    }
    html += '</div>' +
      '<p class="dist-foot">Lv.' + lv.lv + ' ' + esc(lv.name) + ' · EXP ' + rpgNum(lv.exp) +
      (lv.next ? ' / ' + rpgNum(lv.next.need) : '') + '</p>' +
      '</section>';
    return html;
  }

  /* ═══════════════ 9-d. ⚡ 콤보 · 타임어택 ═══════════════
     회상 테스트 문제마다 제한 시간을 두고, 남은 시간이 넉넉할 때 맞히면 FAST 추가 데미지를 준다.
     학습 저장·복습 일정·3회 재시험 규칙은 그대로 두고, 채점 순간에 시간만 얹는다.
     - 기본 12초, 발음 자동재생이 켜져 있으면 15초(읽을 여유)
     - 제한 시간의 앞 40%(최소 5초) 안에 정답 → FAST! +15 데미지(콤보 배율과 합산)
     - 0초가 되면 시간 초과 → 몬스터 선제 반격(하트 1칸 -1 · 콤보 초기화) · 오답으로 재시험 큐에 들어간다
     - 정답 공개(피드백) 중, 시트가 열린 동안, 앱이 화면 밖일 때는 시간이 멈춘다 */

  var TT_SPEED_DMG = 15;        /* FAST! 추가 데미지 */
  var TT_BASE_SEC = 12;         /* 기본 제한 시간 */
  var TT_TTS_SEC = 15;          /* 자동재생이 켜져 있을 때 */
  var TT_FAST_RATIO = 0.4;      /* 제한 시간의 앞 40% 안에 맞히면 FAST */
  var TT_FAST_MIN_MS = 5000;    /* 다만 최소 5초는 보장한다 */
  var TT_TICK = 100;

  var tt = { key: '', total: 0, left: 0, running: false, last: 0, lastSec: -1, timer: null };

  function ttOn() { return settings.rpgTimer !== false; }
  /* 읽을 예문이 없는 문제(1회 복습 · 뜻 → 영어, 4회 복습 · 영어 → 뜻)는 자동재생이 켜져 있어도 기본 12초.
     5회 복습(영영 뜻 찾기)은 보기 4쌍을 읽어야 해서 15초를 준다. */
  function ttTotalMs() {
    var mode = (session && session.phase === 'recall') ? modeAt(session, session.recallIndex) : '';
    if (mode === 'en_mismatch') return TT_TTS_SEC * 1000;
    var readsSentence = !(mode === 'm2w' || mode === 'w2m');
    return (settings.autoSpeak && readsSentence ? TT_TTS_SEC : TT_BASE_SEC) * 1000;
  }
  function ttNow() {
    return (window.performance && window.performance.now) ? window.performance.now() : Date.now();
  }
  function ttKeyOf() {
    if (!session || session.phase !== 'recall' || !session.recallQueue) return '';
    /* 짝 맞추기 판은 자체 시계(mt)를 쓴다 — 문제 타이머는 쉰다. */
    if (modeAt(session, session.recallIndex) === 'match') return '';
    var id = session.recallQueue[session.recallIndex] || '';
    return (session.sid || 'r') + '|' + session.recallIndex + '|' + id + '|' + session.recallQueue.length;
  }
  /* 피드백(정답 공개)·시트·화면 밖에서는 시간이 흐르지 않는다. */
  function ttHeld() {
    if (!session || session.phase !== 'recall' || session.checked || sheetMode) return true;
    if (typeof document !== 'undefined' && document.hidden) return true;
    return false;
  }

  function ttStop() {
    tt.running = false;
    if (tt.timer) { clearInterval(tt.timer); tt.timer = null; }
  }

  /* 화면이 그려질 때마다 부른다 — 새 문제면 만땅에서 다시 시작한다. */
  function ttSync() {
    var key = ttKeyOf();
    if (!key || !ttOn() || ttHeld()) { ttStop(); return; }
    if (tt.key !== key) {
      tt.key = key;
      tt.total = ttTotalMs();
      tt.left = tt.total;
      tt.last = ttNow();
      tt.lastSec = Math.ceil(tt.total / 1000);
    }
    if (!tt.running) {
      tt.running = true;
      tt.last = ttNow();
      tt.timer = setInterval(ttTick, TT_TICK);
    }
  }

  function ttTick() {
    if (!tt.running) return;
    var bar = document.getElementById('tt');
    if (!bar) { ttStop(); return; }
    if (ttHeld()) { tt.last = ttNow(); return; }     /* 일시정지 — 흐른 시간을 버린다 */
    var now = ttNow();
    var dt = now - tt.last;
    tt.last = now;
    if (!(dt > 0)) return;
    tt.left -= dt;
    /* 남은 3·2·1초마다 가벼운 틱 — 마지막 3초를 알려 준다. */
    var secNow = Math.ceil(Math.max(0, tt.left) / 1000);
    if (secNow !== tt.lastSec) {
      tt.lastSec = secNow;
      if (secNow >= 1 && secNow <= 3) sfxPlay('tick');
    }
    if (tt.left <= 0) {
      tt.left = 0;
      ttPaint();
      ttStop();
      ttTimeout();
      return;
    }
    ttPaint();
  }

  function ttPaint() {
    var bar = document.getElementById('tt');
    if (!bar) return;
    var pct = tt.total ? Math.max(0, Math.min(100, tt.left / tt.total * 100)) : 0;
    var fill = document.getElementById('tt-fill');
    if (fill) fill.style.width = pct.toFixed(2) + '%';
    var sec = document.getElementById('tt-sec');
    if (sec) sec.textContent = String(Math.ceil(tt.left / 1000));
    var cls = 'tbar';
    if (tt.left >= tt.total * (1 - TT_FAST_RATIO)) cls += ' zone';
    if (tt.left <= 4000) cls += ' warn';
    if (tt.left <= 2000) cls += ' danger';
    if (bar.className !== cls) bar.className = cls;
  }

  /* 남은 시간으로 FAST 여부를 정하고 시계를 세운다. 보기를 고른 순간에 부른다. */
  function ttOnPick() {
    if (!session || session.phase !== 'recall' || session.checked) return;
    var live = (tt.key === ttKeyOf() && tt.total > 0);
    var total = live ? tt.total : ttTotalMs();
    var left = live ? tt.left : total;
    ttStop();
    session.timeout = false;
    session.ttTotalMs = total;
    session.ttLeftMs = Math.max(0, Math.round(left));
    var elapsed = total - session.ttLeftMs;
    var fastWindow = Math.max(TT_FAST_MIN_MS, total * TT_FAST_RATIO);
    session.ttFast = ttOn() && elapsed <= fastWindow;
  }

  /* 0초 — 몬스터 선제 반격. 보기를 고르지 못했으니 오답으로 채점한다. */
  function ttTimeout() {
    if (!session || session.phase !== 'recall' || session.checked) return;
    if (!ttOn() || ttHeld()) return;
    var id = session.recallQueue[session.recallIndex];
    if (!id) return;
    session.picked = 'timeout';    /* 어떤 보기에도 없는 값 — 오답 표시 없이 정답만 보여 준다 */
    session.checked = true;
    session.result = 'wrong';
    session.timeout = true;
    session.ttFast = false;
    session.ttLeftMs = 0;
    applyGrade('again', true);
  }

  /* 회상 문제 화면 — 배틀 아레나 아래에 붙는 타이머 바 */
  function ttBarHTML() {
    if (!session || session.phase !== 'recall') return '';
    if (!ttOn()) {
      return '<div class="tbar off" id="tt" aria-label="타임어택 꺼짐 · 시간 제한 없이 풀 수 있어요">' +
        '<span class="tb-off">' + SVG_SPARK + '타임어택 OFF · 시간 제한 없이 풀어요</span>' +
        '<button class="tb-chip" data-action="toggle-timer" aria-pressed="false" aria-label="타임어택 켜기">켜기</button></div>';
    }
    var live = (tt.key === ttKeyOf() && tt.total > 0);
    var total = live ? tt.total : ttTotalMs();
    var checked = !!session.checked;
    var timedOut = checked && !!session.timeout;
    var fast = checked && !!session.ttFast;
    var left;
    if (timedOut) left = 0;
    else if (checked) left = Math.max(0, session.ttLeftMs || 0);
    else left = live ? tt.left : total;
    var pct = total ? Math.max(0, Math.min(100, left / total * 100)) : 0;
    var sec = Math.ceil(left / 1000);
    var cls = 'tbar';
    var label = 'TIME ATTACK';
    if (timedOut) { cls += ' timeout'; label = '시간 초과!'; }
    else if (fast) { cls += ' fast'; label = 'FAST! +' + TT_SPEED_DMG; }
    else if (left >= total * (1 - TT_FAST_RATIO)) cls += ' zone';
    else if (left <= 2000) cls += ' danger';
    else if (left <= 4000) cls += ' warn';
    var aria = (timedOut ? '시간 초과' : (fast ? 'FAST 보너스' : '타임어택')) + ' · 남은 시간 ' + sec + '초';
    var html = '<div class="' + cls + '" id="tt" aria-label="' + aria + '" role="timer">';
    html += '<span class="tb-bolt" aria-hidden="true">⚡</span>';
    html += '<span class="tb-num"><b id="tt-sec">' + sec + '</b><i>s</i></span>';
    html += '<span class="tb-track"><i id="tt-fill" style="width:' + pct.toFixed(2) + '%"></i>' +
      '<em class="tb-mark" aria-hidden="true"></em></span>';
    html += '<span class="tb-label' + (label === 'TIME ATTACK' ? ' idle' : '') + '">' + label + '</span>';
    html += '<button class="tb-chip" data-action="toggle-timer" aria-pressed="true" aria-label="타임어택 끄기">ON</button>';
    html += '</div>';
    return html;
  }

  function toggleRpgTimer() {
    settings.rpgTimer = (settings.rpgTimer === false);
    saveSettings();
    if (!settings.rpgTimer) { ttStop(); tt.key = ''; }
    if (activeTab === 'learn') renderLearn();
    if (sheetMode === 'settings') {
      openSettings();
    } else if (sheetMode === 'rpg') {
      document.getElementById('sheet-body').innerHTML = rpgSheetHTML();
    }
    toast(settings.rpgTimer
      ? '⚡ 타임어택을 켰어요. 문제마다 제한 시간이 흐르고, 빨리 맞히면 FAST 보너스가 붙어요.'
      : '타임어택을 껐어요. 시간 제한 없이 천천히 문제를 읽을 수 있어요.');
  }

  /* 화면이 다시 보이면 시간도 다시 흐른다(돌아왔을 때 남은 시간이 사라지지 않게). */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { tt.last = ttNow(); ttSync(); }
  });

  /* ═══════════════ 9-e. ⚡ 스피드 짝 맞추기 (2회차 · 3일차 복습) ═══════════════
     2회차 복습은 한 단어씩 묻지 않고, 최대 4쌍을 한 판에 모아 왼쪽 영단어 ↔ 오른쪽 한글 뜻을
     제한 시간 안에 잇는다. 채점은 기존 복습 규칙 그대로다.
       · 짝을 맞힌 단어 → 「좋음(Good)」저장, 다음 단계로
       · 한 번이라도 잘못 이은 단어 → 오답(Again) 저장, 세션 마지막 재시험 큐로
       · 시간이 다 되면 아직 잇지 못한 단어도 오답으로 저장
     3회까지 틀린 단어는 기존처럼 1일차 복습으로 넘긴다. */

  var MT_BASE_MS = 4000;      /* 판마다 기본으로 주는 시간 */
  var MT_PAIR_MS = 5000;      /* 한 쌍마다 더 주는 시간 */
  var MT_MAX_PAIRS = 4;
  var mt = {
    key: '', group: [], ids: [], wOrder: [], mOrder: [],
    selSide: '', selId: '', failed: {}, matched: {},
    total: 0, left: 0, timer: null, running: false, last: 0, lastSec: -1,
    done: false, timeout: false, endTimer: null
  };

  /* 지금 차례(recallIndex)부터 이어지는 짝 맞추기 단어들의 큐 위치. 최대 4쌍. */
  function matchGroupAt(start) {
    var out = [];
    if (!session || !session.recallQueue) return out;
    for (var i = start; i < session.recallQueue.length && out.length < MT_MAX_PAIRS; i++) {
      if (modeAt(session, i) !== 'match') break;
      out.push(i);
    }
    return out;
  }

  function matchKeyOf(group) {
    return (session ? (session.sid || 'r') : 'x') + '|' + group.join(',') + '|' + group.length;
  }

  function matchTimeTotal(n) { return MT_BASE_MS + MT_PAIR_MS * n; }

  /* renderLearn이 부를 때마다 화면과 시계를 맞춘다. */
  function matchSync() {
    if (!session || session.phase !== 'recall' || modeAt(session, session.recallIndex) !== 'match') { matchStop(); return; }
    var group = matchGroupAt(session.recallIndex);
    if (group.length < 2) { matchStop(); return; }
    if (mt.key !== matchKeyOf(group)) { matchBegin(matchKeyOf(group), group); return; }
    if (mt.done) { matchStopTimer(); return; }
    if (!mt.running) matchRun();
  }

  function matchBegin(key, group) {
    matchStopTimer();
    if (mt.endTimer) { clearTimeout(mt.endTimer); mt.endTimer = null; }
    mt.key = key;
    mt.group = group.slice();
    mt.ids = [];
    for (var i = 0; i < group.length; i++) mt.ids.push(session.recallQueue[group[i]]);
    mt.wOrder = shuffleIds(mt.ids.slice());
    mt.mOrder = shuffleIds(mt.ids.slice());
    mt.selSide = '';
    mt.selId = '';
    mt.failed = {};
    mt.matched = {};
    mt.done = false;
    mt.timeout = false;
    mt.total = matchTimeTotal(group.length);
    mt.left = mt.total;
    mt.lastSec = -1;
    matchRun();
  }

  function matchRun() {
    if (mt.running) return;
    mt.running = true;
    mt.last = ttNow();
    mt.timer = setInterval(matchTick, 100);
  }

  function matchStopTimer() {
    mt.running = false;
    if (mt.timer) { clearInterval(mt.timer); mt.timer = null; }
  }

  function matchStop() {
    matchStopTimer();
    if (mt.endTimer) { clearTimeout(mt.endTimer); mt.endTimer = null; }
    mt.key = '';
    mt.done = false;
  }

  /* 정답 공개·시트·화면 밖·다른 탭에서는 시계가 흐르지 않는다. */
  function matchHeld() {
    if (!session || session.phase !== 'recall' || !mt.running || mt.done) return true;
    if (sheetMode) return true;
    if (activeTab !== 'learn') return true;
    if (typeof document !== 'undefined' && document.hidden) return true;
    return false;
  }

  function matchTick() {
    if (!mt.running || mt.done) { matchStopTimer(); return; }
    if (!document.getElementById('mt-sec')) { matchStopTimer(); return; }
    if (matchHeld()) { mt.last = ttNow(); return; }
    var now = ttNow(), dt = now - mt.last;
    mt.last = now;
    if (!(dt > 0)) return;
    mt.left -= dt;
    var sec = Math.ceil(Math.max(0, mt.left) / 1000);
    if (sec !== mt.lastSec) {
      mt.lastSec = sec;
      if (sec >= 1 && sec <= 3) sfxPlay('tick');
    }
    if (mt.left <= 0) {
      mt.left = 0;
      matchPaint();
      matchStopTimer();
      matchTimeoutRound();
      return;
    }
    matchPaint();
  }

  function matchPaint() {
    var pct = mt.total ? Math.max(0, Math.min(100, mt.left / mt.total * 100)) : 0;
    var fill = document.getElementById('mt-fill');
    if (fill) fill.style.width = pct.toFixed(2) + '%';
    var sec = document.getElementById('mt-sec');
    if (sec) sec.textContent = String(Math.ceil(mt.left / 1000));
    var clock = document.getElementById('mt-clock');
    if (clock) {
      var cls = 'mt-clock';
      if (mt.left <= 3000) cls += ' danger';
      else if (mt.left <= mt.total * 0.4) cls += ' warn';
      if (clock.className !== cls) clock.className = cls;
    }
  }

  function matchTileHTML(side, id, text) {
    var cls = 'mt-tile mt-' + side;
    var done = !!mt.matched[id];
    var fail = !!mt.failed[id];
    if (done) cls += ' is-done';
    else if (fail) cls += ' is-fail';
    if (mt.selSide === side && mt.selId === id) cls += ' is-sel';
    var mark = done ? '<span class="mt-mark" aria-hidden="true">✓</span>'
      : (fail ? '<span class="mt-mark" aria-hidden="true">!</span>' : '');
    return '<button class="' + cls + '" data-action="mt-pick" data-side="' + side + '" data-id="' + esc(id) + '"' +
      (done ? ' disabled' : '') + ' aria-pressed="' + ((mt.selSide === side && mt.selId === id) ? 'true' : 'false') + '">' +
      mark + '<span>' + esc(text) + '</span></button>';
  }

  function matchScreenHTML() {
    var group = matchGroupAt(session.recallIndex);
    var key = matchKeyOf(group);
    if (mt.key !== key) matchBegin(key, group);
    var total = session.recallQueue.length;
    var round = session.recallRounds[session.recallIndex] || 0;
    var isRetest = round > 0;
    var attemptTag = attemptTagOf(round);
    var retestLeft = retestLeftIn(session.recallIndex);
    var left = mt.ids.length - countKeys(mt.matched);

    var sub = (session.recallIndex + 1) + ' / ' + total + ' · ';
    sub += isRetest
      ? (attemptTag + ' · 남은 재시험 ' + retestLeft + '개 · 짝 맞추기')
      : '2회차 복습 · 영단어와 뜻을 이어 보세요';

    var html = '';
    html += '<div class="view-head"><h1>회상 테스트</h1><p class="sub">' + sub + '</p></div>';
    html += autoChipHTML();
    html += '<section class="card learn-card mt-card">' +
      '<div class="mt-top"><span class="mt-kicker">⚡ SPEED MATCH</span>' +
        (isRetest ? '<span class="mt-badge">' + attemptTag + '</span>' : '<span class="mt-badge">2회 복습 · ' + mt.ids.length + '쌍</span>') +
        '<span class="mt-clock" id="mt-clock"><b id="mt-sec">' + Math.ceil(Math.max(0, mt.left) / 1000) + '</b>s</span></div>' +
      '<div class="mt-track"><i id="mt-fill" style="width:' + (mt.total ? Math.max(0, Math.min(100, mt.left / mt.total * 100)).toFixed(2) : 100) + '%"></i></div>' +
      '<p class="mt-ask">' + (mt.done ? (mt.timeout ? '시간 초과!' : '짝을 모두 맞혔어요!') : '왼쪽 영단어와 오른쪽 한글 뜻을 차례로 눌러 짝을 맞히세요') + '</p>' +
      '<div class="mt-board"><div class="mt-col">';
    for (var wi = 0; wi < mt.wOrder.length; wi++) {
      var ww = WORD_MAP[mt.wOrder[wi]];
      if (ww) html += matchTileHTML('w', ww.id, ww.word);
    }
    html += '</div><div class="mt-col">';
    for (var mi2 = 0; mi2 < mt.mOrder.length; mi2++) {
      var mw = WORD_MAP[mt.mOrder[mi2]];
      if (mw) html += matchTileHTML('m', mw.id, mw.meaning);
    }
    html += '</div></div>';
    if (mt.done) {
      html += '<div class="mt-banner' + (mt.timeout ? ' timeout' : '') + '">' +
        (mt.timeout
          ? '시간 초과 · 아직 잇지 못한 단어는 오늘 복습으로 돌아가요'
          : '완벽해요! ' + countKeys(mt.matched) + '쌍을 모두 이었어요') + '</div>';
    } else {
      html += '<p class="mt-note">맞히면 초록색으로 남아요 · 잘못 이은 영단어는 오답으로 기록되고, 남은 ' + left + '쌍을 마저 이어야 해요</p>';
    }
    html += '</section>';
    return html;
  }

  /* 타일 탭 — 영단어를 고르고 뜻을 누르면 채점한다. 반대 순서도 된다.
     한 번 틀린 단어도 판을 끝까지 이을 수 있게 남겨 둔다(채점은 이미 오답으로 끝났다). */
  function matchPick(side, id) {
    if (!session || session.phase !== 'recall' || mt.done || !mt.running) return;
    if (!WORD_MAP[id] || mt.matched[id]) return;
    if (!mt.selSide) { mt.selSide = side; mt.selId = id; sfxPlay('tick'); renderLearn(); return; }
    if (mt.selSide === side) {
      if (mt.selId === id) { mt.selSide = ''; mt.selId = ''; }
      else { mt.selSide = side; mt.selId = id; }
      renderLearn();
      return;
    }
    var wordId = (side === 'w') ? id : mt.selId;
    var otherId = (side === 'w') ? mt.selId : id;
    mt.selSide = '';
    mt.selId = '';
    if (wordId === otherId) {
      mt.matched[wordId] = 1;
      sfxPlay('hit');
      if (countKeys(mt.matched) >= mt.ids.length) {
        mt.done = true;
        matchStopTimer();
        sfxPlay('combo');
        renderLearn();
        matchScheduleFinish(700);
        return;
      }
      renderLearn();
      return;
    }
    /* 잘못 이음 — 그 영단어는 오답(Again)으로 기록한다. 판은 계속 이어 간다. */
    var pos = mt.ids.indexOf(wordId);
    if (!mt.failed[wordId]) {
      mt.failed[wordId] = 1;
      matchGradeWord((pos >= 0) ? mt.group[pos] : session.recallIndex, true);
    }
    sfxPlay('miss');
    renderLearn();
  }

  function matchScheduleFinish(ms) {
    if (mt.endTimer) clearTimeout(mt.endTimer);
    mt.endTimer = setTimeout(function () {
      mt.endTimer = null;
      matchFinish();
    }, ms);
  }

  function matchTimeoutRound() {
    if (!session || session.phase !== 'recall' || mt.done) return;
    mt.done = true;
    mt.timeout = true;
    sfxPlay('timeout');
    if (typeof window !== 'undefined') {
      try { window.MT_TIMEOUTS = (window.MT_TIMEOUTS || 0) + 1; } catch (e) {}
    }
    renderLearn();
    matchScheduleFinish(1000);
  }

  /* 한 단어만 채점한다(세션의 현재 문제를 옮겨 applyGrade를 그대로 쓴다). 화면은 그리지 않는다. */
  function matchGradeWord(idx, missed) {
    if (!session) return;
    var keepIdx = session.recallIndex;
    session.recallIndex = idx;
    session.checked = true;
    session.picked = missed ? 'mt-miss' : session.recallQueue[idx];
    session.result = missed ? 'wrong' : 'correct';
    session.timeout = false;
    session.ttFast = false;
    applyGrade(missed ? 'again' : 'good', true, true);
    session.recallIndex = keepIdx;
    session.checked = false;
    session.picked = null;
    session.result = null;
    session.saved = false;
  }

  /* 판이 끝나면 남은 단어를 채점하고 다음 문제로 넘어간다. */
  function matchFinish() {
    if (!session || session.phase !== 'recall') return;
    var group = mt.group.slice();
    var ids = mt.ids.slice();
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (mt.failed[id]) continue;                       /* 이미 오답으로 저장했다 */
      matchGradeWord(group[i], !mt.matched[id]);
    }
    matchStop();
    matchAdvance(group);
  }

  function matchResetFields() {
    if (!session) return;
    session.picked = null;
    session.options = null;
    session.enPair = '';
    session.optStyle = '';
    session.result = null;
    session.checked = false;
    session.saved = false;
    session.timeout = false;
    session.ttFast = false;
    session.ttLeftMs = 0;
  }

  function matchAdvance(group) {
    cancelAutoNext();
    matchResetFields();
    var last = group[group.length - 1];
    var wasFinal = !!session.lastFinal;
    session.lastFinal = false;
    if (last + 1 < session.recallQueue.length) {
      session.recallIndex = last + 1;
    } else if (session.kind === 'new' && session.learnIndex + 1 < session.queue.length) {
      session.phase = 'learn';
      session.learnIndex = session.learnIndex + 1;
      session.recallQueue = [];
      session.recallRounds = [];
      session.recallIndex = 0;
      session.notice = '짝 맞추기 복습을 마쳤어요. 이어서 남은 새 단어를 볼게요.';
    } else {
      if (chainToNewAfterReview()) return;
      session.phase = 'done';
      rpgSessionBonus();
      /* 짝 맞추기 복습을 마친 경우에도 학원 현황을 갱신한다. */
      academySend('session');
    }
    saveSession();
    renderLearn();
    if (wasFinal) toast('3회 오답이에요. 1일차 복습으로 넘겨 내일 다시 시험 쳐요.');
  }

  /* ═══════════════ 9-f. 🎮 게임 챌린지 — 3목숨 서바이벌 · 떨어지는 단어 막기 · 짝 맞추기 ═══════════════
     배운 단어(무료 체험 60단어 / PRO 8,751단어 중 지금 쓸 수 있는 단어)에서 출제하는 아케이드.
     학습 기록과는 분리되어 있고, 최고 점수·최고 콤보만 localStorage(rv_game_best)에 남긴다. */

  var GX_KEY = 'rv_game_best';
  var GX_KINDS = ['survival', 'defense', 'match'];
  var GX_META = {
    survival: { icon: '💣', name: '3목숨 서바이벌', short: '하트 3개로 틀릴 때까지 무한 출제 · 연속 정답 콤보 배수', chip: '서바이벌' },
    defense: { icon: '🌧️', name: '떨어지는 단어 막기', short: '위에서 내려오는 영단어를 바닥선 전에 뜻으로 터뜨리기', chip: '디펜스' },
    match: { icon: '⚡', name: '스피드 짝 맞추기', short: '4쌍을 제한 시간 안에 연결 · 판을 지울수록 시간이 늘어나요', chip: '짝 맞추기' }
  };
  var gx = null;

  /* 하트 — 9×8 도트 하트(브랜드 하트와 같은 모양)를 SVG로 그린다. 어떤 기기에서나 같은 색으로 보인다. */
  var GX_HEART_SVG = '<svg viewBox="0 0 9 8" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="1" y="0" width="2" height="1"/><rect x="6" y="0" width="2" height="1"/>' +
    '<rect x="0" y="1" width="4" height="1"/><rect x="5" y="1" width="4" height="1"/>' +
    '<rect x="0" y="2" width="9" height="2"/><rect x="1" y="4" width="7" height="1"/>' +
    '<rect x="2" y="5" width="5" height="1"/><rect x="3" y="6" width="3" height="1"/>' +
    '<rect x="4" y="7" width="1" height="1"/></svg>';

  function gxBest() {
    var saved = STORE.get(GX_KEY, null);
    var out = {};
    for (var i = 0; i < GX_KINDS.length; i++) {
      var k = GX_KINDS[i];
      var r = (saved && typeof saved === 'object') ? saved[k] : null;
      out[k] = {
        score: (r && typeof r.score === 'number' && r.score > 0) ? Math.round(r.score) : 0,
        combo: (r && typeof r.combo === 'number' && r.combo > 0) ? Math.round(r.combo) : 0,
        plays: (r && typeof r.plays === 'number' && r.plays > 0) ? Math.round(r.plays) : 0
      };
    }
    return out;
  }

  function gxSaveBest(kind, score, combo) {
    var all = gxBest();
    var cur = all[kind] || { score: 0, combo: 0, plays: 0 };
    var s = Math.max(0, Math.round(score || 0));
    var c = Math.max(0, Math.round(combo || 0));
    var isNew = s > cur.score;
    all[kind] = { score: Math.max(cur.score, s), combo: Math.max(cur.combo, c), plays: cur.plays + 1 };
    STORE.set(GX_KEY, all);
    return { best: all[kind].score, bestCombo: all[kind].combo, isNew: isNew };
  }

  function gxNum(n) {
    var t = String(Math.max(0, Math.round(n || 0)));
    if (t.length < 4) return t;
    return numTxt(Math.round(n || 0));
  }

  /* 게임에 쓸 단어 풀 — 지금 쓸 수 있는 단어 전부(list)와 그중 이미 학습한 단어(learned).
     문제는 학습한 단어에서 먼저 내고, 보기는 풀 전체에서 고른다. */
  function gxWordPool() {
    var learned = [], all = [];
    for (var i = 0; i < WORDS.length; i++) {
      var w = WORDS[i];
      if (!w || !w.word || !String(w.meaning || '')) continue;
      all.push(w);
      var p = progress[w.id];
      if (p && p.skipped !== true) learned.push(w);
    }
    return { list: all, learned: learned };
  }

  function gxTargetList(pool) {
    if (!pool) return [];
    return (pool.learned && pool.learned.length >= 4) ? pool.learned : pool.list;
  }

  function gxPickWord(pool, avoidId) {
    if (!pool || !pool.length) return null;
    for (var t = 0; t < 8; t++) {
      var w = pool[Math.floor(Math.random() * pool.length)];
      if (w && w.id !== avoidId) return w;
    }
    return pool[0];
  }

  /* 정답 1 + 뜻이 겹치지 않는 오답 3 */
  function gxOptionsFor(w, pool) {
    var used = {};
    var mk = ltMeaningKey(w.meaning);
    if (mk) used[mk] = 1;
    var ids = [w.id];
    var guard = 0;
    while (ids.length < 4 && guard < 500) {
      guard++;
      var d = pool[Math.floor(Math.random() * pool.length)];
      if (!d || d.id === w.id) continue;
      var k = ltMeaningKey(d.meaning);
      if (!k || used[k]) continue;
      used[k] = 1;
      ids.push(d.id);
    }
    if (ids.length < 4) {
      for (var i = 0; i < WORDS.length && ids.length < 4; i++) {
        var e = WORDS[i];
        if (!e || e.id === w.id || !String(e.meaning || '')) continue;
        var ek = ltMeaningKey(e.meaning);
        if (!ek || used[ek]) continue;
        used[ek] = 1;
        ids.push(e.id);
      }
    }
    return shuffleIds(ids);
  }

  function gxQuestion(pool, avoidId) {
    var w = gxPickWord(gxTargetList(pool), avoidId);
    if (!w) return null;
    return { w: w, ids: gxOptionsFor(w, (pool && pool.list) ? pool.list : [w]) };
  }

  function gxLater(fn, ms) {
    if (!gx) return;
    var id = setTimeout(function () { fn(); }, ms);
    gx.timers.push(id);
  }

  function gxClearTimers() {
    if (!gx || !gx.timers) return;
    for (var i = 0; i < gx.timers.length; i++) clearTimeout(gx.timers[i]);
    gx.timers = [];
  }

  function gxPop(text, bad) {
    try {
      var el = document.createElement('div');
      el.className = 'gx-pop' + (bad ? ' bad' : '');
      el.textContent = text;
      document.body.appendChild(el);
      setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, 820);
    } catch (e) {}
  }

  /* ── 화면 전환 ─────────────────────────────── */

  function gameViewActive() {
    var v = document.getElementById('view-game');
    return !!(v && v.classList && v.classList.contains('active'));
  }

  function showGameView() {
    var views = ['home', 'learn', 'list', 'stats', 'leveltest', 'intro'];
    for (var i = 0; i < views.length; i++) {
      var v = document.getElementById('view-' + views[i]);
      if (v && v.classList) v.classList.remove('active');
    }
    var gv = document.getElementById('view-game');
    if (gv && gv.classList) gv.classList.add('active');
    var nav = document.getElementById('tabbar');
    if (nav) nav.hidden = true;
    var main = document.getElementById('main');
    if (main && main.style) main.style.paddingBottom = 'calc(26px + env(safe-area-inset-bottom, 0px))';
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function hideGameView() {
    var gv = document.getElementById('view-game');
    if (gv && gv.classList) gv.classList.remove('active');
    var nav = document.getElementById('tabbar');
    if (nav) nav.hidden = false;
    var main = document.getElementById('main');
    if (main && main.style) main.style.paddingBottom = '';
  }

  function openGame(kind) {
    closeSheet();
    stopSpeech();
    cancelAutoNext();
    /* 학습 중이던 짝 맞추기 시계는 잠시 세워 둔다(탭으로 돌아오면 renderLearn이 다시 건다). */
    if (session && session.phase === 'recall' && modeAt(session, session.recallIndex) === 'match') matchStopTimer();
    ttStop();
    gxStop();
    showGameView();
    if (!kind) { renderGameHub(); return; }
    startGame(kind);
  }

  function startGame(kind) {
    gxStop();
    if (kind === 'survival') { gxStartSurvival(); return; }
    if (kind === 'defense') { gxStartDefense(); return; }
    if (kind === 'match') { gxStartMatch(); return; }
    renderGameHub();
  }

  function exitGame() {
    gxStop();
    hideGameView();
    setTab('home');
  }
  function closeGameView() {
    gxStop();
    hideGameView();
  }

  function gxStop() {
    if (gx) {
      gx.running = false;
      gxClearTimers();
      if (gx.raf) { try { window.cancelAnimationFrame(gx.raf); } catch (e) {} gx.raf = null; }
      if (gx.timer) { clearInterval(gx.timer); gx.timer = null; }
    }
    gx = null;
  }

  function renderGame() {
    var gv = document.getElementById('view-game');
    if (!gv) return;
    gv.innerHTML = gxScreenHTML();
  }

  function renderGameHub() {
    var gv = document.getElementById('view-game');
    if (!gv) return;
    gx = null;
    gv.innerHTML = gxHubHTML();
  }

  function gxScreenHTML() {
    if (!gx) return '';
    if (gx.over) return gxOverHTML();
    if (gx.kind === 'survival') return gxSurvivalHTML();
    if (gx.kind === 'defense') return gxDefenseHTML();
    if (gx.kind === 'match') return gxMatchHTML();
    return '';
  }

  function gxHeartsHTML(on, max, hitAll) {
    var out = '<span class="gx-hearts" id="gx-hearts" aria-label="남은 하트 ' + on + ' / ' + max + '">';
    for (var i = 0; i < max; i++) {
      out += '<i class="' + (i < on ? 'on' : '') + (hitAll ? ' hit' : '') + '" aria-hidden="true">' + GX_HEART_SVG + '</i>';
    }
    return out + '</span>';
  }

  function gxHubHTML() {
    var best = gxBest();
    var pool = gxWordPool();
    var html = '<div class="gx-scr">';
    html += '<div class="gx-bar"><button class="gx-exit" data-action="game-exit">‹ 홈으로</button>' +
      '<span class="gx-name">🎮 게임 챌린지</span></div>';
    html += '<div class="gx-hub-head"><h1>배운 단어로 한 판</h1>' +
      '<p>지금 쓸 수 있는 단어 <b>' + gxNum(pool.list.length) + '개</b>에서 출제해요.<br>' +
      '학습 기록은 그대로 두고, 최고 점수만 이 기기에 저장됩니다.</p></div>';
    for (var i = 0; i < GX_KINDS.length; i++) {
      var k = GX_KINDS[i];
      var m = GX_META[k];
      var b = best[k];
      html += '<button class="gx-hub-item" data-action="gx-start" data-game="' + k + '">' +
        '<span class="gx-hub-top"><span class="gx-hub-icon" aria-hidden="true">' + m.icon + '</span>' +
        '<span class="gx-hub-name">' + m.name + '</span>' +
        '<span class="gx-hub-best">최고 ' + (b.score ? gxNum(b.score) : '—') + '</span></span>' +
        '<span class="gx-hub-sub">' + m.short + (b.combo ? ' · 최고 콤보 ×' + b.combo : '') + '</span></button>';
    }
    html += '<button class="gx-hub-item" data-action="gx-rank">' +
      '<span class="gx-hub-top"><span class="gx-hub-icon" aria-hidden="true">🏆</span>' +
      '<span class="gx-hub-name">유저 랭킹</span>' +
      '<span class="gx-hub-best">상위 20명</span></span>' +
      '<span class="gx-hub-sub">게임별로 다른 사람 기록과 겨루기 · 내 순위 확인</span></button>';
    html += '<p class="gx-hub-note">점수는 정답 콤보로 올라가요. 하트를 다 잃거나 시간이 끝나면 한 판이 끝납니다.</p>';
    html += '</div>';
    return html;
  }

  function gxHubCardHTML() {
    var best = gxBest();
    var pool = gxWordPool();
    var html = '<section class="gx-card" aria-label="게임 챌린지">' +
      '<div class="gx-card-top"><span class="gx-card-kicker">🎮 GAME CHALLENGE</span>' +
      '<span class="gx-card-badge">TEST MODE</span></div>' +
      '<p class="gx-card-title">배운 단어로 3가지 아케이드</p>' +
      '<p class="gx-card-sub">지금 쓸 수 있는 ' + gxNum(pool.list.length) + '개 단어에서 출제 · 학습 기록은 그대로</p>' +
      '<div class="gx-row">';
    for (var i = 0; i < GX_KINDS.length; i++) {
      var k = GX_KINDS[i];
      var m = GX_META[k];
      html += '<button class="gx-chip" data-action="open-game" data-game="' + k + '" aria-label="' + m.name + ' 시작">' +
        '<i aria-hidden="true">' + m.icon + '</i><b>' + m.chip + '</b>' +
        '<em>' + (best[k].score ? '최고 ' + gxNum(best[k].score) : '도전!') + '</em></button>';
    }
    html += '</div></section>';
    return html;
  }

  function gxGameBarHTML(name) {
    return '<div class="gx-bar">' +
      '<button class="gx-exit" data-action="game-hub">‹ 게임 목록</button>' +
      '<span class="gx-name">' + name + '</span>' +
      '<button class="gx-exit" data-action="game-exit">홈으로</button>' +
      '</div>';
  }

  /* ── 💣 3목숨 서바이벌 ─────────────────────── */

  function gxStartSurvival() {
    var pool = gxWordPool();
    if (pool.list.length < 4) { toast('게임에 쓸 단어가 아직 모자라요.'); renderGameHub(); return; }
    gx = {
      kind: 'survival', pool: pool, hp: 3, hpMax: 3, score: 0, combo: 0, peak: 0,
      best: gxBest().survival.score, q: null, lock: false, over: false, running: true,
      timers: [], lastId: '', got: 0, miss: 0
    };
    gxNextSurvival();
  }

  function gxNextSurvival() {
    if (!gx || gx.kind !== 'survival' || gx.over) return;
    gx.q = gxQuestion(gx.pool, gx.lastId);
    if (!gx.q) { gxOver(); return; }
    gx.lastId = gx.q.w.id;
    gx.lock = false;
    renderGame();
  }

  function gxSurvivalHTML() {
    var g = gx;
    var w = g.q ? g.q.w : null;
    if (!w) return '';
    var html = '<div class="gx-scr">';
    html += gxGameBarHTML('💣 3목숨 서바이벌');
    html += '<div class="gx-hud">' +
      '<div><b id="gx-score">' + gxNum(g.score) + '</b><span>SCORE</span></div>' +
      '<div><b id="gx-combo">×' + gxComboMult(g.combo) + '</b><span>COMBO ' + g.combo + '</span></div>' +
      '<div><b id="gx-best">' + gxNum(g.best) + '</b><span>BEST</span></div>' +
      '</div>';
    html += '<div class="gx-arena">' +
      '<span class="gx-kicker">이 단어의 뜻은?</span>' +
      '<p class="gx-word" id="gx-word">' + esc(w.word) + '</p>' +
      (w.phonetic ? '<span class="gx-phon">/' + esc(w.phonetic) + '/</span>' : '') +
      '</div>';
    html += '<div class="gx-opts" id="gx-opts">';
    for (var i = 0; i < g.q.ids.length; i++) {
      var ow = WORD_MAP[g.q.ids[i]];
      html += '<button class="gx-opt" data-action="gx-opt" data-opt="' + i + '">' +
        '<i aria-hidden="true">' + String.fromCharCode(65 + i) + '</i><span>' + esc(ow ? ow.meaning : '') + '</span></button>';
    }
    html += '</div>';
    html += '<p class="gx-tip">연속 정답이면 콤보 배수(×2 · ×3 · ×4)로 점수가 커져요 · 하트 3개를 다 잃으면 끝</p>';
    html += '<div style="margin-top:10px">' + gxHeartsHTML(g.hp, g.hpMax, false) + '</div>';
    html += '</div>';
    return html;
  }

  function gxComboMult(combo) {
    if (combo >= 10) return 4;
    if (combo >= 6) return 3;
    if (combo >= 3) return 2;
    return 1;
  }

  function gxPaintHud() {
    if (!gx) return;
    var s = document.getElementById('gx-score');
    if (s) s.textContent = gxNum(gx.score);
    var c = document.getElementById('gx-combo');
    if (c) {
      c.textContent = '×' + gxComboMult(gx.combo);
      var lab = c.parentNode ? c.parentNode.querySelector('span') : null;
      if (lab) lab.textContent = 'COMBO ' + gx.combo;
    }
    var h = document.getElementById('gx-hearts');
    if (h) h.outerHTML = gxHeartsHTML(gx.hp, gx.hpMax, false);
  }

  function gxAnswerSurvival(opt) {
    var g = gx;
    if (!g || g.kind !== 'survival' || g.over || g.lock || !g.q) return;
    var picked = g.q.ids[opt];
    if (!picked) return;
    g.lock = true;
    var right = (picked === g.q.w.id);
    var nodes = document.querySelectorAll('#gx-opts .gx-opt');
    for (var i = 0; i < nodes.length && i < g.q.ids.length; i++) {
      if (g.q.ids[i] === g.q.w.id) nodes[i].className = 'gx-opt is-correct';
      else if (g.q.ids[i] === picked) nodes[i].className = 'gx-opt is-wrong';
      else nodes[i].className = 'gx-opt is-dim';
    }
    if (right) {
      g.combo += 1;
      if (g.combo > g.peak) g.peak = g.combo;
      var mult = gxComboMult(g.combo);
      var gain = 10 * mult;
      g.score += gain;
      g.got += 1;
      gxPaintHud();
      gxPop('+' + gain + (mult > 1 ? ' ×' + mult : ''), false);
      sfxPlay('hit');
      if (g.combo === 3 || g.combo === 6 || g.combo === 10) sfxPlay('combo');
      gxLater(gxNextSurvival, 420);
      return;
    }
    g.hp -= 1;
    g.combo = 0;
    g.miss += 1;
    gxPaintHud();
    sfxPlay('miss');
    gxPop('MISS', true);
    if (g.hp <= 0) gxLater(gxOver, 900);
    else gxLater(gxNextSurvival, 880);
  }

  /* ── 🌧️ 떨어지는 단어 막기 ─────────────────── */

  function gxStartDefense() {
    var pool = gxWordPool();
    if (pool.list.length < 4) { toast('게임에 쓸 단어가 아직 모자라요.'); renderGameHub(); return; }
    gx = {
      kind: 'defense', pool: pool, hp: 3, hpMax: 3, score: 0, combo: 0, peak: 0,
      best: gxBest().defense.score, hits: 0, wave: 1, q: null, card: null,
      raf: null, timers: [], last: 0, running: true, paused: false, over: false,
      fieldH: 0, cardH: 0, lock: false, lastId: '', got: 0, miss: 0, autoPaused: false
    };
    gxNextDefense();
  }

  function gxNextDefense() {
    var g = gx;
    if (!g || g.kind !== 'defense' || g.over) return;
    g.q = gxQuestion(g.pool, g.lastId);
    if (!g.q) { gxOver(); return; }
    g.lastId = g.q.w.id;
    g.lock = false;
    var dur = 5400 - Math.min(3200, g.hits * 130 + (g.wave - 1) * 280);
    if (dur < 2000) dur = 2000;
    g.card = { y: 0, dur: dur };
    renderGame();
    gxDefMeasure();
    if (!g.paused) gxDefLoopStart();
  }

  function gxDefMeasure() {
    if (!gx || gx.kind !== 'defense') return;
    var f = document.getElementById('df-field');
    var c = document.getElementById('df-card');
    if (f) gx.fieldH = f.clientHeight || 0;
    if (c) gx.cardH = c.offsetHeight || 0;
  }

  function gxDefLoopStart() {
    var g = gx;
    if (!g || g.kind !== 'defense' || g.over) return;
    gxDefLoopStop();
    g.last = 0;
    g.raf = window.requestAnimationFrame(gxDefFrame);
  }

  function gxDefLoopStop() {
    if (gx && gx.raf) {
      try { window.cancelAnimationFrame(gx.raf); } catch (e) {}
      gx.raf = null;
    }
  }

  function gxDefFrame(ts) {
    var g = gx;
    if (!g || g.kind !== 'defense' || g.over || g.paused) { gxDefLoopStop(); return; }
    var el = document.getElementById('df-card');
    if (!el || !g.card) { gxDefLoopStop(); return; }
    if (!g.last) g.last = ts;
    var dt = ts - g.last;
    g.last = ts;
    if (dt < 0) dt = 0;
    if (dt > 240) dt = 240;              /* 화면이 잠깐 멈췄다 돌아와도 카드가 순간이동하지 않게 */
    if (!g.fieldH) gxDefMeasure();
    var room = g.fieldH - g.cardH - 26;
    if (room < 30) room = 30;
    g.card.y += room * dt / g.card.dur;
    if (g.card.y >= room) {
      g.card.y = room;
      el.style.transform = 'translateY(' + room.toFixed(1) + 'px)';
      gxDefLeak();
      return;
    }
    el.style.transform = 'translateY(' + g.card.y.toFixed(1) + 'px)';
    g.raf = window.requestAnimationFrame(gxDefFrame);
  }

  function gxDefenseHTML() {
    var g = gx;
    var w = g.q ? g.q.w : null;
    if (!w) return '';
    var html = '<div class="gx-scr">';
    html += gxGameBarHTML('🌧️ 떨어지는 단어 막기');
    html += '<div class="gx-hud">' +
      '<div><b id="gx-score">' + gxNum(g.score) + '</b><span>SCORE</span></div>' +
      '<div><b id="gx-combo">×' + gxComboMult(g.combo) + '</b><span>COMBO ' + g.combo + '</span></div>' +
      '<div><b id="gx-wave">W' + g.wave + '</b><span>WAVE</span></div>' +
      '</div>';
    html += '<div class="df-field" id="df-field">' +
      '<div class="df-floor"></div><div class="df-line"></div>' +
      '<div class="df-card" id="df-card"><b>' + esc(w.word) + '</b>' +
      (w.phonetic ? '<i>/' + esc(w.phonetic) + '/</i>' : '') + '</div>' +
      '<div class="df-pause" id="df-pause" hidden><b>일시정지</b><span>계속하려면 아래 버튼을 눌러 주세요</span></div>' +
      '</div>';
    html += '<div class="df-opts" id="df-opts">';
    for (var i = 0; i < g.q.ids.length; i++) {
      var ow = WORD_MAP[g.q.ids[i]];
      html += '<button class="gx-opt" data-action="gx-opt" data-opt="' + i + '">' +
        '<i aria-hidden="true">' + String.fromCharCode(65 + i) + '</i><span>' + esc(ow ? ow.meaning : '') + '</span></button>';
    }
    html += '</div>';
    html += '<div style="display:flex;align-items:center;gap:8px;margin-top:10px">' +
      gxHeartsHTML(g.hp, g.hpMax, false) +
      '<button class="gx-exit" style="margin-left:auto" data-action="' + (g.paused ? 'gx-resume' : 'gx-pause') + '">' +
      (g.paused ? '▶ 계속' : '⏸ 일시정지') + '</button></div>';
    html += '<p class="gx-tip">바닥선에 닿기 전에 알맞은 뜻을 누르세요 · 맞힐수록 카드가 빨라져요</p>';
    html += '</div>';
    return html;
  }

  function gxPauseDefense(pause, auto) {
    var g = gx;
    if (!g || g.kind !== 'defense' || g.over) return;
    g.paused = !!pause;
    if (auto) g.autoPaused = !!pause;
    if (g.paused) {
      gxDefLoopStop();
    } else {
      g.autoPaused = false;
      if (!g.card) gxNextDefense();
      else gxDefLoopStart();
    }
    var ov = document.getElementById('df-pause');
    if (ov) ov.hidden = !g.paused;
    var btn = document.querySelector('[data-action="gx-pause"],[data-action="gx-resume"]');
    if (btn) {
      btn.setAttribute('data-action', g.paused ? 'gx-resume' : 'gx-pause');
      btn.textContent = g.paused ? '▶ 계속' : '⏸ 일시정지';
    }
  }

  function gxAnswerDefense(opt) {
    var g = gx;
    if (!g || g.kind !== 'defense' || g.over || g.paused || g.lock || !g.q) return;
    var picked = g.q.ids[opt];
    if (!picked) return;
    var nodes = document.querySelectorAll('#df-opts .gx-opt');
    var right = (picked === g.q.w.id);
    if (!right) {
      g.combo = 0;
      g.lock = true;
      if (nodes[opt]) nodes[opt].className = 'gx-opt is-wrong';
      sfxPlay('miss');
      gxPaintHud();
      gxLater(function () { if (gx && gx.kind === 'defense') gx.lock = false; }, 260);
      return;
    }
    g.lock = true;
    gxDefLoopStop();
    if (nodes[opt]) nodes[opt].className = 'gx-opt is-correct';
    for (var i = 0; i < nodes.length; i++) if (i !== opt) nodes[i].className = 'gx-opt is-dim';
    var card = document.getElementById('df-card');
    if (card) card.className = 'df-card is-pop';
    g.combo += 1;
    if (g.combo > g.peak) g.peak = g.combo;
    var mult = gxComboMult(g.combo);
    var gain = 10 * mult;
    g.score += gain;
    g.hits += 1;
    g.got += 1;
    var wave = 1 + Math.floor(g.hits / 5);
    if (wave > g.wave) { g.wave = wave; }
    gxPaintHud();
    gxPop('+' + gain + (mult > 1 ? ' ×' + mult : ''), false);
    sfxPlay('hit');
    if (g.combo === 3 || g.combo === 6 || g.combo === 10) sfxPlay('combo');
    gxLater(gxNextDefense, 300);
  }

  function gxDefLeak() {
    var g = gx;
    if (!g || g.kind !== 'defense' || g.over) return;
    gxDefLoopStop();
    g.hp -= 1;
    g.combo = 0;
    g.miss += 1;
    g.lock = true;
    var card = document.getElementById('df-card');
    if (card) card.className = 'df-card is-leak';
    sfxPlay('miss');
    gxPop('BREAK', true);
    gxPaintHud();
    if (g.hp <= 0) gxLater(gxOver, 800);
    else gxLater(gxNextDefense, 820);
  }

  /* ── ⚡ 스피드 짝 맞추기 (게임 챌린지) ──────── */

  function gxStartMatch() {
    var pool = gxWordPool();
    if (pool.list.length < 8) { toast('짝 맞추기에는 단어가 조금 더 필요해요.'); renderGameHub(); return; }
    gx = {
      kind: 'match', pool: pool, score: 0, combo: 0, peak: 0, boards: 0,
      best: gxBest().match.score, ids: [], wOrder: [], mOrder: [], matched: {},
      selSide: '', selId: '', total: 30000, left: 30000, timer: null, last: 0,
      running: true, over: false, timers: [], got: 0, miss: 0, lastId: ''
    };
    gxMatchNewBoard();
  }

  function gxMatchNewBoard() {
    var g = gx;
    if (!g || g.kind !== 'match') return;
    var picked = [];
    var guard = 0;
    while (picked.length < 4 && guard < 200) {
      guard++;
      var w = gxPickWord(gxTargetList(g.pool), picked.length ? picked[picked.length - 1].id : g.lastId);
      if (!w) break;
      var dup = false;
      for (var i = 0; i < picked.length; i++) if (picked[i].id === w.id) dup = true;
      if (dup) continue;
      picked.push(w);
    }
    if (picked.length < 2) { gxOver(); return; }
    g.ids = [];
    for (var j = 0; j < picked.length; j++) g.ids.push(picked[j].id);
    g.lastId = picked[picked.length - 1].id;
    g.wOrder = shuffleIds(g.ids.slice());
    g.mOrder = shuffleIds(g.ids.slice());
    g.matched = {};
    g.selSide = '';
    g.selId = '';
    renderGame();
    gxMatchClockStart();
  }

  function gxMatchClockStart() {
    var g = gx;
    if (!g || g.kind !== 'match') return;
    if (g.timer) { clearInterval(g.timer); g.timer = null; }
    g.last = ttNow();
    g.timer = setInterval(gxMatchTick, 100);
  }

  function gxMatchTick() {
    var g = gx;
    if (!g || g.kind !== 'match' || g.over) {
      if (g && g.timer) { clearInterval(g.timer); g.timer = null; }
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) { g.last = ttNow(); return; }
    if (sheetMode) { g.last = ttNow(); return; }
    var now = ttNow(), dt = now - g.last;
    g.last = now;
    if (!(dt > 0)) return;
    g.left -= dt;
    if (g.left <= 0) {
      g.left = 0;
      gxMatchPaint();
      clearInterval(g.timer);
      g.timer = null;
      gxOver();
      return;
    }
    gxMatchPaint();
  }

  function gxMatchPaint() {
    var g = gx;
    if (!g) return;
    var pct = g.total ? Math.max(0, Math.min(100, g.left / g.total * 100)) : 0;
    var fill = document.getElementById('gm-fill');
    if (fill) fill.style.width = pct.toFixed(2) + '%';
    var sec = document.getElementById('gm-sec');
    if (sec) sec.textContent = String(Math.max(0, Math.ceil(g.left / 1000)));
  }

  function gxMatchHTML() {
    var g = gx;
    var html = '<div class="gx-scr">';
    html += gxGameBarHTML('⚡ 스피드 짝 맞추기');
    html += '<div class="gx-hud">' +
      '<div><b id="gx-score">' + gxNum(g.score) + '</b><span>SCORE</span></div>' +
      '<div><b>' + (g.boards + 1) + '</b><span>ROUND</span></div>' +
      '<div><b id="gx-best">' + gxNum(g.best) + '</b><span>BEST</span></div>' +
      '</div>';
    html += '<div class="mt-top" style="margin-top:11px"><span class="mt-kicker">⚡ SPEED MATCH</span>' +
      '<span class="mt-badge">' + g.ids.length + '쌍</span>' +
      '<span class="mt-clock" id="gm-clock" style="margin-left:auto;display:inline-flex"><b id="gm-sec">' + Math.ceil(Math.max(0, g.left) / 1000) + '</b>s</span></div>' +
      '<div class="mt-track" style="margin:8px 0 10px"><i id="gm-fill" style="width:' + (g.total ? Math.max(0, Math.min(100, g.left / g.total * 100)).toFixed(2) : 100) + '%"></i></div>';
    html += '<div class="mt-board"><div class="mt-col">';
    for (var i = 0; i < g.wOrder.length; i++) {
      var ww = WORD_MAP[g.wOrder[i]];
      if (ww) html += gxTileHTML('w', ww.id, ww.word);
    }
    html += '</div><div class="mt-col">';
    for (var j = 0; j < g.mOrder.length; j++) {
      var mw = WORD_MAP[g.mOrder[j]];
      if (mw) html += gxTileHTML('m', mw.id, mw.meaning);
    }
    html += '</div></div>';
    html += '<p class="gx-tip">짝을 맞히면 +100 · 판을 다 지우면 보너스와 함께 새 판 · 잘못 이으면 2초 감점</p>';
    html += '</div>';
    return html;
  }

  function gxTileHTML(side, id, text) {
    var g = gx;
    var cls = 'mt-tile mt-' + side;
    var done = !!(g && g.matched[id]);
    if (done) cls += ' is-done';
    if (g && g.selSide === side && g.selId === id) cls += ' is-sel';
    return '<button class="' + cls + '" data-action="gm-pick" data-side="' + side + '" data-id="' + esc(id) + '"' +
      (done ? ' disabled' : '') + '>' + (done ? '<span class="mt-mark" aria-hidden="true">✓</span>' : '') +
      '<span>' + esc(text) + '</span></button>';
  }

  function gxMatchPick(side, id) {
    var g = gx;
    if (!g || g.kind !== 'match' || g.over || !WORD_MAP[id] || g.matched[id]) return;
    if (!g.selSide) { g.selSide = side; g.selId = id; sfxPlay('tick'); renderGame(); return; }
    if (g.selSide === side) {
      if (g.selId === id) { g.selSide = ''; g.selId = ''; }
      else { g.selSide = side; g.selId = id; }
      renderGame();
      return;
    }
    var wordId = (side === 'w') ? id : g.selId;
    var otherId = (side === 'w') ? g.selId : id;
    g.selSide = '';
    g.selId = '';
    if (wordId === otherId) {
      g.matched[wordId] = 1;
      g.combo += 1;
      if (g.combo > g.peak) g.peak = g.combo;
      g.score += 100 + (gxComboMult(g.combo) - 1) * 20;
      g.got += 1;
      sfxPlay('hit');
      if (countKeys(g.matched) >= g.ids.length) {
        g.boards += 1;
        g.score += 300;
        g.left = Math.min(45000, g.left + 6000);
        gxPop('ROUND CLEAR +300', false);
        sfxPlay('combo');
        gxLater(gxMatchNewBoard, 420);
        renderGame();
        return;
      }
      renderGame();
      return;
    }
    g.combo = 0;
    g.left = Math.max(0, g.left - 2000);
    g.miss += 1;
    sfxPlay('miss');
    gxPop('-2s', true);
    renderGame();
  }

  /* ── 게임 끝 · 결과 ─────────────────────────── */

  function gxOver() {
    var g = gx;
    if (!g || g.over) return;
    g.over = true;
    g.running = false;
    if (g.raf) { try { window.cancelAnimationFrame(g.raf); } catch (e) {} g.raf = null; }
    if (g.timer) { clearInterval(g.timer); g.timer = null; }
    var rec = gxSaveBest(g.kind, g.score, g.peak);
    g.rec = rec;
    sfxPlay('levelup');
    renderGame();
    /* 🏆 유저 랭킹 — 한 판이 끝나면 점수를 서버로 보낸다(leaderboard.js).
       오프라인이거나 실패해도 게임 흐름은 그대로 두고 조용히 큐에 남긴다. */
    try { if (window.RV_LB && window.RV_LB.submit) window.RV_LB.submit(g.kind, g.score, g.peak); } catch (e_lb) {}
  }

  function gxOverHTML() {
    var g = gx;
    var m = GX_META[g.kind] || { name: '게임', icon: '🎮' };
    var rec = g.rec || { best: g.best || 0, bestCombo: 0, isNew: false };
    var html = '<div class="gx-scr">';
    html += gxGameBarHTML(m.icon + ' ' + m.name);
    html += '<div class="gx-over">' +
      '<span class="ov-kicker">GAME OVER</span>' +
      '<p class="ov-title">' + (g.kind === 'match' ? '시간이 다 됐어요!' : '하트를 다 잃었어요') + '</p>' +
      '<div class="ov-score">' + gxNum(g.score) + '</div><span class="ov-unit">POINT</span>' +
      (rec.isNew ? '<br><span class="ov-new">🏆 최고 점수 갱신!</span>' : '') +
      '<div class="ov-grid">' +
        '<div><b>' + gxNum(rec.best) + '</b><span>최고 점수</span></div>' +
        '<div><b>×' + (g.peak || 0) + '</b><span>최고 콤보</span></div>' +
        '<div><b>' + gxNum(g.got || 0) + '</b><span>정답</span></div>' +
      '</div>' +
      '<div class="stack">' +
        '<button class="btn primary" data-action="gx-again">한 판 더</button>' +
        '<button class="btn ghost" data-action="gx-rank">🏆 유저 랭킹 보기</button>' +
        '<button class="btn ghost" data-action="game-hub">다른 게임 고르기</button>' +
        '<button class="btn ghost" data-action="game-exit">홈으로</button>' +
      '</div>' +
      '</div></div>';
    return html;
  }

  /* ── 게임 화면 공통 액션 ──────────────────── */

  function gameAction(name, el) {
    if (name === 'open-game') { openGame(el.getAttribute('data-game') || ''); return true; }
    if (name === 'game-exit') { exitGame(); return true; }
    if (name === 'game-hub') { gxStop(); renderGameHub(); return true; }
    if (name === 'gx-start') { startGame(el.getAttribute('data-game') || ''); return true; }
    if (name === 'gx-again') { if (gx) startGame(gx.kind); return true; }
    if (name === 'gx-rank') {
      if (window.RV_LB && window.RV_LB.open) window.RV_LB.open(el.getAttribute('data-game') || '');
      else toast('랭킹을 준비하고 있어요.');
      return true;
    }
    if (name === 'gx-opt') { gxAnswer(Number(el.getAttribute('data-opt'))); return true; }
    if (name === 'gx-pause') { gxPauseDefense(true, false); return true; }
    if (name === 'gx-resume') { gxPauseDefense(false, false); return true; }
    if (name === 'gm-pick') { gxMatchPick(el.getAttribute('data-side'), el.getAttribute('data-id')); return true; }
    if (name === 'mt-pick') { matchPick(el.getAttribute('data-side'), el.getAttribute('data-id')); return true; }
    return false;
  }

  function gxAnswer(opt) {
    if (!gx) return;
    if (gx.kind === 'survival') gxAnswerSurvival(opt);
    else if (gx.kind === 'defense') gxAnswerDefense(opt);
  }

  /* 화면이 다시 보이면 떨어지는 카드도 다시 흐른다(자동 일시정지였으면 계속). */
  try {
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (!gx || gx.kind !== 'defense' || gx.over) return;
        if (document.hidden) {
          if (gx.running && !gx.paused) gxPauseDefense(true, true);
        } else if (gx.autoPaused) {
          gxPauseDefense(false, false);
        }
      });
    }
  } catch (e_gxvis) {}

  /* 검증·디버깅용 읽기 전용 창구 (효과음 기록 window.RV_SFX_LOG와 같은 결) */
  try {
    if (typeof window !== 'undefined') {
      window.RV_GAME = {
        state: function () {
          if (!gx) return null;
          return {
            kind: gx.kind, hp: gx.hp, hpMax: gx.hpMax, score: gx.score, combo: gx.combo,
            peak: gx.peak, over: !!gx.over, paused: !!gx.paused, raf: !!gx.raf,
            timer: !!gx.timer, card: gx.card ? { y: Math.round(gx.card.y), dur: gx.card.dur } : null,
            q: gx.q ? gx.q.w.id : '', got: gx.got, boards: gx.boards || 0, hits: gx.hits || 0,
            wave: gx.wave || 0, left: gx.left || 0,
            /* 보기 중 정답 위치 — 화면 검수·자동 검증에서 정답을 골라 쓰는 데만 쓴다. */
            right: (gx.q && gx.q.ids) ? gx.q.ids.indexOf(gx.q.w.id) : -1
          };
        },
        best: gxBest,
        pool: function () { return gxWordPool().list.length; }
      };
    }
  } catch (e_rvgame) {}


  /* ═══════════════ 9-b. PRO 이용권 화면 ═══════════════ */

  /* 무료 이용자가 막힌 복습 구간: 7·14·30일(장기기억) */
  function lockedBucket(key) {
    return !isPro() && (key === 'd7' || key === 'd14' || key === 'd30');
  }

  function proFeatureRowsHTML(feature) {
    var html = '<div class="pro-list">';
    for (var i = 0; i < PRO_FEATURES.length; i++) {
      var f = PRO_FEATURES[i];
      var on = isPro();
      html += '<div class="pro-item' + (feature && feature === f.key ? ' hl' : '') + (on ? ' on' : '') + '">' +
        '<span class="pro-item-mark">' + (on ? SVG_HEART : SVG_LOCK) + '</span>' +
        '<span class="pro-item-body"><b>' + f.title + '</b><em>' + f.desc + '</em></span>' +
        (on ? '<span class="pro-item-tag">포함</span>' : '') +
        '</div>';
    }
    html += '</div>';
    return html;
  }

  function proHeroHTML() {
    if (isPro()) {
      return '<div class="pro-hero on">' +
        '<div class="pro-mascot"><img src="silver-heart.jpg" alt="실버 픽셀 하트" decoding="async"></div>' +
        '<div class="pro-hero-body"><p class="pro-kicker">PRO ACTIVE</p>' +
        '<h2 class="pro-title">' + (isLifetime() ? 'PRO 이용권 · 기간 제한 없음' : 'PRO 이용 중 · 남은 기간 D-' + daysLeft()) + '</h2>' +
        '<p class="pro-sub">전체 ' + numTxt(baseWordCount()) + '단어와 모든 기능이 열려 있어요.' +
        (isLifetime()
          ? '<br>기간 제한 없음 · 만료일 없음'
          : (licenseExpiryText() ? '<br>' + licenseExpiryText() + '까지 · 등록일 ' + licenseDateText() : '')) +
        '</p></div></div>';
    }
    if (licenseExpired()) {
      return '<div class="pro-hero expired">' +
        '<div class="pro-mascot"><img src="silver-heart.jpg" alt="실버 픽셀 하트" decoding="async">' +
        '<span class="pro-lock">' + SVG_LOCK + '</span></div>' +
        '<div class="pro-hero-body"><p class="pro-kicker">TERM EXPIRED</p>' +
        '<h2 class="pro-title">3개월 이용권 기간이 만료되었습니다</h2>' +
        '<p class="pro-sub">' + (licenseExpiryText() ? licenseExpiryText() + '에 기간이 끝났어요. ' : '') +
        '새 이용권을 입력해 주세요.</p></div></div>';
    }
    return '<div class="pro-hero">' +
      '<div class="pro-mascot"><img src="silver-heart.jpg" alt="실버 픽셀 하트" decoding="async">' +
      '<span class="pro-lock">' + SVG_LOCK + '</span></div>' +
      '<div class="pro-hero-body"><p class="pro-kicker">FREE TRIAL · ' + freeLevelKo() + ' ' + FREE_WORD_LIMIT + '단어</p>' +
      '<h2 class="pro-title">전체 ' + numTxt(baseWordCount()) + '단어를 열어요</h2>' +
      '<p class="pro-sub">지금은 ' + freeLevelKo() + ' ' + WORDS.length + '단어로 학습·시험·단기 복습을 해 볼 수 있어요. ' +
      '3개월(90일) 이용권을 등록하면 전체가 열립니다.</p></div></div>';
  }

  function proBuyHTML() {
    if (isPro()) return '';
    /* Play 결제가 가능한 환경(플레이 스토어 앱)에서만 나타난다. 그때는 구글 폼 링크를 아래로 내린다. */
    if (playReady()) {
      var priceTxt = playPriceText();
      var html = '<button class="btn primary pro-buy play-buy" data-action="play-buy"' +
        (play.busy ? ' disabled aria-busy="true"' : '') + '>Google Play로 결제' +
        (priceTxt ? ' · ' + esc(priceTxt) : '') + '</button>' +
        '<p class="play-note">' + PLAY_REFUND_NOTE + '</p>';
      if (play.msg) {
        html += '<p class="play-msg' + (play.msgType === 'err' ? ' bad' : '') + '" role="status">' + esc(play.msg) + '</p>';
      }
      if (PRO_BUY_URL) {
        html += '<a class="btn ghost small pro-buy pro-buy-alt" data-action="buy" href="' + esc(PRO_BUY_URL) + '" target="_blank" rel="noopener">' +
          'PRO 이용권 구매 (3개월 · 19,900원)</a>';
      }
      return html;
    }
    if (PRO_BUY_URL) {
      return '<a class="btn primary pro-buy" data-action="buy" href="' + esc(PRO_BUY_URL) + '" target="_blank" rel="noopener">PRO 이용권 구매 (3개월 · 19,900원)</a>';
    }
    return '<div class="pro-soon"><b>판매처 연결 준비 중입니다</b>' +
      '<span>3개월(90일) 이용권입니다. 크몽·리틀리 판매 페이지가 열리면 이 자리에서 바로 구매할 수 있어요. ' +
      '이미 코드를 받으셨다면 아래에 등록해 주세요.</span></div>';
  }

  function proCodeHTML() {
    if (isPro()) return '';
    return '<p class="sheet-label">이용권 코드가 있으신가요?</p>' +
      '<div class="code-row">' +
      '<input id="pro-code-input" class="time-input code-input" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="24" placeholder="RV-XXXX-XXXX" aria-label="이용권 코드">' +
      '<button class="btn ghost small" data-action="apply-code">등록</button></div>' +
      '<p id="pro-code-msg" class="code-msg" role="status"></p>';
  }

  function proSheetHTML(feature) {
    var html = '';
    html += proHeroHTML();
    html += proFeatureRowsHTML(feature);
    html += proBuyHTML();
    html += proCodeHTML();
    if (isPro()) {
      html += '<p class="sheet-note">' +
        (isLifetime()
          ? '기간 제한 없는 이용권으로 등록되어 있어요. '
          : '이용권은 이 기기의 브라우저에 저장되어 ' + licenseExpiryText() + '까지 열립니다(남은 기간 D-' + daysLeft() + '). 기간이 끝나면 새 코드를 등록해 주세요. ') +
        '학습 기록은 설정의 JSON 백업으로 옮길 수 있어요.</p>';
    } else if (licenseExpired()) {
      html += '<p class="sheet-note">무료 체험 기록과 학습 기록은 그대로 남아 있어요. 새 3개월 이용권 코드를 등록하면 전체 ' +
        numTxt(baseWordCount()) + '단어가 다시 열립니다.</p>';
    } else {
      html += '<p class="sheet-note">무료 체험 기록은 그대로 남아 있어요. 3개월 이용권을 등록하면 이어서 전체 단어를 배울 수 있습니다.</p>';
    }
    html += '<div class="legal-links in-sheet">' +
      '<button class="link" data-action="open-terms">이용약관 · 환불정책</button>' +
      '<span class="dot" aria-hidden="true">·</span>' +
      '<button class="link" data-action="open-privacy">개인정보 처리방침</button></div>';
    return html;
  }

  function openProSheet(feature) {
    sheetMode = 'pro';
    proSheetFeature = feature || '';
    if (!isPro()) trackEvent('vocab-pro-wall');
    document.getElementById('sheet-title').textContent = isPro() ? 'PRO 이용권' : '🔒 PRO 이용권';
    document.getElementById('sheet-body').innerHTML = proSheetHTML(feature || '');
    showSheet();
    bindProCodeInput();
  }

  function submitProCode() {
    var input = document.getElementById('pro-code-input');
    var res = applyProCode(input ? input.value : '');
    if (res.ok) {
      openProSheet('');
      toast(res.msg);
      return;
    }
    var box = document.getElementById('pro-code-msg');
    if (box) { box.textContent = res.msg; box.className = 'code-msg bad'; }
    if (input) { try { input.focus(); } catch (e) {} }
  }

  /* 설정 시트의 이용권 줄 */
  function proSettingsRowHTML() {
    if (isPro()) {
      return '<button class="setting-row pro-row" data-action="open-pro">' +
        '<span>' + SVG_HEART + ' ' + (isLifetime() ? 'PRO 이용권 <b class="pro-on">기간 제한 없음</b>'
          : 'PRO 이용 중 <b class="pro-on">D-' + daysLeft() + '</b>') + '</span><b>정보 ›</b></button>' +
        (isLifetime() ? '' : '<p class="sheet-note" style="margin-top:6px;">' + licenseExpiryText() + '까지 이용할 수 있어요. 기간이 끝나면 새 코드를 등록해 주세요.</p>');
    }
    if (licenseExpired()) {
      return '<button class="setting-row pro-row expired" data-action="open-pro">' +
        '<span>' + SVG_LOCK + ' 3개월 이용권 <b class="pro-expired">기간 만료</b></span><b>새 코드 ›</b></button>' +
        '<p class="sheet-note" style="margin-top:6px;">3개월 이용권 기간이 만료되었습니다. 새 이용권을 입력해 주세요.</p>';
    }
    return '<button class="setting-row pro-row" data-action="open-pro">' +
      '<span>' + SVG_LOCK + ' 무료 체험 <b>' + freeLevelKo() + ' ' + WORDS.length + '단어</b></span><b>PRO 안내 ›</b></button>' +
      '<button class="setting-row" data-action="open-pro"><span>3개월 이용권 코드 등록</span><b>입력 ›</b></button>';
  }

  /* 홈 상단 체험 안내 / PRO 사용 중 표시 */
  function trialStripHTML() {
    if (isPro()) {
      return '<div class="pro-on-strip">' + SVG_HEART +
        (isLifetime()
          ? '<b>PRO</b> 전체 ' + numTxt(baseWordCount()) + '단어 · 기간 제한 없음'
          : '<b>PRO</b> 이용 중 · 남은 기간 <b>D-' + daysLeft() + '</b><span>' + licenseExpiryText() + '까지</span>') +
        '</div>';
    }
    if (licenseExpired()) {
      return '<button class="trial-strip expired" data-action="open-pro">' + SVG_LOCK +
        '<span class="ts-txt"><b>기간 만료</b> 3개월 이용권 기간이 만료되었습니다. 새 이용권을 입력해 주세요.</span>' +
        '<span class="ts-go">등록 ›</span></button>';
    }
    var learned = learnedIds().length;
    return '<button class="trial-strip" data-action="open-pro">' + SVG_LOCK +
      '<span class="ts-txt"><b>무료 체험</b> ' + freeLevelKo() + ' ' + WORDS.length + '단어 · ' + learned + '/' + WORDS.length + ' 학습</span>' +
      '<span class="ts-go">전체 ' + numTxt(baseWordCount()) + ' ›</span></button>';
  }

  /* 홈·학습의 큰 PRO 카드 (무료일 때만) */
  function proCardHTML() {
    if (isPro() || licenseExpired()) return '';
    var html = '<section class="pro-card">' +
      '<div class="pro-card-top"><span class="pro-card-kicker">' + SVG_SPARK + 'PRO 이용권</span>' +
      '<span class="pro-card-badge">3개월 이용권</span></div>' +
      '<h2 class="pro-card-title">외운 단어를<br>한 달 뒤에도 기억하려면</h2>' +
      '<p class="pro-card-sub">지금은 ' + freeLevelKo() + ' ' + WORDS.length + '단어 무료 체험 중이에요. 3개월(90일) 이용권을 등록하면 에빙하우스 30일 복습과 전체 ' + numTxt(baseWordCount()) + '단어가 이어져요.</p>' +
      '<div class="pro-card-list">';
    for (var i = 0; i < PRO_FEATURES.length; i++) {
      html += '<div class="pro-card-item">' + SVG_LOCK + '<span><b>' + PRO_FEATURES[i].title + '</b>' +
        '<em>' + PRO_FEATURES[i].desc + '</em></span></div>';
    }
    html += '</div>' +
      '<button class="btn primary" data-action="open-pro">3개월 이용권 안내 · 코드 등록</button>' +
      '<p class="pro-card-note">' + (PRO_BUY_URL ? '구매처에서 코드를 받아 등록하면 바로 열려요.' : '판매처 연결 준비 중입니다. 이용권 코드는 지금도 등록할 수 있어요.') + '</p>' +
      '</section>';
    return html;
  }

  /* 무료 체험 단어를 다 배운 뒤 */
  function freePoolDoneHTML() {
    return '<section class="card free-done">' +
      '<p class="fd-kicker">' + SVG_HEART + '무료 체험 완료</p>' +
      '<h2 class="fd-title">' + freeLevelKo() + ' ' + WORDS.length + '단어를 모두 만났어요</h2>' +
      '<p class="fd-sub">여기서부터는 3개월 이용권(PRO)이 필요해요. 전체 ' + numTxt(baseWordCount()) + '단어와 30일 장기기억 복습이 이어집니다.</p>' +
      '<button class="btn primary" data-action="open-pro">3개월 이용권 안내</button>' +
      '<p class="fd-note">배운 단어와 복습 일정은 그대로 남아 있어요.</p>' +
      '</section>';
  }

  /* 30일 장기기억 카드 (무료: 잠금) */
  function lockedMasterCardHTML() {
    return '<button class="lv-card locked" data-action="open-pro" data-feature="review" aria-label="30일 장기기억과 캐릭터 도감은 PRO 이용권에 있어요">' +
      '<span class="lv-art lock-art"><img src="silver-heart.jpg" alt="" aria-hidden="true" loading="lazy">' +
        '<i class="lock-badge">' + SVG_LOCK + '</i></span>' +
      '<span class="lv-body"><span class="lv-kicker">LONG-TERM MEMORY</span>' +
      '<span class="lv-top"><span class="lv-name">30일 장기기억 · 캐릭터 도감</span><span class="lv-new">PRO</span></span>' +
      '<span class="lv-count">7·14·30일 복습과 6단계 캐릭터가 <b>3개월 이용권</b>에서 열려요</span></span>' +
      '<span class="eb-chev">›</span></button>';
  }

  /* 통계 탭 (무료: 단기 요약 + 잠금 안내) */
  function freeStatsHTML() {
    var ids = learnedIds();
    var acc = overallAccuracy();
    var due = dueWords().length;
    var html = '';
    html += '<div class="view-head"><h1>통계</h1><p class="sub">무료 체험 기록<br>전체 대시보드는 <b>PRO 이용권</b>에서 열려요</p></div>';
    html += '<div class="stat-grid">' +
      '<div class="stat"><b>' + ids.length + '</b><span>총 학습 단어</span></div>' +
      '<div class="stat"><b>' + due + '</b><span>오늘 복습</span></div>' +
      '<div class="stat"><b>' + (acc.grades ? acc.pct + '%' : '—') + '</b><span>회상 정확도</span></div>' +
      '</div>';
    /* 학습 달력은 무료에도 보여 준다 — 매일 체크하는 습관이 앱을 다시 열게 만든다.
       나머지 대시보드(최근 7일·복습 예정·구간 분포·오답 노트)는 그대로 PRO 전용. */
    html += calCardHTML();
    html += '<p class="cal-pro-note">나머지 통계는 3개월 이용권(PRO)에서 열려요.</p>';
    html += '<section class="pro-lock-panel">' +
      '<div class="plp-head"><span class="plp-lock">' + SVG_LOCK + '</span>' +
      '<div><p class="plp-kicker">PRO DASHBOARD</p><h2>전체 장기기억 대시보드</h2></div></div>' +
      '<div class="plp-list">' +
      '<div class="plp-row">' + SVG_LOCK + '최근 7일 학습·복습 그래프</div>' +
      '<div class="plp-row">' + SVG_LOCK + '오늘·내일·이번 주 복습 예정</div>' +
      '<div class="plp-row">' + SVG_LOCK + '복습 구간 분포와 30일 장기기억</div>' +
      '<div class="plp-row">' + SVG_LOCK + '오답 노트 다시 보기</div>' +
      '</div>' +
      '<button class="btn primary" data-action="open-pro">3개월 이용권 안내</button>' +
      '</section>';
    html += '<p class="home-note">지금은 ' + freeLevelKo() + ' ' + FREE_WORD_LIMIT + '단어의 학습·시험·단기 복습 기록만 보여요. 복습 일정은 계속 쌓이고 있으니, 3개월 이용권(PRO)을 등록하면 그대로 이어서 볼 수 있어요.</p>';
    return html;
  }

  /* 학습 완료 후 오답 노트 (무료: 잠금 안내) */
  function lockedWrongReviewHTML(words) {
    var list = (Object.prototype.toString.call(words) === '[object Array]') ? words : [];
    var chips = '';
    for (var i = 0; i < list.length; i++) {
      chips += '<span class="wl-chip">' + esc(list[i].word) + '</span>';
    }
    return '<section class="card wrong-locked">' +
      '<div class="wl-top">' + SVG_LOCK + '<b>이번에 틀린 단어 ' + list.length + '개</b></div>' +
      (chips ? '<div class="wl-chips" aria-label="이번에 틀린 영단어 목록">' + chips + '</div>' : '') +
      '<p class="wl-sub">뜻·예문 다시 보기, 연속 듣기, 오답 집중 복습은 3개월 이용권(PRO)에 들어 있어요. 틀린 단어는 오늘 복습과 1일차 일정에 그대로 담겼어요.</p>' +
      '<button class="btn ghost small" data-action="open-pro" data-feature="review">오답 복습 안내 보기</button>' +
      '</section>';
  }

  /* ═══════════════ 10-b. 이용약관·환불정책 / 개인정보 처리방침 ═══════════════ */

  function legalFooterHTML() {
    return '<div class="legal-foot">' +
      '<div class="legal-links">' +
      '<button class="link" data-action="open-terms">이용약관 · 환불정책</button>' +
      '<span class="dot" aria-hidden="true">·</span>' +
      '<button class="link" data-action="open-privacy">개인정보 처리방침</button>' +
      '</div>' +
      '<p class="legal-copy">리리 보카 (RIRI VOCAB) · 운영 안이솔 · 문의 parkpureun419@gmail.com</p>' +
      '</div>';
  }

  function termsDocHTML() {
    return '<p class="doc-lead">리리 보카(RIRI VOCAB, 이하 “서비스”)를 이용해 주셔서 감사합니다. 아래 내용은 서비스 이용 조건과 3개월 이용권의 환불 기준입니다.</p>' +
      '<h4>1. 서비스</h4>' +
      '<p>서비스명 <b>리리 보카 (RIRI VOCAB)</b> · 운영 <b>안이솔</b> · 문의 <b>parkpureun419@gmail.com</b><br>' +
      '에빙하우스 망각곡선에 맞춰 1·3·7·14·30일 복습으로 영어 단어 8,751개를 외우는 웹앱입니다.</p>' +
      '<h4>2. 이용권(유료 서비스)</h4>' +
      '<p>· <b>PRO 3개월 이용권(90일) · 19,900원</b>. 코드를 등록한 날부터 90일이고, 화면에 남은 기간(D-00)이 표시됩니다.<br>' +
      '· 기간이 끝나면 무료 체험(내 레벨 60단어)으로 돌아가며, 학습 기록은 그대로 남습니다.<br>' +
      '· 코드는 기기 1대 기준으로 등록되고, 같은 기기에서 이미 쓴 코드는 다시 등록할 수 없습니다.<br>' +
      '· 코드는 판매처에서만 구입할 수 있고 재판매·공유는 금지됩니다.</p>' +
      '<h4>3. 환불 정책</h4>' +
      '<p>· <b>코드를 발송하기 전, 또는 코드를 입력해 활성화하기 전</b>에는 전액 환불해 드립니다.<br>' +
      '· <b>코드를 입력해 활성화한 뒤</b>에는 디지털 콘텐츠의 특성상 환불이 제한됩니다.<br>' +
      '· 다만 <b>서비스 오류·미작동</b>으로 이용하지 못한 경우에는 확인 후 전액 환불하거나 새 코드로 다시 발급해 드립니다.<br>' +
      '· 환불 요청: <b>parkpureun419@gmail.com</b> 으로 결제일·결제 금액·받은 코드(또는 입금자명)를 적어 보내 주세요. 영업일 3일 안에 답변드리고, 확인되면 결제한 수단(카카오페이)으로 환불합니다.</p>' +
      '<h4>4. 이용자의 의무</h4>' +
      '<p>· 코드를 복제·변조·재판매하거나 서비스를 역설계·복제해 재배포하는 행위는 금지됩니다.<br>' +
      '· 학습 기록은 기기 브라우저에 저장되므로, 브라우저 데이터를 지우거나 기기를 바꾸면 기록이 사라질 수 있습니다(PRO는 JSON 백업 제공).</p>' +
      '<h4>5. 서비스 변경·중단</h4>' +
      '<p>· 기능 개선이나 점검으로 내용이 바뀔 수 있고, 중요한 변경은 앱 화면에서 알려 드립니다.<br>' +
      '· 이용권 기간 중 서비스가 영구히 종료되면 남은 기간에 비례해 환불해 드립니다.</p>' +
      '<p class="doc-date">시행일 2026-12-10 · 리리 보카 (RIRI VOCAB) · 운영 안이솔</p>';
  }

  function privacyDocHTML() {
    return '<p class="doc-lead">리리 보카(RIRI VOCAB)는 학습에 필요한 최소한의 정보만 다룹니다. 학습 기록은 서버로 보내지 않고 이용자 기기의 브라우저에만 저장합니다.</p>' +
      '<h4>1. 수집하는 정보</h4>' +
      '<p>· <b>학습 기록</b>(외운 단어, 시험·복습 결과, 복습 일정, 설정, 내 단어): 서버가 아닌 이용자 기기의 브라우저 저장소(localStorage)에만 저장되며, 운영자는 이 기록을 볼 수 없습니다.<br>' +
      '· <b>학원 연동(선택)</b>: 학생이 설정에서 학원 연결 URL·반·이름을 직접 넣은 경우에만, 앱을 열 때와 학습을 마칠 때 학원 코드·반·이름·오늘 학습 여부·남은 복습 수·누적 단어 수·연속 학습일·접속 시각이 그 학원의 구글 스프레드시트로 전송됩니다. 틀린 단어·정답 기록은 보내지 않고, 「연동 끊기」를 누르면 전송이 바로 중단됩니다.<br>' +
      '· <b>이용권 구매 정보</b>(구글 폼 신청 시): 이름 또는 닉네임, 이메일 또는 연락처, 입금자명 — 이용권 코드 발급과 만료·이용 안내를 위해서만 받습니다.<br>' +
      '· <b>유저 랭킹(아케이드 게임)</b>: 랭킹에 참여할 때만 닉네임·점수·콤보·익명 기기 ID·제출 시각이 서버(Firebase Firestore, Google)에 저장되고, 닉네임·점수·콤보는 다른 이용자에게 보입니다. 신고하기를 누르면 신고한 항목 ID·닉네임·사유·신고 시각이 저장됩니다. 학습 기록은 서버로 보내지 않습니다.</p>' +
      '<h4>2. 이용 목적</h4>' +
      '<p>· 이용권 코드 발급, 입금 확인, 만료 안내, 환불·문의 응대.</p>' +
      '<h4>3. 보유 기간과 파기</h4>' +
      '<p>· 구매 정보는 코드 발급과 안내(만료 안내)가 끝나면 지체 없이 파기합니다. 파일·메시지로 받은 정보도 함께 삭제합니다.<br>' +
      '· 기기에 저장된 학습 기록은 이용자가 브라우저 데이터를 지우거나 앱의 백업·초기화를 쓰면 바로 사라집니다.</p>' +
      '<h4>4. 제3자 제공·위탁</h4>' +
      '<p>· 수집한 정보를 판매하거나 제3자에게 제공하지 않으며, 법령에 따라 요구되는 경우에만 제출합니다.<br>' +
      '· 신청 접수는 Google Forms, 결제는 카카오페이를 통해 이루어지고, 각 서비스의 개인정보 처리방침이 함께 적용됩니다.</p>' +
      '<h4>5. 이용자의 권리</h4>' +
      '<p>· 자신의 구매 정보에 대한 열람·정정·삭제를 <b>parkpureun419@gmail.com</b> 으로 요청할 수 있고, 요청을 받으면 지체 없이 처리합니다.</p>' +
      '<h4>6. 쿠키·광고</h4>' +
      '<p>· 광고 도구는 넣지 않았고, 자체 쿠키를 쓰지 않습니다. 방문 통계는 쿠키나 개인 식별자 없이 GoatCounter(goatcounter.com)로 페이지 경로와 학습 단계 이벤트만 익명으로 셉니다(이름·이메일·IP 원본은 저장하지 않습니다). 브라우저 저장소는 학습 기록과 설정을 담는 데만 씁니다.</p>' +
      '<h4>7. 아동의 개인정보</h4>' +
      '<p>· 만 14세 미만 아동의 개인정보를 알면서 수집하지 않으며, 보호자 요청이 있으면 바로 삭제합니다.</p>' +
      '<p class="doc-date">시행일 2026-12-10 · 문의 parkpureun419@gmail.com</p>';
  }

  function openLegalSheet(kind) {
    var privacy = (kind === 'privacy');
    sheetMode = privacy ? 'privacy' : 'terms';
    document.getElementById('sheet-title').textContent = privacy ? '개인정보 처리방침' : '이용약관 · 환불정책';
    document.getElementById('sheet-body').innerHTML = (privacy ? privacyDocHTML() : termsDocHTML()) +
      '<div class="legal-links in-sheet">' +
      (privacy
        ? '<button class="link" data-action="open-terms">이용약관 · 환불정책 보기</button>'
        : '<button class="link" data-action="open-privacy">개인정보 처리방침 보기</button>') +
      '</div>';
    showSheet();
  }

  /* ═══════════════ 10. 시트 ═══════════════ */

  function showSheet() {
    var sheet = document.getElementById('sheet');
    sheet.hidden = false;
    /* 앞서 보던 시트를 아래로 스크롤한 채 새 시트를 열면 제목이 가려진다 — 맨 위부터 보여 준다. */
    try {
      var panel = sheet.querySelector ? sheet.querySelector('.sheet-panel') : null;
      if (panel) panel.scrollTop = 0;
    } catch (e) {}
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() {
    var sheet = document.getElementById('sheet');
    sheet.hidden = true;
    sheetMode = null;
    document.body.style.overflow = '';
    stopSpeech();
    ttSync();
  }

  /* ── 복습 알림 시간 시트 ────────────────────── */
  var timeBack = null;

  function timeSheetHTML() {
    var cur = reviewTime();
    var html = '';
    html += '<p class="sheet-sub">복습 일자별 카드에 표시될 복습 시간이에요. 자주 쓰는 시간을 고르거나 직접 정해 보세요.</p>';
    html += '<p class="sheet-label">자주 쓰는 시간</p>';
    html += '<div class="chip-scroll wrap">';
    for (var i = 0; i < TIME_PRESETS.length; i++) {
      var pv = TIME_PRESETS[i];
      html += '<button class="chip' + (pv === cur ? ' active' : '') + '" data-action="pick-time" data-time="' + pv + '">' +
        fmtTime12(pv) + '</button>';
    }
    html += '</div>';
    html += '<p class="sheet-label">직접 고르기</p>';
    html += '<div class="time-custom">' +
      '<input id="time-input" class="time-input" type="time" step="60" value="' + cur + '" aria-label="복습 알림 시간">' +
      '<button class="btn ghost small" data-action="save-custom-time">저장</button>' +
      '</div>';
    html += '<p class="sheet-note">지금은 <b>' + fmtTime12(cur) + '</b>으로 되어 있어요. 고른 시간은 홈의 복습 일자별 카드와 일자별 시트에 바로 반영됩니다.</p>';
    return html;
  }

  function openTimeSheet(back) {
    if (back !== undefined) timeBack = back || null;
    sheetMode = 'time';
    document.getElementById('sheet-title').textContent = '복습 알림 시간';
    document.getElementById('sheet-body').innerHTML = timeSheetHTML();
    showSheet();
    var ti = document.getElementById('time-input');
    if (ti && ti.addEventListener) {
      ti.addEventListener('change', function () { setReviewTime(ti.value); });
    }
  }

  function setReviewTime(v) {
    var val = String(v === null || v === undefined ? '' : v).trim();
    if (!isValidTime(val)) { toast('시간을 다시 골라 주세요.'); return; }
    settings.reviewNotifyTime = val;
    saveSettings();
    renderTab(activeTab);
    toast('복습 알림 시간을 ' + fmtTime12(val) + '로 저장했어요');
    if (timeBack === 'settings') openSettings();
    else if (timeBack && timeBack.indexOf('bucket:') === 0) openBucket(timeBack.slice(7));
    else openTimeSheet();
  }

  /* ── 하루 목표 단어량 시트 (홈·학습 배지에서 바로 열기) ────── */
  function targetSheetHTML() {
    var st = goalState();
    var html = '';
    html += '<p class="sheet-sub">하루에 외울 새 단어 목표예요. 지금은 <b>' + st.target + '개</b>' +
      (st.done ? ' · 오늘 이미 ' + st.done + '개를 채웠어요.' : '') + '</p>';
    html += '<p class="sheet-label">목표 단어량</p>';
    html += '<div class="chip-scroll wrap">' + targetChipsHTML() + '</div>';
    html += '<p class="sheet-label">직접 정하기 · ' + TARGET_MIN + '~' + TARGET_MAX + '개</p>';
    html += '<div class="time-custom">' +
      '<input id="target-input" class="time-input" type="number" min="' + TARGET_MIN + '" max="' + TARGET_MAX + '" step="1" value="' + st.target + '" aria-label="하루 신규 목표 단어 수">' +
      '<button class="btn ghost small" data-action="save-custom-target">저장</button></div>';
    html += '<p class="sheet-note">목표를 채운 뒤에는 +10개·+20개를 골라 더 외울 수 있고, 고른 목표는 바로 오늘 기록에 반영돼요.</p>';
    return html;
  }

  function openTargetSheet() {
    sheetMode = 'target';
    document.getElementById('sheet-title').textContent = '하루 신규 목표';
    document.getElementById('sheet-body').innerHTML = targetSheetHTML();
    showSheet();
  }

  /* 직접 입력한 목표 저장 */
  function saveCustomTarget() {
    var el = document.getElementById('target-input');
    var raw = el && el.value !== undefined && el.value !== null ? String(el.value).trim() : '';
    var v = Number(raw);
    if (!raw || !isValidTarget(v)) {
      toast(TARGET_MIN + '~' + TARGET_MAX + ' 사이 숫자로 정해 주세요.');
      return false;
    }
    return setDailyTarget(v);
  }

  /* ═══════════════ 7-b. 🏫 학원·선생님 연동 (선택) ═══════════════
     선생님이 보낸 연결 URL(구글 Apps Script 웹 앱)이 저장돼 있으면, 앱을 열 때와 학습을 마칠 때
     이름·반·오늘 학습 여부·남은 복습 수만 조용히 보낸다. 넣지 않으면 아무것도 보내지 않고,
     전송이 실패해도 학습 기록과 화면에는 영향이 없다. */
  var ACADEMY_KEY = 'rv_academy';
  var ACADEMY_LAST_KEY = 'rv_academy_last';
  var academy = null;

  function loadAcademy() {
    var saved = STORE.get(ACADEMY_KEY, null);
    academy = (saved && typeof saved === 'object') ? {
      url: String(saved.url || ''),
      code: String(saved.code || ''),
      className: String(saved.className || ''),
      studentName: String(saved.studentName || '')
    } : null;
  }
  function academyLinked() {
    return !!(academy && /^https?:\/\//i.test(academy.url) && academy.studentName);
  }
  function academyLast() { return STORE.get(ACADEMY_LAST_KEY, null); }

  /* 선생님 화면의 「오늘 학습 완료」 — 오늘 배정된 새 단어를 채우고(또는 더 낼 단어가 없고)
     오늘 도래한 복습까지 모두 끝낸 상태. */
  function academyTodayDone() {
    var d = daily(todayKey());
    var studied = (d.newIds && d.newIds.length) || 0;
    var reviewed = d.reviews || 0;
    if (!studied && !reviewed) return false;
    var goalDone = studied >= (settings.dailyTarget || 20) || newCandidates().length === 0;
    return goalDone && dueWords().length === 0;
  }

  function academyPayload(source) {
    var d = daily(todayKey());
    return {
      academy: academy.code || '',
      className: academy.className || '',
      studentName: academy.studentName || '',
      todayDone: academyTodayDone(),
      dueCount: dueWords().length,
      totalMastered: learnedIds().length,
      streak: calStreak(),
      todayNew: (d.newIds && d.newIds.length) || 0,
      todayReviews: d.reviews || 0,
      source: source || 'session',
      app: 'riri-vocab-web',
      updatedAt: new Date().toISOString()
    };
  }

  function academySend(source, onDone) {
    if (!academyLinked()) { if (onDone) onDone(false, 'not-linked'); return; }
    var body = JSON.stringify(academyPayload(source));
    var settled = false;
    function finish(ok, reason) {
      if (settled) return;
      settled = true;
      STORE.set(ACADEMY_LAST_KEY, { at: nowMs(), ok: !!ok, reason: reason || '', source: source || '' });
      if (onDone) onDone(ok, reason);
    }
    try {
      if (typeof fetch === 'function') {
        fetch(academy.url, {
          method: 'POST',
          mode: 'no-cors',
          keepalive: true,
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: body
        }).then(function () { finish(true, 'sent'); }, function () { finish(false, 'network'); });
        return;
      }
    } catch (e) { /* 아래 sendBeacon 으로 */ }
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(academy.url, new Blob([body], { type: 'text/plain;charset=utf-8' }));
        finish(true, 'beacon');
        return;
      }
    } catch (e2) { /* 무시 */ }
    finish(false, 'unsupported');
  }

  function academySheetHTML() {
    var a = academy || { url: '', code: '', className: '', studentName: '' };
    var last = academyLast();
    var html = '';
    html += '<p class="sheet-sub">선생님이 보내 준 <b>연결 URL</b>과 <b>반·이름</b>을 넣으면, 앱을 열 때와 하루 학습을 마칠 때마다 선생님 화면에 학습 현황이 표시돼요. 넣지 않으면 아무것도 전송되지 않습니다.</p>';
    html += '<p class="sheet-label">학원/시트 연결 URL</p>';
    html += '<div class="time-custom"><input id="acad-url" class="time-input" type="url" inputmode="url" autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(a.url) + '"></div>';
    html += '<p class="sheet-label">학원 코드 <span class="sheet-lv" style="margin-left:4px;">선택</span></p>';
    html += '<div class="time-custom"><input id="acad-code" class="time-input" type="text" autocomplete="off" placeholder="예: RIRI-BUSAN" value="' + esc(a.code) + '"></div>';
    html += '<p class="sheet-label">반</p>';
    html += '<div class="time-custom"><input id="acad-class" class="time-input" type="text" autocomplete="off" placeholder="예: 고1A" value="' + esc(a.className) + '"></div>';
    html += '<p class="sheet-label">학생 이름</p>';
    html += '<div class="time-custom"><input id="acad-name" class="time-input" type="text" autocomplete="off" placeholder="예: 김서윤" value="' + esc(a.studentName) + '"></div>';
    html += '<div class="stack" style="margin-top:12px;">';
    html += '<button class="btn primary" data-action="save-academy">저장</button>';
    html += '<button class="btn ghost" data-action="test-academy">지금 한 번 보내 보기</button>';
    if (academy) html += '<button class="btn ghost" data-action="unlink-academy">연동 끊기</button>';
    html += '</div>';
    if (last && last.at) {
      var ld = new Date(last.at);
      html += '<p class="sheet-note" style="margin-top:14px;">마지막 전송: ' + esc(fmtTime12(('0' + ld.getHours()).slice(-2) + ':' + ('0' + ld.getMinutes()).slice(-2))) +
        ' · ' + (last.ok ? '보냄' : '실패') + '</p>';
    }
    html += '<p class="sheet-note" style="margin-top:16px;">보내는 정보는 <b>학원 코드·반·이름·오늘 학습 여부·남은 복습 수·누적 단어 수·연속 학습일·접속 시각</b>뿐이에요. 어떤 단어를 틀렸는지·내 단어·정답 기록은 보내지 않습니다. ' +
      (academyLinked() ? '지금 연동되어 있어요(' + esc(a.className || '반 미지정') + ' · ' + esc(a.studentName) + ').' : '연동하지 않으면 학습 기록은 이 기기에만 남습니다.') + '</p>';
    return html;
  }

  function openAcademySheet() {
    sheetMode = 'academy';
    document.getElementById('sheet-title').textContent = '🏫 학원·선생님 연동';
    document.getElementById('sheet-body').innerHTML = academySheetHTML();
    showSheet();
  }

  function academyField(id) {
    var el = document.getElementById(id);
    return el && el.value !== undefined ? String(el.value).trim() : '';
  }

  function saveAcademy() {
    var url = academyField('acad-url');
    var code = academyField('acad-code');
    var cls = academyField('acad-class');
    var name = academyField('acad-name');
    if (url && !/^https?:\/\//i.test(url)) {
      toast('연결 URL은 https:// 로 시작해요. 선생님께 받은 주소를 그대로 넣어 주세요.');
      return;
    }
    if (!cls) { toast('반 이름을 넣어 주세요.'); return; }
    if (!name) { toast('학생 이름을 넣어 주세요.'); return; }
    academy = { url: url, code: code, className: cls, studentName: name };
    STORE.set(ACADEMY_KEY, academy);
    renderTab(activeTab);
    if (academyLinked()) {
      toast('학원 연동을 저장했어요. 선생님 화면에 표시됩니다.');
      academySend('link');
    } else {
      toast('학원 코드·반·이름을 저장했어요. 선생님께 받은 연결 URL도 넣으면 전송돼요.');
    }
    openAcademySheet();
  }

  function testAcademy() {
    var url = academyField('acad-url');
    var cls = academyField('acad-class');
    var name = academyField('acad-name');
    if (!url || !cls || !name) { toast('URL·반·이름을 모두 넣고 저장한 뒤 눌러 주세요.'); return; }
    if (!/^https?:\/\//i.test(url)) { toast('연결 URL을 확인해 주세요.'); return; }
    academy = { url: url, code: academyField('acad-code'), className: cls, studentName: name };
    STORE.set(ACADEMY_KEY, academy);
    toast('선생님 화면으로 보내는 중…');
    academySend('test', function (ok) {
      toast(ok ? '보냈어요. 선생님 화면을 새로고침해 보세요.' : '보내지 못했어요. 연결 URL을 확인해 주세요.');
      openAcademySheet();
    });
  }

  function unlinkAcademy() {
    STORE.remove(ACADEMY_KEY);
    academy = null;
    toast('학원 연동을 끊었어요. 학습 기록은 이 기기에 그대로 남아 있어요.');
    renderTab(activeTab);
    openAcademySheet();
  }

  function openSettings() {
    sheetMode = 'settings';
    document.getElementById('sheet-title').textContent = '설정';
    var target = settings.dailyTarget || 20;
    var curLv = LEVEL_MAP[settings.selectedLevel] || null;
    var html = '';
    html += '<p class="sheet-label">학습 레벨 <span class="sheet-lv">' + (curLv ? curLv.ko : '전체') + '</span>' +
      (curLv ? ' ' + gradeTag(curLv.key) : '') + '</p>';
    html += '<div class="chip-scroll wrap">' + levelChips() + '</div>';
    html += '<button class="setting-row" data-action="lt-retake" style="margin-top:9px;">' +
      '<span>단어 레벨 테스트</span><b>' + (settings.levelTested ? '다시 보기' : '시작하기') + '</b></button>';
    html += '<p class="sheet-label">이용권</p>';
    html += proSettingsRowHTML();
    html += '<button class="setting-row" data-action="open-guide">' +
      '<span>' + SVG_HEART + ' 학습 원리 · 사용법</span><b>이론 · 사용법 ›</b></button>';
    html += '<p class="sheet-label">일일 신규 목표 <span class="sheet-lv">' + target + '개</span></p>';
    html += '<div class="chip-scroll wrap">' + targetChipsHTML() + '</div>';
    html += '<div class="time-custom" style="margin-top:9px;">' +
      '<input id="target-input" class="time-input" type="number" min="' + TARGET_MIN + '" max="' + TARGET_MAX + '" step="1" value="' + target + '" aria-label="하루 신규 목표 단어 수">' +
      '<button class="btn ghost small" data-action="save-custom-target">직접 입력</button></div>';
    html += '<p class="sheet-note">5~100개 사이에서 정할 수 있어요. 목표를 채운 뒤에는 홈·학습 화면에서 +10개·+20개를 골라 더 외울 수 있어요.</p>';
    html += '<p class="sheet-label">복습 알림 시간</p>';
    html += '<button class="setting-row time-row" data-action="open-time" data-return="settings">' +
      '<span>' + SVG_BELL + ' 매일 <b>' + fmtTime12(reviewTime()) + '</b> 알림</span><b>변경</b></button>';
    html += '<button class="setting-row" data-action="toggle-hourly" aria-pressed="' + (hourlyOn() ? 'true' : 'false') + '">' +
      '<span>' + SVG_BELL + ' 완료 전까지 1시간마다 알림</span><span class="switch' + (hourlyOn() ? ' on' : '') + '"><i></i></span></button>';
    html += '<p class="sheet-note">오늘 복습이나 새 단어 목표가 남아 있으면 ' + fmtTime12(reviewTime()) +
      '부터 밤 11시 전까지 1시간마다 알려드려요. 오늘 몫을 다 하면 그날은 그치고, 다음 날 다시 시작해요.' +
      (notifyPermission() === 'denied'
        ? ' 지금은 브라우저가 알림을 막고 있어 앱을 열어 둘 때만 화면 안에서 알려드려요.'
        : (notifyPermission() === 'unsupported' ? ' 이 화면은 휴대폰 알림을 지원하지 않아 앱 안 알림으로 알려드려요.' : '')) +
      '</p>';
    html += '<p class="sheet-label">학원 · 선생님</p>';
    html += '<button class="setting-row" style="width:100%;" data-action="open-academy">' +
      '<span>🏫 학원·선생님 연동</span><b>' + (academyLinked() ? '연동됨' : '설정') + '</b></button>';
    html += '<p class="sheet-label">발음</p>';
    html += '<button class="setting-row" data-action="toggle-auto" aria-pressed="' + (settings.autoSpeak ? 'true' : 'false') + '">' +
      '<span>' + SVG_SOUND + ' 발음 자동재생</span><span class="switch' + (settings.autoSpeak ? ' on' : '') + '"><i></i></span></button>';
    html += '<p class="sheet-label">배틀</p>';
    html += '<button class="setting-row" data-action="toggle-timer" aria-pressed="' + (ttOn() ? 'true' : 'false') + '">' +
      '<span>⚡ 콤보 · 타임어택</span><span class="switch' + (ttOn() ? ' on' : '') + '"><i></i></span></button>';
    html += '<button class="setting-row" data-action="toggle-rpg" aria-pressed="' + (settings.rpgFx !== false ? 'true' : 'false') + '">' +
      '<span>몬스터 배틀 연출</span><span class="switch' + (settings.rpgFx !== false ? ' on' : '') + '"><i></i></span></button>';
    html += '<button class="setting-row" data-action="toggle-sfx" aria-pressed="' + (settings.sfx !== false ? 'true' : 'false') + '">' +
      '<span>' + SVG_SOUND + ' 효과음 (정답 · 콤보 · 타임어택)</span><span class="switch' + (settings.sfx !== false ? ' on' : '') + '"><i></i></span></button>';
    html += '<p class="sheet-label">말하기</p>';
    html += speakLogRowHTML();
    html += '<p class="sheet-note">말해 보기로 확인한 기록이에요. 학원 대시보드 연동을 켜면 선생님에게 보입니다.</p>';
    html += '<p class="sheet-label">학습 기록</p>';
    if (isPro()) {
      html += bkRowHTML();
    } else {
      html += '<button class="setting-row locked-row" data-action="open-pro" data-feature="backup"><span>' + SVG_LOCK + ' 진도 백업 · 복원</span><b>PRO</b></button>';
      html += '<p class="sheet-note">진도 백업·복원은 3개월 이용권(PRO)에 들어 있어요. 무료 체험 기록은 이 기기에 그대로 저장됩니다.</p>';
    }
    html += '<p class="sheet-label">약관 · 정책</p>';
    html += '<button class="setting-row" data-action="open-terms"><span>이용약관 · 환불정책</span><b>보기 ›</b></button>';
    html += '<button class="setting-row" data-action="open-privacy"><span>개인정보 처리방침</span><b>보기 ›</b></button>';
    html += '<p class="sheet-note">한 번에 ' + target + '개까지 새 단어를 배정하고, 다 배우면 ' + target + '개를 한 번에 예문 빈칸 테스트로 확인해요. ' +
      '틀린 단어는 오늘 복습으로 들어가고, 세션 끝에 최대 두 번 더 시험 쳐요(한 단어 3회까지). 3번 틀리면 1일차 복습으로 넘겨요. ' +
      (isPro()
        ? (isLifetime() ? 'PRO 이용권(기간 제한 없음)이 활성화되어 있어요.' : 'PRO 이용권이 활성화되어 있어요 · ' + licenseExpiryText() + '까지(D-' + daysLeft() + ').')
        : (licenseExpired() ? '3개월 이용권 기간이 만료되었습니다. 새 이용권을 입력해 주세요.'
          : '무료 체험은 ' + freeLevelKo() + ' ' + FREE_WORD_LIMIT + '단어까지이고, 3개월 이용권을 등록하면 나머지 기능이 열립니다.')) + '</p>';
    document.getElementById('sheet-body').innerHTML = html;
    var bf = document.getElementById('backup-file');
    if (bf && bf.addEventListener) bf.addEventListener('change', onBackupFilePicked);
    showSheet();
  }

  function openBucket(key) {
    var b = BUCKET_MAP[key];
    if (!b) return;
    if (lockedBucket(key)) { openProSheet('review'); return; }
    var arr = bucketWords(key);
    sheetMode = 'bucket';
    document.getElementById('sheet-title').textContent = b.label;
    var html = '';
    html += '<button class="time-badge" data-action="open-time" data-return="bucket:' + key + '">' +
      SVG_BELL + ' 알림 ' + reviewTime() + '<span>변경</span></button>';
    html += '<p class="sheet-sub">' + b.desc + ' · ' + arr.length + '개</p>';
    html += '<button class="btn primary" data-action="start-bucket" data-bucket="' + key + '"' + (arr.length ? '' : ' disabled') + '>' +
      (arr.length ? (key === 'today' ? '오늘 복습 시작 · ' + arr.length + '개' : '이 구간 미리 복습 · ' + arr.length + '개')
        : '이 구간에 담긴 단어가 없어요') + '</button>';
    if (arr.length) {
      html += '<div class="wlist" style="margin-top:14px;">';
      for (var i = 0; i < arr.length; i++) html += wordRow(arr[i]);
      html += '</div>';
    }
    var note = '예정일보다 먼저 미리 복습해도 괜찮아요. 고른 기억 정도에 따라 다음 복습일이 다시 잡혀요.';
    if (!arr.length) note = '아직 이 구간에 들어온 단어가 없어요. 새 단어를 학습하면 일정이 잡혀요.';
    else if (key === 'today') note = '예정일이 오늘이거나 지난 단어예요. 회상 결과에 따라 다음 복습일이 다시 잡혀요.';
    html += '<p class="sheet-note">' + note + '</p>';
    document.getElementById('sheet-body').innerHTML = html;
    showSheet();
  }

  function openDetail(id) {
    var w = WORD_MAP[id];
    if (!w) return;
    /* 다른 단어의 정보를 여는 것이면 앞 단어의 발음을 끊는다. */
    if (lastDetailId !== id) {
      lastDetailId = id;
      stopSpeech();
    }
    var p = progress[id] || null;
    var key = bucketKeyOf(p);
    var bLabel = key === 'none' ? '미학습' : (key === 'skipped' ? '건너뜀' : BUCKET_MAP[key].label);
    var bColor = (key === 'none' || key === 'skipped') ? '#8698AD' : BUCKET_MAP[key].color;
    sheetMode = 'detail';
    document.getElementById('sheet-title').textContent = '단어 정보';

    var nextText = '—';
    if (p && typeof p.nextReviewDate === 'string') {
      var dn = diffDays(todayKey(), p.nextReviewDate);
      if (dn < 0) nextText = fmtDot(p.nextReviewDate) + ' · ' + (-dn) + '일 지남';
      else if (dn === 0) nextText = '오늘 · ' + fmtDot(p.nextReviewDate);
      else nextText = fmtDot(p.nextReviewDate) + ' · ' + dn + '일 후';
    }
    var reviewText = '아직 없음';
    if (p && typeof p.totalReviews === 'number') {
      reviewText = p.totalReviews + '회 · 성공 ' + (p.successCount || 0);
    }
    var syns = '';
    for (var i = 0; i < w.synonyms.length; i++) syns += '<i>' + esc(w.synonyms[i]) + '</i>';

    var html = '';
    html += '<div class="d-top"><span class="d-top-lv"><span class="badge">' + w.levelEn + ' · ' + w.levelKo + '</span>' +
      gradeTag(w.level) + '</span>' +
      '<span class="w-stage" style="background:#F3F7FB; color:' + bColor + '">' + bLabel + '</span></div>';
    html += '<div class="d-word-row"><div class="d-word">' + sylWordHTML(w.word) + '</div>' +
      speakBtn(w.word, '발음 듣기') + '</div>';
    var dPhon = w.phonetic ? '/' + esc(w.phonetic) + '/' : '';
    var dPos = esc(w.pos);
    html += '<div class="d-phon">' + dPhon + (dPhon && dPos ? ' · ' : '') + dPos + '</div>';
    html += '<div class="d-meaning">' + esc(w.meaning) + '</div>';
    if (syns) html += '<div class="syn">유의어 ' + syns + '</div>';
    var dHit = w.example ? exampleHitRange(w) : null;
    html += '<div class="ex">' + (w.example ? '<p id="rd-det">' +
      readSentenceHTML(w.example, dHit ? dHit.s : -1, dHit ? dHit.e : -1, 'rd-hit') + '</p>' +
      speakBtn(w.example, '예문 듣기', '', 'rd-det') : '') +
      (w.exampleKo ? '<p class="ko">' + esc(w.exampleKo) + '</p>' : '') + '</div>';
    html += '<p class="sheet-label" style="margin:18px 0 4px;">복습 단계</p>';
    html += '<div class="d-rail">' + railHTML(p) + '</div>';
    html += '<div class="d-meta">' +
      '<div><span>현재 구간</span><b>' + bLabel + '</b></div>' +
      '<div><span>다음 복습</span><b>' + esc(nextText) + '</b></div>' +
      '<div><span>복습 간격</span><b>' + (p ? (p.intervalDays ? p.intervalDays + '일' : '오늘 다시') : '—') + '</b></div>' +
      '<div><span>회상 기록</span><b>' + reviewText + '</b></div>' +
      '</div>';
    if (key === 'skipped') {
      html += '<button class="btn primary" data-action="restore-word" data-word="' + w.id + '">다시 학습하기</button>';
    } else {
      /* 이 단어가 지금 어떤 유형으로 나오는지에 맞춰 버튼 이름을 고른다. */
      var testLabel = !exampleHasWord(w) ? '이 단어 뜻 맞추기 테스트'
        : (isFirstReviewStep(progress[w.id]) ? '이 단어 뜻 → 영어 테스트' : '이 단어 빈칸 테스트');
      html += '<button class="btn primary" data-action="test-word" data-word="' + w.id + '">' + testLabel + '</button>';
    }
    if (w.custom) {
      html += '<button class="btn ghost" data-action="ask-delete-word" data-word="' + w.id + '" style="margin-top:8px;">이 단어 삭제</button>';
    }

    document.getElementById('sheet-body').innerHTML = html;
    showSheet();
  }

  /* ═══════════════ 10-b. 학습 기록 백업 · 복원 (JSON) ═══════════════ */

  var BACKUP_APP = 'RIRI VOCAB';
  /* 이름을 '리리 보카'로 바꾸기 전에 내보낸 백업 파일도 그대로 복원한다. */
  var BACKUP_APP_LEGACY = ['RECALL VOCAB'];
  var BACKUP_KIND = 'recall-vocab-backup';
  var BACKUP_VERSION = 1;

  /* rv_ 로 시작하는 저장 키 목록. localStorage.length/key 가 없으면 아는 키로 대신한다. */
  function rvKeys() {
    var out = [], seen = {};
    function add(k) {
      if (!k || typeof k !== 'string') return;
      if (k.indexOf('rv_') !== 0) return;
      if (k === LICENSE_KEY) return;          /* 이용권은 백업에 담지 않는다 */
      if (k === BK_UNDO_KEY) return;          /* 되돌리기용 임시 저장은 백업에 담지 않는다 */
      if (seen[k]) return;
      seen[k] = 1;
      out.push(k);
    }
    try {
      var n = localStorage.length;
      if (typeof n === 'number') {
        for (var i = 0; i < n; i++) add(localStorage.key(i));
      }
    } catch (e) {}
    add(SET_KEY);
    add(CUSTOM_KEY);
    for (var j = 0; j < WORDS.length; j++) add('rv_p_' + WORDS[j].id);
    for (var dk in dailyCache) { if (Object.prototype.hasOwnProperty.call(dailyCache, dk)) add('rv_d_' + dk); }
    return out;
  }

  function backupObject() {
    var keys = rvKeys();
    var map = {};
    var count = 0;
    for (var i = 0; i < keys.length; i++) {
      var v = STORE.get(keys[i], null);
      if (v === null || v === undefined) continue;
      map[keys[i]] = v;
      count += 1;
    }
    return {
      app: BACKUP_APP,
      kind: BACKUP_KIND,
      version: BACKUP_VERSION,
      exportedAt: (new Date()).toISOString(),
      count: count,
      keys: map
    };
  }

  function backupJSON() { return JSON.stringify(backupObject()); }

  /* 설정의 「학습 기록 백업 (내보내기)」: rv_* 전체를 JSON 파일로 내려받는다. */
  function exportBackup() {
    if (!isPro()) { openProSheet('backup'); return; }
    var data = backupObject();
    var json = JSON.stringify(data, null, 2);
    try {
      if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) throw new Error('no-blob');
      if (!document.createElement || !document.body || !document.body.appendChild) throw new Error('no-dom');
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'recall-vocab-backup-' + todayKey() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {}
      }, 1200);
      toast('백업 파일을 내려받아요 · ' + data.count + '개 항목');
    } catch (e) {
      toast('이 화면에서는 파일 내려받기를 지원하지 않아요.');
    }
    return json;
  }

  /* 설정의 「백업 파일 불러오기」 input[type=file] 처리 */
  function onBackupFilePicked(ev) {
    if (!isPro()) { openProSheet('backup'); return; }
    var input = (ev && ev.target) ? ev.target : document.getElementById('backup-file');
    var files = input ? input.files : null;
    if (!files || !files.length) return;
    var file = files[0];
    if (typeof FileReader === 'undefined') { toast('이 기기에서는 파일을 읽을 수 없어요.'); return; }
    var fr = new FileReader();
    fr.onload = function () { bkPreviewFileText(String(fr.result || '')); };
    fr.onerror = function () { toast('백업 파일을 읽지 못했어요.'); };
    try { fr.readAsText(file); } catch (e) { toast('백업 파일을 읽지 못했어요.'); }
  }

  function importBackupText(text) {
    var obj = null;
    try { obj = JSON.parse(String(text === null || text === undefined ? '' : text)); } catch (e) { obj = null; }
    if (!obj || typeof obj !== 'object') {
      toast('백업 파일을 읽지 못했어요. JSON 형식인지 확인해 주세요.');
      return { ok: false, count: 0 };
    }
    return importBackupObject(obj);
  }

  /* 백업 객체를 검사해 localStorage에 복원하고 화면을 바로 갱신한다. */
  function importBackupObject(obj) {
    if (!isPro()) { openProSheet('backup'); return { ok: false, count: 0 }; }
    if (!obj || typeof obj !== 'object') { toast('백업 파일 형식이 아니에요.'); return { ok: false, count: 0 }; }
    if (obj.app && obj.app !== BACKUP_APP && BACKUP_APP_LEGACY.indexOf(obj.app) < 0) { toast('리리 보카(RIRI VOCAB) 백업 파일이 아니에요.'); return { ok: false, count: 0 }; }
    var src = null;
    if (obj.keys && typeof obj.keys === 'object') src = obj.keys;
    else if (obj.data && typeof obj.data === 'object') src = obj.data;
    if (!src) { toast('백업 내용을 찾지 못했어요.'); return { ok: false, count: 0 }; }

    var apply = {}, count = 0, bad = 0;
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      if (typeof k !== 'string' || k.indexOf('rv_') !== 0) continue;
      if (k === LICENSE_KEY) continue;        /* 백업으로 이용권이 옮겨지지 않게 한다 */
      var v = src[k];
      var okType = false;
      if (k === SET_KEY) okType = !!(v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]');
      else if (k === CUSTOM_KEY) okType = (Object.prototype.toString.call(v) === '[object Array]');
      else if (k.indexOf('rv_p_') === 0) okType = !!(v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]');
      else if (k.indexOf('rv_d_') === 0) okType = !!(v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]');
      else okType = (v !== undefined && v !== null);
      if (!okType) { bad += 1; continue; }
      apply[k] = v;
      count += 1;
    }
    if (!count) { toast('복원할 기록이 없어요.'); return { ok: false, count: 0 }; }

    /* 백업에 없는 복습·진행 기록은 지워서 백업 시점 상태로 되돌린다. */
    var existing = rvKeys();
    for (var i = 0; i < existing.length; i++) {
      var kk = existing[i];
      if (kk.indexOf('rv_p_') !== 0 && kk.indexOf('rv_d_') !== 0) continue;
      if (apply[kk]) continue;
      STORE.remove(kk);
    }
    for (var k2 in apply) {
      if (Object.prototype.hasOwnProperty.call(apply, k2)) STORE.set(k2, apply[k2]);
    }
    reloadAfterImport();
    toast(count + '개 항목을 복원했어요.');
    return { ok: true, count: count, skipped: bad };
  }

  function reloadAfterImport() {
    closeSheet();
    cancelAutoNext();
    stopSpeech();
    loadSettings();
    loadCustomWords();
    rebuildWords();
    progress = {};
    dailyCache = {};
    loadProgress();
    speakLoad();
    session = null;
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
    masterFlashLevel = 0;
    syncMasterLevel(false);
    activeTab = 'home';
    renderHome();
    renderLearn();
    renderList();
    renderStats();
    setTab('home');
  }

  /* ═══════════════ 10-c. 진도 백업 코드 · 복원 ═══════════════

     기기를 바꾸거나 브라우저 데이터를 지워도 학습 진도가 이어지도록,
     진도 전체를 한 줄 코드(RV1-…)나 JSON 파일로 옮긴다.
     - 담는 것: 학습 진도(rv_p_*) · 하루 기록(rv_d_*) · 설정(이용권 상태 제외) · 내 단어
     - 담지 않는 것: 이용권(rv_license) — 코드를 나눠 써도 PRO가 따라가지 않는다.
     - 코드 = UTF-8 JSON → LZ77(바이트) → base64url. 줄바꿈 없음, 붙여넣기 쉬움. */

  var BK_PREFIX = 'RV1-';
  var BK_META_KEY = 'rv_backup_meta';     /* 마지막으로 백업한 시각·규모 */
  var BK_UNDO_KEY = 'rv_prev_backup';     /* 복원 직전 상태(되돌리기 1회) */
  var BK_STALE_DAYS = 7;                  /* 이만큼 지나면 설정에 조용한 배지 */
  var BK_MAX_CODE = 120000;               /* 붙여넣기 폭주·압축 폭탄 방지(진도가 많으면 파일 권장) */
  var BK_B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var SVG_BK = '<svg class="ico-px" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="1" y="1" width="10" height="10"/><rect x="3" y="2" width="5" height="3" fill="#F7FBFF"/>' +
    '<rect x="3" y="7" width="6" height="3" fill="#F7FBFF"/><rect x="6" y="2" width="1" height="2" fill="#E2E9F4"/></svg>';

  var bkLastCode = '';    /* 화면에 띄운 코드(복사·길이 표시) */
  var bkInputText = '';   /* 붙여넣기 상자에 남의 코드를 넣었을 때 유지 */
  var bkPreview = null;   /* {ok, kind:'code'|'json', obj|backup, sum, at} 또는 {ok:false, error} */
  var bkRestored = false; /* 방금 복원했는지(되돌리기 안내) */

  function bkHas(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
  function bkNum(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function bkStr(v) { return (typeof v === 'string') ? v : ''; }
  function bkIsObj(v) { return !!v && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]'; }

  /* ── 바이트 · base64url ───────────────────────────── */

  function bkUtf8Enc(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0xd800 || c >= 0xe000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else {
        var c2 = (i + 1 < s.length) ? s.charCodeAt(i + 1) : 0;
        if ((c2 & 0xfc00) !== 0xdc00) { out.push(0xef, 0xbf, 0xbd); continue; }
        i += 1;
        c = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    return out;
  }

  function bkUtf8Dec(bytes) {
    var out = '', i = 0;
    while (i < bytes.length) {
      var b = bytes[i++];
      if (b < 0x80) out += String.fromCharCode(b);
      else if (b >= 0xc0 && b < 0xe0 && i < bytes.length) {
        out += String.fromCharCode(((b & 31) << 6) | (bytes[i++] & 63));
      } else if (b >= 0xe0 && b < 0xf0 && i + 1 < bytes.length) {
        out += String.fromCharCode(((b & 15) << 12) | ((bytes[i] & 63) << 6) | (bytes[i + 1] & 63));
        i += 2;
      } else if (b >= 0xf0 && i + 2 < bytes.length) {
        var cp = ((b & 7) << 18) | ((bytes[i] & 63) << 12) | ((bytes[i + 1] & 63) << 6) | (bytes[i + 2] & 63);
        i += 3;
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      } else if (b >= 0x80 && b < 0xc0) {
        /* 앞 바이트가 빠진 조각 · 이어지는 바이트만 남은 경우 */
        out += '\ufffd';
      } else {
        out += '\ufffd';
      }
    }
    return out;
  }

  function bkB64Enc(bytes) {
    var out = '', i = 0, n = bytes.length;
    for (; i + 2 < n; i += 3) {
      var t = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += BK_B64.charAt((t >> 18) & 63) + BK_B64.charAt((t >> 12) & 63) + BK_B64.charAt((t >> 6) & 63) + BK_B64.charAt(t & 63);
    }
    var rest = n - i;
    if (rest === 1) {
      var t1 = bytes[i] << 16;
      out += BK_B64.charAt((t1 >> 18) & 63) + BK_B64.charAt((t1 >> 12) & 63);
    } else if (rest === 2) {
      var t2 = (bytes[i] << 16) | (bytes[i + 1] << 8);
      out += BK_B64.charAt((t2 >> 18) & 63) + BK_B64.charAt((t2 >> 12) & 63) + BK_B64.charAt((t2 >> 6) & 63);
    }
    return out;
  }

  function bkB64Dec(str) {
    var out = [], buf = 0, bits = 0;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charAt(i);
      var v = BK_B64.indexOf(ch);
      if (v < 0 && ch === '+') v = 62;
      else if (v < 0 && ch === '/') v = 63;
      if (v < 0) throw new Error('bad-char');
      buf = ((buf << 6) | v) & 0xffffff;
      bits += 6;
      if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
    }
    return out;
  }

  /* ── LZ77 (바이트) ─────────────────────────────────
     토큰: 0 + 8bit(글자) / 1 + 9bit(거리-1) + 8bit(길이-4)
     find·반복되는 키·날짜가 많아 JSON 이 보통 3~5배 줄어든다. */

  var BK_MINLEN = 3;   /* 최소 일치 길이 — 압축·해제가 같은 값을 쓴다 */

  function bkLzPack(bytes) {
    var n = bytes.length;
    var out = [], cur = 0, bits = 0;
    function put(val, count) {
      for (var i = count - 1; i >= 0; i--) {
        cur = (cur << 1) | ((val >> i) & 1);
        bits += 1;
        if (bits === 8) { out.push(cur & 255); cur = 0; bits = 0; }
      }
    }
    var WINDOW = 1024, MINLEN = BK_MINLEN, MAXLEN = 255, CHAIN = 12;
    var head = {}, prev = [];
    function hashAt(i) { return (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]; }
    function remember(i) {
      if (i + 2 >= n) return;
      var h = hashAt(i);
      var list = head[h];
      if (!list) { list = head[h] = []; }
      list.push(i);
      if (list.length > CHAIN) list.shift();
    }
    var i = 0;
    while (i < n) {
      var bestLen = 0, bestDist = 0;
      if (i + MINLEN <= n) {
        var cands = head[hashAt(i)];
        if (cands) {
          for (var ci = cands.length - 1; ci >= 0; ci--) {
            var j = cands[ci];
            var dist = i - j;
            if (dist <= 0 || dist > WINDOW) continue;
            var len = 0;
            while (len < MAXLEN && i + len < n && bytes[j + len] === bytes[i + len]) len += 1;
            if (len > bestLen) { bestLen = len; bestDist = dist; if (len === MAXLEN) break; }
          }
        }
      }
      if (bestLen >= MINLEN) {
        put(1, 1);
        put(bestDist - 1, 10);
        put(bestLen - MINLEN, 8);
        for (var k = 0; k < bestLen; k++) remember(i + k);
        i += bestLen;
      } else {
        put(0, 1);
        put(bytes[i], 8);
        remember(i);
        i += 1;
      }
    }
    if (bits > 0) out.push((cur << (8 - bits)) & 255);
    return out;
  }

  function bkLzUnpack(packed, maxOut) {
    var out = [], cur = 0, left = 0, pos = 0;
    function bit() {
      if (left === 0) {
        if (pos >= packed.length) return -1;
        cur = packed[pos++];
        left = 8;
      }
      var b = (cur >> 7) & 1;
      cur = (cur << 1) & 255;
      left -= 1;
      return b;
    }
    function take(count) {
      var v = 0;
      for (var i = 0; i < count; i++) {
        var b = bit();
        if (b < 0) return -1;
        v = (v << 1) | b;
      }
      return v;
    }
    while (true) {
      var flag = bit();
      if (flag < 0) break;
      if (flag === 0) {
        var byte = take(8);
        if (byte < 0) break;
        out.push(byte);
      } else {
        var dist = take(10), lenv = take(8);
        if (dist < 0 || lenv < 0) break;
        var d = dist + 1, len = lenv + BK_MINLEN, start = out.length - d;
        if (start < 0) throw new Error('bad-distance');
        for (var k = 0; k < len; k++) out.push(out[start + k]);
      }
      if (out.length > maxOut) throw new Error('too-big');
    }
    return out;
  }

  /* ── 코드 만들기 · 읽기 ───────────────────────────── */

  /* 날짜는 「2020-01-01 부터 며칠」을 36진수로 줄인다(2026-12-02 → 1ywm, 10자 → 4자). */
  function bkDayCode(key) {
    var s = String(key === null || key === undefined ? '' : key);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    var t = parseKey(s).getTime();
    if (!isFinite(t)) return '';
    return Math.round((t - new Date(2020, 0, 1).getTime()) / 86400000).toString(36);
  }
  function bkKeyFromDay(code) {
    var s = String(code === null || code === undefined ? '' : code);
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;      /* 이미 날짜 모양이면 그대로 */
    var n = parseInt(s, 36);
    if (!isFinite(n) || n < 0 || n > 200000) return '';
    var d = new Date(2020, 0, 1);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }
  /* 마지막 결과는 한 글자로 */
  var BK_RESULT_OUT = { again: 'a', hard: 'h', good: 'g', easy: 'e' };
  var BK_RESULT_IN = { a: 'again', h: 'hard', g: 'good', e: 'easy' };
  function bkResultCode(v) {
    var s = bkStr(v);
    return BK_RESULT_OUT[s] || s;
  }
  function bkResultFromCode(v) {
    var s = bkStr(v);
    return BK_RESULT_IN[s] || s;
  }

  function bkEncodeObject(obj) {
    return BK_PREFIX + bkB64Enc(bkLzPack(bkUtf8Enc(JSON.stringify(obj))));
  }

  function bkDecodeCode(raw) {
    var s = String(raw === null || raw === undefined ? '' : raw).replace(/\s+/g, '');
    if (!s) return { ok: false, err: 'empty' };
    if (s.slice(0, BK_PREFIX.length).toUpperCase() !== BK_PREFIX) return { ok: false, err: 'prefix' };
    if (s.length > BK_MAX_CODE) return { ok: false, err: 'too-long' };
    var bytes, plain, obj;
    try { bytes = bkB64Dec(s.slice(BK_PREFIX.length)); } catch (e) { return { ok: false, err: 'broken' }; }
    try { plain = bkUtf8Dec(bkLzUnpack(bytes, 4 * 1024 * 1024)); } catch (e2) { return { ok: false, err: 'broken' }; }
    try { obj = JSON.parse(plain); } catch (e3) { return { ok: false, err: 'broken' }; }
    if (!bkIsObj(obj) || obj.v !== 1) return { ok: false, err: 'format' };
    if (!bkIsObj(obj.p) && !bkIsObj(obj.d) && !(obj.c && obj.c.length)) return { ok: false, err: 'format' };
    return { ok: true, obj: obj };
  }

  /* 설정: 이용권 상태(premium_status)만 빼고 담는다 — 기기별 값이라 따라가면 안 된다. */
  function bkSettingsForCode() {
    var out = {};
    for (var k in settings) {
      if (!bkHas(settings, k)) continue;
      if (k === 'premium_status') continue;
      out[k] = settings[k];
    }
    return out;
  }

  /* 단어별 진도: [단계, 다음 복습일, 처음 배운 날, 총 복습, 성공, 난이도, 반복, 마지막 결과, 마지막 복습일]
     건너뛴 단어는 ['s', 건너뛴 날] 하나로 줄인다. */
  function bkProgressMap() {
    var out = {};
    for (var id in progress) {
      if (!bkHas(progress, id)) continue;
      var p = progress[id];
      if (!p || typeof p !== 'object') continue;
      if (p.skipped === true) { out[id] = ['s', bkDayCode(p.skippedAt)]; continue; }
      var step = stepOf(p);
      if (step < 0) step = 0;
      out[id] = [
        step,
        bkDayCode(p.nextReviewDate),
        bkDayCode(p.firstLearned),
        bkNum(p.totalReviews, 0),
        bkNum(p.successCount, 0),
        bkNum(p.easeFactor, 2.5),
        bkNum(p.repetitions, 0),
        bkResultCode(p.lastResult),
        bkDayCode(p.lastReviewed)
      ];
    }
    return out;
  }

  /* 하루 기록: [새 단어, 복습 횟수, 채점, 정답, 회차별 수, 회차별 단어] */
  function bkDailyMap() {
    var out = {}, keys = [], n = 0;
    try { n = localStorage.length || 0; } catch (e) { n = 0; }
    if (n > 0) {
      for (var i = 0; i < n; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('rv_d_') === 0) keys.push(k.slice(5));
      }
    } else {
      for (var dk in dailyCache) { if (bkHas(dailyCache, dk)) keys.push(dk); }
    }
    for (var j = 0; j < keys.length; j++) {
      var d = daily(keys[j]);
      out[bkDayCode(keys[j]) || keys[j]] = [
        d.newIds || [],
        bkNum(d.reviews, 0),
        bkNum(d.grades, 0),
        bkNum(d.success, 0),
        bkIsObj(d.reviewSteps) ? d.reviewSteps : null,
        bkIsObj(d.reviewStepIds) ? d.reviewStepIds : null
      ];
    }
    return out;
  }

  function bkCustomForCode() {
    var out = [];
    for (var i = 0; i < customWords.length; i++) {
      var c = customWords[i];
      if (!c || typeof c !== 'object' || !c.word) continue;
      var syn = [];
      if (Object.prototype.toString.call(c.synonyms) === '[object Array]') syn = c.synonyms;
      out.push({
        id: bkStr(c.id), word: bkStr(c.word), phonetic: bkStr(c.phonetic), pos: bkStr(c.pos),
        meaning: bkStr(c.meaning), synonyms: syn, example: bkStr(c.example), exampleKo: bkStr(c.exampleKo),
        level: bkStr(c.level) || 'basic', createdAt: bkStr(c.createdAt)
      });
    }
    return out;
  }

  function bkBuildObject() {
    return { v: 1, t: (new Date()).toISOString(), s: bkSettingsForCode(), p: bkProgressMap(), d: bkDailyMap(), c: bkCustomForCode(), k: speakLogForCode() };
  }

  function bkMakeCode() {
    var obj = bkBuildObject();
    var code = bkEncodeObject(obj);
    bkLastCode = code;
    return code;
  }

  /* 백업 객체(코드) → 복원할 저장값 묶음(importBackupObject 가 그대로 받는 모양) */
  function bkObjectToKeys(obj) {
    var keys = {}, st = {};
    for (var k in settings) { if (bkHas(settings, k)) st[k] = settings[k]; }
    if (bkIsObj(obj.s)) {
      for (var sk in obj.s) {
        if (!bkHas(obj.s, sk)) continue;
        if (sk === 'premium_status') continue;
        st[sk] = obj.s[sk];
      }
    }
    keys[SET_KEY] = st;

    if (Object.prototype.toString.call(obj.c) === '[object Array]') keys[CUSTOM_KEY] = obj.c;

    var p = bkIsObj(obj.p) ? obj.p : {};
    for (var id in p) {
      if (!bkHas(p, id)) continue;
      var entry = bkProgressEntry(p[id]);
      if (entry) keys['rv_p_' + id] = entry;
    }
    if (Object.prototype.toString.call(obj.k) === '[object Array]') {
      var sp = [];
      for (var ki = 0; ki < obj.k.length; ki++) {
        var spk = bkSpeakEntry(obj.k[ki]);
        if (spk) sp.push(spk);
      }
      if (sp.length) keys[SPEAK_KEY] = sp;
    }
    var d = bkIsObj(obj.d) ? obj.d : {};
    for (var day in d) {
      if (!bkHas(d, day)) continue;
      var key = bkKeyFromDay(day);
      if (!key) continue;
      var dd = bkDailyEntry(d[day]);
      if (dd) keys['rv_d_' + key] = dd;
    }
    return keys;
  }

  function bkProgressEntry(rec) {
    if (Object.prototype.toString.call(rec) !== '[object Array]') return null;
    if (rec[0] === 's') return { skipped: true, skippedAt: bkKeyFromDay(rec[1]) || bkStr(rec[1]) };
    var step = Math.round(bkNum(rec[0], 0));
    if (step < 0) step = 0;
    if (step > STEPS.length - 1) step = STEPS.length - 1;
    var next = bkKeyFromDay(rec[1]);
    if (!next) return null;                       /* 다음 복습일이 없으면 진도로 볼 수 없다 */
    var ef = bkNum(rec[5], 2.5);
    return {
      step: step,
      repetitions: bkNum(rec[6], 0),
      intervalDays: STEPS[step],
      easeFactor: ef,
      nextReviewDate: next,
      stage: step >= 5 ? 'long' : (step >= 2 ? 'review' : 'short'),
      lastResult: bkResultFromCode(rec[7]),
      lastReviewed: bkKeyFromDay(rec[8]),
      firstLearned: bkKeyFromDay(rec[2]) || next,
      totalReviews: bkNum(rec[3], 0),
      successCount: bkNum(rec[4], 0)
    };
  }

  function bkDailyEntry(rec) {
    if (Object.prototype.toString.call(rec) !== '[object Array]') return null;
    var ids = [];
    if (Object.prototype.toString.call(rec[0]) === '[object Array]') {
      for (var i = 0; i < rec[0].length; i++) { if (typeof rec[0][i] === 'string') ids.push(rec[0][i]); }
    }
    var out = { newIds: ids, reviews: bkNum(rec[1], 0), grades: bkNum(rec[2], 0), success: bkNum(rec[3], 0) };
    if (bkIsObj(rec[4])) out.reviewSteps = rec[4];
    if (bkIsObj(rec[5])) out.reviewStepIds = rec[5];
    return out;
  }

  /* ── 규모 · 시각 ─────────────────────────────────── */

  function bkObjSummary(obj) {
    var words = 0, skipped = 0, reviews = 0, days = 0, customs = 0, speaks = 0;
    var p = bkIsObj(obj.p) ? obj.p : {}, d = bkIsObj(obj.d) ? obj.d : {};
    for (var id in p) {
      if (!bkHas(p, id)) continue;
      var r = p[id];
      if (Object.prototype.toString.call(r) === '[object Array]' && r[0] === 's') skipped += 1;
      else if (r) words += 1;
    }
    for (var day in d) {
      if (!bkHas(d, day)) continue;
      days += 1;
      var r2 = d[day];
      if (Object.prototype.toString.call(r2) === '[object Array]') reviews += bkNum(r2[1], 0);
    }
    if (Object.prototype.toString.call(obj.c) === '[object Array]') customs = obj.c.length;
    if (Object.prototype.toString.call(obj.k) === '[object Array]') speaks = obj.k.length;
    return { words: words, skipped: skipped, reviews: reviews, days: days, customs: customs, speaks: speaks };
  }

  function bkCurrentSummary() {
    var words = 0, skipped = 0;
    for (var id in progress) {
      if (!bkHas(progress, id)) continue;
      var p = progress[id];
      if (!p) continue;
      if (p.skipped === true) skipped += 1;
      else words += 1;
    }
    var reviews = 0, days = 0, n = 0;
    try { n = localStorage.length || 0; } catch (e) { n = 0; }
    for (var i = 0; i < n; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf('rv_d_') !== 0) continue;
      days += 1;
      var v = STORE.get(k, null);
      if (bkIsObj(v)) reviews += bkNum(v.reviews, 0);
    }
    return { words: words, skipped: skipped, reviews: reviews, days: days, customs: customWords.length, speaks: speakLog.length };
  }

  function bkParseTime(iso) {
    var t = Date.parse(String(iso === null || iso === undefined ? '' : iso));
    return isFinite(t) ? t : 0;
  }
  function bkWhen(iso) {
    var t = bkParseTime(iso);
    if (!t) return '';
    var d = new Date(t);
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function bkAgo(iso) {
    var t = bkParseTime(iso);
    if (!t) return '';
    var ms = (new Date()).getTime() - t;
    if (ms < 0) ms = 0;
    var min = Math.floor(ms / 60000);
    if (min < 2) return '방금 전';
    if (min < 60) return min + '분 전';
    var hr = Math.floor(min / 60);
    if (hr < 24) return hr + '시간 전';
    var day = Math.floor(hr / 24);
    if (day < 31) return day + '일 전';
    return Math.floor(day / 30) + '개월 전';
  }

  function bkMeta() {
    var m = STORE.get(BK_META_KEY, null);
    if (!bkIsObj(m) || typeof m.at !== 'string') return null;
    return m;
  }
  /* 백업을 남긴 시각을 기록한다. 복원 직후에는 백업 당시 시각(at)을 그대로 적는다. */
  function bkSaveMeta(sum, at) {
    var s = sum || bkCurrentSummary();
    var m = {
      at: (typeof at === 'string' && bkParseTime(at)) ? at : (new Date()).toISOString(),
      words: bkNum(s.words, 0), reviews: bkNum(s.reviews, 0),
      days: bkNum(s.days, 0), customs: bkNum(s.customs, 0)
    };
    STORE.set(BK_META_KEY, m);
    return m;
  }

  /* 설정 화면 배지 — 7일 넘게 백업하지 않았고 진도가 있으면 조용히 알린다. */
  function bkBadge() {
    var sum = bkCurrentSummary();
    if (!sum.words && !sum.skipped) return null;
    var m = bkMeta();
    if (!m) return { text: '백업 전', stale: true };
    var days = Math.floor(((new Date()).getTime() - bkParseTime(m.at)) / 86400000);
    if (days >= BK_STALE_DAYS) return { text: '백업한 지 ' + days + '일', stale: true };
    return null;
  }

  function bkRowHTML() {
    var b = bkBadge();
    return '<button class="setting-row bk-open" data-action="open-progress-backup">' +
      '<span>' + SVG_BK + ' 진도 백업 · 복원</span>' +
      (b ? '<b class="bk-badge">' + esc(b.text) + '</b>' : '<b>코드 · 파일</b>') + '</button>' +
      '<p class="sheet-note bk-hint">기기를 바꾸기 전에 백업 코드를 꼭 저장하세요. 코드 한 줄이나 파일 하나로 새 기기에서 그대로 이어서 공부할 수 있어요.</p>';
  }

  /* ── 화면 ───────────────────────────────────────── */

  function bkSheetHTML() {
    var sum = bkCurrentSummary();
    var m = bkMeta();
    var code = bkLastCode;
    var html = '';
    html += '<p class="sheet-sub">학습 진도 · 복습 일정 · 설정 · 내 단어를 한 줄 코드나 파일로 옮겨요. 이용권(PRO)은 담기지 않아요.</p>';

    html += '<div class="bk-info">' +
      '<p class="bk-info-top">지금 진도</p>' +
      '<p class="bk-info-num">학습 단어 <b>' + numTxt(sum.words) + '개</b>' +
      (sum.skipped ? ' · 건너뜀 ' + numTxt(sum.skipped) + '개' : '') +
      '<br>복습 <b>' + numTxt(sum.reviews) + '회</b> · 학습일 <b>' + numTxt(sum.days) + '일</b>' +
      (sum.customs ? ' · 내 단어 ' + numTxt(sum.customs) + '개' : '') + '</p>' +
      '<p class="bk-info-meta">' + (m ? '마지막 백업 ' + bkWhen(m.at) + ' · ' + bkAgo(m.at) : '아직 백업한 적이 없어요') + '</p></div>';

    html += '<p class="sheet-label">① 백업 코드</p>';
    html += '<textarea id="bk-code" class="bk-code" readonly rows="4" aria-label="백업 코드">' + esc(code) + '</textarea>';
    html += '<p class="bk-codelen">' + (code ? numTxt(code.length) + '자 · 메모·메일에 붙여넣어 두세요' : '') + '</p>';
    if (code && code.length > 1200) html += '<p class="sheet-note">코드가 길어요. 여러 번 옮길 일이 있으면 「파일로 저장」을 권해요.</p>';
    if (!sum.words && !sum.skipped) html += '<p class="sheet-note">아직 학습한 단어가 없어요. 조금 공부한 뒤에 백업해 두세요.</p>';
    html += '<div class="bk-acts"><button class="btn primary" data-action="bk-copy">백업 코드 복사</button>' +
      '<button class="btn ghost" data-action="bk-file">파일로 저장(.json)</button></div>';

    html += '<p class="sheet-label">② 백업 코드 붙여넣기</p>';
    html += '<textarea id="bk-code-input" class="bk-code bk-code-in" rows="3" placeholder="RV1-…" aria-label="백업 코드 붙여넣기">' + esc(bkInputText) + '</textarea>';
    html += '<div class="bk-acts"><button class="btn ghost" data-action="bk-check">코드 확인</button>' +
      '<label class="btn ghost bk-file-row">파일 선택(.json)<input id="backup-file" class="bk-input" type="file" accept=".json,.txt"></label></div>';
    html += '<p class="sheet-note">복원은 합치기가 아니라 <b>교체</b>예요. 지금 진도는 백업 시점으로 바뀌고, 복원 직전 상태는 따로 저장해 두었다가 한 번 되돌릴 수 있어요.</p>';

    if (bkPreview) html += bkPreviewHTML();
    if (bkRestored) html += bkUndoHTML();
    return html;
  }

  function bkPreviewHTML() {
    var pv = bkPreview;
    if (!pv || !pv.ok) {
      return '<div class="bk-preview bk-err"><p class="bk-pv-top">복원할 수 없어요</p>' +
        '<p class="bk-pv-msg">' + esc(pv ? pv.error : '') + '</p>' +
        '<button class="btn ghost" data-action="bk-cancel-preview">닫기</button></div>';
    }
    var s = pv.sum, cur = bkCurrentSummary();
    var rows = [
      ['백업 시각', bkWhen(pv.at) + (bkAgo(pv.at) ? ' · ' + bkAgo(pv.at) : '')],
      ['학습 단어', numTxt(s.words) + '개 → 지금 ' + numTxt(cur.words) + '개'],
      ['복습 기록', numTxt(s.reviews) + '회 → 지금 ' + numTxt(cur.reviews) + '회'],
      ['학습일', numTxt(s.days) + '일 → 지금 ' + numTxt(cur.days) + '일'],
      ['내 단어', numTxt(s.customs) + '개 → 지금 ' + numTxt(cur.customs) + '개'],
      ['말하기 기록', numTxt(s.speaks) + '건 → 지금 ' + numTxt(cur.speaks) + '건']
    ];
    var html = '<div class="bk-preview"><p class="bk-pv-top">이 백업으로 복원할까요?</p><dl class="bk-pv-list">';
    for (var i = 0; i < rows.length; i++) html += '<dt>' + esc(rows[i][0]) + '</dt><dd>' + rows[i][1] + '</dd>';
    html += '</dl><p class="bk-pv-note">복원하면 지금 기록은 <b>교체</b>돼요(합치지 않아요). 지금 상태는 자동으로 따로 저장해 두고, 복원 직후 한 번 되돌릴 수 있어요.</p>';
    html += '<button class="btn primary" data-action="bk-restore">이 백업으로 복원</button>';
    html += '<button class="btn ghost" data-action="bk-cancel-preview">취소</button></div>';
    return html;
  }

  function bkUndoHTML() {
    var snap = STORE.get(BK_UNDO_KEY, null);
    if (!snap || !snap.keys) return '';
    return '<div class="bk-undo"><p class="bk-undo-top">복원을 마쳤어요</p>' +
      '<p class="bk-undo-sub">' + (bkWhen(snap.at) || '복원 직전') + ' 상태로 되돌릴 수 있어요(한 번만).</p>' +
      '<button class="btn ghost" data-action="bk-undo">되돌리기</button></div>';
  }

  function openProgressBackup(tone) {
    if (!isPro()) { openProSheet('backup'); return; }
    sheetMode = 'backup';
    bkPreview = null;
    bkInputText = '';
    bkRestored = (tone === 'restored');
    bkMakeCode();
    document.getElementById('sheet-title').textContent = '진도 백업 · 복원';
    document.getElementById('sheet-body').innerHTML = bkSheetHTML();
    var bf = document.getElementById('backup-file');
    if (bf && bf.addEventListener) bf.addEventListener('change', onBackupFilePicked);
    showSheet();
  }

  /* 미리보기만 다시 그린다(붙여넣은 코드는 그대로 둔다). */
  function bkRerender() {
    bkMakeCode();
    document.getElementById('sheet-body').innerHTML = bkSheetHTML();
    var bf = document.getElementById('backup-file');
    if (bf && bf.addEventListener) bf.addEventListener('change', onBackupFilePicked);
  }

  function bkErrText(err) {
    if (err === 'prefix') return '백업 코드가 아니에요. RV1- 로 시작하는 코드를 붙여넣어 주세요.';
    if (err === 'too-long') return '코드가 너무 길어요. 복사한 내용이 맞는지 확인해 주세요.';
    if (err === 'format') return '백업 코드 형식이 아니에요. 리리 보카에서 복사한 코드인지 확인해 주세요.';
    if (err === 'empty') return '백업 코드를 붙여넣어 주세요.';
    return '백업 코드를 읽지 못했어요. 일부만 복사됐는지 확인해 주세요.';
  }

  function bkShowPreviewError(msg) {
    bkPreview = { ok: false, error: msg };
    bkRestored = false;
    bkRerender();
    toast(msg);
    return bkPreview;
  }

  /* 붙여넣은 코드 → 미리보기 */
  function bkPreviewCode(text) {
    var dec = bkDecodeCode(text);
    if (!dec.ok) return bkShowPreviewError(bkErrText(dec.err));
    var sum = bkObjSummary(dec.obj);
    if (!sum.words && !sum.skipped && !sum.days && !sum.customs && !sum.speaks) {
      return bkShowPreviewError('이 백업에는 담긴 진도가 없어요.');
    }
    bkPreview = { ok: true, kind: 'code', obj: dec.obj, sum: sum, at: dec.obj.t || '' };
    bkRestored = false;
    bkRerender();
    return bkPreview;
  }

  function bkPreviewFromInput() {
    var el = document.getElementById('bk-code-input');
    var text = (el && el.value !== undefined && el.value !== null) ? String(el.value) : bkInputText;
    bkInputText = text;
    return bkPreviewCode(text);
  }

  /* 예전 JSON 백업 파일도 미리보기를 거쳐 복원한다. */
  function bkSummaryFromBackup(bk) {
    var p = (bk && bkIsObj(bk.keys)) ? bk.keys : {};
    var words = 0, skipped = 0, reviews = 0, days = 0, customs = 0, speaks = 0;
    for (var k in p) {
      if (!bkHas(p, k)) continue;
      if (k.indexOf('rv_p_') === 0) {
        if (p[k] && p[k].skipped === true) skipped += 1;
        else if (p[k]) words += 1;
      } else if (k.indexOf('rv_d_') === 0) {
        days += 1;
        if (bkIsObj(p[k])) reviews += bkNum(p[k].reviews, 0);
      } else if (k === CUSTOM_KEY && Object.prototype.toString.call(p[k]) === '[object Array]') {
        customs = p[k].length;
      } else if (k === SPEAK_KEY && Object.prototype.toString.call(p[k]) === '[object Array]') {
        speaks = p[k].length;
      }
    }
    return { words: words, skipped: skipped, reviews: reviews, days: days, customs: customs, speaks: speaks };
  }

  function bkPreviewFileText(text) {
    var t = String(text === null || text === undefined ? '' : text).trim();
    if (!t) return bkShowPreviewError('파일이 비어 있어요.');
    if (/^RV1-/i.test(t.replace(/\s+/g, ''))) { bkInputText = t; return bkPreviewCode(t); }
    var obj = null;
    try { obj = JSON.parse(t); } catch (e) { obj = null; }
    if (!obj || typeof obj !== 'object') return bkShowPreviewError('백업 파일을 읽지 못했어요. JSON 형식인지 확인해 주세요.');
    if (obj.app && obj.app !== BACKUP_APP && BACKUP_APP_LEGACY.indexOf(obj.app) < 0) {
      return bkShowPreviewError('리리 보카 백업 파일이 아니에요.');
    }
    var sum = bkSummaryFromBackup(obj);
    if (!sum.words && !sum.skipped && !sum.days && !sum.speaks) return bkShowPreviewError('이 백업에는 담긴 진도가 없어요.');
    bkPreview = { ok: true, kind: 'json', backup: obj, sum: sum, at: bkStr(obj.exportedAt) };
    bkRestored = false;
    bkRerender();
    return bkPreview;
  }

  /* 복원: 지금 상태를 따로 저장한 뒤 백업으로 교체한다. */
  function bkRestore() {
    if (!isPro()) { openProSheet('backup'); return { ok: false, count: 0 }; }
    var pv = bkPreview;
    if (!pv || !pv.ok) { toast('먼저 백업을 확인해 주세요.'); return { ok: false, count: 0 }; }

    var snap = backupObject();
    STORE.set(BK_UNDO_KEY, { at: (new Date()).toISOString(), keys: snap.keys });

    var res;
    if (pv.kind === 'json') {
      res = importBackupObject(pv.backup);
    } else {
      res = importBackupObject({
        app: BACKUP_APP, kind: BACKUP_KIND, version: BACKUP_VERSION,
        exportedAt: pv.at, count: 0, keys: bkObjectToKeys(pv.obj)
      });
    }
    if (!res || !res.ok) { STORE.remove(BK_UNDO_KEY); return res || { ok: false, count: 0 }; }

    bkSaveMeta(pv.sum, pv.at);
    bkPreview = null;
    openProgressBackup('restored');
    return res;
  }

  /* 되돌리기 1회 */
  function bkUndo() {
    if (!isPro()) { openProSheet('backup'); return { ok: false, count: 0 }; }
    var snap = STORE.get(BK_UNDO_KEY, null);
    if (!snap || !snap.keys) { toast('되돌릴 백업이 없어요.'); return { ok: false, count: 0 }; }
    var res = importBackupObject({ app: BACKUP_APP, kind: BACKUP_KIND, version: BACKUP_VERSION, keys: snap.keys });
    if (res && res.ok) {
      STORE.remove(BK_UNDO_KEY);
      bkPreview = null;
      openProgressBackup('');
      toast('복원 직전 상태로 되돌렸어요.');
    }
    return res || { ok: false, count: 0 };
  }

  /* 파일로 저장(.json) — 저장하면 「백업했다」로 기록한다. */
  function bkExportFile() {
    var json = exportBackup();
    if (!json) return false;               /* 판매용 웹의 무료 상태: 이용권 안내가 열린다 */
    bkSaveMeta();
    bkRerender();
    return true;
  }

  /* 코드 상자에서 골라 복사(클립보드 API 가 없거나 막힌 환경) */
  function bkSelectCopy(code) {
    var ta = document.getElementById('bk-code');
    if (!ta) return false;
    var ok = false;
    try { if (ta.focus) ta.focus(); } catch (e) {}
    try { if (ta.select) ta.select(); } catch (e2) {}
    try { if (ta.setSelectionRange) ta.setSelectionRange(0, code.length); } catch (e3) {}
    try { if (document.execCommand) ok = !!document.execCommand('copy'); } catch (e4) { ok = false; }
    return ok;
  }

  function bkCopyCode() {
    if (!bkLastCode) bkMakeCode();
    var code = bkLastCode;
    var meta = bkCurrentSummary();
    var finish = function (ok) {
      bkSaveMeta(meta);
      bkRerender();
      toast(ok ? ('백업 코드를 복사했어요 · ' + numTxt(code.length) + '자') : ('코드 상자를 길게 눌러 복사해 주세요 · ' + numTxt(code.length) + '자'));
    };
    var clip = null;
    try { if (typeof navigator !== 'undefined' && navigator) clip = navigator.clipboard || null; } catch (e5) { clip = null; }
    if (clip && clip.writeText) {
      try {
        var pr = clip.writeText(code);
        if (pr && pr.then) pr.then(function () { finish(true); }, function () { finish(bkSelectCopy(code)); });
        else finish(true);
        return true;
      } catch (e6) {
        finish(bkSelectCopy(code));
        return true;
      }
    }
    finish(bkSelectCopy(code));
    return true;
  }

  /* ═══════════════ 10-d. 말해 보기 · 말하기 기록 ═══════════════

     학습·복습 화면에서 목표 문장을 마이크로 읽고, 「말했는지」만 확인한다(발음 점수 아님).
     - 통과 기준: 목표 문장 단어 일치율 0.7 이상 · 0.8초 이상 음성 · 목표 단어 포함
     - 인식이 없는 브라우저(iOS Safari 등)는 「직접 말하고 체크」로 대신한다.
     - 기록은 기기 localStorage(rv_speak_log)에 최근 300건. 오디오는 저장하지 않는다.
     - 학원 연결 URL 에 speak=1 이 붙어 있으면 「말하기 필수」 — 건너뛰기 숨김. 실패해도 재시도만 요구한다. */

  var SPEAK_KEY = 'rv_speak_log';
  var SPEAK_MAX = 300;
  var SPEAK_PASS_RATIO = 0.7;
  var SPEAK_MIN_MS = 800;
  var SPEAK_LISTEN_MAX = 15000;
  var SPEAK_STAGE_KO = { first: '첫 학습', d1: '1일차', d3: '3일차', d7: '7일차', d14: '14일차', d30: '30일차' };

  var speakLog = [];
  var speakState = null;     /* 지금 열려 있는 시트 상태 */
  var speakClock = null;     /* 시계 주입(검증용) — 비어 있으면 실제 시각 */
  function speakNow() { return (speakClock === null) ? (new Date()).getTime() : speakClock; }
  var speakRec = null;       /* SpeechRecognition 인스턴스 */
  var speakSentIds = {};     /* 이번 세션에서 말해 보기를 마친 단어 */
  var speakCtaSeen = {};     /* 자동재생이 끝나 「말해 보기」를 한 번 내민 단어 */

  function speakStageKo(stage) { return SPEAK_STAGE_KO[stage] || '학습'; }

  /* 이전 단계(step) → 단계 이름. 첫 학습은 prev 가 없다. */
  function speakStageOfStep(step) {
    if (step === null || step === undefined || step < 0) return 'first';
    if (step === 0) return 'first';
    if (step === 1) return 'd1';
    if (step === 2) return 'd3';
    if (step === 3) return 'd7';
    if (step === 4) return 'd14';
    return 'd30';
  }

  function speakSupported() {
    try {
      return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    } catch (e) { return false; }
  }

  /* 학원 연결 URL 에 speak=1 이 있으면 말하기 필수(웹앱·시트가 없으면 기본 꺼짐). */
  function speakRequired() {
    try {
      if (typeof academy !== 'undefined' && academy && academy.url) {
        return /[?&]speak=1(?:&|$)/.test(String(academy.url));
      }
    } catch (e) {}
    return false;
  }

  /* ── 기록 저장 ─────────────────────────────────── */

  function speakLoad() {
    var saved = STORE.get(SPEAK_KEY, null);
    speakLog = [];
    if (Object.prototype.toString.call(saved) === '[object Array]') {
      for (var i = 0; i < saved.length; i++) {
        var e = saved[i];
        if (e && typeof e === 'object' && typeof e.word === 'string') speakLog.push(e);
      }
    }
    if (speakLog.length > SPEAK_MAX) speakLog = speakLog.slice(speakLog.length - SPEAK_MAX);
  }

  function speakSave() {
    if (speakLog.length > SPEAK_MAX) speakLog = speakLog.slice(speakLog.length - SPEAK_MAX);
    STORE.set(SPEAK_KEY, speakLog);
  }

  function speakAdd(entry) {
    if (!entry || !entry.word) return null;
    var rec = {
      at: entry.at || (new Date()).toISOString(),
      stage: entry.stage || 'first',
      word: String(entry.word),
      target: String(entry.target || ''),
      transcript: String(entry.transcript || ''),
      matched: entry.matched === true,
      attempts: (typeof entry.attempts === 'number' && entry.attempts > 0) ? entry.attempts : 1
    };
    if (entry.self === true) rec.self = true;
    speakLog.push(rec);
    speakSave();
    return rec;
  }

  /* ── 판정 ─────────────────────────────────────── */

  function speakWords(s) {
    return String(s === null || s === undefined ? '' : s).toLowerCase()
      .replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(function (x) { return !!x; });
  }

  function speakJudge(target, transcript, word) {
    var t = speakWords(target), said = speakWords(transcript);
    var hit = 0, ratio = 0, hasWord = false;
    if (t.length && said.length) {
      var pool = {};
      for (var i = 0; i < said.length; i++) pool[said[i]] = (pool[said[i]] || 0) + 1;
      for (var j = 0; j < t.length; j++) {
        if (pool[t[j]]) { hit += 1; pool[t[j]] -= 1; }
      }
      ratio = hit / t.length;
      var w = speakWords(word);
      hasWord = !w.length;
      for (var k = 0; k < w.length && !hasWord; k++) {
        if (said.indexOf(w[k]) >= 0) hasWord = true;
      }
    }
    return { matched: !!(t.length && said.length && ratio >= SPEAK_PASS_RATIO && hasWord), ratio: ratio, hasWord: hasWord };
  }

  /* ── 화면 ─────────────────────────────────────── */

  function speakCtaHTML(stage, w, target, ready) {
    if (!w) return '';
    var id = w.id || w.word;
    var done = !!speakSentIds[id];
    if (speakCtaSeen[id]) ready = true;   /* 한 번 내민 카드는 다시 그려도 그대로 보인다 */
    return '<button class="speak-cta' + (ready ? ' on' : '') + (done ? ' done' : '') + '" id="speak-cta" ' +
      'data-action="open-speak" data-stage="' + esc(stage) + '" data-word="' + esc(id) + '">' +
      '<span class="sp-mic" aria-hidden="true">' + SVG_MIC + '</span>' +
      '<span class="sp-txt"><b>' + (done ? '말해 봤어요' : '말해 보기') + '</b>' +
      '<span>' + (done ? '다시 해도 좋아요' : (speakSupported() ? '예문을 소리 내어 읽어 보세요' : '직접 말하고 체크할 수 있어요')) + '</span></span>' +
      (speakRequired() ? '<span class="sp-req">학원 확인</span>' : '<i class="sp-go" aria-hidden="true">›</i>') +
      '</button>';
  }

  function speakRevealCta() {
    var el = document.getElementById('speak-cta');
    if (!el) return;
    try {
      var id = el.getAttribute ? el.getAttribute('data-word') : '';
      if (id) speakCtaSeen[id] = 1;
    } catch (e) {}
    if (el.classList && el.classList.add) el.classList.add('on');
  }

  function speakSheetHTML() {
    var S = speakState;
    if (!S) return '';
    var w = WORD_MAP[S.id] || null;
    var head = '<p class="sheet-sub">' + esc(speakStageKo(S.stage)) + ' · 목표 문장을 소리 내어 읽어 보세요.' +
      (speakRequired() ? '<br><b class="sp-req-line">이 학원은 말하기를 확인합니다.</b>' : '') + '</p>';
    var target = '<div class="sp-target"><p class="sp-word">' + esc(S.word) + '</p>' +
      '<p class="sp-sentence">' + esc(S.target) + '</p></div>';

    if (S.phase === 'listen') {
      return head + target +
        '<div class="sp-listen"><span class="sp-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
        '<p class="sp-listen-t">듣고 있어요…</p>' +
        '<p class="sp-heard">' + (S.transcript ? esc(S.transcript) : '마이크에 대고 읽어 주세요') + '</p></div>' +
        '<button class="btn ghost" data-action="speak-stop">그만 듣기</button>' +
        '<p class="sheet-note">' + SPEAK_MIN_MS / 1000 + '초 이상 읽으면 확인해요. 15초가 지나면 스스로 멈춰요.</p>';
    }

    if (S.phase === 'done') {
      var ok = S.matched === true;
      var body = '<div class="sp-result ' + (ok ? 'ok' : 'bad') + '">' +
        '<p class="sp-verdict">' + (ok ? '✓ 말했어요' : '✕ 다시 해 볼까요') + '</p>' +
        '<p class="sp-heard">' + (S.transcript ? '“' + esc(S.transcript) + '”' : (S.self ? '직접 말하고 체크했어요' : '음성을 듣지 못했어요')) + '</p>' +
        (S.ratio !== undefined && !S.self ? '<p class="sp-ratio">문장 일치 ' + Math.round(S.ratio * 100) + '%</p>' : '') +
        '</div>';
      var acts = '<div class="sp-acts">' +
        '<button class="btn primary" data-action="speak-close">' + (ok ? '확인' : '닫기') + '</button>' +
        (ok ? '' : '<button class="btn ghost" data-action="speak-again">다시 말하기</button>' +
          '<button class="btn ghost" data-action="speak-self">직접 말하고 체크</button>') +
        (!speakRequired() || ok ? '' : '') + '</div>' +
        (speakRequired() && !ok ? '<p class="sheet-note">말하기를 확인하면 다음으로 넘어갈 수 있어요. 인식이 안 되면 「직접 말하고 체크」를 눌러 주세요.</p>' : '');
      return head + target + body + acts;
    }

    /* idle */
    var main = speakSupported()
      ? '<button class="btn primary" data-action="speak-start">' + SVG_MIC + ' 말하기 시작</button>' +
        '<button class="btn ghost" data-action="speak-self">직접 말하고 체크</button>'
      : '<p class="sp-note">이 브라우저에서는 음성 인식을 지원하지 않아요. 소리 내어 읽은 뒤 「직접 말하고 체크」를 눌러 주세요.</p>' +
        '<button class="btn primary" data-action="speak-self">직접 말하고 체크</button>';
    return head + target + '<div class="sp-acts">' + main + '</div>' +
      (speakRequired() ? '' : '<button class="btn ghost sp-skip" data-action="speak-skip">건너뛰기</button>') +
      '<p class="sheet-note">' + (speakSupported()
        ? '마이크는 「말하기 시작」을 누르면 켜져요. 인식은 인터넷이 필요하고, 실패해도 학습은 그대로 이어져요.'
        : '읽고 난 뒤 직접 체크하면 같은 기록이 남아요.') + '</p>';
  }

  function speakRender() {
    document.getElementById('sheet-title').textContent = '말해 보기';
    document.getElementById('sheet-body').innerHTML = speakSheetHTML();
  }

  function openSpeak(stage, id) {
    var w = WORD_MAP[id];
    if (!w) return false;
    var target = w.example || w.word;
    speakState = {
      stage: stage || 'first', id: id, word: w.word, target: target,
      phase: 'idle', transcript: '', attempts: 0, matched: null, self: false
    };
    sheetMode = 'speak';
    speakRender();
    showSheet();
    return true;
  }

  function speakStopRec() {
    var rec = speakRec;
    speakRec = null;
    try { if (rec && rec.stop) rec.stop(); } catch (e) {}
  }

  function speakCancelTimer() {
    if (speakState && speakState.timer) { clearTimeout(speakState.timer); speakState.timer = null; }
  }

  function speakStart() {
    var S = speakState;
    if (!S) return false;
    if (!speakSupported()) { return speakSelfCheck(); }
    speakCancelTimer();
    speakStopRec();
    S.attempts += 1;
    S.transcript = '';
    S.phase = 'listen';
    S.err = '';
    S.startAt = speakNow();
    var Rec = null;
    try { Rec = window.SpeechRecognition || window.webkitSpeechRecognition; } catch (e) { Rec = null; }
    if (!Rec) { S.phase = 'idle'; return speakSelfCheck(); }
    var text = '';
    var rec = new Rec();
    rec.lang = 'en-US';               /* 목표 문장은 영어 — 영어 발화로 인식한다 */
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    speakRec = rec;
    rec.onresult = function (ev) {
      var t = '';
      try {
        for (var i = 0; i < ev.results.length; i++) t += (ev.results[i][0].transcript || '') + ' ';
      } catch (e) {}
      text = t.replace(/\s+/g, ' ').trim();
      if (speakState === S) { S.transcript = text; speakRender(); }
    };
    rec.onerror = function (ev) {
      S.err = (ev && ev.error) ? String(ev.error) : 'error';
    };
    rec.onend = function () {
      if (speakRec === rec) speakRec = null;
      speakCancelTimer();
      if (speakState !== S || S.phase !== 'listen') return;
      var ms = speakNow() - (S.startAt || 0);
      speakFinish(text, ms);
    };
    try {
      rec.start();
    } catch (e2) {
      speakRec = null;
      S.phase = 'idle';
      speakRender();
      toast('마이크를 켤 수 없어요. 직접 말하고 체크해 주세요.');
      return false;
    }
    S.timer = setTimeout(function () { try { if (speakRec && speakRec.stop) speakRec.stop(); } catch (e) {} }, SPEAK_LISTEN_MAX);
    speakRender();
    return true;
  }

  function speakStop() {
    if (!speakState) return;
    speakCancelTimer();
    speakStopRec();
    if (speakState.phase === 'listen') {
      speakState.phase = 'idle';
      speakRender();
    }
  }

  function speakFinish(text, ms) {
    var S = speakState;
    if (!S) return false;
    var verdict = speakJudge(S.target, text, S.word);
    var ok = verdict.matched && (ms >= SPEAK_MIN_MS);
    S.transcript = text;
    S.ratio = verdict.ratio;
    S.ms = ms;
    S.matched = ok;
    S.self = false;
    S.phase = 'done';
    speakAdd({ stage: S.stage, word: S.word, target: S.target, transcript: text, matched: ok, attempts: S.attempts || 1 });
    if (ok) speakMarkDone(S.id);
    speakRender();
    return ok;
  }

  function speakSelfCheck() {
    var S = speakState;
    if (!S) return false;
    speakCancelTimer();
    speakStopRec();
    S.attempts = (S.attempts || 0) + 1;
    S.self = true;
    S.matched = true;
    S.ratio = undefined;
    S.ms = 0;
    S.phase = 'done';
    speakAdd({ stage: S.stage, word: S.word, target: S.target, transcript: '', matched: true, attempts: S.attempts, self: true });
    speakMarkDone(S.id);
    speakRender();
    return true;
  }

  function speakMarkDone(id) {
    if (id) speakSentIds[id] = 1;
  }

  function speakCloseSheet() {
    speakCancelTimer();
    speakStopRec();
    var S = speakState;
    speakState = null;
    closeSheet();
    if (S && session && session.phase === 'recall' && session.checked) {
      /* 정답 공개 화면이면 말해 보기 버튼 상태만 갱신한다(진도 저장은 이미 끝났다). */
      renderLearn();
      armAutoNext(session.result === 'wrong');
    }
  }

  /* 이 단어의 말해 보기를 아직 하지 않았고 학원이 필수로 켰는지 */
  function speakGateBlocked() {
    if (!speakRequired()) return false;
    if (!session || session.phase !== 'recall' || !session.checked) return false;
    var id = session.recallQueue ? session.recallQueue[session.recallIndex] : '';
    if (!id) return false;
    return !speakSentIds[id];
  }

  /* ── 오늘 단어 말해 보기 목록(세션 완료 화면 · 3일차) ── */
  function speakListHTML(ids) {
    if (!ids || !ids.length) return '';
    var html = '<section class="card sp-list"><div class="sp-list-head">' +
      '<span class="sp-list-t">말해 보기 · 오늘 단어</span>' +
      '<span class="sp-list-n">' + ids.length + '개</span></div>' +
      '<p class="sp-list-sub">한 단어씩 소리 내어 읽어 보세요. 건너뛰어도 학습 기록은 그대로예요.</p><div class="sp-list-rows">';
    for (var i = 0; i < ids.length && i < 12; i++) {
      var w = WORD_MAP[ids[i]];
      if (!w) continue;
      var done = !!speakSentIds[w.id];
      html += '<button class="sp-row' + (done ? ' done' : '') + '" data-action="open-speak" data-stage="' +
        esc(session && session.lastStage ? session.lastStage : 'first') + '" data-word="' + esc(w.id) + '">' +
        '<span class="sp-row-w">' + esc(w.word) + '</span>' +
        '<span class="sp-row-m">' + esc(w.meaning) + '</span>' +
        '<span class="sp-row-b">' + (done ? '✓' : '말하기') + '</span></button>';
    }
    html += '</div>';
    if (ids.length > 12) html += '<p class="sp-list-more">외 ' + (ids.length - 12) + '개는 단어장에서 말해 볼 수 있어요.</p>';
    return html + '</section>';
  }

  /* ── 설정: 말하기 기록 ────────────────────────── */

  function speakLogSummary() {
    var total = speakLog.length, pass = 0, self = 0;
    var by = {};
    for (var i = 0; i < speakLog.length; i++) {
      var e = speakLog[i];
      if (e.matched) pass += 1;
      if (e.self) self += 1;
      var k = e.stage || 'first';
      if (!by[k]) by[k] = { n: 0, p: 0 };
      by[k].n += 1;
      if (e.matched) by[k].p += 1;
    }
    return { total: total, pass: pass, self: self, by: by };
  }


  var SVG_MIC = '<svg class="ico-px" viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="4" y="1" width="4" height="6"/><rect x="3" y="7" width="6" height="1"/>' +
    '<rect x="5" y="8" width="2" height="2"/><rect x="4" y="10" width="4" height="1"/></svg>';

  /* 이번 세션에서 말해 볼 단어 — 틀린 단어 먼저, 그다음 세션 단어 */
  function speakSessionIds() {
    var out = [], seen = {};
    function add(id) {
      if (!id || seen[id] || !WORD_MAP[id]) return;
      seen[id] = 1;
      out.push(id);
    }
    if (!session) return out;
    var wrong = (Object.prototype.toString.call(session.wrongIds) === '[object Array]') ? session.wrongIds : [];
    for (var i = 0; i < wrong.length; i++) add(wrong[i]);
    var q = (Object.prototype.toString.call(session.queue) === '[object Array]') ? session.queue : [];
    for (var j = 0; j < q.length; j++) add(q[j]);
    return out;
  }

  /* 진도 백업 코드용 — [시각, 단계, 단어, 목표, 인식문장, 통과, 시도, 직접체크] */
  function speakLogForCode() {
    var out = [];
    for (var i = 0; i < speakLog.length; i++) {
      var e = speakLog[i];
      if (!e || !e.word) continue;
      out.push([String(e.at || ''), String(e.stage || ''), String(e.word || ''), String(e.target || ''),
        String(e.transcript || ''), e.matched ? 1 : 0, e.attempts || 1, e.self ? 1 : 0]);
    }
    return out;
  }

  function bkSpeakEntry(rec) {
    if (Object.prototype.toString.call(rec) !== '[object Array]') return null;
    if (!rec[2]) return null;
    var e = {
      at: String(rec[0] || ''), stage: String(rec[1] || 'first'), word: String(rec[2]),
      target: String(rec[3] || ''), transcript: String(rec[4] || ''),
      matched: rec[5] === 1, attempts: (typeof rec[6] === 'number' && rec[6] > 0) ? rec[6] : 1
    };
    if (rec[7] === 1) e.self = true;
    return e;
  }

  function speakLogRowHTML() {
    var s = speakLogSummary();
    return '<button class="setting-row bk-open" data-action="open-speak-log"><span>' + SVG_MIC + ' 말하기 기록</span>' +
      '<b>' + (s.total ? numTxt(s.total) + '건 · ' + Math.round(s.pass / s.total * 100) + '%' : '아직 없음') + '</b></button>';
  }

  function speakLogSheetHTML() {
    var s = speakLogSummary();
    var html = '<p class="sheet-sub">말해 보기로 확인한 기록이에요. 오디오는 저장하지 않고, 인식된 문장만 남겨요.</p>';
    html += '<div class="bk-info"><p class="bk-info-top">말하기 기록</p>' +
      '<p class="bk-info-num">모두 <b>' + numTxt(s.total) + '건</b> · 통과 <b>' +
      (s.total ? Math.round(s.pass / s.total * 100) : 0) + '%</b>' +
      (s.self ? '<br>직접 체크 ' + numTxt(s.self) + '건(인식 미지원)' : '') + '</p>' +
      '<p class="bk-info-meta">최근 ' + SPEAK_MAX + '건까지 이 기기에 저장해요</p></div>';
    if (!s.total) {
      html += '<p class="sheet-note">아직 기록이 없어요. 학습·복습 화면의 「말해 보기」로 문장을 읽으면 여기에 쌓여요.</p>';
    } else {
      var order = ['first', 'd1', 'd3', 'd7', 'd14', 'd30'];
      html += '<p class="sheet-label">단계별 통과율</p><div class="sp-by">';
      for (var i = 0; i < order.length; i++) {
        var b = s.by[order[i]];
        if (!b) continue;
        html += '<span class="sp-by-i">' + speakStageKo(order[i]) + ' <b>' + b.p + '/' + b.n + '</b></span>';
      }
      html += '</div>';
      html += '<p class="sheet-label">최근 기록</p><div class="sp-log">';
      for (var j = speakLog.length - 1; j >= 0 && j >= speakLog.length - 30; j--) {
        var e = speakLog[j];
        var when = bkWhen(e.at).slice(5);
        html += '<div class="sp-log-row' + (e.matched ? ' ok' : '') + '">' +
          '<span class="sp-log-w">' + esc(e.word) + '</span>' +
          '<span class="sp-log-s">' + speakStageKo(e.stage) + '</span>' +
          '<span class="sp-log-t">' + esc(e.transcript || (e.self ? '직접 체크' : '—')) + '</span>' +
          '<span class="sp-log-d">' + when + '</span></div>';
      }
      html += '</div>';
    }
    html += '<p class="sheet-note">이 기록은 학습 확인용이며, 학원 대시보드 연동을 켜면 선생님에게 보입니다. 보관 기간은 학원이 정하고 시트에서 지울 수 있어요.</p>';
    html += '<div class="sp-acts"><button class="btn ghost" data-action="speak-log-csv">기록 내보내기(.csv)</button></div>';
    return html;
  }

  function openSpeakLog() {
    sheetMode = 'speaklog';
    speakLoad();
    document.getElementById('sheet-title').textContent = '말하기 기록';
    document.getElementById('sheet-body').innerHTML = speakLogSheetHTML();
    showSheet();
  }

  function speakCsv() {
    var head = 'dateTime,stage,word,targetSentence,transcript,matched,attempts,self\n';
    var rows = '';
    for (var i = 0; i < speakLog.length; i++) {
      var e = speakLog[i];
      var cells = [e.at, speakStageKo(e.stage), e.word, e.target, e.transcript, e.matched ? '1' : '0', e.attempts || 1, e.self ? '1' : '0'];
      for (var c = 0; c < cells.length; c++) {
        var v = String(cells[c] === null || cells[c] === undefined ? '' : cells[c]).replace(/"/g, '""');
        rows += (c ? ',' : '') + '"' + v + '"';
      }
      rows += '\n';
    }
    var csv = head + rows;
    var name = 'riri-speak-' + todayKey() + '.csv';
    try {
      if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) throw new Error('no-blob');
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {} }, 1200);
      toast('말하기 기록 ' + speakLog.length + '건을 내보내요.');
    } catch (e2) {
      toast('이 화면에서는 파일 내려받기를 지원하지 않아요.');
    }
    return csv;
  }

  /* ═══════════════ 11. 탭 · 액션 ═══════════════ */

  function renderTab(name) {
    syncProChip();
    if (name === 'home') renderHome();
    else if (name === 'learn') renderLearn();
    else if (name === 'list') renderList();
    else if (name === 'stats') renderStats();
  }

  function setTab(name) {
    activeTab = name;
    /* 통계 탭을 열면 달력은 이번 달·오늘부터 보여 준다. */
    if (name === 'stats') { calMonth = null; calSel = todayKey(); }
    /* 게임 화면을 띄운 채 다른 탭으로 가면 게임 루프·타이머를 정리한다. */
    if (name !== 'game' && gameViewActive()) closeGameView();
    /* 다른 탭으로 옮기면 대기 중인 자동 전환 타이머와 오답 연속 듣기를 정리한다. */
    if (name !== 'learn') { cancelAutoNext(); stopWrongPlay(); stopSpeech(); }
    renderTab(name);
    var views = ['home', 'learn', 'list', 'stats', 'game'];
    for (var i = 0; i < views.length; i++) {
      var v = document.getElementById('view-' + views[i]);
      if (!v) continue;
      if (views[i] === name) v.classList.add('active');
      else v.classList.remove('active');
    }
    var tabs = document.querySelectorAll('.tab');
    for (var j = 0; j < tabs.length; j++) {
      if (tabs[j].getAttribute('data-tab') === name) tabs[j].classList.add('active');
      else tabs[j].classList.remove('active');
    }
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function setLevel(key) {
    var ok = key === 'all';
    for (var i = 0; i < LEVELS.length; i++) { if (LEVELS[i].key === key) ok = true; }
    if (!ok) return;
    if (!isPro() && key !== 'all' && key !== freeLevelKey()) { openProSheet('words'); return; }
    settings.selectedLevel = key;
    saveSettings();
    resetListLimit();
    renderTab(activeTab);
    if (sheetMode === 'settings') openSettings();
  }

  function setDailyTarget(n) {
    var v = Math.round(Number(n));
    if (!isValidTarget(v)) {
      toast(TARGET_MIN + '~' + TARGET_MAX + ' 사이 숫자로 정해 주세요.');
      return false;
    }
    settings.dailyTarget = v;
    settings.settingsRev = SETTINGS_REV;
    saveSettings();
    renderTab(activeTab);
    if (sheetMode === 'settings') openSettings();
    else if (sheetMode === 'target') openTargetSheet();
    var st = goalState();
    toast(st.done >= v
      ? ('하루 목표를 ' + v + '개로 바꿨어요. 오늘은 이미 ' + st.done + '개를 채웠어요.')
      : ('하루 신규 목표를 ' + v + '개로 바꿨어요.'));
    return true;
  }

  function handleAction(name, el) {
    /* 🎮 게임 챌린지 화면의 액션은 따로 처리한다. */
    if (gameAction(name, el)) return;
    if (name === 'lt-start') { ltStart(); return; }
    if (name === 'lt-pick') { ltPick(Number(el.getAttribute('data-opt'))); return; }
    if (name === 'lt-unknown') { ltPickUnknown(); return; }
    if (name === 'lt-skip-wait') { ltSkipWait(); return; }
    if (name === 'lt-apply') { ltApply(ltState ? ltState.decided : 'all', false); return; }
    if (name === 'lt-pick-level') { ltApply(ltState ? ltState.decided : 'all', true); return; }
    if (name === 'lt-skip') { ltSkipManual(); return; }
    if (name === 'lt-close') { ltExit(); return; }
    if (name === 'lt-retake') { ltOpen(activeTab); return; }
    if (name === 'open-guide') { openGuide(ltState ? 'lt' : activeTab); return; }
    if (name === 'guide-start') { startFromGuide(); return; }
    if (name === 'guide-close') { closeGuide(); return; }
    if (name === 'intro-tab') { setIntroTab(el.getAttribute('data-intro')); return; }
    if (name === 'quiz-pick') { quizPick(Number(el.getAttribute('data-opt'))); return; }
    if (name === 'quiz-next') { quizNext(); return; }
    if (name === 'quiz-skip') { quizSkip(); return; }
    if (name === 'quiz-retry') { startIntroQuiz(); renderGuide(); return; }
    if (name === 'onboard-start') { onboardingStart(); return; }
    if (name === 'onboard-leveltest') { onboardingLevelTest(); return; }
    if (name === 'onboard-howto') { openOnboardingHowto(); return; }
    if (name === 'skip-word') { skipNewWord(); return; }
    if (name === 'restore-word') { restoreSkipped(el.getAttribute('data-word')); return; }
    if (name === 'open-add-word') { openAddWord(); return; }
    if (name === 'save-custom-word') { saveCustomWord(); return; }
    if (name === 'ask-delete-word') { openDeleteCustom(el.getAttribute('data-word')); return; }
    if (name === 'delete-custom-word') { deleteCustomWord(el.getAttribute('data-word')); return; }
    if (name === 'cancel-delete-word') { openDetail(el.getAttribute('data-word')); return; }
    if (name === 'export-backup') { exportBackup(); return; }
    if (name === 'open-progress-backup') { openProgressBackup(''); return; }
    if (name === 'bk-copy') { bkCopyCode(); return; }
    if (name === 'bk-file') { bkExportFile(); return; }
    if (name === 'bk-check') { bkPreviewFromInput(); return; }
    if (name === 'bk-restore') { bkRestore(); return; }
    if (name === 'bk-cancel-preview') { bkPreview = null; bkRestored = false; bkRerender(); return; }
    if (name === 'bk-undo') { bkUndo(); return; }
    if (name === 'open-speak') { openSpeak(el.getAttribute('data-stage'), el.getAttribute('data-word')); return; }
    if (name === 'speak-start') { speakStart(); return; }
    if (name === 'speak-stop') { speakStop(); return; }
    if (name === 'speak-again') { speakStart(); return; }
    if (name === 'speak-self') { speakSelfCheck(); return; }
    if (name === 'speak-skip') { speakCloseSheet(); return; }
    if (name === 'speak-close') { speakCloseSheet(); return; }
    if (name === 'open-speak-log') { openSpeakLog(); return; }
    if (name === 'speak-log-csv') { speakCsv(); return; }
    if (name === 'start-today') { startTodaySession(); return; }
    if (name === 'start-new') { startNewSession(); return; }
    if (name === 'start-review') { startReviewSession(); return; }
    if (name === 'start-bucket') { startBucketSession(el.getAttribute('data-bucket')); return; }
    if (name === 'list-view') { listView = el.getAttribute('data-view') === 'level' ? 'level' : 'schedule'; resetListLimit(); renderList(); return; }
    if (name === 'list-more') { listLimit += LIST_PAGE; renderResults(); return; }
    if (name === 'next-word') {
      if (!session || session.phase !== 'learn') return;
      if (session.learnIndex + 1 < session.queue.length) {
        session.learnIndex = session.learnIndex + 1;
        saveSession();
        renderLearn();
      } else {
        startRecall(session.queue.slice(0, session.learnIndex + 1));
        renderLearn();
      }
      return;
    }
    if (name === 'to-recall') {
      if (!session || session.phase !== 'learn') return;
      startRecall(session.queue.slice(0, session.learnIndex + 1));
      renderLearn();
      return;
    }
    if (name === 'pick-option') { pickOption(Number(el.getAttribute('data-opt'))); return; }
    if (name === 'skip-wait') {
      /* 피드백 대기 중 화면을 탭하면 기다리지 않고 바로 다음 문제로. */
      if (autoNext.pending) runAutoNext();
      return;
    }
    if (name === 'finish-session') {
      cancelAutoNext();
      stopSpeech();
      resetWrongReview();
      session = null;
      saveSession();
      setTab('home');
      return;
    }
    if (name === 'quit-session') {
      cancelAutoNext();
      stopSpeech();
      resetWrongReview();
      session = null; saveSession(); renderLearn();
      toast('학습을 멈췄어요. 저장된 기록은 그대로예요.');
      return;
    }
    if (name === 'open-settings') { openSettings(); return; }
    if (name === 'open-academy') { openAcademySheet(); return; }
    if (name === 'save-academy') { saveAcademy(); return; }
    if (name === 'test-academy') { testAcademy(); return; }
    if (name === 'unlink-academy') { unlinkAcademy(); return; }
    if (name === 'open-target') { openTargetSheet(); return; }
    if (name === 'save-custom-target') { saveCustomTarget(); return; }
    if (name === 'extra-start') { startExtraSession(Number(el.getAttribute('data-extra'))); return; }
    if (name === 'go-list') { closeSheet(); listView = 'schedule'; setTab('list'); return; }
    if (name === 'open-dex') { openDex(); return; }
    /* 학습 달력 */
    if (name === 'cal-prev') { calShift(-1); return; }
    if (name === 'cal-next') { calShift(1); return; }
    if (name === 'cal-now') { calGoToday(); return; }
    if (name === 'cal-day') { calPick(el.getAttribute('data-day')); return; }
    if (name === 'equip-char') { equipChar(el.getAttribute('data-char')); return; }
    if (name === 'open-time') { openTimeSheet(el.getAttribute('data-return')); return; }
    if (name === 'pick-time') { setReviewTime(el.getAttribute('data-time')); return; }
    if (name === 'save-custom-time') {
      var ti = document.getElementById('time-input');
      if (ti) setReviewTime(ti.value);
      return;
    }
    if (name === 'replay-seq') {
      /* 카드의 「소리내어 따라해보세요」 줄: 자동재생이 꺼져 있어도 탭하면 바로 읽어 준다. */
      if (!session || session.phase !== 'learn') return;
      var seqWord = currentSessionWord();
      if (!seqWord) return;
      speechWarmUp();
      startLearnSequence(seqWord, true);
      return;
    }
    if (name === 'toggle-auto') { setAutoSpeak(!settings.autoSpeak); return; }
    if (name === 'speak') {
      stopWrongPlay();
      speakEnglish(el.getAttribute('data-text'), el, el.getAttribute('data-label'), el.getAttribute('data-track'));
      /* 피드백 화면에서 예문을 다시 들으면, 그 읽기가 끝난 뒤에 다음 문제로 넘어가게 다시 건다. */
      if (autoNext.pending && session && session.phase === 'recall' && session.checked) {
        armAutoNext(session.result === 'wrong');
      }
      return;
    }
    if (name === 'toggle-wrong-ex') { toggleWrongEx(el.getAttribute('data-word')); return; }
    if (name === 'listen-wrongs') { toggleWrongPlay(); return; }
    if (name === 'open-rpg') { openRpg(); return; }
    if (name === 'toggle-rpg') { toggleRpgFx(); return; }
    if (name === 'toggle-timer') { toggleRpgTimer(); return; }
    if (name === 'toggle-sfx') { toggleSfx(); return; }
    if (name === 'toggle-hourly') { toggleHourly(); return; }
    if (name === 'hourly-dismiss') { closeHourlyBanner(); return; }
    if (name === 'open-pro') { openProSheet(el.getAttribute('data-feature') || ''); return; }
    if (name === 'open-terms') { openLegalSheet('terms'); return; }
    if (name === 'open-privacy') { openLegalSheet('privacy'); return; }
    if (name === 'apply-code') { submitProCode(); return; }
    if (name === 'play-buy') { trackEvent('vocab-pay-click'); playBuyPro(); return; }
    if (name === 'buy') { trackEvent('vocab-pay-click'); return; }
    if (name === 'close-sheet') { closeSheet(); return; }
    if (name === 'test-word') { startSingleWord(el.getAttribute('data-word')); return; }
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;

    var tabEl = target.closest('[data-tab]');
    if (tabEl) { closeSheet(); setTab(tabEl.getAttribute('data-tab')); return; }

    var lvEl = target.closest('[data-level]');
    if (lvEl) { setLevel(lvEl.getAttribute('data-level')); return; }

    var tgEl = target.closest('[data-target]');
    if (tgEl) { setDailyTarget(Number(tgEl.getAttribute('data-target'))); return; }

    var stEl = target.closest('[data-status]');
    if (stEl) { listStatus = stEl.getAttribute('data-status'); resetListLimit(); renderList(); return; }

    var actEl = target.closest('[data-action]');
    if (actEl) { handleAction(actEl.getAttribute('data-action'), actEl); return; }

    var bkEl = target.closest('[data-bucket]');
    if (bkEl) { openBucket(bkEl.getAttribute('data-bucket')); return; }

    var wEl = target.closest('[data-word]');
    if (wEl) { openDetail(wEl.getAttribute('data-word')); return; }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheet();
  });

  /* 화면을 벗어나거나 앱을 내리면 반복 재생을 멈춘다(일부 WebView 는 백그라운드에서도 계속 읽는다). */
  try {
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pagehide', function () { stopSpeech(); });
    }
  } catch (e_page) {}
  try {
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stopSpeech();
      });
    }
  } catch (e_vis) {}

  /* ═══════════════ 12. 시작 ═══════════════ */

  function boot() {
    loadSettings();
    loadAcademy();
    loadLicense();
    loadCustomWords();
    rebuildWords();
    progress = {};
    loadProgress();
    speakLoad();
    session = loadSession();
    /* 마스터 레벨은 부팅 시 저장하지 않는다. 이미 도달한 레벨만 메모리에 표시한다. */
    syncMasterLevel(false);
    renderHome();
    renderLearn();
    renderList();
    renderStats();
    setTab('home');
    /* 처음 켠 사용자에게는 24문제 레벨 테스트보다 먼저 학습 원리(에빙하우스) 화면을 보여 준다.
       이때는 아무것도 저장하지 않는다(버튼을 눌렀을 때만 introSeen을 남긴다). */
    syncProChip();
    watchLicenseExpiry();
    /* 완료 전까지 1시간마다 알림 — 1분마다 오늘 남은 복습·새 단어를 확인한다. */
    hourlyInit();
    /* Play 결제 감지 — 일반 브라우저에서는 아무 것도 바뀌지 않는다. */
    detectPlayBilling();
    /* 학원 연동 학생은 접속 시각만 한 번 알려 선생님 화면의 「최근 접속」이 맞게 보이게 한다. */
    if (academyLinked()) setTimeout(function () { academySend('open'); }, 1200);
    /* 무료도 처음 켜면 인트로 → 레벨 테스트로 이어 자기 레벨을 진단한다. 인트로를 이미 본
       사용자는 바로 레벨 테스트(미진단) 또는 홈의 「레벨 다시 진단하기」 카드로 이어진다. */
    if (settings.introSeen !== true && settings.levelTested !== true) openGuide('boot');
    else if (settings.levelTested !== true) ltOpen('home');
  }

  boot();
})();
