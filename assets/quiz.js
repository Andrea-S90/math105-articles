/* Math105 opening quiz: individual, timed, multiple choice with up to two
 * progressive hints per question. Records, per question, the answer, the
 * hints used and the active time on the question (in seconds) before hint 1,
 * before hint 2 and before the answer was locked. Sends one JSON record per
 * attempt to the Google Apps Script web app in quiz-backend/ (Google Sheet).
 *
 * Page contract: <div id="quiz"></div> and
 * <script type="application/json" id="quiz-data">{...}</script>, see
 * articles/quiz-06/index.html. URL options: ?review (teacher view: all
 * questions, hints and answers), ?reset (forget the attempt on this device),
 * ?test (teacher trial run: ignores the class window, 5 minutes, name sent
 * as "[TEST] ...", kept apart from the real attempt on this device).
 * Teacher access: the "Teacher access" link under the start form asks for
 * the teacher password, checked by the Apps Script backend (script property
 * TEACHER_PASSWORD, never stored in the site). It opens any quiz at any time
 * (no window, no class code, full length) or the answers view; teacher
 * attempts go to the "<quiz> teacher tests" tab, not to the students' results.
 * The password is kept in this browser tab only (sessionStorage).
 * Without "endpoint" the quiz runs in demo mode: nothing leaves the device and
 * the student can download a CSV.
 */
(function () {
  "use strict";

  var VERSION = 1;
  var root = document.getElementById("quiz");
  var cfg = JSON.parse(document.getElementById("quiz-data").textContent);
  var params = new URLSearchParams(location.search);
  var TEST = params.has("test");
  var TEACHER = false;  // teacher test attempt (password checked by the backend)
  var PWKEY = "math105-quiz-teacher";
  function key() { return "math105-quiz-" + cfg.id + (TEST ? "-test" : TEACHER ? "-teacher" : ""); }
  function getPw() { try { return sessionStorage.getItem(PWKEY); } catch (e) { return null; } }
  function setPw(v) { try { if (v) sessionStorage.setItem(PWKEY, v); else sessionStorage.removeItem(PWKEY); } catch (e) { /* ignore */ } }
  var LETTERS = "ABCDEFGH";
  var endpoint = (cfg.endpoint || "").trim();
  var state = null;
  var tickTimer = null, retryTimer = null, lastTick = 0, lastSave = 0;
  var onQuestion = false;
  var skew = 0;  // server clock minus device clock (ms), from the code check
  function now() { return Date.now() + skew; }
  // Fixed class window (opensAt/closesAt, ISO with time zone) or, without
  // closesAt, "minutes" from each student's own start.
  var OPENS = cfg.opensAt && !TEST ? Date.parse(cfg.opensAt) : null;
  var CLOSES = cfg.closesAt && !TEST ? Date.parse(cfg.closesAt) : null;
  if (TEST) cfg.minutes = 5;
  // Practice quizzes: "minutes" 0 or missing and no closesAt = no time limit
  // (the clock shows the time spent); "classCode": false = no class code.
  var UNTIMED = !cfg.minutes && !cfg.closesAt;
  var NOCODE = cfg.classCode === false;
  function hhmm(t) {
    return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }  // active time counts only while a question is shown

  // ---------------------------------------------------------------- helpers
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "class") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function math(node) {
    if (window.renderMathInElement) {
      window.renderMathInElement(node, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    }
  }
  function secs(ms) { return ms == null ? "" : Math.round(ms / 100) / 10; }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function save(force) {
    var now = Date.now();
    if (!force && now - lastSave < 1500) return;
    lastSave = now;
    try { localStorage.setItem(key(), JSON.stringify(state)); } catch (e) { /* private mode */ }
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(key()) || "null"); } catch (e) { return null; }
  }
  function clear() { try { localStorage.removeItem(key()); } catch (e) { /* ignore */ } }

  function newState(name, code, closesAt) {
    return {
      v: VERSION, quiz: cfg.id, attempt: uid(), name: name, code: code,
      startedAt: now(), closesAt: closesAt || null, skew: skew, cur: 0, done: false,
      endReason: null, submittedAt: null, send: "pending", receipt: null,
      items: cfg.questions.map(function () {
        return { choice: null, locked: false, active: 0, h1: null, h2: null,
                 ans: null, visits: 0, away: 0, changes: 0 };
      })
    };
  }
  function deadline() {
    if (UNTIMED && !TEST) return Infinity;
    var d = CLOSES || state.startedAt + cfg.minutes * 60000;
    if (state.closesAt && !TEST && !TEACHER) d = Math.min(d, Date.parse(state.closesAt));
    return d;
  }
  function hintsUsed(it) { return it.h2 != null ? 2 : it.h1 != null ? 1 : 0; }
  function isRight(i) { return state.items[i].choice === cfg.questions[i].answer; }
  function score() {
    var s = 0;
    state.items.forEach(function (it, i) { if (it.locked && isRight(i)) s++; });
    return s;
  }

  // ---------------------------------------------------------------- timing
  function accrue() {
    var now = Date.now();
    var dt = Math.min(now - lastTick, 2000);
    lastTick = now;
    if (!state.done && onQuestion && document.visibilityState === "visible") state.items[state.cur].active += dt;
    return now;
  }
  function tick() {
    accrue();
    if (state.done) return;
    var left = deadline() - now();
    var c = root.querySelector(".clock");
    if (c) {
      var s = isFinite(left) ? Math.max(0, Math.ceil(left / 1000))
                             : Math.floor((now() - state.startedAt) / 1000);
      c.textContent = Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
      c.classList.toggle("low", isFinite(left) && s <= 60);
    }
    if (left <= 0) { finish("timeout"); return; }
    save();
  }
  function startClock() {
    lastTick = Date.now();
    clearInterval(tickTimer);
    tickTimer = setInterval(tick, 250);
  }
  function away() {
    if (state && !state.done && document.visibilityState === "hidden") {
      if (onQuestion) state.items[state.cur].away++;
      save(true);
    }
  }
  document.addEventListener("visibilitychange", away);

  // ---------------------------------------------------------------- screens
  function renderStart(msg) {
    root.innerHTML = "";
    var card = el("div", { class: "card" });
    card.appendChild(el("h1", null, esc(cfg.title)));
    card.appendChild(el("p", { class: "sub" }, esc(cfg.subtitle || "")));
    card.appendChild(el("div", { class: "rules" }, cfg.intro || ""));
    if (TEST) card.appendChild(el("p", { class: "banner" },
      "Test mode: no time window, 5 minutes; your row in the Sheet is marked [TEST]. Delete it before class."));
    if (!endpoint) card.appendChild(el("p", { class: "banner" },
      "Demo mode: answers stay on this device (no collection server configured)."));
    card.appendChild(el("label", { for: "qz-name" }, "Full name (as on the class list)"));
    var name = el("input", { type: "text", id: "qz-name", autocomplete: "name", maxlength: 80 });
    card.appendChild(name);
    var code = null;
    if (endpoint && !NOCODE) {
      card.appendChild(el("label", { for: "qz-code" }, "Class code (on the projector)"));
      code = el("input", { type: "text", id: "qz-code", autocomplete: "off", maxlength: 20,
                           autocapitalize: "characters" });
      card.appendChild(code);
    }
    var err = el("div", { class: "err" }, msg ? esc(msg) : "");
    var go = el("button", { class: "btn", type: "button" }, "Start the quiz");
    var row = el("div", { class: "row" });
    row.appendChild(go);
    row.appendChild(el("span", { class: "muted" }, cfg.questions.length + " questions · " +
      (CLOSES ? hhmm(OPENS || CLOSES) + "–" + hhmm(CLOSES) + ", same end time for everyone"
              : UNTIMED ? "no time limit" : cfg.minutes + " minutes") + " · up to 2 hints each"));
    card.appendChild(row);
    card.appendChild(err);
    card.appendChild(el("p", { class: "muted" }, cfg.privacy ||
      "We record your name, your answers, the hints you open and the time you spend on each question. Only your teacher sees them."));
    if (endpoint && !TEST) {
      var tl = el("p", { class: "muted teacher-link" });
      tl.appendChild(el("a", { href: "#", onclick: function (e) { e.preventDefault(); renderTeacherLogin(); } }, "Teacher access"));
      card.appendChild(tl);
    }
    root.appendChild(card);
    math(card);

    function begin() {
      var n = name.value.trim().replace(/\s+/g, " ");
      if (n.length < 3 || n.indexOf(" ") < 0) { err.textContent = "Please type your first and last name."; return; }
      var c = code ? code.value.trim().toUpperCase() : "";
      if (code && !c) { err.textContent = "Please type the class code."; return; }
      if (OPENS && now() < OPENS) { err.textContent = "The quiz opens at " + hhmm(OPENS) + ". Wait for the start."; return; }
      if (CLOSES && now() >= CLOSES) { err.textContent = "The quiz closed at " + hhmm(CLOSES) + "."; return; }
      go.disabled = true;
      if (!endpoint) { state = newState(n, c, null); afterStart(); return; }
      err.textContent = "Checking the code…";
      fetch(endpoint + "?action=check&quiz=" + encodeURIComponent(cfg.id) + "&code=" + encodeURIComponent(c))
        .then(function (r) { return r.json(); })
        .then(function (r) {
          if (!r.ok) { go.disabled = false; err.textContent = r.error || "The quiz is not open."; return; }
          if (r.now) skew = Date.parse(r.now) - Date.now();
          if (CLOSES && now() >= CLOSES) { err.textContent = "The quiz closed at " + hhmm(CLOSES) + "."; return; }
          state = newState(n, c, r.closesAt); afterStart();
        })
        .catch(function () {
          // No network: let the student work; the attempt is kept on the device
          // and sent (and the code checked) at the end.
          state = newState(n, c, null); state.offlineStart = true; afterStart();
        });
    }
    go.addEventListener("click", begin);
    [name, code].forEach(function (i) {
      if (i) i.addEventListener("keydown", function (e) { if (e.key === "Enter") begin(); });
    });
  }

  function afterStart() {
    save(true);
    state.items[0].visits = 1;
    startClock();
    renderQuestion();
  }

  function go(i) {
    if (i === state.cur || i < 0 || i >= cfg.questions.length) return;
    state.cur = i;
    state.items[i].visits++;
    save(true);
    renderQuestion();
  }

  function nextOpen(from) {
    var n = cfg.questions.length;
    for (var k = 1; k <= n; k++) {
      var j = (from + k) % n;
      if (!state.items[j].locked) return j;
    }
    return -1;
  }

  function renderBar() {
    var bar = el("div", { class: "bar" });
    var dots = el("div", { class: "dots" });
    cfg.questions.forEach(function (q, i) {
      var d = el("button", { type: "button", class: "dot" + (state.items[i].locked ? " done" : "") +
        (i === state.cur ? " cur" : ""), "aria-label": "Question " + (i + 1),
        onclick: function () { go(i); } }, String(i + 1));
      dots.appendChild(d);
    });
    bar.appendChild(dots);
    bar.appendChild(el("span", { class: "clock", title: "Time left" }, ""));
    return bar;
  }

  function renderQuestion() {
    var i = state.cur, q = cfg.questions[i], it = state.items[i];
    root.innerHTML = "";
    onQuestion = true;
    root.appendChild(renderBar());
    var card = el("div", { class: "card" });
    card.appendChild(el("div", { class: "qnum" }, "Question " + (i + 1) + " of " + cfg.questions.length));
    card.appendChild(el("div", { class: "qtext" }, q.q));

    var removed = {};
    (q.hints || []).forEach(function (h, k) {
      if ((k === 0 ? it.h1 : it.h2) != null) (h.remove || []).forEach(function (r) { removed[r] = 1; });
    });
    var opts = el("div", { class: "opts" });
    q.options.forEach(function (o, j) {
      var b = el("button", { type: "button", class: "opt" + (it.choice === j ? " sel" : "") + (removed[j] ? " gone" : ""),
        disabled: it.locked || removed[j] ? true : false },
        '<span class="k">' + LETTERS[j] + "</span><span>" + o + "</span>");
      b.addEventListener("click", function () {
        if (it.locked || removed[j]) return;
        if (it.choice !== j) { if (it.choice != null) it.changes++; it.choice = j; }
        save(true);
        renderQuestion();
      });
      opts.appendChild(b);
    });
    card.appendChild(opts);

    (q.hints || []).forEach(function (h, k) {
      if ((k === 0 ? it.h1 : it.h2) != null)
        card.appendChild(el("div", { class: "hintbox" }, "<b>Hint " + (k + 1) + ".</b> " + h.text));
    });

    var row = el("div", { class: "row" });
    if (!it.locked) {
      var nh = hintsUsed(it);
      if (q.hints && nh < q.hints.length) {
        row.appendChild(el("button", { type: "button", class: "btn hint", onclick: function () {
          if (nh === 0) it.h1 = it.active; else it.h2 = it.active;
          // a choice crossed out by the hint is cleared
          var rm = q.hints[nh].remove || [];
          if (it.choice != null && rm.indexOf(it.choice) >= 0) it.choice = null;
          save(true);
          renderQuestion();
        } }, "Show hint " + (nh + 1)));
      }
      row.appendChild(el("span", { class: "spacer" }));
      row.appendChild(el("button", { type: "button", class: "btn ghost", onclick: function () {
        var j = nextOpen(i); if (j >= 0) go(j);
      } }, "Skip for now"));
      row.appendChild(el("button", { type: "button", class: "btn", disabled: it.choice == null, onclick: function () {
        it.locked = true; it.ans = it.active; save(true);
        var j = nextOpen(i);
        if (j < 0) renderReview(); else go(j);
      } }, "Lock answer"));
    } else {
      card.appendChild(el("div", { class: "locked" }, "Answer locked."));
      row.appendChild(el("span", { class: "spacer" }));
      var j = nextOpen(i);
      if (j >= 0) row.appendChild(el("button", { type: "button", class: "btn", onclick: function () { go(j); } }, "Next open question"));
    }
    card.appendChild(row);
    root.appendChild(card);

    var foot = el("div", { class: "row" });
    foot.appendChild(el("span", { class: "muted" },
      state.items.filter(function (x) { return x.locked; }).length + " of " + cfg.questions.length + " answered"));
    foot.appendChild(el("span", { class: "spacer" }));
    foot.appendChild(el("button", { type: "button", class: "btn ghost", onclick: renderReview }, "Finish…"));
    root.appendChild(foot);
    math(card);
    tick();
  }

  function renderReview() {
    var open = state.items.filter(function (x) { return !x.locked; }).length;
    onQuestion = false;
    root.innerHTML = "";
    root.appendChild(renderBar());
    var card = el("div", { class: "card" });
    card.appendChild(el("h1", null, open ? "Hand in now?" : "All questions answered"));
    card.appendChild(el("p", null, open
      ? "You still have " + open + " unanswered question" + (open > 1 ? "s" : "") + ". They count as blank."
      : "Hand in to send your answers. You cannot change them afterwards."));
    var row = el("div", { class: "row" });
    if (open) row.appendChild(el("button", { type: "button", class: "btn ghost", onclick: function () {
      var j = nextOpen(-1); state.cur = -1; go(j);
    } }, "Back to the questions"));
    row.appendChild(el("button", { type: "button", class: "btn", onclick: function () { finish("handed in"); } }, "Hand in"));
    card.appendChild(row);
    root.appendChild(card);
    tick();
  }

  // ---------------------------------------------------------------- submit
  function payload() {
    return {
      v: VERSION, quiz: cfg.id, attempt: state.attempt, code: state.code,
      name: (TEST ? "[TEST] " : TEACHER ? "[TEACHER] " : "") + state.name,
      test: TEST || undefined, teacher: TEACHER ? (getPw() || "") : undefined,
      startedAt: new Date(state.startedAt).toISOString(),
      submittedAt: new Date(state.submittedAt).toISOString(),
      duration: secs(state.submittedAt - state.startedAt), endReason: state.endReason,
      score: score(), max: cfg.questions.length,
      items: cfg.questions.map(function (q, i) {
        var it = state.items[i];
        return {
          q: q.id || "Q" + (i + 1),
          answer: it.locked ? LETTERS[it.choice] : "",
          correct: it.locked ? isRight(i) : false,
          hints: hintsUsed(it),
          t_hint1: secs(it.h1), t_hint2: secs(it.h2), t_answer: secs(it.ans),
          t_total: secs(it.active), visits: it.visits, left_page: it.away, changes: it.changes
        };
      })
    };
  }

  function finish(reason) {
    if (state.done) return;
    clearInterval(tickTimer);
    accrue();
    // an option selected but not locked when time runs out counts as given,
    // with the answer time stamped now
    state.items.forEach(function (it) {
      if (!it.locked && it.choice != null && reason === "timeout") { it.locked = true; it.ans = it.active; it.auto = true; }
    });
    state.done = true;
    state.endReason = reason;
    state.submittedAt = now();
    save(true);
    renderResults();
    send();
  }

  function send() {
    if (!endpoint) { state.send = "demo"; save(true); renderStatus(); return; }
    if (state.send === "ok") return;
    state.send = "sending"; renderStatus();
    fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
                      body: JSON.stringify(payload()) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r.ok) { state.send = "ok"; state.receipt = r.receipt; }
        else { state.send = "refused"; state.sendError = r.error || "refused"; }
        save(true); renderStatus();
      })
      .catch(function () {
        state.send = "failed"; save(true); renderStatus();
        clearTimeout(retryTimer);
        retryTimer = setTimeout(send, 15000);
      });
  }

  function renderStatus() {
    var s = root.querySelector(".status");
    if (!s) return;
    var t = state.send, cls = "status", html;
    if (t === "ok") { cls += " ok"; html = "Sent. Receipt <b>" + esc(state.receipt || "") + "</b>."; }
    else if (t === "demo") html = "Demo mode: nothing was sent. Download the CSV below if your teacher asks for it.";
    else if (t === "sending") html = "Sending…";
    else if (t === "refused") { cls += " bad"; html = "Not accepted: " + esc(state.sendError) + ". Show this screen to your teacher; your answers are kept on this device."; }
    else { cls += " bad"; html = "Not sent yet (no connection). Keep this page open: it retries every 15 seconds. "; }
    s.className = cls;
    s.innerHTML = html;
    if (t === "failed" || t === "refused") {
      var b = el("button", { type: "button", class: "btn ghost" }, "Retry now");
      b.addEventListener("click", function () { state.send = "pending"; send(); });
      s.appendChild(b);
    }
  }

  function csv() {
    var p = payload();
    var head = ["quiz", "attempt", "name", "startedAt", "submittedAt", "endReason", "question", "answer",
                "correct", "hints", "t_hint1", "t_hint2", "t_answer", "t_total", "visits", "left_page", "changes"];
    var rows = [head.join(",")];
    p.items.forEach(function (it) {
      rows.push([p.quiz, p.attempt, p.name, p.startedAt, p.submittedAt, p.endReason, it.q, it.answer,
                 it.correct, it.hints, it.t_hint1, it.t_hint2, it.t_answer, it.t_total, it.visits,
                 it.left_page, it.changes].map(function (x) {
        x = String(x); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x;
      }).join(","));
    });
    return rows.join("\n") + "\n";
  }

  function renderResults() {
    root.innerHTML = "";
    var card = el("div", { class: "card" });
    card.appendChild(el("h1", null, "Handed in"));
    card.appendChild(el("p", { class: "sub" }, esc(state.name) + " · " +
      (state.endReason === "timeout" ? "time was up" : "handed in") + " after " +
      Math.round((state.submittedAt - state.startedAt) / 60000) + " min"));
    card.appendChild(el("div", { class: "status" }, ""));
    var reveal = cfg.reveal || "score";
    if (reveal !== "none") {
      var s = score();
      card.appendChild(el("div", { class: "score" }, s + " / " + cfg.questions.length));
      (cfg.paths || []).forEach(function (p) {
        if (s >= p.min && s <= p.max) card.appendChild(el("p", null, p.text));
      });
      cfg.questions.forEach(function (q, i) {
        var it = state.items[i], r = el("div", { class: "res" });
        var tag = !it.locked ? '<span class="tag no">blank</span>' : isRight(i)
          ? '<span class="tag ok">correct</span>' : '<span class="tag no">not correct</span>';
        var h = hintsUsed(it);
        if (h) tag += '<span class="tag h">' + h + " hint" + (h > 1 ? "s" : "") + "</span>";
        r.innerHTML = "<b>Question " + (i + 1) + "</b> " + tag;
        if (reveal === "full") {
          r.appendChild(el("div", { class: "qtext" }, q.q));
          r.appendChild(el("div", null, "Answer: <b>" + LETTERS[q.answer] + "</b>. " + q.options[q.answer]));
          if (q.why) r.appendChild(el("div", { class: "why" }, q.why));
        }
        card.appendChild(r);
      });
    }
    var row = el("div", { class: "row" });
    row.appendChild(el("button", { type: "button", class: "btn ghost", onclick: function () {
      var a = el("a", { href: URL.createObjectURL(new Blob([csv()], { type: "text/csv" })),
        download: cfg.id + "-" + state.name.replace(/\W+/g, "_") + ".csv" });
      document.body.appendChild(a); a.click(); a.remove();
    } }, "Download my answers (CSV)"));
    if (TEACHER) {
      row.appendChild(el("button", { type: "button", class: "btn", onclick: function () {
        clear(); state = null; renderTeacherLogin();
      } }, "New test attempt"));
      row.appendChild(el("button", { type: "button", class: "btn ghost", onclick: leaveTeacher }, "Leave teacher mode"));
    }
    card.appendChild(row);
    root.appendChild(card);
    math(card);
    renderStatus();
  }

  // ---------------------------------------------------------------- teacher access
  function leaveTeacher() {
    clearInterval(tickTimer);
    if (TEACHER) clear();
    setPw(null); TEACHER = false; state = null;
    OPENS = cfg.opensAt && !TEST ? Date.parse(cfg.opensAt) : null;
    CLOSES = cfg.closesAt && !TEST ? Date.parse(cfg.closesAt) : null;
    renderStart();
  }
  function enterTeacher() {
    TEACHER = true; OPENS = null; CLOSES = null;
  }
  function renderTeacherLogin() {
    clearInterval(tickTimer);
    onQuestion = false;
    root.innerHTML = "";
    var card = el("div", { class: "card" });
    card.appendChild(el("h1", null, esc(cfg.title) + " · teacher access"));
    card.appendChild(el("p", { class: "sub" }, "Open this quiz at any time: no time window, no class code, " +
      (UNTIMED ? "no time limit" : cfg.minutes + " minutes") + ". Your attempt goes to the <b>" + esc(cfg.id) + " teacher tests</b> tab of the Sheet, " +
      "not to the students' results."));
    var pw = null;
    if (!getPw()) {
      card.appendChild(el("label", { for: "qz-pw" }, "Teacher password"));
      pw = el("input", { type: "password", id: "qz-pw", autocomplete: "current-password", maxlength: 100 });
      card.appendChild(pw);
    }
    card.appendChild(el("label", { for: "qz-tname" }, "Name on the test row"));
    var nm = el("input", { type: "text", id: "qz-tname", maxlength: 80, value: "Teacher" });
    card.appendChild(nm);
    var err = el("div", { class: "err" }, "");
    var row = el("div", { class: "row" });
    var bTest = el("button", { class: "btn", type: "button" }, "Start a test attempt");
    var bRev = el("button", { class: "btn ghost", type: "button" }, "Answers and hints");
    row.appendChild(bTest); row.appendChild(bRev);
    row.appendChild(el("span", { class: "spacer" }));
    row.appendChild(el("button", { class: "btn ghost", type: "button", onclick: leaveTeacher },
      getPw() ? "Leave teacher mode" : "Back"));
    card.appendChild(row);
    card.appendChild(err);
    root.appendChild(card);
    (pw || nm).focus();

    function verify(then) {
      var saved = getPw();
      var p = saved || (pw ? pw.value : "");
      if (!p) { err.textContent = "Please type the teacher password."; return; }
      bTest.disabled = bRev.disabled = true;
      err.textContent = "Checking…";
      fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
                        body: JSON.stringify({ action: "teacher", pw: p }) })
        .then(function (r) { return r.json(); })
        .then(function (r) {
          bTest.disabled = bRev.disabled = false;
          if (!r.ok) {
            if (saved) { setPw(null); renderTeacherLogin(); return; }
            err.textContent = r.error || "Wrong password."; return;
          }
          if (r.now) skew = Date.parse(r.now) - Date.now();
          setPw(p); err.textContent = ""; then();
        })
        .catch(function () {
          bTest.disabled = bRev.disabled = false;
          err.textContent = "No connection to the server. Try again.";
        });
    }
    function start() {
      verify(function () {
        enterTeacher();
        var n = nm.value.trim().replace(/\s+/g, " ") || "Teacher";
        state = load();
        if (!state || state.v !== VERSION || state.done) { clear(); state = newState(n, "", null); afterStart(); }
        else { startClock(); renderQuestion(); }
      });
    }
    bTest.addEventListener("click", start);
    bRev.addEventListener("click", function () { verify(function () { renderTeacher(true); }); });
    [pw, nm].forEach(function (i) {
      if (i) i.addEventListener("keydown", function (e) { if (e.key === "Enter") start(); });
    });
  }

  // ---------------------------------------------------------------- teacher review
  function renderTeacher(fromLogin) {
    root.innerHTML = "";
    var head = el("div", { class: "card" });
    head.appendChild(el("h1", null, esc(cfg.title) + " · teacher review"));
    if (fromLogin) {
      var hr = el("div", { class: "row" });
      hr.appendChild(el("button", { type: "button", class: "btn ghost", onclick: renderTeacherLogin }, "Back to teacher access"));
      head.appendChild(hr);
    }
    head.appendChild(el("p", { class: "sub" }, cfg.questions.length + " questions, " + (UNTIMED ? "no time limit" : cfg.minutes + " min") +
      ", results shown to students: " + esc(cfg.reveal || "score") + ". Collection: " +
      (endpoint ? "on" : "demo mode (no endpoint)") + "."));
    root.appendChild(head);
    cfg.questions.forEach(function (q, i) {
      var c = el("div", { class: "card" });
      c.appendChild(el("div", { class: "qnum" }, "Question " + (i + 1) + (q.id ? " · " + esc(q.id) : "") +
        (q.topic ? " · " + esc(q.topic) : "")));
      c.appendChild(el("div", { class: "qtext" }, q.q));
      var o = el("div", { class: "opts" });
      q.options.forEach(function (t, j) {
        o.appendChild(el("div", { class: "opt" + (j === q.answer ? " right" : "") },
          '<span class="k">' + LETTERS[j] + "</span><span>" + t + "</span>"));
      });
      c.appendChild(o);
      (q.hints || []).forEach(function (h, k) {
        var rm = (h.remove || []).map(function (r) { return LETTERS[r]; }).join(", ");
        c.appendChild(el("div", { class: "hintbox" }, "<b>Hint " + (k + 1) + (rm ? " (crosses out " + rm + ")" : "") +
          ".</b> " + h.text));
      });
      if (q.why) c.appendChild(el("div", { class: "why" }, "<b>Why.</b> " + q.why));
      root.appendChild(c);
    });
    math(root);
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    if (params.has("reset")) clear();
    if (params.has("review")) { renderTeacher(); return; }
    if (getPw() && !TEST) {
      // a teacher attempt in progress in this tab: resume it
      TEACHER = true;
      var t = load();
      if (t && t.v === VERSION) { enterTeacher(); state = t; skew = t.skew || 0;
        if (t.done) { renderResults(); if (t.send !== "ok") send(); } else { startClock(); renderQuestion(); }
        return; }
      TEACHER = false;
    }
    state = load();
    if (state && state.v !== VERSION) state = null;
    if (!state) { renderStart(); return; }
    skew = state.skew || 0;
    if (state.done) { renderResults(); if (state.send !== "ok" && state.send !== "demo") send(); return; }
    startClock();
    renderQuestion();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
