/* BULL MARKET — player / phone logic */
(function () {
  "use strict";
  var C = window.GAME_CONFIG, $ = U.$, esc = U.esc;
  var params = new URLSearchParams(location.search);
  var SKEY = "bm-player-v1";
  var sess = {};
  try { sess = JSON.parse(localStorage.getItem(SKEY) || "{}"); } catch (e) { }
  if (!sess.pid) sess.pid = "p" + Math.random().toString(36).slice(2) + Date.now().toString(36);

  var code = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "");
  var peer = null, conn = null, joined = false, kicked = false, lastPong = 0, connecting = false;
  var retryTimer = null, retryDelay = 1500, joinTimeout = null;
  var me = { name: sess.name || "", avatar: sess.avatar || AVATARS.random(), score: 0 };
  var q = null, openTimer = null, barTimer = null;
  var word = null; // {rows:[{g,p}], cur:"", pending:false, done:false, solved:false}

  var screen = $("#screen");
  function saveSess() { localStorage.setItem(SKEY, JSON.stringify(sess)); }
  saveSess();

  function setHeader() {
    var h = $("#phead");
    if (!joined) { h.classList.add("hidden"); return; }
    h.classList.remove("hidden");
    h.innerHTML = '<div class="me"><span class="av">' + AVATARS.svg(me.avatar) + "</span>" + esc(me.name) + '</div><div class="score">' + me.score.toLocaleString() + " pts</div>";
  }
  function show(html) { clearTimers(); screen.innerHTML = html; }
  function clearTimers() { clearTimeout(openTimer); clearInterval(barTimer); if (typeof sd !== "undefined") clearInterval(sd.ticker); }
  function banner(msg) {
    var b = $("#banner");
    if (!msg) { b.classList.add("hidden"); return; }
    b.textContent = msg; b.classList.remove("hidden");
  }
  function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } }

  /* ------------------------------------------------------------ JOIN */
  function renderJoin(err) {
    joined = false; setHeader();
    var picks = AVATARS.keys.map(function (k) {
      return '<button type="button" data-k="' + k + '" class="' + (k === me.avatar ? "sel" : "") + '" aria-label="' + AVATARS.name(k) + '">' + AVATARS.svg(k) + "</button>";
    }).join("");
    show('<div class="center" style="justify-content:flex-start;padding-top:8px">' +
      '<div class="logo" style="font-size:30px"><span class="mark">📈</span>' + esc(C.title) + "</div>" +
      '<form class="card joinform" id="jf" style="width:100%" autocomplete="off">' +
        '<label for="code">Game code</label><input class="field code" id="code" maxlength="4" inputmode="text" autocapitalize="characters" placeholder="ABCD" value="' + esc(code) + '">' +
        '<label for="nm">Your nickname</label><input class="field" id="nm" maxlength="16" placeholder="e.g. MarketMaven" value="' + esc(me.name) + '">' +
        '<label>Pick your animal</label><div class="avpick" id="avp">' + picks + "</div>" +
        '<div class="avname" id="avn">' + AVATARS.name(me.avatar) + "</div>" +
        '<div class="err-msg" id="err">' + esc(err || "") + "</div>" +
        '<button class="btn big" type="submit">Join game ▶</button>' +
      "</form></div>");
    $("#avp").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      me.avatar = b.dataset.k;
      Array.prototype.forEach.call($("#avp").children, function (x) { x.classList.toggle("sel", x === b); });
      $("#avn").textContent = AVATARS.name(me.avatar);
    };
    $("#jf").onsubmit = function (e) {
      e.preventDefault();
      var c = $("#code").value.toUpperCase().replace(/[^A-Z]/g, "");
      var n = U.cleanName($("#nm").value);
      if (c.length !== 4) return fail("Enter the 4-letter code from the big screen.");
      if (!n) return fail("Enter a nickname.");
      if (U.isBlocked(n)) return fail("Please choose a different nickname.");
      code = c; me.name = n;
      sess.name = n; sess.avatar = me.avatar; sess.code = c; saveSess();
      kicked = false;
      if (history.replaceState) history.replaceState(null, "", location.pathname + "?room=" + c + NET.passThrough());
      showConnecting(); connect();
    };
    function fail(msg) { var el = $("#err"); el.textContent = msg; el.parentNode.classList.remove("shake"); void el.offsetWidth; el.parentNode.classList.add("shake"); }
    if (!code) setTimeout(function () { $("#code").focus(); }, 50);
  }

  function showConnecting() {
    show('<div class="center">' + AVATARS.parade(4) + '<p class="ptitle">Joining…</p><p class="psub">Finding game ' + esc(code) + "</p></div>");
  }

  /* ------------------------------------------------------------ NETWORK */
  function connect() {
    if (connecting) return;
    connecting = true;
    clearTimeout(retryTimer); clearTimeout(joinTimeout);
    try { conn && conn.close(); } catch (e) { }
    try { peer && peer.destroy(); } catch (e) { }
    peer = new Peer(NET.peerOptions());
    var thisPeer = peer;
    joinTimeout = setTimeout(function () {
      if (thisPeer !== peer || (conn && conn.open)) return;
      connecting = false;
      if (!joined) renderJoin("Couldn't reach game " + code + ". Check the code and your Wi-Fi.");
      else scheduleRetry();
    }, 15000);
    peer.on("open", function () {
      if (thisPeer !== peer) return;
      conn = peer.connect(NET.peerId(code), { reliable: true, serialization: "json" });
      var thisConn = conn;
      conn.on("open", function () {
        connecting = false; clearTimeout(joinTimeout); retryDelay = 1500; lastPong = Date.now();
        thisConn.send({ t: "join", pid: sess.pid, name: me.name, avatar: me.avatar });
      });
      conn.on("data", function (m) { if (thisConn === conn) onData(m); });
      conn.on("close", function () { if (thisConn === conn) lost(); });
      conn.on("error", function () { if (thisConn === conn) lost(); });
    });
    peer.on("error", function (err) {
      if (thisPeer !== peer) return;
      connecting = false;
      if (err.type === "peer-unavailable") {
        clearTimeout(joinTimeout);
        if (!joined) renderJoin("No game found with code " + code + ". Check the big screen.");
        else scheduleRetry(); // host may be refreshing
      } else scheduleRetry();
    });
    peer.on("disconnected", function () { /* signalling dropped; data channel may still be fine */ });
  }

  function lost() {
    connecting = false;
    if (kicked) return;
    if (joined) { banner("Reconnecting…"); scheduleRetry(); }
  }
  function scheduleRetry() {
    if (kicked) return;
    clearTimeout(retryTimer);
    if (joined) banner("Reconnecting…");
    retryTimer = setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 1.5, 6000);
  }
  function send(m) { m.pid = sess.pid; try { if (conn && conn.open) { conn.send(m); return true; } } catch (e) { } return false; }

  setInterval(function () {
    if (!joined || kicked) return;
    send({ t: "ping" });
    if (Date.now() - lastPong > 14000 && !connecting) { lastPong = Date.now(); banner("Reconnecting…"); connect(); }
  }, 4000);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && joined && !kicked) {
      if (!(conn && conn.open) || Date.now() - lastPong > 8000) { lastPong = Date.now(); connect(); }
      else send({ t: "ping" });
    }
  });

  /* ------------------------------------------------------------ MESSAGES */
  function onData(m) {
    if (!m || !m.t) return;
    if (m.t !== "pong") lastPong = Date.now();
    switch (m.t) {
      case "pong": lastPong = Date.now(); banner(null); break;
      case "welcome":
        joined = true; banner(null);
        me.name = m.name; me.avatar = m.avatar; me.score = m.score || 0;
        sess.name = m.name; sess.code = code; saveSess(); setHeader();
        break;
      case "reject":
        kicked = /removed/i.test(m.reason || "");
        joined = false; try { conn.close(); } catch (e) { }
        if (kicked) { sess.pid = "p" + Math.random().toString(36).slice(2); saveSess(); }
        renderJoin(m.reason); break;
      case "lobby": renderLobby(); break;
      case "q": renderQuestion(m); break;
      case "locked": onLocked(m); break;
      case "hurry": hurry(m); break;
      case "sdintro": sdIntro(m); break;
      case "sdq": sdQuestion(m); break;
      case "sdr": sdResult(m); break;
      case "sddone": sdDone(m); break;
      case "wres": wordResult(m); break;
      case "wstate": wordRestore(m); break;
      case "result": renderResult(m); break;
      case "wait": me.score = m.score; setHeader(); renderWait(m); break;
      case "final": renderFinal(m); break;
    }
  }

  function renderLobby() {
    q = null; word = null;
    show('<div class="center"><div class="bigav sway">' + AVATARS.svg(me.avatar) + "</div>" +
      '<p class="ptitle">You\'re in, ' + esc(me.name) + "!</p>" +
      '<p class="psub">Watch the big screen. The game starts soon.</p>' +
      '<div style="margin-top:20px;font-size:12px">' + AVATARS.parade(5) + "</div></div>");
  }
  function renderWait(m) {
    show('<div class="center">' + AVATARS.parade(4) + '<p class="ptitle">Hang tight!</p>' +
      (m && m.rank ? '<p class="rankline">You\'re #' + m.rank + " of " + m.of + "</p>" : "") +
      '<p class="psub">Next question is coming up.</p></div>');
  }

  function timerBar(msLeft, total) {
    var start = Date.now(), el = $("#ptb");
    barTimer = setInterval(function () {
      var left = Math.max(0, msLeft - (Date.now() - start));
      if (el) el.style.width = (left / total * 100) + "%";
      if (left <= 0) clearInterval(barTimer);
    }, 100);
  }

  function renderQuestion(m) {
    q = m;
    var wkey = (m.gid || "") + ":" + m.idx;
    if (m.type === "word" && (!word || word.key !== wkey)) word = { key: wkey, rows: [], cur: "", pending: false, done: false, solved: false };
    var head = '<div class="pill" style="align-self:center">Question ' + (m.idx + 1) + " of " + m.total + "</div>";
    if (m.readyMs > 200) {
      var secs = Math.ceil(m.readyMs / 1000);
      show('<div class="center">' + head +
        '<div class="card pq" style="width:100%">' + (m.type === "word" ? "🔤 <b>Word Market!</b><br>Guess the 5-letter word.<br>Clue: " + esc(m.clue) : esc(m.text)) + "</div>" +
        '<div class="bigav bob" style="width:90px;height:90px">' + AVATARS.svg(me.avatar) + '</div><p class="ptitle" id="rd">Get ready… ' + secs + "</p></div>");
      var t0 = Date.now();
      barTimer = setInterval(function () {
        var s = Math.ceil((m.readyMs - (Date.now() - t0)) / 1000);
        var el = $("#rd"); if (el && s > 0) el.textContent = "Get ready… " + s;
      }, 200);
      openTimer = setTimeout(function () { var mm = Object.assign({}, m, { readyMs: 0 }); renderQuestion(mm); }, m.readyMs);
      return;
    }
    var total = m.secs * 1000;
    if (m.type === "mc" || m.type === "tf") {
      show(head + '<div class="card pq">' + esc(m.text) + '</div><div class="ptimer"><i id="ptb" style="width:' + (m.msLeft / total * 100) + '%"></i></div>' +
        '<div class="pstatus" id="pstat"></div>' +
        '<div class="pbtns' + (m.options.length === 2 ? " tf" : "") + '" id="pbtns">' + m.options.map(function (o, i) {
          return '<button class="c-' + m.colors[i] + '" data-i="' + i + '"><span class="shape">' + U.SHAPES[i] + "</span>" + esc(o) + "</button>";
        }).join("") + "</div>");
      Array.prototype.forEach.call(document.querySelectorAll(".pbtns button"), function (b) {
        b.onclick = function () {
          if (b.classList.contains("picked")) return;
          vibrate(30);
          send({ t: "answer", idx: m.idx, choice: +b.dataset.i });
          markPicked(+b.dataset.i);
        };
      });
      timerBar(m.msLeft, total);
    } else if (m.type === "estimate") {
      var unitLabel = m.unit === "$" ? "dollars" : m.unit;
      show(head + '<div class="card pq">' + esc(m.text) + '</div><div class="ptimer"><i id="ptb"></i></div>' +
        '<form id="ef" class="center" style="justify-content:flex-start;gap:14px"><p class="psub">🎯 Closest guess wins. Type a number:</p>' +
        '<div class="estin">' + (m.unit === "$" ? '<span class="unit">$</span>' : "") + '<input class="field" id="ev" inputmode="decimal" autocomplete="off" placeholder="?">' +
        (m.unit && m.unit !== "$" ? '<span class="unit">' + esc(unitLabel) + "</span>" : "") + "</div>" +
        '<div class="err-msg" id="err"></div><button class="btn big" type="submit" id="esub">Lock it in 🔒</button><div class="pstatus" id="pstat"></div></form>');
      var inp = $("#ev");
      inp.addEventListener("input", function () {
        var raw = inp.value.replace(/[^0-9.]/g, "");
        var parts = raw.split("."); if (parts.length > 2) raw = parts[0] + "." + parts.slice(1).join("");
        var intPart = raw.split(".")[0], dec = raw.indexOf(".") >= 0 ? "." + raw.split(".")[1] : "";
        inp.value = (intPart ? Number(intPart).toLocaleString("en-US") : "") + dec;
      });
      setTimeout(function () { inp.focus(); }, 50);
      $("#ef").onsubmit = function (e) {
        e.preventDefault();
        var v = inp.value.replace(/,/g, "");
        if (v === "" || isNaN(Number(v))) { $("#err").textContent = "Enter a number."; return; }
        send({ t: "answer", idx: m.idx, value: Number(v) });
        markEstimate(Number(v));
      };
      timerBar(m.msLeft, total);
    } else if (m.type === "word") {
      renderWord(m);
      timerBar(m.msLeft, total);
    }
  }

  function markPicked(i) {
    var box = $("#pbtns"); if (!box) return;
    Array.prototype.forEach.call(box.children, function (b) {
      var on = +b.dataset.i === i;
      b.classList.toggle("picked", on); b.classList.toggle("unpicked", !on);
    });
    var st = $("#pstat"); if (st) st.innerHTML = "🔒 Locked in. <b>Tap another answer to switch</b> while time's left.";
  }
  function markEstimate(v) {
    var st = $("#pstat"); if (!st || !q) return;
    st.innerHTML = "🔒 Locked in: <b>" + esc(U.fmtNum(v, { unit: q.unit })) + "</b><br>Type a new number to change it while time's left.";
    var b = $("#esub"); if (b) b.textContent = "Update guess ✏️";
  }
  function hurry(m) {
    if (!q || m.idx !== q.idx) return;
    clearInterval(barTimer); timerBar(m.msLeft, q.secs * 1000);
    var st = $("#pstat");
    if (st) st.innerHTML = "⏱ Everyone's in! <b>" + Math.round(m.msLeft / 1000) + " seconds</b> to switch.";
  }
  function onLocked(m) {
    if (m.choice != null && $("#pbtns")) markPicked(m.choice);
    else if (m.value != null && $("#ev")) { $("#ev").value = Number(m.value).toLocaleString("en-US"); markEstimate(m.value); }
  }

  function renderLocked(choice, color) {
    show('<div class="center">' +
      (choice ? '<div class="card pq ' + (color ? "c-" + color : "") + '" style="' + (color ? "color:#fff;" : "") + 'min-width:60%">' + esc(choice) + "</div>" : "") +
      '<p class="ptitle">Locked in! 🔒</p><p class="psub">Waiting for everyone else…</p>' +
      '<div style="margin-top:16px;font-size:13px">' + AVATARS.parade(4) + "</div></div>");
  }

  /* ------------------------------------------------------------ WORD ROUND */
  var KB = ["QWERTYUIOP", "ASDFGHJKL", "↵ZXCVBNM⌫"];
  function renderWord(m) {
    var rows = "";
    for (var r = 0; r < (m.maxGuesses || 6); r++) rows += '<div class="wrow" data-r="' + r + '"><span></span><span></span><span></span><span></span><span></span></div>';
    show('<div class="clue">🔤 Clue: <b>' + esc(m.clue) + '</b></div><div class="ptimer"><i id="ptb"></i></div>' +
      '<div class="wgrid" id="wg">' + rows + '</div><div class="err-msg" id="werr"></div>' +
      '<div class="kb" id="kb">' + KB.map(function (row) {
        return "<div>" + row.split("").map(function (k) {
          var wide = k === "↵" || k === "⌫";
          return '<button type="button" class="' + (wide ? "wide" : "") + '" data-k="' + k + '">' + (k === "↵" ? "ENTER" : k) + "</button>";
        }).join("") + "</div>";
      }).join("") + "</div>");
    $("#kb").onclick = function (e) { var b = e.target.closest("button"); if (b) key(b.dataset.k); };
    paintWord();
  }
  function key(k) {
    if (!word || word.done || word.pending) return;
    if (k === "⌫" || k === "Backspace") word.cur = word.cur.slice(0, -1);
    else if (k === "↵" || k === "Enter") {
      if (word.cur.length !== 5) { var g = $("#wg"); $("#werr").textContent = "Need 5 letters"; g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake"); return; }
      word.pending = true; send({ t: "wguess", idx: q.idx, guess: word.cur });
      var w0 = word; setTimeout(function () { if (w0 && w0.pending) w0.pending = false; }, 4000);
    } else if (/^[A-Z]$/i.test(k) && word.cur.length < 5) word.cur += k.toUpperCase();
    $("#werr").textContent = "";
    paintWord();
  }
  document.addEventListener("keydown", function (e) {
    if (q && q.type === "word" && $("#wg") && !e.metaKey && !e.ctrlKey) {
      if (e.key === "Enter" || e.key === "Backspace" || /^[a-z]$/i.test(e.key)) { e.preventDefault(); key(e.key.length === 1 ? e.key.toUpperCase() : e.key); }
    }
  });
  function paintWord() {
    var g = $("#wg"); if (!g || !word) return;
    var best = {};
    Array.prototype.forEach.call(g.children, function (rowEl, r) {
      var row = word.rows[r], cells = rowEl.children;
      for (var c = 0; c < 5; c++) {
        var ch = row ? row.g[c] : (r === word.rows.length ? word.cur[c] || "" : "");
        cells[c].textContent = ch;
        cells[c].className = row ? row.p[c] : (ch ? "filled" : "");
        if (row) cells[c].style.animationDelay = c * 0.08 + "s";
        if (row) { var s = row.p[c], prev = best[row.g[c]]; if (s === "G" || (s === "Y" && prev !== "G") || !prev) best[row.g[c]] = s; }
      }
    });
    Array.prototype.forEach.call(document.querySelectorAll("#kb button"), function (b) {
      var k = b.dataset.k; b.classList.remove("G", "Y", "X"); if (best[k]) b.classList.add(best[k]);
    });
    if (word.done) {
      $("#werr").innerHTML = word.solved ? '<span style="color:#7dffb0">Solved in ' + word.rows.length + "! 🎉 Waiting for others…</span>" : '<span style="color:#fff">Out of guesses. Answer comes up on the big screen!</span>';
    }
  }
  function wordResult(m) {
    if (!word) return;
    word.pending = false;
    if (word.rows.length < m.n) word.rows.push({ g: m.guess, p: m.pat });
    word.cur = ""; word.done = m.done; word.solved = m.solved;
    if (m.solved) vibrate([40, 60, 40]);
    paintWord();
  }
  function wordRestore(m) { if (!word) return; word.rows = m.rows || []; word.done = m.done; word.solved = m.solved; word.cur = ""; paintWord(); }


  /* ------------------------------------------------------------ SUDDEN DEATH */
  var sd = { end: 0, progress: 0, finish: 10, cur: null, busy: false, ticker: null };
  function sdTrack() {
    var pct = Math.min(100, sd.progress / sd.finish * 100);
    return '<div class="sdtrack"><div class="sdcut" style="width:' + pct + '%"></div><span class="sdme" style="left:' + pct + '%">🚜</span><span class="sdflag">🏁</span></div>' +
      '<div class="sdmeta"><span>' + sd.progress + " / " + sd.finish + ' to the finish</span><span id="sdt"></span></div>';
  }
  function sdClock() {
    clearInterval(sd.ticker);
    sd.ticker = setInterval(function () {
      var el = $("#sdt"); if (!el) return;
      var left = Math.max(0, Math.ceil((sd.end - Date.now()) / 1000));
      el.textContent = "⏱ " + left + "s";
      if (left <= 0) clearInterval(sd.ticker);
    }, 250);
  }
  function sdIntro(m) {
    q = null; word = null;
    sd.finish = m.finish; sd.progress = 0;
    show('<div class="center sdintro"><div class="sdskull pop">💀</div><p class="ptitle" style="font-size:34px">SUDDEN DEATH</p>' +
      '<p class="psub">' + m.secs + " seconds. Answer as many as you can!<br>✅ Right = drive forward · ❌ Wrong = sputter back</p>" +
      '<p class="ptitle" id="sdc"></p>' + AVATARS.parade(4) + "</div>");
    var t0 = Date.now();
    barTimer = setInterval(function () {
      var s = Math.ceil((m.ms - (Date.now() - t0)) / 1000), el = $("#sdc");
      if (el) el.textContent = s > 0 ? "Starting in " + s + "…" : "GO!";
    }, 200);
  }
  function sdQuestion(m) {
    q = null; sd.cur = m; sd.busy = false; sd.progress = m.progress; sd.finish = m.finish; sd.end = Date.now() + m.msLeft;
    show(sdTrack() +
      '<div class="card pq">' + esc(m.text) + "</div>" +
      '<div class="pbtns' + (m.options.length === 2 ? " tf" : "") + '" id="pbtns">' + m.options.map(function (o, i) {
        return '<button class="c-' + m.colors[i] + '" data-i="' + i + '"><span class="shape">' + U.SHAPES[i] + "</span>" + esc(o) + "</button>";
      }).join("") + '</div><div class="sdflash hidden" id="sdflash"></div>');
    sdClock();
    Array.prototype.forEach.call(document.querySelectorAll("#pbtns button"), function (b) {
      b.onclick = function () {
        if (sd.busy) return; sd.busy = true;
        b.classList.add("picked");
        send({ t: "sda", id: m.id, choice: +b.dataset.i });
      };
    });
  }
  function sdResult(m) {
    sd.progress = m.progress;
    var f = $("#sdflash"); if (!f) return;
    f.className = "sdflash " + (m.ok ? "ok" : "no");
    f.innerHTML = m.ok ? "✅ Forward!<br><small>+1 row</small>" : "💨 Sputter!<br><small>Back 1 row · Answer: " + esc(m.correctText || "") + "</small>";
    vibrate(m.ok ? 30 : [80, 40, 80]);
  }
  function sdDone(m) {
    clearInterval(sd.ticker);
    show('<div class="center"><div class="bigav bob">' + AVATARS.svg(me.avatar) + '</div><p class="ptitle" style="font-size:34px">🏁 You finished #' + m.place + "!</p>" +
      '<p class="rankline">Finish bonus +' + (m.bonus || 0) + '</p><p class="psub">Watch the big screen while the others race in…</p>' + AVATARS.parade(4) + "</div>");
    if (m.place <= 3 && window.confetti) confetti({ particleCount: 100, spread: 70, origin: { y: 0.7 } });
  }

  /* ------------------------------------------------------------ RESULTS */
  function renderResult(m) {
    me.score = m.score; setHeader();
    var titles = { good: ["Correct!", "Nailed it!", "Money!", "Bullseye!", "Cha-ching!"], bad: ["Not quite", "Missed it", "Ouch!", "Next one!"], meh: ["Close-ish!", "In the ballpark"], none: ["Time's up!"] };
    if (m.type === "estimate" && m.grade === "good") titles.good = ["Great guess!", "So close!", "Sharp eye!"];
    if (m.type === "word" && m.grade === "good") titles.good = ["Word cracked!", "Solved!"];
    if (m.type === "sd") { titles.good = [m.place ? "🏁 Finished #" + m.place + "!" : "Good harvest!"]; titles.bad = ["Rough field!"]; titles.none = ["Sudden Death over"]; }
    var list = titles[m.grade] || titles.none, title = list[Math.floor(Math.random() * list.length)];
    var cls = m.grade === "good" ? "good" : m.grade === "meh" ? "meh" : "bad";
    vibrate(m.grade === "good" ? [30, 50, 30] : 120);
    show('<div class="center">' +
      '<div class="result ' + cls + ' pop" style="width:100%">' +
        '<div class="bigav ' + (m.grade === "good" ? "bob" : "sway") + '" style="width:96px;height:96px">' + AVATARS.svg(me.avatar) + "</div>" +
        '<div class="r-title">' + title + "</div>" +
        '<div class="r-pts">' + ((m.pts || 0) >= 0 ? "+" : "") + (m.pts || 0).toLocaleString() + " pts</div>" +
        (m.note ? "<div>" + esc(m.note) + "</div>" : "") +
        (m.type !== "sd" && (m.grade !== "good" || m.type === "estimate") ? '<div style="font-weight:600">Answer: <b>' + esc(m.correctText) + "</b>" + (m.yours && m.type === "estimate" ? "<br>You said: " + esc(m.yours) : "") + "</div>" : "") +
      "</div>" +
      '<p class="rankline">You\'re #' + m.rank + " of " + m.of + (m.streak >= 2 ? " · 🔥 " + m.streak + " streak" : "") + "</p>" +
      '<p class="psub">' + (m.last ? (m.sdNext ? "💀 SUDDEN DEATH is next. Get ready!" : "Final results coming up…") : "Next question soon. Eyes on the big screen!") + "</p></div>");
  }

  function renderFinal(m) {
    me.score = m.score; setHeader(); q = null; word = null;
    var medal = m.rank === 1 ? "🥇" : m.rank === 2 ? "🥈" : m.rank === 3 ? "🥉" : "🎉";
    show('<div class="center"><div class="bigav bob">' + AVATARS.svg(me.avatar) + "</div>" +
      '<p class="ptitle" style="font-size:40px">' + medal + " #" + m.rank + "</p>" +
      '<p class="rankline">of ' + m.of + " players</p>" +
      '<div class="result good" style="width:100%"><div class="r-title">' + m.score.toLocaleString() + " pts</div></div>" +
      '<p class="psub">Thanks for playing ' + esc(C.title) + "!</p>" + AVATARS.parade(5) + "</div>");
    if (m.rank <= 3 && window.confetti) confetti({ particleCount: 120, spread: 80, origin: { y: 0.7 } });
  }

  /* ------------------------------------------------------------ boot */
  document.title = C.title + " · Join";
  if (code && sess.code === code && sess.name) {
    // returning player (refresh / phone woke up): rejoin automatically
    showConnecting(); connect();
  } else {
    renderJoin();
  }
  window.__player = { get joined() { return joined; }, get pid() { return sess.pid; } };
})();
