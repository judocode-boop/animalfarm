/* Shared helpers for host + player. */
(function () {
  var params = new URLSearchParams(location.search);

  window.NET = {
    /* Query params worth carrying from the host page to the player link (testing only). */
    passThrough: function () {
      return params.get("transport") ? "&transport=" + encodeURIComponent(params.get("transport")) : "";
    }
  };

  window.U = {
    $: function (s, el) { return (el || document).querySelector(s); },
    esc: function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    shuffle: function (a) {
      a = a.slice();
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    },
    fmtNum: function (n, q) {
      if (n == null || n === "" || isNaN(n)) return "—";
      var s = (q && q.noComma) ? String(n) : Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
      if (q && q.unit === "$") return "$" + s;
      if (q && q.unit === "%") return s + "%";
      return s + (q && q.unit ? " " + q.unit : "");
    },
    cleanName: function (s) {
      s = String(s || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
      return s;
    },
    isBlocked: function (s) {
      var flat = String(s).toLowerCase()
        .replace(/0/g, "o").replace(/[1!|]/g, "i").replace(/3/g, "e").replace(/[4@]/g, "a").replace(/[5$]/g, "s").replace(/7/g, "t")
        .replace(/[^a-z]/g, "");
      return GAME_CONFIG.blockedWords.some(function (w) { return flat.indexOf(w) !== -1; });
    },
    /* Wordle scoring with correct duplicate-letter handling. G=green, Y=yellow, X=gray */
    scoreWord: function (guess, answer) {
      var res = ["X", "X", "X", "X", "X"], counts = {};
      for (var i = 0; i < 5; i++) {
        if (guess[i] === answer[i]) res[i] = "G";
        else counts[answer[i]] = (counts[answer[i]] || 0) + 1;
      }
      for (i = 0; i < 5; i++) {
        if (res[i] === "G") continue;
        if (counts[guess[i]]) { res[i] = "Y"; counts[guess[i]]--; }
      }
      return res.join("");
    },
    SHAPES: ["▲", "◆", "●", "■"],
    COLORS: ["red", "blue", "gold", "green"]
  };
})();
