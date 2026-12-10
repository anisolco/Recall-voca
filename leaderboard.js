/* ═══════════════ 리리 보카 (RIRI VOCAB) — 🏆 유저 랭킹 (leaderboard.js) ═══════════════
   아케이드 게임 3종의 점수를 다른 사람과 겨루는 화면·제출 모듈.

   · Firebase SDK를 쓰지 않고 Cloud Firestore REST API만 fetch로 호출한다(번들 0KB).
   · 데이터 구조:  leaderboard/{game}/entries/{문서ID}
        game  : survival | defense | match   (게임별 하위 컬렉션으로 나눠 둔다)
        name  : 닉네임 1~12자
        score : 정수 0~200000
        combo : 최고 콤보(정수)
        uid   : 이 기기의 익명 ID(순위 확인용, 계정 아님)
        ts    : 제출 시각(epoch ms)
     게임별 하위 컬렉션이라 단일 필드 색인만으로 `score 내림차순` 정렬이 된다
     (복합 색인을 콘솔에서 만들 필요 없음).
   · 앱 본체(app.js)와는 window.RV_LB 한 곳으로만 이어진다.
       RV_LB.submit(kind, score, peak)   — gxOver()가 게임이 끝날 때 부른다
       RV_LB.open(game)                  — 게임 허브·결과 화면의 🏆 랭킹 버튼
   · 학습 기록·무료/PRO 구분은 건드리지 않는다. 실패해도 게임 흐름을 막지 않는다.

   · 사용자 제작 콘텐츠(UGC) 정책 대응 (2026-12-10, Google Play 심사)
       - 닉네임 욕설·비속어 필터: 저장·제출 전에 막고 안내한다(isNickBlocked).
       - 항목별 `신고` 버튼: leaderboard_reports 에
         { board, entryId, nickname, reason, createdAt, ver } 를 기록한다.
         (규칙은 create 만 허용 · read/update/delete 차단 · firestore.rules 참고)
       - 랭킹 화면 하단 정책 문구: 부적절한 닉네임은 예고 없이 삭제될 수 있다는 안내. */

(function () {
  'use strict';

  /* ── 설정 ─────────────────────────────────────
     Firebase 콘솔 > 프로젝트 설정 > 내 앱 > SDK 설정값에서 가져온다.
     apiKey는 공개되어도 되는 웹 앱 식별자다(쓰기는 보안 규칙이 막는다). */
  var CFG = {
    projectId: 'recall-vocab',
    apiKey: 'AIzaSyAD-sKPi-OkfcKzxI_cK7kUfvhT2K_vu74',
    root: 'leaderboard',      /* leaderboard/{game}/entries */
    reportRoot: 'leaderboard_reports',   /* 신고 기록 — 만들기만 허용되는 컬렉션 */
    enabled: true,            /* false로 두면 랭킹 버튼이 "준비 중" 안내만 띄운다 */
    topN: 20,
    cacheMs: 30000,           /* 조회 캐시: 30초 */
    maxQueue: 5,              /* 오프라인·실패 시 보관할 미전송 점수 개수 */
    timeoutMs: 8000
  };

  var K_UID = 'rv_lb_uid';
  var K_NICK = 'rv_lb_nick';
  var K_QUEUE = 'rv_lb_queue';
  var K_BEST = 'rv_game_best';   /* app.js가 쓰는 최고 점수 키(읽기만 한다) */
  var K_REPORTED = 'rv_lb_reported';   /* 이미 신고한 항목(중복 신고 방지) */

  var GAMES = [
    { key: 'survival', icon: '💣', name: '3목숨 서바이벌', chip: '서바이벌' },
    { key: 'defense',  icon: '🌧️', name: '떨어지는 단어 막기', chip: '디펜스' },
    { key: 'match',    icon: '⚡', name: '스피드 짝 맞추기', chip: '짝 맞추기' }
  ];

  var GAME_MAP = {};
  for (var gi = 0; gi < GAMES.length; gi++) GAME_MAP[GAMES[gi].key] = GAMES[gi];

  /* ── 작은 도구들 ─────────────────────────────── */

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      if (c === '&') return '&amp;';
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '"') return '&quot;';
      return '&#39;';
    });
  }

  function fmt(n) {
    var t = String(Math.max(0, Math.round(n || 0)));
    return t.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function lsGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }

  function lsSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function newUid() {
    var out = '';
    try {
      var buf = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < buf.length; i++) out += ('0' + buf[i].toString(16)).slice(-2);
    } catch (e) {
      out = '';
      for (var j = 0; j < 24; j++) out += Math.floor(Math.random() * 16).toString(16);
    }
    return out;
  }

  function getUid() {
    var u = lsGet(K_UID, '');
    if (typeof u !== 'string' || u.length < 8) {
      u = newUid();
      lsSet(K_UID, u);
    }
    return u;
  }

  function getNick() {
    var n = lsGet(K_NICK, '');
    if (typeof n !== 'string') return '';
    var c = cleanNick(n);
    /* 예전 버전에서 저장된 이름이 금칙어를 포함하면 없는 것으로 본다. */
    if (!c || isNickBlocked(c)) return '';
    return c;
  }

  function setNick(n) {
    var c = cleanNick(n);
    if (!c) return '';
    if (isNickBlocked(c)) return '';   /* 욕설·비속어는 저장하지 않는다(UGC 필터) */
    lsSet(K_NICK, c);
    return c;
  }

  /* 2~12자: 앞뒤 공백을 지우고, 제어문자·꺾쇠는 버린다. 이모지 등은 1자로 센다. */
  function cleanNick(raw) {
    var s = String(raw === null || raw === undefined ? '' : raw)
      .replace(/[\u0000-\u001f\u007f<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return '';
    var chars = Array.from ? Array.from(s) : s.split('');
    if (chars.length > 12) s = chars.slice(0, 12).join('');
    if (chars.length < 2) return '';
    return s;
  }

  /* ── 욕설·비속어 필터 (UGC 정책) ─────────────────
     Google Play '사용자 제작 콘텐츠' 정책에 맞춰, 닉네임이 랭킹에 올라가기 전에
     대표적인 욕설·비속어·혐오 표현을 막는다. 완벽한 목록은 아니므로 신고 버튼과
     운영자 삭제가 함께 있어야 한다(랭킹 화면 하단 정책 문구 참고).

     검사 방식: 소문자로 바꾸고 숫자·기호 치환(0→o, 1→i, 5→s …)과 공백·특수문자
     제거를 거친 뒤 부분 문자열로 본다. 'ㅅ ㅂ', 's i b a l', 'sh1t' 같은 우회도 걸린다.
     'ass'·'rape' 처럼 정상 단어에 섞이기 쉬운 짧은 말은 넣지 않는다. */
  var BAD_KO = [
    '시발', '씨발', '씨팔', '시팔', 'ㅅㅂ', 'ㅆㅂ', '씹', '좆', '좃', '존나', '졸라', 'ㅈㄴ',
    '개새끼', '개색기', '새끼', '썅', '병신', 'ㅂㅅ', '빙신', '지랄', '미친놈', '미친년',
    '또라이', '찐따', '틀딱', '급식충', '맘충', '한남', '한녀', '김치녀', '된장녀',
    '엠창', '니애미', '느금마', '창녀', '걸레', '변태', '성폭행', '강간'
  ];
  var BAD_EN = [
    'fuck', 'fuk', 'fuxk', 'phuck', 'shit', 'bitch', 'bastard', 'asshole', 'dickhead',
    'pussy', 'cunt', 'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'dildo',
    'porn', 'sex', 'killyourself'
  ];
  var BAD_ROMAN = ['sibal', 'ssibal', 'sibhal', 'jonna', 'gaesaekki', 'byeongsin', 'jiral'];

  function filterKey(raw) {
    var s = String(raw === null || raw === undefined ? '' : raw).toLowerCase();
    s = s.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a')
         .replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b')
         .replace(/@/g, 'a').replace(/\$/g, 's');
    /* 공백·문장부호·기호를 모두 지운다: 'ㅅ ㅂ', 'f.u.c.k', '시-발' */
    s = s.replace(/[\s\-_.,!?~'"`^&*()+=\[\]{}|\\/:;<>#%·ㆍ]/g, '');
    return s;
  }

  function isNickBlocked(raw) {
    var key = filterKey(raw);
    if (!key) return false;
    var i;
    for (i = 0; i < BAD_KO.length; i++) { if (key.indexOf(filterKey(BAD_KO[i])) >= 0) return true; }
    for (i = 0; i < BAD_ROMAN.length; i++) { if (key.indexOf(BAD_ROMAN[i]) >= 0) return true; }
    for (i = 0; i < BAD_EN.length; i++) { if (key.indexOf(filterKey(BAD_EN[i])) >= 0) return true; }
    return false;
  }

  var NICK_BLOCKED_MSG = '사용할 수 없는 표현이 들어 있어요. 다른 이름으로 정해 주세요.';

  function toastMsg(text, ms) {
    try {
      var t = document.getElementById('toast');
      if (t) {
        t.textContent = text;
        t.classList.add('show');
        setTimeout(function () { t.classList.remove('show'); }, ms || 1800);
      }
    } catch (e) {}
  }

  function normalizeGame(k) {
    if (!k) return '';
    var key = String(k).toLowerCase();
    return GAME_MAP[key] ? key : '';
  }

  function myBest(game) {
    var all = lsGet(K_BEST, null);
    var r = (all && typeof all === 'object') ? all[game] : null;
    return (r && typeof r.score === 'number' && r.score > 0) ? Math.round(r.score) : 0;
  }

  /* ── Firestore REST ───────────────────────────── */

  function baseURL() {
    return 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId +
      '/databases/(default)/documents/' + CFG.root;
  }

  function fetchJSON(url, opts) {
    if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
    var opt = opts || {};
    var ctl = null;
    try { ctl = new AbortController(); } catch (e) {}
    var timer = null;
    var init = {
      method: opt.method || 'GET',
      headers: { 'Content-Type': 'application/json' }
    };
    if (opt.body) init.body = JSON.stringify(opt.body);
    if (ctl) init.signal = ctl.signal;
    function done() { if (timer) { clearTimeout(timer); timer = null; } }
    return new Promise(function (resolve, reject) {
      if (ctl) timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, CFG.timeoutMs);
      fetch(url, init).then(function (res) {
        return res.text().then(function (txt) {
          var data = null;
          try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
          if (!res.ok) {
            var msg = (data && data.error && data.error.status) ? data.error.status : ('HTTP ' + res.status);
            var err = new Error(msg);
            err.status = res.status;
            err.data = data;
            throw err;
          }
          return data;
        });
      }).then(function (v) { done(); resolve(v); }, function (e) { done(); reject(e); });
    });
  }

  function fieldsOf(item, nick) {
    return {
      name: { stringValue: nick },
      score: { integerValue: String(Math.round(item.score)) },
      combo: { integerValue: String(Math.max(0, Math.round(item.combo || 0))) },
      uid: { stringValue: getUid() },
      ts: { integerValue: String(item.ts || Date.now()) },
      ver: { integerValue: '1' }
    };
  }

  function sendScore(item, nick) {
    var url = baseURL() + '/' + encodeURIComponent(item.game) + '/entries?key=' + encodeURIComponent(CFG.apiKey);
    return fetchJSON(url, { method: 'POST', body: { fields: fieldsOf(item, nick) } });
  }

  /* 상위 N명 — 게임별 하위 컬렉션에서 score 내림차순(단일 필드 색인) */
  function fetchTop(game) {
    var url = baseURL() + '/' + encodeURIComponent(game) + '/entries' +
      '?pageSize=' + CFG.topN + '&orderBy=' + encodeURIComponent('score desc') +
      '&key=' + encodeURIComponent(CFG.apiKey);
    return fetchJSON(url, { method: 'GET' }).then(function (data) {
      var docs = (data && data.documents) || [];
      var rows = [];
      for (var i = 0; i < docs.length; i++) {
        var f = (docs[i] && docs[i].fields) || {};
        var score = parseInt((f.score && f.score.integerValue) || '0', 10);
        if (!isFinite(score)) score = 0;
        var combo = parseInt((f.combo && f.combo.integerValue) || '0', 10);
        if (!isFinite(combo)) combo = 0;
        /* 문서 이름(.../entries/{id})의 마지막 조각 = 신고할 항목 ID */
        var docName = (docs[i] && docs[i].name) || '';
        rows.push({
          rank: i + 1,
          id: docName ? docName.split('/').pop() : '',
          name: (f.name && f.name.stringValue) || '익명',
          score: Math.max(0, Math.round(score)),
          combo: Math.max(0, Math.round(combo)),
          uid: (f.uid && f.uid.stringValue) || ''
        });
      }
      return rows;
    });
  }

  /* count 집계 — 내 순위(나보다 높은 점수 개수 + 1)와 전체 인원 */
  function countWhere(game, where) {
    var sq = {
      from: [{ collectionId: 'entries' }]
    };
    if (where) sq.where = where;
    var body = {
      structuredAggregationQuery: {
        structuredQuery: sq,
        aggregations: [{ count: {}, alias: 'total' }]
      }
    };
    var url = baseURL() + '/' + encodeURIComponent(game) + ':runAggregationQuery?key=' + encodeURIComponent(CFG.apiKey);
    return fetchJSON(url, { method: 'POST', body: body }).then(function (data) {
      var arr = Array.isArray(data) ? data : [data];
      for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        var af = r && r.result && r.result.aggregateFields;
        if (!af) continue;
        /* 집계 필드 이름: alias를 주면 'total', 서버가 붙이면 'field_1' */
        var v = af.total || af.field_1 || null;
        if (v) {
          var n = parseInt(v.integerValue || '0', 10);
          return isFinite(n) ? n : 0;
        }
      }
      return 0;
    });
  }

  function fetchMyRank(game, best) {
    if (!best || best <= 0) return Promise.resolve({ rank: 0, total: 0 });
    var gt = {
      fieldFilter: {
        field: { fieldPath: 'score' },
        op: 'GREATER_THAN',
        value: { integerValue: String(Math.round(best)) }
      }
    };
    return countWhere(game, gt).then(function (higher) {
      return countWhere(game, null).then(function (total) {
        return { rank: higher + 1, total: total };
      }, function () {
        return { rank: higher + 1, total: 0 };
      });
    });
  }

  /* ── 미전송 점수 큐(오프라인 1단계) ─────────────── */

  function getQueue() {
    var q = lsGet(K_QUEUE, []);
    return Array.isArray(q) ? q : [];
  }

  function pushQueue(item) {
    var q = getQueue();
    q.push({ game: item.game, score: item.score, combo: item.combo, ts: item.ts });
    while (q.length > CFG.maxQueue) q.shift();
    lsSet(K_QUEUE, q);
  }

  var flushing = false;
  function flushQueue() {
    if (flushing) return Promise.resolve(0);
    var nick = getNick();
    var q = getQueue();
    if (!nick || !q.length) return Promise.resolve(0);
    flushing = true;
    var sent = 0;
    var chain = Promise.resolve();
    q.forEach(function (it) {
      chain = chain.then(function () {
        return sendScore(it, nick).then(function () { sent++; }, function () { throw new Error('queue stop'); });
      }).catch(function () { /* 실패하면 나머지는 다음 기회에 */ });
    });
    return chain.then(function () {
      var left = getQueue().slice(sent);
      lsSet(K_QUEUE, left);
      flushing = false;
      return sent;
    }, function () { flushing = false; return sent; });
  }

  /* ── 제출 (gxOver에서 호출) ────────────────────── */

  function submit(kind, score, peak) {
    if (!CFG.enabled) return;
    var game = normalizeGame(kind);
    if (!game) return;
    var s = Math.max(0, Math.round(score || 0));
    if (s <= 0) return;   /* 0점은 올리지 않는다 */
    var item = { game: game, score: s, combo: Math.max(0, Math.round(peak || 0)), ts: Date.now() };
    var nick = getNick();
    if (!nick) {
      pushQueue(item);
      openNickModal('처음 한 번만 정하면 돼요. 이 기기에 저장되고, 랭킹에 이 이름으로 올라가요.');
      return;
    }
    sendScore(item, nick).then(function () {
      flushQueue();
      if (view.game === game) { cache[game] = null; }
    }, function () {
      pushQueue(item);
    });
  }

  /* ── 화면 ───────────────────────────────────── */

  var cache = {};           /* game -> { at, rows, my } */
  var view = { game: '', loading: false, error: '', rows: null, my: null, stamp: 0 };

  var CSS = [
    '.lbr-scr .lbr-tabs{display:flex; gap:5px; margin:2px 0 9px;}',
    '.lbr-tab{flex:1 1 0; min-width:0; padding:8px 2px; border:1.5px solid #DCE5F0; border-radius:9px;',
    '  background:linear-gradient(180deg,#FFFFFF,#F4F8FD); box-shadow:0 2px 0 var(--bevel);',
    '  font-size:10.5px; font-weight:800; color:var(--muted); letter-spacing:-.03em; white-space:nowrap;',
    '  overflow:hidden; text-overflow:ellipsis;}',
    '.lbr-tab.on{color:#1D4ED8; border-color:#9CC4F5; background:linear-gradient(180deg,#EFF6FF,#DCEBFD);}',
    '.lbr-me{display:flex; align-items:center; gap:6px; padding:9px 11px; border-radius:10px; margin-bottom:9px;',
    '  border:1.5px solid #C8DDF8; background:linear-gradient(180deg,#F5FAFF,#E8F1FD); font-size:11.5px;',
    '  font-weight:700; color:#1E3A8A; line-height:1.4; min-width:0;}',
    '.lbr-me b{font-family:var(--font-mono); font-size:13px;}',
    '.lbr-me .lbr-me-l{min-width:0;}',
    '.lbr-me .lbr-nick{margin-left:auto; font-size:10.5px; font-weight:800; color:#2563EB;',
    '  background:#FFFFFF; border:1.5px solid #C8DDF8; border-radius:7px; padding:4px 7px; white-space:nowrap;}',
    '.lbr-list{list-style:none; margin:0; padding:0;}',
    '.lbr-row{display:flex; align-items:center; gap:7px; padding:8px 9px; border-radius:9px; margin-top:5px;',
    '  border:1.5px solid #E2E9F2; background:#FFFFFF; min-width:0;}',
    '.lbr-row.mine{border-color:#9CC4F5; background:linear-gradient(180deg,#F5FAFF,#E8F1FD);}',
    '.lbr-row.top1{border-color:#E8C979; background:linear-gradient(180deg,#FFFDF4,#FBF3E1);}',
    '.lbr-rk{flex:0 0 auto; width:24px; text-align:center; font-family:var(--font-mono); font-size:12px;',
    '  font-weight:700; color:var(--muted);}',
    '.lbr-row.top1 .lbr-rk{color:#9B6B14;}',
    '.lbr-nm{flex:1 1 auto; min-width:0; font-size:12.5px; font-weight:800; color:var(--navy);',
    '  overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}',
    '.lbr-cb{flex:0 0 auto; font-size:10px; font-weight:800; color:#2563EB; background:#E4EDFC;',
    '  border:1px solid #C8DDF8; border-radius:4px; padding:1px 5px;}',
    '.lbr-sc{flex:0 0 auto; font-family:var(--font-mono); font-size:13px; font-weight:700; color:var(--navy);',
    '  min-width:46px; text-align:right;}',
    '.lbr-rep{flex:0 0 auto; margin-left:2px; padding:3px 6px; border:1.5px solid #E2E9F2; border-radius:6px;',
    '  background:#F7FAFE; font-size:9.5px; font-weight:800; color:#7C8798; letter-spacing:-.02em; white-space:nowrap;}',
    '.lbr-rep.on{border-color:#E8D6D6; background:#FDF6F6; color:#B4232A;}',
    '.lbr-rep[disabled]{opacity:.75;}',
    '.lbr-policy{font-size:10px; color:#7C8798;}',
    '.lbr-hint{font-size:10.5px; color:var(--muted); font-weight:600; line-height:1.55; margin:7px 0 0;',
    '  word-break:keep-all;}',
    '.lbr-reasons{display:flex; flex-wrap:wrap; gap:5px; margin:2px 0 2px;}',
    '.lbr-reason{padding:6px 9px; border:1.5px solid #DCE5F0; border-radius:8px; background:#F7FAFE;',
    '  font-size:10.5px; font-weight:800; color:var(--muted);}',
    '.lbr-reason.on{border-color:#9CC4F5; background:#EFF6FF; color:#1D4ED8;}',
    '.lbr-state{padding:20px 12px; text-align:center; font-size:12px; font-weight:600; color:var(--muted);',
    '  line-height:1.7; word-break:keep-all;}',
    '.lbr-state b{color:var(--navy);}',
    '.lbr-state .lbr-retry{margin-top:10px; display:inline-block; padding:7px 12px; border-radius:8px;',
    '  border:1.5px solid #C8DDF8; background:#F5FAFF; font-size:11.5px; font-weight:800; color:#1D4ED8;}',
    '.lbr-skel{height:34px; border-radius:9px; margin-top:5px; background:linear-gradient(90deg,#EEF3F9,#E3EBF5,#EEF3F9);',
    '  background-size:200% 100%; animation:lbrShine 1.1s linear infinite;}',
    '@keyframes lbrShine{0%{background-position:0 0}100%{background-position:-200% 0}}',
    '.lbr-note{font-size:10.5px; color:var(--muted); font-weight:600; text-align:center; margin-top:11px;',
    '  line-height:1.6; word-break:keep-all;}',
    '.lbr-modal{position:fixed; inset:0; z-index:80; display:flex; align-items:center; justify-content:center;',
    '  padding:18px; background:rgba(15,23,42,.42);}',
    '.lbr-modal-panel{width:100%; max-width:340px; padding:18px 16px 16px; border-radius:14px; background:#FFFFFF;',
    '  border:1.5px solid #DCE5F0; box-shadow:0 12px 30px rgba(15,23,42,.22);}',
    '.lbr-modal-panel h3{font-family:var(--font-display); font-size:13px; font-weight:400; margin:0 0 6px; color:var(--navy);}',
    '.lbr-modal-panel p{font-size:11.5px; color:var(--muted); font-weight:600; line-height:1.6; margin:0 0 10px;',
    '  word-break:keep-all;}',
    '.lbr-modal-panel input{width:100%; padding:10px 11px; border:1.5px solid #C9D5E4; border-radius:9px;',
    '  font-size:15px; font-weight:700; color:var(--navy); background:#FBFDFF;}',
    '.lbr-modal-panel .lbr-err{font-size:11px; font-weight:800; color:#B4232A; margin-top:6px; min-height:14px;}',
    '.lbr-modal-actions{display:flex; gap:7px; margin-top:12px;}',
    '.lbr-modal-actions button{flex:1 1 0; padding:10px 8px; border-radius:9px; font-size:12.5px; font-weight:800;}',
    '.lbr-modal-actions .lbr-cancel{border:1.5px solid #DCE5F0; background:#F4F8FD; color:var(--muted);}',
    '.lbr-modal-actions .lbr-save{border:1.5px solid #2563EB; background:linear-gradient(180deg,#3B82F6,#2563EB);',
    '  color:#FFFFFF;}',
    '@media (max-width:380px){ .lbr-nm{font-size:12px;} .lbr-sc{font-size:12px; min-width:40px;} }'
  ].join('\n');

  var cssInjected = false;
  function injectCSS() {
    if (cssInjected) return;
    cssInjected = true;
    try {
      var st = document.createElement('style');
      st.id = 'lbr-style';
      st.textContent = CSS;
      document.head.appendChild(st);
    } catch (e) {}
  }

  function tabsHTML(game) {
    var out = '<div class="lbr-tabs">';
    for (var i = 0; i < GAMES.length; i++) {
      var g = GAMES[i];
      out += '<button class="lbr-tab' + (g.key === game ? ' on' : '') + '" data-lb="pick" data-game="' + g.key + '">' +
        g.icon + ' ' + g.chip + '</button>';
    }
    return out + '</div>';
  }

  function meHTML(game) {
    var best = myBest(game);
    var nick = getNick();
    var my = view.my;
    var line;
    if (!best) {
      line = '이 게임은 아직 내 기록이 없어요. 한 판 하고 순위를 확인해 보세요.';
    } else if (!my || !my.rank || !my.total) {
      /* 아직 서버에 아무 기록도 없으면 순위는 보여 주지 않는다(0명 중 1위 같은 문구 방지). */
      line = '내 최고 <b>' + fmt(best) + '</b>점';
    } else {
      line = '내 최고 <b>' + fmt(best) + '</b>점 · 전체 <b>' + fmt(my.rank) + '위</b>' +
        (my.total ? ' / ' + fmt(my.total) + '명' : '');
    }
    return '<div class="lbr-me"><span class="lbr-me-l">' + line + '</span>' +
      '<button class="lbr-nick" data-lb="nick-edit">' + (nick ? '✎ ' + esc(nick) : '닉네임 정하기') + '</button></div>';
  }

  /* ── 신고 기록 도우미 (UGC 정책) ─────────────────
     신고는 한 기기에서 항목당 한 번만 보낸다(localStorage).
     서버 규칙이 read 를 막아 두었기 때문에 "이미 신고했는지"는 서버가 아니라
     이 기기에서만 알 수 있다(중복 신고 방지용 로컬 체크). */

  function reportKey(board, entryId) { return String(board) + ':' + String(entryId || ''); }

  function getReported() {
    var a = lsGet(K_REPORTED, []);
    return Array.isArray(a) ? a : [];
  }

  function isReported(board, entryId) {
    if (!entryId) return false;
    return getReported().indexOf(reportKey(board, entryId)) >= 0;
  }

  function markReported(board, entryId) {
    if (!entryId) return;
    var a = getReported();
    var k = reportKey(board, entryId);
    if (a.indexOf(k) >= 0) return;
    a.push(k);
    while (a.length > 200) a.shift();
    lsSet(K_REPORTED, a);
  }

  function reportBtnHTML(board, row) {
    var done = isReported(board, row.id);
    return '<button class="lbr-rep' + (done ? ' on' : '') + '" data-lb="report"' +
      ' data-board="' + esc(board) + '" data-entry="' + esc(row.id || '') + '"' +
      ' data-nick="' + esc(row.name) + '"' + (done ? ' disabled aria-disabled="true"' : '') +
      ' aria-label="' + esc(row.name) + ' 닉네임 신고">' + (done ? '접수됨' : '신고') + '</button>';
  }

  function rowsHTML() {
    if (view.loading) {
      var sk = '';
      for (var i = 0; i < 5; i++) sk += '<div class="lbr-skel"></div>';
      return '<div class="lbr-state">불러오는 중…</div>' + sk;
    }
    if (view.error) {
      return '<div class="lbr-state">랭킹을 불러오지 못했어요.<br>' +
        '전화가 끊겼거나 잠시 서버가 조용한 것 같아요.<br>' +
        '<b>내 최고 점수는 이 기기에 그대로 있어요.</b><br>' +
        '<button class="lbr-retry" data-lb="retry">다시 시도</button></div>';
    }
    var rows = view.rows || [];
    if (!rows.length) {
      return '<div class="lbr-state">아직 이 게임에 올라온 기록이 없어요.<br><b>첫 번째 주인공이 되어 보세요!</b><br>' +
        '게임을 한 판 마치면 점수가 자동으로 올라가요.</div>';
    }
    var uid = getUid();
    var out = '<ol class="lbr-list">';
    for (var k = 0; k < rows.length; k++) {
      var r = rows[k];
      var medal = r.rank === 1 ? '🥇' : (r.rank === 2 ? '🥈' : (r.rank === 3 ? '🥉' : r.rank));
      out += '<li class="lbr-row' + (r.rank === 1 ? ' top1' : '') + (r.uid && r.uid === uid ? ' mine' : '') + '">' +
        '<span class="lbr-rk">' + medal + '</span>' +
        '<span class="lbr-nm">' + esc(r.name) + '</span>' +
        (r.combo ? '<span class="lbr-cb">×' + r.combo + '</span>' : '') +
        '<span class="lbr-sc">' + fmt(r.score) + '</span>' +
        reportBtnHTML(view.game, r) + '</li>';
    }
    return out + '</ol>';
  }

  function screenHTML(game) {
    return '<div class="gx-scr lbr-scr">' +
      '<div class="gx-bar"><button class="gx-exit" data-action="game-hub">‹ 게임 목록</button>' +
      '<span class="gx-name">🏆 유저 랭킹</span>' +
      '<button class="gx-exit" data-action="game-exit">홈으로</button></div>' +
      tabsHTML(game) +
      meHTML(game) +
      '<div id="lbr-body">' + rowsHTML() + '</div>' +
      '<p class="lbr-note">게임별 상위 ' + CFG.topN + '명 · 점수는 서버에 저장돼요.<br>' +
      '닉네임은 언제든 바꿀 수 있고, 학습 기록은 올라가지 않아요.</p>' +
      '<p class="lbr-note lbr-policy">부적절한 닉네임은 예고 없이 삭제될 수 있으며, 옆의 신고 버튼으로 알려 주실 수 있어요.</p>' +
      '</div>';
  }

  function render() {
    var gv = document.getElementById('view-game');
    if (!gv) return;
    gv.innerHTML = screenHTML(view.game);
  }

  function load(game, force) {
    var c = cache[game];
    if (!force && c && (Date.now() - c.at) < CFG.cacheMs) {
      view.rows = c.rows;
      view.my = c.my;
      view.loading = false;
      view.error = '';
      if (view.game === game) render();
      return;
    }
    view.loading = true;
    view.error = '';
    view.rows = null;
    view.my = null;
    var stamp = ++view.stamp;
    if (view.game === game) render();
    var best = myBest(game);
    flushQueue();
    Promise.all([fetchTop(game), fetchMyRank(game, best)]).then(function (res) {
      if (stamp !== view.stamp) return;
      cache[game] = { at: Date.now(), rows: res[0], my: res[1] };
      view.rows = res[0];
      view.my = res[1];
      view.loading = false;
      view.error = '';
      if (view.game === game) render();
    }, function () {
      if (stamp !== view.stamp) return;
      view.loading = false;
      view.error = 'offline';
      view.rows = null;
      view.my = null;
      if (view.game === game) render();
    });
  }

  function open(game) {
    if (!CFG.enabled) {
      var gv0 = document.getElementById('view-game');
      if (gv0) {
        gv0.innerHTML = '<div class="gx-scr lbr-scr"><div class="gx-bar">' +
          '<button class="gx-exit" data-action="game-hub">‹ 게임 목록</button>' +
          '<span class="gx-name">🏆 유저 랭킹</span></div>' +
          '<div class="lbr-state">랭킹 서버를 준비하고 있어요.<br>조금 뒤에 다시 열어 주세요.</div></div>';
      }
      return;
    }
    injectCSS();
    var g = normalizeGame(game) || view.game || GAMES[0].key;
    view.game = g;
    announce();
    render();
    load(g, false);
  }

  /* 화면 낭독기: 랭킹 화면이 열렸다고 알린다 */
  function announce() {
    try {
      var t = document.getElementById('toast');
      if (t) { t.textContent = '유저 랭킹을 열었어요'; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 1400); }
    } catch (e) {}
  }

  /* ── 닉네임 입력 모달 ─────────────────────────── */

  var modalEl = null;

  function closeNickModal() {
    if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
    modalEl = null;
  }

  function openNickModal(lead) {
    if (modalEl) return;
    injectCSS();
    var cur = getNick() || '익명';
    var wrap = document.createElement('div');
    wrap.className = 'lbr-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = '<div class="lbr-modal-panel">' +
      '<h3>랭킹에 올릴 닉네임</h3>' +
      '<p>' + esc(lead || '2~12자로 정해 주세요. 이 기기에 저장되고, 랭킹에 이 이름으로 보여요.') + '</p>' +
      '<input id="lbr-nick-input" type="text" maxlength="12" autocomplete="off" value="' + esc(cur) + '" ' +
      'aria-label="닉네임">' +
      '<div class="lbr-err" id="lbr-nick-err"></div>' +
      '<p class="lbr-hint">욕설·비속어나 개인정보가 담긴 이름은 쓸 수 없어요. 부적절한 이름은 예고 없이 삭제될 수 있어요.</p>' +
      '<div class="lbr-modal-actions">' +
      '<button class="lbr-cancel" data-lb="nick-cancel">나중에</button>' +
      '<button class="lbr-save" data-lb="nick-save">저장</button>' +
      '</div></div>';
    document.body.appendChild(wrap);
    modalEl = wrap;
    var input = document.getElementById('lbr-nick-input');
    if (input) {
      try { input.focus(); input.select(); } catch (e) {}
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); saveNickFromModal(); }
        else if (e.key === 'Escape') { e.preventDefault(); closeNickModal(); }
      });
    }
  }

  function saveNickFromModal() {
    var input = document.getElementById('lbr-nick-input');
    var err = document.getElementById('lbr-nick-err');
    var val = input ? input.value : '';
    var clean = cleanNick(val);
    if (!clean) {
      if (err) err.textContent = '2~12자로 입력해 주세요.';
      return;
    }
    if (isNickBlocked(clean)) {
      if (err) err.textContent = NICK_BLOCKED_MSG;
      return;
    }
    setNick(clean);
    closeNickModal();
    flushQueue().then(function () {
      if (view.game) { cache[view.game] = null; load(view.game, true); }
    });
    try {
      var t = document.getElementById('toast');
      if (t) { t.textContent = '닉네임을 「' + clean + '」(으)로 저장했어요'; t.classList.add('show'); setTimeout(function () { t.classList.remove('show'); }, 1600); }
    } catch (e) {}
  }

  /* ── 신고 모달 (UGC 정책: 항목별 신고) ──────────────── */

  var reportEl = null;
  var pendingReport = null;
  var REASONS = [
    { key: 'profanity', label: '욕설·비속어' },
    { key: 'spam', label: '광고·도배' },
    { key: 'privacy', label: '개인정보 노출' },
    { key: 'other', label: '기타' }
  ];

  function closeReportModal() {
    if (reportEl && reportEl.parentNode) reportEl.parentNode.removeChild(reportEl);
    reportEl = null;
    pendingReport = null;
  }

  function reasonChipsHTML(cur) {
    var out = '<div class="lbr-reasons">';
    for (var i = 0; i < REASONS.length; i++) {
      var r = REASONS[i];
      out += '<button class="lbr-reason' + (r.key === cur ? ' on' : '') + '" data-lb="reason"' +
        ' data-reason="' + r.key + '" aria-pressed="' + (r.key === cur ? 'true' : 'false') + '">' +
        r.label + '</button>';
    }
    return out + '</div>';
  }

  function openReportModal(board, row) {
    if (!board || !row) return;
    if (isReported(board, row.id)) { toastMsg('이미 신고한 항목이에요.'); return; }
    if (reportEl) closeReportModal();
    injectCSS();
    pendingReport = { board: board, entryId: row.id || '', nick: row.name || '', reason: 'profanity' };
    var wrap = document.createElement('div');
    wrap.className = 'lbr-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = '<div class="lbr-modal-panel">' +
      '<h3>닉네임 신고</h3>' +
      '<p>「' + esc(row.name) + '」 닉네임을 신고할까요?<br>신고 내용은 검토 후 조치됩니다.</p>' +
      reasonChipsHTML('profanity') +
      '<div class="lbr-err" id="lbr-report-err"></div>' +
      '<div class="lbr-modal-actions">' +
      '<button class="lbr-cancel" data-lb="report-cancel">취소</button>' +
      '<button class="lbr-save" data-lb="report-send">신고하기</button>' +
      '</div></div>';
    document.body.appendChild(wrap);
    reportEl = wrap;
  }

  function sendReport(board, entryId, nick, reason) {
    var url = 'https://firestore.googleapis.com/v1/projects/' + CFG.projectId +
      '/databases/(default)/documents/' + CFG.reportRoot + '?key=' + encodeURIComponent(CFG.apiKey);
    var body = {
      fields: {
        board: { stringValue: String(board) },
        entryId: { stringValue: String(entryId || '') },
        nickname: { stringValue: String(nick || '') },
        reason: { stringValue: String(reason || 'other') },
        createdAt: { integerValue: String(Date.now()) },
        ver: { integerValue: '1' }
      }
    };
    return fetchJSON(url, { method: 'POST', body: body });
  }

  function submitReport() {
    if (!pendingReport) return;
    var p = pendingReport;
    var err = document.getElementById('lbr-report-err');
    var btn = reportEl ? reportEl.querySelector('[data-lb="report-send"]') : null;
    if (!p.entryId) {
      if (err) err.textContent = '이 항목은 신고할 수 없어요.';
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = '보내는 중…'; }
    sendReport(p.board, p.entryId, p.nick, p.reason).then(function () {
      markReported(p.board, p.entryId);
      closeReportModal();
      toastMsg('신고가 접수되었어요. 검토 후 조치합니다.');
      render();
    }, function () {
      if (btn) { btn.disabled = false; btn.textContent = '신고하기'; }
      if (err) err.textContent = '신고를 보내지 못했어요. 잠시 뒤 다시 시도해 주세요.';
    });
  }

  /* ── 클릭 라우팅 (data-lb) ───────────────────────
     app.js의 [data-action] 라우터와 겹치지 않게 별도 속성을 쓴다. */
  try {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var el = t.closest('[data-lb]');
      if (!el) {
        if (modalEl && t === modalEl) closeNickModal();
        else if (reportEl && t === reportEl) closeReportModal();
        return;
      }
      var act = el.getAttribute('data-lb');
      if (act === 'pick') {
        var g = normalizeGame(el.getAttribute('data-game'));
        if (!g) return;
        view.game = g;
        render();
        load(g, false);
        return;
      }
      if (act === 'retry') { load(view.game, true); return; }
      if (act === 'nick-edit') { openNickModal(); return; }
      if (act === 'nick-save') { saveNickFromModal(); return; }
      if (act === 'nick-cancel') { closeNickModal(); return; }
      if (act === 'report') {
        openReportModal(view.game, {
          id: el.getAttribute('data-entry'),
          name: el.getAttribute('data-nick')
        });
        return;
      }
      if (act === 'reason') {
        if (pendingReport) {
          pendingReport.reason = el.getAttribute('data-reason') || 'other';
          var box = reportEl ? reportEl.querySelector('.lbr-reasons') : null;
          if (box) box.innerHTML = reasonChipsHTML(pendingReport.reason);
        }
        return;
      }
      if (act === 'report-send') { submitReport(); return; }
      if (act === 'report-cancel') { closeReportModal(); return; }
    });
  } catch (e_lbclick) {}

  /* ── 바깥에 내보내는 창구 ──────────────────────── */

  window.RV_LB = {
    submit: submit,
    open: open,
    /* 검증·디버깅용 */
    config: CFG,
    state: function () {
      return {
        game: view.game, loading: view.loading, error: view.error,
        rows: view.rows ? view.rows.length : 0,
        my: view.my, nick: getNick(), uid: getUid(), queue: getQueue().length,
        best: view.game ? myBest(view.game) : 0
      };
    },
    setNick: setNick,
    getNick: getNick,
    flushQueue: flushQueue,
    clearCache: function () { cache = {}; },
    /* UGC 정책 도구 — 검증·테스트용 */
    isNickBlocked: isNickBlocked,
    isReported: isReported,
    markReported: markReported,
    reportKey: reportKey,
    reportReasons: REASONS,
  };
})();
