/*!
 * Study Dock — app.js
 * UI + localStorage layer on top of the pure Study Dock engine (engine.js).
 */
(function () {
  'use strict';
  var E = window.StudyDockEngine;
  var STORAGE_KEY = 'studydock.v1';
  var TYPES = ['과제', '시험', '팀플', '강의', '기타'];

  var state = loadState();
  var editingId = null;

  var $ = function (id) { return document.getElementById(id); };

  function loadState() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { tasks: [], settings: { capacityPerDay: 3 } };
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.tasks)) return { tasks: [], settings: { capacityPerDay: 3 } };
      data.settings = data.settings || { capacityPerDay: 3 };
      if (!data.settings.capacityPerDay) data.settings.capacityPerDay = 3;
      return data;
    } catch (err) {
      return { tasks: [], settings: { capacityPerDay: 3 } };
    }
  }

  function saveState() {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (err) { /* storage full or blocked */ }
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtDateTime(date) {
    var d = new Date(date);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtHoursShort(h) {
    return (Math.round(h * 10) / 10) + 'h';
  }

  function toLocalInputValue(date) {
    var d = new Date(date);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function uid() {
    return 't' + Date.now().toString(36) + Math.floor(Math.random() * 1e5).toString(36);
  }

  /* ---------- rendering ---------- */

  function render() {
    var now = new Date();
    var tasks = state.tasks;
    var sorted = E.sortTasks(tasks, now);
    var load = E.computeLoad(tasks, now, state.settings.capacityPerDay);
    var today = E.suggestToday(tasks, now, state.settings.capacityPerDay);

    // summary cards
    var loadText = load.status === 'over' ? '과부하' : load.status === 'tight' ? '빡빡' : '여유';
    $('sumLoad').innerHTML =
      '<div class="k">이번 주 부하</div>' +
      '<div class="v">' + fmtHoursShort(load.load) + ' <span class="of">/ ' + fmtHoursShort(load.capacity) + '</span></div>' +
      '<div class="s status-' + load.status + '">' + loadText + ' · ' + Math.round(load.ratio * 100) + '%</div>';

    var picked = today.picked.map(function (id) { return tasks.find(function (t) { return t.id === id; }); }).filter(Boolean);
    $('sumToday').innerHTML =
      '<div class="k">오늘 배에 태울 화물</div>' +
      '<div class="v">' + picked.length + '개 <span class="of">/ ' + fmtHoursShort(today.hoursPlanned) + '</span></div>' +
      '<div class="s">' + (picked.length ? escapeHtml(picked[0].title) + (picked.length > 1 ? ' 외 ' + (picked.length - 1) + '개' : '') : '오늘은 비어 있어요') + '</div>';

    var open = sorted.filter(function (t) { return !t.done; });
    if (open.length) {
      var top = open[0];
      var ls = E.latestStart(top);
      $('sumNext').innerHTML =
        '<div class="k">가장 급한 화물</div>' +
        '<div class="v small">' + escapeHtml(top.title) + '</div>' +
        '<div class="s">' + escapeHtml(top.course) + ' · ' + fmtDateTime(top.due) + '<br>늦어도 ' + fmtDateTime(ls) + ' 시작</div>';
    } else {
      $('sumNext').innerHTML = '<div class="k">가장 급한 화물</div><div class="v small">없음</div><div class="s">마감이 모두 정리됐어요 ⚓</div>';
    }

    // alert
    var alert = $('loadAlert');
    if (load.overdue > 0) {
      alert.hidden = false;
      alert.className = 'alert alert-over';
      alert.textContent = '⚠ 마감이 지난 화물이 ' + fmtHoursShort(load.overdue) + ' 있어요. 먼저 처리하거나 마감을 조정해 보세요.'
        + (load.ratio > 1 ? ' 이번 주 예상 소요도 가용 시간(' + fmtHoursShort(load.capacity) + ')을 넘어요.' : '');
    } else if (load.status === 'over') {
      alert.hidden = false;
      alert.className = 'alert alert-over';
      alert.textContent = '⚠ 이번 주 예상 소요 ' + fmtHoursShort(load.load) + ' > 가용 시간 ' + fmtHoursShort(load.capacity) + '. 덜 급한 화물은 마감을 조정하거나 나눠서 배치해 보세요.';
    } else if (load.status === 'tight') {
      alert.hidden = false;
      alert.className = 'alert alert-tight';
      alert.textContent = '⛵ 이번 주 부하가 가용 시간의 ' + Math.round(load.ratio * 100) + '%예요. 여유 시간을 조금만 더 확보해 두면 좋아요.';
    } else {
      alert.hidden = true;
    }

    // task list
    var list = $('taskList');
    list.innerHTML = '';
    $('count').textContent = '(' + open.length + '개 진행 중 · 전체 ' + tasks.length + '개)';
    if (!tasks.length) {
      $('emptyState').hidden = false;
    } else {
      $('emptyState').hidden = true;
    }
    sorted.forEach(function (t) {
      var li = document.createElement('li');
      var isPicked = today.picked.indexOf(t.id) !== -1;
      li.className = 'task' + (t.done ? ' done' : '') + (E.isOverdue(t, now) ? ' overdue' : '');
      li.dataset.id = t.id;
      var score = E.priorityScore(t, now);
      var ls = E.latestStart(t);
      var rem = E.remainingHours(t);
      li.innerHTML =
        '<div class="task-head">' +
          '<span class="badge type">' + escapeHtml(t.type || '기타') + '</span>' +
          '<span class="badge due">' + (t.done ? '완료' : E.dLabel(t.due, now)) + '</span>' +
          (isPicked && !t.done ? '<span class="badge picked">오늘 출항</span>' : '') +
          '<span class="badge score" title="우선순위 점수">우선순위 ' + score + '</span>' +
        '</div>' +
        '<div class="task-title">' + escapeHtml(t.title) + '</div>' +
        '<div class="task-meta">' + escapeHtml(t.course) + ' · 마감 ' + fmtDateTime(t.due) +
          ' · 남은 ' + fmtHoursShort(rem) + ' · 늦어도 ' + fmtDateTime(ls) + ' 시작</div>' +
        '<div class="progress"><div class="bar" style="width:' + (Number(t.progress) || 0) + '%"></div>' +
          '<input class="range" type="range" min="0" max="100" step="5" value="' + (Number(t.progress) || 0) + '" aria-label="진행률"></div>' +
        '<div class="task-actions">' +
          '<button class="btn small ok" data-act="toggle">' + (t.done ? '되돌리기' : '완료') + '</button>' +
          '<button class="btn small" data-act="edit">수정</button>' +
          '<button class="btn small danger" data-act="delete">삭제</button>' +
          '<span class="pct">' + (Number(t.progress) || 0) + '%</span>' +
        '</div>';
      list.appendChild(li);
    });

    renderWeek(now, tasks);
    $('capacity').value = state.settings.capacityPerDay;
  }

  function startOfDay(d) {
    var x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function renderWeek(now, tasks) {
    var grid = $('weekGrid');
    grid.innerHTML = '';
    var base = startOfDay(now);
    var names = ['일', '월', '화', '수', '목', '금', '토'];
    for (var i = 0; i < 7; i++) {
      var dayStart = new Date(base.getTime() + i * E.DAY);
      var dayEnd = new Date(base.getTime() + (i + 1) * E.DAY);
      var col = document.createElement('div');
      col.className = 'day' + (i === 0 ? ' today' : '');
      var h = '<div class="day-head">' + (dayStart.getMonth() + 1) + '/' + dayStart.getDate() + ' (' + names[dayStart.getDay()] + ')' + (i === 0 ? ' · 오늘' : '') + '</div>';
      var items = tasks.filter(function (t) {
        var due = new Date(t.due).getTime();
        return !t.done && due >= dayStart.getTime() && due < dayEnd.getTime();
      });
      var dueTodayHours = 0;
      items.forEach(function (t) {
        dueTodayHours += E.remainingHours(t);
        h += '<div class="chip ' + (E.isOverdue(t, now) ? 'overdue' : '') + '" title="' + escapeHtml(t.title) + '">' +
          escapeHtml(t.course) + ' · ' + escapeHtml(t.title) + ' <b>' + fmtHoursShort(E.remainingHours(t)) + '</b></div>';
      });
      if (!items.length) h += '<div class="none">—</div>';
      h += '<div class="day-foot">' + (items.length ? '남은 작업 ' + fmtHoursShort(dueTodayHours) : '') + '</div>';
      col.innerHTML = h;
      grid.appendChild(col);
    }
  }

  /* ---------- form ---------- */

  function fillForm(task) {
    $('fTitle').value = task ? task.title : '';
    $('fCourse').value = task ? task.course : '';
    $('fType').value = task ? (task.type || '과제') : '과제';
    $('fDue').value = task ? toLocalInputValue(task.due) : toLocalInputValue(new Date(Date.now() + 3 * E.DAY));
    $('fEst').value = task ? task.estHours : 2;
    $('fImp').value = task ? task.importance : 3;
    $('fProg').value = task ? task.progress : 0;
    $('fProgOut').textContent = (task ? task.progress : 0) + '%';
    editingId = task ? task.id : null;
    $('formTitle').textContent = task ? '화물 수정' : '새 화물 등록';
    $('submitBtn').textContent = task ? '수정 저장' : '배에 올리기';
    $('cancelEdit').hidden = !task;
    $('formError').textContent = '';
  }

  function readForm() {
    return {
      title: $('fTitle').value.trim(),
      course: $('fCourse').value.trim(),
      type: $('fType').value,
      due: $('fDue').value,
      estHours: Number($('fEst').value),
      importance: Number($('fImp').value),
      progress: Number($('fProg').value)
    };
  }

  function onSubmit(ev) {
    ev.preventDefault();
    var data = readForm();
    var errors = E.validateTask(data);
    if (errors.length) {
      $('formError').textContent = errors.join(' ');
      return;
    }
    if (editingId) {
      var t = state.tasks.find(function (x) { return x.id === editingId; });
      if (t) Object.assign(t, data);
    } else {
      data.id = uid();
      data.done = false;
      data.createdAt = new Date().toISOString();
      state.tasks.push(data);
    }
    saveState();
    fillForm(null);
    render();
  }

  /* ---------- actions ---------- */

  function onListClick(ev) {
    var btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    var li = btn.closest('li.task');
    var id = li && li.dataset.id;
    var task = state.tasks.find(function (t) { return t.id === id; });
    if (!task) return;
    var act = btn.dataset.act;
    if (act === 'toggle') {
      task.done = !task.done;
      if (task.done) task.progress = 100;
      saveState(); render();
    } else if (act === 'edit') {
      fillForm(task);
      $('fTitle').focus();
    } else if (act === 'delete') {
      state.tasks = state.tasks.filter(function (t) { return t.id !== id; });
      saveState(); render();
    }
  }

  function onListInput(ev) {
    if (!ev.target.classList.contains('range')) return;
    var li = ev.target.closest('li.task');
    var task = state.tasks.find(function (t) { return t.id === li.dataset.id; });
    if (!task) return;
    task.progress = Number(ev.target.value);
    if (task.progress >= 100) task.progress = 95;
    saveState();
    var pct = li.querySelector('.pct');
    if (pct) pct.textContent = task.progress + '%';
    var bar = li.querySelector('.bar');
    if (bar) bar.style.width = task.progress + '%';
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function sampleTasks() {
    var now = Date.now();
    function iso(ms) { return toLocalInputValue(new Date(now + ms)); }
    return [
      { id: uid(), title: '중간 과제: 무역계약 사례 분석 보고서', course: '국제무역론', type: '과제', due: iso(1.3 * E.DAY), estHours: 4, importance: 5, progress: 35, done: false },
      { id: uid(), title: '기말고사 1~3장 정리', course: '사회복지정책론', type: '시험', due: iso(4.2 * E.DAY), estHours: 6, importance: 5, progress: 10, done: false },
      { id: uid(), title: '팀 발표 슬라이드 합치기', course: '경영정보시스템', type: '팀플', due: iso(6.5 * E.DAY), estHours: 2.5, importance: 4, progress: 0, done: false },
      { id: uid(), title: '온라인 특강 4주차 듣기', course: '인간행동과사회환경', type: '강의', due: iso(8.4 * E.DAY), estHours: 1.5, importance: 2, progress: 0, done: false },
      { id: uid(), title: '장학금 신청 서류 확인하기', course: '장학', type: '기타', due: iso(-0.2 * E.DAY), estHours: 0.5, importance: 4, progress: 50, done: false }
    ];
  }

  function init() {
    // form
    $('taskForm').addEventListener('submit', onSubmit);
    $('cancelEdit').addEventListener('click', function () { fillForm(null); });
    $('fProg').addEventListener('input', function () { $('fProgOut').textContent = $('fProg').value + '%'; });
    $('fType').innerHTML = TYPES.map(function (t) { return '<option value="' + t + '">' + t + '</option>'; }).join('');

    // list
    $('taskList').addEventListener('click', onListClick);
    $('taskList').addEventListener('input', onListInput);
    $('taskList').addEventListener('change', onListInput);

    // capacity
    $('capacity').addEventListener('change', function () {
      var v = Number($('capacity').value);
      if (isNaN(v) || v <= 0) v = 3;
      state.settings.capacityPerDay = Math.min(16, Math.max(0.5, v));
      saveState(); render();
    });

    // tools
    $('btnIcs').addEventListener('click', function () {
      download('studydock.ics', E.buildIcs(state.tasks, new Date()), 'text/calendar;charset=utf-8');
      $('toast').textContent = 'ICS 캘린더 파일을 내보냈어요. 열면 권장 시작 시각에 알림이 설정됩니다.';
    });
    $('btnExport').addEventListener('click', function () {
      download('studydock-backup.json', JSON.stringify(state, null, 2), 'application/json;charset=utf-8');
      $('toast').textContent = 'JSON 백업을 내보냈어요.';
    });
    $('importFile').addEventListener('change', function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          if (data && Array.isArray(data.tasks)) {
            state = { tasks: data.tasks, settings: data.settings || state.settings };
            saveState(); render();
            $('toast').textContent = '백업을 불러왔어요 (' + data.tasks.length + '개).';
          } else {
            $('toast').textContent = '이 파일은 Study Dock 백업이 아니에요.';
          }
        } catch (err) {
          $('toast').textContent = 'JSON을 읽을 수 없어요.';
        }
      };
      reader.readAsText(file);
      ev.target.value = '';
    });
    $('btnSample').addEventListener('click', function () {
      if (state.tasks.length && !window.confirm('예시 화물 5개를 지금 목록에 추가할까요?')) return;
      state.tasks = state.tasks.concat(sampleTasks());
      saveState(); render();
      $('toast').textContent = '예시 화물 5개를 올렸어요.';
    });
    $('btnClear').addEventListener('click', function () {
      if (!window.confirm('모든 화물을 지울까요? 되돌릴 수 없어요.')) return;
      state.tasks = []; saveState(); render();
      $('toast').textContent = '모든 화물을 내렸어요.';
    });

    fillForm(null);
    render();
    $('year').textContent = new Date().getFullYear();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
