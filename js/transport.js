/* =====================================================================
   BULL MARKET: connection layer
   Phones and the host exchange small messages through a Firebase
   Realtime Database "mailbox", so it works on any network that can
   load ordinary websites (school Wi-Fi, home Wi-Fi, cellular).

     rooms/CODE/meta        host info + heartbeat
     rooms/CODE/up/*        phone → host messages (host deletes after reading)
     rooms/CODE/down/PID/*  host → phone messages (phone deletes after reading)

   ?transport=local switches to an in-browser channel used for automated tests.
   ===================================================================== */
(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var MODE = params.get("transport") === "local" ? "local" : "firebase";

  function Emitter() { this._h = {}; }
  Emitter.prototype.on = function (n, f) { (this._h[n] = this._h[n] || []).push(f); return this; };
  Emitter.prototype.emit = function (n, a) { (this._h[n] || []).slice().forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); };
  function clean(m) { return JSON.parse(JSON.stringify(m)); }   // Firebase rejects undefined values
  function safeId(s) { return /^[A-Za-z0-9_-]{1,40}$/.test(String(s || "")); }

  /* ------------------------------------------------------------ Firebase */
  var fbReady = null;
  function fb() {
    if (fbReady) return fbReady;
    fbReady = new Promise(function (resolve, reject) {
      if (!window.FIREBASE_CONFIG) return reject({ type: "not-configured", message: "Game server isn't configured yet (js/firebase-config.js)." });
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      firebase.auth().signInAnonymously().then(function () { resolve(firebase.database()); })
        .catch(function (e) { fbReady = null; reject({ type: "network", message: e && e.message }); });
    });
    return fbReady;
  }

  function fbHost(code, opts) {
    var api = new Emitter(), conns = {}, db, room, beat, upRef, stopped = false;
    api.close = function () {
      stopped = true; clearInterval(beat);
      if (upRef) upRef.off();
      if (room) room.child("meta/online").set(false).catch(function () { });
    };
    fb().then(function (d) {
      db = d; room = db.ref("rooms/" + code);
      return room.child("meta").once("value");
    }).then(function (snap) {
      var meta = snap.val();
      var taken = meta && meta.hostId !== opts.hostId && meta.online && Date.now() - (meta.alive || 0) < 120000;
      if (taken) { api.emit("error", { type: "unavailable-id" }); return; }
      var prep = meta && meta.hostId === opts.hostId ? Promise.resolve() : room.remove();
      return prep.then(function () {
        return room.child("meta").set({ hostId: opts.hostId, online: true, alive: firebase.database.ServerValue.TIMESTAMP, created: firebase.database.ServerValue.TIMESTAMP });
      }).then(function () {
        room.child("meta/online").onDisconnect().set(false);
        beat = setInterval(function () { room.child("meta").update({ online: true, alive: firebase.database.ServerValue.TIMESTAMP }); }, 15000);
        db.ref(".info/connected").on("value", function (s) {
          if (stopped) return;
          if (s.val() === true) { room.child("meta").update({ online: true, alive: firebase.database.ServerValue.TIMESTAMP }); room.child("meta/online").onDisconnect().set(false); api.emit("status", "online"); }
          else api.emit("status", "offline");
        });
        upRef = room.child("up");
        upRef.on("child_added", function (s) {
          var m = s.val(); s.ref.remove();
          if (!m || !safeId(m.pid)) return;
          var c = conns[m.pid];
          if (!c || !c.open) {
            c = conns[m.pid] = new Emitter();
            c.open = true; c.pid = m.pid;
            c.send = function (msg) { if (c.open) room.child("down/" + c.pid).push(clean(msg)); };
            c.close = function () { if (!c.open) return; c.open = false; delete conns[c.pid]; c.emit("close"); };
            api.emit("connection", c);
          }
          c.emit("data", m);
        });
        api.emit("open");
      });
    }).catch(function (e) { api.emit("error", e && e.type ? e : { type: "network", message: String(e && e.message || e) }); });
    return api;
  }

  function fbJoin(code, pid) {
    var c = new Emitter(), room, downRef, closed = false;
    c.open = false;
    c.send = function (m) { if (room && c.open) room.child("up").push(clean(m)); };
    c.close = function () { closed = true; c.open = false; if (downRef) downRef.off(); };
    fb().then(function (db) {
      room = db.ref("rooms/" + code);
      return room.child("meta").once("value");
    }).then(function (snap) {
      if (closed) return;
      var meta = snap.val();
      if (!meta || (!meta.online && Date.now() - (meta.alive || 0) > 60000)) { c.emit("error", { type: "peer-unavailable" }); return; }
      downRef = room.child("down/" + pid);
      return downRef.remove().then(function () {
        if (closed) return;
        downRef.on("child_added", function (s) {
          var m = s.val(); s.ref.remove();
          if (m && !closed) c.emit("data", m);
        });
        c.open = true; c.emit("open");
      });
    }).catch(function (e) { if (!closed) c.emit("error", e && e.type ? e : { type: "network" }); });
    return c;
  }

  /* ------------------------------------------------------------ local (tests) */
  function lcHost(code) {
    var api = new Emitter(), conns = {}, ch = new BroadcastChannel("bm-" + code);
    api.close = function () { ch.close(); };
    ch.onmessage = function (e) {
      var d = e.data;
      if (d.dir === "hello") return ch.postMessage({ dir: "here", pid: d.pid });
      if (d.dir !== "up" || !d.m || !safeId(d.m.pid)) return;
      var c = conns[d.m.pid];
      if (!c || !c.open) {
        c = conns[d.m.pid] = new Emitter(); c.open = true; c.pid = d.m.pid;
        c.send = function (msg) { if (c.open) ch.postMessage({ dir: "down", pid: c.pid, m: clean(msg) }); };
        c.close = function () { if (!c.open) return; c.open = false; delete conns[c.pid]; c.emit("close"); };
        api.emit("connection", c);
      }
      c.emit("data", d.m);
    };
    setTimeout(function () { api.emit("open"); }, 50);
    return api;
  }
  function lcJoin(code, pid) {
    var c = new Emitter(), ch = new BroadcastChannel("bm-" + code), t;
    c.open = false;
    c.send = function (m) { if (c.open) ch.postMessage({ dir: "up", m: clean(m) }); };
    c.close = function () { c.open = false; ch.close(); };
    ch.onmessage = function (e) {
      var d = e.data;
      if (d.dir === "here" && d.pid === pid && !c.open) { clearTimeout(t); c.open = true; c.emit("open"); }
      else if (d.dir === "down" && d.pid === pid && c.open) c.emit("data", d.m);
    };
    ch.postMessage({ dir: "hello", pid: pid });
    t = setTimeout(function () { if (!c.open) c.emit("error", { type: "peer-unavailable" }); }, 2500);
    return c;
  }

  window.Transport = {
    mode: MODE,
    host: function (code, opts) { return MODE === "local" ? lcHost(code) : fbHost(code, opts || {}); },
    join: function (code, pid) { return MODE === "local" ? lcJoin(code, pid) : fbJoin(code, pid); }
  };
})();
