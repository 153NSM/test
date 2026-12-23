var DEMO = !API_URL;
var store = {
  get: function (k) { try { return JSON.parse(localStorage.getItem('waiting.' + k)); } catch (e) { return null; } },
  set: function (k, v) { try { localStorage.setItem('waiting.' + k, JSON.stringify(v)); } catch (e) {} }
};

function randomId() {
  var a = new Uint32Array(4);
  crypto.getRandomValues(a);
  return Array.prototype.join.call(a, '-');
}

async function api(action, args) {
  if (DEMO) {
    var state = store.get('demo') || WaitingCore.initialState();
    var result = WaitingCore.run(state, action, args, { now: Date.now(), pin: '0000', random: randomId });
    if (result.changed) store.set('demo', state);
    return result;
  }
  var res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 사전 요청(preflight) 없이 보냅니다.
    body: JSON.stringify({ action: action, args: args || {} })
  });
  var body = await res.json();
  if (!body.ok) { var e = new Error(body.error); e.userMessage = body.error; throw e; }
  return body.data;
}

function message(e) { return e.userMessage || '연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.'; }

// 요소 만들기. 사용자가 입력한 글자는 항상 textContent 로 넣습니다.
function el(tag, props) {
  var n = document.createElement(tag);
  Object.assign(n, props || {});
  for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) n.append(arguments[i]);
  return n;
}

// 화면이 보일 때만 주기적으로 새로 읽습니다.
function every(ms, fn) {
  var busy = false;
  async function tick() {
    if (busy || document.hidden) return;
    busy = true;
    try { await fn(); } finally { busy = false; }
  }
  setInterval(tick, ms);
  document.addEventListener('visibilitychange', tick);
  addEventListener('storage', tick);
  tick();
}

if (DEMO) document.body.prepend(el('div', { className: 'demo', textContent: '연습 모드 — 이 브라우저 안에서만 저장됩니다' }));
