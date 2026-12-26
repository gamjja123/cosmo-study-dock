/*!
 * Study Dock — engine.js
 * Pure functions for the Study Dock semester-harbor planner.
 * No dependencies, no DOM. Runs in the browser (window.StudyDockEngine) and in CommonJS.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StudyDockEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HOUR = 3600 * 1000;
  var DAY = 24 * HOUR;

  function parseDate(value) {
    if (value instanceof Date) return new Date(value.getTime());
    if (typeof value === 'number') return new Date(value);
    return new Date(value);
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  /** Hours between now and the due date (negative when overdue). */
  function hoursLeft(due, now) {
    return (parseDate(due).getTime() - parseDate(now).getTime()) / HOUR;
  }

  /** Remaining effort after progress is taken into account. */
  function remainingHours(task) {
    var p = clamp(Number(task.progress) || 0, 0, 100);
    var est = Math.max(0, Number(task.estHours) || 0);
    return Math.max(0, est * (1 - p / 100));
  }

  /**
   * Priority score: importance (1-5) * 10 * urgency multiplier.
   * Urgency rises as the slack (time left minus remaining effort) shrinks.
   */
  function priorityScore(task, now) {
    if (task.done) return 0;
    var hrs = hoursLeft(task.due, now);
    var rem = remainingHours(task);
    var est = Math.max(rem, 0.25);
    var slack = hrs - est;
    var urgency;
    if (hrs <= 0) urgency = 3.0;
    else if (slack <= 0) urgency = 2.0;
    else if (slack <= 24) urgency = 1.5;
    else if (slack <= 72) urgency = 1.2;
    else urgency = 1.0;
    var importance = clamp(Number(task.importance) || 3, 1, 5);
    return Math.round(importance * 10 * urgency * 100) / 100;
  }

  /** The latest moment the student should start so they can still finish on time. */
  function latestStart(task) {
    var due = parseDate(task.due).getTime();
    var rem = remainingHours(task);
    return new Date(due - rem * HOUR);
  }

  function isOverdue(task, now) {
    return !task.done && hoursLeft(task.due, now) < 0;
  }

  /** Open tasks first, then by descending priority score, then by due date. */
  function sortTasks(tasks, now) {
    return tasks.slice().sort(function (a, b) {
      if (!!a.done !== !!b.done) return a.done ? 1 : -1;
      var d = priorityScore(b, now) - priorityScore(a, now);
      if (d !== 0) return d;
      return parseDate(a.due).getTime() - parseDate(b.due).getTime();
    });
  }

  /** Weekly (next 7 days) workload versus the student's available hours. */
  function computeLoad(tasks, now, capacityPerDay) {
    var capDay = Math.max(0.5, Number(capacityPerDay) || 3);
    var t0 = parseDate(now).getTime();
    var weekEnd = t0 + 7 * DAY;
    var load = 0;
    var overdue = 0;
    tasks.forEach(function (t) {
      if (t.done) return;
      var due = parseDate(t.due).getTime();
      var rem = remainingHours(t);
      if (due < t0) { overdue += rem; load += rem; return; }
      if (due <= weekEnd) load += rem;
    });
    var capacity = capDay * 7;
    var ratio = capacity > 0 ? load / capacity : 9;
    var status = 'ok';
    if (overdue > 0 || ratio > 1) status = 'over';
    else if (ratio > 0.8) status = 'tight';
    return {
      load: Math.round(load * 10) / 10,
      capacity: capacity,
      ratio: Math.round(ratio * 100) / 100,
      status: status,
      overdue: Math.round(overdue * 10) / 10
    };
  }

  /**
   * Pick today's "cargo": overdue tasks and tasks whose latest start is today are
   * always picked; the rest fill today's capacity in priority order.
   */
  function suggestToday(tasks, now, capacityPerDay) {
    var cap = Math.max(0.5, Number(capacityPerDay) || 3);
    var t0 = parseDate(now).getTime();
    var d = new Date(t0);
    var endOfDay = t0 + ((23 - d.getHours()) * HOUR) + ((59 - d.getMinutes()) * 60000);
    var candidates = sortTasks(tasks, now).filter(function (t) { return !t.done; });
    var picked = [];
    var rest = [];
    var used = 0;
    candidates.forEach(function (t) {
      var ls = latestStart(t).getTime();
      var rem = remainingHours(t);
      var mustStart = ls <= endOfDay || parseDate(t.due).getTime() <= endOfDay;
      if (mustStart || used + rem <= cap) {
        picked.push(t.id);
        used += rem;
      } else {
        rest.push(t.id);
      }
    });
    return { picked: picked, rest: rest, hoursPlanned: Math.round(used * 10) / 10 };
  }

  function validateTask(task) {
    var errors = [];
    if (!task.title || !String(task.title).trim()) errors.push('제목을 입력해 주세요.');
    if (!task.course || !String(task.course).trim()) errors.push('과목을 입력해 주세요.');
    if (!task.due || isNaN(parseDate(task.due).getTime())) errors.push('마감 일시를 올바르게 입력해 주세요.');
    var est = Number(task.estHours);
    if (isNaN(est) || est <= 0 || est > 200) errors.push('예상 소요 시간은 0.25~200시간 사이여야 합니다.');
    var imp = Number(task.importance);
    if (isNaN(imp) || imp < 1 || imp > 5) errors.push('중요도는 1~5 사이여야 합니다.');
    var prog = Number(task.progress);
    if (isNaN(prog) || prog < 0 || prog > 100) errors.push('진행률은 0~100 사이여야 합니다.');
    return errors;
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /** Floating local time (no Z) so calendar apps keep the student's wall-clock time. */
  function toIcsDate(date) {
    var d = parseDate(date);
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' +
      pad(d.getHours()) + pad(d.getMinutes()) + '00';
  }

  function escapeIcs(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  /** Build a .ics calendar: one event per open task, from latest start to due, with an alarm at start. */
  function buildIcs(tasks, now) {
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Study Dock//Cosmo Hacks 2026//KO', 'CALSCALE:GREGORIAN'];
    var stamp = toIcsDate(now || new Date());
    tasks.filter(function (t) { return !t.done; }).forEach(function (t) {
      var due = parseDate(t.due);
      var start = latestStart(t);
      var uid = (t.id || ('sd-' + hash(String(t.title) + t.due))) + '@studydock';
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + uid);
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART:' + toIcsDate(start));
      lines.push('DTEND:' + toIcsDate(due));
      lines.push('SUMMARY:' + escapeIcs('[Study Dock] ' + t.course + ' — ' + t.title));
      lines.push('DESCRIPTION:' + escapeIcs('유형: ' + (t.type || '기타') + ' / 예상 ' + t.estHours + '시간 / 중요도 ' + t.importance));
      lines.push('BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:지금 시작하면 마감 전에 끝낼 수 있어요', 'END:VALARM');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function formatHours(h) {
    var sign = h < 0 ? '-' : '';
    var a = Math.abs(h);
    if (a >= 48) return sign + Math.round(a / 24) + '일';
    if (a >= 1) return sign + (Math.round(a * 10) / 10) + '시간';
    return sign + Math.round(a * 60) + '분';
  }

  /** "D-3" style label; negative means overdue by that many days. */
  function dLabel(due, now) {
    var hrs = hoursLeft(due, now);
    if (hrs <= 0) return '마감 지남';
    if (hrs < 24) return '오늘·내일 (' + Math.max(1, Math.round(hrs)) + '시간 남음)';
    return 'D-' + Math.floor(hrs / 24);
  }

  return {
    HOUR: HOUR,
    DAY: DAY,
    parseDate: parseDate,
    hoursLeft: hoursLeft,
    remainingHours: remainingHours,
    priorityScore: priorityScore,
    latestStart: latestStart,
    isOverdue: isOverdue,
    sortTasks: sortTasks,
    computeLoad: computeLoad,
    suggestToday: suggestToday,
    validateTask: validateTask,
    toIcsDate: toIcsDate,
    buildIcs: buildIcs,
    formatHours: formatHours,
    dLabel: dLabel
  };
});
