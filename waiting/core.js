// 대기 규칙. 브라우저(연습 모드)와 Google Apps Script(Core.gs)가 같은 코드를 씁니다.
var WaitingCore = (function () {
  var ACTIVE = { waiting: 1, called: 1 };
  var MAX_SIZE = 10;

  function initialState() {
    return { programs: [{ id: 'p1', name: '과학 체험', minutes: 10, open: true, limit: 200 }], tickets: [] };
  }

  // 한국 시간 기준 날짜. 대기번호는 날마다 1번부터 시작합니다.
  function day(now) { return new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10); }

  function fail(msg) { var e = new Error(msg); e.userMessage = msg; throw e; }

  function int(v, min, max, fallback) {
    var n = Math.floor(Number(v));
    return isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }

  // 스프레드시트 수식으로 읽히지 않도록 앞의 = + - @ 를 없앱니다.
  function text(v, max) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^[=+\-@\s]+/, '').slice(0, max);
  }

  function program(state, id) {
    var p = state.programs.filter(function (x) { return x.id === id; })[0];
    if (!p) fail('없는 체험입니다.');
    return p;
  }

  function today(state, pid, now) {
    var d = day(now);
    return state.tickets.filter(function (t) { return t.programId === pid && t.day === d; });
  }

  function byStatus(list, status) {
    return list.filter(function (t) { return t.status === status; })
      .sort(function (a, b) { return a.number - b.number; });
  }

  function summary(state, p, now) {
    var list = today(state, p.id, now);
    var waiting = byStatus(list, 'waiting');
    return {
      id: p.id, name: p.name, minutes: p.minutes, open: p.open, limit: p.limit,
      waiting: waiting.length,
      called: byStatus(list, 'called').map(function (t) { return t.number; }),
      next: waiting.slice(0, 5).map(function (t) { return t.number; })
    };
  }

  function ticketView(state, t, now) {
    var p = program(state, t.programId);
    var ahead = byStatus(today(state, t.programId, now), 'waiting')
      .filter(function (x) { return x.number < t.number; }).length;
    return {
      id: t.id, programId: p.id, programName: p.name, number: t.number, size: t.size, name: t.name,
      status: t.day === day(now) ? t.status : 'expired',
      ahead: t.status === 'waiting' ? ahead : 0,
      estimate: t.status === 'waiting' ? (ahead + 1) * p.minutes : 0,
      calledAt: t.calledAt || 0
    };
  }

  // 관람객 요청. random 은 추측하기 어려운 문자열을 돌려주는 함수입니다.
  var publicActions = {
    board: function (state, a, now) {
      return { programs: state.programs.map(function (p) { return summary(state, p, now); }) };
    },
    register: function (state, a, now, random, staff) {
      var p = program(state, a.programId);
      var list = today(state, p.id, now);
      var clientId = text(a.clientId, 64);
      // 같은 휴대폰에서 두 번 누르면 새 번호를 주지 않고 기존 번호를 돌려줍니다.
      if (!staff && clientId) {
        var mine = list.filter(function (t) { return t.clientId === clientId && ACTIVE[t.status]; })[0];
        if (mine) return { ticket: ticketView(state, mine, now), token: mine.token, changed: false };
      }
      if (!staff && !p.open) fail('지금은 접수를 받지 않습니다.');
      if (byStatus(list, 'waiting').length >= p.limit) fail('대기 인원이 가득 찼습니다.');
      var number = list.reduce(function (m, t) { return Math.max(m, t.number); }, 0) + 1;
      var t = {
        id: random(), token: random(), programId: p.id, day: day(now), number: number,
        size: int(a.size, 1, MAX_SIZE, 1), name: text(a.name, 12), status: 'waiting',
        clientId: staff ? '' : clientId, createdAt: now, calledAt: 0, closedAt: 0
      };
      state.tickets.push(t);
      return { ticket: ticketView(state, t, now), token: t.token, changed: true };
    },
    ticket: function (state, a, now) {
      return { ticket: ticketView(state, own(state, a), now) };
    },
    cancel: function (state, a, now) {
      var t = own(state, a);
      if (ACTIVE[t.status]) { t.status = 'cancelled'; t.closedAt = now; }
      return { ticket: ticketView(state, t, now), changed: true };
    }
  };

  function own(state, a) {
    var t = state.tickets.filter(function (x) { return x.id === a.id; })[0];
    if (!t || t.token !== a.token) fail('접수 내역을 찾을 수 없습니다.');
    return t;
  }

  function find(state, id) {
    var t = state.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) fail('없는 접수입니다.');
    return t;
  }

  // 직원 요청 (비밀번호 확인 뒤에만 실행)
  var staffActions = {
    list: function (state, a, now) {
      return {
        programs: state.programs.map(function (p) {
          var s = summary(state, p, now);
          s.tickets = today(state, p.id, now).map(function (t) {
            return { id: t.id, number: t.number, size: t.size, name: t.name, status: t.status, calledAt: t.calledAt };
          }).sort(function (x, y) { return x.number - y.number; });
          return s;
        })
      };
    },
    callNext: function (state, a, now) {
      var t = byStatus(today(state, program(state, a.programId).id, now), 'waiting')[0];
      if (!t) fail('대기 중인 팀이 없습니다.');
      t.status = 'called'; t.calledAt = now;
      return { number: t.number, changed: true };
    },
    setStatus: function (state, a, now) {
      var t = find(state, a.id);
      if (['waiting', 'called', 'done', 'noshow', 'cancelled'].indexOf(a.status) < 0) fail('알 수 없는 상태입니다.');
      t.status = a.status;
      if (a.status === 'called') t.calledAt = now;
      t.closedAt = ACTIVE[a.status] ? 0 : now;
      return { changed: true };
    },
    walkIn: function (state, a, now, random) {
      return publicActions.register(state, a, now, random, true);
    },
    saveProgram: function (state, a) {
      var name = text(a.name, 30);
      if (!name) fail('체험 이름을 입력하세요.');
      var p;
      if (a.id) p = program(state, a.id);
      else {
        p = { id: 'p' + (state.programs.length + 1), open: true };
        state.programs.push(p);
      }
      p.name = name;
      p.minutes = int(a.minutes, 1, 240, 10);
      p.limit = int(a.limit, 1, 1000, 200);
      p.open = a.open !== false;
      return { changed: true };
    }
  };

  function run(state, action, args, ctx) {
    args = args || {};
    if (Object.prototype.hasOwnProperty.call(publicActions, action)) {
      return publicActions[action](state, args, ctx.now, ctx.random);
    }
    if (Object.prototype.hasOwnProperty.call(staffActions, action)) {
      if (!ctx.pin || args.pin !== ctx.pin) fail('직원 비밀번호가 맞지 않습니다.');
      return staffActions[action](state, args, ctx.now, ctx.random);
    }
    fail('알 수 없는 요청입니다.');
  }

  return { run: run, initialState: initialState, day: day };
})();
if (typeof module !== 'undefined') module.exports = WaitingCore;
