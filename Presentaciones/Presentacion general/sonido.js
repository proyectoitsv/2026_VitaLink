/* VitaLink · Presentación general: música y sonido.
   No hay grabaciones: todo se genera en el momento, por eso sigue a la historia en manual y en automático.
     Música    cambia según lo que pasa en pantalla (climaDe). Los cambios entran en el próximo pulso.
               La melodía de Marta (TEMA) aparece en casi todas las escenas, cada vez de otra forma.
     Efectos   salen del estado del barrio: por ejemplo, el golpe suena cuando Marta llega al piso.
               Solo suenan hacia adelante; al volver cambian la música y el ambiente.
     Ambiente  grillos, pájaros, tictac y auto, según la hora, la cámara y el movimiento.
   Los navegadores no dejan sonar nada hasta el primer clic o la primera tecla. */
(function () {
  'use strict';
  var FR = 44100, NEGRA = 60 / 100, SEMI = NEGRA / 4;   // 100 pulsos por minuto; cada paso es una semicorchea
  var NIVEL_MUSICA = 0.36;   // con la música más baja, los efectos se entienden
  var ctx = null, sal = {}, mudo = false;

  function tramo(v, a, b) { return Math.min(1, Math.max(0, (v - a) / (b - a))); }
  function hz(nota) { return 440 * Math.pow(2, (nota - 69) / 12); }
  function azar(a, b) { return a + Math.random() * (b - a); }

  // ---------------------------------------------------------------- instrumentos grabados en memoria
  // Suma de armónicos que se apagan a distinto ritmo, como una cuerda o una lengüeta de verdad
  function tocar(f, dur, parciales, golpe) {
    var n = Math.floor(FR * dur), d = new Float32Array(n), max = 0, i;
    parciales.forEach(function (p) {
      var w = 2 * Math.PI * f * p[0] / FR;
      if (w > 2.6) return;
      var c2 = 2 * Math.cos(w), y1 = Math.sin(-w), y2 = Math.sin(-2 * w), e = p[1], k = Math.exp(-1 / (p[2] * FR));
      for (i = 0; i < n; i++) { var y = c2 * y1 - y2; y2 = y1; y1 = y; d[i] += y * e; e *= k; }
    });
    var lp = 0;
    for (i = 0; i < FR * 0.05; i++) { lp += 0.12 * ((Math.random() * 2 - 1) - lp); d[i] += lp * golpe * Math.exp(-i / (FR * 0.009)); }
    for (i = 0; i < n; i++) {
      d[i] *= Math.min(1, i / (FR * 0.004)) * Math.min(1, (n - i) / (FR * 0.25));
      max = Math.max(max, Math.abs(d[i]));
    }
    for (i = 0; i < n; i++) d[i] /= max;
    return d;
  }
  // Piano de fieltro: ataque blando, dos cuerdas apenas desafinadas y agudos que se apagan rápido
  function notaPiano(nota) {
    var f = hz(nota), largo = Math.min(5.5, 7 * Math.pow(0.5, (nota - 48) / 22)), B = 0.00035, p = [];
    for (var k = 1; k <= 9; k++) {
      var r = k * Math.sqrt(1 + B * k * k), a = Math.pow(k, -1.75) * Math.exp(-k * Math.max(0, nota - 50) / 190), t = largo * 0.34 / (1 + 0.42 * (k - 1));
      p.push([r * 0.99965, a * 0.6, t], [r * 1.00035, a * 0.4, t * 1.5]);
    }
    return tocar(f, largo, p, 0.5);
  }
  function notaCaja(nota) {   // cajita de música
    return tocar(hz(nota), 2.6, [[1, 1, 0.75], [2.0, 0.16, 0.4], [3.01, 0.2, 0.22], [5.42, 0.16, 0.09], [8.9, 0.06, 0.04]], 0.12);
  }
  var GRABADO = { piano: {}, caja: {} }, pendientes = [];
  for (var q = 30; q <= 90; q += 4) pendientes.push(['piano', q]);
  for (q = 70; q <= 98; q += 4) pendientes.push(['caja', q]);
  function grabarUna(x) {
    if (!GRABADO[x[0]][x[1]]) {
      var d = (x[0] === 'piano' ? notaPiano : notaCaja)(x[1]), b = new AudioBuffer({ length: d.length, sampleRate: FR });
      b.copyToChannel(d, 0);
      GRABADO[x[0]][x[1]] = b;
    }
    return GRABADO[x[0]][x[1]];
  }
  function nuevoBuffer(canales, dur) { return new AudioBuffer({ numberOfChannels: canales, length: Math.round(FR * dur), sampleRate: FR }); }
  function eco(dur, tau, brillo) {
    var b = nuevoBuffer(2, dur), e = 0;
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), lp = 0, n = d.length;
      for (var i = 0; i < n; i++) {
        var s = i / FR, k = brillo * Math.exp(-s / (tau * 1.6)) + 0.03;
        lp += k * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-s / tau) * Math.min(1, s / 0.018) * Math.min(1, (n - i) / 4000);
        e += d[i] * d[i];
      }
    }
    var g = 1 / Math.sqrt(e / 2);
    for (ch = 0; ch < 2; ch++) { d = b.getChannelData(ch); for (i = 0; i < d.length; i++) d[i] *= g; }
    return b;
  }
  function ruido(dur, k) {   // k = 1 blanco; más chico, más grave. El final se funde con el principio
    var n = Math.floor(FR * dur), x = Math.floor(FR * 0.1), r = new Float32Array(n + x), lp = 0, m = 0, i;
    for (i = 0; i < n + x; i++) { lp += k * ((Math.random() * 2 - 1) - lp); r[i] = lp; }
    var b = nuevoBuffer(1, n / FR), d = b.getChannelData(0);
    for (i = 0; i < n; i++) { var f = Math.min(1, i / x); d[i] = r[i] * Math.sqrt(f) + (i < x ? r[n + i] * Math.sqrt(1 - f) : 0); m = Math.max(m, Math.abs(d[i])); }
    for (i = 0; i < n; i++) d[i] /= m;
    return b;
  }
  function grillo(frec, cada, dur) {   // un buffer con cantos cortos de tres golpes
    var b = nuevoBuffer(1, dur), d = b.getChannelData(0);
    for (var t0 = 0.1; t0 < dur - 0.3; t0 += cada * azar(0.9, 1.12)) for (var k = 0; k < 3; k++) {
      var ini = Math.floor((t0 + k * 0.048) * FR), n = Math.floor(0.034 * FR), v = azar(0.7, 1);
      for (var i = 0; i < n; i++) d[ini + i] = Math.sin(2 * Math.PI * frec * i / FR) * Math.pow(Math.sin(Math.PI * i / n), 1.5) * v;
    }
    return b;
  }
  var FABRICA = {
    sala: function () { return eco(3.4, 1.05, 0.22); }, cuarto: function () { return eco(0.9, 0.22, 0.4); },
    blanco: function () { return ruido(2.7, 1); }, marron: function () { return ruido(5.3, 0.02); },
    grillo1: function () { return grillo(4150, 0.62, 7.3); }, grillo2: function () { return grillo(4620, 0.83, 9.1); }
  }, HECHO = {};
  function material(n) { return HECHO[n] || (HECHO[n] = FABRICA[n]()); }

  // Todo se prepara de a poco mientras se muestra la portada, para que el primer clic no trabe la animación
  (function preparar() {
    if (!window.AudioBuffer) return;
    var falta = Object.keys(FABRICA).filter(function (n) { return !HECHO[n]; })[0];
    if (falta) material(falta); else if (pendientes.length) grabarUna(pendientes.shift()); else { armar(); return; }
    setTimeout(preparar, 20);
  })();

  // ---------------------------------------------------------------- mezcla
  function ganancia(v, destino) { var g = ctx.createGain(); g.gain.value = v; if (destino) g.connect(destino); return g; }
  function filtro(tipo, f, qq, destino) { var b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; b.Q.value = qq || 0.7; if (destino) b.connect(destino); return b; }
  function paneo(p, destino) { var n = ctx.createStereoPanner(); n.pan.value = p || 0; n.connect(destino); return n; }
  function ir(param, v, t, tau) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t); else param.cancelScheduledValues(t);
    param.setTargetAtTime(v, t, tau);
  }

  var ruidoBlanco, ruidoMarron;
  function reverberacion(n, vuelta) {
    var entrada = ganancia(1), c = ctx.createConvolver();
    try { c.buffer = material(n); entrada.connect(c); c.connect(ganancia(vuelta, sal.mezcla)); } catch (e) {}   // sin eco si la placa usa otra frecuencia
    return entrada;
  }
  // Con el primer clic o la primera tecla solo hay que despertar el sonido: ya está todo armado
  function iniciar() {
    armar();
    if (ctx && ctx.state !== 'running') ctx.resume();
  }
  function armar() {
    if (ctx) return;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx || !window.AudioBuffer) return;
    try { ctx = new Ctx({ sampleRate: FR }); } catch (e) { ctx = new Ctx(); }
    sal.final = ganancia(mudo ? 0 : 1, ctx.destination);
    var lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.18;
    sal.cierre = ganancia(escenaActual === 'fin' ? 0 : 1, sal.final);
    lim.connect(sal.cierre);
    sal.mezcla = ganancia(0.9, lim);
    sal.musica = ganancia(NIVEL_MUSICA, sal.mezcla);
    sal.efectos = ganancia(0.85, sal.mezcla);
    sal.ambiente = ganancia(0.8, sal.mezcla);
    // Sala: un eco largo y suave para la música y otro más corto para los efectos
    sal.sala = reverberacion('sala', 0.62);
    sal.cuarto = reverberacion('cuarto', 0.5);
    sal.musicaEco = ganancia(NIVEL_MUSICA, sal.sala);
    ruidoBlanco = material('blanco'); ruidoMarron = material('marron');
    iniciarAmbiente();
    proximo = ctx.currentTime + 0.12;
    setInterval(componer, 40);
    if (window.__alIniciarSonido) window.__alIniciarSonido(ctx, sal);
  }
  // ---------------------------------------------------------------- notas
  // Cada clima tiene su propio canal: al cambiar, el anterior se va apagando entero
  function abrirCanal(sube) {
    var t = ctx.currentTime, c = { seco: ganancia(0.0001, sal.musica), eco: ganancia(0.0001, sal.musicaEco) };
    [c.seco, c.eco].forEach(function (g) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1, t + sube); });
    return c;
  }
  function cerrarCanal(c, baja) {
    var t = ctx.currentTime;
    [c.seco, c.eco].forEach(function (g) { ir(g.gain, 0, t, baja / 3.5); });
    setTimeout(function () { c.seco.disconnect(); c.eco.disconnect(); }, baja * 1000 + 1500);
  }
  function muestra(cual, c, nota, t, vel, eco, pan, alReves) {
    var paso = 4, base = cual === 'piano' ? 30 : 70, tope = cual === 'piano' ? 90 : 98;
    var raiz = Math.max(base, Math.min(tope, base + Math.round((nota - base) / paso) * paso));
    var s = ctx.createBufferSource(), b = grabarUna([cual, raiz]);
    if (alReves) {
      if (!b.alReves) {
        b.alReves = nuevoBuffer(1, Math.min(b.duration, 1.6));
        var o = b.getChannelData(0), d = b.alReves.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = o[d.length - 1 - i] * Math.min(1, i / 2000);
      }
      b = b.alReves;
    }
    s.buffer = b; s.playbackRate.value = Math.pow(2, (nota - raiz) / 12);
    // más fuerte = más brillante, como un piano
    var lp = filtro('lowpass', cual === 'piano' ? 700 + 5200 * vel : 9000, 0.4), g = ganancia(vel), p = paneo(pan === undefined ? (nota - 64) / 70 : pan, c.seco);
    s.connect(lp); lp.connect(g); g.connect(p);
    var e = ganancia(eco); g.connect(e); e.connect(c.eco);
    s.start(Math.max(t, ctx.currentTime));
  }
  function piano(c, nota, t, vel) { muestra('piano', c, nota, t + azar(0, 0.012), vel * azar(0.92, 1.06), 0.42); }
  function caja(c, nota, t, vel) { muestra('caja', c, nota, t, vel, 0.6); }

  // Colchón de cuerdas: varias voces apenas desafinadas, con entrada y salida lentas
  function colchon(c, notas, t, dur, vel, brillo, entra) {
    var lp = filtro('lowpass', brillo * 0.6, 0.5), g = ganancia(0);
    lp.frequency.setValueAtTime(brillo * 0.6, t); lp.frequency.linearRampToValueAtTime(brillo, t + dur * 0.55); lp.frequency.linearRampToValueAtTime(brillo * 0.65, t + dur + 1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel / Math.sqrt(notas.length), t + entra);
    g.gain.setValueAtTime(vel / Math.sqrt(notas.length), t + Math.max(entra, dur - 0.2)); g.gain.linearRampToValueAtTime(0, t + dur + 1.3);
    lp.connect(g); g.connect(c.seco); var e = ganancia(0.7); g.connect(e); e.connect(c.eco);
    notas.forEach(function (nota, i) {
      [-5, 5].forEach(function (des, j) {
        var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(nota); o.detune.value = des + azar(-2, 2);
        o.connect(paneo((j ? 0.5 : -0.5) * (i % 2 ? 1 : 0.6), lp)); o.start(t); o.stop(t + dur + 1.4);
      });
    });
  }
  function bajo(c, nota, t, dur, vel) {
    var g = ganancia(0, c.seco);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.03); g.gain.setTargetAtTime(0, t + dur * 0.7, dur * 0.16);
    [['sine', 1, 1], ['triangle', 2, 0.16]].forEach(function (x) {
      var o = ctx.createOscillator(); o.type = x[0]; o.frequency.value = hz(nota) * x[1]; o.connect(ganancia(x[2], g)); o.start(t); o.stop(t + dur * 1.6);
    });
  }
  function pulso(c, nota, t, vel, brillo, pan) {   // cuerda punteada suave
    var lp = filtro('lowpass', brillo, 1.2), g = ganancia(0), o = ctx.createOscillator();
    lp.frequency.setValueAtTime(brillo, t); lp.frequency.exponentialRampToValueAtTime(280, t + 0.28);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.42);
    o.type = 'triangle'; o.frequency.value = hz(nota); o.connect(lp); lp.connect(g); g.connect(paneo(pan || 0, c.seco));
    var e = ganancia(0.4); g.connect(e); e.connect(c.eco);
    o.start(t); o.stop(t + 0.45);
  }
  function bombo(c, t, vel) {
    var o = ctx.createOscillator(), g = ganancia(0, c.seco);
    o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.4);
    o.connect(g); o.start(t); o.stop(t + 0.42);
  }
  function palma(c, t, vel) {
    [0, 0.012, 0.026].forEach(function (d) { soplo({ t: t + d, dur: d ? 0.13 : 0.05, f: 1500, q: 0.9, v: vel, a: 0.002, pan: -0.1, a2: c.seco }); });
  }
  function sonaja(c, t, vel) { soplo({ t: t, dur: 0.07, f: 7200, q: 0.8, v: vel, tipo: 'highpass', a: 0.012, pan: 0.25, a2: c.seco }); }

  // ---------------------------------------------------------------- la música
  // Acordes en re mayor / si menor: [bajo, voces]
  var D = [38, [57, 62, 64, 66]], Bm = [35, [57, 59, 62, 66]], G = [43, [55, 59, 62, 66]], A = [33, [57, 59, 61, 64]], Asus = [33, [57, 59, 62, 64]],
      Em = [40, [55, 59, 62, 66]], Fs = [42, [54, 59, 61, 66]], DF = [42, [57, 62, 66, 69]], AC = [37, [57, 61, 64, 69]], G9 = [43, [59, 62, 66, 69]], D5 = [38, [57, 62, 66, 69]];
  // La melodía de Marta: 4 compases, cada uno con [semicorchea, nota]
  var TEMA = [[[0, 78], [6, 76], [8, 74]], [[0, 78], [8, 81]], [[0, 79], [6, 78], [8, 74]], [[0, 76], [10, 73]],
              [[0, 78], [6, 76], [8, 74]], [[0, 71], [8, 74]], [[0, 79], [4, 78], [8, 76], [12, 74]], [[0, 73], [8, 76]]];
  var ARP = [0, 2, 1, 3, 2, 1, 3, 2];

  function melodia(compas, paso, cada) {
    TEMA[compas % TEMA.length].forEach(function (n) { if (n[0] === paso) cada(n[1]); });
  }
  function arpegio(c, ac, paso, t, vel) {
    if (paso === 0) piano(c, ac[0] + (ac[0] < 36 ? 12 : 0), t, vel * 1.25);
    if (paso % 2 === 0) piano(c, ac[1][ARP[paso / 2]], t, vel * (paso % 8 === 0 ? 1 : 0.78));
  }

  // Cada clima: sube y baja (segundos que tarda en aparecer y en irse) y suena(canal, compás, paso, tiempo)
  var COMPAS = SEMI * 16;
  var CLIMAS = {
    nada: { sube: 0.1, baja: 2.4, ya: true, suena: function () {} },   // se usa en la espera y en el "¿Cómo?"

    // Mientras hablan: solo unas cuerdas muy suaves, sin ritmo ni melodía
    fondo: { sube: 2.5, baja: 2.5, ya: true, suena: function (c, k, p, t) {
      if (p === 0 && k % 2 === 0) colchon(c, [D, Bm, G, Asus][(k / 2) % 4][1].slice(0, 3), t, COMPAS * 2, 0.06, 560, 2);
    } },

    // Antes de la revelación: una nota grave y notas que suben cada vez más seguido (X.rev)
    tension: { sube: 0.4, baja: 0.25, ya: true, suena: function (c, k, p, t) {
      if (k === 0 && p === 0) colchon(c, [35, 42, 47, 54], t, COMPAS * 2, 0.15, 900, 3.2);
      if (p % (X.rev < 0.22 ? 4 : X.rev < 0.34 ? 2 : 1) === 0) pulso(c, 59 + [0, 3, 7, 12, 15, 19, 24][Math.min(6, Math.floor(X.rev * 15))], t, 0.04 + 0.13 * X.rev, 800 + 4200 * X.rev, p % 2 ? 0.5 : -0.5);
    } },
    // La revelación: todo entra junto, con la melodía de Marta bien arriba
    heroe: { sube: 0.01, baja: 1.6, ya: true, suena: function (c, k, p, t) {
      var ac = [D5, AC, Bm, G][k % 4], n = ac[1];
      if (p === 0) {
        colchon(c, [ac[0] + 12].concat(n, [n[3] + 12]), t, COMPAS, 0.15, 2300, k ? 0.5 : 0.06);
        bajo(c, ac[0], t, COMPAS * 0.9, 0.27); piano(c, ac[0] + 12, t, 0.6);
        if (!k) [50, 57, 62, 66, 69, 74, 78].forEach(function (m, i) { piano(c, m, t + i * 0.018, 0.5); });
      }
      if (p % 2 === 0 && (k || p > 2)) pulso(c, n[ARP[p / 2]] + 12, t, 0.075, 2600, p % 4 ? 0.5 : -0.5);
      if (p === 0 || p === 8 || p === 11) bombo(c, t, 0.36);
      if (p === 4 || p === 12) palma(c, t, 0.08);
      if (p % 2 === 0) sonaja(c, t, 0.022);
      if (k) melodia(k - 1, p, function (m) { piano(c, m, t, 0.5); caja(c, m + 12, t, 0.07); colchon(c, [m], t, NEGRA * 1.5, 0.04, 2600, 0.12); });
    } },

    // 3:12: un pulso que no se detiene y la nota de la luz. Es una pregunta
    misterio: { sube: 0.4, baja: 1.4, suena: function (c, k, p, t) {
      var ac = [Bm, G, Em, Fs][k % 4];
      if (p % 2 === 0) pulso(c, [ac[1][0], ac[1][2], ac[1][1], ac[1][2]][(p / 2) % 4], t, p % 8 ? 0.065 : 0.1, 1100, p % 4 ? 0.35 : -0.35);
      if (p === 0) { colchon(c, [ac[0] + 12, ac[1][1], ac[1][2]], t, COMPAS, 0.07, 560, 0.8); bajo(c, ac[0], t, NEGRA * 2, 0.17); piano(c, 78, t, 0.42); }
      if (p === 10) piano(c, k % 2 ? 76 : 74, t, 0.28);
      if (p === 0 || p === 8) bombo(c, t, 0.13);
    } },

    // Afuera la vida sigue: es alegre, aunque adentro pasó algo. Va sumando (X.pasa)
    afuera: { sube: 0.1, baja: 1.2, ya: true, suena: function (c, k, p, t) {
      var ac = [Bm, G, D5, A][k % 4], n = ac[1], x = X.pasa;
      if (p === 0) colchon(c, [ac[0] + 12].concat(n), t, COMPAS, 0.07, 900 + 600 * x, 0.4);
      pulso(c, n[ARP[p % 8]] + (p % 8 === 6 ? 12 : 0), t, (p % 4 ? 0.05 : 0.085), 1300 + 900 * x, p % 2 ? 0.5 : -0.5);
      if ([0, 6, 8, 14].indexOf(p) >= 0) bajo(c, ac[0] + (p === 14 ? 12 : 0), t, NEGRA * 0.7, 0.2);
      if (p % 4 === 0) bombo(c, t, 0.27);
      if (p % 4 === 2) sonaja(c, t, 0.024);
      if (k > 0 && (p === 4 || p === 12)) palma(c, t, 0.06);
      if (p === 0 || p === 6) piano(c, n[p ? 2 : 3] + 12, t, 0.3);
    } },

    // Atardecer tranquilo: la melodía de Marta en piano
    atardecer: { sube: 0.6, baja: 2.4, suena: function (c, k, p, t) {
      var ac = [D, Bm, G, A][k % 4];
      arpegio(c, ac, p, t, 0.26);
      if (p === 0) colchon(c, ac[1], t, COMPAS, 0.05, 820, 1.3);
      if (k > 0) melodia(k, p, function (n) { piano(c, n, t, 0.44); });
    } },

    // Después de la caída no hay música: solo un grave lejano que aparece despacio
    vacio: { sube: 0.1, baja: 1.2, ya: true, suena: function (c, k, p, t) {
      if (k % 2 === 0 && p === 4) colchon(c, [35, 42], t, COMPAS * 2, 0.12, 260, 1.8);
    } },

    // La noche: una sola nota que se repite, como la luz que no se apaga
    noche: { sube: 1, baja: 3, suena: function (c, k, p, t) {
      var ac = [Bm, G, Em, Fs][k % 4];
      if (p === 0) { colchon(c, [ac[0] + 12, ac[1][1], ac[1][2]], t, COMPAS, 0.07, 520, 1.6); piano(c, ac[0] + (ac[0] < 36 ? 12 : 0), t, 0.28); }
      if (p === 4) piano(c, ac[1][1], t, 0.15);
      if (p === 8) piano(c, 78, t, 0.36);
    } },
    soledad: { sube: 1.5, baja: 3, suena: function (c, k, p, t) {
      if (p === 0) colchon(c, [[35, 54, 59], [31, 55, 59]][k % 2], t, COMPAS, 0.075, 380, 1.8);
      if (p === 8) piano(c, 78, t, 0.3);
    } },

    // Amanece, pero nada se resuelve
    amanece: { sube: 2, baja: 2.5, suena: function (c, k, p, t) {
      var ac = [G9, Em][k % 2];
      if (p === 0) { colchon(c, ac[1], t, COMPAS, 0.075, 1250, 1.7); piano(c, ac[0], t, 0.24); }
      if (p === 4) piano(c, 74, t, 0.24);
      if (p === 10) piano(c, 78, t, 0.3);
    } },

    // El tiempo vuelve atrás: notas de piano al revés que van subiendo
    rebobina: { sube: 0.1, baja: 0.8, ya: true, suena: function (c, k, p, t) {
      if (p === 0) colchon(c, [57, 62, 64, 69], t, COMPAS, 0.07, 1500 + 500 * Math.min(k, 2), 1.4);
      if (p % 4 === 0) muestra('piano', c, [62, 64, 69, 71, 74, 76, 81, 83][(k * 4 + p / 4) % 8], t, 0.34, 0.5, p % 8 ? 0.4 : -0.4, true);
    } },

    // La pulsera detectó la caída: un latido
    latido: { sube: 0.1, baja: 0.8, ya: true, suena: function (c, k, p, t) {
      if (p % 8 === 0) bombo(c, t, 0.34);
      if (p % 8 === 2) bombo(c, t, 0.22);
      if (p === 0) colchon(c, [35, 47, 54, 59], t, COMPAS, 0.09, 640, 0.8);
    } },
    // El aviso cruza el barrio y después la hija reacciona: urgente, pero con esperanza
    urgencia: { sube: 0.08, baja: 1.4, ya: true, suena: function (c, k, p, t) {
      var ac = [Bm, G, D5, A][k % 4], n = ac[1], v = X.fuerza;
      if (p === 0) colchon(c, [ac[0] + 12].concat(n), t, COMPAS, 0.07 + 0.03 * v, 900 + 900 * v, 0.6);
      pulso(c, n[ARP[p % 8]] + (p % 4 === 3 ? 12 : 0), t, (p % 4 === 0 ? 0.085 : 0.05) * (0.6 + 0.4 * v), 1200 + 1500 * v, (p % 2 ? 0.45 : -0.45));
      if (p % 4 === 0) bajo(c, ac[0] + (p === 12 ? 12 : 0), t, NEGRA * 0.6, 0.17);
      if (p % 8 === 0 || (v > 0.5 && p === 14)) bombo(c, t, 0.24);
      if (v > 0.5 && p % 2 === 0) sonaja(c, t, p % 4 ? 0.026 : 0.014);
      if (v > 0.5 && (p === 4 || p === 12)) palma(c, t, 0.07);
      if (v > 0.5 && p === 0) piano(c, [78, 79, 78, 76][k % 4], t, 0.4);
      if (v > 0.5 && p === 8) piano(c, [74, 74, 81, 73][k % 4], t, 0.34);
    } },

    // Marta y su hija: la melodía completa
    abrazo: { sube: 0.8, baja: 3, suena: function (c, k, p, t) {
      var ac = [D5, Bm, G, A][k % 4];
      arpegio(c, ac, p, t, 0.28);
      if (p === 0) { colchon(c, [ac[0] + 12].concat(ac[1]), t, COMPAS, 0.1, 1350, 0.9); bajo(c, ac[0], t, COMPAS * 0.9, 0.17); }
      melodia(k, p, function (n) { piano(c, n, t, 0.5); piano(c, n - 12, t, 0.24); colchon(c, [n], t, NEGRA * 1.6, 0.032, 2200, 0.25); });
    } },

    // La noche tranquila: la melodía en una cajita de música. Cuando se apaga la luz queda más suave
    descanso: { sube: 1, baja: 2.5, suena: function (c, k, p, t) {
      var ac = [D5, Bm, G, A][k % 4], v = X.luz ? 1 : 0.62;
      if (p === 0) { colchon(c, ac[1], t, COMPAS, 0.06 * v, 780, 1.5); piano(c, ac[0] + (ac[0] < 36 ? 12 : 0), t, 0.22 * v); }
      if (X.luz && p % 4 === 2) piano(c, ac[1][ARP[p >> 1]], t, 0.14);
      melodia(k, p, function (n) { caja(c, n, t, 0.2 * v); });
    } },

    // El final: la melodía se resuelve, el último acorde queda sonando y después, los grillos
    fin: { sube: 0.8, baja: 2.5, ya: true, suena: function (c, k, p, t) {
      if (k > 4) return;
      var ac = [G9, Asus, D5, G9, D5][k], f = k === 4;
      if (p === 0) {
        colchon(c, [ac[0] + 12].concat(ac[1]), t, f ? COMPAS * 2 : COMPAS, 0.1, 1300, f ? 0.5 : 1);
        bajo(c, ac[0], t, COMPAS * (f ? 1.6 : 0.95), 0.18);
        if (f) [50, 57, 62, 66, 69, 74].forEach(function (n, i) { piano(c, n, t + i * 0.075, 0.4); });
      }
      if (!f && p % 2 === 0) { if (p === 0) piano(c, ac[0], t, 0.34); piano(c, ac[1][ARP[p / 2]], t, 0.24); }
      [[[0, 79], [6, 78], [8, 74]], [[0, 76], [10, 73]], [[0, 78], [6, 76], [8, 74]], [[0, 71], [6, 74], [10, 76]], []][k].forEach(function (n) {
        if (n[0] === p) { piano(c, n[1], t, 0.46); caja(c, n[1] + 12, t, 0.07); }
      });
      if (f && p === 8) caja(c, 86, t, 0.15);
      if (f && p === 14) caja(c, 90, t, 0.1);
    } }
  };

  // Lo que la música necesita saber de la historia
  var X = { fuerza: 0, luz: true, pasa: 0, rev: 0 };

  var hablan = false;
  // Qué música corresponde a lo que se está viendo
  function climaDe(id, E) {
    // Cuando hablan queda solo el fondo. La revelación suena completa y después también baja
    if (hablan && !(id === 's3' && E.rev < 0.8)) return 'fondo';
    switch (id) {
      case 'espera': return 'nada';
      case 'tres': return 'misterio';
      case 'antes': return E.h > 19.8 ? 'rebobina' : 'atardecer';
      case 'cae': return E.cae < 0.5 ? 'atardecer' : 'vacio';
      case 'afuera': return E.pasa < 0.97 ? 'afuera' : 'noche';
      case 'poreso': return 'noche';
      case 'volver': return E.vela > 0.2 ? 'nada' : E.h > 19.8 ? 'rebobina' : 'atardecer';
      case 'como': return 'nada';
      case 's3': return E.rev < 0.46 ? 'tension' : 'heroe';
      case 'estuvo': return E.pone < 0.1 ? 'fondo' : 'atardecer';
      case 'doble': return 'atardecer';
      case 'detecta': return E.cae < 0.5 ? 'atardecer' : E.hilo > 0.02 ? 'urgencia' : E.cae < 0.97 ? 'vacio' : 'latido';
      case 'sabe': case 'llega': return 'urgencia';
      case 'juntas': case 'casa': return 'abrazo';
      case 'otra': case 'igual': return 'descanso';
      case 'fin': return 'fin';
    }
    return 'nada';
  }

  var clima = 'nada', quiere = 'nada', canal = null, paso = 0, compas = 0, proximo = 0, escenaActual = '', fase = 0;
  function cambiarClima(t) {
    if (canal) cerrarCanal(canal, CLIMAS[clima].baja * (CLIMAS[quiere].ya ? 0.3 : 1));
    clima = quiere;
    canal = abrirCanal(CLIMAS[clima].sube);
    compas = 0; paso = 0;
    if (t !== undefined) proximo = t;
  }
  // Mira un poquito hacia adelante y deja anotadas las notas que siguen
  function componer() {
    if (!ctx || ctx.state !== 'running') return;
    var t = ctx.currentTime;
    if (proximo < t - 0.3) proximo = t + 0.05;   // la compu se trabó o la pestaña estuvo oculta
    if (quiere !== clima && (CLIMAS[quiere].ya || !canal)) cambiarClima(t + 0.03);
    while (proximo < t + 0.14) {
      if (quiere !== clima && fase % 4 === 0) cambiarClima();   // los demás cambios esperan al próximo pulso
      CLIMAS[clima].suena(canal, compas, paso, proximo);
      proximo += SEMI; fase++;
      if (++paso === 16) { paso = 0; compas++; }
    }
  }

  // ---------------------------------------------------------------- efectos
  // soplo: ruido filtrado · tono: una nota que puede cambiar de altura
  function soplo(o) {
    var t = o.t || ctx.currentTime, s = ctx.createBufferSource(), f = filtro(o.tipo || 'bandpass', o.f, o.q || 1), g = ganancia(0);
    s.buffer = o.grave ? ruidoMarron : ruidoBlanco; s.loop = true;
    if (o.f2) { f.frequency.setValueAtTime(o.f, t); f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur); }
    var a = o.a === undefined ? 0.002 : o.a;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0004, t + Math.max(o.dur, a + 0.02));
    s.connect(f); f.connect(g); g.connect(paneo(o.pan, o.a2 || sal.efectos));
    if (o.eco) { var e = ganancia(o.eco); g.connect(e); e.connect(o.lejos ? sal.sala : sal.cuarto); }
    s.start(t, Math.random() * 2); s.stop(t + o.dur + 0.1);
  }
  function tono(o) {
    var t = o.t || ctx.currentTime, s = ctx.createOscillator(), g = ganancia(0), a = o.a === undefined ? 0.003 : o.a;
    s.type = o.tipo || 'sine'; s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v, t + a);
    if (o.sostiene) g.gain.setValueAtTime(o.v, t + o.dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0004, t + o.dur);
    s.connect(g); g.connect(paneo(o.pan, o.a2 || sal.efectos));
    if (o.eco) { var e = ganancia(o.eco); g.connect(e); e.connect(o.lejos ? sal.sala : sal.cuarto); }
    s.start(t); s.stop(t + o.dur + 0.05);
  }
  function madera(t, f, v, pan) {
    tono({ t: t, f: f, f2: f * 0.82, dur: 0.11, v: v, pan: pan, eco: 0.5, tipo: 'triangle' });
    tono({ t: t, f: f * 2.43, dur: 0.05, v: v * 0.4, pan: pan });
    soplo({ t: t, dur: 0.035, f: f * 4, q: 0.8, v: v * 0.8, pan: pan, eco: 0.3 });
  }
  function tictac(t, alto, v) {
    soplo({ t: t, dur: 0.03, f: alto ? 2700 : 2100, q: 5, v: v, eco: 0.35 });
    tono({ t: t, f: alto ? 1250 : 980, dur: 0.028, v: v * 0.22, tipo: 'triangle' });
  }
  // El motor de la pulsera apoyado en la muñeca: un zumbido grave con un poco de roce
  function zumbido(t, dur, v, pan) {
    var g = ganancia(0), lp = filtro('lowpass', 900, 0.8, g), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), am = ganancia(0.65), lfo = ctx.createOscillator(), p = ganancia(0.35, am.gain);
    o1.type = 'sawtooth'; o2.type = 'triangle';
    [o1, o2].forEach(function (o, i) { o.frequency.setValueAtTime(120 + i * 2, t); o.frequency.linearRampToValueAtTime(176 + i * 3, t + Math.min(0.06, dur * 0.5)); o.connect(am); });
    lfo.frequency.value = 29; lfo.connect(p); am.connect(lp);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + Math.max(0.013, dur - 0.012)); g.gain.linearRampToValueAtTime(0, t + dur + 0.03);
    g.connect(paneo(pan, sal.efectos)); var e = ganancia(0.25); g.connect(e); e.connect(sal.cuarto);
    [o1, o2, lfo].forEach(function (o) { o.start(t); o.stop(t + dur + 0.06); });
  }
  function campanita(t, nota, v, pan) {
    tono({ t: t, f: hz(nota), dur: 1.1, v: v, pan: pan, eco: 0.9, lejos: true });
    tono({ t: t, f: hz(nota) * 2.76, dur: 0.35, v: v * 0.22, pan: pan, eco: 0.5, lejos: true });
  }

  var FX = {
    // empieza la historia: la luz viaja hasta la ventana
    empieza: function (t) { campanita(t, 78, 0.11, 0); campanita(t + 0.28, 81, 0.05, 0.2); soplo({ t: t, dur: 3, f: 220, f2: 900, q: 0.6, v: 0.07, a: 1.8, eco: 0.6, lejos: true }); },
    cancha: function (t) {   // la tribuna llena
      [[620, -0.4, 0.085], [1150, 0.45, 0.055], [380, 0.1, 0.07]].forEach(function (x) {
        var s = ctx.createBufferSource(), f = filtro('bandpass', x[0], 1.1), g = ganancia(0);
        s.buffer = ruidoBlanco; s.loop = true; s.connect(f); f.connect(g); g.connect(paneo(x[1], sal.efectos)); var e = ganancia(0.5); g.connect(e); e.connect(sal.sala);
        f.frequency.setValueAtTime(x[0] * 0.8, t); f.frequency.linearRampToValueAtTime(x[0] * 1.15, t + 2.6); f.frequency.linearRampToValueAtTime(x[0] * 0.9, t + 5.4);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(x[2], t + 2.6); g.gain.setTargetAtTime(0, t + 3.5, 0.8);
        s.start(t, Math.random()); s.stop(t + 7.5);
      });
    },
    corazon: function (t, v) {
      [[0, 1], [0.2, 0.72]].forEach(function (x) { tono({ t: t + x[0], f: 74, f2: 40, dur: 0.24, v: v * x[1], a: 0.008, eco: 0.35 }); soplo({ t: t + x[0], dur: 0.09, f: 150, q: 0.6, v: v * 0.35 * x[1], tipo: 'lowpass' }); });
    },
    apagon: function (t) { tono({ t: t, f: 92, f2: 30, dur: 2.2, v: 0.3, a: 0.01, eco: 0.5, lejos: true }); },
    frase: function (t, i) { tono({ t: t, f: [73.4, 65.4, 58.3][i], dur: 1.5, v: 0.26, a: 0.03, eco: 0.7, lejos: true }); campanita(t, [69, 67, 74][i], 0.05, 0); },
    pregunta: function (t) {
      tono({ t: t, f: 82, f2: 41, dur: 1.7, v: 0.24, a: 0.02, eco: 0.8, lejos: true });
      tono({ t: t, f: 146.8, dur: 2.6, v: 0.06, a: 0.05, tipo: 'triangle', eco: 1, lejos: true }); tono({ t: t, f: 207.6, dur: 2.6, v: 0.04, a: 0.05, tipo: 'triangle', eco: 1, lejos: true });
    },
    reflejo: function (t) { soplo({ t: t, dur: 1.3, f: 2600, f2: 7800, q: 3, v: 0.075, a: 0.7, pan: 0.35, eco: 0.7, lejos: true }); },
    sube: function (t, dur) { soplo({ t: t, dur: dur, f: 160, f2: 5200, q: 0.7, v: 0.17, a: dur * 0.96, eco: 0.3, lejos: true }); tono({ t: t, f: 55, f2: 220, dur: dur, v: 0.09, a: dur * 0.9, tipo: 'sawtooth', eco: 0.3, lejos: true }); },
    revelacion: function (t) {
      tono({ t: t, f: 98, f2: 36, dur: 1.9, v: 0.6, a: 0.003, eco: 0.6, lejos: true });
      soplo({ t: t, dur: 2.6, f: 4200, q: 0.4, v: 0.15, a: 0.003, tipo: 'highpass', eco: 0.6, lejos: true });
      soplo({ t: t, dur: 0.16, f: 500, q: 0.5, v: 0.3, tipo: 'lowpass', eco: 0.5 });
      [74, 81, 86, 90].forEach(function (n, i) { campanita(t + 0.04 + i * 0.05, n, 0.07, -0.4 + i * 0.27); });
    },
    manga: function (t) { soplo({ t: t, dur: 1.2, f: 1300, f2: 2600, q: 0.7, v: 0.08, a: 0.5, pan: 0.2, eco: 0.3 }); campanita(t + 1.15, 86, 0.08, 0.2); },
    // golpe grave y un brillo: marca los cambios importantes
    impacto: function (t) {
      tono({ t: t, f: 88, f2: 41, dur: 0.9, v: 0.34, a: 0.004, eco: 0.5, lejos: true });
      soplo({ t: t, dur: 1.3, f: 5200, q: 0.5, v: 0.06, a: 0.004, tipo: 'highpass', eco: 0.5, lejos: true });
    },
    // el cierre: las luces suben y la palabra queda escrita
    suben: function (t) { soplo({ t: t, dur: 8.6, f: 240, f2: 1500, q: 0.6, v: 0.045, a: 6, eco: 0.6, lejos: true }); campanita(t + 0.35, 78, 0.07, 0.2); },
    escrita: function (t) {
      tono({ t: t, f: 73.4, f2: 55, dur: 3, v: 0.22, a: 0.03, eco: 0.5, lejos: true });
      [81, 86, 90, 93].forEach(function (n, i) { campanita(t + 0.05 + i * 0.13, n, 0.055, -0.4 + i * 0.27); });
    },
    pasaCoche: function (t, sentido) {
      var s = ctx.createBufferSource(), f = filtro('lowpass', 260, 0.7), g = ganancia(0), p = paneo(-0.9 * sentido, sal.efectos);
      s.buffer = ruidoMarron; s.loop = true; s.connect(f); f.connect(g); g.connect(p);
      f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(950, t + 0.75); f.frequency.linearRampToValueAtTime(240, t + 1.6);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.75); g.gain.linearRampToValueAtTime(0, t + 1.6);
      p.pan.setValueAtTime(-0.9 * sentido, t); p.pan.linearRampToValueAtTime(0.9 * sentido, t + 1.6);
      s.start(t); s.stop(t + 1.7);
      tono({ t: t, f: 78, f2: 58, dur: 1.6, v: 0.07, a: 0.7, tipo: 'sawtooth' });
    },
    pasaColectivo: function (t) { FX.pasaCoche(t, -1); tono({ t: t, f: 52, f2: 43, dur: 2, v: 0.13, a: 0.8, tipo: 'sawtooth' }); soplo({ t: t + 1.5, dur: 0.5, f: 3600, f2: 2000, q: 0.7, v: 0.05, a: 0.04, pan: -0.7, eco: 0.4 }); },
    perro: function (t) { [0, 0.24].forEach(function (d) { tono({ t: t + d, f: 560, f2: 270, dur: 0.12, v: 0.12, a: 0.008, tipo: 'sawtooth', pan: 0.15, eco: 0.6 }); soplo({ t: t + d, dur: 0.1, f: 1100, q: 1.2, v: 0.12, a: 0.006, pan: 0.15, eco: 0.5 }); }); },
    libro: function (t) { soplo({ t: t, dur: 0.12, f: 900, q: 0.7, v: 0.12, pan: 0.5, eco: 0.3 }); madera(t + 0.07, 150, 0.1, 0.5); },
    corre: function (t) { for (var i = 0; i < 6; i++) { tono({ t: t + i * 0.2, f: 110, f2: 70, dur: 0.07, v: 0.17, pan: 0.35 + i * 0.09, eco: 0.4 }); soplo({ t: t + i * 0.2, dur: 0.04, f: 900, q: 0.8, v: 0.08, pan: 0.35 + i * 0.09 }); } },
    divide: function (t) { soplo({ t: t, dur: 0.5, f: 500, f2: 3200, q: 0.8, v: 0.12, a: 0.16, pan: 0.5, eco: 0.3 }); tono({ t: t + 0.32, f: 150, f2: 90, dur: 0.2, v: 0.2 }); },
    estira: function (t) { soplo({ t: t, dur: 0.9, f: 900, f2: 1900, q: 0.7, v: 0.035, a: 0.4, pan: 0.2, eco: 0.3 }); madera(t + 0.75, 190, 0.05, 0.25); },
    tambalea: function (t) { [0, 0.2, 0.42].forEach(function (d, i) { madera(t + d, 240 - i * 25, 0.1, 0.15); }); soplo({ t: t, dur: 0.45, f: 1500, f2: 700, q: 1, v: 0.05, a: 0.1, pan: 0.2, eco: 0.3 }); },
    resbala: function (t) { soplo({ t: t, dur: 0.75, f: 500, f2: 2300, q: 0.8, v: 0.13, a: 0.4, pan: 0.2, eco: 0.4 }); },
    golpe: function (t) {
      tono({ t: t, f: 96, f2: 38, dur: 0.5, v: 0.62, a: 0.004, eco: 0.5 });
      soplo({ t: t, dur: 0.28, f: 260, q: 0.5, v: 0.5, tipo: 'lowpass', eco: 0.6 });
      madera(t + 0.05, 310, 0.22, 0.3); madera(t + 0.17, 225, 0.17, 0.35); madera(t + 0.36, 270, 0.09, 0.4);
    },
    maceta: function (t) {
      soplo({ t: t, dur: 0.2, f: 2600, q: 0.7, v: 0.22, pan: 0.45, eco: 0.7 });
      for (var i = 0; i < 9; i++) tono({ t: t + 0.015 + Math.pow(i / 9, 1.4) * 0.5, f: azar(1500, 4300), dur: azar(0.05, 0.13), v: 0.06 * (1 - i / 11), pan: azar(0.2, 0.7), eco: 0.8 });
    },
    lampara: function (t, v) { tono({ t: t, f: azar(820, 900), f2: 1080, dur: 0.16, v: v, a: 0.05, tipo: 'triangle', pan: -0.3, eco: 0.6 }); },
    mate: function (t) { madera(t, 520, 0.13, -0.15); madera(t + 0.16, 470, 0.06, -0.15); soplo({ t: t + 0.05, dur: 0.5, f: 5200, f2: 2600, q: 0.8, v: 0.03, a: 0.05, pan: -0.15 }); },
    // la luz de Marta se vuelve un punto
    unaLuz: function (t) { soplo({ t: t, dur: 1.4, f: 260, f2: 1300, q: 0.7, v: 0.075, a: 1, eco: 0.5, lejos: true }); campanita(t + 1.35, 90, 0.085, 0.35); },
    total: function (t) {
      tono({ t: t, f: 73.4, f2: 55, dur: 2.6, v: 0.36, a: 0.02, eco: 0.5, lejos: true });
      [74, 78, 81, 86, 90].forEach(function (n, i) { campanita(t + i * 0.09, n, 0.09, -0.5 + i * 0.25); });
    },
    rebobina: function (t) { soplo({ t: t, dur: 2.9, f: 180, f2: 3600, q: 0.9, v: 0.13, a: 2.5, eco: 0.4, lejos: true }); },
    llegamos: function (t) { campanita(t, 81, 0.1, 0); campanita(t + 0.2, 86, 0.08, 0.2); },
    apoya: function (t) { madera(t, 165, 0.16, 0.25); soplo({ t: t, dur: 0.09, f: 420, q: 0.6, v: 0.14, tipo: 'lowpass', pan: 0.25, eco: 0.4 }); },
    marca: function (t) { [74, 78, 81, 86].forEach(function (n, i) { campanita(t + i * 0.11, n, 0.07, -0.3 + i * 0.2); }); },
    toque: function (t) { soplo({ t: t, dur: 0.03, f: 1900, q: 1.2, v: 0.28, pan: 0.2, eco: 0.3 }); tono({ t: t, f: 680, f2: 420, dur: 0.06, v: 0.2, pan: 0.2 }); },
    baja: function (t) { soplo({ t: t, dur: 1.4, f: 420, f2: 950, q: 0.8, v: 0.05, a: 0.8, pan: 0.15, eco: 0.3 }); },
    iman: function (t) {
      tono({ t: t, f: 210, f2: 120, dur: 0.12, v: 0.42, pan: 0.2, eco: 0.4 });
      tono({ t: t, f: 2350, dur: 0.07, v: 0.12, tipo: 'triangle', pan: 0.2, eco: 0.5 });
      soplo({ t: t, dur: 0.035, f: 3400, q: 0.8, v: 0.42, pan: 0.2, eco: 0.4 });
      soplo({ t: t + 0.045, dur: 0.03, f: 2400, q: 1, v: 0.18, pan: 0.2, eco: 0.3 });
    },
    celular: function (t) { soplo({ t: t, dur: 0.4, f: 700, f2: 2600, q: 0.8, v: 0.06, a: 0.2, pan: 0.5, eco: 0.2 }); campanita(t + 0.4, 88, 0.05, 0.5); },
    sale: function (t) { tono({ t: t, f: 330, f2: 990, dur: 0.5, v: 0.1, a: 0.06, pan: -0.6, eco: 0.8, lejos: true }); soplo({ t: t, dur: 0.6, f: 600, f2: 3000, q: 1, v: 0.1, a: 0.12, pan: -0.6, eco: 0.5, lejos: true }); },
    llega: function (t) { [[0, 81], [0.13, 85], [0.26, 88]].forEach(function (n) { campanita(t + n[0], n[1], 0.14, 0.6); }); soplo({ t: t, dur: 0.03, f: 2300, q: 2, v: 0.1, pan: 0.6, eco: 0.4 }); },
    alerta: function (t) {
      for (var i = 0; i < 3; i++) [[0, 988], [0.17, 1319]].forEach(function (n) {
        tono({ t: t + i * 0.62 + n[0], f: n[1], dur: 0.16, v: 0.1, tipo: 'triangle', a: 0.008, sostiene: true, pan: 0.15, eco: 0.35 });
      });
    },
    dato: function (t) { campanita(t, 86, 0.08, 0.2); soplo({ t: t, dur: 0.02, f: 2800, q: 1.5, v: 0.1, pan: 0.2 }); },
    puerta: function (t) { soplo({ t: t, dur: 0.16, f: 330, q: 0.6, v: 0.3, tipo: 'lowpass', pan: 0.3, eco: 0.5 }); tono({ t: t, f: 125, f2: 70, dur: 0.16, v: 0.3, pan: 0.3, eco: 0.4 }); soplo({ t: t + 0.02, dur: 0.04, f: 1700, q: 1, v: 0.12, pan: 0.3 }); },
    llave: function (t) { soplo({ t: t, dur: 0.018, f: 3000, q: 1.4, v: 0.36, pan: -0.25, eco: 0.7 }); tono({ t: t, f: 900, f2: 500, dur: 0.03, v: 0.16, pan: -0.25 }); soplo({ t: t + 0.05, dur: 0.02, f: 2100, q: 1.4, v: 0.18, pan: -0.25, eco: 0.6 }); }
  };
  function fx(nombre) { if (ctx && ctx.state === 'running') FX[nombre](ctx.currentTime + 0.005, arguments[1]); }

  // ---------------------------------------------------------------- ambiente
  var amb = {};
  function capa(buffer, f, tipo, qq, pan) {
    var s = ctx.createBufferSource(), g = ganancia(0), p = paneo(pan || 0, sal.ambiente), fl = filtro(tipo, f, qq || 0.7);
    s.buffer = buffer; s.loop = true; s.connect(fl); fl.connect(g); g.connect(p); s.start();
    return { g: g.gain, p: p.pan, f: fl.frequency, s: s.playbackRate };
  }
  function iniciarAmbiente() {
    amb.grillo1 = capa(material('grillo1'), 4150, 'bandpass', 0.6, -0.6);
    amb.grillo2 = capa(material('grillo2'), 4620, 'bandpass', 0.6, 0.65);
    amb.aire = capa(ruidoMarron, 380, 'lowpass', 0.5, 0);
    amb.ruedas = capa(ruidoMarron, 620, 'lowpass', 0.6, 0);
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filtro('lowpass', 210, 1), g = ganancia(0), p = paneo(0, sal.ambiente);
    o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.value = 46; o2.frequency.value = 69;
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(p); o.start(); o2.start();
    amb.motor = { g: g.gain, p: p.pan, f: o.frequency, f2: o2.frequency };
  }
  function pajaro(v) {
    var t = ctx.currentTime, f = azar(2500, 3900), pan = azar(-0.8, 0.8), n = 2 + Math.floor(Math.random() * 4), sube = Math.random() < 0.5;
    for (var i = 0; i < n; i++) tono({ t: t + i * azar(0.1, 0.15), f: f * (sube ? 0.85 : 1.2), f2: f * (sube ? 1.2 : 0.85), dur: 0.09, v: v * azar(0.6, 1), a: 0.02, pan: pan, eco: 1, lejos: true, a2: sal.ambiente });
  }

  // ---------------------------------------------------------------- sincronización con la pantalla
  var adelante = true, timers = [], antes = null, ultimoSeg = 0, tac = false, horaTic = 0, tTic = 0, numAntes = 0, tNum = 0, lucesAntes = 0, tLuz = 0, tPajaro = 0, tVib = 0, tTel = 0, latAntes = 0, velAuto = 0;
  function luego(s, f) { timers.push(setTimeout(function () { if (ctx && ctx.state === 'running') f(ctx.currentTime + 0.005); }, s * 1000)); }

  // Se llama en cada cambio de escena o de clic. "haciaAdelante" es false al volver o al saltar
  function escena(id, n, haciaAdelante, seHabla) {
    hablan = !!seHabla;
    var nueva = id !== escenaActual;
    escenaActual = id; adelante = haciaAdelante;
    timers.forEach(clearTimeout); timers = [];
    if (nueva) { tVib = 0; antes = null; horaTic = -1; }
    // En la última diapositiva, la música y los sonidos bajan de a poco hasta quedar en silencio
    if (ctx) {
      var ta = ctx.currentTime, g = sal.cierre.gain;
      g.cancelScheduledValues(ta); g.setValueAtTime(g.value, ta);
      if (id !== 'fin') g.linearRampToValueAtTime(1, ta + 0.4);
      else { var espera = haciaAdelante ? 13.5 : 0.1; g.setValueAtTime(g.value, ta + espera); g.linearRampToValueAtTime(0.16, ta + espera + 3); g.linearRampToValueAtTime(0, ta + espera + 6.5); }
    }
    X.fuerza = id === 'sabe' || id === 'llega' ? 1 : 0.4;
    if (!ctx || !haciaAdelante) return;
    if (id === 'antes') luego(0, FX.rebobina);
    if (id === 'volver') { luego(0.5, FX.unaLuz); luego(2.9, FX.rebobina); }
    if (id === 'afuera' || id === 'llega') luego(0, FX.impacto);
    if (id === 'tres') luego(0.1, FX.empieza);
    if (id === 'como') luego(0.1, FX.apagon);
    // la revelación: la pulsera se cierra y suena el golpe a los 3 s
    if (id === 's3') { luego(0.5, FX.reflejo); luego(0.25, function (t) { FX.sube(t, 2.74); }); }
    if (id === 'fin') luego(0.2, FX.suben);
    // los mismos tiempos que las animaciones de charla.js y luces.js
    if (id === 's0') luego(1.1, FX.unaLuz);
    if (id === 's1' && !n) luego(0.6, FX.suben);
    if (id === 's1' && n === 1) luego(3.2, FX.cancha);
    if (id === 's1' && n === 2) luego(5, FX.cancha);
    if (id === 's2' && !n) luego(0.2, FX.apagon);
    if (id === 's4' && n === 2) luego(0, FX.toque);
    if (id === 's4' && n === 3) luego(0, function (t) { zumbido(t, 0.9, 0.2, 0.1); });
    if (id === 's5') { luego(1, FX.baja); luego(2.28, FX.iman); luego(2.4, function (t) { zumbido(t, 0.6, 0.2, 0.2); }); }
    if (id === 's6' && !n) luego(0, FX.celular);
    if (id === 's6' && n) luego(n === 2 ? 0.9 : 0, FX.toque);
    if (id === 's7' && n === 1) { luego(0.45, FX.golpe); luego(0.95, function (t) { zumbido(t, 0.9, 0.2, -0.2); }); }
    if (id === 's7' && n === 2) luego(0.1, FX.llega);
    if (id === 's7' && n === 3) luego(0, FX.dato);
    if (id === 's7' && n === 4) {
      [0.9, 1.5, 2.1].forEach(function (q) { luego(q, FX.toque); });
      luego(2.5, function (t) { zumbido(t, 1, 0.2, -0.2); });
      luego(3.2, FX.llega);
    }
    if (id === 'doble') luego(0, FX.divide);
    if (id === 'sabe') [0.6, 1.35, 2.1].forEach(function (s) { luego(s, FX.dato); });
    if (id === 'llega') luego(0.12, FX.corre);
  }

  // Se llama en cada cuadro con el estado de la pantalla
  function cuadro(E, oscuridad, latidos) {
    X.rev = E.rev;
    X.luz = E.luz > 0.5;
    quiere = climaDe(escenaActual, E);
    if (!ctx || ctx.state !== 'running') { antes = null; return; }
    var t = ctx.currentTime, dt = Math.min(0.1, Math.max(0.001, t - ultimoSeg));
    ultimoSeg = t;
    X.pasa = E.pasa;
    if (!antes) antes = Object.assign({}, E);
    function cruza(k, v) { return adelante && antes[k] < v && E[k] >= v; }

    // La caída de Marta (los mismos momentos que en el dibujo)
    // cada latido suena cuando late la luz roja
    if (latidos !== latAntes && E.negro > 0.9) fx('corazon', 0.2 + 0.28 * E.rev);
    latAntes = latidos;
    if (escenaActual === 'como') {
      // una nota grave con cada círculo, el paso de la luz y, con la pregunta, un golpe suave
      if (cruza('pal', 0.02)) fx('frase', 0);
      if (cruza('pal', 0.28)) fx('frase', 1);
      if (cruza('pal', 0.42)) fx('reflejo');
      if (cruza('pal', 0.7)) fx('pregunta');
    }
    if (escenaActual === 'estuvo') {
      if (cruza('pone', 0.1)) fx('reflejo');
      if (cruza('pone', 0.24)) fx('baja');
      if (cruza('pone', 0.57)) fx('apoya');
      if (cruza('pone', 0.6)) fx('manga');
      if (cruza('pone', 0.82)) { fx('iman'); zumbido(t + 0.09, 0.4, 0.16, 0.2); }
    }
    if (escenaActual === 's3' && cruza('rev', 0.46)) fx('revelacion');
    if (escenaActual === 'cae' || escenaActual === 'detecta') {
      if (cruza('cae', 0.05)) fx('estira');
      if (cruza('cae', 0.35)) fx('tambalea');
      if (cruza('cae', 0.5)) fx('resbala');
      if (cruza('cae', 0.7)) fx('golpe');
      if (cruza('cae', 0.725)) fx('maceta');
      if (cruza('cae', 0.76)) fx('mate');
      [0.8, 0.88, 0.95].forEach(function (v, i) { if (cruza('cae', v)) fx('lampara', 0.035 - i * 0.01); });
      // la segunda vez, la pulsera vibra en pulsos como la de verdad: 0,4 s sí y 0,6 s no
      if (escenaActual === 'detecta' && E.hj < 0.5 && adelante && E.pul > 0.5 && E.cae >= 0.97 && t - tVib >= 1) { tVib = t; zumbido(t + 0.01, 0.4, 0.12, 0.2); }
    }
    if (escenaActual === 'fin' && adelante) {
      if (cruza('logo', 0.874)) fx('escrita');
      // campanitas muy suaves mientras las luces llegan a las letras, de izquierda a derecha
      if (E.logo > 0.3 && E.logo < 0.84 && t - tLuz > 0.3) {
        tLuz = t;
        campanita(t + 0.005, [74, 78, 81, 83, 86, 90][Math.min(5, Math.floor(tramo(E.logo, 0.3, 0.84) * 4 + Math.random() * 2))], 0.018 + 0.012 * E.logo, -0.7 + 1.4 * tramo(E.logo, 0.3, 0.84));
      }
    }
    if (escenaActual === 'afuera') {
      // cada sonido está en el medio cuando el auto o el colectivo pasa por el centro
      if (cruza('pasa', 0.01)) fx('pasaCoche', 1);
      if (cruza('pasa', 0.3)) fx('perro');
      if (cruza('pasa', 0.39)) fx('pasaColectivo');
      if (cruza('pasa', 0.75)) fx('pasaCoche', 1);
    }
    if (escenaActual === 'detecta') {
      X.fuerza = E.hj > 0.02 ? 0.8 : 0.4;
      if (cruza('hilo', 0.02)) fx('sale');
      if (cruza('hj', 0.01)) { fx('llega'); fx('alerta'); }
      // el celular vibra sobre la mesa hasta que lo agarra
      if (adelante && E.hj > 0.01 && E.hj < 0.48 && t - tTel > 0.34) { tTel = t; zumbido(t + 0.005, 0.2, 0.13, 0.5); }
      if (cruza('hj', 0.3)) fx('libro');
    }
    if (escenaActual === 'llega' && cruza('auto', 0.999)) luego(0.35, FX.puerta);
    if (escenaActual === 'otra' && adelante && antes.luz > 0.5 && E.luz <= 0.5) fx('llave');
    if (escenaActual === 'volver' && adelante && antes.h > 19.8 && E.h <= 19.8) fx('llegamos');
    // Los efectos y el ambiente bajan mientras hablan, para no taparlos
    var bajo = hablan && !(escenaActual === 's3' && E.rev < 0.8) ? 1 : 0;
    sal.efectos.gain.setTargetAtTime(bajo ? 0.3 : 0.85, t, 0.25); sal.ambiente.gain.setTargetAtTime(bajo ? 0.3 : 0.8, t, 0.5);

    // Cuando el tiempo corre, el reloj hace tic cada 10 minutos de la historia
    var corre = { antes: 1, afuera: 1, volver: 1, otra: 1 }[escenaActual], marca = Math.floor(E.h * 6);
    if (corre && adelante && horaTic >= 0 && marca !== horaTic && t - tTic > 0.06) { tTic = t; tac = !tac; tictac(t + 0.005, tac, escenaActual === 'volver' || escenaActual === 'antes' ? 0.06 : 0.09); }
    // Con la cámara cerca de la casa, se escucha el reloj de la cocina
    else if (marca === horaTic && E.campo < 0.02 && E.negro < 0.05 && E.espera < 0.3 && E.dos < 0.5 && E.z > 1.25 && E.x < 1400 && t - tTic >= 1) {
      tTic = t; tac = !tac;
      tictac(t + 0.005, tac, (E.cae > 0.97 ? 0.15 : 0.05) * tramo(E.z, 1.1, 1.9));
    }
    horaTic = marca;

    // Grillos, pájaros y aire, según la hora. Todo se calla mientras hablan
    var afuera = (hablan ? 0 : 1) * (1 - tramo(E.negro, 0, 0.6)) * (1 - tramo(E.espera, 0, 0.7)), noche = tramo(oscuridad, 0.62, 0.9) * afuera, dia = (1 - tramo(oscuridad, 0.08, 0.4)) * afuera;
    amb.grillo1.g.setTargetAtTime(0.03 * noche, t, 0.5); amb.grillo2.g.setTargetAtTime(0.019 * noche, t, 0.5);
    amb.aire.g.setTargetAtTime((0.05 + 0.03 * dia) * afuera, t, 0.6);
    if (dia > 0.2 && t > tPajaro) { tPajaro = t + azar(0.9, 3.2); pajaro(0.02 * dia); }

    // El auto: suena según su velocidad y de qué lado de la pantalla está
    var v = escenaActual === 'llega' ? Math.abs(E.auto - antes.auto) / dt : 0;
    velAuto += (v - velAuto) * Math.min(1, dt * 6);
    var x = ((3500 - 1840 * E.auto - E.x) * E.z) / 960, cerca = 1 / (1 + Math.max(0, Math.abs(x) - 0.4) * 1.1), a = Math.min(1, velAuto * 3.6);
    // al frenar queda un instante en marcha y después se apaga
    var marcha = escenaActual === 'llega' && E.auto > 0.002 && E.auto < 0.9995 ? 0.35 : 0;
    amb.motor.g.setTargetAtTime((marcha + a * 0.65) * 0.13 * cerca, t, 0.12); amb.motor.p.setTargetAtTime(Math.max(-0.8, Math.min(0.8, x)), t, 0.1);
    amb.motor.f.setTargetAtTime(38 + 34 * a, t, 0.12); amb.motor.f2.setTargetAtTime(57 + 51 * a, t, 0.12);
    amb.ruedas.g.setTargetAtTime(a * 0.22 * cerca, t, 0.12); amb.ruedas.p.setTargetAtTime(Math.max(-0.8, Math.min(0.8, x)), t, 0.1);

    Object.assign(antes, E);
  }

  function silenciar() {
    mudo = !mudo;
    if (ctx) ir(sal.final.gain, mudo ? 0 : 1, ctx.currentTime, 0.08);
  }

  window.Sonido = { iniciar: iniciar, escena: escena, cuadro: cuadro, silenciar: silenciar, clima: function () { return clima; } };
})();
