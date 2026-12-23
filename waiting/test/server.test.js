// Code.gs 를 가짜 구글 서비스 위에서 실행해, 시트 저장 후 다시 읽어도 유지되는지 확인합니다.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function sheet() {
  const data = [];
  return {
    data,
    appendRow: (r) => data.push([...r]),
    getMaxRows: () => 1000,
    insertRowsAfter() {},
    getLastRow: () => data.length,
    getDataRange: () => ({ getValues: () => data.map((r) => [...r]) }),
    getRange(row, col, n, w) {
      const range = {
        setNumberFormat: () => range,
        setValues: (v) => v.forEach((r, i) => { data[row - 1 + i] = [...r]; }),
        clearContent: () => data.splice(row - 1, n),
      };
      return range;
    },
  };
}

test('접수 → 호출 → 조회가 시트를 거쳐 동작', () => {
  const sheets = {}, cache = {};
  let n = 0;
  const g = {
    console,
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: (k) => sheets[k], insertSheet: (k) => (sheets[k] = sheet()) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'pw' }) },
    Utilities: { getUuid: () => 'id' + ++n },
    ContentService: { MimeType: {}, createTextOutput: (s) => ({ setMimeType: () => s }) },
  };
  vm.createContext(g);
  for (const f of ['core.js', 'apps-script/Code.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), g);
  const post = (action, args) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify({ action, args }) } }));

  const a = post('register', { programId: 'p1', size: 3, clientId: 'c' }).data;
  assert.equal(post('callNext', { programId: 'p1', pin: 'pw' }).data.number, 1);
  for (const k of Object.keys(cache)) delete cache[k]; // 캐시 없이 시트에서 읽기
  const t = post('ticket', { id: a.ticket.id, token: a.token }).data.ticket;
  assert.deepEqual([t.status, t.size, t.number], ['called', 3, 1]);
  assert.equal(post('register', { programId: 'p1', clientId: 'd' }).data.ticket.number, 2);
  assert.equal(post('list', { pin: 'no' }).ok, false);
});
