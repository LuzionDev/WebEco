// Interacciones de la landing: hábitos de un toque, temporizador, simulador y formulario.
// Los textos pasan por EcoI18n (js/idioma.js) para poder cambiar de idioma.
(function () {
  'use strict';
  // Tarifas referenciales: se editan en js/tarifas.js
  var S_L = EcoTarifas.S_L, S_KWH = EcoTarifas.S_KWH, L_MIN = EcoTarifas.L_MIN;
  var $ = function (id) { return document.getElementById(id); };
  var money = function (n) { return 'S/ ' + n.toFixed(2); };
  var I = window.EcoI18n;
  var T = function () { return I.t.apply(I, arguments); };

  // 1. Hábitos de un toque
  var habits = [
    {k: 'hab.1', l: 45, e: 0}, {k: 'hab.2', l: 12, e: 0},
    {k: 'hab.3', l: 0, e: 0.3}, {k: 'hab.4', l: 0, e: 0.1}
  ];
  var list = $('habits');
  function habitText(b, i) {
    var on = b.getAttribute('aria-pressed') === 'true';
    b.querySelector('.nm').textContent = T(habits[i].k);
    b.querySelector('.st').textContent = on ? '✓ ' + T('hab.done') : T('hab.pending');
  }
  habits.forEach(function (h, i) {
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.className = 'habit'; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<span class="nm"></span><span class="st"></span>';
    habitText(b, i);
    b.addEventListener('click', function () {
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      habitText(b, i);
      var L = 0, K = 0;
      list.querySelectorAll('.habit').forEach(function (x, j) {
        if (x.getAttribute('aria-pressed') === 'true') { L += habits[j].l; K += habits[j].e; }
      });
      $('kMoney').textContent = money(L * S_L + K * S_KWH);
      $('kWater').innerHTML = L + ' <small>L</small>';
      $('kEnergy').innerHTML = K.toFixed(1) + ' <small>kWh</small>';
    });
    li.appendChild(b); list.appendChild(li);
  });

  // 2. Temporizador de ducha
  var t0 = 0, acc = 0, iv = null, startKey = 'tim.start';
  function secs() { return acc + (iv ? (Date.now() - t0) / 1000 : 0); }
  function draw() {
    var s = Math.floor(secs()), m = Math.floor(s / 60), r = s % 60, meta = 300;
    $('tDisp').textContent = (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
    var L = secs() * L_MIN / 60;
    $('tLiters').textContent = T('tim.liters', Math.round(L), money(L * S_L));
    var bar = $('tBar'), over = s > meta;
    bar.style.width = Math.min(100, s / meta * 100) + '%';
    bar.classList.toggle('over', over);
    $('tStatus').textContent = s === 0 && !iv ? T('tim.idle')
      : over ? '✕ ' + T('tim.over') : '✓ ' + T('tim.ok');
    $('tStart').textContent = T(startKey);
  }
  $('tStart').addEventListener('click', function () {
    if (iv) { acc = secs(); clearInterval(iv); iv = null; startKey = 'tim.cont'; }
    else { t0 = Date.now(); iv = setInterval(draw, 250); startKey = 'tim.pause'; }
    draw();
  });
  $('tReset').addEventListener('click', function () {
    clearInterval(iv); iv = null; acc = 0; startKey = 'tim.start'; draw();
  });

  // 3. Simulador de ahorro mensual
  var min = $('min'), ppl = $('ppl'), luz = $('luz');
  function calc() {
    $('minO').textContent = min.value; $('pplO').textContent = ppl.value; $('luzO').textContent = luz.value;
    var L = min.value * L_MIN * ppl.value * 30;
    $('rMoney').textContent = money(L * S_L + luz.value * S_KWH);
    $('rDetail').textContent = T('calc.detail', L.toLocaleString(I.locale()), luz.value);
  }
  [min, ppl, luz].forEach(function (el) { el.addEventListener('input', calc); });

  // 4. Formulario: si hay errores se detiene; si es válido continúa a confirmacion.html
  var form = $('joinForm'), email = $('email'), perfil = $('perfil');
  var errKey = {emailErr: '', perfilErr: ''};
  function setErr(el, id, key) {
    errKey[id] = key;
    $(id).textContent = key ? '✕ ' + T(key) : '';
    el.setAttribute('aria-invalid', key ? 'true' : 'false');
    return !key;
  }
  form.addEventListener('submit', function (e) {
    var a = setErr(email, 'emailErr', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim()) ? '' : 'err.email');
    var b = setErr(perfil, 'perfilErr', perfil.value ? '' : 'err.perfil');
    if (!(a && b)) { e.preventDefault(); (a ? perfil : email).focus(); }
  });

  // Al cambiar de idioma se vuelven a escribir los textos generados por script
  function refresh() {
    list.querySelectorAll('.habit').forEach(habitText);
    draw(); calc();
    Object.keys(errKey).forEach(function (id) { if (errKey[id]) $(id).textContent = '✕ ' + T(errKey[id]); });
  }
  I.on(refresh);
  refresh();
})();
