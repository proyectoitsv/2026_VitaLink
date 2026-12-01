/* VitaLink · Las diapositivas que explican ustedes (el diseño de "Publico general").
   Expone window.Charla con:
     poner(id, n, anima) → muestra la diapositiva "id" con n clics hechos. Si anima es false, la deja como queda al final
                           Si ya es true, además aparece de golpe, sin transiciones
     salirYa()           → vuelve a la historia de golpe
     salir(conPulsera)   → vuelve a la historia. Con la pulsera, la deja lista para colocarla en el brazo
     cuadro(ahora)       → dibuja las luces y mueve los números
     tapa()              → true cuando tapa por completo la calle (no hace falta dibujarla)
     tamano(escala)      → ajusta la resolución de la pulsera en 3D */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var caja = $('charla'), plano = $('plano'), P3 = window.Pulsera3D, L = window.Luces;
  var TEMAS = { rojo: 0xe5484d, ambar: 0xffbe5c, verde: 0x3ecf5c };
  var OCULTA = { x: 0, y: 700, rx: 0, ry: 0, rz: 0, s: .4, o: 0 };

  // orden de cada palabra para la cascada
  caja.querySelectorAll('.s').forEach(function (s) {
    s.querySelectorAll('.w').forEach(function (w, k) { w.style.setProperty('--k', k); });
  });

  // ---------- utilidades ----------
  // "turno" cambia con cada clic: corta las animaciones que quedaron en marcha
  var timers = [], turno = 0, actual = '', puesta = false, desdeCuando = 0;
  function luego(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function cadaCuadro(fn) { var mio = turno; (function paso() { if (mio === turno && fn() !== false) requestAnimationFrame(paso); })(); }
  var deGolpe = false;
  function pulsera(p) { p = Object.assign({ ex: 0, correa: 1, cargador: 0, giro: 0 }, p); P3.pose(p); if (deGolpe) P3.fijar(p); }
  function rehacer(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function ondas() { var c = P3.centroPantalla(), o = $('ondas'); o.style.left = c.x + 'px'; o.style.top = c.y + 'px'; rehacer(o, 'va'); }
  function tel(x, y, ry, s, o) { var t = $('telG'); t.style.transform = 'translate(' + x + 'px,' + y + 'px) rotateY(' + ry + 'deg) scale(' + s + ')'; t.style.opacity = o; }
  // casi invisible en vez de oculto: así el celular se prepara antes de mostrarlo y no se traba al entrar
  function sinTel() { tel(1500, 200, -40, .8, .002); }
  var ANIM_NAV = ['entra', 'saleIzq', 'vuelve', 'saleDer'];
  var pantallas = [].slice.call($('pantG').querySelectorAll('img'));
  function pantalla(n) { pantallas.forEach(function (im) { ANIM_NAV.forEach(function (c) { im.classList.remove(c); }); im.classList.toggle('on', im.dataset.p === n); }); }
  // cambia de pantalla como en la app: 'ir' entra desde la derecha, 'volver' regresa a la anterior
  function navegar(n, modo) {
    var vieja = pantallas.filter(function (im) { return im.classList.contains('on'); })[0], nueva = pantallas.filter(function (im) { return im.dataset.p === n; })[0];
    if (!nueva || nueva === vieja) return;
    pantallas.forEach(function (im) { ANIM_NAV.forEach(function (c) { im.classList.remove(c); }); });
    if (vieja) { vieja.classList.remove('on'); vieja.classList.add(modo === 'volver' ? 'saleDer' : 'saleIzq'); }
    nueva.classList.add('on', modo === 'volver' ? 'vuelve' : 'entra');
    setTimeout(function () {
      if (vieja) { vieja.style.transition = 'none'; ANIM_NAV.forEach(function (c) { vieja.classList.remove(c); }); void vieja.offsetWidth; vieja.style.transition = ''; }
      ANIM_NAV.forEach(function (c) { nueva.classList.remove(c); });
    }, 650);
  }
  // un dedo que toca la pantalla (x, y en fracción del ancho y alto)
  function tocar(x, y) { var d = $('toque'); d.style.left = (x * 100) + '%'; d.style.top = (y * 100) + '%'; rehacer(d, 'va'); }
  function noti(on, titulo, texto) { if (titulo) { $('notiT').textContent = titulo; $('notiX').textContent = texto; } $('noti').classList.toggle('on', on); }
  // deja una diapositiva oculta y lista para volver a entrar, sin que sus textos crucen la pantalla
  function reposar(el) { el.classList.add('quieta'); el.classList.remove('sale', 'on'); el.removeAttribute('data-n');
    el.querySelectorAll('.visto,.vivo,.activo').forEach(function (x) { x.classList.remove('visto', 'vivo', 'activo'); }); void el.offsetWidth; el.classList.remove('quieta'); }

  // caída de la pulsera: desde la muñeca hasta el piso (y en px del escenario)
  var ALTO_MANO = -110, PISO = 110, CAIDA_S = 0.45;
  var EN_MANO = { x: -380, y: ALTO_MANO, rx: -22, ry: -16, rz: 4, s: .9, o: 1 }, EN_PISO = { x: -380, y: PISO, rx: -60, ry: -16, rz: 30, s: .9, o: 1 };
  function caer(alGolpe) {
    var t0 = performance.now(), golpe = false;
    P3.fijar(Object.assign({ ex: 0, correa: 1, cargador: 0 }, EN_MANO));
    cadaCuadro(function () {
      var t = (performance.now() - t0) / 1000, q = Math.min(1, t / CAIDA_S), y = ALTO_MANO + (PISO - ALTO_MANO) * q * q;
      if (q >= 1) {
        y = PISO - Math.max(0, 34 * Math.sin(Math.PI * Math.min(1, (t - CAIDA_S) / 0.28)));
        if (!golpe) { golpe = true; rehacer(plano, 'temblor'); rehacer($('destello'), 'va'); alGolpe(); }
      }
      P3.fijar({ y: y, rz: 4 + 26 * q * q, rx: -22 - 38 * q });
      return t < 1.1;
    });
  }

  // contador mecánico: cada dígito es una cinta que se desliza
  var FIN = 1200000;
  var odo = (function () {
    var cont = $('cuenta'), digs = [], html = '';
    for (var k = 6; k >= 0; k--) {
      var cinta = '';
      for (var d = 0; d <= 10; d++) cinta += '<span>' + (d % 10) + '</span>';
      html += '<span class="dig" data-k="' + k + '"><span class="cinta">' + cinta + '</span></span>';
      if (k === 6 || k === 3) html += '<span class="sep">.</span>';
    }
    cont.innerHTML = html;
    cont.querySelectorAll('.dig').forEach(function (el) { digs[+el.dataset.k] = { el: el, cinta: el.firstChild, antes: 0 }; });
    // el dígito de abajo rueda siempre; los de arriba, solo cuando el de la derecha pasa de 9 a 0
    return function (v, quieto) {
      for (var k = 0; k < 7; k++) {
        var p10 = Math.pow(10, k), pos = k === 0 ? v % 10 : Math.floor(v / p10) % 10 + Math.max(0, v % p10 - (p10 - 1));
        var g = digs[k], salto = Math.abs(pos - g.antes); if (salto > 5) salto = 10 - salto;
        g.cinta.style.transform = 'translateY(' + (-pos) + 'em)';
        g.cinta.style.filter = salto > .15 && !quieto ? 'blur(' + Math.min(5, salto * 6).toFixed(1) + 'px)' : 'none';
        g.antes = pos;
        g.el.classList.toggle('cero', k > 0 && v < p10);
      }
    };
  })();
  odo(0, true);

  // líneas de "Pensada para ellos": salen de cada virtud y apuntan a la pulsera
  var grupos = [].slice.call($('lineas4').children), destino = { v1: 'cara', v2: 'sos', v3: 'ladoIzq', v4: 'base' };
  function lineas() {
    var pos = P3.etiquetas();
    grupos.forEach(function (g) {
      var v = $(g.dataset.v), izq = !v.classList.contains('der'), q = pos[destino[g.dataset.v]];
      var ax = izq ? v.offsetLeft + v.offsetWidth + 26 : v.offsetLeft - 26, ay = v.offsetTop + 42, mx = ax + (izq ? 70 : -70);
      g.firstChild.setAttribute('d', 'M' + ax + ' ' + ay + ' H' + mx + ' L' + q.x.toFixed(1) + ' ' + q.y.toFixed(1));
      g.lastChild.setAttribute('cx', q.x.toFixed(1)); g.lastChild.setAttribute('cy', q.y.toFixed(1));
      g.classList.toggle('on', v.classList.contains('visto'));
    });
  }

  // ---------- diapositivas ----------
  // n: clics hechos · anima: false si se vuelve o se salta (queda como al final)
  var items = [].slice.call(document.querySelectorAll('#s6 .app-item')), pasos7 = [].slice.call(document.querySelectorAll('#s7 .paso')), bolas = [].slice.call($('toques').children);
  var REVELADA = { x: 470, y: 30, rx: -26, ry: -30, rz: 10, s: 1.3, o: 1 }, CARGANDO = { x: 470, y: 60, rx: -56, ry: 0, rz: -20, s: 1.1, o: 1 };
  var EN_S8 = [[-24, -34, 8], [-20, -8, 4], [-30, 22, -6], [-24, -20, 6]].map(function (g) { return { x: -510, y: 40, rx: g[0], ry: g[1], rz: g[2], s: 1.2, o: 1 }; });
  var SLIDES = {
    s0: function () { pulsera(OCULTA); sinTel(); },
    // las luces: la ciudad, un Kempes y los 21
    s1: function (n, anima) {
      pulsera(OCULTA); sinTel();
      if (!n && anima) L.mover({ ciudad: 0, uno: 0, todos: 0, apaga: 0 }, 0);
      if (deGolpe) return L.mover({ ciudad: 1, uno: n > 0 ? 1 : 0, todos: n > 1 ? 1 : 0, apaga: 0 }, 0);
      L.mover({ apaga: 0 }, 0);
      L.mover({ ciudad: 1 }, anima ? (n ? 1 : 6.7) : 0.001);
      L.mover({ uno: n > 0 ? 1 : 0 }, anima ? 5 : 1.6);
      L.mover({ todos: n > 1 ? 1 : 0 }, anima ? 7.5 : 1.6);
    },
    // las luces se apagan y queda solo la de Marta, arriba del título
    s2: function (n, anima) {
      pulsera(OCULTA); sinTel();
      if (n || !anima) L.mover({ ciudad: 1, uno: 1, todos: 1 }, 0);
      L.mover({ apaga: 1 }, anima && !n ? 3 : anima ? 1 : 0);
    },
    s3: function (n, anima) {
      sinTel();
      if (!anima) return pulsera(REVELADA);
      // la pulsera se arma en la oscuridad y se cierra de golpe a los 3 s, junto con la música
      caja.classList.add('oscuro', 'armando');
      P3.fijar({ o: 0 });
      pulsera({ x: 0, y: 30, rx: -18, ry: -12, rz: 4, s: 1.3, o: 1 });
      P3.armar();
      luego(3000, function () { caja.classList.remove('oscuro', 'armando'); rehacer($('destello'), 'va'); ondas(); });
      luego(3400, function () { pulsera(REVELADA); });
    },
    s4: function (n, anima) {
      sinTel();
      pulsera({ x: 0, y: 120, rx: -20, ry: -14, rz: 4, s: 1.2, o: 1 });
      cadaCuadro(lineas);
      // cada virtud se muestra en la pulsera
      if (anima && n === 2) { $('v2').classList.add('vivo'); P3.brillo('sos', true); luego(1800, function () { $('v2').classList.remove('vivo'); P3.brillo('sos', false); }); }
      if (anima && n === 3) { $('v3').classList.add('vivo'); P3.vibrar(); ondas(); luego(1600, function () { $('v3').classList.remove('vivo'); }); }
    },
    s5: function (n, anima) {
      var puesto = Object.assign({ cargador: 1 }, CARGANDO);
      sinTel();
      if (!anima) return pulsera(puesto);
      pulsera(CARGANDO);
      luego(1000, function () { pulsera(puesto); });
      luego(2300, function () { rehacer($('destello'), 'va'); P3.vibrar(); });
    },
    s6: function (n, anima) {
      pulsera(OCULTA);
      items.forEach(function (x) { x.classList.toggle('activo', +x.dataset.paso === n); });
      tel(300, 170, 14, 1.06, 1);
      if (!anima || !n) return pantalla(n ? items[n - 1].dataset.pant : 'inicio');
      // se recorre la app como lo haría una persona
      if (n === 1) {          // inicio → "Soy Paciente"
        tocar(.855, .56); luego(380, function () { navegar('paciente'); });
      } else if (n === 2) {   // vuelve al inicio → "Soy Familiar"
        navegar('inicio', 'volver');
        luego(900, function () { tocar(.855, .703); });
        luego(1280, function () { navegar('lista'); });
      } else {                // toca a Marta → su panel en vivo
        tocar(.45, .17); luego(380, function () { navegar('panel'); });
      }
    },
    s7: function (n, anima) {
      pasos7.forEach(function (x) { x.classList.toggle('vivo', +x.dataset.n === n); });
      $('toques').classList.toggle('on', n === 4 && !anima);
      bolas.forEach(function (x) { x.classList.toggle('on', n === 4 && !anima); });
      tel(1170, 150, -14, 1, 1);
      pantalla(n === 3 ? 'caida' : n === 4 && !anima ? 'sos' : 'panel');
      if (n === 0) return pulsera(EN_MANO);
      if (n < 4) {
        if (n === 1 && anima) return caer(function () { luego(500, function () { P3.vibrar(); ondas(); }); });
        pulsera(EN_PISO);
        // le llega el aviso a la familia; con el clic siguiente, ve dónde está
        if (n === 2) { noti(true, '● CAÍDA DETECTADA', 'Marta necesita ayuda · ubicación enviada'); if (anima) rehacer($('telG'), 'sacude'); }
        return;
      }
      // otro momento: pide ayuda con tres toques
      pulsera({ x: -380, y: 20, rx: -22, ry: -16, rz: 4, s: 1, o: 1 });
      if (!anima) return;
      [900, 1500, 2100].forEach(function (ms, k) {
        luego(ms, function () { $('toques').classList.add('on'); bolas[k].classList.add('on'); P3.brillo('sos', true); });
        luego(ms + 260, function () { P3.brillo('sos', false); });
      });
      luego(2500, function () { P3.brillo('sos', true); P3.vibrar(); ondas(); });
      luego(3200, function () { noti(true, '● PEDIDO DE AYUDA', 'Tocó tres veces el botón S.O.S.'); rehacer($('telG'), 'sacude'); });
      luego(4500, function () { noti(false); pantalla('sos'); P3.brillo('sos', false); });
    },
    // la pulsera gira un poco con cada razón. Desde acá sale hacia la muñeca de Marta
    s8: function (n) { sinTel(); pulsera(EN_S8[n]); }
  };

  // Corta lo que haya quedado en marcha
  function cortar() {
    timers.forEach(clearTimeout); timers = []; turno++;
    P3.cancelarArmado(); P3.brillo('sos', false); noti(false);
    $('v2').classList.remove('vivo'); $('v3').classList.remove('vivo');
    plano.classList.remove('temblor'); caja.classList.remove('armando');
    if (enBrazo) { enBrazo = false; P3.encaje(-1); caja.classList.remove('claro', 'oscuro'); }
  }
  function ocultar(id) {
    var el = $(id);
    el.classList.remove('on'); el.classList.add('sale');
    setTimeout(function () { if (!el.classList.contains('on')) reposar(el); }, 700);
  }

  // En s0 se ve la luz que dibuja barrio.js. En s1 y s2 se ven las luces en 3D
  function ponerFondo(id) {
    L.activa = id === 's1' || id === 's2';
    caja.classList.toggle('claro', id === 's0');
    caja.classList.toggle('luces', L.activa);
  }

  function poner(id, n, anima, ya) {
    var antes = actual, cambia = id !== antes || !puesta, el = $(id);
    cortar();
    deGolpe = !!ya;
    if (ya) caja.querySelectorAll('.s.sale').forEach(reposar);
    if (anima) caja.classList.remove('rapida');
    if (!antes) { P3.activa = true; caja.classList.remove('claro'); }
    if (id !== 's0' && (!antes || antes === 's0')) desdeCuando = performance.now();
    if (antes && antes !== id) { if (ya) reposar($(antes)); else ocultar(antes); }
    actual = id; puesta = false;
    caja.classList.add('on');
    function entrar() {
      var tema = el.dataset.tema || 'rojo';
      caja.classList.toggle('t-verde', tema === 'verde');
      P3.setColorTema(TEMAS[tema]);
      caja.classList.toggle('t-ambar', tema === 'ambar');
      caja.classList.toggle('oscuro', id === 's0' || id === 's1');
      ponerFondo(id);
      el.dataset.n = n;
      caja.classList.toggle('rapida', !anima);   // al volver, los textos no esperan la animación
      if (cambia && el.classList.contains('sale')) reposar(el);
      el.querySelectorAll('[data-paso]').forEach(function (x) { x.classList.toggle('visto', +x.dataset.paso <= n); });
      SLIDES[id](n, anima);
      el.classList.add('on');
      puesta = true; deGolpe = false;
    }
    // la anterior se desvanece y recién ahí entra la nueva
    if (cambia && antes && antes !== id && id !== 's1' && !ya) luego(300, entrar); else entrar();
  }

  // El final de la historia: la misma pulsera de la última diapositiva abre la correa, viaja y se abrocha en la muñeca de Marta.
  // Todo depende de lo que dice barrio.js, por eso siempre queda en su lugar, aunque la cámara se mueva
  var enBrazo = false, desdeBrazo = 0, SALE = EN_S8[3], PUESTA_S = .261, GRADOS = 180 / Math.PI;
  function parte(a, b, x) { return Math.min(1, Math.max(0, (x - a) / (b - a))); }
  function suavizar(x) { return x * x * x * (x * (x * 6 - 15) + 10); }
  function alBrazo() {
    enBrazo = true; desdeBrazo = performance.now(); P3.activa = true;
    caja.classList.add('on', 'claro', 'oscuro'); caja.classList.remove('luces', 't-verde', 't-ambar');
    P3.setColorTema(TEMAS.rojo);
  }
  // "claro" y "oscuro" quedan puestos: si no, la compu prepara el fondo desenfocado aunque ya no se vea
  function soltarBrazo() { enBrazo = false; P3.encaje(-1); caja.classList.remove('on'); descansar(); }
  function ponerEnBrazo(m) {
    if (!m) {   // al principio, la pulsera espera donde estaba en la diapositiva
      if (enBrazo && performance.now() - desdeBrazo > 1600) soltarBrazo();
      return;
    }
    if (!enBrazo) { cortar(); alBrazo(); }
    var a = m.pone, q = suavizar(parte(0.08, 0.58, a)), x = m.x - 960, y = m.y - 540;
    // puesta: de frente a la cámara y con la correa alrededor del brazo
    var fin = { x: x, y: y, rx: -Math.atan(y * 0.000496) * GRADOS, ry: -Math.atan(x * 0.000496) * GRADOS, rz: 90 - m.giro * GRADOS, s: PUESTA_S * m.s }, p = {};
    for (var k in fin) p[k] = SALE[k] + (fin[k] - SALE[k]) * q;
    p.y -= 150 * Math.sin(Math.PI * q);
    p.ry += 46 * Math.sin(Math.PI * q);
    p.s = SALE.s * Math.pow(fin.s / SALE.s, q) * (1 - 0.035 * Math.sin(Math.PI * parte(0.57, 0.67, a)));
    // al abrocharse, vibra un instante
    p.x += parte(0.82, 0.84, a) * (1 - parte(0.9, 0.96, a)) * 2.4 * Math.sin(performance.now() * 0.09);
    p.o = m.queda; p.ex = 0; p.correa = 1; p.cargador = 0;
    P3.fijar(p);
    // la correa se abre durante el viaje y después le da la vuelta a la muñeca
    P3.encaje(a < 0.5 ? 1 - suavizar(parte(0.2, 0.46, a)) : suavizar(parte(0.59, 0.82, a)), q);
  }
  function descansar() { P3.fijar({ o: 0 }); pulsera(OCULTA); sinTel(); P3.activa = L.activa = false; caja.classList.remove('luces'); }

  function salirYa() {
    var venia = actual;
    cortar();
    caja.querySelectorAll('.s.sale').forEach(reposar);
    if (venia) reposar($(venia));
    actual = ''; puesta = false;
    caja.classList.remove('on', 'claro', 'oscuro', 'rapida');
    descansar();
  }
  function salir(conPulsera) {
    if (!actual) return;
    var venia = actual;
    cortar();
    if (venia) ocultar(venia);
    actual = ''; puesta = false;
    sinTel();
    if (conPulsera) return alBrazo();
    caja.classList.remove('on');
    luego(1000, function () { if (!enBrazo) descansar(); });
  }

  // Los números acompañan a las luces. 
  var U = Math.log(FIN + 1) / Math.LN10, antesV = -1, antesK = -1, cielo = $('cielo');
  function cuadro(ahora) {
    if (!actual) ponerEnBrazo(window.Barrio.brazo());
    if (!L.activa) return;
    var r = L.cuadro(ahora);
    // Contador analógico, el mismo de "Publico general": los números grandes se acomodan rápido
    // y los últimos siguen rodando, cada vez más despacio
    var v = r.x >= 1 ? FIN : Math.max(0, FIN - (Math.pow(10, U * Math.pow(1 - r.x, 1.8)) - 1));
    if (v !== antesV) { antesV = v; odo(v); }
    if (r.llenos !== antesK) { antesK = r.llenos; $('vecesK').textContent = r.llenos || 1; }
    cielo.style.opacity = r.cielo.toFixed(3);
  }

  P3.preparar();
  pantallas.forEach(function (im) { if (im.decode) im.decode().catch(function () {}); });
  window.Charla = {
    poner: poner, salir: salir, salirYa: salirYa, cuadro: cuadro, tamano: function (e) { P3.resolucion(e); L.tamano(e); },
    tapa: function () { return !!actual && actual !== 's0' && performance.now() - desdeCuando > 1300; },
    // para las pruebas: lo que se ve en este momento
    estado: function () {
      if (!actual) return 'calle';
      var conTel = +$('telG').style.opacity > 0.01;
      return [actual, puesta, caja.className.replace('rapida', '').trim(), caja.querySelectorAll('.s.on').length, caja.querySelectorAll('.s.on .visto').length, $(actual).dataset.n,
        conTel ? pantallas.filter(function (x) { return x.classList.contains('on'); }).map(function (x) { return x.dataset.p; }).join() + $('noti').classList.contains('on') + $('toques').className : 'sin celular',
        P3.destino(), P3.ahora(), L.activa ? JSON.stringify(L.E) + $('vecesK').textContent : 'sin luces'].join(' | ');
    }
  };
})();
