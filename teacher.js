/* 리리 보카 (RIRI VOCAB) — 선생님 대시보드.
   · 처음 열면 샘플 학생 12명으로 바로 시연
   · [실제 학원 연동]에서 Apps Script 웹 앱 URL을 넣으면 구글 시트의 학습 현황을 읽어 온다 (비용 0원)
   · 학원 단어장(붙여넣기)과 레벨 단어장으로 주간 시험지를 인쇄/PDF 저장 */
(function () {
  'use strict';

  var CFG_KEY = 'rv_teacher_cfg';
  var SETS_KEY = 'rv_teacher_sets';
  var LEVEL_KO = {
    basic: '기초', beginner: '초급', intermediate: '중급', advanced: '고급',
    expert: '심화', idiom: '숙어', essential: '필수', hard: '고난도'
  };

  var cfg = { url: '', code: '', name: '', auto: true, requireSpeak: false };
  var students = [];
  var sampleMode = true;
  var view = { cls: 'all', onlyTodo: false, q: '', sort: 'need' };
  var speakRows = [];                     /* 말하기 기록(시트 action=speak 또는 샘플) */
  var speakLive = false;                  /* 시트에서 실제 기록을 받았는지 */
  var speakView = { cls: 'all', stage: 'all', q: '', from: '', to: '' };
  var SPEAK_STAGE = { first: '첫 학습', d1: '1일차', d3: '3일차', d7: '7일차', d14: '14일차', d30: '30일차' };
  var lastSync = 0;
  var syncState = '';           /* '', 'loading', 'ok', 'err' */
  var syncMsg = '';
  var savedSets = [];
  var srcMode = 'level';
  var loadedScripts = {};
  var wordCache = null;
  var refreshTimer = null;

  /* ── 작은 도구 ─────────────────────────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function num(n) { return (Number(n) || 0).toLocaleString('ko-KR'); }
  function truthy(v) {
    return v === true || v === 1 || String(v).toUpperCase() === 'TRUE' || String(v).toLowerCase() === 'true';
  }
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function copyText(text, okMsg) {
    function done() { toast(okMsg || '복사했어요'); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else fallback();
    } catch (e) { fallback(); }
  }

  /* ── 샘플 학생 12명 (시연용, 항상 '지금' 기준으로 보이게 생성) ── */
  function sampleStudents() {
    var now = Date.now();
    var M = 60000;
    var H = 3600000;
    var D = 86400000;
    return [
      { className: '고1A', studentName: '김서윤', todayDone: true,  dueCount: 0,  totalMastered: 512, streak: 14, updatedAt: now - 25 * M },
      { className: '고1A', studentName: '이준호', todayDone: false, dueCount: 7,  totalMastered: 388, streak: 0,  updatedAt: now - 3 * H },
      { className: '고1A', studentName: '박하린', todayDone: true,  dueCount: 2,  totalMastered: 604, streak: 22, updatedAt: now - 62 * M },
      { className: '고1A', studentName: '최도윤', todayDone: false, dueCount: 15, totalMastered: 214, streak: 0,  updatedAt: now - (D + 2 * H) },
      { className: '고2A', studentName: '정민서', todayDone: true,  dueCount: 0,  totalMastered: 731, streak: 9,  updatedAt: now - 12 * M },
      { className: '고2A', studentName: '강예린', todayDone: true,  dueCount: 4,  totalMastered: 468, streak: 3,  updatedAt: now - 5 * H },
      { className: '고2A', studentName: '한수아', todayDone: false, dueCount: 21, totalMastered: 302, streak: 0,  updatedAt: now - (2 * D + 4 * H) },
      { className: '고2A', studentName: '오세현', todayDone: true,  dueCount: 0,  totalMastered: 812, streak: 31, updatedAt: now - 40 * M },
      { className: '중3심화', studentName: '윤지호', todayDone: true,  dueCount: 1, totalMastered: 259, streak: 6, updatedAt: now - 2 * H },
      { className: '중3심화', studentName: '서지우', todayDone: false, dueCount: 0, totalMastered: 174, streak: 0, updatedAt: now - (D + 5 * H) },
      { className: '중3심화', studentName: '임채원', todayDone: true,  dueCount: 0, totalMastered: 341, streak: 11, updatedAt: now - 3 * H },
      { className: '중3심화', studentName: '배도현', todayDone: false, dueCount: 9, totalMastered: 96,  streak: 0,  updatedAt: now - (3 * D + H) }
    ];
  }

  /* ── 시간 표시 ─────────────────────────────── */
  function relTime(ts) {
    if (!ts) return '기록 없음';
    var now = Date.now();
    var diff = now - ts;
    if (diff < 0) diff = 0;
    var d = new Date(ts);
    var hhmm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (diff < 60 * 1000) return '방금';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + '분 전';
    var today = new Date();
    function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
    if (sameDay(d, today)) return '오늘 ' + hhmm;
    var y = new Date(now - 86400000);
    if (sameDay(d, y)) return '어제 ' + hhmm;
    var d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    var d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var days = Math.round((d0 - d1) / 86400000);
    if (days < 30) return days + '일 전';
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  /* ── 상태 계산 ─────────────────────────────── */
  function isIncomplete(s) { return !s.todayDone || (Number(s.dueCount) || 0) > 0; }

  function classList() {
    var map = {}, order = [];
    students.forEach(function (s) {
      var c = s.className || '반 미지정';
      if (!map[c]) { map[c] = 0; order.push(c); }
      map[c]++;
    });
    order.sort(function (a, b) { return a.localeCompare(b, 'ko'); });
    return order.map(function (c) { return { name: c, count: map[c] }; });
  }

  function filtered() {
    var q = view.q.trim().toLowerCase();
    var out = students.filter(function (s) {
      if (view.cls !== 'all' && (s.className || '반 미지정') !== view.cls) return false;
      if (view.onlyTodo && !isIncomplete(s)) return false;
      if (q && String(s.studentName).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var sort = view.sort;
    out.sort(function (a, b) {
      if (sort === 'need') {
        var ai = isIncomplete(a) ? 0 : 1, bi = isIncomplete(b) ? 0 : 1;
        if (ai !== bi) return ai - bi;
        if (b.dueCount !== a.dueCount) return b.dueCount - a.dueCount;
        return String(a.studentName).localeCompare(String(b.studentName), 'ko');
      }
      if (sort === 'due') return (b.dueCount - a.dueCount) || String(a.studentName).localeCompare(String(b.studentName), 'ko');
      if (sort === 'recent') return (b.updatedAt || 0) - (a.updatedAt || 0);
      return String(a.studentName).localeCompare(String(b.studentName), 'ko');
    });
    return out;
  }

  function classScope() {
    return students.filter(function (s) {
      return view.cls === 'all' || (s.className || '반 미지정') === view.cls;
    });
  }

  /* ── KPI ───────────────────────────────────── */
  function renderKpis() {
    var list = classScope();
    var total = list.length;
    var done = list.filter(function (s) { return s.todayDone; }).length;
    var pct = total ? Math.round(done / total * 100) : 0;
    var dueLeft = list.filter(function (s) { return (s.dueCount || 0) > 0; }).length;
    var dueSum = list.reduce(function (n, s) { return n + (Number(s.dueCount) || 0); }, 0);
    var mastered = list.map(function (s) { return Number(s.totalMastered) || 0; });
    var avg = total ? Math.round(mastered.reduce(function (a, b) { return a + b; }, 0) / total) : 0;
    var max = mastered.length ? Math.max.apply(null, mastered) : 0;
    var min = mastered.length ? Math.min.apply(null, mastered) : 0;
    var classes = classList().length;

    var html = '';
    html += '<div class="kpi">' +
      '<span class="kpi-label">👥 전체 학생</span>' +
      '<span class="kpi-value">' + total + '<small>명</small></span>' +
      '<span class="kpi-foot">' + (view.cls === 'all' ? classes + '개 반' : esc(view.cls) + ' 반') + '</span>' +
      '</div>';
    html += '<div class="kpi ok">' +
      '<span class="kpi-label">✅ 오늘 학습 완료</span>' +
      '<span class="kpi-value">' + pct + '<small>%</small></span>' +
      '<span class="kpi-foot">' + done + ' / ' + total + '명 완료</span>' +
      '<span class="kpi-bar"><i style="width:' + pct + '%"></i></span>' +
      '</div>';
    html += '<div class="kpi warn">' +
      '<span class="kpi-label">🔴 복습 미완료</span>' +
      '<span class="kpi-value">' + dueLeft + '<small>명</small></span>' +
      '<span class="kpi-foot">남은 복습 모두 ' + num(dueSum) + '개</span>' +
      '</div>';
    html += '<div class="kpi">' +
      '<span class="kpi-label">📚 평균 누적 단어</span>' +
      '<span class="kpi-value">' + num(avg) + '<small>개</small></span>' +
      '<span class="kpi-foot">최고 ' + num(max) + ' · 최저 ' + num(min) + '</span>' +
      '</div>';
    $('#kpis').innerHTML = html;
  }

  /* ── 반 필터 칩 ────────────────────────────── */
  function renderChips() {
    var all = students.length;
    var html = '<button class="chip' + (view.cls === 'all' ? ' active' : '') + '" data-class="all" aria-pressed="' +
      (view.cls === 'all') + '">전체<span class="n">' + all + '</span></button>';
    classList().forEach(function (c) {
      html += '<button class="chip' + (view.cls === c.name ? ' active' : '') + '" data-class="' + esc(c.name) + '" aria-pressed="' +
        (view.cls === c.name) + '">' + esc(c.name) + '<span class="n">' + c.count + '</span></button>';
    });
    $('#class-chips').innerHTML = html;
  }

  /* ── 학생 표 ───────────────────────────────── */
  function renderTable() {
    var list = filtered();
    var body = $('#stu-body');
    $('#stu-count').textContent = list.length + '명';
    var todo = classScope().filter(isIncomplete).length;
    $('#only-todo-label').textContent = '미완료 학생만' + (todo ? ' (' + todo + ')' : '');
    var empty = $('#stu-empty');
    if (!list.length) {
      body.innerHTML = '';
      empty.hidden = false;
      empty.innerHTML = students.length
        ? '조건에 맞는 학생이 없어요. 반 필터나 검색어를 풀어 보세요.'
        : '아직 연동된 학생이 없어요. <b>학생 안내 문구 복사</b>로 링크·반·이름 입력 방법을 보내면, 학생이 학습을 마치는 대로 여기에 쌓여요.';
      return;
    }
    empty.hidden = true;

    var html = '';
    list.forEach(function (s, i) {
      var due = Number(s.dueCount) || 0;
      var todo = isIncomplete(s);
      var initial = String(s.studentName || '?').trim().charAt(0);
      var dueCell = due === 0
        ? '<span class="due-zero">0개 · ' + (s.todayDone ? '완료' : '없음') + '</span>'
        : '<span class="' + (due >= 10 ? 'due-many' : 'due-left') + '">' + due + '개 남음</span>';
      var streak = (Number(s.streak) || 0) > 0
        ? '<span class="streak">🔥 ' + s.streak + '일</span>'
        : '<span class="streak zero">–</span>';
      var fresh = (Date.now() - (s.updatedAt || 0)) < 30 * 60000 && s.updatedAt;
      var memoLabel = due > 0 ? '독려 문구 복사' : (s.todayDone ? '칭찬 문구 복사' : '학습 안내 복사');
      html += '<tr class="' + (todo ? 'todo' : '') + '" data-i="' + i + '">' +
        '<td data-label="학생"><div class="stu-name"><span class="avatar" aria-hidden="true">' + esc(initial) + '</span><span class="stu-text">' + esc(s.studentName) + '</span></div></td>' +
        '<td data-label="반"><span class="class-tag">' + esc(s.className || '반 미지정') + '</span></td>' +
        '<td data-label="오늘 학습"><span class="badge ' + (s.todayDone ? 'done' : 'miss') + '">' +
          (s.todayDone ? '✅ 완료' : '🔴 미학습') + '</span></td>' +
        '<td data-label="남은 복습">' + dueCell + '</td>' +
        '<td data-label="누적 암기"><span class="num-cell">' + num(s.totalMastered) + '<small>개</small></span></td>' +
        '<td data-label="연속">' + streak + '</td>' +
        '<td data-label="최근 접속"><span class="recent' + (fresh ? ' fresh' : '') + '">' + esc(relTime(s.updatedAt)) + '</span></td>' +
        '<td data-label="독려"><button class="memo-btn' + (s.todayDone && !due ? ' quiet' : '') + '" data-memo="' + esc(s.studentName) + '">💬 ' + memoLabel + '</button></td>' +
        '</tr>';
    });
    body.innerHTML = html;
  }


  /* ── 말하기 기록 ─────────────────────────────
     학생 앱이 보낸 기록(구글 시트 action=speak)을 표로 보여 준다.
     시트 웹앱이 아직 action=speak 를 지원하지 않으면 샘플 기록으로 화면을 보여 주고 안내를 남긴다. */

  function sampleSpeakRows() {
    var now = Date.now(), D = 86400000;
    var words = [
      ['peel', 'Peel the apple before you eat it.', 'peel the apple before you eat it'],
      ['pension', 'He lives on a small pension.', 'he lives on a small pension'],
      ['perceive', 'We perceive the world through our senses.', 'we perceive the world through our senses'],
      ['resilient', 'She stayed resilient after the failure.', 'she stayed resilient after the failure'],
      ['dichotomy', 'There is a dichotomy between the two plans.', 'there is a dichotomy between the two plans'],
      ['account for', 'This accounts for the missing data.', 'this accounts for the missing data']
    ];
    var stages = ['first', 'd1', 'd3', 'd7', 'd14', 'd30'];
    var src = students.length ? students : sampleStudents();
    var rows = [];
    for (var i = 0; i < src.length; i++) {
      var st = src[i];
      var n = 2 + (i % 4);
      for (var j = 0; j < n; j++) {
        var w = words[(i + j) % words.length];
        var stage = stages[(i + j) % stages.length];
        var ok = ((i + j) % 5) !== 0;
        rows.push({
          at: new Date(now - (j * 7 + i) * 3600000 - (i % 3) * D).toISOString(),
          className: st.className || '반 미지정',
          studentName: st.studentName,
          stage: stage,
          word: w[0],
          target: w[1],
          transcript: ok ? w[2] : w[2].split(' ').slice(0, 2).join(' '),
          matched: ok
        });
      }
    }
    rows.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return rows;
  }

  function speakClasses() {
    var seen = {}, out = [];
    for (var i = 0; i < speakRows.length; i++) {
      var c = speakRows[i].className || '반 미지정';
      if (!seen[c]) { seen[c] = 1; out.push(c); }
    }
    out.sort();
    return out;
  }

  function filteredSpeakRows() {
    return speakRows.filter(function (r) {
      if (speakView.cls !== 'all' && (r.className || '반 미지정') !== speakView.cls) return false;
      if (speakView.stage !== 'all' && r.stage !== speakView.stage) return false;
      if (speakView.q) {
        var q = speakView.q.toLowerCase();
        var hay = (r.studentName + ' ' + r.word + ' ' + r.transcript).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      var d = String(r.at || '').slice(0, 10);
      if (speakView.from && d && d < speakView.from) return false;
      if (speakView.to && d && d > speakView.to) return false;
      return true;
    });
  }

  function speakDate(r) {
    var d = new Date(r.at);
    if (!isFinite(d.getTime())) return String(r.at || '').slice(5, 10).replace('-', '.');
    return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function renderSpeakChips() {
    var box = $('#speak-chips');
    if (!box) return;
    var cls = speakClasses();
    var html = '<button class="chip' + (speakView.cls === 'all' ? ' active' : '') + '" data-speak-class="all">전체</button>';
    cls.forEach(function (c) {
      html += '<button class="chip' + (speakView.cls === c ? ' active' : '') + '" data-speak-class="' + esc(c) + '">' + esc(c) + '</button>';
    });
    box.innerHTML = html;
  }

  function renderSpeak() {
    if (!$('#speak-body')) return;
    var rows = filteredSpeakRows();
    var total = rows.length, pass = 0, by = {};
    rows.forEach(function (r) {
      if (r.matched) pass += 1;
      if (!by[r.stage]) by[r.stage] = { n: 0, p: 0 };
      by[r.stage].n += 1;
      if (r.matched) by[r.stage].p += 1;
    });
    var rate = total ? Math.round(pass / total * 100) : 0;
    $('#speak-count').textContent = total + '건';
    var k = '<div class="kpi"><span class="kpi-label">기록</span><b class="kpi-num">' + num(total) + '<small>건</small></b></div>' +
      '<div class="kpi"><span class="kpi-label">통과율</span><b class="kpi-num">' + rate + '<small>%</small></b></div>';
    var order = ['first', 'd1', 'd3', 'd7', 'd14', 'd30'];
    for (var i = 0; i < order.length; i++) {
      var b = by[order[i]];
      if (!b) continue;
      k += '<div class="kpi"><span class="kpi-label">' + SPEAK_STAGE[order[i]] + '</span><b class="kpi-num">' +
        Math.round(b.p / b.n * 100) + '<small>% · ' + b.n + '건</small></b></div>';
    }
    $('#speak-kpis').innerHTML = k;

    var html = '';
    rows.forEach(function (r) {
      html += '<tr class="' + (r.matched ? '' : 'todo') + '">' +
        '<td data-label="날짜"><span class="recent">' + esc(speakDate(r)) + '</span></td>' +
        '<td data-label="학생"><div class="stu-name"><span class="avatar" aria-hidden="true">' + esc(String(r.studentName || '?').slice(0, 1)) + '</span>' +
          '<span class="stu-text">' + esc(r.studentName) + '</span></div>' +
          '<span class="class-tag">' + esc(r.className || '반 미지정') + '</span></td>' +
        '<td data-label="단계"><span class="stage-tag">' + esc(SPEAK_STAGE[r.stage] || r.stage) + '</span></td>' +
        '<td data-label="단어"><span class="num-cell">' + esc(r.word) + '</span></td>' +
        '<td data-label="목표 문장"><span class="sp-cell">' + esc(r.target) + '</span></td>' +
        '<td data-label="인식된 문장"><span class="sp-cell">' + esc(r.transcript || '—') + '</span></td>' +
        '<td data-label="통과"><span class="badge ' + (r.matched ? 'done' : 'miss') + '">' +
          (r.matched ? '✅ 통과' : '🔁 다시') + '</span></td></tr>';
    });
    $('#speak-body').innerHTML = html;
    $('#speak-empty').hidden = rows.length > 0;
    var note = $('#speak-note');
    if (note) {
      note.innerHTML = '<b>' + (speakLive ? '구글 시트에서 받은 기록' : (isLinked() ? '시트 미연동 — 샘플 기록으로 보여 주는 중' : '샘플 기록')) + '</b>' +
        ' · 말해 보기는 발음 점수가 아니라 「말했는지」만 확인합니다(문장 일치 70% 이상 · 0.8초 이상 · 목표 단어 포함). ' +
        '오디오는 저장하지 않고 인식된 문장만 남기며, 기록은 학원이 정한 기간만 보관하고 시트에서 지울 수 있어요.';
    }
  }

  function speakCsv() {
    var rows = filteredSpeakRows();
    var head = ['날짜', '학생', '반', '단계', '단어', '목표문장', '인식문장', '통과'];
    var lines = [head.join(',')];
    rows.forEach(function (r) {
      var cells = [String(r.at || ''), r.studentName, r.className || '', SPEAK_STAGE[r.stage] || r.stage,
        r.word, r.target, r.transcript, r.matched ? '통과' : '다시'];
      lines.push(cells.map(function (v) { return '"' + String(v === null || v === undefined ? '' : v).replace(/"/g, '""') + '"'; }).join(','));
    });
    var csv = '\ufeff' + lines.join('\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'riri-speak-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {} }, 800);
    toast('말하기 기록 ' + rows.length + '건을 CSV로 내려받아요');
    return csv;
  }

  /* 시트에서 말하기 기록(있으면) — 웹앱이 action=speak 를 지원할 때만 값이 온다. */
  function speakFromSheet() {
    if (!isLinked()) { speakLive = false; return; }
    jsonp(cfg.url, { action: 'speak', academy: cfg.code || '' }).then(function (data) {
      var list = (data && data.rows) || (Object.prototype.toString.call(data) === '[object Array]' ? data : null);
      if (!list) throw new Error('none');
      speakRows = list.map(function (r) {
        return {
          at: r.at || r.dateTime || r.updatedAt || '',
          studentName: r.studentName || r.name || '',
          className: r.className || r.class || '',
          stage: r.stage || 'first',
          word: r.word || '',
          target: r.target || r.targetSentence || '',
          transcript: r.transcript || '',
          matched: truthy(r.matched) || String(r.matched) === '1'
        };
      });
      speakLive = true;
      renderSpeak();
    }).catch(function () {
      speakLive = false;
      renderSpeak();
    });
  }

  function renderAll() {
    renderChips();
    renderKpis();
    renderTable();
    renderMode();
    renderSpeakChips();
    renderSpeak();
  }

  /* ── 연동 상태 표시 ────────────────────────── */
  function renderMode() {
    var chip = $('#mode-chip');
    var dot = $('#sync-dot');
    var text = $('#sync-text');
    var strip = $('#sample-strip');
    if (syncState === 'loading') {
      chip.textContent = '불러오는 중…';
      chip.className = 'mode-chip';
      dot.className = 'dot';
      text.textContent = '구글 시트에서 불러오는 중…';
    } else if (syncState === 'err') {
      chip.textContent = '연동 오류';
      chip.className = 'mode-chip';
      dot.className = 'dot err';
      text.textContent = syncMsg || '연동에 실패했어요';
    } else if (!sampleMode) {
      chip.textContent = '실제 학원 연동';
      chip.className = 'mode-chip live';
      dot.className = 'dot ok';
      text.textContent = '마지막 동기화 ' + relTime(lastSync) + ' · 학생 ' + students.length + '명';
    } else {
      chip.textContent = '샘플 데이터';
      chip.className = 'mode-chip';
      dot.className = 'dot';
      text.textContent = '샘플 데이터';
    }
    strip.hidden = !sampleMode;
    var name = cfg.name || (sampleMode ? '리리 보카 학원' : '우리 학원');
    $('#acad-name').textContent = name;
    var sub = $('#acad-sub');
    sub.textContent = sampleMode
      ? '반별 학습 현황을 한눈에 확인하고, 끝나지 않은 학생만 모아 독려하세요.'
      : (cfg.code ? '학원 코드 ' + cfg.code + ' · ' : '') + '학생이 학습을 마칠 때마다 자동으로 갱신됩니다.';
  }

  function todayLabel() {
    var d = new Date();
    var w = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' (' + w + ')';
  }

  /* ── 독려 문구 ─────────────────────────────── */
  function memoFor(s) {
    var name = String(s.studentName || '').trim();
    var due = Number(s.dueCount) || 0;
    if (due > 0) {
      return '[안내] ' + name + ' 학생 오늘 리리 보카 복습 ' + due + '개 남았어요! 3분만 투자해서 마무리해 주세요 😊';
    }
    if (!s.todayDone) {
      return '[안내] ' + name + ' 학생 오늘 리리 보카 학습이 아직이에요! 새 단어 외우고 바로 시험까지 10분이면 끝나요 😊';
    }
    return '[안내] ' + name + ' 학생 오늘 리리 보카 학습·복습 모두 완료했어요. 잘하고 있어요! 👏';
  }

  function bulkMemo() {
    var list = filtered().filter(isIncomplete);
    if (!list.length) {
      toast('미완료 학생이 없어요. 모두 끝냈습니다 👏');
      return;
    }
    var d = new Date();
    var head = '[리리 보카] ' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + ' 오늘의 학습 현황';
    if (view.cls !== 'all') head += ' · ' + view.cls;
    var lines = list.map(function (s) {
      var due = Number(s.dueCount) || 0;
      var what = due > 0 ? '복습 ' + due + '개 남음' : '오늘 학습 전';
      return '· ' + s.studentName + ' (' + (s.className || '반 미지정') + ') — ' + what;
    });
    var txt = head + '\n' + lines.join('\n') + '\n\n3분이면 끝나요. 오늘 안에 마무리해 주세요 😊';
    copyText(txt, '미완료 ' + list.length + '명 문구를 복사했어요');
  }

  /* ── 구글 시트 연동 ────────────────────────── */
  function loadCfg() {
    try {
      var raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        cfg.url = String(o.url || '');
        cfg.code = String(o.code || '');
        cfg.name = String(o.name || '');
        cfg.auto = o.auto !== false;
        cfg.requireSpeak = o.requireSpeak === true;
      }
    } catch (e) {}
  }
  function saveCfgToDisk() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }
  function isLinked() { return /^https?:\/\//i.test(cfg.url); }

  function jsonp(url, params, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var cb = '__rvcb' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      var s = document.createElement('script');
      var timer = setTimeout(function () { cleanup(); reject(new Error('timeout')); }, timeoutMs || 15000);
      function cleanup() {
        clearTimeout(timer);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
      }
      window[cb] = function (data) { cleanup(); resolve(data); };
      s.onerror = function () { cleanup(); reject(new Error('network')); };
      var qs = [];
      qs.push('callback=' + encodeURIComponent(cb));
      Object.keys(params || {}).forEach(function (k) {
        qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
      });
      s.src = url + (url.indexOf('?') < 0 ? '?' : '&') + qs.join('&') + '&_=' + Date.now();
      document.head.appendChild(s);
    });
  }

  function syncFromSheet(manual) {
    if (!isLinked()) {
      toast('연동 URL을 먼저 저장해 주세요.');
      return;
    }
    syncState = 'loading';
    syncMsg = '';
    renderMode();
    if (manual) setConnStatus('불러오는 중…', '');
    jsonp(cfg.url, { action: 'students', academy: cfg.code || '' }).then(function (data) {
      if (!data || data.ok === false) throw new Error((data && data.error) ? String(data.error) : '응답을 읽지 못했어요');
      var list = (data.students || []).map(normalizeStudent).filter(function (s) { return s.studentName; });
      students = list;
      sampleMode = false;
      speakFromSheet();
      lastSync = Date.now();
      syncState = 'ok';
      renderAll();
      setConnStatus('연결됐어요 · 학생 ' + list.length + '명 · 마지막 동기화 ' + relTime(lastSync), 'ok');
      if (manual) toast('학생 ' + list.length + '명을 불러왔어요');
    }).catch(function (err) {
      syncState = 'err';
      syncMsg = '시트를 읽지 못했어요. 배포 액세스를 「모든 사용자」로 했는지 확인해 주세요.';
      if (!students.length) { students = sampleStudents(); sampleMode = true; }
      renderAll();
      setConnStatus('오류: ' + (err && err.message === 'timeout'
        ? '응답이 없어요. 웹 앱 배포 URL과 액세스 설정(모든 사용자)을 확인해 주세요.'
        : '연동 URL을 확인해 주세요.'), 'err');
      if (manual) toast('연결하지 못했어요');
    });
  }

  function normalizeStudent(r) {
    r = r || {};
    var ts = r.updatedAt;
    var t = 0;
    if (typeof ts === 'number') t = ts;
    else if (ts) t = Date.parse(ts) || 0;
    return {
      className: String(r.className || '').trim(),
      studentName: String(r.studentName || '').trim(),
      todayDone: truthy(r.todayDone),
      dueCount: Number(r.dueCount) || 0,
      totalMastered: Number(r.totalMastered) || 0,
      streak: Number(r.streak) || 0,
      updatedAt: t
    };
  }

  function setConnStatus(msg, kind) {
    var el = $('#conn-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'conn-status' + (kind ? ' ' + kind : '');
  }

  function useSample() {
    students = sampleStudents();
    sampleMode = true;
    syncState = '';
    syncMsg = '';
    speakRows = sampleSpeakRows();
    speakLive = false;
    renderAll();
  }

  /* ── 연동 모달 ─────────────────────────────── */
  function openConnect() {
    $('#cfg-url').value = cfg.url || '';
    $('#cfg-code').value = cfg.code || '';
    $('#cfg-name').value = cfg.name || '';
    $('#cfg-auto-input').checked = cfg.auto !== false;
    $('#cfg-auto').classList.toggle('on', cfg.auto !== false);
    var sp = $('#cfg-speak-input');
    if (sp) { sp.checked = cfg.requireSpeak === true; $('#cfg-speak').classList.toggle('on', sp.checked); }
    setConnStatus(isLinked()
      ? (syncState === 'ok' ? '연결됐어요 · 학생 ' + students.length + '명' : '연동 URL이 저장돼 있어요. [연결 테스트]로 확인해 보세요.')
      : '아직 연동하지 않았어요.', isLinked() ? 'ok' : '');
    $('#gscript-code').textContent = GS_CODE;
    $('#connect-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeConnect() {
    $('#connect-modal').hidden = true;
    document.body.style.overflow = '';
  }

  function saveConnect() {
    var url = $('#cfg-url').value.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      setConnStatus('연동 URL은 https:// 로 시작해야 해요. (Apps Script 웹 앱 URL 전체를 붙여넣어 주세요)', 'err');
      return;
    }
    cfg.url = url;
    cfg.code = $('#cfg-code').value.trim();
    cfg.name = $('#cfg-name').value.trim();
    cfg.auto = $('#cfg-auto-input').checked;
    var spIn = $('#cfg-speak-input');
    cfg.requireSpeak = !!(spIn && spIn.checked);
    saveCfgToDisk();
    if (!isLinked()) {
      setConnStatus('연동 URL이 비어 있어요. 저장은 했지만 실제 학생 데이터는 불러오지 않아요.', 'err');
      useSample();
      return;
    }
    syncFromSheet(true);
  }

  function testConnect() {
    var url = $('#cfg-url').value.trim();
    if (!/^https?:\/\//i.test(url)) {
      setConnStatus('연동 URL을 먼저 붙여넣어 주세요.', 'err');
      return;
    }
    setConnStatus('연결 확인 중…', '');
    jsonp(url, { action: 'ping' }).then(function (data) {
      if (!data || data.ok === false) throw new Error((data && data.error) || 'bad');
      setConnStatus('연결 성공! 시트에 ' + (data.count || 0) + '줄이 있어요. [저장하고 불러오기]를 누르면 이 화면에 반영됩니다.', 'ok');
    }).catch(function (err) {
      setConnStatus('연결 실패: ' + (err && err.message === 'timeout'
        ? '응답이 없어요. ① 배포 → 새 배포 → 웹 앱 ② 액세스: 모든 사용자 ③ URL이 …/exec 로 끝나는지 확인해 주세요.'
        : 'URL을 확인해 주세요.'), 'err');
    });
  }

  function studentGuide() {
    var url = cfg.url || $('#cfg-url').value.trim() || 'https://anisolco.github.io/Recall-voca/';
    var code = cfg.code || $('#cfg-code').value.trim();
    /* 말하기 필수면 학생이 붙여넣을 학원 URL 에 speak=1 을 붙여 보낸다(학생 앱이 이 값을 읽는다). */
    var speakUrl = url;
    if (cfg.requireSpeak) speakUrl = url + (url.indexOf('?') >= 0 ? '&' : '?') + 'speak=1';
    var speakLine = cfg.requireSpeak ? '   ※ 이 학원은 말하기를 확인합니다 — 「말해 보기」를 한 번 해야 복습이 끝나요.\n' : '';
    var txt =
      '[리리 보카] 학원 학습 안내\n' +
      '1) 아래 링크를 휴대폰 브라우저로 열어 주세요(홈 화면에 추가하면 앱처럼 써요).\n' +
      '   ' + (url.indexOf('script.google.com') >= 0 ? 'https://anisolco.github.io/Recall-voca/' : url) + '\n' +
      '2) 오른쪽 위 설정(≡) → 「🏫 학원·선생님 연동」을 눌러 주세요.\n' +
      '3) 학원/시트 연결 URL에 아래 주소를, 반과 이름을 적고 저장해 주세요.\n' +
      (cfg.url ? '   URL: ' + speakUrl + '\n' : '   URL: (선생님께 받은 주소)\n') +
      speakLine +
      '   반: 예) 고1A — 선생님이 정한 반 이름 그대로\n' +
      '   이름: 본인 이름\n' +
      '4) 하루 학습(새 단어 + 복습)을 마치면 선생님 화면에 자동으로 표시돼요.\n' +
      '※ 학습 기록은 원래 내 폰에만 저장되고, 연동을 켠 경우에만 이름·반·오늘 학습 여부·남은 복습 수가 학원으로 전송됩니다.';
    copyText(txt, '학생 안내 문구를 복사했어요');
  }

  /* ── Apps Script 설치 코드 ─────────────────── */
  var GS_CODE = [
    '/** 리리 보카 (RIRI VOCAB) — 학원 학습 현황 시트',
    ' *  설치: 구글 시트 → 확장 프로그램 → Apps Script → 이 코드 붙여넣기 → 저장',
    ' *        → 배포 → 새 배포 → 웹 앱 / 실행: 나 / 액세스: 모든 사용자 → 배포',
    ' *        → 나온 웹 앱 URL(…/exec)을 선생님 대시보드와 학생 앱에 붙여넣기',
    ' */',
    "const SHEET_NAME = 'learning';",
    "const TOKEN = '';  // 학원 코드를 쓰면 같은 값을 넣으세요(비우면 검사 안 함)",
    '',
    'function sheet_() {',
    '  const ss = SpreadsheetApp.getActiveSpreadsheet();',
    '  let sh = ss.getSheetByName(SHEET_NAME);',
    '  if (!sh) {',
    '    sh = ss.insertSheet(SHEET_NAME);',
    "    sh.appendRow(['updatedAt','academy','className','studentName','todayDone','dueCount','totalMastered','streak','todayNew','todayReviews']);",
    '    sh.setFrozenRows(1);',
    "    sh.getRange('A1:J1').setFontWeight('bold').setBackground('#E4EDFC');",
    '  }',
    '  return sh;',
    '}',
    '',
    'function truthy_(v) {',
    "  return v === true || String(v).toUpperCase() === 'TRUE';",
    '}',
    '',
    'function out_(obj) {',
    '  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);',
    '}',
    '',
    'function doPost(e) {',
    '  try {',
    "    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');",
    "    const name = String(body.studentName || '').trim();",
    "    if (!name) return out_({ ok: false, error: 'studentName' });",
    "    if (TOKEN && String(body.academy || '') !== TOKEN) return out_({ ok: false, error: 'academy' });",
    '    const sh = sheet_();',
    '    const row = [',
    '      new Date(), String(body.academy || ""), String(body.className || ""), name,',
    '      truthy_(body.todayDone), Number(body.dueCount) || 0, Number(body.totalMastered) || 0,',
    '      Number(body.streak) || 0, Number(body.todayNew) || 0, Number(body.todayReviews) || 0',
    '    ];',
    '    const last = sh.getLastRow();',
    '    let target = 0;',
    '    if (last >= 2) {',
    '      const vals = sh.getRange(2, 2, last - 1, 3).getValues();',
    '      for (let i = 0; i < vals.length; i++) {',
    '        if (String(vals[i][0]) === row[1] && String(vals[i][1]) === row[2] && String(vals[i][2]) === row[3]) { target = i + 2; break; }',
    '      }',
    '    }',
    '    if (target) sh.getRange(target, 1, 1, row.length).setValues([row]);',
    '    else sh.appendRow(row);',
    '    return out_({ ok: true, student: name });',
    '  } catch (err) {',
    '    return out_({ ok: false, error: String(err) });',
    '  }',
    '}',
    '',
    'function doGet(e) {',
    '  const p = (e && e.parameter) || {};',
    "  const cb = String(p.callback || '').replace(/[^A-Za-z0-9_.$]/g, '').slice(0, 64);",
    '  let data;',
    '  try {',
    '    const sh = sheet_();',
    '    const last = sh.getLastRow();',
    '    const rows = last >= 2 ? sh.getRange(2, 1, last - 1, 10).getValues() : [];',
    "    if (p.action === 'ping') {",
    '      data = { ok: true, count: rows.length };',
    '    } else {',
    '      const academy = String(p.academy || "");',
    '      const map = {};',
    '      rows.forEach(function (r) {',
    "        const name = String(r[3] || '').trim();",
    '        if (!name) return;',
    "        if (academy && String(r[1] || '') !== academy) return;",
    '        const item = {',
    "          updatedAt: (r[0] instanceof Date) ? r[0].toISOString() : String(r[0]),",
    '          academy: String(r[1] || ""), className: String(r[2] || ""), studentName: name,',
    '          todayDone: truthy_(r[4]), dueCount: Number(r[5]) || 0,',
    '          totalMastered: Number(r[6]) || 0, streak: Number(r[7]) || 0,',
    '          todayNew: Number(r[8]) || 0, todayReviews: Number(r[9]) || 0',
    '        };',
    '        const k = item.academy + "|" + item.className + "|" + name;',
    '        if (!map[k] || new Date(item.updatedAt) > new Date(map[k].updatedAt)) map[k] = item;',
    '      });',
    '      data = { ok: true, students: Object.keys(map).map(function (k) { return map[k]; }), serverTime: new Date().toISOString() };',
    '    }',
    '  } catch (err) {',
    '    data = { ok: false, error: String(err) };',
    '  }',
    '  if (!cb) return out_(data);',
    "  return ContentService.createTextOutput(cb + '(' + JSON.stringify(data) + ');')",
    '    .setMimeType(ContentService.MimeType.JAVASCRIPT);',
    '}'
  ].join('\n');

  /* ── 단어 세트 ─────────────────────────────── */
  function loadSets() {
    try {
      var raw = localStorage.getItem(SETS_KEY);
      savedSets = raw ? (JSON.parse(raw) || []) : [];
      if (!Array.isArray(savedSets)) savedSets = [];
    } catch (e) { savedSets = []; }
  }
  function persistSets() {
    try { localStorage.setItem(SETS_KEY, JSON.stringify(savedSets.slice(0, 20))); } catch (e) {}
  }

  function parseWordLines(text) {
    var out = [], bad = 0, seen = {};
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^\s*\d+\s*[.)]\s*/, '').trim();
      if (!line) return;
      var word = '', meaning = '';
      var k = line.search(/[가-힣]/);
      if (k > 0) {
        word = line.slice(0, k).replace(/[\s\-–—:|,·\/=]+$/, '').trim();
        meaning = line.slice(k).trim();
      } else {
        var parts = line.split(/\t|\s*\|\s*|\s*:\s*|\s*,\s*|\s{2,}|\s+-\s+/).filter(function (p) { return p.trim(); });
        if (parts.length >= 2) {
          word = parts[0].trim();
          meaning = parts.slice(1).join(' ').trim();
        }
      }
      if (!word || !meaning) { bad++; return; }
      var key = word.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      out.push({ word: word, meaning: meaning });
    });
    return { words: out, bad: bad };
  }

  function customWords() { return parseWordLines($('#custom-text').value); }

  function updateParseInfo() {
    var r = customWords();
    var el = $('#parse-info');
    el.textContent = r.words.length + '개 단어 인식' + (r.bad ? ' · ' + r.bad + '줄은 뜻이 없어 건너뜀' : '');
  }

  function renderParsePreview() {
    var r = customWords();
    var box = $('#parse-preview');
    if (!r.words.length) {
      box.innerHTML = '<div><span>인식된 단어가 없어요.</span><span>한 줄에 「단어 뜻」로 적어 주세요</span></div>';
      box.hidden = false;
      return;
    }
    box.innerHTML = r.words.slice(0, 8).map(function (w) {
      return '<div><span>' + esc(w.word) + '</span><span>' + esc(w.meaning) + '</span></div>';
    }).join('') + (r.words.length > 8 ? '<div><span>…</span><span>외 ' + (r.words.length - 8) + '개</span></div>' : '');
    box.hidden = false;
  }

  function saveSet() {
    var r = customWords();
    if (!r.words.length) { toast('먼저 단어를 붙여넣어 주세요.'); return; }
    var name = $('#set-name').value.trim() || ('내 단어 세트 ' + (savedSets.length + 1));
    savedSets.unshift({ name: name, words: r.words, savedAt: Date.now() });
    if (savedSets.length > 20) savedSets = savedSets.slice(0, 20);
    persistSets();
    renderSets();
    renderSavedSelect();
    toast('「' + name + '」 ' + r.words.length + '단어로 저장했어요');
  }

  function renderSets() {
    var box = $('#saved-sets');
    if (!savedSets.length) {
      box.innerHTML = '<p class="hint">저장한 세트가 없어요. 학원 단어장을 붙여넣고 저장해 두면 매주 같은 세트로 시험지를 만들 수 있어요.</p>';
      return;
    }
    box.innerHTML = savedSets.map(function (s, i) {
      return '<div class="saved-item"><b>' + esc(s.name) + '</b>' +
        '<span class="meta">' + s.words.length + '단어</span>' +
        '<button data-load-set="' + i + '">불러오기</button>' +
        '<button data-del-set="' + i + '" aria-label="세트 삭제">삭제</button></div>';
    }).join('');
  }

  function renderSavedSelect() {
    var sel = $('#saved-select');
    if (!savedSets.length) {
      sel.innerHTML = '<option value="">저장한 세트가 없어요</option>';
      return;
    }
    sel.innerHTML = savedSets.map(function (s, i) {
      return '<option value="' + i + '">' + esc(s.name) + ' · ' + s.words.length + '단어</option>';
    }).join('');
  }

  /* ── 단어 데이터 (필요할 때만 읽기) ──────────── */
  function loadScript(src) {
    return new Promise(function (resolve) {
      if (loadedScripts[src]) { resolve(true); return; }
      var s = document.createElement('script');
      s.src = src;
      var done = false;
      s.onload = function () { done = true; loadedScripts[src] = true; resolve(true); };
      s.onerror = function () { done = true; resolve(false); };
      document.head.appendChild(s);
      setTimeout(function () { if (!done) resolve(false); }, 20000);
    });
  }

  function allWords() {
    if (wordCache) return wordCache;
    var out = [], seen = {};
    [].concat(
      (window.RV_WORDS_EXTRA || []),
      (window.RV_ESSENTIAL || []),
      (window.RV_ADVANCED || []),
      (window.RV_IDIOMS || [])
    ).forEach(function (w) {
      if (!w || !w.word || !w.meaning) return;
      var key = String(w.word).toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      out.push(w);
    });
    wordCache = out;
    return out;
  }

  function ensureWords(list, cb) {
    var files = [];
    list.forEach(function (v) {
      var f = v === 'essential' ? 'words_essential.js'
        : v === 'hard' ? 'words_advanced.js'
          : v === 'idiom' ? 'words_idioms.js'
            : 'words_extra.js';
      if (files.indexOf(f) < 0 && !loadedScripts[f]) files.push(f);
    });
    if (!files.length) { cb(true); return; }
    var i = 0;
    (function next() {
      if (i >= files.length) { cb(true); return; }
      loadScript(files[i++]).then(function (ok) {
        if (!ok) { cb(false); return; }
        next();
      });
    })();
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ── 시험지 만들기 ─────────────────────────── */
  function buildExam() {
    var count = Math.max(1, parseInt($('#exam-count').value, 10) || 30);
    var w2m = $('#dir-w2m').checked;
    var m2w = $('#dir-m2w').checked;
    var withKey = $('#inc-key').checked;
    var title = $('#exam-title').value.trim() || '주간 영단어 시험';
    var cls = $('#exam-class').value.trim();
    var hint = $('#exam-hint');

    if (!w2m && !m2w) { toast('문제 유형을 하나 이상 골라 주세요.'); return; }

    var secCount = (w2m ? 1 : 0) + (m2w ? 1 : 0);
    var perSec = Math.ceil(count / secCount);

    function finish(words, note) {
      var pool = words;
      if (!pool.length) {
        toast('시험지에 넣을 단어가 없어요. 단어장을 확인해 주세요.');
        return;
      }
      var picked = shuffle(pool).slice(0, Math.min(perSec, pool.length));
      var sections = [];
      if (w2m) sections.push({ key: 'w2m', label: '단어 → 뜻', items: picked });
      if (m2w) sections.push({ key: 'm2w', label: '뜻 → 단어', items: picked });
      renderSheet({ title: title, className: cls, sections: sections, withKey: withKey });
      if (note) hint.textContent = note;
      else hint.textContent = 'A4 2단으로 깔끔하게 인쇄돼요.';
    }

    if (srcMode === 'custom') {
      var r = customWords();
      if (!r.words.length) { toast('왼쪽에 단어를 붙여넣어 주세요.'); return; }
      finish(r.words, r.words.length < perSec ? '단어가 ' + r.words.length + '개뿐이라 ' + r.words.length + '문항으로 만들었어요.' : '');
      return;
    }
    if (srcMode === 'saved') {
      var idx = parseInt($('#saved-select').value, 10);
      if (isNaN(idx) || !savedSets[idx]) { toast('저장한 세트를 먼저 골라 주세요.'); return; }
      var sw = savedSets[idx].words;
      finish(sw, sw.length < perSec ? '단어가 ' + sw.length + '개뿐이라 ' + sw.length + '문항으로 만들었어요.' : '');
      return;
    }

    /* 레벨 단어장 */
    var level = $('#level-select').value;
    hint.textContent = '단어장을 불러오는 중…';
    ensureWords([level], function (ok) {
      if (!ok) {
        hint.textContent = '단어장을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.';
        toast('단어장을 불러오지 못했어요');
        return;
      }
      var words = allWords().filter(function (w) { return w.level === level; });
      finish(words, words.length < perSec
        ? LEVEL_KO[level] + ' 단어 ' + words.length + '개로 만들었어요.'
        : LEVEL_KO[level] + ' 레벨에서 ' + perSec + '문항씩 골랐어요. 다시 누르면 새 문제가 나와요.');
    });
  }

  function renderSheet(o) {
    var total = 0;
    o.sections.forEach(function (s) { total += s.items.length; });
    var d = new Date();
    var dateTxt = d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());

    var html = '<article class="paper">';
    html += '<div class="paper-head">';
    html += '<div class="paper-brand">리리 보카 · RIRI VOCAB</div>';
    html += '<h1>' + esc(o.title) + '</h1>';
    html += '<div class="paper-meta"><span>' + esc(o.className || '반 ______________') + '</span><span>' + dateTxt + '</span></div>';
    html += '<div class="paper-line"><span>이름</span><i></i><span class="score">점수</span><i></i><span>/ ' + total + '</span></div>';
    html += '</div>';

    var many = o.sections.length > 1;
    o.sections.forEach(function (sec, si) {
      html += '<section>';
      if (many) html += '<h2 class="sec">' + (si === 0 ? 'A' : 'B') + '. ' + esc(sec.label) + '</h2>';
      html += '<ol class="items' + (sec.items.length > 26 ? '' : ' one') + '">';
      sec.items.forEach(function (w, i) {
        html += '<li><span class="no">' + (i + 1) + '.</span>' +
          '<span class="q">' + esc(sec.key === 'w2m' ? w.word : w.meaning) + '</span>' +
          '<span class="blank" aria-hidden="true"></span></li>';
      });
      html += '</ol></section>';
    });

    html += '<div class="paper-foot"><span>리리 보카 (RIRI VOCAB) · 잊힐 때쯤 다시 만나는 단어</span><span>' + total + '문항 · A4</span></div>';
    html += '</article>';

    if (o.withKey) {
      html += '<article class="paper key">';
      html += '<div class="paper-head"><div class="paper-brand">리리 보카 · RIRI VOCAB</div><h1>정답지 · ' + esc(o.title) + '</h1>';
      html += '<div class="paper-meta"><span>' + esc(o.className || '') + '</span><span>' + dateTxt + '</span></div></div>';
      o.sections.forEach(function (sec, si) {
        html += '<section>';
        if (many) html += '<h2 class="sec">' + (si === 0 ? 'A' : 'B') + '. ' + esc(sec.label) + '</h2>';
        html += '<ol class="answers">';
        sec.items.forEach(function (w, i) {
          html += '<li><span class="no">' + (i + 1) + '</span><span class="a">' +
            esc(sec.key === 'w2m' ? w.meaning : w.word) + '</span></li>';
        });
        html += '</ol></section>';
      });
      html += '<div class="paper-foot"><span>리리 보카 (RIRI VOCAB) · 정답지</span><span>' + total + '문항</span></div>';
      html += '</article>';
    }

    $('#wsheet').innerHTML = html;
    var sub = o.sections.map(function (s) { return s.label + ' ' + s.items.length; }).join(' · ');
    $('#pt-sub').textContent = (o.className ? o.className + ' · ' : '') + sub + ' · 총 ' + total + '문항';
    $('#print-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closePrint() {
    $('#print-modal').hidden = true;
    document.body.style.overflow = '';
  }

  /* ── 이벤트 ────────────────────────────────── */
  function setSrc(mode) {
    srcMode = mode;
    $$('#src-seg .seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-src') === mode);
    });
    $('#src-level').hidden = mode !== 'level';
    $('#src-custom').hidden = mode !== 'custom';
    $('#src-saved').hidden = mode !== 'saved';
  }

  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;

      var schip = t.closest('[data-speak-class]');
      if (schip) {
        speakView.cls = schip.getAttribute('data-speak-class');
        renderSpeakChips();
        renderSpeak();
        return;
      }
      var chip = t.closest('[data-class]');
      if (chip) {
        view.cls = chip.getAttribute('data-class');
        renderAll();
        return;
      }
      var memo = t.closest('[data-memo]');
      if (memo) {
        var name = memo.getAttribute('data-memo');
        var s = null;
        students.forEach(function (x) { if (x.studentName === name) s = x; });
        if (s) copyText(memoFor(s), name + ' 학생 문구를 복사했어요');
        return;
      }
      var seg = t.closest('[data-src]');
      if (seg) { setSrc(seg.getAttribute('data-src')); return; }

      var loadSet = t.closest('[data-load-set]');
      if (loadSet) {
        var i = parseInt(loadSet.getAttribute('data-load-set'), 10);
        if (savedSets[i]) {
          $('#custom-text').value = savedSets[i].words.map(function (w) { return w.word + ' ' + w.meaning; }).join('\n');
          $('#set-name').value = savedSets[i].name;
          updateParseInfo();
          renderSavedSelect();
          $('#saved-select').value = String(i);
          setSrc('saved');
          toast('「' + savedSets[i].name + '」 세트를 불러왔어요');
        }
        return;
      }
      var delSet = t.closest('[data-del-set]');
      if (delSet) {
        var j = parseInt(delSet.getAttribute('data-del-set'), 10);
        if (savedSets[j] && confirm('「' + savedSets[j].name + '」 세트를 지울까요?')) {
          savedSets.splice(j, 1);
          persistSets();
          renderSets();
          renderSavedSelect();
          toast('세트를 지웠어요');
        }
        return;
      }

      var actEl = t.closest('[data-act]');
      if (!actEl) return;
      var act = actEl.getAttribute('data-act');
      if (act === 'open-connect') { openConnect(); return; }
      if (act === 'close-connect') { closeConnect(); return; }
      if (act === 'test-conn') { testConnect(); return; }
      if (act === 'save-cfg') { saveConnect(); return; }
      if (act === 'use-sample') { useSample(); closeConnect(); toast('샘플 데이터로 보여 드려요'); return; }
      if (act === 'copy-student-guide') { studentGuide(); return; }
      if (act === 'copy-script') { copyText(GS_CODE, 'Apps Script 코드를 복사했어요'); return; }
      if (act === 'refresh') { if (isLinked()) syncFromSheet(true); else { useSample(); toast('샘플 데이터를 새로 불러왔어요'); } return; }
      if (act === 'toggle-todo') {
        view.onlyTodo = !view.onlyTodo;
        actEl.setAttribute('aria-pressed', String(view.onlyTodo));
        renderTable();
        return;
      }
      if (act === 'copy-all') { bulkMemo(); return; }
      if (act === 'speak-csv') { speakCsv(); return; }
      if (act === 'scroll-exam') { $('#exam').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (act === 'preview-parse') { renderParsePreview(); return; }
      if (act === 'save-set') { saveSet(); return; }
      if (act === 'make-exam') { buildExam(); return; }
      if (act === 'do-print') { window.print(); return; }
      if (act === 'close-print') { closePrint(); return; }
    });

    $('#search').addEventListener('input', function () {
      view.q = this.value || '';
      renderTable();
    });
    $('#sort').addEventListener('change', function () {
      view.sort = this.value;
      renderTable();
    });
    $('#custom-text').addEventListener('input', function () {
      updateParseInfo();
      var box = $('#parse-preview');
      if (!box.hidden) renderParsePreview();
    });
    $('#cfg-auto-input').addEventListener('change', function () {
      $('#cfg-auto').classList.toggle('on', this.checked);
    });
    var spk = $('#cfg-speak-input');
    if (spk) spk.addEventListener('change', function () {
      $('#cfg-speak').classList.toggle('on', this.checked);
      cfg.requireSpeak = this.checked;
      saveCfgToDisk();
      toast(this.checked ? '말하기 필수로 설정했어요 · 학생 안내 문구를 다시 보내 주세요' : '말하기 필수를 껐어요');
    });
    var spkRow = $('#cfg-speak');
    if (spkRow) spkRow.addEventListener('click', function (e) {
      if (e.target.closest('input')) return;
      e.preventDefault();
      var inp = $('#cfg-speak-input');
      inp.checked = !inp.checked;
      inp.dispatchEvent(new Event('change'));
    });
    ['#speak-q', '#speak-stage', '#speak-from', '#speak-to'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'date' ? 'change' : 'input', function () {
        if (sel === '#speak-q') speakView.q = this.value || '';
        else if (sel === '#speak-stage') speakView.stage = this.value || 'all';
        else if (sel === '#speak-from') speakView.from = this.value || '';
        else speakView.to = this.value || '';
        renderSpeakChips();
        renderSpeak();
      });
    });
    $('#cfg-auto').addEventListener('click', function (e) {
      if (e.target.closest('input')) return;
      e.preventDefault();
      var inp = $('#cfg-auto-input');
      inp.checked = !inp.checked;
      this.classList.toggle('on', inp.checked);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#print-modal').hidden) closePrint();
        else if (!$('#connect-modal').hidden) closeConnect();
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && isLinked() && cfg.auto && (Date.now() - lastSync) > 60000) syncFromSheet(false);
    });
  }

  /* ── 시작 ──────────────────────────────────── */
  function startAutoRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(function () {
      if (document.hidden) return;
      if (!isLinked() || !cfg.auto) return;
      if (Date.now() - lastSync < 55000) return;
      syncFromSheet(false);
    }, 60000);
  }

  function boot() {
    loadCfg();
    loadSets();
    bind();
    renderSets();
    renderSavedSelect();
    updateParseInfo();
    $('#today-label').textContent = todayLabel();
    $('#exam-class').value = '';
    if (isLinked()) {
      students = [];
      sampleMode = false;
      speakRows = [];
      syncFromSheet(false);
      speakFromSheet();
    } else {
      useSample();
    }
    renderMode();
    startAutoRefresh();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
