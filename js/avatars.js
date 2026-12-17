/* Original cartoon farm-animal avatars, drawn as inline SVG (no image files needed). */
(function () {
  var INK = "#2b2140";
  function eyes(y, dx, r) {
    r = r || 5;
    return [-1, 1].map(function (s) {
      var x = 50 + s * dx;
      return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + INK + '"/>' +
             '<circle cx="' + (x + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.35) + '" fill="#fff"/>';
    }).join("");
  }
  function cheeks(y, dx, c) {
    return '<ellipse cx="' + (50 - dx) + '" cy="' + y + '" rx="6" ry="3.5" fill="' + (c || "#ff8fa3") + '" opacity=".55"/>' +
           '<ellipse cx="' + (50 + dx) + '" cy="' + y + '" rx="6" ry="3.5" fill="' + (c || "#ff8fa3") + '" opacity=".55"/>';
  }
  var S = 'stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"';

  var A = {
    cow: { name: "Cow", svg:
      '<ellipse cx="18" cy="40" rx="13" ry="7" fill="#fff" ' + S + ' transform="rotate(-20 18 40)"/>' +
      '<ellipse cx="82" cy="40" rx="13" ry="7" fill="#fff" ' + S + ' transform="rotate(20 82 40)"/>' +
      '<path d="M33 26 q-4 -12 4 -16" fill="none" stroke="#f2d16b" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M67 26 q4 -12 -4 -16" fill="none" stroke="#f2d16b" stroke-width="5" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="50" rx="30" ry="32" fill="#fff" ' + S + '/>' +
      '<path d="M30 30 q8 -6 14 2 q-2 10 -12 8 z" fill="' + INK + '"/>' +
      '<path d="M66 48 q8 -4 12 4 q-4 8 -12 4 z" fill="' + INK + '"/>' +
      eyes(46, 11) +
      '<ellipse cx="50" cy="69" rx="20" ry="13" fill="#ffb3c1" ' + S + '/>' +
      '<ellipse cx="43" cy="69" rx="3" ry="4" fill="' + INK + '"/><ellipse cx="57" cy="69" rx="3" ry="4" fill="' + INK + '"/>' },
    pig: { name: "Pig", svg:
      '<path d="M22 30 L26 8 L42 22 Z" fill="#ff9eb5" ' + S + '/>' +
      '<path d="M78 30 L74 8 L58 22 Z" fill="#ff9eb5" ' + S + '/>' +
      '<circle cx="50" cy="52" r="34" fill="#ffb8c9" ' + S + '/>' +
      eyes(44, 13) + cheeks(60, 22, "#ff6f91") +
      '<ellipse cx="50" cy="62" rx="14" ry="10" fill="#ff8fab" ' + S + '/>' +
      '<ellipse cx="45" cy="62" rx="2.5" ry="4" fill="' + INK + '"/><ellipse cx="55" cy="62" rx="2.5" ry="4" fill="' + INK + '"/>' },
    chicken: { name: "Chicken", svg:
      '<path d="M38 22 q-2 -14 8 -12 q2 -10 10 -4 q8 -6 10 6 q6 2 0 10 z" fill="#ff4d5e" ' + S + '/>' +
      '<ellipse cx="50" cy="54" rx="30" ry="34" fill="#fffaf0" ' + S + '/>' +
      eyes(46, 11) + cheeks(58, 20) +
      '<path d="M41 56 L59 56 L50 68 Z" fill="#ffb627" ' + S + '/>' +
      '<path d="M47 68 q-2 10 3 12 q5 -2 3 -12 z" fill="#ff4d5e" ' + S + '/>' },
    sheep: { name: "Sheep", svg:
      '<g fill="#fffdf5" ' + S + '>' +
      '<circle cx="28" cy="34" r="14"/><circle cx="50" cy="24" r="15"/><circle cx="72" cy="34" r="14"/>' +
      '<circle cx="22" cy="56" r="13"/><circle cx="78" cy="56" r="13"/><circle cx="32" cy="76" r="12"/><circle cx="68" cy="76" r="12"/><circle cx="50" cy="82" r="12"/></g>' +
      '<ellipse cx="17" cy="46" rx="10" ry="5" fill="#5b4b6b" ' + S + '/><ellipse cx="83" cy="46" rx="10" ry="5" fill="#5b4b6b" ' + S + '/>' +
      '<ellipse cx="50" cy="56" rx="21" ry="25" fill="#5b4b6b" ' + S + '/>' +
      '<circle cx="50" cy="34" r="10" fill="#fffdf5"/>' +
      '<circle cx="42" cy="52" r="5" fill="#fff"/><circle cx="58" cy="52" r="5" fill="#fff"/>' +
      '<circle cx="43" cy="53" r="3" fill="' + INK + '"/><circle cx="59" cy="53" r="3" fill="' + INK + '"/>' +
      '<path d="M44 68 q6 5 12 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>' },
    horse: { name: "Horse", svg:
      '<path d="M30 26 L32 6 L44 20 Z" fill="#a0612f" ' + S + '/><path d="M70 26 L68 6 L56 20 Z" fill="#a0612f" ' + S + '/>' +
      '<path d="M28 30 q22 -14 44 0 L68 80 q-18 14 -36 0 Z" fill="#b8733a" ' + S + '/>' +
      '<path d="M40 14 q10 -8 20 0 q-4 10 -10 16 q-6 -6 -10 -16z" fill="' + INK + '"/>' +
      eyes(42, 12) +
      '<ellipse cx="50" cy="74" rx="19" ry="13" fill="#e8b98a" ' + S + '/>' +
      '<ellipse cx="43" cy="74" rx="2.5" ry="4" fill="' + INK + '"/><ellipse cx="57" cy="74" rx="2.5" ry="4" fill="' + INK + '"/>' },
    goat: { name: "Goat", svg:
      '<path d="M38 26 q-10 -16 -22 -12" fill="none" stroke="#8d7b68" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M62 26 q10 -16 22 -12" fill="none" stroke="#8d7b68" stroke-width="6" stroke-linecap="round"/>' +
      '<ellipse cx="18" cy="44" rx="14" ry="6" fill="#d9d4cc" ' + S + ' transform="rotate(25 18 44)"/>' +
      '<ellipse cx="82" cy="44" rx="14" ry="6" fill="#d9d4cc" ' + S + ' transform="rotate(-25 82 44)"/>' +
      '<path d="M28 34 q22 -18 44 0 L64 74 q-14 10 -28 0 Z" fill="#ece8e1" ' + S + '/>' +
      eyes(46, 11) +
      '<path d="M44 66 q6 4 12 0" fill="none" stroke="' + INK + '" stroke-width="2.5" stroke-linecap="round"/>' +
      '<path d="M44 78 q6 20 12 0" fill="#d9d4cc" ' + S + '/>' },
    duck: { name: "Duck", svg:
      '<path d="M48 18 q-4 -10 6 -10 q-2 6 2 10" fill="#ffd23f" ' + S + '/>' +
      '<circle cx="50" cy="50" r="34" fill="#ffd23f" ' + S + '/>' +
      eyes(42, 12) + cheeks(56, 22) +
      '<ellipse cx="50" cy="62" rx="20" ry="9" fill="#ff8c42" ' + S + '/>' +
      '<path d="M32 62 q18 5 36 0" fill="none" stroke="' + INK + '" stroke-width="2"/>' },
    coyote: { name: "Coyote", svg:
      '<path d="M22 44 L20 4 L44 28 Z" fill="#b38a5e" ' + S + '/><path d="M78 44 L80 4 L56 28 Z" fill="#b38a5e" ' + S + '/>' +
      '<path d="M26 38 L25 14 L38 30 Z" fill="#f3d9b8"/><path d="M74 38 L75 14 L62 30 Z" fill="#f3d9b8"/>' +
      '<path d="M16 46 q34 -34 68 0 q-4 22 -34 46 q-30 -24 -34 -46z" fill="#c49a6c" ' + S + '/>' +
      '<path d="M30 60 q20 8 40 0 q-6 18 -20 30 q-14 -12 -20 -30z" fill="#f3e3cc"/>' +
      eyes(48, 13, 4.5) +
      '<ellipse cx="50" cy="74" rx="6" ry="4.5" fill="' + INK + '"/>' +
      '<path d="M45 82 q5 4 10 0" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' },
    possum: { name: "Possum", svg:
      '<circle cx="22" cy="28" r="13" fill="#3d3547" ' + S + '/><circle cx="22" cy="28" r="7" fill="#ffb3c1"/>' +
      '<circle cx="78" cy="28" r="13" fill="#3d3547" ' + S + '/><circle cx="78" cy="28" r="7" fill="#ffb3c1"/>' +
      '<path d="M18 50 q32 -40 64 0 q-8 20 -32 40 q-24 -20 -32 -40z" fill="#c9c4cf" ' + S + '/>' +
      '<path d="M34 34 q16 -10 32 0 q-4 30 -16 50 q-12 -20 -16 -50z" fill="#fbfafc"/>' +
      '<ellipse cx="38" cy="50" rx="8" ry="7" fill="#5b5266"/><ellipse cx="62" cy="50" rx="8" ry="7" fill="#5b5266"/>' +
      eyes(50, 12, 4.5) +
      '<ellipse cx="50" cy="84" rx="6" ry="4.5" fill="#ff8fab" ' + S + '/>' +
      '<path d="M34 72 l-12 -2 M34 76 l-12 2 M66 72 l12 -2 M66 76 l12 2" stroke="' + INK + '" stroke-width="1.5" stroke-linecap="round"/>' },
    dog: { name: "Dog", svg:
      '<circle cx="50" cy="50" r="33" fill="#f0c27b" ' + S + '/>' +
      '<path d="M22 26 q-14 4 -10 34 q8 6 16 -4 z" fill="#8a5a2b" ' + S + '/>' +
      '<path d="M78 26 q14 4 10 34 q-8 6 -16 -4 z" fill="#8a5a2b" ' + S + '/>' +
      '<circle cx="62" cy="42" r="10" fill="#8a5a2b" opacity=".6"/>' +
      eyes(44, 12) +
      '<ellipse cx="50" cy="66" rx="16" ry="11" fill="#fff3dd" ' + S + '/>' +
      '<ellipse cx="50" cy="60" rx="6" ry="4.5" fill="' + INK + '"/>' +
      '<path d="M46 72 q4 8 8 0" fill="#ff6f91" ' + S + '/>' },
    cat: { name: "Barn Cat", svg:
      '<path d="M20 40 L22 8 L44 26 Z" fill="#ff9f43" ' + S + '/><path d="M80 40 L78 8 L56 26 Z" fill="#ff9f43" ' + S + '/>' +
      '<circle cx="50" cy="54" r="32" fill="#ffb366" ' + S + '/>' +
      '<path d="M50 22 v10 M42 24 v8 M58 24 v8" stroke="#e07b1a" stroke-width="3" stroke-linecap="round"/>' +
      eyes(50, 12) + cheeks(62, 20) +
      '<path d="M46 60 L54 60 L50 65 Z" fill="#ff6f91"/>' +
      '<path d="M43 69 q7 6 7 -4 q0 10 7 4" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M30 62 l-14 -3 M30 67 l-14 2 M70 62 l14 -3 M70 67 l14 2" stroke="' + INK + '" stroke-width="1.5" stroke-linecap="round"/>' },
    bunny: { name: "Bunny", svg:
      '<ellipse cx="36" cy="22" rx="8" ry="22" fill="#f4eee8" ' + S + '/><ellipse cx="36" cy="24" rx="3.5" ry="14" fill="#ffb3c1"/>' +
      '<ellipse cx="64" cy="22" rx="8" ry="22" fill="#f4eee8" ' + S + '/><ellipse cx="64" cy="24" rx="3.5" ry="14" fill="#ffb3c1"/>' +
      '<circle cx="50" cy="60" r="30" fill="#f4eee8" ' + S + '/>' +
      eyes(56, 11) + cheeks(68, 19) +
      '<path d="M46 66 L54 66 L50 71 Z" fill="#ff6f91"/>' +
      '<rect x="46" y="74" width="8" height="7" rx="2" fill="#fff" ' + S + '/>' }
  };

  var KEYS = Object.keys(A);
  window.AVATARS = {
    keys: KEYS,
    name: function (k) { return (A[k] || A.cow).name; },
    svg: function (k, extraClass) {
      var a = A[k] || A.cow;
      return '<svg class="avatar ' + (extraClass || "") + '" viewBox="0 0 100 100" aria-label="' + a.name + '" role="img">' + a.svg + "</svg>";
    },
    inner: function (k) { return (A[k] || A.cow).svg; },
    random: function () { return KEYS[Math.floor(Math.random() * KEYS.length)]; },
    /* A row of swaying animals for idle/waiting screens. */
    parade: function (n, keys) {
      keys = keys || KEYS.slice().sort(function () { return Math.random() - 0.5; }).slice(0, n || 5);
      return '<div class="parade">' + keys.map(function (k, i) {
        return '<div class="sway" style="animation-delay:' + (-i * 0.37).toFixed(2) + 's">' + window.AVATARS.svg(k) + "</div>";
      }).join("") + "</div>";
    }
  };
})();
