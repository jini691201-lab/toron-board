(function () {
  var KEY = "toron_board_v1";
  var SAVED_KEY = "toron_saved_v1";

  // 토론 수업 흐름 (제안). 단계는 건너뛰어도 된다.
  var PREP = "준비(논제·근거)"; // 선생님이 논제와 찬반 근거를 미리 입력하는 단계
  var STAGES = [PREP, "토론 전 입장", "입론", "반론", "반박", "재반박", "최종 발언", "토론 후 입장", "정리"];
  var SPEECH = ["입론", "반론", "반박", "재반박", "최종 발언"];
  // 선택 단계: "반박·재반박 단계 넣기"를 끄면 단계 표시줄과 이동에서 빠진다.
  var OPTIONAL = ["반박", "재반박"];
  // 반박·재반박을 넣기 전의 단계 목록. 그때 저장한 단계 번호를 읽을 때만 쓴다.
  var OLD_STAGES = ["논제 확인", "토론 전 입장", "입론", "반론", "최종 발언", "토론 후 입장", "정리"];
  var POLL_ROWS = [["pro", "찬성"], ["con", "반대"], ["und", "아직 정하지 못함"]];

  function emptyPoll() {
    return { pre: { pro: 0, con: 0, und: 0 }, post: { pro: 0, con: 0, und: 0 } };
  }
  function freshState() {
    return { topic: "", cards: [], nextId: 1, stage: 0, poll: emptyPoll(), useRebut: true, notes: {}, turn: "", timerSec: 120 };
  }
  var state = freshState();

  function $(id) { return document.getElementById(id); }

  // 저장된 값(이전 모양 포함)을 지금 모양으로 맞춘다.
  function normalize(d) {
    var s = freshState();
    if (!d || !Array.isArray(d.cards)) return s;
    s.topic = d.topic || "";
    s.cards = d.cards.map(function (c) {
      c.used = c.used === true; // 옛 저장본에는 사용함 표시가 없다.
      return c;
    });
    s.nextId = d.nextId || d.cards.length + 1;
    // 단계별 현장 메모(한 줄). 옛 저장본에는 없다.
    if (d.notes && typeof d.notes === "object") {
      SPEECH.forEach(function (n) {
        if (typeof d.notes[n] === "string") s.notes[n] = d.notes[n].slice(0, 120);
      });
    }
    // 단계는 이름으로 저장한다. 이름이 없는 옛 저장본은 옛 번호를 이름으로 바꿔 읽는다.
    var nm = d.stageName || (typeof d.stage === "number" ? OLD_STAGES[d.stage] : "");
    if (nm === "논제 확인") nm = PREP; // 단계 이름이 바뀌기 전의 저장본
    var si = STAGES.indexOf(nm);
    if (si >= 0) s.stage = si;
    s.useRebut = d.useRebut !== false;
    s.turn = d.turn === "pro" || d.turn === "con" ? d.turn : "";
    var ts = Math.floor(Number(d.timerSec));
    s.timerSec = isFinite(ts) && ts >= 1 && ts <= 5999 ? ts : 120;
    // 반박·재반박을 뺀 토론이 그 단계에 멈춰 있으면 반론 단계로 옮긴다.
    if (!s.useRebut && OPTIONAL.indexOf(STAGES[s.stage]) !== -1) s.stage = STAGES.indexOf("반론");
    if (d.poll && d.poll.pre && d.poll.post) {
      ["pre", "post"].forEach(function (ph) {
        POLL_ROWS.forEach(function (r) {
          var n = Math.floor(Number(d.poll[ph][r[0]]));
          s.poll[ph][r[0]] = isFinite(n) && n > 0 ? n : 0;
        });
      });
    }
    return s;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) state = normalize(JSON.parse(raw));
    } catch (e) {}
  }
  function save() {
    state.stageName = STAGES[state.stage];
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  // ---- 카드 ----
  function stageRank(c) { return SPEECH.indexOf(c.stage); }
  // 칸에 놓을 카드: 입론, 반론, 최종 발언 순서로, 같은 단계에서는 넣은 순서로.
  function cardsOf(side) {
    return state.cards.filter(function (c) { return c.side === side; })
      .sort(function (a, b) { return stageRank(a) - stageRank(b) || a.id - b.id; });
  }
  function stageTag(c) {
    if (!c.stage) return null;
    var t = document.createElement("span");
    t.className = "stag";
    t.textContent = c.stage;
    return t;
  }

  function renderSide(side) {
    var box = $("list-" + side);
    box.innerHTML = "";
    var curName = STAGES[state.stage];
    var inSpeech = SPEECH.indexOf(curName) !== -1;
    var inPrep = curName === PREP;
    var list = cardsOf(side);
    // 발언 단계에서는 지금 단계에 쓰기로 한 근거를 위로 올린다.
    if (inSpeech) {
      list = list.filter(function (c) { return c.stage === curName; })
        .concat(list.filter(function (c) { return c.stage !== curName; }));
    }
    $("count-" + side).textContent = list.length + "장";
    if (list.length === 0) {
      var p = document.createElement("p");
      p.className = "empty";
      p.textContent = "아직 카드가 없습니다.";
      box.appendChild(p);
      return;
    }
    list.forEach(function (c) {
      var item = document.createElement("div");
      item.className = "item" + (c.used ? " used" : "") +
        (inSpeech ? (c.stage === curName ? " now" : " dim") : "");
      var left = document.createElement("div");
      if (c.used) {
        var ut = document.createElement("span");
        ut.className = "usedtag";
        ut.textContent = "✓ 사용";
        left.appendChild(ut);
      }
      if (c.mark) {
        var m = document.createElement("span");
        m.className = "mark";
        m.textContent = c.mark;
        left.appendChild(m);
      }
      var tag = stageTag(c);
      if (tag) left.appendChild(tag);
      var r = document.createElement("span");
      r.className = "reason";
      r.textContent = c.reason;
      left.appendChild(r);
      item.appendChild(left);
      if (inPrep) {
        // 지우기는 준비 단계에서만 한다. 토론 중 실수로 지우지 않게 한다.
        var del = document.createElement("button");
        del.type = "button";
        del.textContent = "지우기";
        del.addEventListener("click", function () {
          if (!confirm("이 근거를 지웁니다. 되돌릴 수 없습니다.\n\n" + c.reason + "\n\n지울까요?")) return;
          state.cards = state.cards.filter(function (x) { return x.id !== c.id; });
          save(); render();
        });
        item.appendChild(del);
      } else if (inSpeech) {
        var use = document.createElement("button");
        use.type = "button";
        use.className = "usebtn";
        use.textContent = c.used ? "사용 취소" : "사용함";
        use.addEventListener("click", function () {
          c.used = !c.used;
          save(); render();
        });
        item.appendChild(use);
      }
      box.appendChild(item);
    });
  }

  // "1 모둠"과 "1모둠"이 따로 묶이지 않게 표시의 공백을 없앤다.
  function cleanMark(s) { return s.replace(/\s+/g, ""); }

  // 근거 칸에 여러 줄을 붙여 넣으면 한 줄에 카드 하나씩 만든다. 앞의 번호·글머리 기호는 지운다.
  function reasonLines(text) {
    return text.split(/\r?\n/).map(function (l) {
      return l.replace(/^\s*(?:[-•·*]|\d+[.)])\s*/, "").trim().slice(0, 120);
    }).filter(function (l) { return l; });
  }

  function addCard(e) {
    e.preventDefault();
    var lines = reasonLines($("in-reason").value);
    var mark = cleanMark($("in-mark").value);
    var side = document.querySelector("input[name=side]:checked").value;
    var stage = $("in-stage").value;
    var msg = $("form-msg");
    if (lines.length === 0) { msg.textContent = "근거를 쓰세요."; return; }
    lines.forEach(function (reason) {
      state.cards.push({ id: state.nextId++, side: side, stage: stage, mark: mark, reason: reason, used: false });
    });
    msg.textContent = lines.length > 1 ? lines.length + "장을 추가했습니다." : "";
    save();
    $("in-reason").value = "";
    $("in-mark").value = "";
    $("in-reason").focus();
    render();
  }

  // ---- 토론 단계 ----
  function setStage(i) {
    if (i < 0 || i >= STAGES.length) return;
    state.stage = i;
    stopTimer();
    timer.left = timer.total; // 다음 발언은 고른 시간부터 새로 시작한다.
    state.turn = "";          // 발언 팀은 단계가 바뀌면 다시 고른다.
    save();
    render();
  }

  // 지금 보이는 단계의 번호(STAGES 안의 자리) 목록
  function visibleIdx() {
    var out = [];
    STAGES.forEach(function (name, i) {
      if (state.useRebut || OPTIONAL.indexOf(name) === -1) out.push(i);
    });
    return out;
  }

  function stepStage(dir) {
    var vis = visibleIdx();
    var q = vis.indexOf(state.stage) + dir;
    if (q < 0 || q >= vis.length) return;
    setStage(vis[q]);
  }

  function renderStageBar() {
    var bar = $("stage-bar");
    bar.innerHTML = "";
    var vis = visibleIdx();
    var pos = vis.indexOf(state.stage);
    vis.forEach(function (i, order) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "stage" + (i === state.stage ? " on" : order < pos ? " done" : "");
      b.textContent = (order + 1) + ". " + STAGES[i] + (OPTIONAL.indexOf(STAGES[i]) !== -1 ? " (선택)" : "");
      b.addEventListener("click", function () { setStage(i); });
      bar.appendChild(b);
    });
    $("btn-prev").disabled = pos <= 0;
    $("btn-next").disabled = pos >= vis.length - 1;
    $("opt-rebut").checked = state.useRebut;
    // 발언 단계 선택칸에서도 뺀 단계는 고를 수 없게 한다.
    var opts = $("in-stage").options;
    for (var k = 0; k < opts.length; k++) {
      var off = !state.useRebut && OPTIONAL.indexOf(opts[k].value) !== -1;
      opts[k].hidden = off;
      opts[k].disabled = off;
    }
    if ($("in-stage").selectedOptions[0] && $("in-stage").selectedOptions[0].disabled) $("in-stage").value = "최종 발언";
  }

  function toggleRebut() {
    state.useRebut = $("opt-rebut").checked;
    // 뺐는데 지금 반박·재반박 단계에 있으면 반론 단계로 옮긴다.
    if (!state.useRebut && OPTIONAL.indexOf(STAGES[state.stage]) !== -1) {
      state.stage = STAGES.indexOf("반론");
      stopTimer();
      timer.left = timer.total;
    }
    save();
    render();
  }

  // ---- 토론 전·후 입장 인원 ----
  function pollPhase() {
    var n = STAGES[state.stage];
    return n === "토론 전 입장" ? "pre" : n === "토론 후 입장" ? "post" : null;
  }
  function sumPoll(ph) {
    return state.poll[ph].pro + state.poll[ph].con + state.poll[ph].und;
  }
  function hasPoll() {
    return sumPoll("pre") + sumPoll("post") > 0;
  }
  function changePoll(ph, key, delta) {
    var v = state.poll[ph][key] + delta;
    state.poll[ph][key] = v < 0 ? 0 : v;
    save();
    renderPoll();
  }

  function renderPoll() {
    var ph = pollPhase();
    var panel = $("panel-poll");
    panel.hidden = !ph;
    if (!ph) return;
    $("poll-title").textContent = ph === "pre" ? "토론 전 입장은?" : "토론 후 입장은?";
    var body = $("poll-body");
    body.innerHTML = "";
    POLL_ROWS.forEach(function (r) {
      var row = document.createElement("div");
      row.className = "poll-row";
      var lab = document.createElement("span");
      lab.className = "pl";
      lab.textContent = r[1];
      var minus = document.createElement("button");
      minus.type = "button";
      minus.textContent = "−";
      minus.addEventListener("click", function () { changePoll(ph, r[0], -1); });
      var num = document.createElement("span");
      num.className = "pn";
      num.textContent = state.poll[ph][r[0]];
      var plus = document.createElement("button");
      plus.type = "button";
      plus.className = "plus";
      plus.textContent = "+";
      plus.addEventListener("click", function () { changePoll(ph, r[0], 1); });
      row.appendChild(lab); row.appendChild(minus); row.appendChild(num); row.appendChild(plus);
      body.appendChild(row);
    });
    $("poll-total").textContent = "응답 " + sumPoll(ph) + "명";
  }

  // 토론 전·후 비교표. 인원 수의 차이만 보여 준다. 누가 바꿨는지는 알 수 없다.
  function compareNode() {
    var wrap = document.createElement("div");
    var tbl = document.createElement("table");
    tbl.className = "cmp";
    var head = document.createElement("tr");
    ["입장", "토론 전", "토론 후", "차이"].forEach(function (h) {
      var th = document.createElement("th");
      th.textContent = h;
      head.appendChild(th);
    });
    tbl.appendChild(head);
    POLL_ROWS.forEach(function (r) {
      var tr = document.createElement("tr");
      var pre = state.poll.pre[r[0]], post = state.poll.post[r[0]];
      var diff = post - pre;
      [r[1], pre, post, diff > 0 ? "+" + diff : diff < 0 ? "−" + (-diff) : "0"].forEach(function (v, i) {
        var td = document.createElement("td");
        if (i === 0) td.className = "lab";
        td.textContent = v;
        tr.appendChild(td);
      });
      tbl.appendChild(tr);
    });
    var tot = document.createElement("tr");
    ["응답 합계", sumPoll("pre"), sumPoll("post"), ""].forEach(function (v, i) {
      var td = document.createElement("td");
      if (i === 0) td.className = "lab";
      td.textContent = v;
      tot.appendChild(td);
    });
    tbl.appendChild(tot);
    wrap.appendChild(tbl);
    var note = document.createElement("p");
    note.className = "small";
    note.textContent = "인원 수의 차이이며, 누가 입장을 바꿨는지는 알 수 없습니다." +
      (sumPoll("pre") !== sumPoll("post") ? " 토론 전·후 응답 인원이 달라 그대로 견주기 어렵습니다." : "");
    wrap.appendChild(note);
    return wrap;
  }

  // ---- 정리 단계: 한눈에 보기 ----
  function cardLine(c, showMark, showStage) {
    var p = document.createElement("p");
    p.className = "ov-line" + (c.used ? " used" : "");
    if (c.used) {
      var u = document.createElement("small");
      u.className = "usedtag";
      u.textContent = "✓ 사용";
      p.appendChild(u);
    }
    if (showMark && c.mark) {
      var m = document.createElement("small");
      m.textContent = c.mark;
      p.appendChild(m);
    }
    if (showStage) {
      var t = stageTag(c);
      if (t) p.appendChild(t);
    }
    p.appendChild(document.createTextNode(c.reason));
    return p;
  }

  function fillCell(td, list, showMark, showStage) {
    if (list.length === 0) {
      var s = document.createElement("span");
      s.className = "ov-none";
      s.textContent = "—";
      td.appendChild(s);
      return;
    }
    list.forEach(function (c) { td.appendChild(cardLine(c, showMark, showStage)); });
  }

  // rows: [{ key, pro: [카드], con: [카드] }]
  function ovTable(firstHead, rows, showMark, showStage) {
    var tbl = document.createElement("table");
    tbl.className = "ov-table";
    var hr = document.createElement("tr");
    [[firstHead, "k"], ["찬성", "pro"], ["반대", "con"]].forEach(function (h) {
      var th = document.createElement("th");
      th.textContent = h[0];
      th.className = h[1];
      hr.appendChild(th);
    });
    // thead에 두면 표가 쪽을 넘어갈 때 머리 줄이 다음 쪽에 다시 나온다.
    var thead = document.createElement("thead");
    thead.appendChild(hr);
    tbl.appendChild(thead);
    rows.forEach(function (r) {
      var tr = document.createElement("tr");
      var k = document.createElement("td");
      k.className = "k";
      k.textContent = r.key;
      var a = document.createElement("td");
      fillCell(a, r.pro, showMark, showStage);
      var b = document.createElement("td");
      fillCell(b, r.con, showMark, showStage);
      tr.appendChild(k); tr.appendChild(a); tr.appendChild(b);
      tbl.appendChild(tr);
    });
    return tbl;
  }

  function ovSection(title, node) {
    var sec = document.createElement("div");
    sec.className = "ov-sec";
    var h = document.createElement("h3");
    h.textContent = title;
    sec.appendChild(h);
    sec.appendChild(node);
    return sec;
  }

  // 적어 둔 현장 메모를 "단계: 내용" 줄로 돌려준다.
  function noteLines() {
    var out = [];
    SPEECH.forEach(function (n) {
      var t = (state.notes[n] || "").trim();
      if (t) out.push(n + ": " + t);
    });
    return out;
  }

  function overviewHasContent() {
    return state.cards.length > 0 || hasPoll();
  }

  function renderOverview() {
    var on = STAGES[state.stage] === "정리";
    $("panel-overview").hidden = !on;
    $("board-main").hidden = on;
    $("total").hidden = on;
    if (!on) return;

    var body = $("overview-body");
    body.innerHTML = "";
    var pros = cardsOf("pro"), cons = cardsOf("con");

    var topic = document.createElement("h3");
    topic.className = "ov-topic";
    topic.textContent = "논제: " + (state.topic.trim() || "(주제 없음)");
    body.appendChild(topic);

    // 숫자로 본 한눈 요약
    var marks = [];
    state.cards.forEach(function (c) { if (c.mark && marks.indexOf(c.mark) === -1) marks.push(c.mark); });
    var chips = document.createElement("div");
    chips.className = "ov-chips";
    var usedN = function (list) { return list.filter(function (c) { return c.used; }).length; };
    // 둘째 칸은 "사용" 부분이며, PDF 옵션을 끄면 이 부분만 뺀다.
    [["pro", "찬성 근거 " + pros.length + "장", " 중 " + usedN(pros) + "장 사용"],
     ["con", "반대 근거 " + cons.length + "장", " 중 " + usedN(cons) + "장 사용"],
     ["", "표시(모둠) " + marks.length + "개", ""]].forEach(function (x) {
      var ch = document.createElement("span");
      ch.className = "chip " + x[0];
      ch.appendChild(document.createTextNode(x[1]));
      if (x[2]) {
        var up = document.createElement("span");
        up.className = "usedpart";
        up.textContent = x[2];
        ch.appendChild(up);
      }
      chips.appendChild(ch);
    });
    body.appendChild(chips);

    // 토론 전·후 입장
    if (hasPoll()) {
      body.appendChild(ovSection("토론 전·후 입장 인원", compareNode()));
    } else {
      var np = document.createElement("p");
      np.className = "ov-none";
      np.textContent = "토론 전·후 입장 인원을 입력하지 않았습니다.";
      body.appendChild(ovSection("토론 전·후 입장 인원", np));
    }

    // 발언 단계별 찬반 근거
    var rows = [];
    SPEECH.forEach(function (name) {
      var optional = OPTIONAL.indexOf(name) !== -1;
      var p = pros.filter(function (c) { return c.stage === name; });
      var q = cons.filter(function (c) { return c.stage === name; });
      if (p.length + q.length > 0 || state.useRebut || !optional) rows.push({ key: name, pro: p, con: q });
    });
    var noStagePro = pros.filter(function (c) { return SPEECH.indexOf(c.stage) === -1; });
    var noStageCon = cons.filter(function (c) { return SPEECH.indexOf(c.stage) === -1; });
    if (noStagePro.length + noStageCon.length > 0) rows.push({ key: "단계 없음", pro: noStagePro, con: noStageCon });
    var stageSec = ovSection("발언 단계별 찬반 근거", ovTable("발언 단계", rows, true, false));
    var legend = document.createElement("p");
    legend.className = "small usedpart";
    legend.textContent = "✓ 사용 = 토론에서 실제로 말한 근거";
    stageSec.insertBefore(legend, stageSec.children[1]);
    body.appendChild(stageSec);

    // 현장 메모
    var memos = noteLines();
    if (memos.length > 0) {
      var ml = document.createElement("div");
      memos.forEach(function (m) {
        var mp = document.createElement("p");
        mp.className = "ov-line";
        mp.textContent = m;
        ml.appendChild(mp);
      });
      var memoSec = ovSection("현장 메모", ml);
      memoSec.className += " ov-memo";
      body.appendChild(memoSec);
    }

    // 표시(모둠)별 근거
    if (marks.length > 0) {
      var mrows = marks.map(function (m) {
        return { key: m, pro: pros.filter(function (c) { return c.mark === m; }), con: cons.filter(function (c) { return c.mark === m; }) };
      });
      var nmP = pros.filter(function (c) { return !c.mark; }), nmC = cons.filter(function (c) { return !c.mark; });
      if (nmP.length + nmC.length > 0) mrows.push({ key: "표시 없음", pro: nmP, con: nmC });
      var groupSec = ovSection("표시(모둠)별 근거", ovTable("표시(모둠)", mrows, false, true));
      groupSec.className += " ov-bymark";
      body.appendChild(groupSec);
    } else {
      var nm = document.createElement("p");
      nm.className = "ov-none";
      nm.textContent = "카드에 표시(번호·모둠)를 적으면 모둠별로 볼 수 있습니다.";
      var groupNone = ovSection("표시(모둠)별 근거", nm);
      groupNone.className += " ov-bymark";
      body.appendChild(groupNone);
    }

    // 학생이 쓰는 칸 (PDF에만 나온다)
    body.appendChild(writeBlock());
  }

  // 학생이 PDF를 받아 직접 쓰는 칸. 인쇄할 때만 나오고 화면에는 보이지 않는다.
  function writeLines(n) {
    var box = document.createElement("div");
    for (var i = 0; i < n; i++) {
      var l = document.createElement("div");
      l.className = "wline";
      box.appendChild(l);
    }
    return box;
  }
  function writeBlock() {
    var sec = document.createElement("div");
    sec.className = "ov-sec ov-write print-only";
    var h = document.createElement("h3");
    h.textContent = "나의 생각 쓰기";
    sec.appendChild(h);

    var q1 = document.createElement("p");
    q1.className = "wq";
    q1.textContent = "1. 오늘 토론에서 가장 설득력 있었던 근거와 그 이유를 써 봅시다.";
    sec.appendChild(q1);
    sec.appendChild(writeLines(4));

    var q2 = document.createElement("p");
    q2.className = "wq";
    q2.textContent = "2. 토론 후 나의 입장은 무엇인가요?";
    sec.appendChild(q2);
    var ch = document.createElement("p");
    ch.className = "wchoice";
    ch.textContent = "□ 찬성        □ 반대        □ 아직 정하지 못함";
    sec.appendChild(ch);
    var q3 = document.createElement("p");
    q3.className = "wq";
    q3.textContent = "그렇게 생각한 까닭을 써 봅시다.";
    sec.appendChild(q3);
    sec.appendChild(writeLines(3));
    return sec;
  }

  // 한눈에 보기 PDF 저장: 정리 단계의 한눈에 보기만 인쇄한다.
  function saveOverviewPdf() {
    var msg = $("ov-msg");
    if (!overviewHasContent()) { msg.textContent = "근거와 입장 인원이 없어 PDF로 저장할 내용이 없습니다."; return; }
    msg.textContent = "";
    var day = nowText().slice(0, 10);
    $("ov-date").textContent = "토론일: " + day;
    var oldTitle = document.title;
    var t = (state.topic.trim() || "토론").replace(/[\\\/:*?"<>|]/g, " ").slice(0, 40);
    document.title = "토론한눈에보기_" + t + "_" + day;
    document.body.classList.add("print-overview");
    // 옵션 상자가 꺼져 있으면 해당 부분을 인쇄에서 뺀다(학생용이 기본).
    var cls = [];
    if (!$("opt-pdf-used").checked) cls.push("pdf-no-used");
    if (!$("opt-pdf-group").checked) cls.push("pdf-no-group");
    cls.forEach(function (c) { document.body.classList.add(c); });
    function restore() {
      document.title = oldTitle;
      document.body.classList.remove("print-overview", "pdf-no-used", "pdf-no-group");
      window.removeEventListener("afterprint", restore);
    }
    window.addEventListener("afterprint", restore);
    window.print();
  }

  // ---- 발언 타이머 ----
  var timer = { total: 120, left: 120, id: null, endAt: 0 };

  function fmt(s) {
    var m = Math.floor(s / 60), r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }
  function drawTimer() {
    var el = $("timer-display");
    el.textContent = timer.left <= 0 ? "시간 끝" : fmt(timer.left);
    el.className = "timer-display" + (timer.left <= 0 ? " end" : timer.id && timer.left <= 10 ? " low" : timer.id && timer.left <= 30 ? " mid" : "");
    $("btn-timer-go").textContent = timer.id ? "멈춤" : timer.left <= 0 ? "다시" : "시작";
  }
  function stopTimer() {
    if (timer.id) { clearInterval(timer.id); timer.id = null; }
  }
  // 시간이 끝나면 짧은 소리를 세 번 낸다. 소리 파일 없이 브라우저가 직접 만든다.
  function beep() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ac = new AC();
      [0, 0.35, 0.7].forEach(function (t) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = 880;
        g.gain.value = 0.2;
        o.connect(g); g.connect(ac.destination);
        o.start(ac.currentTime + t);
        o.stop(ac.currentTime + t + 0.2);
      });
    } catch (e) {}
  }

  // 발언 팀: 지금 누가 말하는지 보드에서 한눈에 보이게 한다. 선생님이 직접 고른다.
  var TEAM = { pro: "찬성", con: "반대" };
  function setTurn(t) {
    state.turn = t;
    stopTimer();
    timer.left = timer.total;
    save();
    render();
  }

  function toggleTimer() {
    if (timer.id) { stopTimer(); drawTimer(); return; }
    if (timer.left <= 0) timer.left = timer.total;
    timer.endAt = Date.now() + timer.left * 1000;
    timer.id = setInterval(function () {
      timer.left = Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000));
      if (timer.left <= 0) { stopTimer(); if ($("timer-sound").checked) beep(); }
      drawTimer();
    }, 250);
    drawTimer();
  }
  function setTimer(sec) {
    stopTimer();
    timer.total = sec;
    timer.left = sec;
    state.timerSec = sec; // 고른 발언 시간은 저장해 둔다.
    save();
    syncTimerInputs();
    drawTimer();
  }

  // 분·초 입력칸에 지금 발언 시간을 보인다.
  function syncTimerInputs() {
    $("timer-min").value = Math.floor(timer.total / 60);
    $("timer-sec").value = timer.total % 60;
  }

  // 분·초를 직접 입력해 발언 시간을 정한다.
  function applyCustomTime() {
    var m = Math.floor(Number($("timer-min").value) || 0);
    var s = Math.floor(Number($("timer-sec").value) || 0);
    var msg = $("timer-msg");
    var total = m * 60 + s;
    if (m < 0 || s < 0 || s > 59 || total < 1 || total > 5999) {
      msg.textContent = "분은 0 이상, 초는 0~59로 넣고, 합쳐서 1초 이상 99분 이하로 정하세요.";
      return;
    }
    msg.textContent = "";
    setTimer(total);
  }
  function resetTimer() { setTimer(timer.total); }

  function renderTimer() {
    var name = STAGES[state.stage];
    var on = SPEECH.indexOf(name) !== -1;
    $("panel-timer").hidden = !on;
    if (on) $("timer-title").textContent = name + " 시간" + (state.turn ? " · " + TEAM[state.turn] + " 발언" : "");
    var tb = document.querySelectorAll("#panel-timer button[data-turn]");
    for (var k = 0; k < tb.length; k++) tb[k].classList.toggle("on", tb[k].getAttribute("data-turn") === state.turn);
    // 보드에서 말하는 팀의 칸은 테두리로 강조하고, 기다리는 팀 칸은 흐리게 한다.
    ["pro", "con"].forEach(function (s) {
      var col = document.querySelector("#board-main .col." + s);
      col.classList.toggle("speaking", on && state.turn === s);
      col.classList.toggle("waiting", on && !!state.turn && state.turn !== s);
    });
    drawTimer();
  }

  // 표시 칸의 선택 목록: 1~6모둠과 이미 쓴 표시. 같은 표기로 모이게 한다.
  function renderMarkList() {
    var dl = $("mark-list");
    var names = [];
    for (var i = 1; i <= 6; i++) names.push(i + "모둠");
    state.cards.forEach(function (c) { if (c.mark && names.indexOf(c.mark) === -1) names.push(c.mark); });
    dl.innerHTML = "";
    names.forEach(function (n) {
      var o = document.createElement("option");
      o.value = n;
      dl.appendChild(o);
    });
  }

  // ---- 현장 메모: 발언 단계마다 한 줄 ----
  function renderNote() {
    var name = STAGES[state.stage];
    var on = SPEECH.indexOf(name) !== -1;
    $("panel-note").hidden = !on;
    if (!on) return;
    $("note-title").textContent = name + " 현장 메모 (준비하지 못한 내용, 한 줄)";
    $("note-input").value = state.notes[name] || "";
  }

  // ---- 보드 화면 ----
  function render() {
    renderStageBar();
    renderPoll();
    renderTimer();
    renderOverview();
    renderNote();
    renderMarkList();
    // 카드 입력은 준비 단계에서만 보인다. 토론 중에는 입력 대신 사용함 표시와 현장 메모를 쓴다.
    $("add-form").hidden = STAGES[state.stage] !== PREP;
    renderSide("pro");
    renderSide("con");
    $("total").textContent = "전체 " + state.cards.length + "장";
  }

  function clearBoard() {
    if (state.cards.length === 0 && !state.topic && !hasPoll() && state.stage === 0) return;
    if (!confirm("주제, 카드 " + state.cards.length + "장, 입장 인원, 진행 단계를 모두 지웁니다. 되돌릴 수 없습니다. 계속할까요?")) return;
    stopTimer();
    var keepRebut = state.useRebut, keepSec = state.timerSec;
    state = freshState(); // 현장 메모도 함께 비워진다.
    state.useRebut = keepRebut;
    state.timerSec = keepSec; // 발언 시간은 수업마다 같으므로 남긴다.
    $("topic").value = "";
    save(); render();
  }

  // ---- 근거 모아 보기 (정리 화면, 복사, PDF) ----
  function buildText() {
    var lines = ["토론 주제: " + (state.topic.trim() || "(주제 없음)"), ""];
    if (hasPoll()) {
      lines.push("토론 전·후 입장 인원");
      POLL_ROWS.forEach(function (r) {
        var pre = state.poll.pre[r[0]], post = state.poll.post[r[0]], diff = post - pre;
        lines.push(r[1] + ": 토론 전 " + pre + "명 → 토론 후 " + post + "명 (" + (diff > 0 ? "+" + diff : diff < 0 ? "−" + (-diff) : "0") + ")");
      });
      lines.push("");
    }
    [["pro", "찬성"], ["con", "반대"]].forEach(function (s, k) {
      var list = cardsOf(s[0]);
      lines.push(s[1] + " (" + list.length + "장)");
      if (list.length === 0) lines.push("근거가 없습니다.");
      list.forEach(function (c, i) {
        lines.push((i + 1) + ". " + (c.used ? "✓ " : "") + (c.stage ? "[" + c.stage + "] " : "") + c.reason + (c.mark ? " (" + c.mark + ")" : ""));
      });
      if (k === 0) lines.push("");
    });
    lines.push("(✓ = 토론에서 사용한 근거)");
    var memos = noteLines();
    if (memos.length > 0) {
      lines.push("", "현장 메모");
      memos.forEach(function (m) { lines.push(m); });
    }
    return lines.join("\n");
  }

  function renderSummary() {
    $("sum-topic").textContent = state.topic.trim() || "(주제 없음)";
    var sc = $("sum-compare");
    sc.innerHTML = "";
    if (hasPoll()) sc.appendChild(compareNode());
    noteLines().forEach(function (m, i) {
      var mp = document.createElement("p");
      mp.className = "small";
      mp.textContent = (i === 0 ? "현장 메모 — " : "") + m;
      sc.appendChild(mp);
    });
    [["pro", "찬성"], ["con", "반대"]].forEach(function (s) {
      var list = cardsOf(s[0]);
      $("sum-" + s[0] + "-title").textContent = s[1] + " " + list.length + "장";
      var ol = $("sum-" + s[0]);
      ol.innerHTML = "";
      if (list.length === 0) {
        var li = document.createElement("li");
        li.textContent = "근거가 없습니다.";
        li.style.listStyle = "none";
        ol.appendChild(li);
        return;
      }
      list.forEach(function (c) {
        var li = document.createElement("li");
        if (c.used) li.appendChild(document.createTextNode("✓ "));
        var tag = stageTag(c);
        if (tag) li.appendChild(tag);
        li.appendChild(document.createTextNode(c.reason));
        if (c.mark) {
          var sm = document.createElement("small");
          sm.textContent = "(" + c.mark + ")";
          li.appendChild(sm);
        }
        ol.appendChild(li);
      });
    });
  }

  // 화면 셋 중 하나만 보인다: board(보드), summary(근거 모아 보기), saved(지난 토론)
  function showView(name) {
    $("view-board").hidden = name !== "board";
    $("view-summary").hidden = name !== "summary";
    $("view-saved").hidden = name !== "saved";
    var onBoard = name === "board";
    $("btn-saved").hidden = !onBoard;
    $("btn-summary").hidden = !onBoard;
    $("btn-clear").hidden = !onBoard;
    $("copy-msg").textContent = "";
    $("saved-msg").textContent = "";
    if (name === "summary") renderSummary();
    else if (name === "saved") renderSaved();
    else render();
  }

  // ---- 지난 토론 저장 ----
  function readSaved() {
    try {
      var raw = localStorage.getItem(SAVED_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function writeSaved(arr) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }
  function nowText() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function countSide(cards, side) {
    return cards.filter(function (c) { return c.side === side; }).length;
  }

  function renderSaved() {
    var box = $("saved-list");
    box.innerHTML = "";
    var list = readSaved();
    if (list.length === 0) {
      var p = document.createElement("p");
      p.className = "empty";
      p.textContent = "저장한 토론이 없습니다.";
      box.appendChild(p);
      return;
    }
    list.slice().reverse().forEach(function (s) {
      var row = document.createElement("div");
      row.className = "saved-item";
      var info = document.createElement("div");
      var nm = document.createElement("span");
      nm.className = "name";
      nm.textContent = s.name;
      var meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = "저장 " + s.savedAt + " · 찬성 " + countSide(s.cards, "pro") + "장 · 반대 " + countSide(s.cards, "con") + "장" +
        (s.topic ? " · 주제: " + s.topic : "");
      nm.appendChild(meta);
      info.appendChild(nm);
      var acts = document.createElement("div");
      acts.className = "acts";
      var load = document.createElement("button");
      load.type = "button";
      load.textContent = "불러오기";
      load.addEventListener("click", function () { loadSaved(s.id); });
      var del = document.createElement("button");
      del.type = "button";
      del.className = "del";
      del.textContent = "삭제";
      del.addEventListener("click", function () { deleteSaved(s.id); });
      acts.appendChild(load);
      acts.appendChild(del);
      row.appendChild(info);
      row.appendChild(acts);
      box.appendChild(row);
    });
  }

  function saveCurrent() {
    var msg = $("saved-msg");
    if (state.cards.length === 0 && !state.topic.trim() && !hasPoll()) {
      msg.textContent = "저장할 내용이 없습니다. 주제나 카드를 먼저 넣으세요.";
      return;
    }
    var name = $("save-name").value.trim() || state.topic.trim() || "(이름 없음)";
    var list = readSaved();
    var nextId = list.reduce(function (m, s) { return Math.max(m, s.id); }, 0) + 1;
    list.push({
      id: nextId, name: name, savedAt: nowText(),
      topic: state.topic, cards: JSON.parse(JSON.stringify(state.cards)), nextId: state.nextId,
      stage: state.stage, stageName: STAGES[state.stage], useRebut: state.useRebut, notes: JSON.parse(JSON.stringify(state.notes)),
      poll: JSON.parse(JSON.stringify(state.poll))
    });
    if (!writeSaved(list)) {
      msg.textContent = "저장하지 못했습니다. 이 브라우저에서 저장이 막혀 있을 수 있습니다.";
      return;
    }
    $("save-name").value = "";
    msg.textContent = "저장했습니다: " + name;
    renderSaved();
  }

  function loadSaved(id) {
    var s = readSaved().filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    if (state.cards.length > 0 || state.topic.trim() || hasPoll()) {
      if (!confirm("지금 보드(카드 " + state.cards.length + "장)를 ‘" + s.name + "’(으)로 바꿉니다. 지금 보드를 저장하지 않았다면 사라집니다. 계속할까요?")) return;
    }
    stopTimer();
    state = normalize(s);
    $("topic").value = state.topic;
    save();
    showView("board");
  }

  // ---- 예시 토론: 정리 화면과 PDF를 미리 보기 위한 가짜 자료. 교육용 예시이며 실제 수업 자료가 아니다. ----
  function sampleData() {
    var rows = [
      // [입장, 쓸 단계, 표시, 근거, 사용함]
      ["pro", "입론", "1모둠", "교복을 입으면 옷차림 때문에 생기는 친구 사이의 비교와 부담이 줄어든다.", true],
      ["pro", "입론", "3모둠", "교복은 같은 학교 학생이라는 소속감을 길러 준다.", true],
      ["pro", "반론", "2모둠", "교복 값은 사복을 여러 벌 사는 것보다 부담이 적을 수 있다.", true],
      ["pro", "반박", "1모둠", "고를 수 있어야 자율인데, 사복 경쟁도 하나의 압박이 된다.", true],
      ["pro", "재반박", "3모둠", "교복은 아침에 입을 옷을 고르는 시간을 줄여 준다.", false],
      ["pro", "최종 발언", "3모둠", "교복은 불편함보다 함께 지내는 학교의 평등을 지키는 장점이 더 크다.", true],
      ["con", "입론", "2모둠", "복장은 자기 표현의 한 방법이므로 학생이 스스로 고를 수 있어야 한다.", true],
      ["con", "입론", "4모둠", "교복은 활동하기 불편하고 계절에 맞지 않을 때가 있다.", true],
      ["con", "반론", "4모둠", "교복도 맞춤과 수선에 드는 돈이 적지 않다.", true],
      ["con", "반박", "2모둠", "소속감은 교복이 아니라 학교 행사와 활동에서 생긴다.", false],
      ["con", "재반박", "4모둠", "평등을 위해서라면 사복의 기준을 정하는 방법도 있다.", true],
      ["con", "최종 발언", "4모둠", "학생이 책임 있게 고르도록 기준만 정하고 선택은 맡겨야 한다.", false]
    ];
    var cards = rows.map(function (r, i) {
      return { id: i + 1, side: r[0], stage: r[1], mark: r[2], reason: r[3], used: r[4] };
    });
    return {
      topic: "(예시) 교복은 꼭 입어야 한다",
      cards: cards, nextId: cards.length + 1,
      stageName: "정리", useRebut: true,
      notes: {
        "입론": "반대 쪽에서 계절별 교복 사례를 더 들었다.",
        "반론": "찬성 쪽이 교복 가격을 말했다. 가격 자료의 출처는 확인 필요.",
        "반박": "자율이 무엇인지를 두고 의견이 갈렸다."
      },
      poll: { pre: { pro: 11, con: 9, und: 4 }, post: { pro: 9, con: 12, und: 3 } }
    };
  }

  function loadSample() {
    if (state.cards.length > 0 || state.topic.trim() || hasPoll()) {
      if (!confirm("지금 보드(카드 " + state.cards.length + "장)를 예시 토론으로 바꿉니다. 지금 보드를 저장하지 않았다면 사라집니다. 계속할까요?")) return;
    }
    stopTimer();
    state = normalize(sampleData());
    $("topic").value = state.topic;
    save();
    showView("board");
  }

  // ---- 백업: 지금 보드와 지난 토론을 파일 하나로 내려받고, 그 파일에서 다시 불러온다 ----
  var BACKUP_ID = "토론입장보드";

  function backupMsg(text) { $("backup-msg").textContent = text; }

  function exportBackup() {
    var saved = readSaved();
    var data = {
      app: BACKUP_ID, version: 1, exportedAt: nowText(),
      board: JSON.parse(JSON.stringify(state)),
      saved: saved
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "토론입장보드_백업_" + nowText().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    backupMsg("백업 파일을 만들었습니다. 지난 토론 " + saved.length + "개와 지금 보드가 들어 있습니다. 내려받은 폴더에서 파일을 확인하세요.");
  }

  function importBackup(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var d;
      try { d = JSON.parse(String(reader.result)); } catch (e) { d = null; }
      if (!d || d.app !== BACKUP_ID || (!d.board && !Array.isArray(d.saved))) {
        backupMsg("이 앱에서 만든 백업 파일이 아닙니다. 파일을 다시 고르세요.");
        return;
      }
      var incoming = (Array.isArray(d.saved) ? d.saved : []).filter(function (s) {
        return s && typeof s.name === "string" && Array.isArray(s.cards);
      });
      var hasBoard = !!(d.board && Array.isArray(d.board.cards));
      var cur = readSaved();
      // 이미 같은 이름·저장 시각·카드 수로 있는 토론은 다시 넣지 않는다.
      var fresh = incoming.filter(function (s) {
        return !cur.some(function (c) { return c.name === s.name && c.savedAt === s.savedAt && c.cards.length === s.cards.length; });
      });
      var boardBusy = state.cards.length > 0 || state.topic.trim() || hasPoll();
      var ask = "백업 파일에서 지난 토론 " + fresh.length + "개를 더하고";
      ask += hasBoard ? (boardBusy ? ", 지금 보드(카드 " + state.cards.length + "장)를 백업의 보드로 바꿉니다. 지금 보드는 사라집니다." : ", 보드를 불러옵니다.") : " 합니다.";
      if (!confirm(ask + " 계속할까요?")) { backupMsg("불러오지 않았습니다."); return; }
      var nextId = cur.reduce(function (m, s) { return Math.max(m, s.id || 0); }, 0);
      fresh.forEach(function (s) { s.id = ++nextId; cur.push(s); });
      if (fresh.length > 0 && !writeSaved(cur)) {
        backupMsg("저장하지 못했습니다. 이 브라우저에서 저장이 막혀 있을 수 있습니다.");
        return;
      }
      if (hasBoard) {
        stopTimer();
        state = normalize(d.board);
        timer.total = state.timerSec;
        timer.left = state.timerSec;
        syncTimerInputs();
        $("topic").value = state.topic;
        save();
      }
      renderSaved();
      backupMsg("불러왔습니다. 지난 토론 " + fresh.length + "개를 더했습니다." + (hasBoard ? " 보드도 백업의 내용으로 바꿨습니다." : "") +
        (incoming.length > fresh.length ? " (이미 있는 " + (incoming.length - fresh.length) + "개는 건너뜀)" : ""));
    };
    reader.onerror = function () { backupMsg("파일을 읽지 못했습니다."); };
    reader.readAsText(file);
  }

  function deleteSaved(id) {
    var list = readSaved();
    var s = list.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    if (!confirm("저장한 토론 ‘" + s.name + "’을(를) 지웁니다. 되돌릴 수 없습니다. 계속할까요?")) return;
    writeSaved(list.filter(function (x) { return x.id !== id; }));
    renderSaved();
  }

  function copyText() {
    var text = buildText();
    var msg = $("copy-msg");
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      msg.textContent = ok ? "복사했습니다." : "복사하지 못했습니다. 화면의 글을 직접 선택해 복사하세요.";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        msg.textContent = "복사했습니다.";
      }, fallback);
    } else {
      fallback();
    }
  }

  // ---- 이벤트 ----
  $("btn-prev").addEventListener("click", function () { stepStage(-1); });
  $("btn-next").addEventListener("click", function () { stepStage(1); });
  $("opt-rebut").addEventListener("change", toggleRebut);
  $("btn-timer-go").addEventListener("click", toggleTimer);
  $("btn-timer-reset").addEventListener("click", resetTimer);
  $("btn-ov-pdf").addEventListener("click", saveOverviewPdf);
  $("btn-ov-saved").addEventListener("click", function () { showView("saved"); });
  $("btn-ov-edit").addEventListener("click", function () { setStage(0); });
  $("in-reason").addEventListener("keydown", function (e) {
    // Enter만 누르면 카드 추가, Shift+Enter는 줄바꿈
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if ($("add-form").requestSubmit) $("add-form").requestSubmit();
      else $("add-form").dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });
  var turnBtns = document.querySelectorAll("#panel-timer button[data-turn]");
  for (var ti = 0; ti < turnBtns.length; ti++) {
    (function (b) {
      b.addEventListener("click", function () { setTurn(b.getAttribute("data-turn")); });
    })(turnBtns[ti]);
  }
  $("btn-turn-next").addEventListener("click", function () {
    setTurn(state.turn === "pro" ? "con" : "pro");
  });
  $("btn-copy").addEventListener("click", copyText);
  $("btn-summary").addEventListener("click", function () { showView("summary"); });
  $("btn-back").addEventListener("click", function () { showView("board"); });
  $("btn-saved").addEventListener("click", function () { showView("saved"); });
  $("btn-saved-back").addEventListener("click", function () { showView("board"); });
  $("btn-save").addEventListener("click", saveCurrent);
  $("btn-sample").addEventListener("click", loadSample);
  $("btn-export").addEventListener("click", exportBackup);
  $("btn-import").addEventListener("click", function () { $("file-import").click(); });
  $("file-import").addEventListener("change", function () {
    var f = $("file-import").files[0];
    if (f) importBackup(f);
    $("file-import").value = ""; // 같은 파일을 다시 골라도 동작하게 한다.
  });
  $("add-form").addEventListener("submit", addCard);
  $("btn-clear").addEventListener("click", clearBoard);
  $("note-input").addEventListener("input", function () {
    var name = STAGES[state.stage];
    if (SPEECH.indexOf(name) === -1) return;
    state.notes[name] = $("note-input").value.slice(0, 120);
    save();
  });
  $("topic").addEventListener("input", function () {
    state.topic = $("topic").value;
    save();
  });

  $("btn-timer-apply").addEventListener("click", applyCustomTime);
  ["timer-min", "timer-sec"].forEach(function (id) {
    $(id).addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); applyCustomTime(); }
    });
  });

  load();
  timer.total = state.timerSec;
  timer.left = state.timerSec;
  syncTimerInputs();
  $("topic").value = state.topic;
  render();
})();
