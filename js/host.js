/* BULL MARKET — host / big-screen logic */
(function () {
  "use strict";
  var C = window.GAME_CONFIG, $ = U.$, esc = U.esc;
  var SAVE_KEY = "bm-host-v1";
  var stage = $("#stage"), side = null;

  var peer = null, roomReady = false, code = null;
  var players = {};            // pid -> {pid,name,avatar,score,streak,online,lastSeen,conn,lastGain,lastResult}
  var banned = {};
  var game = null;             // {questions, idx, phase, openAt, endAt, readyUntil, answers, words}
  var tickTimer = null;
  var settings = Object.assign({
    count: C.defaultQuestionCount, secs: C.questionSeconds, word: C.wordRoundOn, chapters: [], sd: C.suddenDeathOn
  }, JSON.parse(localStorage.getItem("bm-settings") || "{}"));
  if (!Array.isArray(settings.chapters)) settings.chapters = [];
  function saveSettings() { localStorage.setItem("bm-settings", JSON.stringify(settings)); }

  /* ------------------------------------------------------------ chapters */
  var CH = window.CHAPTERS || [];
  function sourcePool(chs) {
    chs = chs || settings.chapters;
    if (!chs.length || !CH.length) return { qs: QUESTION_POOL, words: WORD_POOL };
    var qs = [], words = [];
    CH.forEach(function (c) {
      if (chs.indexOf(c.n) === -1) return;
      c.questions.forEach(function (q) { qs.push(Object.assign({}, q, { cat: "Ch " + c.n })); });
      (c.words || []).forEach(function (w) { words.push(w); });
    });
    return { qs: qs, words: words.length ? words : WORD_POOL };
  }
  function topicLabel() {
    var chs = settings.chapters.slice().sort(function (a, b) { return a - b; });
    if (!chs.length) return "General business mix";
    if (chs.length === 1) {
      var c = CH.filter(function (x) { return x.n === chs[0]; })[0];
      return "Ch " + chs[0] + ": " + (c ? c.title : "");
    }
    if (chs.length === CH.length) return "All chapters (1–" + CH.length + ")";
    var parts = [], start = chs[0], prev = chs[0];
    for (var i = 1; i <= chs.length; i++) {
      if (chs[i] === prev + 1) { prev = chs[i]; continue; }
      parts.push(start === prev ? String(start) : start + "–" + prev);
      start = prev = chs[i];
    }
    return "Ch " + parts.join(", ");
  }

  function openChapterPicker() {
    var sel = settings.chapters.slice();
    var ov = document.createElement("div");
    ov.className = "modal-ov";
    var draw = function () {
      var avail = sourcePool(sel).qs.length;
      ov.innerHTML = '<div class="card modal pop">' +
        '<div class="modal-head"><h2>Choose chapters</h2><span class="hint" style="color:var(--muted)">Kay, Edwards &amp; Duffy · <i>Farm Management</i></span></div>' +
        '<div class="modal-quick"><button class="chip' + (sel.length ? "" : " on") + '" data-q="general">📈 General business mix</button>' +
        '<button class="chip' + (sel.length === CH.length ? " on" : "") + '" data-q="all">📚 All chapters</button></div>' +
        '<div class="chips">' + CH.map(function (c) {
          return '<button class="chip ch' + (sel.indexOf(c.n) >= 0 ? " on" : "") + '" data-n="' + c.n + '"><b>' + c.n + '</b><span>' + esc(c.title) + "</span></button>";
        }).join("") + "</div>" +
        '<div class="modal-foot"><span>' + (sel.length ? sel.length + " chapter" + (sel.length > 1 ? "s" : "") + " · " : "") + avail + " questions available</span>" +
        '<button class="btn" data-q="done">Done ✓</button></div></div>';
    };
    draw();
    ov.onclick = function (e) {
      if (e.target === ov) return close();
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.n) {
        var n = +b.dataset.n, i = sel.indexOf(n);
        if (i >= 0) sel.splice(i, 1); else sel.push(n);
      } else if (b.dataset.q === "general") sel = [];
      else if (b.dataset.q === "all") sel = CH.map(function (c) { return c.n; });
      else if (b.dataset.q === "done") return close();
      draw();
    };
    function close() {
      settings.chapters = sel; saveSettings(); ov.remove();
      var t = $("#topicbtn"); if (t) t.textContent = topicLabel();
      var a = $("#topicavail"); if (a) a.textContent = sourcePool().qs.length + " questions";
    }
    document.body.appendChild(ov);
  }

  /* ------------------------------------------------------------ sound */
  var Sound = {
    muted: localStorage.getItem("bm-muted") === "1", ctx: null,
    beep: function (f, dur, type, vol, when) {
      if (this.muted) return;
      try {
        this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
        var t = this.ctx.currentTime + (when || 0), o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type || "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.05);
      } catch (e) { /* audio not available */ }
    },
    tick: function () { this.beep(880, 0.06, "square", 0.04); },
    join: function () { this.beep(988, 0.08, "sine", 0.08); this.beep(1318, 0.1, "sine", 0.08, 0.07); },
    go: function () { this.beep(523, 0.12, "triangle", 0.14); this.beep(784, 0.18, "triangle", 0.14, 0.1); },
    chime: function () { var s = this; [660, 880, 1320].forEach(function (f, i) { s.beep(f, 0.22, "triangle", 0.14, i * 0.09); }); },
    fanfare: function () { var s = this; [523, 659, 784, 1046, 784, 1046].forEach(function (f, i) { s.beep(f, 0.25, "triangle", 0.15, i * 0.13); }); }
  };

  /* ------------------------------------------------------------ helpers */
  function toast(msg, isErr, ms) {
    var t = document.createElement("div");
    t.className = "toast slideup" + (isErr ? " err" : "");
    t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 3500);
  }
  function newCode() {
    var A = "ABCDEFGHJKMNPQRSTUVWXYZ", s = "";
    for (var i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
    return s;
  }
  function joinUrl() {
    return new URL("play.html", location.href).href.split("?")[0] + "?room=" + code + NET.passThrough();
  }
  function shortUrl() { return new URL("play.html", location.href).href.split("?")[0].replace(/^https?:\/\//, ""); }
  function qrSvg(text) {
    var qr = qrcode(0, "M"); qr.addData(text); qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }
  function list() { return Object.keys(players).map(function (k) { return players[k]; }); }
  function onlineList() { return list().filter(function (p) { return p.online; }); }
  function ranked() {
    return list().sort(function (a, b) { return b.score - a.score || a.name.localeCompare(b.name); });
  }
  function rankOf(pid) {
    var r = ranked(), i;
    for (i = 0; i < r.length; i++) if (r[i].pid === pid) break;
    // ties share a rank
    while (i > 0 && r[i - 1].score === r[i].score) i--;
    return i + 1;
  }
  function send(p, msg) { try { if (p.conn && p.conn.open) p.conn.send(msg); } catch (e) { } }
  function broadcast(msg) { list().forEach(function (p) { send(p, msg); }); }
  function curQ() { return game && game.questions[game.idx]; }

  function save() {
    var ps = {};
    list().forEach(function (p) { ps[p.pid] = { pid: p.pid, name: p.name, avatar: p.avatar, score: p.score, streak: p.streak }; });
    var g = game ? { gid: game.gid, questions: game.questions, idx: game.idx, phase: game.phase } : null;
    try { sessionStorage.setItem(SAVE_KEY, JSON.stringify({ code: code, players: ps, banned: banned, game: g })); } catch (e) { }
  }

  /* ------------------------------------------------------------ question selection */
  function buildQuestions(count, wordOn) {
    var used = JSON.parse(localStorage.getItem("bm-used") || "[]");
    function key(q) { return q.q; }
    var src = sourcePool(), POOL = src.qs;
    function pick(type, n) {
      var all = POOL.filter(function (q) { return q.type === type; });
      var fresh = U.shuffle(all.filter(function (q) { return used.indexOf(key(q)) === -1; }));
      var stale = U.shuffle(all.filter(function (q) { return used.indexOf(key(q)) !== -1; }));
      return fresh.concat(stale).slice(0, n);
    }
    var slots = Math.min(wordOn && src.words.length ? count - 1 : count, POOL.length);
    var nEst = Math.max(1, Math.round(slots * 0.2)), nTf = Math.round(slots * 0.2);
    var chosen = pick("estimate", nEst).concat(pick("tf", nTf));
    chosen = chosen.concat(pick("mc", slots - chosen.length));
    if (chosen.length < slots) {   // small chapter pools: top up with whatever is left
      var rest = U.shuffle(POOL.filter(function (q) { return chosen.indexOf(q) === -1; }));
      chosen = chosen.concat(rest.slice(0, slots - chosen.length));
    }
    chosen = U.shuffle(chosen);
    // open with a multiple-choice question: easiest to understand
    var firstMc = chosen.findIndex(function (q) { return q.type === "mc"; });
    if (firstMc > 0) chosen.unshift(chosen.splice(firstMc, 1)[0]);

    used = used.concat(chosen.map(key));
    if (used.length > (QUESTION_POOL.length + CH.reduce(function (a, c) { return a + c.questions.length; }, 0)) * 0.8) used = chosen.map(key);
    localStorage.setItem("bm-used", JSON.stringify(used));

    var prepared = chosen.map(function (q) {
      var o = { type: q.type, cat: q.cat, text: q.q, explain: q.explain || "" };
      if (q.type === "mc") {
        var order = U.shuffle(q.options.map(function (_, i) { return i; }));
        o.options = order.map(function (i) { return q.options[i]; });
        o.correct = order.indexOf(q.answer);
        o.colors = U.COLORS.slice(0, o.options.length);
        o.secs = settings.secs;
      } else if (q.type === "tf") {
        o.options = ["True", "False"]; o.correct = q.answer ? 0 : 1; o.colors = ["blue", "red"];
        o.secs = Math.max(10, settings.secs - 5);
      } else if (q.type === "estimate") {
        o.answer = q.answer; o.unit = q.unit || ""; o.tolerance = q.tolerance || Math.abs(q.answer) * 0.5 || 10;
        o.noComma = !!q.noComma; o.secs = C.estimateSeconds;
      }
      return o;
    });
    if (wordOn && src.words.length) {
      var WP = src.words;
      var usedW = JSON.parse(localStorage.getItem("bm-used-words") || "[]");
      var wp = U.shuffle(WP.filter(function (w) { return usedW.indexOf(w.word) === -1; }));
      if (!wp.length) { usedW = usedW.filter(function (x) { return !WP.some(function (w) { return w.word === x; }); }); wp = U.shuffle(WP); }
      var w = wp[0]; usedW.push(w.word); localStorage.setItem("bm-used-words", JSON.stringify(usedW));
      var at = Math.min(prepared.length, Math.max(2, Math.round(count * 0.55)));
      prepared.splice(at, 0, { type: "word", cat: "Word Market", text: "Word Market", clue: w.clue, word: w.word.toUpperCase(), secs: C.wordSeconds });
    }
    return prepared;
  }

  /* ------------------------------------------------------------ networking */
  var hostId = sessionStorage.getItem("bm-hostid");
  if (!hostId) { hostId = "h" + Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("bm-hostid", hostId); }
  var wentOffline = false;
  function openRoom(c, tries, onReady) {
    code = c; roomReady = false;
    if (peer) { try { peer.close(); } catch (e) { } }
    peer = Transport.host(code, { hostId: hostId });
    var thisRoom = peer;
    peer.on("open", function () {
      if (thisRoom !== peer) return;
      roomReady = true; updateJoinChip(); save();
      if (onReady) { var f = onReady; onReady = null; f(); }
    });
    peer.on("connection", onConn);
    peer.on("status", function (st) {
      if (thisRoom !== peer || !roomReady) return;
      if (st === "offline") { wentOffline = true; toast("Lost connection to the game server. Reconnecting…", true, 5000); }
      else if (wentOffline) { wentOffline = false; toast("Reconnected ✓"); }
    });
    peer.on("error", function (err) {
      if (thisRoom !== peer) return;
      console.warn("room error", err);
      if (err.type === "unavailable-id") openRoom(newCode(), 0, onReady);
      else if (err.type === "not-configured") {
        stage.innerHTML = '<div class="home">' + AVATARS.parade(4) + "<h1 style=\"font-size:2.2em\">Game server not set up</h1><p>" + esc(err.message) + "</p></div>";
      } else {
        toast("Can't reach the game server. Check the internet connection. Retrying…", true, 5000);
        setTimeout(function () { if (thisRoom === peer) openRoom(c, (tries || 0) + 1, onReady); }, 4000);
      }
    });
  }

  function onConn(conn) {
    conn.on("data", function (m) { try { onMsg(conn, m); } catch (e) { console.error(e); } });
    conn.on("close", function () {
      list().forEach(function (p) { if (p.conn === conn) { p.online = false; refreshPlayersUI(); } });
    });
    conn.on("error", function () { });
  }

  function onMsg(conn, m) {
    if (!m || typeof m !== "object") return;
    var p = m.pid && players[m.pid];
    if (m.t === "join") return handleJoin(conn, m);
    if (!p || p.conn !== conn) {
      if (p && m.t === "ping") { p.conn = conn; p.online = true; }
      else return;
    }
    p.lastSeen = Date.now();
    if (!p.online) { p.online = true; refreshPlayersUI(); }
    if (m.t === "ping") send(p, { t: "pong" });
    else if (m.t === "answer") handleAnswer(p, m);
    else if (m.t === "wguess") handleWordGuess(p, m);
    else if (m.t === "sda") sdAnswer(p, m);
  }

  function handleJoin(conn, m) {
    var pid = String(m.pid || "").slice(0, 40);
    function reject(reason) {
      try { conn.send({ t: "reject", reason: reason }); } catch (e) { }
      setTimeout(function () { try { conn.close(); } catch (e) { } }, 400);
    }
    if (!pid) return reject("Something went wrong. Refresh and try again.");
    if (banned[pid]) return reject("The host removed you from this game.");
    var avatar = AVATARS.keys.indexOf(m.avatar) >= 0 ? m.avatar : AVATARS.random();
    var p = players[pid];
    if (p) {
      if (p.conn && p.conn !== conn) { try { p.conn.close(); } catch (e) { } }
      p.conn = conn; p.online = true; p.lastSeen = Date.now();
    } else {
      var name = U.cleanName(m.name);
      if (!name) return reject("Please enter a nickname.");
      if (U.isBlocked(name)) return reject("Please choose a different nickname.");
      var base = name, n = 2;
      var taken = function (nm) { return list().some(function (q) { return q.name.toLowerCase() === nm.toLowerCase(); }); };
      while (taken(name)) { name = base.slice(0, 13) + " " + n++; }
      p = players[pid] = { pid: pid, name: name, avatar: avatar, score: 0, streak: 0, online: true, lastSeen: Date.now(), conn: conn, joinedAt: Date.now() };
      Sound.join();
    }
    send(p, { t: "welcome", name: p.name, avatar: p.avatar, score: p.score, code: code, title: C.title });
    syncPlayer(p);
    refreshPlayersUI(); save();
  }

  /* Bring a (re)joining player up to speed with whatever is on screen. */
  function syncPlayer(p) {
    if (!game || game.phase === "lobby") return send(p, { t: "lobby" });
    if (game.phase === "ready" || game.phase === "question") {
      send(p, qPayload());
      var a0 = game.answers[p.pid];
      if (a0) send(p, { t: "locked", choice: a0.choice, value: a0.value });
      var w = game.words && game.words[p.pid];
      if (w) send(p, { t: "wstate", rows: w.rows, done: w.done, solved: w.solved });
      return;
    }
    if (game.phase === "sdintro") return send(p, { t: "sdintro", ms: Math.max(0, game.sd.startAt - Date.now()), secs: SD_SECS, finish: SD_FINISH });
    if (game.phase === "sd") { var sp = sdEnsure(p); if (sp.done) send(p, { t: "sddone", place: sp.place }); else { sp.cur = null; sdNextQ(p); } renderSDField(); return; }
    if ((game.phase === "reveal" || game.phase === "sdreveal") && p.lastResult) return send(p, p.lastResult);
    if (game.phase === "final") return send(p, finalMsg(p));
    send(p, { t: "wait", score: p.score, rank: rankOf(p.pid), of: list().length });
  }

  function kick(pid) {
    var p = players[pid]; if (!p) return;
    banned[pid] = true;
    send(p, { t: "reject", reason: "The host removed you from this game." });
    setTimeout(function () { try { p.conn && p.conn.close(); } catch (e) { } }, 400);
    delete players[pid];
    refreshPlayersUI(); save();
  }
  function confirmKick(pid) {
    var p = players[pid];
    if (p && confirm("Remove \"" + p.name + "\" from the game?")) kick(pid);
  }

  /* ------------------------------------------------------------ top bar */
  function updateJoinChip() {
    var chip = $("#joinchip");
    if (!code || !game || game.phase === "lobby") { chip.classList.add("hidden"); return; }
    chip.classList.remove("hidden");
    chip.innerHTML = '<div class="qr-mini">' + qrSvg(joinUrl()) + '</div><div><small>Join code</small><div class="code">' + code + "</div></div>";
  }

  /* ------------------------------------------------------------ LOBBY */
  function renderLobby() {
    game = { phase: "lobby" };
    stopTick(); updateJoinChip();
    stage.innerHTML =
      '<div class="lobby">' +
        '<div class="card joinbox slideup">' +
          '<div class="step">Scan to join</div>' +
          '<div class="qr">' + qrSvg(joinUrl()) + '</div>' +
          '<div class="step">or go to <span class="url">' + esc(shortUrl()) + '</span> and enter</div>' +
          '<div class="bigcode">' + code + '</div>' +
        '</div>' +
        '<div class="players-panel">' +
          '<div class="players-head"><h2>Players</h2><div class="count" id="pcount">0</div></div>' +
          '<div class="players" id="plist"></div>' +
          '<div class="empty-lobby" id="pempty">' + AVATARS.parade(5) + '<div>Waiting for players to join…</div></div>' +
          '<div class="topicrow"><span class="hint" style="font-size:.8em;color:rgba(255,255,255,.8)">Topic</span>' +
            '<button class="btn ghost" id="topicbtn">' + esc(topicLabel()) + '</button><span class="hint" id="topicavail">' + sourcePool().qs.length + ' questions</span></div>' +
          '<div class="settings">' +
            '<label>Questions <select id="s-count">' + [5, 8, 10, 12, 15, 20, 25].map(function (n) {
              return '<option' + (n == settings.count ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></label>" +
            '<label>Seconds per question <select id="s-secs">' + [10, 15, 20, 30, 45].map(function (n) {
              return '<option' + (n == settings.secs ? " selected" : "") + ">" + n + "</option>"; }).join("") + "</select></label>" +
            '<label><input type="checkbox" id="s-word"' + (settings.word ? " checked" : "") + "> Word Market round</label>" +
            '<label><input type="checkbox" id="s-sd"' + (settings.sd ? " checked" : "") + "> 💀 Sudden Death finale</label>" +
          "</div>" +
          '<div class="lobby-actions"><button class="btn big" id="primary" disabled>Start game ▶</button>' +
          '<span class="hint">Tap a name to remove it · Space = next · F = fullscreen</span></div>' +
        "</div>" +
      "</div>";
    ["s-count", "s-secs", "s-word", "s-sd"].forEach(function (id) {
      $("#" + id).addEventListener("change", function () {
        settings.count = +$("#s-count").value; settings.secs = +$("#s-secs").value; settings.word = $("#s-word").checked; settings.sd = $("#s-sd").checked;
        saveSettings();
      });
    });
    $("#topicbtn").onclick = openChapterPicker;
    $("#primary").onclick = startGame;
    broadcast({ t: "lobby" });
    refreshPlayersUI(); save();
  }

  function refreshPlayersUI() {
    if (game && game.phase === "lobby") {
      var el = $("#plist"); if (!el) return;
      var ps = list().sort(function (a, b) { return a.joinedAt - b.joinedAt; });
      var have = {};
      Array.prototype.forEach.call(el.children, function (c) { have[c.dataset.pid] = c; });
      ps.forEach(function (p) {
        var node = have[p.pid];
        if (!node) {
          node = document.createElement("div");
          node.className = "pcard kickable pop"; node.dataset.pid = p.pid;
          node.innerHTML = '<span class="av sway">' + AVATARS.svg(p.avatar) + '</span><span class="nm">' + esc(p.name) + "</span>";
          node.querySelector(".sway").style.animationDelay = (-Math.random() * 2).toFixed(2) + "s";
          node.onclick = function () { confirmKick(p.pid); };
          el.appendChild(node);
        }
        node.classList.toggle("offline", !p.online);
        delete have[p.pid];
      });
      Object.keys(have).forEach(function (k) { have[k].remove(); });
      el.classList.toggle("many", ps.length > 24);
      el.classList.toggle("lots", ps.length > 45);
      $("#pcount").textContent = ps.length;
      $("#pempty").classList.toggle("hidden", ps.length > 0);
      $("#primary").disabled = ps.length === 0;
    } else if (game && (game.phase === "sd" || game.phase === "sdintro")) {
      renderSDField();
    } else if (game && (game.phase === "question" || game.phase === "ready")) {
      updateAnsweredCount(); renderLB({ answered: true });
    } else if (side) {
      renderLB({ gains: game && game.phase === "reveal" });
    }
  }

  /* ------------------------------------------------------------ GAME FLOW */
  function startGame() {
    if ($("#s-count")) { settings.count = +$("#s-count").value; settings.secs = +$("#s-secs").value; settings.word = $("#s-word").checked; settings.sd = $("#s-sd").checked; saveSettings(); }
    list().forEach(function (p) { p.score = 0; p.streak = 0; p.lastGain = 0; p.lastResult = null; });
    game = { gid: Date.now().toString(36), questions: buildQuestions(settings.count, settings.word), idx: -1, phase: "lobby", sdOn: !!settings.sd };
    nextQuestion();
  }

  function nextQuestion() {
    if (game.idx + 1 >= game.questions.length) return showFinal();
    game.idx++;
    game.answers = {}; game.words = {}; game.hurried = false;
    list().forEach(function (p) { p.lastGain = 0; });
    var q = curQ();
    game.phase = "ready";
    var readyMs = q.type === "word" ? 4500 : 3500;
    game.readyUntil = Date.now() + readyMs;
    game.openAt = game.readyUntil;
    game.endAt = game.openAt + q.secs * 1000;
    broadcast(qPayload());
    renderQuestionShell();
    startTick();
    save();
  }

  function qPayload() {
    var q = curQ(), now = Date.now();
    var m = { t: "q", gid: game.gid || "", idx: game.idx, total: game.questions.length, type: q.type, cat: q.cat, text: q.text,
      readyMs: Math.max(0, game.readyUntil - now), msLeft: Math.max(0, game.endAt - Math.max(now, game.readyUntil)), secs: q.secs };
    if (q.options) { m.options = q.options; m.colors = q.colors; }
    if (q.type === "estimate") { m.unit = q.unit; }
    if (q.type === "word") { m.clue = q.clue; m.maxGuesses = C.maxGuesses; }
    return m;
  }

  function startTick() {
    stopTick();
    var lastSec = null;
    tickTimer = setInterval(function () {
      var now = Date.now();
      if (game.phase === "ready" && now >= game.readyUntil) {
        game.phase = "question"; Sound.go(); renderQuestionOpen();
      }
      if (game.phase === "question") {
        var left = Math.max(0, game.endAt - now), secs = Math.ceil(left / 1000);
        var q = curQ();
        var ring = $("#ring");
        if (ring) {
          var frac = left / (q.secs * 1000);
          ring.querySelector(".bar").style.strokeDashoffset = (1 - frac) * 283;
          ring.querySelector(".num").textContent = secs;
          ring.classList.toggle("low", secs <= 5);
        }
        if (secs !== lastSec && secs <= 5 && secs > 0) Sound.tick();
        lastSec = secs;
        if (left <= 0) endQuestion();
      }
    }, 100);
  }
  function stopTick() { if (tickTimer) clearInterval(tickTimer); tickTimer = null; }

  function stageWithSide(mainHtml) {
    stage.innerHTML = '<div class="main">' + mainHtml + '</div><div class="side"><div class="card lb"><h3><span>Leaderboard</span><span id="lbcount"></span></h3><ol id="lbol"></ol><div class="more" id="lbmore"></div></div></div>';
    side = $(".side");
  }

  function qHead(q) {
    return '<div class="qhead"><div class="meta"><span class="pill">Q ' + (game.idx + 1) + " / " + game.questions.length + "</span>" +
      '<span class="pill">' + esc(q.cat) + "</span>" +
      (q.type === "estimate" ? '<span class="pill">🎯 Closest guess wins</span>' : "") + "</div></div>";
  }

  function renderQuestionShell() {
    var q = curQ();
    updateJoinChip();
    if (q.type === "word") {
      stageWithSide(qHead(q) +
        '<div class="getready"><div class="big pop">🔤 Word Market!</div>' +
        '<div class="qcard card wordclue">Guess the 5-letter business word in ' + C.maxGuesses + ' tries.<br>Clue: <b>' + esc(q.clue) + "</b></div>" +
        '<div class="psub">🟩 right spot · 🟨 wrong spot · ⬜ not in word</div></div>');
    } else {
      stageWithSide(qHead(q) + '<div class="card qcard slideup">' + esc(q.text) + "</div>" +
        '<div class="getready">' + AVATARS.parade(4) + '<div class="big">Get ready…</div></div>');
    }
    renderLB({ answered: true });
  }

  function timerHtml() {
    return '<div class="timerbox"><div class="ring" id="ring"><svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="45"/>' +
      '<circle class="bar" cx="50" cy="50" r="45" stroke-dasharray="283" stroke-dashoffset="0"/></svg><div class="num">' + curQ().secs + "</div></div>" +
      '<div class="answered"><b id="acount">0</b>answered</div><div class="hurry hidden" id="hurry">Everyone\'s in!<br>Last chance to switch</div><button class="btn ghost" id="primary">Skip ⏭</button></div>';
  }

  function renderQuestionOpen() {
    var q = curQ(), body;
    if (q.type === "mc" || q.type === "tf") {
      body = '<div class="tiles' + (q.options.length === 2 ? " two" : "") + '" id="tiles">' + q.options.map(function (o, i) {
        return '<div class="tile c-' + q.colors[i] + ' pop" style="animation-delay:' + i * 0.07 + 's"><span class="shape">' + U.SHAPES[i] +
          '</span><span class="label">' + esc(o) + "</span></div>"; }).join("") + "</div>";
      stageWithSide(qHead(q) + '<div class="card qcard">' + esc(q.text) + '</div><div class="qbody">' + timerHtml() + body + "</div>");
    } else if (q.type === "estimate") {
      body = '<div class="estimate-wait">' + AVATARS.parade(5) + '<div class="psub">Type your best guess on your phone' + (q.unit ? " (in " + esc(q.unit === "$" ? "dollars" : q.unit) + ")" : "") + ".</div></div>";
      stageWithSide(qHead(q) + '<div class="card qcard">' + esc(q.text) + '</div><div class="qbody">' + timerHtml() + body + "</div>");
    } else if (q.type === "word") {
      stageWithSide(qHead(q) + '<div class="card qcard wordclue">🔤 Clue: ' + esc(q.clue) + "</div>" +
        '<div class="qbody">' + timerHtml() + '<div class="wordboard" id="wboard"></div></div>');
      renderWordBoard();
    }
    $("#primary").onclick = endQuestion;
    updateAnsweredCount(); renderLB({ answered: true });
  }

  function updateAnsweredCount() {
    var el = $("#acount"); if (!el) return;
    var q = curQ();
    var n = q.type === "word"
      ? Object.keys(game.words).filter(function (k) { return game.words[k].done; }).length
      : Object.keys(game.answers).length;
    el.textContent = n + "/" + onlineList().length;
  }

  function maybeAllDone() {
    var on = onlineList(); if (!on.length) return;
    var q = curQ();
    var done = on.every(function (p) {
      return q.type === "word" ? (game.words[p.pid] && game.words[p.pid].done) : !!game.answers[p.pid];
    });
    if (!done) return;
    if (q.type === "word") { setTimeout(function () { if (game.phase === "question") endQuestion(); }, 900); return; }
    var grace = 5000, left = game.endAt - Date.now();
    if (left > grace + 500 && !game.hurried) {
      game.hurried = true; game.endAt = Date.now() + grace;
      broadcast({ t: "hurry", idx: game.idx, msLeft: grace });
      var h = $("#hurry"); if (h) h.classList.remove("hidden");
    }
  }

  function handleAnswer(p, m) {
    if (game.phase !== "question" || m.idx !== game.idx) return;
    var prev = game.answers[p.pid];
    var q = curQ(), a = { t: Date.now() - game.openAt };
    if (q.type === "mc" || q.type === "tf") {
      var c = Number(m.choice); if (!(c >= 0 && c < q.options.length)) return;
      a.choice = c;
    } else if (q.type === "estimate") {
      var v = Number(String(m.value).replace(/[^0-9.\-]/g, "")); if (!isFinite(v)) return;
      a.value = v;
    } else return;
    if (prev && prev.choice === a.choice && prev.value === a.value) return;
    a.changes = prev ? (prev.changes || 0) + 1 : 0;
    game.answers[p.pid] = a;
    send(p, { t: "locked", choice: a.choice, value: a.value });
    updateAnsweredCount(); renderLB({ answered: true });
    if (!prev) maybeAllDone();
  }

  function handleWordGuess(p, m) {
    var q = curQ();
    if (game.phase !== "question" || q.type !== "word" || m.idx !== game.idx) return;
    var w = game.words[p.pid] = game.words[p.pid] || { rows: [], done: false, solved: false };
    if (w.done) return;
    var g = String(m.guess || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (g.length !== 5) return;
    var pat = U.scoreWord(g, q.word);
    w.rows.push({ g: g, p: pat });
    if (pat === "GGGGG") { w.solved = true; w.done = true; w.t = Date.now() - game.openAt; w.order = Object.keys(game.words).filter(function (k) { return game.words[k].solved; }).length; }
    else if (w.rows.length >= C.maxGuesses) w.done = true;
    send(p, { t: "wres", guess: g, pat: pat, solved: w.solved, done: w.done, n: w.rows.length });
    renderWordBoard(); updateAnsweredCount(); renderLB({ answered: true });
    if (w.solved) Sound.join();
    maybeAllDone();
  }

  function renderWordBoard() {
    var el = $("#wboard"); if (!el) return;
    var ps = list().sort(function (a, b) {
      var wa = game.words[a.pid], wb = game.words[b.pid];
      var sa = wa && wa.solved ? wa.order : 999, sb = wb && wb.solved ? wb.order : 999;
      return sa - sb || a.joinedAt - b.joinedAt;
    });
    el.innerHTML = ps.map(function (p) {
      var w = game.words[p.pid] || { rows: [] }, cells = "";
      for (var r = 0; r < C.maxGuesses; r++) for (var c = 0; c < 5; c++) {
        var row = w.rows[r]; cells += "<i" + (row ? ' class="' + row.p[c] + '"' : "") + "></i>";
      }
      return '<div class="wcard' + (w.solved ? " solved" : "") + '"><span class="av' + (w.solved ? " bob" : "") + '">' + AVATARS.svg(p.avatar) + '</span><span class="nm">' + esc(p.name) + '</span><div class="mini">' + cells + "</div></div>";
    }).join("");
  }

  /* ------------------------------------------------------------ scoring + reveal */
  function endQuestion() {
    if (!game || game.phase !== "question") return;
    stopTick();
    game.phase = "reveal";
    var q = curQ(), counts = (q.options || []).map(function () { return 0; });
    var closestDiff = Infinity;
    if (q.type === "estimate") Object.keys(game.answers).forEach(function (pid) {
      closestDiff = Math.min(closestDiff, Math.abs(game.answers[pid].value - q.answer));
    });

    list().forEach(function (p) {
      var a = game.answers[p.pid], w = game.words[p.pid], pts = 0, grade = "none", yours = null, note = "";
      if (q.type === "mc" || q.type === "tf") {
        if (a) {
          counts[a.choice]++; yours = q.options[a.choice];
          if (a.choice === q.correct) {
            p.streak++;
            pts = Math.round(1000 * (1 - Math.min(1, a.t / (q.secs * 1000)) / 2));
            if (p.streak >= 2) { var b = Math.min(p.streak - 1, 5) * 100; pts += b; note = "🔥 Streak bonus +" + b; }
            grade = "good";
          } else { p.streak = 0; grade = "bad"; }
        } else p.streak = 0;
      } else if (q.type === "estimate") {
        if (a) {
          var diff = Math.abs(a.value - q.answer), close = Math.max(0, 1 - diff / q.tolerance);
          pts = Math.round(1000 * close);
          if (diff === closestDiff) { pts += 200; note = "🎯 Closest guess! +200"; }
          yours = U.fmtNum(a.value, q);
          grade = close >= 0.75 || diff === closestDiff ? "good" : close > 0 ? "meh" : "bad";
          if (grade === "good") p.streak++; else p.streak = 0;
        } else p.streak = 0;
      } else if (q.type === "word") {
        if (w && w.solved) {
          pts = 1200 - (w.rows.length - 1) * 150; grade = "good"; p.streak++;
          if (w.order === 1) { pts += 200; note = "⚡ First to solve! +200"; }
          yours = w.rows.length + "/" + C.maxGuesses;
        } else { p.streak = 0; grade = w ? "bad" : "none"; }
      }
      p.lastGain = pts; p.score += pts;
      p._grade = grade; p._yours = yours; p._note = note;
    });

    var correctText = q.type === "estimate" ? U.fmtNum(q.answer, q) : q.type === "word" ? q.word : q.options[q.correct];
    var total = list().length;
    list().forEach(function (p) {
      p.lastResult = { t: "result", idx: game.idx, type: q.type, grade: p._grade, pts: p.lastGain, score: p.score,
        rank: rankOf(p.pid), of: total, streak: p.streak, correctText: correctText, yours: p._yours, note: p._note,
        last: game.idx === game.questions.length - 1, sdNext: !!game.sdOn };
      send(p, p.lastResult);
    });
    Sound.chime();
    renderReveal(q, counts, correctText);
    save();
  }

  function renderReveal(q, counts, correctText) {
    var html = qHead(q), last = game.idx === game.questions.length - 1;
    if (q.type === "mc" || q.type === "tf") {
      var max = Math.max.apply(null, counts.concat([1]));
      html += '<div class="card qcard" style="font-size:1.6em">' + esc(q.text) + "</div>" +
        '<div class="bars">' + counts.map(function (n, i) {
          return '<div class="b c-' + q.colors[i] + '" style="height:' + (1.6 + (n / max) * 3.9) + 'em;' + (i === q.correct ? "" : "opacity:.35") + '">' + n + "</div>";
        }).join("") + "</div>" +
        '<div class="tiles' + (q.options.length === 2 ? " two" : "") + '" style="flex:1">' + q.options.map(function (o, i) {
          return '<div class="tile c-' + q.colors[i] + (i === q.correct ? " correct" : " dim") + '"><span class="shape">' + U.SHAPES[i] + '</span><span class="label">' + esc(o) + "</span></div>";
        }).join("") + "</div>";
    } else if (q.type === "estimate") {
      var guesses = Object.keys(game.answers).map(function (pid) { return { p: players[pid], v: game.answers[pid].value }; }).filter(function (g) { return g.p; });
      var lo = q.answer - q.tolerance * 1.2, hi = q.answer + q.tolerance * 1.2;
      var pos = function (v) { return Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)); };
      guesses.sort(function (a, b) { return Math.abs(a.v - q.answer) - Math.abs(b.v - q.answer); });
      html += '<div class="card qcard" style="font-size:1.6em">' + esc(q.text) + "</div>" +
        '<div class="numline"><div class="axis"></div>' +
        '<div class="anslbl" style="left:' + pos(q.answer) + '%">' + esc(correctText) + "</div>" +
        '<div class="ans" style="left:' + pos(q.answer) + '%"></div>' +
        guesses.map(function (g) { return '<div class="dot" data-left="' + pos(g.v) + '" style="left:' + (pos(g.v) < 50 ? 0 : 100) + '%" title="' + esc(g.p.name) + '">' + AVATARS.svg(g.p.avatar) + "</div>"; }).join("") +
        '<div class="edge" style="left:0">≤ ' + esc(U.fmtNum(Math.round(lo), q)) + '</div><div class="edge" style="right:0">≥ ' + esc(U.fmtNum(Math.round(hi), q)) + "</div></div>" +
        '<div class="closest">' + guesses.slice(0, 4).map(function (g, i) {
          return '<div class="ptag pop" style="animation-delay:' + (0.6 + i * 0.12) + 's"><span class="av">' + AVATARS.svg(g.p.avatar) + "</span>" + esc(g.p.name) + "<em>" + esc(U.fmtNum(g.v, q)) + "</em></div>";
        }).join("") + (guesses.length ? "" : '<div class="psub">No guesses this time!</div>') + "</div>";
    } else if (q.type === "word") {
      var solvers = list().filter(function (p) { return game.words[p.pid] && game.words[p.pid].solved; })
        .sort(function (a, b) { return game.words[a.pid].order - game.words[b.pid].order; });
      html += '<div class="getready" style="flex:none;padding:1em 0"><div class="wordreveal">' + q.word.split("").map(function (ch, i) {
        return '<span style="animation-delay:' + i * 0.12 + 's">' + ch + "</span>"; }).join("") + "</div>" +
        '<div class="psub">' + esc(q.clue) + "</div></div>" +
        '<div class="closest">' + (solvers.length ? solvers.slice(0, 8).map(function (p, i) {
          return '<div class="ptag pop" style="animation-delay:' + (0.6 + i * 0.1) + 's"><span class="av">' + AVATARS.svg(p.avatar) + "</span>" + esc(p.name) + "<em>" + game.words[p.pid].rows.length + "/" + C.maxGuesses + "</em></div>";
        }).join("") : '<div class="psub">Nobody cracked it. Tough market!</div>') + "</div>" +
        '<div class="wordboard" id="wboard" style="margin-top:1em"></div>';
    }
    if (q.explain) html += '<div class="explain slideup">💡 ' + esc(q.explain) + "</div>";
    html += '<div class="nextbar"><button class="btn big" id="primary">' + (last ? (game.sdOn ? "Sudden Death 💀" : "Final results 🏆") : "Next question ▶") + "</button></div>";

    // keep the old leaderboard order for the FLIP animation
    var prevOrder = captureLB();
    stageWithSide(html);
    if (q.type === "word") renderWordBoard();
    renderLB({ gains: true, prev: prevOrder, from: true });
    $("#primary").onclick = function () { last ? (game.sdOn ? startSuddenDeath() : showFinal()) : nextQuestion(); };
    setTimeout(function () {
      Array.prototype.forEach.call(document.querySelectorAll(".numline .dot"), function (d) { d.style.left = d.dataset.left + "%"; });
    }, 80);
  }

  /* ------------------------------------------------------------ leaderboard */
  var lastLBOrder = [];
  function captureLB() { return lastLBOrder.slice(); }

  function renderLB(opts) {
    opts = opts || {};
    var ol = $("#lbol"); if (!ol) return;
    var r = ranked(), maxRows = Math.max(4, Math.floor((ol.clientHeight || 400) / (ol.firstElementChild ? ol.firstElementChild.offsetHeight + 4 : 44)));
    var show = r.slice(0, Math.min(maxRows, 12));
    var q = curQ();
    var rowHtml = function (p, i) {
      var answered = opts.answered && q && (q.type === "word" ? game.words[p.pid] && game.words[p.pid].done : game.answers && game.answers[p.pid]);
      return '<span class="rk">' + rankOf(p.pid) + '</span><span class="av">' + AVATARS.svg(p.avatar) + '</span><span class="nm">' + esc(p.name) +
        (p.streak >= 2 ? ' <span class="streak">🔥' + p.streak + "</span>" : "") + "</span>" +
        (opts.gains && p.lastGain ? '<span class="gain' + (p.lastGain < 0 ? " neg" : "") + '">' + (p.lastGain > 0 ? "+" : "") + p.lastGain + "</span>" : "") +
        (answered ? '<span class="ok">✓</span>' : "") +
        '<span class="sc">' + p.score.toLocaleString() + "</span>";
    };
    if (opts.from && opts.prev && opts.prev.length) {
      // FLIP: render in old order with old scores feel, then move to new order
      var prevIdx = {}; opts.prev.forEach(function (pid, i) { prevIdx[pid] = i; });
      ol.innerHTML = show.map(function (p, i) { return '<li data-pid="' + p.pid + '">' + rowHtml(p, i) + "</li>"; }).join("");
      var lis = ol.children, h = lis[0] ? lis[0].offsetHeight + 4 : 40;
      Array.prototype.forEach.call(lis, function (li, i) {
        var from = prevIdx[li.dataset.pid]; if (from == null) from = show.length;
        li.style.transition = "none"; li.style.transform = "translateY(" + (from - i) * h + "px)";
      });
      ol.offsetHeight; // reflow
      setTimeout(function () {
        Array.prototype.forEach.call(lis, function (li) { li.style.transition = ""; li.style.transform = ""; });
      }, 450);
    } else {
      ol.innerHTML = show.map(function (p, i) { return '<li data-pid="' + p.pid + '">' + rowHtml(p, i) + "</li>"; }).join("");
    }
    Array.prototype.forEach.call(ol.children, function (li) { li.style.marginBottom = "4px"; li.style.cursor = "pointer"; li.title = "Click to remove player"; li.onclick = function () { confirmKick(li.dataset.pid); }; });
    $("#lbcount").textContent = r.length ? r.length + " playing" : "";
    $("#lbmore").textContent = r.length > show.length ? "+ " + (r.length - show.length) + " more" : "";
    if (!r.length) ol.innerHTML = '<div style="text-align:center;padding:1em 0">' + AVATARS.parade(3) + '<div class="hint" style="color:var(--muted)">No players yet</div></div>';
    lastLBOrder = r.map(function (p) { return p.pid; });
  }


  /* ------------------------------------------------------------ SUDDEN DEATH */
  var SD_SECS = C.suddenDeathSeconds || 60, SD_FINISH = C.suddenDeathFinish || 10;
  var COMBINE_COLORS = ["#e5484d", "#2f7cf6", "#22a861", "#f2a516", "#8e5cf6", "#ff7a2f", "#14b8a6", "#ec4899"];
  function sdPool() {
    var p = (window.SUDDEN_DEATH_POOL || []).slice();
    if (p.length < 20) p = p.concat(QUESTION_POOL.filter(function (q) { return q.type === "mc" || q.type === "tf"; }));
    return p;
  }
  function sdEnsure(p) {
    var s = game.sd.players[p.pid];
    if (!s) {
      var n = sdPool().length, order = [];
      for (var i = 0; i < n; i++) order.push(i);
      s = game.sd.players[p.pid] = { progress: 0, correct: 0, wrong: 0, gain: 0, order: U.shuffle(order), pos: 0, cur: null, done: false, place: 0,
        color: COMBINE_COLORS[Object.keys(game.sd.players).length % COMBINE_COLORS.length] };
    }
    return s;
  }
  function startSuddenDeath() {
    stopTick();
    var now = Date.now();
    game.phase = "sdintro";
    game.sd = { players: {}, finishCount: 0, startAt: now + 4000, endAt: now + 4000 + SD_SECS * 1000, qid: 0 };
    list().forEach(function (p) { sdEnsure(p); p.lastGain = 0; });
    broadcast({ t: "sdintro", ms: 4000, secs: SD_SECS, finish: SD_FINISH });
    renderSD();
    Sound.fanfare();
    var lastSec = null;
    tickTimer = setInterval(function () {
      var now = Date.now(), clock = $("#sdclock");
      if (game.phase === "sdintro") {
        if (clock) clock.textContent = "Starting in " + Math.ceil((game.sd.startAt - now) / 1000) + "…";
        if (now >= game.sd.startAt) {
          game.phase = "sd"; Sound.go();
          list().forEach(function (p) { sdNextQ(p); });
        }
      } else if (game.phase === "sd") {
        var left = Math.max(0, game.sd.endAt - now), secs = Math.ceil(left / 1000);
        if (clock) { clock.textContent = Math.floor(secs / 60) + ":" + ("0" + (secs % 60)).slice(-2); clock.classList.toggle("low", secs <= 10); }
        if (secs !== lastSec && secs <= 5 && secs > 0) Sound.tick();
        lastSec = secs;
        if (left <= 0) endSuddenDeath();
      }
    }, 100);
    save();
  }
  function sdNextQ(p) {
    if (!game || game.phase !== "sd") return;
    var s = sdEnsure(p); if (s.done || s.cur) return;
    var pool = sdPool(), q = pool[s.order[s.pos % pool.length]]; s.pos++;
    var cur = { id: ++game.sd.qid, text: q.q };
    if (q.type === "tf") { cur.options = ["True", "False"]; cur.correct = q.answer ? 0 : 1; cur.colors = ["blue", "red"]; }
    else {
      var order = U.shuffle(q.options.map(function (_, i) { return i; }));
      cur.options = order.map(function (i) { return q.options[i]; }); cur.correct = order.indexOf(q.answer); cur.colors = U.COLORS.slice(0, 4);
    }
    s.cur = cur;
    send(p, { t: "sdq", id: cur.id, text: cur.text, options: cur.options, colors: cur.colors,
      msLeft: Math.max(0, game.sd.endAt - Date.now()), secs: SD_SECS, progress: s.progress, finish: SD_FINISH });
  }
  function sdAnswer(p, m) {
    if (!game || game.phase !== "sd") return;
    var s = sdEnsure(p);
    if (!s.cur || m.id !== s.cur.id || s.done) return;
    var cur = s.cur; s.cur = null;
    var ok = Number(m.choice) === cur.correct;
    if (ok) {
      s.correct++; s.progress++;
      if (s.progress >= SD_FINISH) {
        s.done = true; s.place = ++game.sd.finishCount;
        var bonus = [500, 300, 200][s.place - 1] || 100; s.bonus = bonus;
        send(p, { t: "sdr", ok: true, progress: s.progress, finish: SD_FINISH });
        send(p, { t: "sddone", place: s.place, bonus: bonus });
        Sound.chime();
        var allDone = onlineList().every(function (q) { return sdEnsure(q).done; });
        if (allDone) setTimeout(function () { if (game.phase === "sd") endSuddenDeath(); }, 1500);
      } else {
        send(p, { t: "sdr", ok: true, progress: s.progress, finish: SD_FINISH });
        setTimeout(function () { sdNextQ(p); }, 450);
      }
    } else {
      s.wrong++; s.progress = Math.max(0, s.progress - 1);
      send(p, { t: "sdr", ok: false, progress: s.progress, finish: SD_FINISH, correctText: cur.options[cur.correct] });
      setTimeout(function () { sdNextQ(p); }, 1600);   // sputter penalty
    }
    sdMove(p.pid, ok);
  }

  function combineSvg(p, color) {
    var av = AVATARS.inner(p.avatar);
    return '<svg class="combine-svg" viewBox="0 0 200 110" aria-hidden="true">' +
      '<path d="M66 24 L12 6" stroke="#2b2140" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M66 24 L12 6" stroke="' + color + '" stroke-width="3.5" stroke-linecap="round"/>' +
      '<rect x="92" y="2" width="7" height="20" rx="2" fill="#2b2140"/>' +
      '<rect x="48" y="18" width="54" height="22" rx="5" fill="#ffffff" fill-opacity=".55" stroke="#2b2140" stroke-width="3"/>' +
      '<rect x="36" y="34" width="122" height="50" rx="10" fill="' + color + '" stroke="#2b2140" stroke-width="3.5"/>' +
      '<rect x="44" y="44" width="36" height="7" rx="3" fill="#fff" opacity=".35"/>' +
      '<rect x="110" y="6" width="46" height="44" rx="8" fill="#d9f2ff" stroke="#2b2140" stroke-width="3.5"/>' +
      '<svg x="113" y="9" width="40" height="40" viewBox="0 0 100 100">' + av + '</svg>' +
      '<rect x="156" y="64" width="40" height="26" rx="4" fill="#f2c94c" stroke="#2b2140" stroke-width="3.5"/>' +
      '<g class="reel"><circle cx="176" cy="58" r="15" fill="none" stroke="#2b2140" stroke-width="3"/>' +
        '<path d="M176 43 V73 M161 58 H191 M165 47 L187 69 M187 47 L165 69" stroke="#2b2140" stroke-width="2.5"/></g>' +
      '<g class="wheel w-back"><circle cx="62" cy="88" r="14" fill="#3b3350" stroke="#2b2140" stroke-width="3"/><circle cx="62" cy="88" r="5" fill="#cfcfd8"/><path d="M62 76 V100 M50 88 H74" stroke="#cfcfd8" stroke-width="2"/></g>' +
      '<g class="wheel w-front"><circle cx="128" cy="84" r="22" fill="#3b3350" stroke="#2b2140" stroke-width="3"/><circle cx="128" cy="84" r="8" fill="#cfcfd8"/><path d="M128 64 V104 M108 84 H148 M114 70 L142 98 M142 70 L114 98" stroke="#cfcfd8" stroke-width="2"/></g>' +
      "</svg>";
  }
  var sdLanes = {};
  function sdFieldHtml() {
    var ps = list().sort(function (a, b) { return a.joinedAt - b.joinedAt; });
    return ps.map(function (p) {
      var s = sdEnsure(p);
      return '<div class="lane' + (s.done ? " done" : "") + '" data-pid="' + esc(p.pid) + '" style="--p:' + (s.progress / SD_FINISH) + ';--cc:' + s.color + '">' +
        '<div class="cut"></div><div class="finish"></div>' +
        '<div class="lname"><span class="ln">' + esc(p.name) + '</span><b class="lscore">' + (s.place ? "🏁 #" + s.place : s.progress + "/" + SD_FINISH) + "</b></div>" +
        '<div class="combine">' + combineSvg(p, s.color) + '<div class="smoke"></div></div></div>';
    }).join("");
  }
  function renderSDField() {
    var f = $("#field"); if (!f) return;
    f.innerHTML = sdFieldHtml();
    var n = Math.max(1, list().length);
    var lh = Math.max(22, Math.min(110, (f.clientHeight - 4) / n - 3));
    f.style.setProperty("--lh", lh + "px");
    sdLanes = {};
    Array.prototype.forEach.call(f.children, function (el) { sdLanes[el.dataset.pid] = el; });
  }
  function renderSD() {
    stage.innerHTML = '<div class="main sdmain">' +
      '<div class="sdhead"><div class="sdtitle">💀 Sudden Death</div><div class="sdclock" id="sdclock"></div>' +
      '<div class="sdhint">Right answer = drive forward · Wrong answer = sputter back<br>First to the 🏁 wins a bonus!</div></div>' +
      '<div class="field" id="field"></div>' +
      '<div class="nextbar"><button class="btn ghost" id="primary">End Sudden Death ⏹</button></div></div>';
    renderSDField();
    $("#primary").onclick = endSuddenDeath;
  }
  function sdMove(pid, ok) {
    var el = sdLanes[pid]; if (!el) return;
    var s = game.sd.players[pid];
    el.style.setProperty("--p", s.progress / SD_FINISH);
    el.querySelector(".lscore").textContent = s.done ? "🏁 #" + s.place : s.progress + "/" + SD_FINISH;
    var c = el.querySelector(".combine");
    c.classList.remove("go", "sputter"); void c.offsetWidth;
    c.classList.add(ok ? "go" : "sputter");
    if (!ok) {
      var sm = el.querySelector(".smoke");
      for (var i = 0; i < 5; i++) {
        var puff = document.createElement("i");
        puff.style.setProperty("--dx", (Math.random() * 30 - 22).toFixed(0) + "px");
        puff.style.animationDelay = (i * 0.12) + "s";
        sm.appendChild(puff);
        setTimeout(function (x) { return function () { x.remove(); }; }(puff), 1800);
      }
      Sound.beep(110, 0.25, "sawtooth", 0.05); Sound.beep(90, 0.3, "sawtooth", 0.05, 0.15);
    }
    if (s.done) el.classList.add("done");
  }

  function endSuddenDeath() {
    if (!game || (game.phase !== "sd" && game.phase !== "sdintro")) return;
    stopTick();
    game.phase = "sdreveal";
    var total = list().length;
    list().forEach(function (p) {
      var s = sdEnsure(p);
      s.gain = s.progress * 100 + (s.bonus || 0);   // points follow the race: 100 per row + finish bonus
      p.score += s.gain; p.lastGain = s.gain;
    });
    list().forEach(function (p) {
      var s = sdEnsure(p);
      p.lastResult = { t: "result", type: "sd", grade: s.progress > 0 ? "good" : s.correct + s.wrong ? "bad" : "none", pts: p.lastGain, score: p.score,
        rank: rankOf(p.pid), of: total, streak: 0, correctText: "", place: s.place,
        note: s.correct + " right · " + s.wrong + " wrong" + (s.place ? " · 🏁 finished #" + s.place : ""), last: true };
      send(p, p.lastResult);
    });
    Sound.chime();
    var prevOrder = captureLB();
    var ranked = list().map(function (p) { return { p: p, s: game.sd.players[p.pid] }; })
      .sort(function (a, b) { return (a.s.place || 99) - (b.s.place || 99) || b.s.progress - a.s.progress || b.s.correct - a.s.correct; });
    stageWithSide('<div class="sdhead"><div class="sdtitle">💀 Sudden Death: results</div></div>' +
      '<div class="field frozen" id="field"></div>' +
      '<div class="closest">' + ranked.slice(0, 5).map(function (r, i) {
        return '<div class="ptag pop" style="animation-delay:' + (0.3 + i * 0.12) + 's"><span class="av">' + AVATARS.svg(r.p.avatar) + "</span>" + (i + 1) + ". " + esc(r.p.name) +
          "<em>" + (r.s.place ? "🏁 " : r.s.progress + "/" + SD_FINISH + " ") + "+" + r.p.lastGain + "</em></div>";
      }).join("") + "</div>" +
      '<div class="nextbar"><button class="btn big" id="primary">Final results 🏆</button></div>');
    renderSDField();
    renderLB({ gains: true, prev: prevOrder, from: true });
    $("#primary").onclick = showFinal;
    save();
  }

  /* ------------------------------------------------------------ final */
  function finalMsg(p) { return { t: "final", rank: rankOf(p.pid), of: list().length, score: p.score, name: p.name }; }

  function showFinal() {
    stopTick();
    game.phase = "final";
    updateJoinChip();
    var r = ranked(), top = r.slice(0, 3);
    var order = [1, 0, 2].filter(function (i) { return top[i]; });
    stage.innerHTML = '<div class="final">' +
      '<h1 class="pop">🏆 Final Results</h1>' +
      '<div class="podium">' + order.map(function (i, k) {
        var p = top[i];
        return '<div class="pod p' + (i + 1) + ' slideup" style="animation-delay:' + (1.2 - i * 0.5) + 's"><span class="av bob">' + AVATARS.svg(p.avatar) + '</span><div class="nm">' + esc(p.name) + '</div><div class="sc">' + p.score.toLocaleString() + ' pts</div><div class="block">' + (i + 1) + "</div></div>";
      }).join("") + "</div>" +
      (r.length > 3 ? '<div class="restlist">' + r.slice(3, 30).map(function (p) {
        return '<div class="ptag"><span class="av">' + AVATARS.svg(p.avatar) + "</span>" + rankOf(p.pid) + ". " + esc(p.name) + ' <em style="font-style:normal;color:var(--muted)">' + p.score.toLocaleString() + "</em></div>"; }).join("") + "</div>" : "") +
      '<div class="lobby-actions"><button class="btn big" id="primary">Play again ↻</button><button class="btn ghost" id="toLobby">Back to lobby</button></div>' +
      "</div>";
    list().forEach(function (p) { send(p, finalMsg(p)); });
    Sound.fanfare();
    setTimeout(function () {
      if (window.confetti) {
        confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 } });
        setTimeout(function () { confetti({ particleCount: 120, angle: 60, spread: 70, origin: { x: 0 } }); confetti({ particleCount: 120, angle: 120, spread: 70, origin: { x: 1 } }); }, 600);
      }
    }, 1300);
    $("#primary").onclick = function () { if (list().length) startGame(); else renderLobby(); };
    $("#toLobby").onclick = function () { renderLobby(); };
    save();
  }

  /* Resume after an accidental refresh */
  function renderStandings() {
    stageWithSide('<div class="getready">' + AVATARS.parade(5) +
      '<div class="big">Game paused</div><div class="psub">Room ' + code + " is back open. Players will reconnect automatically.</div>" +
      '<button class="btn big" id="primary">Continue ▶</button></div>');
    renderLB({});
    $("#primary").onclick = nextQuestion;
  }

  /* ------------------------------------------------------------ boot */
  function heartbeat() {
    var now = Date.now(), changed = false;
    list().forEach(function (p) {
      var on = !!(p.conn && p.conn.open) && now - (p.lastSeen || 0) < 13000;
      if (on !== p.online) { p.online = on; changed = true; }
    });
    if (changed) refreshPlayersUI();
  }

  function renderHome(saved) {
    stage.innerHTML = '<div class="home">' + AVATARS.parade(6) +
      "<h1>" + esc(C.title) + "</h1><p>" + esc(C.tagline) + "</p>" +
      '<div class="lobby-actions"><button class="btn big" id="primary">Host a game on this screen ▶</button>' +
      (saved ? '<button class="btn ghost" id="resume">Resume room ' + esc(saved.code) + "</button>" : "") + "</div>" +
      '<p class="hint">Players: open <b>' + esc(shortUrl()) + "</b> on your phone.</p></div>";
    $("#primary").onclick = function () {
      sessionStorage.removeItem(SAVE_KEY);
      players = {}; banned = {};
      stage.innerHTML = '<div class="home">' + AVATARS.parade(5) + "<p>Opening a room…</p></div>";
      openRoom(newCode(), 0, renderLobby);
    };
    if (saved) $("#resume").onclick = function () { resume(saved); };
  }

  function resume(saved) {
    players = {};
    Object.keys(saved.players || {}).forEach(function (k) {
      var p = saved.players[k]; players[k] = Object.assign(p, { online: false, lastSeen: 0, joinedAt: Date.now(), conn: null });
    });
    banned = saved.banned || {};
    stage.innerHTML = '<div class="home">' + AVATARS.parade(5) + "<p>Re-opening room " + esc(saved.code) + "…</p></div>";
    openRoom(saved.code, 0, function () {
      if (saved.game && saved.game.phase !== "lobby" && saved.game.phase !== "final" && saved.game.questions) {
        game = { gid: saved.game.gid, questions: saved.game.questions, idx: saved.game.idx, phase: "standings", answers: {}, words: {} };
        if (saved.game.phase === "ready" || saved.game.phase === "question") game.idx = Math.max(-1, game.idx - 1); // replay interrupted question
        else if (/^sd/.test(saved.game.phase)) game.idx = game.questions.length - 1; // sudden death interrupted: continue to final
        updateJoinChip(); renderStandings();
      } else renderLobby();
    });
  }

  function init() {
    document.title = C.title;
    $("#title").textContent = C.title;
    var mute = $("#mute");
    var setMuteIcon = function () { mute.textContent = Sound.muted ? "🔇" : "🔊"; };
    setMuteIcon();
    mute.onclick = function () { Sound.muted = !Sound.muted; localStorage.setItem("bm-muted", Sound.muted ? "1" : "0"); setMuteIcon(); };
    var fs = function () { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); else document.exitFullscreen(); };
    $("#fs").onclick = fs;
    document.addEventListener("keydown", function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector(".modal-ov")) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowRight") {
        var b = $("#primary"); if (b && !b.disabled) { e.preventDefault(); b.click(); }
      } else if (e.key === "f" || e.key === "F") fs();
    });
    setInterval(heartbeat, 3000);
    window.addEventListener("beforeunload", function (e) {
      if (game && game.phase !== "lobby" && list().length) { e.preventDefault(); e.returnValue = ""; }
    });
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(SAVE_KEY) || "null"); } catch (e) { }
    if (saved && saved.code) { resume(saved); } else renderHome(null);
  }

  // exposed for automated testing only
  window.__host = { get players() { return players; }, get game() { return game; }, get code() { return code; } };
  init();
})();
