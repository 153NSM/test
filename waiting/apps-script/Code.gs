// 구글 스프레드시트를 저장소로 쓰는 대기 서버. Core.gs(= core.js 내용)와 함께 넣습니다.
var SHEETS = {
  programs: ['id', 'name', 'minutes', 'open', 'limit'],
  tickets: ['id', 'token', 'programId', 'day', 'number', 'size', 'name', 'status', 'clientId', 'createdAt', 'calledAt', 'closedAt']
};
var READ_ONLY = { board: 1, ticket: 1, list: 1 };

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    return json({ ok: true, data: handle(req.action, req.args) });
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: err.userMessage || '잠시 후 다시 시도해 주세요.' });
  }
}

function handle(action, args) {
  var ctx = {
    now: Date.now(),
    pin: PropertiesService.getScriptProperties().getProperty('STAFF_PIN'),
    random: function () { return Utilities.getUuid(); }
  };
  var cache = CacheService.getScriptCache();
  // 조회 요청은 캐시를 읽어 시트 접근을 줄입니다.
  if (READ_ONLY[action]) {
    var cached = cache.get('state');
    return WaitingCore.run(cached ? JSON.parse(cached) : load(), action, args, ctx);
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000); // 동시에 접수해도 번호가 겹치지 않게 합니다.
  try {
    var state = load();
    var result = WaitingCore.run(state, action, args, ctx);
    if (result.changed) {
      save(state);
      SpreadsheetApp.flush();
      var s = JSON.stringify({ programs: state.programs, tickets: state.tickets.filter(function (t) { return t.day === WaitingCore.day(ctx.now); }) });
      // 캐시 한도(100KB)를 넘으면 캐시를 지우고 시트를 직접 읽습니다.
      if (s.length < 30000) cache.put('state', s, 600); else cache.remove('state');
    }
    return result;
  } finally {
    lock.releaseLock();
  }
}

function sheet(name) {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sh = book.getSheetByName(name);
  if (!sh) {
    sh = book.insertSheet(name);
    sh.getRange(1, 1, sh.getMaxRows(), SHEETS[name].length).setNumberFormat('@'); // 모두 글자로 저장
    sh.appendRow(SHEETS[name]);
  }
  return sh;
}

function rows(name) {
  var values = sheet(name).getDataRange().getValues();
  var head = values.shift();
  return values.map(function (r) {
    var o = {};
    head.forEach(function (k, i) { o[k] = String(r[i]); });
    ['minutes', 'limit', 'number', 'size', 'createdAt', 'calledAt', 'closedAt'].forEach(function (k) {
      if (k in o) o[k] = Number(o[k]);
    });
    if ('open' in o) o.open = o.open === 'true';
    return o;
  });
}

function load() {
  var programs = rows('programs');
  return { programs: programs.length ? programs : WaitingCore.initialState().programs, tickets: rows('tickets') };
}

function save(state) {
  Object.keys(SHEETS).forEach(function (name) {
    var sh = sheet(name), keys = SHEETS[name], list = state[name];
    var need = list.length + 1 - sh.getMaxRows();
    if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 100);
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, keys.length).clearContent();
    if (!list.length) return;
    sh.getRange(2, 1, list.length, keys.length).setNumberFormat('@').setValues(list.map(function (o) {
      return keys.map(function (k) { return String(o[k]); });
    }));
  });
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
