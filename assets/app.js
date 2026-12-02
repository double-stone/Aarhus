(function () {
  'use strict';

  var G = window.GUIDE;
  if (!G) return;

  /* ==========================================================================
     Konstanter
     ========================================================================== */
  var CATS = {
    mad: { label: 'Mad', icon: 'i-mad' },
    drikke: { label: 'Drikke', icon: 'i-drikke' },
    oplevelser: { label: 'Oplevelser', icon: 'i-oplevelser' },
    jul: { label: 'Jul', icon: 'i-jul' }
  };
  var CAT_ORDER = { mad: 0, drikke: 1, oplevelser: 2, jul: 3 };
  var SUBTAGS = {
    mad: [['frokost', 'Frokost'], ['brunch', 'Brunch'], ['aftensmad', 'Aftensmad'], ['pizza', 'Pizza'], ['burger', 'Burger'], ['studierabat', 'Studierabat']],
    drikke: [['happy hour', 'Happy hour'], ['2-for-1', '2-for-1'], ['fadøl', 'Fadøl'], ['cocktails', 'Cocktails'], ['bodega', 'Bodega']],
    oplevelser: [['quiz', 'Quiz'], ['karaoke', 'Karaoke'], ['bingo', 'Bingo & banko'], ['stand-up', 'Stand-up']],
    jul: [['julemarked', 'Julemarkeder'], ['gløgg', 'Gløgg'], ['børn', 'For børn']]
  };
  var DAYS = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];
  var DAY_LONG = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
  var DOT_ORDER = [1, 2, 3, 4, 5, 6, 0];
  var DOT_LABEL = ['M', 'T', 'O', 'T', 'F', 'L', 'S'];
  var MON_SHORT = ['jan.', 'feb.', 'mar.', 'apr.', 'maj', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'];
  var MON_LONG = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
  var MON_CAL = ['JAN', 'FEB', 'MAR', 'APR', 'MAJ', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'];
  var RANK = { now: 0, later: 1, today: 2, done: 3, none: 4 };
  var CENTER = [56.1555, 10.2065];
  var AGENDA_LIMIT = 5;

  var root = document.documentElement;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ==========================================================================
     Små hjælpere
     ========================================================================== */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(id) { return '<svg class="ico" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtMin(m) { m = ((m % 1440) + 1440) % 1440; return pad(Math.floor(m / 60)) + '.' + pad(m % 60); }
  function slug(s) {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/å/g, 'aa')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  var toastTimer;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2800);
  }

  /* ==========================================================================
     Tid (altid dansk tid, uanset hvor telefonen står)
     ========================================================================== */
  var DOW_EN = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  var dtf = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Copenhagen', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23'
  });
  // ?nu=2026-12-05T21:00 lader os se siden, som den ser ud på et andet tidspunkt.
  var override = (function () {
    var m = /[?&]nu=(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?)/.exec(location.search);
    return m ? m[1] : null;
  })();

  function now() {
    if (override) {
      var y = +override.slice(0, 4), mo = +override.slice(5, 7), d = +override.slice(8, 10);
      var h = +(override.slice(11, 13) || 12), mi = +(override.slice(14, 16) || 0);
      return { iso: override.slice(0, 10), y: y, m: mo, d: d, dow: isoDow(override.slice(0, 10)), mins: h * 60 + mi };
    }
    var p = {};
    dtf.formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var hr = (+p.hour) % 24;
    return { iso: p.year + '-' + p.month + '-' + p.day, y: +p.year, m: +p.month, d: +p.day, dow: DOW_EN[p.weekday], mins: hr * 60 + (+p.minute) };
  }
  function isoDow(iso) { return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay(); }
  function addDays(iso, n) {
    return new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
  }
  function dayDiff(a, b) {
    var ta = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
    var tb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
    return Math.round((tb - ta) / 86400000);
  }
  function fmtDate(iso, long) { return (+iso.slice(8, 10)) + '. ' + (long ? MON_LONG : MON_SHORT)[+iso.slice(5, 7) - 1]; }

  /* ==========================================================================
     Data
     ========================================================================== */
  function parseDays(spec) {
    if (!spec) return null;
    if (spec === 'alle') return [0, 1, 2, 3, 4, 5, 6];
    var out = [];
    spec.split(',').forEach(function (part) {
      var r = part.trim().split('-');
      var a = DAYS.indexOf(r[0]), b = r.length > 1 ? DAYS.indexOf(r[1]) : a;
      if (a < 0 || b < 0) return;
      for (var i = a, guard = 0; guard < 8; guard++) {
        if (out.indexOf(i) < 0) out.push(i);
        if (i === b) break;
        i = (i + 1) % 7;
      }
    });
    return out;
  }
  function parseHM(s) { if (!s) return null; var p = s.split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
  function parseTime(t) {
    if (!t) return { from: null, to: null };
    var p = t.split('-'), from = parseHM(p[0]), to = parseHM(p[1]);
    if (to === 0) to = 1440;
    if (from != null && to != null && to <= from) to += 1440;
    return { from: from, to: to };
  }

  var SPOTS = [];
  var BY_ID = {};
  G.spots.forEach(function (s, i) {
    var o = {};
    for (var k in s) o[k] = s[k];
    var id = 's-' + slug(s.cat + ' ' + s.name + ' ' + (s.venue || '') + ' ' + s.addr);
    while (BY_ID[id]) id += '-x';
    o.id = id;
    o.order = i;
    o.tags = s.tags || [];
    o.windows = (s.when || []).map(function (w) {
      var t = parseTime(w.t);
      return { spec: w.d || null, days: parseDays(w.d), from: t.from, to: t.to };
    });
    o.seasonal = !!(s.period || s.dates);
    o.locKey = s.loc || s.addr;
    o.coords = G.coords[o.locKey] || null;
    o.where = s.venue ? s.venue + ' · ' + s.addr : s.addr;
    o.free = o.tags.indexOf('gratis') >= 0 || /^gratis( entré)?$/i.test(s.price || '');
    o.hay = [s.name, s.venue, s.addr, s.note, s.price, o.tags.join(' '), CATS[s.cat].label].join(' ').toLowerCase();
    SPOTS.push(o);
    BY_ID[id] = o;
  });

  function lastDate(s) { return s.dates ? s.dates[s.dates.length - 1] : s.period ? s.period[1] : null; }
  function isEnded(s, t) { return s.seasonal && lastDate(s) < t.iso; }
  function openOn(s, iso) {
    if (s.dates) return s.dates.indexOf(iso) >= 0;
    if (s.period) return iso >= s.period[0] && iso <= s.period[1] && !(s.closed && s.closed.indexOf(iso) >= 0);
    return true;
  }
  var ALLDAY = { spec: null, days: null, from: null, to: null };
  function windowsFor(s, dow) {
    if (!s.windows.length) return s.seasonal ? [ALLDAY] : [];
    return s.windows.filter(function (w) { return w.days ? w.days.indexOf(dow) >= 0 : s.seasonal; });
  }
  function nextOpen(s, fromIso) {
    // Første dato fra og med fromIso, hvor stedet har noget.
    for (var i = 0; i < 400; i++) {
      var iso = addDays(fromIso, i);
      if (s.seasonal) {
        if (iso > lastDate(s)) return null;
        if (openOn(s, iso) && windowsFor(s, isoDow(iso)).length) return iso;
      } else {
        if (i > 7) return null;
        if (windowsFor(s, isoDow(iso)).length) return iso;
      }
    }
    return null;
  }

  /* status for et sted på et givet tidspunkt */
  function statusAt(s, t) {
    var yIso = addDays(t.iso, -1);
    if (!s.seasonal || openOn(s, yIso)) {
      var carry = windowsFor(s, (t.dow + 6) % 7).filter(function (w) {
        return w.to != null && w.to > 1440 && t.mins < w.to - 1440;
      });
      if (carry.length) return { kind: 'now', from: null, to: carry[0].to - 1440 };
    }
    if (s.seasonal && !openOn(s, t.iso)) return { kind: 'none' };
    var ws = windowsFor(s, t.dow);
    if (!ws.length) return { kind: 'none' };
    var best = null;
    ws.forEach(function (w) {
      var st;
      if (w.from != null && w.to != null) {
        st = t.mins < w.from ? { kind: 'later', from: w.from, to: w.to }
          : t.mins < w.to ? { kind: 'now', from: w.from, to: w.to } : { kind: 'done' };
      } else if (w.to != null) {
        st = t.mins < w.to ? { kind: 'today', to: w.to } : { kind: 'done' };
      } else if (w.from != null) {
        st = t.mins < w.from ? { kind: 'later', from: w.from }
          : t.mins < w.from + 180 ? { kind: 'now', from: w.from, started: true } : { kind: 'done' };
      } else {
        st = { kind: 'today' };
      }
      if (!best || RANK[st.kind] < RANK[best.kind] || (st.kind === 'later' && best.kind === 'later' && st.from < best.from)) best = st;
    });
    return best;
  }

  function firstFrom(s, dow) {
    var f = null;
    windowsFor(s, dow).forEach(function (w) { if (w.from != null && (f == null || w.from < f)) f = w.from; });
    return f;
  }

  function nextLabel(s, t) {
    var iso = nextOpen(s, addDays(t.iso, 1));
    if (!iso) return '';
    var diff = dayDiff(t.iso, iso);
    var f = firstFrom(s, isoDow(iso));
    var when = diff === 1 ? 'I morgen' : diff < 7 ? cap(DAY_LONG[isoDow(iso)]) : cap(DAY_LONG[isoDow(iso)]) + ' ' + fmtDate(iso);
    if (s.seasonal && diff >= 7) when = 'Fra ' + fmtDate(iso);
    return when + (f != null ? ' kl. ' + fmtMin(f) : '');
  }

  function statusInfo(s, st, t) {
    switch (st.kind) {
      case 'now':
        return { cls: 'is-now', live: true, text: st.to != null ? 'Nu · til ' + fmtMin(st.to) : 'I gang · startede ' + fmtMin(st.from) };
      case 'later':
        return { cls: 'is-today', text: 'I dag kl. ' + fmtMin(st.from) };
      case 'today':
        return { cls: 'is-today', text: st.to != null ? 'I dag · til ' + fmtMin(st.to) : (s.seasonal ? 'Åben i dag' : 'I dag') };
      case 'done':
        var n = nextLabel(s, t);
        return { cls: '', text: 'Slut for i dag' + (n ? ' · ' + n.charAt(0).toLowerCase() + n.slice(1) : '') };
      default:
        var nx = nextLabel(s, t);
        return { cls: '', text: nx ? 'Næste: ' + nx.charAt(0).toLowerCase() + nx.slice(1) : '' };
    }
  }

  /* etiketter */
  function daysLabel(spec) {
    if (!spec) return '';
    if (spec === 'alle') return 'Alle dage';
    if (spec === 'man-fre') return 'Hverdage';
    return cap(spec.split(',').map(function (p) { return p.trim().replace('-', '–'); }).join(', '));
  }
  function timeLabel(w) {
    if (w.from != null && w.to != null) return fmtMin(w.from) + '–' + fmtMin(w.to);
    if (w.to != null) return 'til ' + fmtMin(w.to);
    if (w.from != null) return 'fra ' + fmtMin(w.from);
    return '';
  }
  function schedLabel(s) {
    return s.windows.map(function (w) {
      var d = daysLabel(w.spec), tl = timeLabel(w);
      if (!d && !tl) return '';
      if (!d) return /^\d/.test(tl) ? 'Kl. ' + tl : cap(tl);
      if (!tl) return d;
      return d + ' ' + tl;
    }).filter(Boolean).join(' · ');
  }
  function rangeLabel(a, b) {
    if (a.slice(0, 7) === b.slice(0, 7)) return (+a.slice(8, 10)) + '.–' + (+b.slice(8, 10)) + '. ' + MON_SHORT[+b.slice(5, 7) - 1];
    return fmtDate(a) + ' – ' + fmtDate(b);
  }
  function seasonLabel(s) {
    if (s.period) return rangeLabel(s.period[0], s.period[1]);
    var ds = s.dates;
    if (ds.length === 1) return cap(DAYS[isoDow(ds[0])]) + '. ' + fmtDate(ds[0]);
    if (ds.length === 2 && addDays(ds[0], 1) === ds[1]) return rangeLabel(ds[0], ds[1]);
    var sameMonth = ds.every(function (d) { return d.slice(0, 7) === ds[0].slice(0, 7); });
    if (sameMonth) {
      var nums = ds.map(function (d) { return (+d.slice(8, 10)) + '.'; });
      return nums.slice(0, -1).join(', ') + ' og ' + nums[nums.length - 1] + ' ' + MON_SHORT[+ds[0].slice(5, 7) - 1];
    }
    return ds.map(function (d) { return fmtDate(d); }).join(', ');
  }
  function fmtDist(m) { return m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'; }
  function distance(a, b) {
    var R = 6371000, toR = Math.PI / 180;
    var dLat = (b[0] - a[0]) * toR, dLng = (b[1] - a[1]) * toR;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  var isApple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
  function routeUrl(s) {
    var ll = s.coords[0] + ',' + s.coords[1];
    return isApple ? 'https://maps.apple.com/?daddr=' + ll + '&dirflg=w' : 'https://www.google.com/maps/dir/?api=1&destination=' + ll + '&travelmode=walking';
  }

  /* ==========================================================================
     Tilstand
     ========================================================================== */
  var state = { cat: 'alle', sub: null, q: '', today: false, free: false, saved: false, near: false, view: 'list' };
  var favs = (function () { var f = store('aarhus-favs'); return Array.isArray(f) ? f : []; })();
  var userPos = null;
  var T = now();
  var lastList = [];

  function isFav(id) { return favs.indexOf(id) >= 0; }
  function toggleFav(id) {
    var i = favs.indexOf(id);
    if (i >= 0) favs.splice(i, 1); else favs.push(id);
    store('aarhus-favs', favs);
    return i < 0;
  }

  function activeSpots() { return SPOTS.filter(function (s) { return !isEnded(s, T); }); }

  function matches(s, st) {
    if (isEnded(s, T)) return false;
    if (state.cat !== 'alle' && s.cat !== state.cat) return false;
    if (state.sub && s.tags.indexOf(state.sub) < 0) return false;
    if (state.free && !s.free) return false;
    if (state.saved && !isFav(s.id)) return false;
    if (state.today && !(st.kind === 'now' || st.kind === 'later' || st.kind === 'today')) return false;
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (s.hay.indexOf(words[i]) < 0) return false;
    }
    return true;
  }
  function filtersActive() {
    return state.cat !== 'alle' || state.sub || state.q || state.today || state.free || state.saved;
  }

  /* ==========================================================================
     Kort i listen
     ========================================================================== */
  function dayDots(s) {
    if (s.seasonal) return '';
    var set = {}, any = false;
    s.windows.forEach(function (w) { if (w.days) w.days.forEach(function (d) { set[d] = true; any = true; }); });
    if (!any) return '';
    var names = DOT_ORDER.filter(function (d) { return set[d]; }).map(function (d) { return DAY_LONG[d]; });
    var aria = names.length === 7 ? 'Alle ugens dage' : 'Dage: ' + names.join(', ');
    return '<span class="daydots" role="img" aria-label="' + esc(aria) + '">' + DOT_ORDER.map(function (d, i) {
      return '<span class="' + (set[d] ? 'on' : '') + (d === T.dow ? ' today' : '') + '" aria-hidden="true">' + DOT_LABEL[i] + '</span>';
    }).join('') + '</span>';
  }

  function statusHTML(s, st) {
    var info = statusInfo(s, st, T);
    if (!info.text) return '<span class="status" data-status="' + s.id + '"></span>';
    return '<span class="status ' + info.cls + '" data-status="' + s.id + '">' + (info.live ? '<span class="live-dot" aria-hidden="true"></span>' : '') + esc(info.text) + '</span>';
  }

  function cardHTML(x) {
    var s = x.s, c = CATS[s.cat], fav = isFav(s.id);
    var sched = schedLabel(s), dots = dayDots(s), season = s.seasonal ? seasonLabel(s) : '';
    var dist = userPos && s.coords ? fmtDist(distance(userPos, s.coords)) : '';
    var when = '';
    if (dots || sched || season) {
      when = '<div class="card-when">' + dots +
        (season ? '<span>' + esc(season) + '</span>' : '') +
        (sched ? '<span>' + esc(sched) + '</span>' : '') + '</div>';
    }
    var actions = '';
    if (s.coords) {
      actions += '<button class="act" type="button" data-map="' + s.id + '">' + icon('i-kort') + 'Kort</button>' +
        '<a class="act" href="' + routeUrl(s) + '" target="_blank" rel="noopener">' + icon('i-route') + 'Rute</a>';
    }
    if (s.url) actions += '<a class="act" href="' + esc(s.url) + '" target="_blank" rel="noopener" aria-label="Hjemmeside for ' + esc(s.name) + '">' + icon('i-link') + '</a>';
    return '<article class="card" data-cat="' + s.cat + '" id="' + s.id + '">' +
      '<div class="card-top"><span class="cat-badge">' + icon(c.icon) + c.label + '</span>' +
      (dist ? '<span class="card-dist">' + dist + '</span>' : '') +
      '<button class="fav" type="button" data-fav="' + s.id + '" aria-pressed="' + fav + '" aria-label="' + (fav ? 'Fjern ' : 'Gem ') + esc(s.venue ? s.name + ' på ' + s.venue : s.name) + '">' +
      icon(fav ? 'i-heart-fill' : 'i-heart') + '</button></div>' +
      '<div class="card-head"><div><h3 class="card-title">' + esc(s.name) + '</h3>' +
      '<p class="card-where">' + icon('i-pin') + '<span>' + esc(s.where) + '</span></p></div>' +
      (s.price ? '<span class="price">' + esc(s.price) + '</span>' : '') + '</div>' +
      '<p class="card-note">' + esc(s.note) + '</p>' + when +
      '<div class="card-foot">' + statusHTML(s, x.st) + '<div class="actions">' + actions + '</div></div>' +
      '</article>';
  }

  function sortList(list) {
    if (state.near && userPos) {
      return list.sort(function (a, b) {
        var da = a.s.coords ? distance(userPos, a.s.coords) : 1e9, db = b.s.coords ? distance(userPos, b.s.coords) : 1e9;
        return da - db;
      });
    }
    return list.sort(function (a, b) {
      var ra = RANK[a.st.kind] > 2 ? 3 : RANK[a.st.kind], rb = RANK[b.st.kind] > 2 ? 3 : RANK[b.st.kind];
      if (ra !== rb) return ra - rb;
      if (ra === 1 && a.st.from !== b.st.from) return a.st.from - b.st.from;
      return a.s.order - b.s.order;
    });
  }

  function renderCards() {
    var list = activeSpots().map(function (s) { return { s: s, st: statusAt(s, T) }; })
      .filter(function (x) { return matches(x.s, x.st); });
    sortList(list);
    lastList = list;
    $('#cards').innerHTML = list.map(cardHTML).join('');
    var total = activeSpots().length;
    $('#resultCount').textContent = list.length === total
      ? 'Viser alle ' + total + ' steder og arrangementer'
      : 'Viser ' + list.length + ' af ' + total + (state.near && userPos ? ' · nærmest først' : '');
    $('#empty').hidden = list.length > 0;
    $('#resetFilters').hidden = !filtersActive();
    renderMarkers(list, true);
  }

  function updateStatuses() {
    $$('[data-status]', $('#cards')).forEach(function (el) {
      var s = BY_ID[el.getAttribute('data-status')];
      if (!s) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = statusHTML(s, statusAt(s, T));
      el.replaceWith(tmp.firstChild);
    });
  }

  /* ==========================================================================
     Filtre
     ========================================================================== */
  function syncChips() {
    $$('.chip-cat').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-cat') === state.cat)); });
    $$('.chip-toggle').forEach(function (b) { b.setAttribute('aria-pressed', String(!!state[b.getAttribute('data-toggle')])); });
    $('#savedCount').textContent = favs.length ? favs.length : '';
    var sub = $('#subchips');
    var tags = SUBTAGS[state.cat];
    if (!tags) { sub.hidden = true; sub.innerHTML = ''; return; }
    sub.hidden = false;
    sub.setAttribute('data-cat', state.cat);
    sub.innerHTML = tags.map(function (t) {
      return '<button class="subchip" type="button" data-sub="' + esc(t[0]) + '" aria-pressed="' + (state.sub === t[0]) + '">' + esc(t[1]) + '</button>';
    }).join('');
  }

  function setCat(cat) {
    state.cat = cat;
    state.sub = null;
    syncChips();
    renderCards();
    updateTabs();
  }

  function resetFilters(silent) {
    state.cat = 'alle'; state.sub = null; state.q = ''; state.today = false; state.free = false; state.saved = false;
    $('#search').value = '';
    $('#searchClear').hidden = true;
    syncChips();
    if (!silent) renderCards();
    updateTabs();
  }

  /* ==========================================================================
     I dag
     ========================================================================== */
  var expanded = {};

  function agendaRow(x, kind) {
    var s = x.s, st = x.st, time = '', cls = '';
    if (kind === 'now') { time = st.to != null ? 'til ' + fmtMin(st.to) : 'Nu'; cls = ' is-now'; }
    else if (kind === 'later') time = fmtMin(st.from);
    else time = st.to != null ? 'til ' + fmtMin(st.to) : (s.seasonal ? 'Åbent' : 'Hele dagen');
    var title = s.venue || s.name;
    var sub = s.venue ? s.name : s.note;
    return '<li><button class="arow" type="button" data-cat="' + s.cat + '" data-go="' + s.id + '">' +
      '<span class="arow-time' + cls + '">' + esc(time) + '</span>' +
      '<span class="arow-main"><span class="arow-name">' + esc(title) + '</span><span class="arow-sub">' + esc(sub) + '</span></span>' +
      (s.price ? '<span class="arow-price">' + esc(s.price) + '</span>' : '<span></span>') +
      '</button></li>';
  }

  function fillAgenda(el, key, items, kind, emptyText) {
    if (!items.length) { el.innerHTML = '<li class="agenda-empty">' + esc(emptyText) + '</li>'; return; }
    var show = expanded[key] ? items : items.slice(0, AGENDA_LIMIT);
    var html = show.map(function (x) { return agendaRow(x, kind); }).join('');
    if (items.length > AGENDA_LIMIT) {
      html += '<li><button class="agenda-more" type="button" data-expand="' + key + '">' +
        (expanded[key] ? 'Vis færre' : 'Vis ' + (items.length - AGENDA_LIMIT) + ' mere') + '</button></li>';
    }
    el.innerHTML = html;
  }

  function renderToday() {
    var items = activeSpots().map(function (s) { return { s: s, st: statusAt(s, T) }; });
    var nowL = items.filter(function (x) { return x.st.kind === 'now'; })
      .sort(function (a, b) { return (a.st.to == null ? 9999 : a.st.to) - (b.st.to == null ? 9999 : b.st.to); });
    var later = items.filter(function (x) { return x.st.kind === 'later'; })
      .sort(function (a, b) { return a.st.from - b.st.from || a.s.order - b.s.order; });
    var allday = items.filter(function (x) { return x.st.kind === 'today'; })
      .sort(function (a, b) {
        return (a.s.seasonal - b.s.seasonal) || (CAT_ORDER[a.s.cat] - CAT_ORDER[b.s.cat]) ||
          ((a.st.to || 9999) - (b.st.to || 9999)) || a.s.order - b.s.order;
      });

    fillAgenda($('#agendaNow'), 'now', nowL, 'now', 'Intet kører lige nu. Se hvad der starter senere.');
    fillAgenda($('#agendaLater'), 'later', later, 'later', 'Der starter ikke mere i dag. Kig på i morgen i guiden.');
    fillAgenda($('#agendaAllday'), 'allday', allday, 'today', 'Ingen heldagstilbud i dag.');

    var clock = 'kl. ' + fmtMin(T.mins);
    $('#todayDate').textContent = cap(DAY_LONG[T.dow]) + ' ' + fmtDate(T.iso, true) + ' · ' + clock;
    var parts = [];
    if (nowL.length) parts.push(nowL.length + ' ting kører lige nu');
    if (later.length) parts.push(later.length + ' starter senere i dag');
    $('#todaySummary').textContent = parts.length
      ? cap(parts.join(', og ')) + '. Tryk på en linje for at se detaljer.'
      : 'Roligt i aften — se guiden for i morgen.';

    var live = $('#heroLiveText');
    if (nowL.length) live.textContent = cap(DAY_LONG[T.dow]) + ' ' + clock + ' · ' + nowL.length + ' ting kører lige nu';
    else if (later.length) live.textContent = cap(DAY_LONG[T.dow]) + ' ' + clock + ' · næste starter kl. ' + fmtMin(later[0].st.from);
    else live.textContent = cap(DAY_LONG[T.dow]) + ' ' + clock + ' · se hvad der sker i morgen';
    $('#heroLive .live-dot').style.visibility = nowL.length ? 'visible' : 'hidden';
  }

  /* ==========================================================================
     Jul-karrusel
     ========================================================================== */
  function renderJul() {
    var jul = activeSpots().filter(function (s) { return s.cat === 'jul'; });
    var has = jul.length > 0;
    $('#jul').hidden = !has;
    $$('[data-season-link], [data-season-chip]').forEach(function (el) { el.hidden = !has; });
    if (!has) return;

    var rows = jul.map(function (s) {
      var st = statusAt(s, T);
      var openToday = st.kind === 'now' || st.kind === 'later' || st.kind === 'today';
      var calIso = openToday ? T.iso : nextOpen(s, addDays(T.iso, st.kind === 'done' ? 1 : 0)) || lastDate(s);
      return { s: s, st: st, openToday: openToday, calIso: calIso };
    }).sort(function (a, b) {
      if (a.openToday !== b.openToday) return a.openToday ? -1 : 1;
      if (a.calIso !== b.calIso) return a.calIso < b.calIso ? -1 : 1;
      return lastDate(a.s) < lastDate(b.s) ? -1 : 1;
    });

    $('#julRail').innerHTML = rows.map(function (r) {
      var s = r.s, st = r.st, txt, live = false;
      if (st.kind === 'now') { txt = st.to != null ? 'Åben nu · til ' + fmtMin(st.to) : 'I gang nu'; live = true; }
      else if (st.kind === 'later') txt = 'I dag kl. ' + fmtMin(st.from);
      else if (st.kind === 'today') txt = st.to != null ? 'I dag · til ' + fmtMin(st.to) : 'Åben i dag';
      else {
        var diff = dayDiff(T.iso, r.calIso);
        txt = diff === 1 ? 'I morgen' : diff < 7 ? cap(DAY_LONG[isoDow(r.calIso)]) : 'Om ' + diff + ' dage';
      }
      var isToday = r.calIso === T.iso;
      return '<article class="xcard">' +
        '<div class="xcard-top">' +
        '<span class="cal" aria-hidden="true"><span class="cal-m">' + (isToday ? 'I DAG' : MON_CAL[+r.calIso.slice(5, 7) - 1]) + '</span>' +
        '<span class="cal-d">' + (+r.calIso.slice(8, 10)) + '</span></span>' +
        '<span class="xstatus">' + (live ? '<span class="live-dot" aria-hidden="true"></span>' : '') + esc(txt) + '</span></div>' +
        '<div class="xcard-body">' +
        '<h3 class="xcard-title"><button class="xcard-hit" type="button" data-go="' + s.id + '">' + esc(s.name) + '</button></h3>' +
        '<p class="xcard-where">' + icon('i-pin') + esc(s.where) + '</p>' +
        '<p class="xcard-note">' + esc(s.note) + '</p>' +
        '<div class="xcard-foot"><span>' + esc(seasonLabel(s)) + '</span>' + (s.price ? '<span class="price" data-cat="jul">' + esc(s.price) + '</span>' : '') + '</div>' +
        '</div></article>';
    }).join('');
  }

  /* ==========================================================================
     Kort (Leaflet)
     ========================================================================== */
  var map = null, tiles = null, markers = {}, meMarker = null, pendingFit = true;

  function isDark() {
    var a = root.getAttribute('data-theme');
    if (a) return a === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  // OpenStreetMap-fliser; farverne tilpasses lyst/mørkt tema med et CSS-filter (--tile-filter).
  var TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

  function initMap() {
    if (map || !window.L || !$('#map').offsetParent) return;
    map = L.map('map', { scrollWheelZoom: false, keyboard: false, zoomControl: true, zoomSnap: 0.25 });
    tiles = L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    map.on('click', function () { map.scrollWheelZoom.enable(); });
    map.on('mouseout', function () { map.scrollWheelZoom.disable(); });
    pendingFit = true;
    if (!renderMarkers(lastList, true)) map.setView(CENTER, 14);
    if (userPos) showMe();
  }

  function popupHTML(group) {
    var items = group.items;
    var venues = items.map(function (x) { return x.s.venue || x.s.name; });
    var same = venues.every(function (v) { return v === venues[0]; });
    var title = same ? venues[0] : items[0].s.addr;
    var html = '<div class="pp-addr">' + esc(title) + '</div>';
    items.forEach(function (x) {
      var s = x.s, info = statusInfo(s, statusAt(s, T), T);
      html += '<div class="pp-item" data-cat="' + s.cat + '">' +
        '<div class="pp-row"><i></i><span>' + esc(!same && s.venue ? s.name + ' · ' + s.venue : s.name) + '</span>' + (s.price ? '<span class="pp-price">' + esc(s.price) + '</span>' : '') + '</div>' +
        '<div class="pp-note">' + esc(s.note) + '</div>' +
        (info.text ? '<div class="pp-status ' + info.cls + '">' + esc(info.text) + '</div>' : '') +
        '</div>';
    });
    var first = items[0].s;
    html += '<div class="pp-actions"><a class="pp-primary" href="' + routeUrl(first) + '" target="_blank" rel="noopener">' + icon('i-route') + 'Rute</a>' +
      '<button type="button" data-go="' + first.id + '">' + icon('i-liste') + 'Se i listen</button></div>';
    return html;
  }

  function renderMarkers(list, fit) {
    if (!map) return;
    Object.keys(markers).forEach(function (k) { map.removeLayer(markers[k].marker); });
    markers = {};
    var groups = {};
    list.forEach(function (x) {
      if (!x.s.coords) return;
      var g = groups[x.s.locKey] || (groups[x.s.locKey] = { coords: x.s.coords, items: [] });
      g.items.push(x);
    });
    var all = [];
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      var cats = g.items.map(function (x) { return x.s.cat; }).filter(function (c, i, a) { return a.indexOf(c) === i; });
      var single = cats.length === 1;
      var color = single ? 'var(--c-' + cats[0] + ')' : 'var(--c-multi)';
      var inner = single ? icon(CATS[cats[0]].icon) : '<b style="font-size:13px">' + g.items.length + '</b>';
      var badge = single && g.items.length > 1 ? '<span class="pin-count">' + g.items.length + '</span>' : '';
      var m = L.marker(g.coords, {
        icon: L.divIcon({ className: 'pin', html: '<span class="pin-dot" style="--c:' + color + '">' + inner + badge + '</span>', iconSize: [32, 32], iconAnchor: [16, 16], popupAnchor: [0, -16] }),
        keyboard: false, riseOnHover: true
      });
      m.bindPopup(function () { return popupHTML(g); }, { maxWidth: 290, autoPanPaddingTopLeft: L.point(16, 70), autoPanPaddingBottomRight: L.point(16, 16) });
      m.addTo(map);
      markers[k] = { marker: m, group: g };
      all.push(g.coords);
    });
    if ((fit || pendingFit) && all.length) {
      var near = all.filter(function (c) { return distance(CENTER, c) < 1250; });
      var pts = near.length >= 2 ? near : all;
      if (pts.length === 1) map.setView(pts[0], 16);
      else map.fitBounds(pts, { padding: [24, 24], maxZoom: 16 });
      pendingFit = false;
      return true;
    }
    return false;
  }

  function showOnMap(id) {
    var s = BY_ID[id];
    if (!s || !s.coords) return;
    if (window.innerWidth < 1024) setView('map');
    initMap();
    if (!map) return;
    var key = s.locKey;
    setTimeout(function () {
      map.invalidateSize();
      if (!markers[key]) renderMarkers([{ s: s, st: statusAt(s, T) }].concat(lastList), false);
      map.setView(s.coords, 17, { animate: !reducedMotion });
      if (markers[key]) markers[key].marker.openPopup();
      if (window.innerWidth < 1024) scrollToExplore();
    }, 80);
  }

  function highlight(locKey, on) {
    var m = markers[locKey];
    if (m && m.marker._icon) m.marker._icon.classList.toggle('is-hot', on);
  }

  function showMe() {
    if (!map || !userPos) return;
    if (meMarker) map.removeLayer(meMarker);
    meMarker = L.marker(userPos, { icon: L.divIcon({ className: 'pin', html: '<span class="me-dot"></span>', iconSize: [18, 18], iconAnchor: [9, 9] }), keyboard: false, interactive: false, zIndexOffset: -100 }).addTo(map);
  }

  /* ==========================================================================
     Visning, scroll og navigation
     ========================================================================== */
  var explore = $('#guide');

  function stickyTop() { return parseFloat(getComputedStyle(root).getPropertyValue('--sticky-top')) || 0; }

  function scrollToExplore() {
    var body = $('.explore-body');
    var top = body.getBoundingClientRect().top + window.pageYOffset - stickyTop() - $('#chipbar').offsetHeight - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? 'auto' : 'smooth' });
  }

  function setView(v) {
    state.view = v;
    explore.setAttribute('data-view', v);
    var btn = $('#viewToggle');
    btn.innerHTML = v === 'map' ? icon('i-liste') + '<span>Vis liste</span>' : icon('i-kort') + '<span>Vis kort</span>';
    if (v === 'map') {
      initMap();
      setTimeout(function () { if (map) map.invalidateSize(); }, 30);
    }
    updateTabs();
  }

  function goToCard(id) {
    var s = BY_ID[id];
    if (!s) return;
    if (!matches(s, statusAt(s, T))) { resetFilters(true); }
    if (state.near) { state.near = false; $('#nearBtn').setAttribute('aria-pressed', 'false'); }
    setView('list');
    renderCards();
    var el = document.getElementById(id);
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.pageYOffset - stickyTop() - $('#chipbar').offsetHeight - 16;
    window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? 'auto' : 'smooth' });
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    setTimeout(function () { el.classList.remove('is-flash'); }, 2000);
    if (map && s.coords && window.innerWidth >= 1024) map.panTo(s.coords);
  }

  var tabs = $$('.tab');
  function updateTabs() {
    var y = window.pageYOffset + window.innerHeight * 0.35;
    var guideTop = explore.getBoundingClientRect().top + window.pageYOffset;
    var idagTop = $('#idag').getBoundingClientRect().top + window.pageYOffset;
    var active = null;
    if (y >= guideTop) {
      if (state.view === 'map') active = 'kort';
      else if (CATS[state.cat] && state.cat !== 'jul') active = state.cat;
    } else if (y >= idagTop) active = 'idag';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === active;
      t.classList.toggle('is-active', on);
      if (on) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
    });
  }

  var topbar = $('#topbar'), hero = $('#top'), chipbar = $('#chipbar');
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      topbar.classList.toggle('is-solid', window.pageYOffset > hero.offsetHeight - 90);
      var r = chipbar.getBoundingClientRect();
      chipbar.classList.toggle('is-stuck', r.top <= stickyTop() + 1 && explore.getBoundingClientRect().bottom > r.height + 40);
      updateTabs();
    });
  }

  /* ==========================================================================
     Tema
     ========================================================================== */
  function applyThemeUI() {
    var dark = isDark();
    $$('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', dark ? 'Skift til lyst tema' : 'Skift til mørkt tema');
      var use = b.querySelector('use');
      if (use) use.setAttribute('href', dark ? '#i-sun' : '#i-moon');
    });
    $$('meta[name="theme-color"]').forEach(function (m) { m.setAttribute('content', dark ? '#0E1319' : '#F5F1E8'); });
  }
  function toggleTheme() {
    var next = isDark() ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('aarhus-theme', next); } catch (e) {}
    applyThemeUI();
  }

  /* ==========================================================================
     Himmel: stjerner, sne og lys i vinduerne
     ========================================================================== */
  function buildSky() {
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }

    var stars = $('#stars'), html = '';
    for (var i = 0; i < 70; i++) {
      var sz = (rnd() * 1.6 + 0.8).toFixed(1);
      html += '<span style="left:' + (rnd() * 100).toFixed(2) + '%;top:' + (rnd() * 100).toFixed(2) + '%;width:' + sz + 'px;height:' + sz + 'px;animation-delay:-' + (rnd() * 4).toFixed(2) + 's;opacity:' + (0.4 + rnd() * 0.6).toFixed(2) + '"></span>';
    }
    stars.innerHTML = html;

    var winter = T.m === 12 || T.m === 1 || (T.m === 11 && T.d >= 20);
    if (winter && !reducedMotion) {
      var flakes = '';
      for (var j = 0; j < 38; j++) {
        var size = (rnd() * 3 + 2).toFixed(1);
        var dur = (rnd() * 10 + 10).toFixed(1);
        flakes += '<span style="left:' + (rnd() * 100).toFixed(2) + '%;width:' + size + 'px;height:' + size + 'px;opacity:' + (0.45 + rnd() * 0.5).toFixed(2) +
          ';animation-duration:' + dur + 's;animation-delay:-' + (rnd() * 20).toFixed(1) + 's;--drift:' + Math.round(rnd() * 80 - 40) + 'px"></span>';
      }
      $('#snow').innerHTML = flakes;
    }

    var layer = $('#windowLayer');
    var ns = 'http://www.w3.org/2000/svg';
    var blocks = [[0, 215, 60, 47], [60, 215, 70, 47], [130, 205, 70, 57], [270, 200, 60, 62], [330, 212, 70, 50], [400, 210, 52, 52],
      [1006, 226, 54, 36], [1060, 222, 64, 40], [1124, 210, 76, 52], [1270, 218, 70, 44], [1340, 214, 100, 48]];
    var frag = document.createDocumentFragment();
    blocks.forEach(function (b) {
      var cols = Math.max(2, Math.floor(b[2] / 14)), rows = Math.max(2, Math.floor(b[3] / 15));
      for (var c = 0; c < cols; c++) {
        for (var r = 0; r < rows; r++) {
          if (rnd() > 0.6) continue;
          var rect = document.createElementNS(ns, 'rect');
          rect.setAttribute('x', (b[0] + 6 + c * (b[2] - 10) / cols).toFixed(1));
          rect.setAttribute('y', (b[1] + 8 + r * (b[3] - 14) / rows).toFixed(1));
          rect.setAttribute('width', '4.5');
          rect.setAttribute('height', '6');
          var lit = rnd() > 0.4;
          rect.setAttribute('fill', lit ? 'var(--win-lit)' : 'var(--win-dark)');
          rect.setAttribute('opacity', lit ? 'var(--win-o)' : '0.35');
          frag.appendChild(rect);
        }
      }
    });
    // Domkirkens buede vinduer
    [534, 552, 570, 632 - 20].forEach(function (x) {
      var w = document.createElementNS(ns, 'rect');
      w.setAttribute('x', x); w.setAttribute('y', 200); w.setAttribute('width', 6); w.setAttribute('height', 16); w.setAttribute('rx', 3);
      w.setAttribute('fill', 'var(--win-lit)'); w.setAttribute('opacity', 'var(--win-o)');
      frag.appendChild(w);
    });
    layer.appendChild(frag);
  }

  /* ==========================================================================
     Hændelser
     ========================================================================== */
  function bind() {
    $$('[data-theme-toggle]').forEach(function (b) { b.addEventListener('click', toggleTheme); });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () { if (!root.getAttribute('data-theme')) applyThemeUI(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
    }

    // kategori, toggles og underfiltre
    $('#chipbar').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-cat') && b.classList.contains('chip-cat')) { setCat(b.getAttribute('data-cat')); return; }
      if (b.hasAttribute('data-toggle')) {
        var k = b.getAttribute('data-toggle');
        state[k] = !state[k];
        if (k === 'saved' && state.saved && !favs.length) toast('Tryk på hjertet på et sted for at gemme det');
        syncChips(); renderCards(); return;
      }
      if (b.hasAttribute('data-sub')) {
        var t = b.getAttribute('data-sub');
        state.sub = state.sub === t ? null : t;
        syncChips(); renderCards();
      }
    });

    // søgning
    var search = $('#search'), clear = $('#searchClear'), deb;
    search.addEventListener('input', function () {
      clear.hidden = !search.value;
      clearTimeout(deb);
      deb = setTimeout(function () { state.q = search.value.trim(); renderCards(); }, 120);
    });
    search.addEventListener('keydown', function (e) { if (e.key === 'Enter') search.blur(); });
    clear.addEventListener('click', function () { search.value = ''; clear.hidden = true; state.q = ''; renderCards(); search.focus(); });

    // nær mig
    $('#nearBtn').addEventListener('click', function () {
      var btn = this;
      if (state.near) { state.near = false; btn.setAttribute('aria-pressed', 'false'); renderCards(); return; }
      if (!navigator.geolocation) { toast('Din browser kan ikke finde din placering'); return; }
      btn.setAttribute('aria-busy', 'true');
      navigator.geolocation.getCurrentPosition(function (pos) {
        btn.removeAttribute('aria-busy');
        userPos = [pos.coords.latitude, pos.coords.longitude];
        state.near = true;
        btn.setAttribute('aria-pressed', 'true');
        renderCards();
        showMe();
        toast(distance(CENTER, userPos) > 30000 ? 'Du er langt fra Aarhus — men her er afstandene' : 'Sorteret efter afstand til dig');
      }, function () {
        btn.removeAttribute('aria-busy');
        toast('Kunne ikke finde din placering');
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
    });

    // nulstil
    $('#resetFilters').addEventListener('click', function () { resetFilters(); });
    $('#emptyReset').addEventListener('click', function () { resetFilters(); });

    // kort-knapper, favoritter, "gå til"
    document.addEventListener('click', function (e) {
      var fav = e.target.closest('[data-fav]');
      if (fav) {
        var id = fav.getAttribute('data-fav');
        var on = toggleFav(id);
        fav.setAttribute('aria-pressed', String(on));
        fav.querySelector('use').setAttribute('href', on ? '#i-heart-fill' : '#i-heart');
        var s = BY_ID[id];
        fav.setAttribute('aria-label', (on ? 'Fjern ' : 'Gem ') + (s.venue ? s.name + ' på ' + s.venue : s.name));
        $('#savedCount').textContent = favs.length ? favs.length : '';
        toast(on ? 'Gemt — find det under “Gemte”' : 'Fjernet fra gemte');
        if (state.saved && !on) renderCards();
        return;
      }
      var mb = e.target.closest('[data-map]');
      if (mb) { showOnMap(mb.getAttribute('data-map')); return; }
      var go = e.target.closest('[data-go]');
      if (go) { if (map) map.closePopup(); goToCard(go.getAttribute('data-go')); return; }
      var ex = e.target.closest('[data-expand]');
      if (ex) { var k = ex.getAttribute('data-expand'); expanded[k] = !expanded[k]; renderToday(); return; }
      var gc = e.target.closest('[data-goto-cat]');
      if (gc) {
        e.preventDefault();
        setView('list');
        setCat(gc.getAttribute('data-goto-cat'));
        scrollToExplore();
        return;
      }
      var gv = e.target.closest('[data-goto-view]');
      if (gv) {
        e.preventDefault();
        setView('map');
        scrollToExplore();
        return;
      }
    });

    $('#seeAllToday').addEventListener('click', function () {
      resetFilters(true);
      state.today = true;
      syncChips();
      setView('list');
      renderCards();
      scrollToExplore();
    });

    $('#viewToggle').addEventListener('click', function () {
      setView(state.view === 'map' ? 'list' : 'map');
      scrollToExplore();
    });

    // fremhæv nål ved hover på et kort (computer)
    var cards = $('#cards');
    cards.addEventListener('mouseover', function (e) {
      var c = e.target.closest('.card');
      if (c) highlight(BY_ID[c.id] && BY_ID[c.id].locKey, true);
    });
    cards.addEventListener('mouseout', function (e) {
      var c = e.target.closest('.card');
      if (c && !c.contains(e.relatedTarget)) highlight(BY_ID[c.id] && BY_ID[c.id].locKey, false);
    });

    // jul-karrusel pile
    $$('[data-rail]').forEach(function (b) {
      b.addEventListener('click', function () {
        var rail = $('#julRail');
        var dir = b.getAttribute('data-rail') === 'next' ? 1 : -1;
        rail.scrollBy({ left: dir * Math.min(rail.clientWidth * 0.85, 660), behavior: reducedMotion ? 'auto' : 'smooth' });
      });
    });

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1024) { initMap(); if (map) map.invalidateSize(); }
      onScroll();
    });

    // kortet indlæses først, når det er tæt på skærmen
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { initMap(); if (map) io.disconnect(); } });
      }, { rootMargin: '300px' });
      io.observe($('#kort'));
    } else {
      initMap();
    }

    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(true); });
  }

  /* ==========================================================================
     Ur
     ========================================================================== */
  function tick(force) {
    var t = now();
    if (!force && t.mins === T.mins && t.iso === T.iso) return;
    var dayChanged = t.iso !== T.iso;
    T = t;
    renderToday();
    renderJul();
    if (dayChanged) renderCards(); else updateStatuses();
  }

  /* ==========================================================================
     Start
     ========================================================================== */
  buildSky();
  applyThemeUI();
  bind();
  syncChips();
  renderToday();
  renderJul();
  renderCards();
  setView('list');
  onScroll();
  var upd = G.updated;
  $('#updatedText').textContent = 'Opdateret ' + fmtDate(upd, true) + ' ' + upd.slice(0, 4);
  setInterval(function () { tick(false); }, 20000);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
