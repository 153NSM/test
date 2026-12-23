const test = require('node:test');
const assert = require('node:assert');
const core = require('../core.js');

function setup() {
  const state = core.initialState();
  let n = 0;
  const ctx = { now: Date.parse('2027-01-10T01:00:00Z'), pin: 'secret', random: () => 'r' + ++n };
  const run = (action, args) => core.run(state, action, args, ctx);
  const join = (clientId) => run('register', { programId: 'p1', size: 2, clientId });
  return { state, ctx, run, join, staff: (a, args) => run(a, { pin: 'secret', ...args }) };
}

test('번호는 순서대로, 같은 휴대폰은 같은 번호', () => {
  const s = setup();
  assert.equal(s.join('a').ticket.number, 1);
  assert.equal(s.join('b').ticket.number, 2);
  assert.equal(s.join('a').ticket.number, 1);
  assert.equal(s.state.tickets.length, 2);
});

test('호출하면 앞 팀 수가 줄어든다', () => {
  const s = setup();
  const a = s.join('a'), b = s.join('b');
  assert.equal(s.run('ticket', { id: b.ticket.id, token: b.token }).ticket.ahead, 1);
  assert.equal(s.staff('callNext', { programId: 'p1' }).number, 1);
  assert.equal(s.run('ticket', { id: a.ticket.id, token: a.token }).ticket.status, 'called');
  assert.equal(s.run('ticket', { id: b.ticket.id, token: b.token }).ticket.ahead, 0);
});

test('직원 기능은 비밀번호가 필요하고, 남의 접수는 취소할 수 없다', () => {
  const s = setup();
  const a = s.join('a');
  assert.throws(() => s.run('callNext', { programId: 'p1', pin: 'x' }));
  assert.throws(() => s.run('list', {}));
  s.ctx.pin = null;
  assert.throws(() => s.run('list', { pin: null }));
  assert.throws(() => s.run('cancel', { id: a.ticket.id, token: 'x' }));
  assert.throws(() => s.run('toString', {}));
});

test('공개 현황에는 별명과 토큰이 없다', () => {
  const s = setup();
  s.run('register', { programId: 'p1', name: '비밀별명', clientId: 'a' });
  const board = JSON.stringify(s.run('board'));
  assert.ok(!board.includes('비밀별명') && !board.includes('r2'));
});

test('접수 중지·인원 제한, 현장 접수는 중지 중에도 가능', () => {
  const s = setup();
  s.staff('saveProgram', { id: 'p1', name: '체험', limit: 2, open: false });
  assert.throws(() => s.join('a'), /받지 않습니다/);
  s.staff('walkIn', { programId: 'p1' });
  s.staff('walkIn', { programId: 'p1' });
  assert.throws(() => s.staff('walkIn', { programId: 'p1' }), /가득/);
});

test('다음 날은 1번부터, 수식 입력은 무력화', () => {
  const s = setup();
  const a = s.run('register', { programId: 'p1', name: '=HYPERLINK(1)', clientId: 'a' });
  assert.equal(a.ticket.name, 'HYPERLINK(1)');
  s.ctx.now += 24 * 3600 * 1000;
  assert.equal(s.run('ticket', { id: a.ticket.id, token: a.token }).ticket.status, 'expired');
  assert.equal(s.join('a').ticket.number, 1);
});
