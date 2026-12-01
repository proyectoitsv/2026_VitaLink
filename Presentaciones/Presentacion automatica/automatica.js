/* VitaLink · Presentación automática: una vuelta sin sonido que se repite sola.
   Todo sigue un solo reloj, que avanza con cada cuadro: por eso nada se desfasa, aunque quede prendida horas.
   F o clic: pantalla completa · → y ←: pasar a mano (después de un minuto sin tocar nada, vuelve a avanzar sola) · R: automático · 0: reinicia */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var B = window.Barrio, E = B.E, P3 = window.Pulsera3D, L = window.Luces, esc = $('escenario'), capa = $('capa'), telon = $('telon');

  // ---------- lo que se mueve sobre la calle ----------
  function rehacer(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function pulsera(p) { P3.pose(Object.assign({ ex: 0, correa: 1, cargador: 0, giro: 0, o: 1 }, p)); }
  function ondas() { var p = P3.centroPantalla(), o = $('ondas'); o.style.left = p.x + 'px'; o.style.top = p.y + 'px'; rehacer(o, 'va'); }
  function tel(x, y, ry, s, o) { var t = $('tel'); t.style.transform = 'translate(' + x + 'px,' + y + 'px) rotateY(' + ry + 'deg) scale(' + s + ')'; t.style.opacity = o; }
  // casi invisible en vez de oculto: así ya está preparado cuando tiene que entrar
  function sinTel() { tel(1560, 130, -50, .85, .002); }
  function pantalla(n) { document.querySelectorAll('.pant img').forEach(function (im) { im.classList.toggle('on', im.dataset.p === n); }); }
  function tapar(si) { capa.classList.toggle('on', si); tapada = si ? reloj : 1e9; }
  function color(verde) { esc.classList.toggle('verde', verde); P3.setColorTema(verde ? 0x3ecf5c : 0xe5484d); }
  var bolas = [].slice.call($('toques').children), tapada = 1e9;

  // contador analógico: cada dígito es una cinta. El de abajo rueda siempre y los demás, cuando les toca
  var FIN = 1200000, U = Math.log(FIN + 1) / Math.LN10;
  var contar = (function () {
    var cont = $('cuenta'), digs = [], html = '', ultimo = -1;
    for (var k = 6; k >= 0; k--) {
      html += '<span class="dig" data-k="' + k + '"><span class="cinta">';
      for (var d = 0; d <= 10; d++) html += '<span>' + (d % 10) + '</span>';
      html += '</span></span>' + (k === 6 || k === 3 ? '<span class="sep">.</span>' : '');
    }
    cont.innerHTML = html;
    cont.querySelectorAll('.dig').forEach(function (el) { digs[+el.dataset.k] = { el: el, cinta: el.firstChild, antes: 0 }; });
    return function (v) {
      if (v === ultimo) return;
      ultimo = v;
      digs.forEach(function (g, k) {
        var p10 = Math.pow(10, k), pos = k === 0 ? v % 10 : Math.floor(v / p10) % 10 + Math.max(0, v % p10 - (p10 - 1));
        var salto = Math.abs(pos - g.antes); if (salto > 5) salto = 10 - salto;
        g.cinta.style.transform = 'translateY(' + (-pos) + 'em)';
        g.cinta.style.filter = salto > .15 && v < FIN ? 'blur(' + Math.min(5, salto * 6).toFixed(1) + 'px)' : 'none';
        g.antes = pos; g.el.classList.toggle('cero', k > 0 && v < p10);
      });
    };
  })();
  contar(0);

  // ---------- las escenas ----------
  // dur: cuánto dura · s: cuánto tarda el movimiento · e y cam: cómo queda el barrio al terminar
  // cuando: en qué parte del movimiento cambia cada cosa · pasos: [segundo, qué pasa]
  // Cada escena empieza exactamente donde termina la anterior, y la primera, donde termina la última.
  var BASE = { luz: 1, cae: 0, pul: 0, dos: 0, senal: 0, arco: 0, auto: 0, pasa: 0, div: 0, hilo: 0, hj: 0, sale: 0, tapa: 0, logo: 0, campo: 0,
    espera: 0, kem: 0, ido: 0, manga: 0, negro: 0, rev: 0, pal: 0, vela: 0, alta: 0, aro: 0, coc: 0, bra: 0, pone: 0, plano: 0 };
  var VENTANA = { x: 970, y: 770, z: 2.75 }, YA = [0, 0.005], PISO = { h: 19.67, cae: 1, coc: 1 };
  var CARGANDO = { x: 450, y: 60, rx: -56, ry: 0, rz: -20, s: 1.12 };
  var ESCENAS = [
    // las luces de la palabra vuelven a bajar y la cámara llega a la ventana de Marta
    { id: 'marta', dur: 9, s: 6.6, e: { h: 19.5 }, cam: VENTANA, cuando: { logo: [0, 0.5], dos: [0.2, 0.42], pul: [0.42, 0.425], h: [0.1, 0.9], x: [0.3, 1], y: [0.3, 1], z: [0.3, 1] },
      pasos: [[0, function () { color(false); tapar(false); sinTel(); }], [3.6, velo], [4.4, texto]] },
    // su luz sale de la ventana, queda sola y se multiplica
    { id: 'numero', dur: 12.4, s: 3.3, e: { h: 19.5, vela: 1 }, cam: VENTANA,
      pasos: [[0, function () { $('velo').classList.remove('on'); contar(0); $('e-numero').classList.remove('a', 'b'); L.mover({ ciudad: 0, uno: 0, todos: 0, apaga: 0 }, 0); }],
        [1.3, function () { texto(); $('e-numero').classList.add('a'); }],
        [3.4, function () { L.activa = true; capa.classList.add('luces'); tapar(true); $('e-numero').classList.remove('a'); }],
        [4.1, function () { L.mover({ ciudad: 1 }, 5.2); $('e-numero').classList.add('b'); }]] },
    { id: 'cae', dur: 9.6, s: 8.2, e: PISO, cam: VENTANA, cuando: { vela: YA, h: YA, coc: [0.06, 0.24], cae: [0.2, 1] },
      pasos: [[0.15, function () { tapar(false); $('velo').classList.add('on'); }], [1.1, function () { L.activa = false; capa.classList.remove('luces'); $('cielo').style.opacity = 0; }], [1.2, texto]] },
    // ---- la pulsera. La calle queda quieta, tapada
    { id: 'pulsera', dur: 8, s: 1, e: PISO, cam: VENTANA,
      pasos: [[0, function () { color(false); P3.activa = true; P3.fijar({ x: 1000, y: 420, rx: 24, ry: 210, rz: -34, s: .7, o: 0, ex: 0, correa: 1, cargador: 0, giro: 0 }); tapar(true); texto(); }],
        [0.5, function () { pulsera({ x: 470, y: 20, rx: -26, ry: -30, rz: 10, s: 1.35 }); }],
        [1, function () { $('velo').classList.remove('on'); }],
        [3.7, avisar], [5.8, avisar]] },
    { id: 'aviso', dur: 10, s: 1, e: PISO, cam: VENTANA,
      pasos: [[0, function () { pantalla('panel'); pulsera({ x: 160, y: 330, rx: -30, ry: -20, rz: 8, s: .56 }); }], [0.3, texto],
        [0.5, function () { tel(1330, 98, -13, 1, 1); }],
        [2.6, function () { P3.vibrar(); ondas(); $('noti').classList.add('on'); rehacer($('tel'), 'sacude'); }],
        [5, function () { $('noti').classList.remove('on'); pantalla('caida'); }],
        [9.6, sinTel]] },
    { id: 'toques', dur: 7.6, s: 1, e: PISO, cam: VENTANA,
      pasos: [[0, function () { color(true); sinTel(); bolas.forEach(function (b) { b.classList.remove('on'); }); pulsera({ x: 560, y: 40, rx: -14, ry: -10, rz: 2, s: 1.25 }); }], [0.3, texto],
        [2.4, toque(0)], [2.7, soltar], [3.1, toque(1)], [3.4, soltar], [3.8, toque(2)], [4.2, avisar], [6.9, soltar]] },
    { id: 'carga', dur: 7.6, s: 1, e: PISO, cam: VENTANA,
      pasos: [[0, function () { soltar(); pulsera(CARGANDO); }], [0.3, texto],
        [1.4, function () { pulsera(Object.assign({}, CARGANDO, { cargador: 1 })); }],
        [2.8, function () { rehacer($('destello'), 'va'); P3.vibrar(); }],
        [6.7, function () { pulsera(Object.assign({}, CARGANDO, { cargador: 1, o: 0 })); }]] },
    // ---- Marta con el mate: de cerca se ve la pulsera y la cámara se aleja
    { id: 'mate', dur: 7.4, s: 6, e: { h: 19.7, pul: 1, dos: 1, aro: 1, bra: 1, pone: 1, plano: 1 }, cam: VENTANA,
      cuando: { h: YA, pul: YA, dos: YA, aro: YA, cae: YA, coc: YA, pone: YA, bra: [0.04, 0.2], plano: [0.36, 0.92] },
      pasos: [[0.1, function () { color(false); capa.classList.add('claro'); P3.fijar({ o: 0, cargador: 0 }); }], [2.6, velo], [2.7, texto]] },
    { id: 'casa', dur: 5.4, s: 3.8, e: { h: 19.7, pul: 1, dos: 1 }, cam: VENTANA, cuando: { aro: YA, pone: [0.9, 1], plano: [0.9, 1], bra: [0, 0.55] },
      pasos: [[0, function () { $('velo').classList.add('on'); }], [0.2, texto]] },
    { id: 'fin', dur: 15, s: 8, e: { h: 20.35, pul: 1, dos: 1, logo: 1 }, cam: { x: 900, y: 190, z: 0.86 }, cuando: { x: [0, 0.6], y: [0, 0.6], z: [0, 0.6], h: [0, 0.62] },
      pasos: [[0, function () { $('velo').classList.remove('on'); }], [0.1, texto]] }
  ];
  function velo() { $('velo').classList.add('on'); }
  function texto() { $('e-' + ESCENAS[actual].id).classList.add('on'); }
  function avisar() { P3.vibrar(); ondas(); if (ESCENAS[actual].id === 'toques') P3.brillo('sos', true); }
  function soltar() { P3.brillo('sos', false); }
  function toque(k) { return function () { P3.brillo('sos', true); bolas[k].classList.add('on'); }; }

  // ---------- el reloj ----------
  var reloj = 0, inicio = 0, actual = -1, hechos = 0, desde = {}, hacia = {}, auto = true, ultimoToque = 0;
  function estado(i) { var x = ESCENAS[(i + ESCENAS.length) % ESCENAS.length]; return Object.assign({}, BASE, x.e, x.cam); }

  function empezar(i, cuando) {
    var antes = ESCENAS[actual];
    if (antes) {
      var el = $('e-' + antes.id);
      el.classList.remove('on', 'a', 'b'); el.classList.add('sale');
      setTimeout(function () { el.classList.remove('sale'); }, 520);
    }
    actual = i; inicio = cuando; hechos = 0;
    desde = estado(i - 1); hacia = estado(i);
  }
  // Para pasar a mano: se limpia todo y la escena empieza de nuevo, detrás de un fundido corto
  function saltar(i) {
    i = (i + ESCENAS.length) % ESCENAS.length;
    telon.classList.add('ya'); esc.classList.add('salto');
    puesta = false; soltar(); P3.encaje(-1); P3.fijar({ o: 0, cargador: 0 }); sinTel(); $('noti').classList.remove('on'); $('ondas').classList.remove('va'); $('destello').classList.remove('va');
    var id = ESCENAS[i].id, producto = { aviso: 1, toques: 1, carga: 1, mate: 1 }[id], luces = id === 'cae';
    P3.activa = !!producto; L.activa = luces;
    capa.classList.remove('claro'); capa.classList.toggle('luces', luces);
    if (luces) L.mover({ ciudad: 1, uno: 0, todos: 0, apaga: 0 }, 0); else $('cielo').style.opacity = 0;
    tapar(!!producto || luces); color(id === 'carga' || id === 'toques' || id === 'mate');
    $('velo').classList.toggle('on', { pulsera: 1, numero: 1, casa: 1, fin: 1 }[id] === 1);
    empezar(i, reloj);
    document.querySelectorAll('.e.sale').forEach(function (el) { el.classList.remove('sale'); });
    void esc.offsetWidth;
    requestAnimationFrame(function () { requestAnimationFrame(function () { esc.classList.remove('salto'); telon.classList.remove('ya'); }); });
  }

  // La cámara responde enseguida y frena suave (en el final sube despacio). Las acciones van parejas y el resto, suave
  var CAMARA = { x: 1, y: 1, z: 1 }, PAREJO = { cae: 1, logo: 1, vela: 1, aro: 1, coc: 1, bra: 1, pone: 1 };
  function mover() {
    var x = ESCENAS[actual], f = B.tramo(reloj - inicio, 0, x.s);
    for (var k in hacia) {
      var r = x.cuando && x.cuando[k], q = r ? B.tramo(f, r[0], r[1]) : f;
      q = CAMARA[k] && x.id === 'casa' ? 0.5 * (1 - Math.pow(1 - q, 2.6)) + 0.5 * B.suave(q) : PAREJO[k] ? q : B.suave(q);
      E[k] = k === 'z' ? desde.z * Math.pow(hacia.z / desde.z, q) : desde[k] + (hacia[k] - desde[k]) * q;
    }
  }

  // La pulsera puesta en la muñeca de Marta sigue al dibujo, aunque la cámara se mueva
  var puesta = false, seVe = null, GRADOS = 180 / Math.PI;
  function enLaMuneca() {
    var m = capa.classList.contains('claro') && B.brazo();
    if (!m) {
      if (puesta) { puesta = false; P3.encaje(-1); P3.fijar({ o: 0 }); P3.activa = false; tapar(false); capa.classList.remove('claro'); }
      return;
    }
    puesta = true;
    var x = m.x - 960, y = m.y - 540;
    P3.fijar({ x: x, y: y, rx: -Math.atan(y * 0.000496) * GRADOS, ry: -Math.atan(x * 0.000496) * GRADOS, rz: 90 - m.giro * GRADOS, s: .261 * m.s, o: m.o * m.queda, ex: 0, correa: 1, cargador: 0 });
    P3.encaje(1, 1);
  }

  function cuadro(ahora) {
    // si la compu se demora o se minimiza la ventana, el reloj espera: no se saltea nada
    reloj += Math.min(0.1, Math.max(0, (ahora - previo) / 1000)); previo = ahora;
    if (!auto && reloj - ultimoToque > 60) auto = true;
    if (auto && reloj - inicio >= ESCENAS[actual].dur) empezar((actual + 1) % ESCENAS.length, inicio + ESCENAS[actual].dur > reloj - 0.2 ? inicio + ESCENAS[actual].dur : reloj);
    mover();
    var pasos = ESCENAS[actual].pasos;
    while (hechos < pasos.length && reloj - inicio >= pasos[hechos][0]) pasos[hechos++][1]();
    if (reloj - tapada < 1.3 || capa.classList.contains('claro')) B.dibujar(reloj);
    enLaMuneca();
    // apagada, la pulsera deja de dibujarse: se esconde para que no quede su última imagen
    if (P3.activa !== seVe) { seVe = P3.activa; $('gl').style.visibility = seVe ? 'visible' : 'hidden'; }
    if (L.activa) {
      var r = L.cuadro(reloj * 1000);
      contar(r.x >= 1 ? FIN : Math.max(0, Math.round(FIN - (Math.pow(10, U * Math.pow(1 - r.x, 1.8)) - 1))));
      $('cielo').style.opacity = r.cielo.toFixed(3);
    }
    requestAnimationFrame(cuadro);
  }

  // ---------- pantalla y controles ----------
  function ajustar() {
    var k = Math.min(innerWidth / 1920, innerHeight / 1080);
    esc.style.transform = 'translate(' + (innerWidth - 1920 * k) / 2 + 'px,' + (innerHeight - 1080 * k) / 2 + 'px) scale(' + k + ')';
    B.tamano(k); P3.resolucion(k); L.tamano(k);
  }
  addEventListener('resize', ajustar);

  // pide que la pantalla no se apague. Al volver a la ventana hay que pedirlo otra vez
  var despierta = null;
  function mantener() {
    if (!navigator.wakeLock || document.hidden || (despierta && !despierta.released)) return;
    navigator.wakeLock.request('screen').then(function (w) { despierta = w; }, function () {});
  }
  document.addEventListener('visibilitychange', mantener);
  setInterval(mantener, 30000); mantener();
  // si la placa de video se reinicia, la presentación vuelve a cargarse sola
  addEventListener('webglcontextlost', function () { setTimeout(function () { location.reload(); }, 3000); }, true);

  function completa() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () {}); mantener(); }
  function aMano(i) { auto = false; ultimoToque = reloj; saltar(i); }
  addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat) return;
    if (ev.key === 'ArrowRight') aMano(actual + 1);
    else if (ev.key === 'ArrowLeft') aMano(actual - 1);
    else if (ev.key === 'r' || ev.key === 'R') auto = true;
    else if (ev.key === '0' || ev.code === 'Numpad0' || ev.key === 'Home') { auto = true; saltar(0); }
    else if (ev.key === 'f' || ev.key === 'F') completa();
  });
  addEventListener('click', completa);
  addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
  addEventListener('dragstart', function (ev) { ev.preventDefault(); });

  ajustar(); P3.preparar(); sinTel();
  document.querySelectorAll('img').forEach(function (im) { if (im.decode) im.decode().catch(function () {}); });
  var previo = performance.now();
  empezar(0, 0);
  // para las pruebas
  window.__automatica = { escenas: ESCENAS, ahora: function () { return { i: actual, id: ESCENAS[actual].id, t: reloj - inicio, reloj: reloj, auto: auto, despierta: !!despierta && !despierta.released }; },
    saltar: aMano, adelantar: function (s) { reloj += s; inicio += s; if (tapada < 1e8) tapada += s; ultimoToque += s; } };
  requestAnimationFrame(cuadro);
})();
