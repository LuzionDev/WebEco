// Asistente: (1) lectura de recibos por imagen con OCR en el navegador y (2) recomendaciones personalizadas.
// El OCR usa Tesseract.js (se descarga solo al pulsar "Leer recibo"); la imagen nunca sale del dispositivo.
(function () {
  'use strict';
  var TF = window.EcoTarifas, I = window.EcoI18n;
  var T = function () { return I.t.apply(I, arguments); };
  var $ = function (id) { return document.getElementById(id); };
  var money = function (n) { return 'S/ ' + n.toFixed(2); };

  /* ------------------------------------------------------------------ */
  /* 1. Interpretación del texto de un recibo                            */
  /* ------------------------------------------------------------------ */
  function num(str) {                       // "1,234.50" | "1.234,50" | "12,5" -> número
    var s = String(str).replace(/\s/g, ''), c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c > -1) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
    else if (d > -1 && s.split('.').length > 2) s = s.replace(/\./g, '');
    return parseFloat(s);
  }
  function findAll(re, text) {
    var out = [], m; re = new RegExp(re.source, 'gi');
    while ((m = re.exec(text))) out.push({ v: num(m[1]), ctx: text.slice(Math.max(0, m.index - 50), m.index).toLowerCase() });
    return out;
  }
  function pick(list, ctxRe, lo, hi) {      // prefiere el valor cuyo contexto menciona "consumo", etc.
    list = list.filter(function (x) { return x.v >= lo && x.v <= hi; });
    var pref = list.filter(function (x) { return ctxRe.test(x.ctx); });
    return (pref[0] || list[0] || {}).v;
  }
  var AMT = '(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
  function parseRecibo(raw) {
    var text = String(raw || '').replace(/\s+/g, ' ');
    var res = {};
    res.kwh = pick(findAll(/(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d{1,4}(?:[.,]\d{1,2})?)\s*k\s?w\s?h/, text), /consum|energ|factur/, 1, 5000);
    res.m3 = pick(findAll(/(\d{1,4}(?:[.,]\d{1,2})?)\s*m\s?[3³]/, text), /consum|volum|factur|agua/, 0.5, 500);
    var pats = [
      'total\\s*(?:a\\s*)?pagar[^\\d]{0,30}?' + AMT,
      '(?:importe|monto)\\s*total[^\\d]{0,30}?' + AMT,
      'total[^\\d]{0,20}?' + AMT
    ], m, i, v;
    for (i = 0; i < pats.length && res.monto === undefined; i++) {
      m = new RegExp(pats[i], 'i').exec(text);
      if (m) { v = num(m[1]); if (v >= 1 && v <= 20000) res.monto = v; }
    }
    if (res.monto === undefined) {          // último recurso: el mayor monto con "S/"
      var all = findAll(new RegExp('s\\/\\.?\\s*' + AMT), text).map(function (x) { return x.v; })
        .filter(function (x) { return x >= 1 && x <= 20000; });
      if (all.length) res.monto = Math.max.apply(null, all);
    }
    Object.keys(res).forEach(function (k) { if (res[k] === undefined || isNaN(res[k])) delete res[k]; });
    return res;
  }

  /* ------------------------------------------------------------------ */
  /* 2. Lectura de la imagen (OCR)                                       */
  /* ------------------------------------------------------------------ */
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  function loadTess() {
    if (window.Tesseract) return Promise.resolve();
    return new Promise(function (ok, fail) {
      var s = document.createElement('script');
      s.src = TESS; s.onload = ok; s.onerror = function () { fail(new Error('load')); };
      document.head.appendChild(s);
    });
  }
  function prep(file) {                     // reduce el tamaño y sube el contraste para leer mejor
    return new Promise(function (ok, fail) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var r = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        var g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.4)';
        g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : fail(new Error('blob')); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('img')); };
      img.src = url;
    });
  }

  var file = null, status = { key: 'sc.idle', arg: null }, prevUrl = null;
  function setStatus(key, arg) {
    status = { key: key, arg: arg };
    $('scStatus').textContent = arg == null ? T(key) : T(key, arg);
  }
  function setBar(p) { $('scBar').style.width = Math.round(p * 100) + '%'; }

  $('scFile').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = null; }
    if (!f) { file = null; $('scRead').disabled = true; $('scPrev').hidden = true; setStatus('sc.idle'); return; }
    if (!/^image\//.test(f.type)) {
      file = null; $('scRead').disabled = true; $('scPrev').hidden = true; setStatus('sc.badtype'); return;
    }
    file = f; prevUrl = URL.createObjectURL(f);
    $('scPrev').src = prevUrl; $('scPrev').hidden = false;
    $('scRead').disabled = false; setBar(0); setStatus('sc.ready');
  });

  $('scRead').addEventListener('click', function () {
    if (!file) return;
    var btn = this; btn.disabled = true; setBar(0); setStatus('sc.loading');
    loadTess().then(function () { return prep(file); }).then(function (img) {
      return window.Tesseract.recognize(img, 'spa', {
        logger: function (m) {
          if (m.status === 'recognizing text') { setBar(m.progress); setStatus('sc.reading', Math.round(m.progress * 100)); }
        }
      });
    }).then(function (r) {
      var d = parseRecibo(r && r.data && r.data.text);
      if ('kwh' in d) $('dKwh').value = d.kwh;
      if ('m3' in d) $('dM3').value = d.m3;
      if ('monto' in d) $('dAmt').value = d.monto;
      setBar(1); setStatus(Object.keys(d).length ? 'sc.done' : 'sc.nodata');
    }).catch(function () { setBar(0); setStatus('sc.fail'); })
      .then(function () { btn.disabled = false; });
  });

  /* ------------------------------------------------------------------ */
  /* 3. Recomendaciones personalizadas                                   */
  /* ------------------------------------------------------------------ */
  // L = litros/mes, K = kWh/mes (valores referenciales). effort: 1 fácil, 2 moderado, 3 más esfuerzo.
  var TIPS = [
    { id: 'shower', area: 'agua', effort: 2, calc: function (p) { return p.mins > 5 ? { L: (p.mins - 5) * TF.L_MIN * p.ppl * 30, K: 0 } : null; } },
    { id: 'tap', area: 'agua', effort: 1, done: 'tap', calc: function (p) { return { L: 12 * p.ppl * 30, K: 0 }; } },
    { id: 'lights', area: 'luz', effort: 1, done: 'lights', calc: function () { return { L: 0, K: 9 }; } },
    { id: 'charger', area: 'luz', effort: 1, done: 'charger', calc: function () { return { L: 0, K: 3 }; } },
    { id: 'strip', area: 'luz', effort: 1, done: 'strip', calc: function () { return { L: 0, K: 8 }; } },
    { id: 'led', area: 'luz', effort: 2, done: 'led', calc: function () { return { L: 0, K: 12 }; } },
    { id: 'laundry', area: 'ambos', effort: 2, done: 'laundry', calc: function () { return { L: 240, K: 1.6 }; } },
    { id: 'leaks', area: 'agua', effort: 3, calc: function () { return { L: 600, K: 0 }; } }
  ];

  function readPrefs() {
    var done = {};
    document.querySelectorAll('#rcForm input[name=done]').forEach(function (c) { done[c.value] = c.checked; });
    var val = function (id) { var v = parseFloat($(id).value); return isNaN(v) || v <= 0 ? null : v; };
    return {
      ppl: +$('ppl').value, mins: +$('shw').value,
      prio: document.querySelector('#rcForm input[name=prio]:checked').value,
      effort: document.querySelector('#rcForm input[name=effort]:checked').value,
      done: done, kwh: val('dKwh'), m3: val('dM3'), monto: val('dAmt')
    };
  }
  function recomendar(p) {
    var out = [];
    TIPS.forEach(function (t) {
      if (t.done && p.done[t.done]) return;
      if (p.effort === 'easy' && t.effort > 1) return;
      var r = t.calc(p); if (!r) return;
      var money_ = r.L * TF.S_L + r.K * TF.S_KWH, w = 1;
      if (p.prio !== 'ambos') w = t.area === p.prio ? 1.5 : t.area === 'ambos' ? 1.25 : 1;
      out.push({ id: t.id, effort: t.effort, L: r.L, K: r.K, money: money_, score: money_ * w });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, 5);
  }

  var state = null;                         // último resultado, para volver a pintarlo al cambiar de idioma
  function pct(x) { return x > 0 && x < 1 ? '<1' : String(Math.min(100, Math.round(x))); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function render() {
    var box = $('rcOut'); if (!state) return;
    box.innerHTML = '';
    if (!state.recs.length) { box.appendChild(el('p', 'sub', T('rc.none'))); return; }
    var totL = 0, totK = 0, totM = 0;
    state.recs.forEach(function (r) { totL += r.L; totK += r.K; totM += r.money; });

    box.appendChild(el('p', 'total', T('rc.total', money(totM))));
    var lines = [];
    if (state.kwh && totK > 0) lines.push(T('rc.pct.luz', pct(totK / state.kwh * 100), state.kwh));
    if (state.m3 && totL > 0) lines.push(T('rc.pct.agua', pct(totL / (state.m3 * 1000) * 100), state.m3));
    if (lines.length) box.appendChild(el('p', 'sub', T('rc.based') + ' ' + lines.join(' ')));

    var ol = el('ol', 'tips');
    state.recs.forEach(function (r) {
      var li = el('li', 'tip'), head = el('div', 'tip-h');
      head.appendChild(el('h3', null, T('t.' + r.id + '.h')));
      head.appendChild(el('span', 'badge e' + r.effort, T('rc.e' + r.effort)));
      li.appendChild(head);
      li.appendChild(el('p', null, T('t.' + r.id + '.p', state.mins)));
      var parts = [money(r.money) + ' ' + T('rc.permonth')];
      if (r.L) parts.push(Math.round(r.L).toLocaleString(I.locale()) + ' L');
      if (r.K) parts.push(r.K.toFixed(1) + ' kWh');
      li.appendChild(el('p', 'save', '≈ ' + parts.join(' · ')));
      ol.appendChild(li);
    });
    box.appendChild(ol);
    box.appendChild(el('p', 'sub note', T('rc.note')));
  }
  function generar() {
    var p = readPrefs();
    state = { recs: recomendar(p), kwh: p.kwh, m3: p.m3, mins: p.mins };
    render();
  }

  $('rcForm').addEventListener('submit', function (e) { e.preventDefault(); generar(); });
  $('scGo').addEventListener('click', function () {
    generar();
    var s = $('recomendaciones'); if (s && s.scrollIntoView) s.scrollIntoView();
    location.hash = 'recomendaciones';
  });
  [['ppl', 'pplO'], ['shw', 'shwO']].forEach(function (x) {
    var r = $(x[0]), o = $(x[1]);
    r.addEventListener('input', function () { o.textContent = r.value; }); o.textContent = r.value;
  });

  I.on(function () { setStatus(status.key, status.arg); render(); });
  setStatus(status.key);

  window.EcoAsistente = { parseRecibo: parseRecibo, recomendar: recomendar }; // útil para pruebas
})();
