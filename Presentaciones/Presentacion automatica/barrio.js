/* VitaLink · Presentación automática: el barrio.
   Todo se dibuja a partir de un solo estado (E). Para cambiar de escena solo se mueve ese estado,
   por eso la historia se puede recorrer para adelante y para atrás.
     h      hora (19.67 = 19:40; después de medianoche sigue: 27 = 3:00)
     x,y,z  cámara: punto del barrio que se mira y acercamiento
     luz    luz de la casa de Marta (0 a 1)      cae    la caída de Marta (0 a 1)
     pul    Marta tiene puesta la pulsera        dos    Marta está con su hija (0 a 1)
     senal  aviso que cruza el barrio (0 a 1)    auto   auto de la hija (0 a 1)
     arco   línea roja del aviso, visible o no (0 a 1)
     pasa   gente, autos y colectivo mientras pasan las horas (0 a 1)
     div    pantalla dividida (0 a 1)        hilo   aviso que cruza la división (0 a 1)
     hj     la hija ve el aviso (0 a 1)      sale   la hija sale (0 a 1)      tapa  oscurece su mitad
     espera pantalla de espera antes de empezar (1 = esperando)
     kem    las luces forman el Kempes (0 a 1)   ido  esas luces se apagan (0 a 1)
     manga  la manga tapa la pulsera (0 a 1)
     coc    se ve la cocina por dentro (0 a 1)
     bra    se ve a Marta con el mate (0 a 1)   pone  la pulsera viaja y se abrocha (0 a 1)
     plano  la cámara se aleja de la muñeca (0 a 1)
     vela   la luz de Marta sale y queda sola (0 a 1)   alta  queda arriba del título (0 a 1)
     negro  pantalla negra con la luz roja       rev  la revelación de la pulsera (0 a 1)
     logo   las luces suben y forman la palabra VitaLink (0 a 1)
     campo  mapa de luces de todo el país (0 a 1) */
(function () {
  'use strict';
  var W = 1920, H = 1080, SUELO = 900;
  var cv = document.getElementById('barrio'), c = cv.getContext('2d');
  var E = { h: 19.2, x: 1500, y: 610, z: 0.82, luz: 1, cae: 0, pul: 0, dos: 0, senal: 0, arco: 1, auto: 0, pasa: 0, div: 0, hilo: 0, hj: 0, sale: 0, tapa: 0, logo: 0, campo: 0, espera: 1, kem: 0, ido: 0, manga: 0, negro: 0, rev: 0, pal: 0, vela: 0, alta: 0, aro: 0, coc: 0, bra: 0, pone: 0, plano: 0 };
  var AX = 960, T = 0;   // centro de la vista en la pantalla y tiempo actual

  // ---------------------------------------------------------------- utilidades
  function azar(semilla) {
    var s = semilla >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function tramo(v, a, b) { return Math.min(1, Math.max(0, (v - a) / (b - a))); }
  function suave(v) { return v * v * (3 - 2 * v); }
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mezcla(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(a, o) { return 'rgba(' + (a[0] | 0) + ',' + (a[1] | 0) + ',' + (a[2] | 0) + ',' + (o === undefined ? 1 : o) + ')'; }

  // ---------------------------------------------------------------- el cielo según la hora
  // hora, arriba, medio, horizonte, edificios lejanos, edificios medios, oscuridad
  var CIELO = [
    [10, '#3f9fd8', '#93cdec', '#e6f4ee', '#a5cad8', '#7fadbf', 0],
    [16.5, '#4a9fd2', '#a5d0e2', '#f6e9cb', '#adc6cc', '#86aab6', 0.04],
    [18.3, '#4773b3', '#d99a93', '#ffd08a', '#a78a9d', '#7a6c90', 0.28],
    [19.2, '#2b3c78', '#b4608a', '#ffae64', '#86597f', '#5a4173', 0.52],
    [20.2, '#172050', '#4c3f7e', '#d97f6c', '#493c73', '#342d60', 0.74],
    [21.2, '#0c1536', '#1c2a5c', '#3c4a84', '#232e5e', '#1a2450', 0.88],
    [23, '#060c22', '#0d183a', '#1c2b59', '#16214b', '#101a3e', 0.94],
    [28.6, '#060c22', '#0d183a', '#1c2b59', '#16214b', '#101a3e', 0.94],
    [29.6, '#14234f', '#4b4a80', '#b9798a', '#3a3b6c', '#2a2f5c', 0.8],
    [30.4, '#4f7fb8', '#f0b39a', '#ffe0a8', '#a98c9e', '#7f7390', 0.36],
    [31.25, '#76bbe4', '#c6e4f1', '#fff1d4', '#b2ccd5', '#8db0be', 0.04]
  ].map(function (f) { return [f[0]].concat(f.slice(1, 6).map(rgb), [f[6]]); });
  var P = {};   // paleta del cuadro actual
  var NOCHE = rgb('#0f1840');

  function paleta(h) {
    var i = 0;
    while (i < CIELO.length - 2 && h > CIELO[i + 1][0]) i++;
    var a = CIELO[i], b = CIELO[i + 1], t = tramo(h, a[0], b[0]);
    P.arriba = mezcla(a[1], b[1], t); P.medio = mezcla(a[2], b[2], t); P.horiz = mezcla(a[3], b[3], t);
    P.lejos = mezcla(a[4], b[4], t); P.cerca = mezcla(a[5], b[5], t);
    P.osc = a[6] + (b[6] - a[6]) * t;
    P.tibio = Math.max(0, 1 - Math.abs(h - 19.1) / 1.6) * 0.22 + Math.max(0, 1 - Math.abs(h - 30.4) / 0.8) * 0.18;
    P.cache = {};
  }
  // Color de un objeto cercano con la luz de esta hora
  function col(hex, extra) {
    var k = hex + (extra || 0);
    if (!P.cache[k]) {
      var base = mezcla(rgb(hex), rgb('#ff9a62'), P.tibio);
      P.cache[k] = css(mezcla(base, NOCHE, Math.min(0.95, P.osc * 0.86 + (extra || 0))));
    }
    return P.cache[k];
  }

  // Cada ventana tiene su horario: se prende a la tarde y se apaga antes de las 23:20
  function horario(r) {
    return { p: 17.6 + r() * 1.5, a: 20.5 + Math.pow(r(), 0.8) * 2.75, m: r() < 0.22 ? 29.5 + r() * 0.9 : 99, vacia: r() < 0.16, tono: r() };
  }
  function prendida(v, h) {
    if (v.vacia) return 0;
    var noche = tramo(h, v.p, v.p + 0.04) * (1 - tramo(h, v.a, v.a + 0.05));
    var manana = tramo(h, v.m, v.m + 0.04) * (1 - tramo(h, v.m + 0.8, v.m + 0.9));
    return Math.max(noche, manana);
  }
  var AMBAR = [[255, 209, 112], [255, 190, 92], [255, 224, 158]];
  function tonoLuz(v) { return AMBAR[v.tono < 0.45 ? 0 : v.tono < 0.8 ? 1 : 2]; }

  // ---------------------------------------------------------------- el barrio (se arma una sola vez)
  var estrellas = (function () {
    var r = azar(7), l = [];
    for (var i = 0; i < 230; i++) l.push({ x: r() * W, y: Math.pow(r(), 1.3) * 700, r: 0.6 + r() * 1.3, f: r() * 6 });
    return l;
  })();

  function capaEdificios(semilla, desde, hasta, altoMin, altoMax, paso, vw, vh) {
    var r = azar(semilla), l = [], x = desde;
    while (x < hasta) {
      var w = 90 + r() * 130, a = altoMin + Math.pow(r(), 1.6) * (altoMax - altoMin), vs = [];
      var cols = Math.floor((w - 24) / paso), filas = Math.floor((a - 30) / (paso * 1.15));
      var mx = (w - cols * paso) / 2 + (paso - vw) / 2;
      for (var f = 0; f < filas; f++) for (var k = 0; k < cols; k++) {
        var v = horario(r); v.x = mx + k * paso; v.y = 20 + f * paso * 1.15; vs.push(v);
      }
      l.push({ x: x, w: w, a: a, v: vs, vw: vw, vh: vh, techo: r() < 0.4 ? 'tanque' : r() < 0.6 ? 'antena' : 'sala', tx: 0.2 + r() * 0.45 });
      x += w + (r() < 0.3 ? 14 + r() * 36 : -2);
    }
    return l;
  }
  var lejos = capaEdificios(21, -900, 3600, 120, 360, 26, 9, 12);
  var medios = capaEdificios(58, -1200, 4200, 110, 330, 34, 14, 18);

  var CASA = { x: 930, w: 480, alto: 268 };
  var VENT = { x: 1000, y: 682, w: 236, h: 150 };
  var HIJA = { x: 2640, w: 330, pisos: 5, altoPiso: 92 };
  var VHIJA = { x: HIJA.x + 206, y: SUELO - 4 * HIJA.altoPiso - 14, w: 76, h: 58 };

  var fila = (function () {
    var r = azar(314), l = [];
    var paredes = ['#e8d3ab', '#d38e6a', '#8fb5a6', '#cfc6b3', '#b9705f', '#e2b464', '#7f9ab0', '#dccfc3', '#a9b98c'];
    var n = 0;
    function tirar(x, hasta) {
      while (x < hasta) {
        var tipo = ['teja', 'terraza', 'dos', 'teja', 'edificio', 'terraza'][n++ % 6];
        var w = tipo === 'edificio' ? 250 + r() * 40 : 270 + r() * 90;
        if (hasta - x < 400) w = hasta - x;
        var pisos = tipo === 'dos' ? 2 : tipo === 'edificio' ? 3 : 1;
        var b = { x: x, w: w, tipo: tipo, pisos: pisos, alto: tipo === 'edificio' ? 300 : pisos === 2 ? 290 : 188 + r() * 26,
          color: paredes[Math.floor(r() * paredes.length)], puerta: ['#4c3527', '#2f5d58', '#6d2f2c', '#34435c'][Math.floor(r() * 4)], v: [], flip: r() < 0.5, planta: r() };
        var porPiso = tipo === 'edificio' ? 3 : 2, ap = b.alto / pisos;
        for (var p = 0; p < pisos; p++) for (var k = 0; k < porPiso; k++) {
          if (p === pisos - 1 && k === (b.flip ? 0 : porPiso - 1)) continue;   // acá va la puerta
          var v = horario(r), vw = tipo === 'edificio' ? 46 : 70, vh = tipo === 'edificio' ? 52 : 62;
          v.x = w * (k + 0.5) / porPiso - vw / 2; v.y = p * ap + (ap - vh) / 2 - 4; v.w = vw; v.h = vh;
          v.balcon = pisos > 1 && p < pisos - 1 && k === 0;
          v.reja = pisos === 1 && r() < 0.5;
          b.v.push(v);
        }
        l.push(b);
        x += w + 6;
      }
    }
    tirar(-1300, CASA.x - 110);
    tirar(CASA.x + CASA.w + 120, HIJA.x - 20);
    tirar(HIJA.x + HIJA.w + 20, 4900);
    return l;
  })();

  var edificioHija = (function () {
    var r = azar(99), vs = [];
    for (var p = 0; p < HIJA.pisos; p++) for (var k = 0; k < 2; k++) {
      var v = horario(r); v.p1 = p; v.k = k; v.x = HIJA.x + 48 + k * 158; v.y = SUELO - (HIJA.pisos - p) * HIJA.altoPiso - 14; v.w = 76; v.h = 58;
      v.hija = p === 1 && k === 1;
      if (p < HIJA.pisos - 1 || k === 0) vs.push(v);
    }
    return vs;
  })();

  // El país: 12.000 luces, una cada 100 personas, ordenadas desde la de Marta hacia afuera.
  // Adentro están separadas de forma pareja (espiral de girasol, apenas corridas para que no se note el
  // patrón) y hacia el borde se van dispersando, sin un contorno marcado.
  var PAIS = { x: 1385, y: 540, rx: 448, ry: 410, n: 12000 }, encendidas = 0;
  var KEMPES = { n: 21, x: 1090, y: 106, dx: 306, dy: 144, rx: 138, ry: 60 };
  function centroCancha(i) { return [KEMPES.x + (i % 3) * KEMPES.dx, KEMPES.y + Math.floor(i / 3) * KEMPES.dy]; }
  var puntos = (function () {
    var r = azar(1200), l = [], esp = 0.02;
    for (var i = 0; i < PAIS.n; i++) {
      var d = Math.sqrt(i / PAIS.n), g = i * 2.399963, k = i ? esp : 0;
      var fuera = Math.max(0, d - 0.35) / 0.65;
      d *= 1 + 0.07 * Math.sin(g * 3 + 1) * d * d + 0.05 * Math.sin(g * 5 + 2) * d * d + fuera * Math.pow(r(), 1.5) * 0.42;
      l.push({ d: d, x: d * Math.cos(g) + (r() - 0.5) * k, y: d * Math.sin(g) + (r() - 0.5) * k,
        s: 6.6 + r() * 5.2, o: 0.7 + r() * 0.3, v: 0.5 + r() * 1.3, f: r() * 6.28, c: r() < 0.3 ? 1 : 0 });
    }
    l.sort(function (a, b) { return a.d - b.d; });
    // a qué lugar de qué tribuna va cada luz: unas 570 por cancha
    l.forEach(function (p, i) {
      var m = centroCancha(i % KEMPES.n), k = 0.58 + 0.42 * Math.sqrt(r()), g = r() * 6.2832;
      k = Math.round(k * 22) / 22 + (r() - 0.5) * 0.012;
      p.kx = m[0] + Math.cos(g) * KEMPES.rx * k; p.ky = m[1] + Math.sin(g) * KEMPES.ry * k;
    });
    return l;
  })();
  var destellos = [[255, 196, 98], [255, 230, 176]].map(function (color) {
    var m = document.createElement('canvas'), x = m.getContext('2d'), g;
    m.width = m.height = 48;
    g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, 'rgba(255,250,232,1)'); g.addColorStop(0.2, css(color, 0.95)); g.addColorStop(0.45, css(color, 0.3)); g.addColorStop(1, css(color, 0));
    x.fillStyle = g; x.fillRect(0, 0, 48, 48);
    return m;
  });

  // Las 12.000 luces las dibuja la placa de video, para que el movimiento sea fluido.
  // Si la computadora no tiene WebGL, devuelve null y se dibujan una por una.
  var placa = (function () {
    try {
      var m = document.createElement('canvas'), gl = m.getContext('webgl', { premultipliedAlpha: true, antialias: false });
      if (!gl) return null;
      var prog = gl.createProgram();
      [[gl.VERTEX_SHADER, [
        'attribute vec4 a, b; attribute vec2 d; uniform vec2 centro, radio; uniform float kem, ido, frente, borde, tam, t, k; varying float al, cl;',
        'void main(){ float m = clamp((kem - b.z * 0.0637) / 0.6, 0.0, 1.0); m = m * m * (3.0 - 2.0 * m);',
        'vec2 p = mix(centro + a.xy * radio, d, m); p += vec2(sin(b.z * 5.0), cos(b.z * 7.0)) * 110.0 * m * (1.0 - m); float u = clamp((frente - a.z) / borde, 0.0, 1.0);',
        'al = b.x * u * u * (3.0 - 2.0 * u) * (0.8 + 0.2 * sin(t * b.y + b.z)) * clamp((p.x - 660.0) / 240.0, 0.0, 1.0) * clamp((1.0 - ido) * 1.6 - b.z * 0.095, 0.0, 1.0); cl = b.w;',
        'gl_Position = al > 0.0 ? vec4(p.x / 960.0 - 1.0, 1.0 - p.y / 540.0, 0.0, 1.0) : vec4(2.0, 2.0, 0.0, 1.0);',
        'gl_PointSize = a.w * tam * k * mix(1.0, 0.78, m); }'].join('\n')],
       [gl.FRAGMENT_SHADER, [
        'precision mediump float; varying float al, cl;',
        'void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;',
        'vec3 c = mix(vec3(1.0, 0.98, 0.91), mix(vec3(1.0, 0.77, 0.38), vec3(1.0, 0.9, 0.69), cl), clamp(d / 0.2, 0.0, 1.0));',
        'float o = d < 0.2 ? mix(1.0, 0.95, d / 0.2) : d < 0.45 ? mix(0.95, 0.3, (d - 0.2) / 0.25) : mix(0.3, 0.0, (d - 0.45) / 0.55);',
        'gl_FragColor = vec4(c, 1.0) * o * al; }'].join('\n')]].forEach(function (s) {
        var sh = gl.createShader(s[0]);
        gl.shaderSource(sh, s[1]); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(prog, sh);
      });
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      var datos = new Float32Array((puntos.length - 1) * 10);
      for (var i = 1; i < puntos.length; i++) { var q = puntos[i]; datos.set([q.x, q.y, q.d, q.s, q.o, q.v, q.f, q.c, q.kx, q.ky], (i - 1) * 10); }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW);
      ['a', 'b', 'd'].forEach(function (n, j) {
        var l = gl.getAttribLocation(prog, n);
        gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n === 'd' ? 2 : 4, gl.FLOAT, false, 40, j * 16);
      });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
      var U = {};
      ['centro', 'radio', 'kem', 'ido', 'frente', 'borde', 'tam', 't', 'k'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      return function (lejos, frente, borde, tam, seg) {
        if (gl.isContextLost()) return null;
        if (m.width !== cv.width || m.height !== cv.height) { m.width = cv.width; m.height = cv.height; gl.viewport(0, 0, m.width, m.height); }
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(U.centro, PAIS.x, PAIS.y); gl.uniform2f(U.radio, PAIS.rx * lejos, PAIS.ry * lejos);
        gl.uniform1f(U.frente, frente); gl.uniform1f(U.borde, borde); gl.uniform1f(U.tam, tam);
        gl.uniform1f(U.kem, E.kem); gl.uniform1f(U.ido, E.ido);
        gl.uniform1f(U.t, seg % 6283); gl.uniform1f(U.k, K);
        gl.drawArrays(gl.POINTS, 0, puntos.length - 1);
        return m;
      };
    } catch (e) { return null; }
  })();

  // ---------------------------------------------------------------- dibujo
  function rect(x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  function poli(color) {
    c.fillStyle = color; c.beginPath();
    for (var i = 1; i < arguments.length; i += 2) c[i === 1 ? 'moveTo' : 'lineTo'](arguments[i], arguments[i + 1]);
    c.closePath(); c.fill();
  }
  function redondo(x, y, w, h, r, color) { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
  function brillo(x, y, radio, color, o) {
    if (o <= 0.004) return;
    var g = c.createRadialGradient(x, y, 0, x, y, radio);
    g.addColorStop(0, css(color, o)); g.addColorStop(0.4, css(color, o * 0.36)); g.addColorStop(1, css(color, 0));
    c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = g;
    c.fillRect(x - radio, y - radio, radio * 2, radio * 2); c.restore();
  }
  function camara(p) {
    var z = 1 + (E.z - 1) * p;
    c.setTransform(K, 0, 0, K, 0, 0);
    c.translate(AX, 640); c.scale(z, z); c.translate(-(1500 + (E.x - 1500) * p), -(610 + (E.y - 610) * p));
  }

  function cielo(t) {
    c.setTransform(K, 0, 0, K, 0, 0);
    var g = c.createLinearGradient(0, 0, 0, 900);
    g.addColorStop(0, css(P.arriba)); g.addColorStop(0.58, css(P.medio)); g.addColorStop(1, css(P.horiz));
    rect(0, 0, W, H, g);
    var o = tramo(P.osc, 0.6, 0.92);
    if (o > 0) {
      c.fillStyle = '#fff';
      estrellas.forEach(function (s) {
        c.globalAlpha = o * (0.35 + 0.4 * Math.abs(Math.sin(t * 0.5 + s.f))) * (1 - s.y / 900);
        c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.2832); c.fill();
      });
      c.globalAlpha = 1;
    }
    // La luna cruza el cielo entre las 20:30 y las 5:30
    var l = (E.h - 20.5) / 9;
    if (l > 0 && l < 1) {
      var mx = 1800 - l * 800, my = 560 - Math.sin(l * Math.PI) * 260, mo = tramo(l, 0, 0.1) * (1 - tramo(l, 0.9, 1));
      brillo(mx, my, 260, [150, 175, 255], 0.26 * mo);
      c.globalAlpha = mo; c.fillStyle = '#f3f0e2'; c.beginPath(); c.arc(mx, my, 38, 0, 6.2832); c.fill();
      c.fillStyle = 'rgba(190,190,190,.45)';
      [[-10, -8, 8], [12, 5, 6], [-4, 14, 5]].forEach(function (k) { c.beginPath(); c.arc(mx + k[0], my + k[1], k[2], 0, 6.2832); c.fill(); });
      c.globalAlpha = 1;
    }
    // El sol: se pone a la derecha y sale a la izquierda
    var sol = E.h < 20.4 ? { x: 1230 + (E.h - 10) * 62, y: 330 + Math.pow(tramo(E.h, 10, 20), 2.4) * 600 }
                         : { x: 960 + (E.h - 30) * 100, y: 900 - tramo(E.h, 29.8, 31.6) * 560 };
    if (E.h < 20.4 || E.h > 29.8) {
      brillo(sol.x, sol.y, 520, [255, 214, 150], 0.5);
      c.fillStyle = css(mezcla([255, 246, 214], [255, 176, 96], tramo(P.osc, 0, 0.5)));
      c.beginPath(); c.arc(sol.x, sol.y, 52, 0, 6.2832); c.fill();
    }
    // Nubes, apenas más claras que el cielo
    var nube = css(mezcla(P.medio, [255, 255, 255], 0.5 * (1 - P.osc) + 0.06), 0.55);
    [[300, 300, 1], [1180, 190, 0.8], [1620, 400, 1.2], [760, 430, 0.7]].forEach(function (n, i) {
      var x = ((n[0] + E.h * 34 + i * 20 + t * 2) % 2300) - 200, s = n[2];
      redondo(x, n[1], 260 * s, 22 * s, 11 * s, nube);
      redondo(x + 60 * s, n[1] - 18 * s, 150 * s, 26 * s, 13 * s, nube);
      redondo(x - 40 * s, n[1] + 15 * s, 190 * s, 14 * s, 7 * s, nube);
    });
  }

  function sierras() {
    camara(0.12);
    [[0.35, 655, 46, 0.0052, 1], [0.6, 705, 36, 0.0075, 4]].forEach(function (s) {
      c.fillStyle = css(mezcla(P.horiz, P.lejos, s[0])); c.beginPath(); c.moveTo(-400, 1300);
      for (var x = -400; x <= 3400; x += 24) {
        c.lineTo(x, s[1] - Math.sin(x * s[3] + s[4]) * s[2] - Math.sin(x * s[3] * 2.3 + s[4] * 2) * s[2] * 0.42);
      }
      c.lineTo(3400, 1300); c.fill();
    });
  }

  function dibujarCapa(lista, p, color, base) {
    camara(p);
    var z = 1 + (E.z - 1) * p, ox = 1500 + (E.x - 1500) * p, izq = ox - 960 / z - 260, der = ox + 960 / z + 260;
    var apagada = css(mezcla(color, P.osc > 0.5 ? [0, 0, 0] : [255, 255, 255], P.osc > 0.5 ? 0.22 : 0.2));
    lista.forEach(function (b) {
      if (b.x + b.w < izq || b.x > der) return;
      var y = base - b.a, cc = css(color);
      rect(b.x, y, b.w, b.a + 700, cc);
      var tx = b.x + b.w * b.tx;
      if (b.techo === 'tanque') { rect(tx + 5, y - 12, 4, 14, cc); rect(tx + 27, y - 12, 4, 14, cc); redondo(tx, y - 38, 36, 28, 5, cc); }
      else if (b.techo === 'antena') { rect(tx, y - 44, 2.5, 46, cc); rect(tx - 12, y - 38, 26, 2, cc); rect(tx - 8, y - 28, 18, 2, cc); }
      else rect(tx, y - 24, 44, 26, cc);
      b.v.forEach(function (v) {
        var l = prendida(v, E.h);
        c.fillStyle = apagada; c.fillRect(b.x + v.x, y + v.y, b.vw, b.vh);
        if (l > 0) { c.fillStyle = css(tonoLuz(v), l * (0.45 + 0.5 * P.osc)); c.fillRect(b.x + v.x, y + v.y, b.vw, b.vh); }
      });
    });
    // Bruma entre capas: separa las distancias
    c.setTransform(K, 0, 0, K, 0, 0);
    var g = c.createLinearGradient(0, 480, 0, 960);
    g.addColorStop(0, css(P.horiz, 0)); g.addColorStop(1, css(P.horiz, 0.34));
    rect(0, 480, W, 600, g);
  }

  function ventana(x, y, w, h, l, tono, marco) {
    redondo(x - 5, y - 5, w + 10, h + 10, 3, marco);
    var vidrio = mezcla([154, 188, 205], [17, 26, 60], P.osc);
    var g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, css(mezcla(vidrio, [255, 255, 255], 0.22 * (1 - P.osc * 0.8)))); g.addColorStop(1, css(vidrio));
    rect(x, y, w, h, g);
    if (l > 0) {
      var f = l * (0.5 + 0.5 * P.osc);
      rect(x, y, w, h, css(tono, f));
      poli(css([255, 244, 214], 0.35 * f), x, y, x + w * 0.3, y, x + w * 0.16, y + h, x, y + h);
      poli(css([255, 244, 214], 0.35 * f), x + w, y, x + w * 0.7, y, x + w * 0.84, y + h, x + w, y + h);
    }
    rect(x + w / 2 - 2, y, 4, h, marco);
    redondo(x - 10, y + h + 4, w + 20, 8, 2, marco);
    if (l > 0) brillo(x + w / 2, y + h / 2, w * 2.1, tono, 0.34 * l * P.osc);
  }

  function casaComun(b) {
    var y = SUELO - b.alto, pared = col(b.color), sombra = col(b.color, 0.14), blanco = col('#f4ecdc', 0.04);
    rect(b.x, y, b.w, b.alto, pared);
    rect(b.x, SUELO - 34, b.w, 34, sombra);
    if (b.tipo === 'teja') {
      poli(col('#a94f39'), b.x - 18, y + 6, b.x + b.w * 0.2, y - 78, b.x + b.w * 0.8, y - 78, b.x + b.w + 18, y + 6);
      c.strokeStyle = col('#7f3627'); c.lineWidth = 2; c.globalAlpha = 0.5;
      for (var k = 1; k < 5; k++) {
        var f = k / 5;
        c.beginPath(); c.moveTo(b.x - 18 + (b.w * 0.2 + 18) * (1 - f), y + 6 - 84 * (1 - f));
        c.lineTo(b.x + b.w + 18 - (b.w * 0.2 + 18) * (1 - f), y + 6 - 84 * (1 - f)); c.stroke();
      }
      c.globalAlpha = 1;
      rect(b.x - 18, y + 4, b.w + 36, 8, blanco);
    } else {
      rect(b.x - 5, y - 14, b.w + 10, 16, sombra);
      rect(b.x - 5, y - 17, b.w + 10, 5, blanco);
      var tx = b.x + b.w * (b.flip ? 0.16 : 0.64), tq = col('#6d8391'), tq2 = col('#4d616e');
      rect(tx + 8, y - 38, 5, 24, tq2); rect(tx + 47, y - 38, 5, 24, tq2);
      redondo(tx, y - 84, 60, 48, 8, tq); rect(tx, y - 68, 60, 3, tq2); rect(tx, y - 52, 60, 3, tq2); redondo(tx + 14, y - 91, 32, 9, 4, tq2);
      var ax = b.x + b.w * (b.flip ? 0.8 : 0.2);
      rect(ax, y - 86, 2.5, 72, tq2); rect(ax - 19, y - 80, 40, 2.5, tq2); rect(ax - 13, y - 68, 28, 2.5, tq2);
    }
    if (b.pisos > 1) for (var p = 1; p < b.pisos; p++) rect(b.x, y + p * b.alto / b.pisos - 3, b.w, 6, sombra);
    b.v.forEach(function (v) {
      var vx = b.x + v.x, vy = y + v.y;
      ventana(vx, vy, v.w, v.h, prendida(v, E.h), tonoLuz(v), blanco);
      c.strokeStyle = col('#2b2f38'); c.lineWidth = 2; c.beginPath();
      if (v.balcon) {
        for (var i = 0; i <= 9; i++) { c.moveTo(vx - 18 + i * (v.w + 36) / 9, vy + v.h - 14); c.lineTo(vx - 18 + i * (v.w + 36) / 9, vy + v.h + 16); }
        c.moveTo(vx - 20, vy + v.h - 14); c.lineTo(vx + v.w + 20, vy + v.h - 14); c.stroke();
        rect(vx - 22, vy + v.h + 15, v.w + 44, 7, sombra);
      } else if (v.reja) {
        for (var j = 1; j < 6; j++) { c.moveTo(vx + j * v.w / 6, vy); c.lineTo(vx + j * v.w / 6, vy + v.h); }
        c.globalAlpha = 0.6; c.stroke(); c.globalAlpha = 1;
      }
    });
    var n = b.tipo === 'edificio' ? 3 : 2, pw = 54, px = b.x + b.w * ((b.flip ? 0 : n - 1) + 0.5) / n - pw / 2;
    rect(px - 6, SUELO - 124, pw + 12, 124, blanco);
    rect(px, SUELO - 118, pw, 118, col(b.puerta));
    redondo(px + 9, SUELO - 106, pw - 18, 32, 2, col(b.puerta, 0.14)); redondo(px + 9, SUELO - 64, pw - 18, 46, 2, col(b.puerta, 0.14));
    c.fillStyle = col('#d8b25a'); c.beginPath(); c.arc(px + pw - 9, SUELO - 58, 3.2, 0, 6.2832); c.fill();
  }

  // ---- Personas (se ven por la ventana, de la cintura para arriba) ----
  // Brazo con codo: une el hombro con el lugar donde tiene que estar la mano
  function brazo(hx, hy, mx, my, largo, codo, color, piel, pulsera, manga) {
    var dx = mx - hx, dy = my - hy, d = Math.hypot(dx, dy), max = largo * 2 - 0.4;
    if (d > max) { mx = hx + dx * max / d; my = hy + dy * max / d; dx = mx - hx; dy = my - hy; d = max; }
    var alto = Math.sqrt(Math.max(0, largo * largo - d * d / 4)) * codo;
    var ex = hx + dx / 2 - dy / d * alto, ey = hy + dy / 2 + dx / d * alto;
    var ux = (mx - ex) / largo, uy = (my - ey) / largo;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = piel; c.lineWidth = 5.6; c.beginPath(); c.moveTo(ex + ux * largo * 0.6, ey + uy * largo * 0.6); c.lineTo(mx, my); c.stroke();
    c.fillStyle = piel; c.beginPath(); c.arc(mx + ux * 1.6, my + uy * 1.6, 4.2, 0, 6.2832); c.fill();
    if (pulsera) {
      // en el recuerdo, la pulsera brilla cuando la manga deja de taparla
      if (E.z > 4) brillo(ex + ux * largo * 0.83, ey + uy * largo * 0.83, 22, [255, 60, 66], 0.8 * (1 - tramo(manga || 0, 0, 0.7)) * (0.7 + 0.3 * Math.sin(T * 5)));
      c.save(); c.translate(ex + ux * largo * 0.83, ey + uy * largo * 0.83); c.rotate(Math.atan2(uy, ux));
      redondo(-2.2, -4, 4.4, 8, 1, '#14161d'); redondo(-3.2, -3.1, 6.4, 6.2, 1.1, '#14161d'); redondo(-1.9, -1.9, 3.8, 3.8, 0.5, '#d4d9df');
      c.restore();
    }
    c.strokeStyle = color; c.lineWidth = 10.4; c.beginPath(); c.moveTo(hx, hy); c.lineTo(ex, ey); c.lineTo(ex + ux * largo * (0.56 + 0.36 * (manga || 0)), ey + uy * largo * (0.56 + 0.36 * (manga || 0))); c.stroke();
  }

  // f: x, y (cadera), giro, mira (1 derecha, -1 izquierda), mano y atras (dónde apoya cada mano), susto
  function persona(f, t, tn) {
    var m = f.mira, co = Math.cos(f.giro), se = Math.sin(f.giro), ruedo = f.entero ? 17 : 70;
    function aMundo(x, y) { return [f.x + x * m * co - y * se, f.y + x * m * se + y * co]; }
    var respira = Math.sin(tn * 1.7 + f.x) * 0.7, piel = t(f.piel), ropa = t(f.ropa), ropa2 = t(f.ropa2), pelo = t(f.pelo), pelo2 = t(f.pelo2);
    var ha = aMundo(8, -62 - respira), hd = aMundo(-8, -60 - respira);
    if (!f.sinBrazos) brazo(ha[0], ha[1], f.atras[0], f.atras[1], 27, f.codoA, ropa2, t(f.piel2), false);
    if (f.piernaA) { f.piernaA(); f.piernaB(); }

    c.save(); c.translate(f.x, f.y); c.rotate(f.giro); c.scale(m, 1);
    if (f.largo) { c.fillStyle = pelo2; c.beginPath(); c.moveTo(-12, -106); c.quadraticCurveTo(-21, -80, -15, -56); c.quadraticCurveTo(-6, -50, 1, -57); c.lineTo(2, -100); c.fill(); }
    // cuerpo: blusa y saco abierto
    c.fillStyle = t(f.blusa); c.beginPath(); c.moveTo(-9, -70 - respira); c.lineTo(9, -70 - respira); c.lineTo(16, -20); c.lineTo(16, ruedo); c.lineTo(-16, ruedo); c.fill();
    c.fillStyle = ropa; c.beginPath(); c.moveTo(-5, -71 - respira);
    c.bezierCurveTo(-17, -70, -19, -58, -18.5, -44); c.bezierCurveTo(-18, -30, -17, -22, -20, 2); c.lineTo(-20 - ruedo * 0.06, ruedo); c.lineTo(8, ruedo);
    c.lineTo(10, -56); c.lineTo(5, -71 - respira); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(8, -70 - respira); c.bezierCurveTo(14, -67, 17, -57, 18, -44); c.bezierCurveTo(19, -30, 17, -18, 19, 2); c.lineTo(19 + ruedo * 0.07, ruedo); c.lineTo(14, ruedo); c.lineTo(14, -56); c.closePath(); c.fill();
    // cuello y cabeza
    c.translate(0, -respira * 0.8); c.translate(0, -74); c.rotate(f.cabeza || 0); c.translate(0, 74);
    c.fillStyle = t(f.piel2); c.beginPath(); c.moveTo(-4.5, -84); c.lineTo(5, -84); c.lineTo(6.5, -68); c.quadraticCurveTo(1, -63, -6, -69); c.fill();
    if (f.rodete) { c.fillStyle = pelo2; c.beginPath(); c.arc(-14.5, -101, 6.8, 0, 6.2832); c.fill(); }
    c.fillStyle = pelo; c.beginPath(); c.ellipse(-1.6, -94.5, 13.6, 14.4, -0.1, 0, 6.2832); c.fill();
    c.fillStyle = piel; c.beginPath(); c.moveTo(-3, -101);
    c.bezierCurveTo(4, -106, 12.5, -103, 13.2, -95.5); c.lineTo(13.4, -92.5); c.quadraticCurveTo(17.2, -89.2, 15.6, -87.6); c.quadraticCurveTo(14.6, -86.8, 13.4, -87);
    c.quadraticCurveTo(13.4, -80.4, 7.6, -78.6); c.bezierCurveTo(0, -77.6, -5.4, -83, -5.6, -90); c.fill();
    c.fillStyle = pelo; c.beginPath(); c.moveTo(-9, -96); c.bezierCurveTo(-8, -110, 8, -112, 13.6, -100.5); c.bezierCurveTo(7, -103.5, 1, -101, -2.6, -92); c.lineTo(-6, -86); c.fill();
    c.fillStyle = t(f.piel2); c.beginPath(); c.ellipse(-3.2, -89.6, 2.3, 3.2, 0.1, 0, 6.2832); c.fill();
    c.fillStyle = css([226, 106, 88], 0.3); c.beginPath(); c.arc(6.4, -86, 2.8, 0, 6.2832); c.fill();
    var ojo = t('#2c2320'), parpado = Math.sin(tn * 0.9 + f.x * 3) > 0.992 && !f.susto;
    c.fillStyle = ojo; c.strokeStyle = ojo; c.lineWidth = 0.9; c.lineCap = 'round';
    if (parpado || f.dolor > 0.5) { c.beginPath(); c.moveTo(8.4, -92); c.lineTo(11, -92); c.stroke(); } else { c.beginPath(); c.arc(9.8, -92, 1.15 + f.susto * 0.35, 0, 6.2832); c.fill(); }
    c.strokeStyle = pelo2; c.lineWidth = 1.2; c.beginPath(); c.moveTo(7.4, -96.6 - f.susto * 1.5); c.quadraticCurveTo(9.8, -98 - f.susto * 1.6, 12, -96.8 - f.susto * 0.6); c.stroke();
    if (f.anteojos) { c.strokeStyle = t('#7c3f36'); c.lineWidth = 0.9; c.beginPath(); c.arc(9.8, -91.8, 3.7, 0, 6.2832); c.moveTo(6.1, -92); c.lineTo(-2.6, -91.6); c.stroke(); }
    if (f.dolor > 0.5 || f.triste) { c.strokeStyle = t('#a3493f'); c.lineWidth = 1.1; c.beginPath(); c.moveTo(7.8, -82); c.quadraticCurveTo(9.8, -84.4, 12, -82.2); c.stroke(); }
    else if (f.susto > 0.3) { c.fillStyle = t('#7a3530'); c.beginPath(); c.ellipse(10.2, -83, 1.5, 2.1, 0, 0, 6.2832); c.fill(); }
    else { c.strokeStyle = t('#a3493f'); c.lineWidth = 1.1; c.beginPath(); c.moveTo(7.6, -83.6); c.quadraticCurveTo(9.8, -81.8, 12, -83.8); c.stroke(); }
    c.restore();

    if (!f.sinBrazos) brazo(hd[0], hd[1], f.mano[0], f.mano[1], 27, f.codoD, ropa2, piel, f.pulsera, f.manga);
  }

  var MARTA = { piel: '#e6b494', piel2: '#d39c7c', ropa: '#3f8086', ropa2: '#336c73', blusa: '#f5e9d2', pelo: '#dfe2e6', pelo2: '#bcc2ca', rodete: 1, anteojos: 1 };
  var LAHIJA = { piel: '#e2a983', piel2: '#cb9069', ropa: '#d9853b', ropa2: '#c27230', blusa: '#f7eddb', pelo: '#5b3a2b', pelo2: '#472c21', largo: 1 };

  // ---------------------------------------------------------------- adentro de la cocina: la caída
  // Todo está en unidades del cuerpo de Marta: el piso es y = 0 y hacia arriba es negativo.
  // Cada fila es una pose: momento, cadera (x, y), giro del cuerpo, cabeza, pie de atrás (x, y, giro),
  // pie de adelante (x, y, giro), mano de adelante (x, y) y mano de atrás (x, y)
  var POSES = [
    [0, 452, -78, 0.02, 0.02, 447, -5, 0, 457, -5, 0, 468, -96, 452, -92],
    [0.07, 458, -79, 0.07, 0, 448, -5, 0.05, 466, -15, -0.2, 478, -104, 462, -94],
    [0.13, 464, -81, 0.12, 0.02, 450, -6, 0.2, 482, -28, 0, 488, -108, 470, -96],
    [0.19, 477, -96, 0.1, -0.04, 458, -14, 0.5, 484, -27, 0, 494, -122, 490, -112],
    [0.25, 484, -101, 0.02, -0.1, 479, -27, 0, 493, -27, 0, 500, -134, 506, -150],
    [0.34, 488, -103, 0.1, -0.26, 479, -29, 0.16, 493, -29, 0.16, 506, -138, 528, -196],
    [0.385, 484, -102, 0.0, -0.18, 478, -28, 0.1, 492, -28, 0.06, 514, -126, 524, -197],
    [0.43, 492, -101, 0.17, -0.1, 480, -28, 0.14, 494, -27, 0, 534, -146, 527, -196],
    [0.475, 485, -102, -0.06, 0.04, 481, -28, -0.06, 495, -27, -0.08, 518, -180, 523, -198],
    [0.51, 479, -101, -0.22, 0.16, 485, -27, -0.2, 498, -28, -0.2, 506, -190, 514, -199],
    [0.55, 470, -95, -0.46, 0.22, 493, -32, -0.5, 506, -36, -0.6, 500, -182, 508, -190],
    [0.595, 460, -83, -0.76, 0.24, 503, -42, -0.8, 514, -52, -1, 482, -164, 494, -172],
    [0.64, 451, -63, -1.06, 0.28, 508, -44, -1, 518, -64, -1.3, 462, -132, 474, -138],
    [0.675, 446, -41, -1.3, 0.3, 510, -38, -1.1, 517, -60, -1.4, 448, -104, 456, -106],
    [0.7, 443, -20, -1.5, 0.2, 508, -28, -1.2, 512, -46, -1.3, 424, -72, 440, -66],
    // el golpe contra el piso
    [0.7, 443, -20, -1.5, 0.2, 508, -28, -1.2, 512, -46, -1.3, 424, -72, 440, -66],
    [0.722, 441, -25, -1.43, 0.34, 506, -22, -1.1, 506, -30, -1.2, 408, -58, 424, -40],
    [0.755, 440, -19, -1.54, -0.1, 508, -8, -1.25, 480, -8, -0.1, 420, -30, 414, -26],
    [0.8, 440, -20, -1.5, 0.02, 509, -7, -1.3, 478, -5, 0, 424, -27, 416, -28],
    [0.85, 440, -20, -1.5, 0, 509, -7, -1.3, 478, -5, 0, 424, -28, 416, -28],
    // trata de llegar al teléfono y no puede
    [0.868, 440, -20, -1.48, 0.06, 509, -7, -1.3, 477, -5, 0, 418, -54, 416, -28],
    [0.886, 440, -20, -1.43, 0.16, 508, -7, -1.29, 476, -5, 0, 394, -74, 415, -28],
    [0.915, 440, -20, -1.36, 0.3, 508, -7, -1.28, 475, -5, 0, 350, -70, 414, -27],
    [0.94, 440, -20, -1.35, 0.32, 508, -7, -1.28, 475, -5, 0, 338, -65, 414, -27],
    [0.965, 440, -20, -1.43, 0.12, 508, -7, -1.29, 477, -5, 0, 326, -36, 415, -28],
    [0.985, 440, -20, -1.5, -0.06, 509, -7, -1.3, 479, -5, 0, 330, -8, 416, -28],
    [1, 440, -20, -1.5, 0, 509, -7, -1.3, 479, -5, 0, 329, -6, 416, -28]
  ];
  // Pasa por todas las poses con un movimiento continuo. En el golpe, el movimiento se corta de repente
  function poseEn(q) {
    var i = 0, n = POSES.length;
    while (i < n - 2 && q >= POSES[i + 1][0]) i++;
    var a = POSES[i], b = POSES[i + 1], d = b[0] - a[0], u = d ? tramo(q, a[0], b[0]) : 1, r = [];
    var p0 = i > 0 && POSES[i - 1][0] < a[0] ? POSES[i - 1] : null, p3 = i + 2 < n && POSES[i + 2][0] > b[0] ? POSES[i + 2] : null;
    var golpea = !p3 && b[0] === 0.7, sale = !p0 && a[0] === 0.7, u2 = u * u, u3 = u2 * u;
    for (var k = 1; k < a.length; k++) {
      var v = (b[k] - a[k]) / (d || 1), va = p0 ? (b[k] - p0[k]) / (b[0] - p0[0]) : sale ? v * 1.5 : 0, vb = p3 ? (p3[k] - a[k]) / (p3[0] - a[0]) : golpea ? v * 1.2 : 0;
      r[k] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * d * va + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * d * vb;
    }
    // cae un poco más a la derecha, lejos de la mesita
    var corre = 20 * suave(tramo(q, 0.5, 0.7));
    [1, 5, 8, 11, 13].forEach(function (z) { r[z] += corre; });
    return r;
  }
  // Pierna con rodilla, del mismo modo que el brazo
  function pierna(hx, hy, ax, ay, ang, tela, zapato) {
    var L = 35.4, dx = ax - hx, dy = ay - hy, d = Math.hypot(dx, dy), max = L * 2 - 0.3;
    if (d > max) { ax = hx + dx * max / d; ay = hy + dy * max / d; dx = ax - hx; dy = ay - hy; d = max; }
    var alto = Math.sqrt(Math.max(0, L * L - d * d / 4)), ex = hx + dx / 2 + dy / d * alto, ey = hy + dy / 2 - dx / d * alto;
    c.save(); c.translate(ax, ay); c.rotate(ang);
    c.fillStyle = zapato; c.beginPath(); c.moveTo(-6, -5); c.quadraticCurveTo(-8, 2, -6.5, 5); c.lineTo(15, 5); c.quadraticCurveTo(16.5, 0.5, 9, -1); c.quadraticCurveTo(5, -2, 4, -6); c.closePath(); c.fill();
    c.restore();
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = tela;
    c.lineWidth = 12; c.beginPath(); c.moveTo(ex, ey); c.lineTo(ax + (ex - ax) * 0.1, ay + (ey - ay) * 0.1); c.stroke();
    c.lineWidth = 16.5; c.beginPath(); c.moveTo(hx, hy); c.lineTo(ex, ey); c.stroke();
  }

  var ESC = 3.2, PISO = 944, lugarMuneca = [0, 0];
  function cocina(tn, q, alfa) {
    if (alfa <= 0.002) return;
    var p = poseEn(q), calor = [255, 199, 104];
    function t(hex) { return css(mezcla(rgb(hex), calor, 0.1)); }
    function ux(x) { return x * ESC; }
    var cae = suave(tramo(q, 0.5, 0.7)), fin = suave(tramo(q, 0.74, 1)), pasado = q > 0.7 ? (q - 0.7) : -1;
    var sacude = pasado >= 0 ? Math.exp(-pasado * 34) : 0, golpe = tramo(q, 0.7, 1);
    // la cámara se acerca con la duda, se inclina al caer, tiembla con el golpe y termina cerca de Marta
    var zoom = 1 + 0.05 * suave(tramo(q, 0.25, 0.5)) + 0.07 * cae + 0.1 * fin, fx = 1500 - 190 * cae - 90 * fin, fy = 560 + 240 * cae + 60 * fin;
    var rol = -0.04 * suave(tramo(q, 0.4, 0.69)) * (1 - tramo(q, 0.7, 0.735));
    c.save(); c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = alfa;
    c.beginPath(); c.rect(0, 0, corte(), H); c.clip();
    c.translate(-870 * E.div, 0);
    c.translate(fx + 20 * sacude * Math.sin(q * 1300), fy + 26 * sacude * Math.cos(q * 1700)); c.rotate(rol); c.scale(zoom, zoom); c.translate(-fx, -fy);

    // pared
    var g = c.createRadialGradient(1150, 330, 60, 1150, 400, 1250);
    g.addColorStop(0, '#fff0c4'); g.addColorStop(0.45, '#f3cd8c'); g.addColorStop(1, '#b97a4c');
    rect(-200, -200, 2500, 1100, g);
    c.fillStyle = 'rgba(160,92,48,.07)'; for (var k = -3; k < 36; k++) c.fillRect(k * 64, -200, 26, 1100);
    // piso de madera y zócalo
    g = c.createLinearGradient(0, 858, 0, 1120); g.addColorStop(0, '#8e5837'); g.addColorStop(1, '#b97848');
    rect(-200, 858, 2500, 420, g);
    c.strokeStyle = 'rgba(70,38,24,.35)'; c.lineWidth = 2.4; c.beginPath();
    for (k = -14; k < 30; k++) { c.moveTo(1150 + (k * 130 - 1040) * 0.62, 858); c.lineTo(1150 + (k * 130 - 1040) * 1.16, 1240); }
    [900, 958, 1040].forEach(function (y) { c.moveTo(-200, y); c.lineTo(2300, y); });
    c.stroke();
    rect(-200, 826, 2500, 34, t('#fff3dc')); rect(-200, 856, 2500, 6, 'rgba(70,38,24,.4)');
    // ventana que da a la calle
    redondo(96, 330, 356, 300, 8, t('#fff3dc')); g = c.createLinearGradient(0, 344, 0, 616); g.addColorStop(0, '#3c3a7c'); g.addColorStop(0.6, '#8b5590'); g.addColorStop(1, '#e48a6c');
    rect(112, 346, 324, 268, g); [[112, 70, 90], [196, 54, 130], [258, 84, 76], [352, 84, 112]].forEach(function (e) { rect(e[0], 614 - e[2], e[1], e[2], '#3b2f62'); });
    rect(268, 346, 12, 268, t('#fff3dc')); redondo(80, 626, 388, 18, 5, t('#fff3dc'));
    // alfombra
    c.fillStyle = '#8f3f3a'; c.beginPath(); c.ellipse(1330, 968, 470, 54, 0, 0, 6.2832); c.fill();
    c.strokeStyle = '#e9c79a'; c.lineWidth = 5; c.beginPath(); c.ellipse(1330, 968, 436, 45, 0, 0, 6.2832); c.stroke();
    c.lineWidth = 2; c.beginPath(); c.ellipse(1330, 968, 400, 37, 0, 0, 6.2832); c.stroke();

    // el retrato de Marta con su hija: queda torcido con el golpe
    c.save(); c.translate(1250, 352); c.rotate(0.13 * suave(tramo(q, 0.7, 0.74)) + 0.1 * Math.sin(golpe * 26) * Math.pow(1 - golpe, 4) * (q > 0.7 ? 1 : 0)); c.translate(0, 12);
    redondo(-92, -10, 184, 148, 6, t('#6b4128')); rect(-80, 2, 160, 124, t('#bcd3c4'));
    c.beginPath(); c.rect(-80, 2, 160, 124); c.save(); c.clip();
    c.fillStyle = t('#3f8086'); c.beginPath(); c.ellipse(-30, 134, 44, 48, 0, 0, 6.2832); c.fill(); c.fillStyle = t('#d9853b'); c.beginPath(); c.ellipse(36, 134, 44, 52, 0, 0, 6.2832); c.fill();
    c.fillStyle = t('#5b3a2b'); c.beginPath(); c.ellipse(34, 62, 27, 32, 0, 0, 6.2832); c.fill(); rect(8, 62, 14, 40, t('#5b3a2b'));
    c.fillStyle = t('#dfe2e6'); c.beginPath(); c.arc(-30, 64, 26, 0, 6.2832); c.arc(-52, 46, 11, 0, 6.2832); c.fill();
    c.fillStyle = t('#e6b494'); c.beginPath(); c.ellipse(-28, 72, 19, 21, 0, 0, 6.2832); c.fill(); c.fillStyle = t('#e2a983'); c.beginPath(); c.ellipse(34, 68, 19, 22, 0, 0, 6.2832); c.fill();
    c.strokeStyle = t('#a3493f'); c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.arc(-28, 76, 8, 0.4, 2.74); c.stroke(); c.beginPath(); c.arc(34, 73, 8, 0.4, 2.74); c.stroke();
    c.restore(); c.restore();

    // lámpara: se hamaca con el golpe y mueve la luz
    var hamaca = q > 0.7 ? Math.sin(golpe * 21) * 0.3 * Math.pow(1 - golpe, 1.4) : 0;
    c.save(); c.translate(1010, -60); c.rotate(hamaca);
    brillo(0, 320, 520, [255, 226, 150], 0.4);
    rect(-2, 0, 4, 250, t('#3a2a20')); poli(t('#c2503f'), -24, 246, 24, 246, 86, 316, -86, 316);
    c.fillStyle = '#fffbe6'; c.beginPath(); c.arc(0, 318, 19, 0, Math.PI); c.fill();
    c.restore();

    // estante con la maceta que Marta quiere bajar
    rect(1640, 338, 270, 13, t('#6b4128')); poli(t('#54301d'), 1668, 351, 1682, 351, 1668, 392); poli(t('#54301d'), 1856, 351, 1870, 351, 1870, 392);
    redondo(1790, 284, 40, 54, 8, t('#7fb1a2')); rect(1787, 278, 46, 12, t('#5d8a78'));
    [[1842, 70, '#d5604f'], [1860, 60, '#e2b464'], [1878, 74, '#506a9c']].forEach(function (b) { rect(b[0], 338 - b[1], 16, b[1], t(b[2])); });

    // desde acá, en unidades de Marta
    c.translate(0, PISO); c.scale(ESC, ESC);

    // mesita con el teléfono y el mate: quedan fuera de su alcance
    c.save(); c.translate(-12, 0);
    c.fillStyle = 'rgba(50,24,16,.28)'; c.beginPath(); c.ellipse(304, 3, 38, 6, 0, 0, 6.2832); c.fill();
    c.strokeStyle = t('#54301d'); c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(280, -70); c.lineTo(277, 0); c.moveTo(328, -70); c.lineTo(331, 0); c.stroke();
    redondo(270, -76, 68, 7, 2, t('#7b4a2c')); rect(276, -69, 56, 12, t('#693d24'));
    var brinco = q > 0.7 ? -3.4 * Math.sin(Math.PI * tramo(q, 0.702, 0.735)) : 0;
    c.save(); c.translate(321, -76 + brinco);
    poli(t('#a92f30'), -15, 0, 15, 0, 11, -12, -11, -12); c.fillStyle = t('#f5e9d2'); c.beginPath(); c.arc(0, -6, 4.2, 0, 6.2832); c.fill();
    c.strokeStyle = t('#8b2427'); c.lineWidth = 4.4; c.beginPath(); c.moveTo(-14, -14); c.quadraticCurveTo(0, -19, 14, -14); c.stroke();
    c.lineWidth = 6.5; c.beginPath(); c.moveTo(-14, -13.4); c.lineTo(-13.6, -12); c.moveTo(14, -13.4); c.lineTo(13.6, -12); c.stroke();
    c.restore();
    c.save(); c.translate(288, -76 + brinco); c.rotate(-suave(tramo(q, 0.76, 0.8)) * 1.5);
    redondo(-6, -13, 12, 13, 5, t('#6b3f24')); rect(-6, -14, 12, 3, t('#c3cad0')); c.strokeStyle = t('#c3cad0'); c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -12); c.lineTo(6, -24); c.stroke();
    c.restore(); c.restore();

    // sombra de Marta en el piso: se achica cuando está arriba del banquito
    var altura = Math.max(0, -p[2] - 20) / 85, largo = suave(tramo(q, 0.6, 0.7));
    c.fillStyle = 'rgba(40,16,14,' + (0.2 + 0.2 * (1 - altura)).toFixed(3) + ')';
    c.beginPath(); c.ellipse(p[1] - 22 * largo, 4, 26 + 62 * largo, 5 + 2 * largo, 0, 0, 6.2832); c.fill();

    // banquito: se mueve con la duda y sale despedido cuando resbala
    var duda = q > 0.36 && q < 0.5 ? Math.sin((q - 0.36) / 0.14 * Math.PI * 3) * 0.06 : 0, sb = tramo(q, 0.5, 0.67), rebote = Math.sin(Math.PI * tramo(q, 0.67, 0.72)) * 3;
    c.save(); c.translate(487 + 82 * sb * (2 - sb) + (duda > 0 ? 17 : -17) * (duda ? 1 : 0), 0); c.rotate(duda); c.translate((duda > 0 ? -17 : 17) * (duda ? 1 : 0), 0);
    c.translate(0, -11 * Math.sin(Math.PI * sb) - 8 * sb - rebote); c.translate(0, -11 * (1 - sb)); c.rotate(1.57 * sb); c.translate(0, 11);
    c.strokeStyle = t('#54301d'); c.lineWidth = 4.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(-15, -20); c.lineTo(-19, -1.5); c.moveTo(15, -20); c.lineTo(19, -1.5); c.moveTo(-17, -9); c.lineTo(17, -9); c.stroke();
    redondo(-22, -23, 44, 5.5, 2, t('#8a5230')); c.restore();

    // la maceta: la arrastra con la mano, cae y se rompe
    var tira = suave(tramo(q, 0.37, 0.53)), mc = tramo(q, 0.53, 0.725), roto = tramo(q, 0.725, 0.86);
    if (!roto) {
      c.save(); c.translate(533 - 15 * tira + 30 * mc, -189 + 187 * mc * mc); c.rotate(-0.28 * tira - 1.9 * mc);
      c.fillStyle = t('#4f8a5b'); [[-7, -19, -0.5], [0, -25, 0], [7, -19, 0.5]].forEach(function (z) { c.beginPath(); c.ellipse(z[0], z[1], 4.4, 9.5, z[2], 0, 6.2832); c.fill(); });
      poli(t('#c9774f'), -8.5, -14, 8.5, -14, 6, 0, -6, 0); rect(-10, -16.5, 20, 4.5, t('#b5653f')); c.restore();
    } else {
      var ro = 1 - Math.pow(1 - roto, 3);
      c.fillStyle = t('#4b2e20'); c.beginPath(); c.ellipse(549, 1, 8 + 15 * ro, 2 + 2.4 * ro, 0, 0, 6.2832); c.fill();
      c.save(); c.translate(551 + 5 * ro, -3); c.rotate(-1.35); c.fillStyle = t('#4f8a5b'); [[-6, -10, -0.6], [0, -15, 0], [6, -10, 0.6]].forEach(function (z) { c.beginPath(); c.ellipse(z[0], z[1], 4, 9, z[2], 0, 6.2832); c.fill(); }); c.restore();
      [[-34, 13, 1], [-21, 20, 2.4], [-9, 26, 4], [10, 24, 0.6], [23, 17, 3], [36, 10, 5]].forEach(function (z, n) {
        c.save(); c.translate(549 + z[0] * ro, -1 - z[1] * Math.sin(Math.PI * Math.min(1, roto * 1.25))); c.rotate(z[2] + (n % 2 ? 7 : -7) * ro);
        poli(t(n % 2 ? '#c9774f' : '#b5653f'), -4, 2.4, 4.4, 2, 2.4, -3.6, -2.6, -2.8); c.restore();
      });
    }
    // el polvo que levanta el golpe
    if (pasado >= 0 && golpe < 0.5) for (k = 0; k < 9; k++) {
      var po = golpe / 0.5, lado = k % 2 ? 1 : -1;
      brillo(425 + lado * (22 + k * 5 + 46 * Math.sqrt(po)), -4 - (k % 3) * 5 - 15 * po, 10 + 22 * Math.sqrt(po), [255, 236, 200], 0.5 * Math.pow(1 - po, 2));
    }

    // Marta
    var susto = q < 0.8 ? tramo(q, 0.37, 0.42) : 0;
    var vive = Math.sin(tn * 1.6) * 0.7 * (q > 0.99 ? 1 : 0), f = Object.assign({}, MARTA, {
      x: p[1], y: p[2], mira: 1, giro: p[3], cabeza: p[4] + (q > 0.99 ? Math.sin(tn * 0.7) * 0.03 : 0), susto: susto, dolor: q > 0.7 && q < 0.845 ? 1 : 0, triste: q >= 0.845 ? 1 : 0,
      codoA: 1, codoD: 1, entero: 1, pulsera: E.pul > 0.5, manga: E.manga, mano: [p[11] + vive, p[12] - Math.max(0, vive) * 0.6], atras: [p[13], p[14]], anteojos: q < 0.7
    });
    var co = Math.cos(p[3]), se = Math.sin(p[3]);
    function cadera(x, y) { return [p[1] + x * co - y * se, p[2] + x * se + y * co]; }
    var ca = cadera(-4, 4), cb = cadera(4, 4);
    f.piernaA = function () { pierna(ca[0], ca[1], p[5], p[6], p[7], t('#3d3a5c'), t('#33231f')); };
    f.piernaB = function () { pierna(cb[0], cb[1], p[8], p[9], p[10], t('#4b4770'), t('#4a3029')); };
    persona(f, t, tn);

    // los anteojos se le caen con el golpe
    if (q >= 0.7) {
      var an = tramo(q, 0.7, 0.79), xa = 356 - 2 * an, ya = -38 + 36 * an * an - 16 * Math.sin(Math.PI * an);
      c.save(); c.translate(xa - 16 * an, ya); c.rotate(-1.5 - 4.9 * an); c.strokeStyle = t('#7c3f36'); c.lineWidth = 1.1; c.lineCap = 'round';
      c.beginPath(); c.arc(-4.4, 0, 3.7, 0, 6.2832); c.moveTo(8.1, 0); c.arc(4.4, 0, 3.7, 0, 6.2832); c.moveTo(-0.7, 0); c.lineTo(0.7, 0); c.moveTo(8.1, 0); c.lineTo(12, -3); c.stroke(); c.restore();
    }

    // la pulsera avisa: la luz roja sale de abajo de la manga
    var mz = c.getTransform(), mx = f.mano[0] + 7, my = f.mano[1] - 2;
    lugarMuneca = [(mz.a * mx + mz.c * my + mz.e) / K, (mz.b * mx + mz.d * my + mz.f) / K];
    var al = tramo(q, 0.985, 1) * E.pul * E.arco;
    if (al > 0.01) {
      c.globalAlpha = alfa;
      brillo(mx, my, 52, [255, 70, 76], 0.8 * al * (0.75 + 0.25 * Math.sin(tn * 6)));
      for (k = 0; k < 3; k++) { var fr = (tn * 0.6 + k / 3) % 1; c.strokeStyle = css([240, 58, 64], (1 - fr) * 0.9 * al); c.lineWidth = 1.5; c.beginPath(); c.arc(mx, my, 5 + fr * 34, 0, 6.2832); c.stroke(); }
    }

    // el ambiente se oscurece y se enfría después del golpe. La luz titila dos veces
    c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = alfa;
    c.globalCompositeOperation = 'multiply'; rect(0, 0, W, H, css([118, 122, 186], 0.5 * suave(tramo(q, 0.72, 0.9)))); c.globalCompositeOperation = 'source-over';
    var titila = (q > 0.703 && q < 0.715) || (q > 0.73 && q < 0.738) ? 0.5 : 0, ox = 1180 - 870 * E.div;
    if (titila) rect(0, 0, W, H, css([10, 8, 26], titila));
    g = c.createRadialGradient(ox + 40, 700, 300, ox + 40, 700, 1250);
    g.addColorStop(0, css([12, 8, 30], 0)); g.addColorStop(1, css([12, 8, 30], 0.42 + 0.42 * suave(tramo(q, 0.42, 0.8))));
    rect(0, 0, W, H, g);
    c.restore();
  }

  // ---- El interior de la casa de Marta: se ve por la ventana ----
  function interior(tn) {
    var x = VENT.x, y = VENT.y, w = VENT.w, h = VENT.h, l = E.luz;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    var apag = mezcla([128, 150, 156], [13, 20, 48], P.osc), pren = mezcla([233, 206, 150], [255, 199, 104], P.osc);
    function t(hex) { return css(mezcla(mezcla(rgb(hex), apag, 0.72), mezcla(rgb(hex), pren, 0.1), l)); }
    var g = c.createRadialGradient(x + 78, y + 46, 8, x + 78, y + 46, w * 0.85);
    g.addColorStop(0, css(mezcla(apag, mezcla(pren, [255, 246, 214], 0.65), l))); g.addColorStop(1, css(mezcla(apag, mezcla(pren, [150, 84, 40], 0.28), l)));
    rect(x, y, w, h, g);
    // cuadro y estante
    rect(x + 100, y + 38, 34, 28, t('#6b4128')); rect(x + 104, y + 42, 26, 20, t('#9fc0b4')); poli(t('#5d8a78'), x + 104, y + 62, x + 113, y + 49, x + 120, y + 57, x + 124, y + 53, x + 130, y + 62);
    rect(x + 178, y + 58, 50, 4, t('#6b4128'));

    // Lo que cambia con la caída. Con la hija en casa, todo vuelve a su lugar.
    if (E.dos < 1) { c.globalAlpha = 1 - E.dos; escena(E.cae, 0); }
    if (E.dos > 0) { c.globalAlpha = E.dos; escena(0, E.dos); }
    c.globalAlpha = 1;

    function escena(q, dos) {
      var estira = suave(tramo(q, 0.03, 0.34)), duda = tramo(q, 0.34, 0.5), f = tramo(q, 0.5, 0.8), ff = f * f;
      var tambalea = duda < 1 ? Math.sin(duda * Math.PI * 3) * (1 - duda * 0.4) : 0;
      var golpe = tramo(q, 0.68, 1), hamaca = Math.sin(golpe * 19) * 0.24 * (1 - golpe);
      var alfa = c.globalAlpha;

      // maceta del estante: Marta llega a tocarla y se cae con ella
      var mc = tramo(q, 0.5, 0.74), px = x + 197, py = y + 58;
      c.save(); c.translate(px + mc * 8, py + mc * mc * 150); c.rotate(mc * 1.4 + tambalea * 0.07);
      c.fillStyle = t('#4f8a5b');
      [[-7, -19, -0.5], [0, -25, 0], [7, -19, 0.5]].forEach(function (k) { c.beginPath(); c.ellipse(k[0], k[1], 4.4, 9.5, k[2], 0, 6.2832); c.fill(); });
      poli(t('#c9774f'), -8, -14, 8, -14, 6, 0, -6, 0); rect(-9, -16, 18, 4, t('#b5653f'));
      c.restore();

      // lámpara: se hamaca con el golpe
      var lx = x + 74;
      c.save(); c.translate(lx, y - 4); c.rotate(hamaca);
      rect(-0.8, 0, 1.6, 36, t('#3a2a20')); poli(t('#c2503f'), -7, 34, 7, 34, 22, 53, -22, 53);
      c.fillStyle = css(mezcla([170, 176, 180], [255, 250, 226], l)); c.beginPath(); c.arc(0, 54, 5.5, 0, Math.PI); c.fill();
      c.restore();

      // silla
      var sx = x + 119, sy = y + 212, gs = 0;
      c.save(); c.translate(sx, sy); c.rotate(gs);
      c.strokeStyle = t('#6a3d25'); c.lineWidth = 4.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-13, 0); c.lineTo(-13, -100); c.moveTo(13, 0); c.lineTo(13, -100); c.stroke();
      c.lineWidth = 6; c.beginPath(); c.moveTo(-13, -97); c.lineTo(13, -97); c.stroke();
      c.lineWidth = 4; c.beginPath(); c.moveTo(-13, -83); c.lineTo(13, -83); c.moveTo(-13, -70); c.lineTo(13, -70); c.stroke();
      c.restore();

      // Marta
      var cx = x + 161 - dos * 13, cy = y + 172;
      if (f < 1 && l > 0.02) {
        // una mano queda adelante del cuerpo; la otra sube hasta la maceta y, al resbalar, busca de dónde agarrarse
        var ax = cx + 16, ay = cy - 34 + Math.sin(tn * 1.7) * 0.6;
        var alcance = [ax + (px - 5 - ax) * estira + Math.sin(estira * Math.PI) * 14 + tambalea * 3 + ff * 34, ay + (py - 5 - ay) * estira - duda * 4 + ff * 120];
        var figura = Object.assign({}, MARTA, {
          x: cx + estira * 6 + tambalea * 3.4 + ff * 20, y: cy - estira * 6 + ff * 172, mira: 1,
          giro: estira * 0.07 + tambalea * 0.075 + f * 0.62, cabeza: -estira * 0.2 + f * 0.12 + Math.sin(tn * 0.55) * 0.025 * (1 - estira),
          susto: tramo(q, 0.36, 0.42), codoA: 1, codoD: 1, pulsera: E.pul > 0.5, manga: E.manga, atras: alcance,
          mano: [cx + 17, cy - 27 + Math.sin(tn * 1.7) * 0.5]
        });
        c.globalAlpha = alfa * tramo(l, 0.05, 0.6);
        if (dos) {
          // la hija, con un brazo sobre el hombro de Marta
          var hx = x + 190 + (1 - dos) * 30, hy = cy - 7;
          figura.mano = [hx - 22, cy - 30]; figura.codoD = 1; figura.atras = [cx + 12, cy - 20]; figura.cabeza = -0.05;
          persona(Object.assign({}, LAHIJA, { x: hx, y: hy, mira: -1, giro: -0.03, cabeza: 0.1, susto: 0, codoA: -1, codoD: -1, mano: [hx - 22, cy - 28], atras: [cx - 12, cy - 56] }), t, tn + 1);
        }
        persona(figura, t, tn);
        if (dos) { c.fillStyle = t(LAHIJA.piel); c.beginPath(); c.ellipse(cx - 7, cy - 60, 5, 3.6, 0.3, 0, 6.2832); c.fill(); }
        c.globalAlpha = alfa;
      }

      // mesa con mantel, pava y mate (adelante de la silla)
      var my = y + 116, salto = golpe > 0 && golpe < 0.25 ? -Math.sin(golpe / 0.25 * Math.PI) * 2 : 0;
      redondo(lx - 47, my + salto, 94, 6, 2, t('#7b4a2c')); poli(t('#f3e9d2'), lx - 41, my + salto, lx + 41, my + salto, lx + 44, y + h, lx - 44, y + h);
      c.strokeStyle = t('#d56a58'); c.lineWidth = 1.8; c.beginPath(); c.moveTo(lx - 43, my + 24); c.lineTo(lx + 43, my + 24); c.stroke();
      c.save(); c.translate(0, salto);
      poli(t('#8f9aa3'), lx - 26, my, lx - 2, my, lx - 6, my - 18, lx - 22, my - 18); rect(lx - 16, my - 22, 4, 5, t('#3a2a20'));
      c.strokeStyle = t('#3a2a20'); c.lineWidth = 2.2; c.beginPath(); c.arc(lx - 14, my - 18, 10, Math.PI, 0); c.stroke();
      c.strokeStyle = t('#8f9aa3'); c.lineWidth = 3; c.beginPath(); c.moveTo(lx - 4, my - 6); c.lineTo(lx + 5, my - 16); c.stroke();
      c.translate(lx + 24, my); c.rotate(suave(tramo(q, 0.7, 0.8)) * 1.45);   // el mate se vuelca con el golpe
      redondo(-6, -13, 12, 13, 5, t('#6b3f24')); rect(-6, -14, 12, 3, t('#c3cad0'));
      c.strokeStyle = t('#c3cad0'); c.lineWidth = 1.7; c.beginPath(); c.moveTo(0, -12); c.lineTo(6, -24); c.stroke();
      c.restore();
    }

    // La pulsera avisa: ondas rojas desde donde quedó Marta
    var al = tramo(E.cae, 0.9, 1) * E.pul * E.arco * (1 - E.dos);
    if (al > 0.01) {
      brillo(x + 176, y + h + 4, 90, [255, 84, 88], 0.75 * al * (0.75 + 0.25 * Math.sin(tn * 6)));
      for (var k = 0; k < 3; k++) {
        var fr = (tn * 0.6 + k / 3) % 1;
        c.strokeStyle = css([240, 58, 64], (1 - fr) * 0.9 * al); c.lineWidth = 3; c.beginPath(); c.arc(x + 176, y + h + 4, 10 + fr * 74, 0, 6.2832); c.stroke();
      }
    }

    // cortinas
    var cor = css(mezcla(mezcla([240, 232, 214], apag, 0.6), [255, 236, 190], l), 0.96), pli = css(mezcla(mezcla([205, 194, 172], apag, 0.6), [232, 190, 118], l), 0.8);
    [0, 1].forEach(function (d) {
      c.save(); if (d) { c.translate(2 * x + w, 0); c.scale(-1, 1); }
      c.fillStyle = cor; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 27, y); c.quadraticCurveTo(x + 24, y + 76, x + 8, y + 100); c.quadraticCurveTo(x + 14, y + 128, x + 15, y + h); c.lineTo(x, y + h); c.fill();
      c.strokeStyle = pli; c.lineWidth = 1.3;
      [8, 16].forEach(function (k) { c.beginPath(); c.moveTo(x + k, y); c.quadraticCurveTo(x + k, y + 74, x + k * 0.4, y + 100); c.stroke(); });
      c.restore();
    });
    // reflejo del cielo en el vidrio, solo de día
    poli('rgba(255,255,255,' + (0.15 * (1 - P.osc)) + ')', x + 92, y, x + 130, y, x + 72, y + h, x + 34, y + h);
    c.restore();
  }

  function casaMarta(t) {
    var x = CASA.x, w = CASA.w, y = SUELO - CASA.alto, blanco = col('#fff7e6', 0.02);
    // pasto y cerco de atrás
    rect(x - 108, SUELO - 70, w + 226, 70, col('#7f9c6c'));
    // paredes
    rect(x, y, w, CASA.alto, col('#f2e4c8'));
    rect(x, SUELO - 36, w, 36, col('#b88a68'));
    c.save(); c.beginPath(); c.rect(x, SUELO - 36, w, 36); c.clip();
    c.globalAlpha = 0.35; c.strokeStyle = col('#8d6448'); c.lineWidth = 1.2; c.beginPath();
    for (var r = 0; r < 3; r++) for (var k = 0; k < 17; k++) c.rect(x + k * 30 - (r % 2) * 15, SUELO - 36 + r * 12, 30, 12);
    c.stroke(); c.restore();
    // chimenea y techo de tejas
    rect(x + 366, y - 128, 40, 84, col('#b88a68')); rect(x + 360, y - 134, 52, 10, col('#8d6448'));
    var cx = x + w / 2, cima = y - 122;
    poli(col('#b5523a'), x - 34, y + 8, cx - 120, cima, cx + 120, cima, x + w + 34, y + 8);
    c.strokeStyle = col('#8a3a28'); c.lineWidth = 1.8; c.globalAlpha = 0.55;
    for (var f = 1; f < 8; f++) {
      var a = f / 8, xi = cx - 120 + (x - 34 - cx + 120) * a, xd = cx + 120 + (x + w + 34 - cx - 120) * a, yy = cima + (y + 8 - cima) * a;
      c.beginPath(); c.moveTo(xi, yy);
      for (var s = 0; s < 30; s++) { var x0 = xi + (xd - xi) * s / 30, dx = (xd - xi) / 30; c.quadraticCurveTo(x0 + dx / 2, yy + 6, x0 + dx, yy); }
      c.stroke();
    }
    c.globalAlpha = 1;
    redondo(cx - 126, cima - 6, 252, 12, 5, col('#8a3a28'));
    rect(x - 34, y + 6, w + 68, 11, blanco); rect(x, y + 17, w, 10, col('#f2e4c8', 0.16));
    // ventana
    redondo(VENT.x - 10, VENT.y - 10, VENT.w + 20, VENT.h + 20, 4, blanco);
    interior(t);
    rect(VENT.x, VENT.y + 22, VENT.w, 3.6, blanco); [0.25, 0.5, 0.75].forEach(function (k) { rect(VENT.x + VENT.w * k - 1.4, VENT.y, 2.8, 23, blanco); });
    redondo(VENT.x - 20, VENT.y + VENT.h + 8, VENT.w + 40, 10, 3, blanco);
    [-1, 1].forEach(function (d) {
      var px = d < 0 ? VENT.x - 60 : VENT.x + VENT.w + 14;
      redondo(px, VENT.y - 8, 46, VENT.h + 16, 3, col('#3f7468'));
      c.strokeStyle = col('#2b5349'); c.lineWidth = 2; c.beginPath();
      for (var q = 0; q < 15; q++) { c.moveTo(px + 6, VENT.y + 4 + q * 10); c.lineTo(px + 40, VENT.y + 4 + q * 10); }
      c.stroke();
    });
    // macetero con flores
    redondo(VENT.x + 22, VENT.y + VENT.h + 19, VENT.w - 44, 18, 3, col('#a85a3c'));
    for (var m = 0; m < 17; m++) {
      var fx = VENT.x + 30 + m * 11.1, fy = VENT.y + VENT.h + 16 - (m % 3) * 3;
      c.fillStyle = col('#4f8055'); c.beginPath(); c.arc(fx, fy + 3, 7, 0, 6.2832); c.fill();
      if (m % 2) { c.fillStyle = col(m % 4 === 1 ? '#e2574c' : '#f4c65a'); c.beginPath(); c.arc(fx, fy - 3, 4, 0, 6.2832); c.fill(); }
    }
    // puerta, número y farol
    var px2 = x + 382, py = SUELO - 162;
    rect(px2 - 9, py - 9, 88, 171, blanco); rect(px2, py, 70, 162, col('#2f6b60'));
    redondo(px2 + 12, py + 14, 46, 48, 3, col('#2f6b60', 0.16)); redondo(px2 + 12, py + 76, 46, 70, 3, col('#2f6b60', 0.16));
    c.fillStyle = col('#e0b95f'); c.beginPath(); c.arc(px2 + 60, py + 84, 4, 0, 6.2832); c.fill();
    redondo(px2 - 4, SUELO - 8, 78, 8, 2, col('#8d6448'));
    // luz que sale por la ventana
    var fu = E.luz * P.osc;
    brillo(VENT.x + VENT.w / 2, VENT.y + VENT.h / 2, 470, [255, 190, 92], 0.5 * fu);
    if (fu > 0.02) {
      var g = c.createLinearGradient(0, SUELO - 30, 0, SUELO + 120);
      g.addColorStop(0, css([255, 200, 108], 0.42 * fu)); g.addColorStop(1, css([255, 200, 108], 0));
      c.save(); c.globalCompositeOperation = 'screen';
      poli(g, VENT.x - 6, SUELO - 30, VENT.x + VENT.w + 6, SUELO - 30, VENT.x + VENT.w + 110, SUELO + 120, VENT.x - 110, SUELO + 120);
      c.restore();
    }
    arbol(x - 66, SUELO, 1.12, '#5f8a58');
    arbusto(x + 20, SUELO, 0.8); arbusto(x + 336, SUELO, 0.66); arbusto(x + w + 62, SUELO, 1.05);
  }

  function arbol(x, y, s, color) {
    c.save(); c.translate(x, y); c.rotate(Math.sin(T * 1.1 + x) * 0.011); c.scale(s, s);
    poli(col('#6a4a35'), -8, 0, -5, -150, 5, -150, 9, 0);
    c.strokeStyle = col('#6a4a35'); c.lineWidth = 5; c.beginPath(); c.moveTo(0, -110); c.lineTo(-26, -158); c.moveTo(1, -124); c.lineTo(26, -168); c.stroke();
    [[0, -214, 60, 0], [-42, -182, 44, 0.06], [42, -188, 46, 0.08], [0, -170, 50, 0.1]].forEach(function (k) { c.fillStyle = col(color, k[3]); c.beginPath(); c.arc(k[0], k[1], k[2], 0, 6.2832); c.fill(); });
    [[-20, -236, 20], [16, -226, 15], [-48, -194, 14]].forEach(function (k) { c.fillStyle = col('#8fb57c', 0.02); c.globalAlpha = 0.5; c.beginPath(); c.arc(k[0], k[1], k[2], 0, 6.2832); c.fill(); c.globalAlpha = 1; });
    c.restore();
  }
  function arbusto(x, y, s) {
    [[-20, -12, 18, 0.06], [20, -12, 19, 0.08], [0, -20, 25, 0]].forEach(function (k) { c.fillStyle = col('#56845a', k[3]); c.beginPath(); c.arc(x + k[0] * s, y + k[1] * s, k[2] * s, 0, 6.2832); c.fill(); });
  }

  function casaHija(t) {
    var x = HIJA.x, w = HIJA.w, alto = HIJA.pisos * HIJA.altoPiso + 46, y = SUELO - alto, blanco = col('#f7f0e4', 0.03);
    rect(x, y, w, alto, col('#c98263')); rect(x + w * 0.46, y, w * 0.08, alto, col('#b06c50'));
    rect(x - 8, y - 14, w + 16, 18, col('#8f5440')); rect(x - 8, y - 18, w + 16, 6, blanco);
    rect(x + 36, y - 74, 90, 58, col('#8f5440')); redondo(x + 208, y - 86, 66, 54, 8, col('#6d8391')); rect(x + 216, y - 34, 5, 18, col('#4d616e')); rect(x + 261, y - 34, 5, 18, col('#4d616e'));
    edificioHija.forEach(function (v) {
      var l = v.hija ? tramo(E.senal, 0.93, 1) : prendida(v, E.h);
      ventana(v.x, v.y, v.w, v.h, l, v.hija ? [255, 205, 108] : tonoLuz(v), blanco);
      rect(v.x - 24, v.y + v.h + 14, v.w + 48, 8, col('#8f5440'));
      c.strokeStyle = col('#2b2f38'); c.lineWidth = 2; c.beginPath();
      for (var i = 0; i <= 11; i++) { c.moveTo(v.x - 22 + i * (v.w + 44) / 11, v.y + v.h - 14); c.lineTo(v.x - 22 + i * (v.w + 44) / 11, v.y + v.h + 14); }
      c.moveTo(v.x - 24, v.y + v.h - 14); c.lineTo(v.x + v.w + 24, v.y + v.h - 14); c.stroke();
    });
    redondo(x + 196, SUELO - 104, 96, 104, 3, blanco); rect(x + 203, SUELO - 97, 82, 97, col('#39475a')); rect(x + 242.5, SUELO - 97, 3, 97, blanco);
    var lh = tramo(E.senal, 0.93, 1);
    if (lh > 0) brillo(VHIJA.x + VHIJA.w / 2, VHIJA.y + VHIJA.h / 2, 330, [255, 200, 100], 0.55 * lh * P.osc);
  }

  function farol(x, on) {
    var m = col('#2c3342');
    rect(x - 3.5, SUELO - 262, 7, 296, m); rect(x - 10, SUELO + 18, 20, 18, m);
    c.strokeStyle = m; c.lineWidth = 6; c.beginPath(); c.moveTo(x, SUELO - 258); c.quadraticCurveTo(x, SUELO - 292, x + 42, SUELO - 292); c.stroke();
    redondo(x + 30, SUELO - 297, 46, 11, 5, m);
    redondo(x + 37, SUELO - 288, 32, 5, 2, css(mezcla([170, 180, 190], [226, 238, 255], on)));
    if (on > 0.01) {
      brillo(x + 53, SUELO - 284, 190, [176, 204, 255], 0.42 * on);
      var g = c.createLinearGradient(0, SUELO - 284, 0, SUELO + 40);
      g.addColorStop(0, css([186, 210, 255], 0.2 * on)); g.addColorStop(1, css([186, 210, 255], 0.02 * on));
      c.save(); c.globalCompositeOperation = 'screen'; poli(g, x + 38, SUELO - 283, x + 68, SUELO - 283, x + 150, SUELO + 40, x - 44, SUELO + 40); c.restore();
    }
  }

  function calle() {
    var a = -1600, l = 7000;
    rect(a, SUELO, l, 36, col('#c9c0b0'));
    c.strokeStyle = col('#a59b8a'); c.lineWidth = 1.6; c.globalAlpha = 0.6; c.beginPath();
    for (var x = a; x < a + l; x += 62) { c.moveTo(x, SUELO); c.lineTo(x - 12, SUELO + 36); }
    c.stroke(); c.globalAlpha = 1;
    rect(a, SUELO + 36, l, 10, col('#8f8779')); rect(a, SUELO + 46, l, 900, col('#4b5160'));
    for (x = a; x < a + l; x += 190) rect(x, SUELO + 142, 96, 7, col('#d9d3c2', 0.1));
  }

  function senal(t) {
    var s = E.senal;
    if (s <= 0 || E.arco <= 0) return;
    var a = { x: VENT.x + 176, y: VENT.y + VENT.h - 14 }, b = { x: VHIJA.x + VHIJA.w / 2, y: VHIJA.y + VHIJA.h / 2 };
    var k = { x: (a.x + b.x) / 2, y: -30 }, rojo = [255, 84, 88];
    function punto(u) { var v = 1 - u; return { x: v * v * a.x + 2 * v * u * k.x + u * u * b.x, y: v * v * a.y + 2 * v * u * k.y + u * u * b.y }; }
    var fin = Math.min(1, s / 0.93), p = punto(fin);
    c.save(); c.lineCap = 'round'; c.globalAlpha = E.arco;
    [[16, 0.18], [5, 1]].forEach(function (q) {
      c.strokeStyle = css(rojo, q[1]); c.lineWidth = q[0] / Math.sqrt(E.z); c.beginPath(); c.moveTo(a.x, a.y);
      for (var i = 1; i <= 70; i++) { var pt = punto(fin * i / 70); c.lineTo(pt.x, pt.y); }
      c.stroke();
    });
    // ondas en la casa y, cuando llega, en la ventana de la hija
    [[a, 1], [b, tramo(s, 0.93, 1)]].forEach(function (o) {
      for (var i = 0; i < 3; i++) {
        var f = (t * 0.55 + i / 3) % 1;
        c.strokeStyle = css(rojo, (1 - f) * 0.8 * o[1]); c.lineWidth = 4; c.beginPath(); c.arc(o[0].x, o[0].y, 16 + f * 92, 0, 6.2832); c.stroke();
      }
    });
    c.restore();
    brillo(p.x, p.y, 110, rojo, 0.9 * E.arco);
    c.globalAlpha = E.arco; c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, p.y, 9 / Math.sqrt(E.z), 0, 6.2832); c.fill(); c.globalAlpha = 1;
  }

  // La ventana de Marta se convierte en una sola luz. Después la cámara se aleja sin cortes y
  // van apareciendo las demás: primero unas pocas, después cientos y al final las 12.000.
  function campo(t) {
    var q = E.campo;
    encendidas = 0;
    if (q <= 0) return;
    c.setTransform(K, 0, 0, K, 0, 0);
    rect(0, 0, W, H, css([6, 11, 32], suave(tramo(q, 0, 0.17))));
    var va = suave(tramo(q, 0.02, 0.22)), vx = (VENT.x + VENT.w / 2 - E.x) * E.z + 960, vy = (VENT.y + VENT.h / 2 - E.y) * E.z + 640;
    var mx = vx + (PAIS.x - vx) * va, my = vy + (PAIS.y - vy) * va, aparece = tramo(q, 0, 0.08);
    var u = tramo(q, 0.2, 1), lejos = Math.pow(40, 1 - suave(u));
    var frente = 3.4 * Math.pow(u, 1.15) / lejos, borde = Math.max(0.00001, frente * 0.42), tam = Math.pow(lejos, 0.42);
    if (u > 0) {
      encendidas = 1;
      canchas();
      var capa = placa && placa(lejos, frente, borde, tam, t);
      if (capa) c.drawImage(capa, 0, 0, W, H);
      for (var i = 1; i < puntos.length; i++) {
        var p = puntos[i];
        if (p.d >= frente) break;
        var luz = suave(Math.min(1, (frente - p.d) / borde));
        encendidas += luz;
        if (capa) continue;
        var x = PAIS.x + p.x * PAIS.rx * lejos, y = PAIS.y + p.y * PAIS.ry * lejos, s = p.s * tam;
        if (E.kem > 0) { var mk = suave(tramo(E.kem, p.f * 0.0637, p.f * 0.0637 + 0.6)); x += (p.kx - x) * mk; y += (p.ky - y) * mk; s *= 1 - 0.22 * mk; luz *= Math.min(1, Math.max(0, (1 - E.ido) * 1.6 - p.f * 0.095)); }
        if (x < 660 || x > W + s || y < -s || y > H + s) continue;
        // se desvanecen antes de llegar al texto
        c.globalAlpha = p.o * luz * tramo(x, 660, 900) * (0.8 + 0.2 * Math.sin(t * p.v + p.f));
        c.drawImage(destellos[p.c], x - s / 2, y - s / 2, s, s);
      }
      c.globalAlpha = 1;
      brillo(PAIS.x, PAIS.y, 640, [255, 176, 80], 0.22 * tramo(u, 0.6, 1) * (1 - E.kem));
    }
    // La luz de Marta nunca se pierde entre las demás: en el Kempes, ocupa un lugar de la primera tribuna
    if (E.kem > 0) { var ke = suave(E.kem), c0 = centroCancha(0); mx += (c0[0] + KEMPES.rx * 0.2 - mx) * ke; my += (c0[1] - KEMPES.ry * 0.78 - my) * ke; }
    var tm = (34 - 12 * E.kem + 120 * (1 - suave(tramo(q, 0.2, 0.9)))) * (1 + 0.06 * Math.sin(t * 1.6));
    brillo(mx, my, tm * 2.6, [255, 190, 96], 0.6 * aparece);
    c.globalAlpha = aparece; c.drawImage(destellos[1], mx - tm / 2, my - tm / 2, tm, tm); c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- la vida del barrio
  // Un auto visto de costado. sentido: -1 va hacia la izquierda, 1 hacia la derecha. luces: de 0 a 1
  function coche(x, y, sentido, pintura, sombraPintura, luces) {
    c.save(); c.translate(x, y); if (sentido > 0) c.scale(-1, 1);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 2, 142, 10, 0, 0, 6.2832); c.fill();
    var cp = col(pintura, -0.2), cs = col(sombraPintura, -0.14);
    c.fillStyle = cp; c.beginPath(); c.moveTo(-134, -14); c.quadraticCurveTo(-140, -44, -112, -50); c.lineTo(-74, -56); c.quadraticCurveTo(-44, -94, -10, -95);
    c.lineTo(50, -95); c.quadraticCurveTo(84, -92, 104, -56); c.lineTo(124, -51); c.quadraticCurveTo(137, -46, 134, -14); c.closePath(); c.fill();
    rect(-134, -24, 268, 10, cs);
    c.fillStyle = col('#39475a', -0.05); c.beginPath(); c.moveTo(-60, -56); c.quadraticCurveTo(-38, -84, -10, -86); c.lineTo(12, -86); c.lineTo(12, -56); c.fill();
    c.beginPath(); c.moveTo(20, -56); c.lineTo(20, -86); c.lineTo(48, -86); c.quadraticCurveTo(74, -82, 88, -56); c.fill();
    rect(24, -46, 18, 4, cs); rect(-46, -46, 18, 4, cs);
    [-82, 82].forEach(function (r) { rueda(r, -12, 25, -x * sentido / -25, cs); });
    redondo(-136, -44, 18, 11, 5, css(mezcla([120, 132, 156], [255, 244, 207], luces))); redondo(121, -46, 13, 11, 4, css(mezcla([96, 40, 58], [255, 80, 88], luces)));
    faros(-130, -38, luces);
    c.restore();
  }
  function rueda(x, y, r, giro, centro) {
    c.fillStyle = '#12151d'; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
    c.fillStyle = centro; c.beginPath(); c.arc(x, y, r * 0.52, 0, 6.2832); c.fill();
    c.strokeStyle = '#12151d'; c.lineWidth = 2.6; c.beginPath();
    for (var k = 0; k < 5; k++) { c.moveTo(x, y); c.lineTo(x + Math.cos(giro + k * 1.2566) * r * 0.48, y + Math.sin(giro + k * 1.2566) * r * 0.48); }
    c.stroke();
  }
  function faros(x, y, luces) {   // el haz sale hacia la izquierda
    if (luces <= 0.01) return;
    brillo(x, y, 110, [255, 240, 200], 0.65 * luces);
    var g = c.createLinearGradient(x, 0, x - 480, 0);
    g.addColorStop(0, css([255, 238, 190], 0.4 * luces)); g.addColorStop(1, css([255, 238, 190], 0));
    c.save(); c.globalCompositeOperation = 'screen'; poli(g, x - 2, y - 4, x - 2, y + 6, x - 480, y + 72, x - 480, y - 46); c.restore();
  }
  function auto() {
    if (E.auto > 0) coche(3500 - 1840 * E.auto, SUELO + 116, -1, '#d9e0e6', '#a4b0bb', 1 - tramo(E.h, 21, 21.3));
  }
  function colectivo(x, y, luces) {
    c.save(); c.translate(x, y);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 4, 290, 12, 0, 0, 6.2832); c.fill();
    redondo(-270, -186, 540, 174, 22, col('#e8e2d2', -0.16)); rect(-270, -82, 540, 34, col('#c8443c', -0.16)); rect(-270, -44, 540, 5, col('#e2b464', -0.16));
    redondo(-258, -172, 516, 78, 10, col('#39475a', -0.05));
    for (var k = 0; k < 6; k++) {
      redondo(-250 + k * 84, -166, 76, 66, 6, css(mezcla([120, 158, 178], [255, 220, 142], luces)));
      if (k % 2 || k === 4) {   // pasajeros
        c.fillStyle = css(mezcla([70, 92, 112], [112, 76, 62], luces)); c.beginPath(); c.arc(-212 + k * 84, -132, 12, 0, 6.2832); c.fill(); redondo(-230 + k * 84, -120, 36, 20, 9, c.fillStyle);
      }
    }
    redondo(-250, -90, 58, 76, 5, col('#39475a')); rect(-223, -90, 4, 76, col('#e8e2d2', -0.1));
    [-160, 178].forEach(function (r) { rueda(r, -14, 31, x / 31, col('#a4b0bb')); });
    redondo(-276, -42, 16, 15, 5, css(mezcla([120, 132, 156], [255, 244, 207], luces))); faros(-268, -34, luces);
    c.restore();
  }
  // Una persona caminando. El paso sale de cuánto avanzó, así los pies no patinan
  function peaton(x, y, sentido, p) {
    var f = x * sentido / 26, s = Math.sin(f), k = Math.abs(Math.cos(f)) * 3;
    c.save(); c.translate(x, y); c.scale(sentido * (p.alto || 1), p.alto || 1);
    c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(0, 1, 30, 5, 0, 0, 6.2832); c.fill();
    c.lineCap = 'round'; c.lineJoin = 'round';
    function pierna(a, color) {
      var rx = a * 13, px = a * 25, alza = Math.max(0, Math.cos(f) * Math.sign(a || 1)) * 5;
      c.strokeStyle = color; c.lineWidth = 11; c.beginPath(); c.moveTo(0, -70 + k); c.lineTo(rx + 4, -36 + k); c.lineTo(px, -5 - alza); c.stroke();
      redondo(px - 6, -8 - alza, 19, 8, 4, col('#2b2f38'));
    }
    function brazoP(a, color) { c.strokeStyle = color; c.lineWidth = 8.5; c.beginPath(); c.moveTo(0, -112 + k); c.lineTo(-a * 9, -93 + k); c.lineTo(-a * 13 + 8, -76 + k); c.stroke(); c.fillStyle = col(p.piel); c.beginPath(); c.arc(-a * 13 + 9, -74 + k, 4.4, 0, 6.2832); c.fill(); }
    brazoP(-s, col(p.ropa, 0.16)); pierna(-s, col(p.pantalon, 0.14)); pierna(s, col(p.pantalon));
    redondo(-13, -124 + k, 27, 60, 12, col(p.ropa));
    c.fillStyle = col(p.piel, 0.08); c.fillRect(-4, -132 + k, 9, 12);
    c.fillStyle = col(p.piel); c.beginPath(); c.ellipse(2, -141 + k, 11, 12.5, 0, 0, 6.2832); c.fill();
    c.fillStyle = col(p.pelo); c.beginPath(); c.arc(-1, -144 + k, 13, 2.5, 5.75); c.quadraticCurveTo(-2, -146 + k, -8, -133 + k); c.fill();
    if (p.correa) { c.strokeStyle = col('#c8443c'); c.lineWidth = 2; c.beginPath(); c.moveTo(10 + s * 10, -75 + k); c.quadraticCurveTo(46, -26, 84, -42); c.stroke(); }
    else brazoP(s, col(p.ropa, 0.06));
    if (p.correa) { c.strokeStyle = col(p.ropa, 0.06); c.lineWidth = 8.5; c.beginPath(); c.moveTo(0, -112 + k); c.lineTo(4, -92 + k); c.lineTo(12, -78 + k); c.stroke(); c.fillStyle = col(p.piel); c.beginPath(); c.arc(13, -76 + k, 4.4, 0, 6.2832); c.fill(); }
    c.restore();
  }
  function perro(x, y, sentido, t) {
    var f = x / 12;
    c.save(); c.translate(x, y - Math.abs(Math.sin(f)) * 2); c.scale(sentido, 1);
    var p = col('#b9814f'), p2 = col('#95643a');
    c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(0, 1, 34, 4, 0, 0, 6.2832); c.fill();
    c.lineCap = 'round'; c.lineWidth = 6;
    [[-18, 0, p2], [17, 2, p2], [-14, 3.1, p], [21, 5, p]].forEach(function (q) { c.strokeStyle = q[2]; c.beginPath(); c.moveTo(q[0], -20); c.lineTo(q[0] + Math.sin(f + q[1]) * 8, -3); c.stroke(); });
    c.strokeStyle = p; c.lineWidth = 5; c.beginPath(); c.moveTo(-24, -32); c.quadraticCurveTo(-40, -40, -38 + Math.sin(t * 14) * 5, -54); c.stroke();
    redondo(-28, -40, 56, 23, 11, p); redondo(15, -58, 28, 24, 10, p); redondo(34, -50, 18, 13, 6, p); redondo(17, -58, 9, 23, 4, p2);
    c.fillStyle = col('#1c1a1a'); c.beginPath(); c.arc(51, -47, 3, 0, 6.2832); c.arc(36, -50, 1.7, 0, 6.2832); c.fill();
    rect(16, -38, 5, 16, col('#c8443c'));
    c.restore();
  }
  // El gato de la cuadra: de noche se sienta en la luz de la ventana de Marta
  function gato(x, y, t, o) {
    if (o < 0.02) return;
    c.save(); c.globalAlpha = o; c.translate(x, y);
    var g = '#10142c', cola = Math.sin(t * 1.3) * 9;
    c.strokeStyle = g; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(13, -5); c.quadraticCurveTo(38, 0, 34 + cola * 0.4, -18 + cola * 0.5); c.stroke();
    c.fillStyle = g; c.beginPath(); c.moveTo(-13, 0); c.quadraticCurveTo(-15, -28, -5, -38); c.quadraticCurveTo(16, -34, 18, 0); c.fill();
    c.beginPath(); c.arc(-6, -44, 11.5, 0, 6.2832); c.fill();
    poli(g, -17, -48, -15, -63, -6, -54); poli(g, -5, -54, 2, -63, 5, -47);
    if (Math.sin(t * 0.8) < 0.985) { c.fillStyle = '#ffd879'; c.beginPath(); c.ellipse(-12, -45, 1.7, 2.6, 0, 0, 6.2832); c.ellipse(-4, -45, 1.9, 2.6, 0, 0, 6.2832); c.fill(); }
    c.restore();
  }
  var VECINOS = [
    { piel: '#d9a57f', pelo: '#3a2a22', ropa: '#4a78a8', pantalon: '#39435c' },
    { piel: '#e6b494', pelo: '#8a5a34', ropa: '#c85f58', pantalon: '#4c5a4e', alto: 0.94 },
    { piel: '#c98f68', pelo: '#23201f', ropa: '#5d9270', pantalon: '#4d4352' },
    { piel: '#e2a983', pelo: '#6a6f78', ropa: '#8d6aa5', pantalon: '#3f4a63', correa: 1 }
  ];
  // Siempre hay alguien por la calle, menos a la madrugada
  function gente(t) {
    var o = (1 - tramo(P.osc, 0.8, 0.9)) * (1 - tramo(E.z, 1.3, 1.7));   // de cerca no tapan la ventana
    if (o < 0.02 || (E.pasa > 0 && E.pasa < 1)) return;
    c.globalAlpha = o;
    [[0, 62, 1], [1, 54, -1], [2, 70, 1]].forEach(function (q) {
      var l = 3900, x = ((t * q[1] + q[0] * 1370 + 600) % l) - 500;
      peaton(q[2] > 0 ? x : 2900 - x, SUELO + 27 + q[0] * 4, q[2], VECINOS[q[0]]);
    });
    c.globalAlpha = 1;
  }
  // Mientras pasan las horas, la vida sigue por delante de la casa de Marta (E.pasa va de 0 a 1)
  function transito(t) {
    var p = E.pasa, luces = tramo(P.osc, 0.5, 0.66);
    if (p <= 0 || p >= 1) return;
    function va(a, b, x0, x1) { return p > a && p < b ? x0 + (x1 - x0) * (p - a) / (b - a) : null; }
    var x;
    if ((x = va(0, 0.66, 320, 1990)) !== null) peaton(x, SUELO + 25, 1, VECINOS[1]);
    if ((x = va(0.04, 0.74, 2080, 190)) !== null) { perro(x - 84, SUELO + 34, -1, t); peaton(x, SUELO + 33, -1, VECINOS[3]); }
    if ((x = va(0.42, 0.9, -260, 1000)) !== null) peaton(x, SUELO + 28, 1, VECINOS[0]);
    if ((x = va(0.01, 0.22, -520, 2320)) !== null) coche(x, SUELO + 158, 1, '#3f78a8', '#2f5c84', luces);
    if ((x = va(0.36, 0.64, 2500, -700)) !== null) colectivo(x, SUELO + 118, luces);
    if ((x = va(0.76, 0.96, -520, 2320)) !== null) coche(x, SUELO + 158, 1, '#c8443c', '#98322c', luces);
  }
  function polillas(x, on, t) {
    if (on < 0.5) return;
    c.fillStyle = 'rgba(255,255,255,.8)';
    for (var k = 0; k < 3; k++) { c.beginPath(); c.arc(x + 53 + Math.cos(t * (2.1 + k) + k * 2) * (18 + k * 7), SUELO - 272 + Math.sin(t * (3 + k * 0.7) + k) * 13, 1.7, 0, 6.2832); c.fill(); }
  }

  // ---------------------------------------------------------------- la pantalla dividida
  // La casa de la hija. hj: 0 está leyendo · 0,2 mira el celular · 0,5 lo agarra · 1 vio el aviso. sale: se va (0 a 1)
  function panelHija(t) {
    if (E.div <= 0.001) return;
    var X = corte(), cx = (X + W) / 2, q = E.hj, S = 4.3, nada = function (h) { return h; };
    c.save(); c.setTransform(K, 0, 0, K, 0, 0); c.beginPath(); c.rect(X, 0, W - X + 2, H); c.clip();
    var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1f2f55'); g.addColorStop(0.55, '#3b5880'); g.addColorStop(1, '#557896');
    rect(X, 0, W - X + 2, H, g);
    c.translate(cx, 0); c.scale(S, S);
    // ventana: el barrio al atardecer
    redondo(-103, 82, 62, 76, 2, '#e9dfcc'); g = c.createLinearGradient(0, 86, 0, 154); g.addColorStop(0, css(P.arriba)); g.addColorStop(0.6, css(P.medio)); g.addColorStop(1, css(P.horiz));
    rect(-99, 86, 54, 68, g);
    [[-99, 122, 14], [-86, 112, 12], [-75, 128, 15], [-61, 118, 16]].forEach(function (e, i) {
      rect(e[0], e[1], e[2], 154 - e[1], '#352e62'); c.fillStyle = '#ffd170';
      for (var k = 0; k < 8; k++) if ((k * 7 + i * 3) % 4) c.fillRect(e[0] + 2 + (k % 2) * 6, e[1] + 4 + (k >> 1) * 7, 3, 4);
    });
    rect(-73, 86, 1.6, 68, '#e9dfcc'); rect(-106, 158, 68, 4, '#f6eedd');
    // estante, lámpara y sillón
    rect(46, 88, 48, 2.6, '#8a5a3a');
    [[50, 15, '#d5604f'], [55, 19, '#e2b464'], [60, 14, '#7fb1a2'], [65, 17, '#e9dfcc']].forEach(function (b) { rect(b[0], 88 - b[1], 4.2, b[1], b[2]); });
    redondo(80, 79, 8, 9, 1.4, '#c9774f'); c.fillStyle = '#5c9a69'; [[-3, -6, -0.6], [0, -9, 0], [3, -6, 0.6]].forEach(function (k) { c.beginPath(); c.ellipse(84 + k[0], 79 + k[1], 2.2, 5.5, k[2], 0, 6.2832); c.fill(); });
    redondo(-28, 148, 132, 100, 12, '#2f6f68'); redondo(-22, 154, 58, 70, 8, '#3a8178'); redondo(39, 154, 58, 70, 8, '#3a8178'); redondo(84, 168, 26, 80, 10, '#28605a');
    brillo(100, 116, 92, [255, 205, 128], 0.42);
    rect(99, 128, 1.8, 90, '#d8b25a'); poli('#ffe0a0', 91, 128, 109, 128, 105, 108, 95, 108);

    // la hija
    var mira = tramo(q, 0.16, 0.26), estira = suave(tramo(q, 0.28, 0.48)), sube = suave(tramo(q, 0.5, 0.72)), s = E.sale, tel = [-24, 207];
    var hx = 40 + s * s * 150, hy = 220 - suave(tramo(s, 0, 0.35)) * 22, yendo = s > 0.12 ? 1 : -1;
    var lee = [12, 180 + Math.sin(t * 0.9) * 0.6], alto = [2, 150], mano;
    if (sube > 0) mano = [tel[0] + (alto[0] - tel[0]) * sube, tel[1] - 4 + (alto[1] - tel[1] + 4) * sube];
    else mano = [lee[0] + (tel[0] + 10 - lee[0]) * estira, lee[1] + (tel[1] - 6 - lee[1]) * estira];
    if (s > 0) mano = [hx + 24 * yendo, hy - 48 + Math.sin(s * 22) * 6];
    var inclina = estira * (1 - sube) * 0.5;
    var f = Object.assign({}, LAHIJA, { x: hx, y: hy, mira: yendo, giro: s > 0 ? 0.14 * tramo(s, 0, 0.3) : -inclina, cabeza: s > 0 ? 0 : 0.2 - mira * 0.06 - sube * 0.08,
      susto: q > 0.62 ? 1 : 0, codoA: -yendo * -1, codoD: yendo > 0 ? 1 : -1, mano: mano, atras: s > 0 ? [hx - 15 * yendo, hy - 16 - Math.sin(s * 22) * 4] : [lee[0] + 4 + estira * 6, lee[1] + 3 + estira * 6] });
    persona(f, nada, t);
    if (estira < 0.35 && s === 0) {   // el libro
      c.save(); c.translate(lee[0] - 1, lee[1] - 2); c.rotate(-0.12); c.globalAlpha = 1 - estira / 0.35;
      poli('#d5604f', -14, -10, 0, -7, 0, 11, -14, 8); poli('#b94b3d', 14, -10, 0, -7, 0, 11, 14, 8); poli('#fff6e3', -12.5, -9.6, 0, -6, 12.5, -9.6, 12.5, -7.5, 0, -4, -12.5, -7.5);
      c.restore();
    }
    // mesa ratona, taza y celular
    redondo(-120, 212, 240, 60, 4, '#8a5a3a'); rect(-120, 212, 240, 5, '#b07a50');
    redondo(-96, 201, 13, 12, 3, '#f3e9d2'); c.strokeStyle = '#f3e9d2'; c.lineWidth = 2; c.beginPath(); c.arc(-82, 206, 3.4, -1.5, 1.5); c.stroke();
    var enMano = sube > 0, suena = q > 0 && q < 0.5, sacude = suena ? Math.sin(t * 95) * 0.7 : 0;
    var tx = enMano ? mano[0] - 3 : tel[0] + sacude, ty = enMano ? mano[1] - 9 * sube : tel[1];
    if (q > 0) brillo(tx, ty, 40 + 10 * Math.sin(t * 9), [255, 72, 78], 0.85);
    c.save(); c.translate(tx, ty);
    if (enMano) { c.rotate(0.16 * sube); redondo(-6.5, -13, 13, 26, 2.6, '#11141d'); redondo(-5.3, -11.6, 10.6, 23.2, 1.8, q > 0 ? '#e5383f' : '#25304d'); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -4, 3, 0, 6.2832); c.fill(); rect(-3.4, 3, 6.8, 1.4, '#fff'); rect(-2.4, 6, 4.8, 1.4, '#fff'); }
    else { poli('#11141d', -15, 3.6, 13, 3.6, 16, -1.6, -11, -1.6); poli(q > 0 ? '#ff565c' : '#25304d', -12.6, 2.6, 12.2, 2.6, 14, -0.8, -10, -0.8); }
    c.restore();
    if (enMano && s === 0) { c.fillStyle = LAHIJA.piel; c.beginPath(); c.arc(mano[0] + 1, mano[1] + 1, 4, 0, 6.2832); c.fill(); }
    if (suena) for (var k = 0; k < 3; k++) {
      var fr = (t * 1.1 + k / 3) % 1;
      c.strokeStyle = css([255, 96, 100], (1 - fr) * 0.95); c.lineWidth = 1.4; c.beginPath(); c.arc(tel[0], tel[1], 10 + fr * 34, 3.5, 5.9); c.stroke();
    }
    c.setTransform(K, 0, 0, K, 0, 0);
    sombraTexto(X, W);
    if (E.tapa > 0) rect(X, 0, W - X + 2, H, css([11, 16, 46], 0.8 * E.tapa));
    c.restore();
    c.setTransform(K, 0, 0, K, 0, 0); rect(X - 5, 0, 10, H, '#fffaf0');
  }
  function corte() { return W - 960 * E.div; }   // dónde termina la mitad de Marta
  function sombraTexto(a, b) {
    var g = c.createLinearGradient(0, 0, 0, 430);
    g.addColorStop(0, css([11, 16, 46], 0.9)); g.addColorStop(0.55, css([11, 16, 46], 0.66)); g.addColorStop(1, css([11, 16, 46], 0));
    rect(a, 0, b - a, 430, g);
  }
  // El aviso: sale de la pulsera, cruza la división y llega al celular
  function hilo(t) {
    var u = E.hilo, o = E.div * (1 - tramo(E.hj, 0.45, 0.7));
    if (u <= 0 || o <= 0.01) return;
    c.setTransform(K, 0, 0, K, 0, 0);
    var a = E.coc > 0.5 ? lugarMuneca : [(VENT.x + 176 - E.x) * E.z + AX, (VENT.y + VENT.h - 12 - E.y) * E.z + 640], b = [(corte() + W) / 2 - 24 * 4.3, 207 * 4.3], k = [(a[0] + b[0]) / 2, 330], rojo = [255, 84, 88];
    function pt(v) { var w = 1 - v; return [w * w * a[0] + 2 * w * v * k[0] + v * v * b[0], w * w * a[1] + 2 * w * v * k[1] + v * v * b[1]]; }
    c.save(); c.globalAlpha = o; c.lineCap = 'round';
    [[24, 0.2], [7, 1]].forEach(function (q) {
      c.strokeStyle = css(rojo, q[1]); c.lineWidth = q[0]; c.beginPath(); c.moveTo(a[0], a[1]);
      for (var i = 1; i <= 60; i++) { var p = pt(u * i / 60); c.lineTo(p[0], p[1]); }
      c.stroke();
    });
    var fin = pt(u); c.fillStyle = '#fff'; c.beginPath(); c.arc(fin[0], fin[1], 12, 0, 6.2832); c.fill();
    c.restore();
    brillo(fin[0], fin[1], 130, rojo, 0.9 * o);
  }

  // ---------------------------------------------------------------- el cierre
  // Desde el barrio suben luces que forman la palabra VitaLink. La de Marta termina en el punto de la "i".
  var LOGO = { w: 1500, h: 420, x: 210, y: 150, base: 320, cuerpo: 290 }, marca = null;
  // Va cambiando de color a medida que cada luz llega a su letra
  var tinte = [[255, 92, 98], [255, 250, 240]].map(function (color) {
    var m = document.createElement('canvas'), x = m.getContext('2d'), g;
    m.width = m.height = 48;
    g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, css(mezcla(color, [255, 255, 255], 0.35), 1)); g.addColorStop(0.35, css(color, 0.9)); g.addColorStop(0.6, css(color, 0.25)); g.addColorStop(1, css(color, 0));
    x.fillStyle = g; x.fillRect(0, 0, 48, 48);
    return m;
  });
  // Las luces que forman la palabra las mueve y las dibuja la placa de video, en un lienzo propio.
  // Devuelve null si la computadora no tiene WebGL: en ese caso se dibujan una por una.
  var chispas = null;
  function prepararChispas(l) {
    try {
      var m = document.getElementById('chispas'), gl = m.getContext('webgl', { premultipliedAlpha: true, antialias: false });
      if (!gl) return null;
      var prog = gl.createProgram();
      [[gl.VERTEX_SHADER, [
        'attribute vec4 a, b, d; attribute vec2 g; uniform float q, t, k, sueltan; varying float al, color, cual;',
        'float curva(float u, float p, float r, float s, float z) { float w = 1. - u; return w * w * w * p + 3. * w * w * u * r + 3. * w * u * u * s + u * u * u * z; }',
        'void main() {',
        '  float u = clamp((q - d.x) / .42, 0., 1.), h = 1. - u, e = u < .5 ? 4. * u * u * u : 1. - 4. * h * h * h, libre = 1. - e;',
        '  float x = curva(e, a.z, a.z + b.x, a.x + b.z, a.x) + sin(t * d.z + d.w) * 16. * libre;',
        '  float y = curva(e, a.w, a.w - b.y, a.y + b.w, a.y) + cos(t * d.z * .8 + d.w) * 10. * libre;',
        '  float queda = g.x < .12 ? .75 * pow(max(0., sin(t * d.z * .7 + d.w)), 6.) : 0.;',
        '  al = clamp(u / .14, 0., 1.) * (.85 + .15 * sin(t * 3. + d.w)) * (1. - sueltan + sueltan * queda);',
        '  color = clamp((u - .6) / .35, 0., 1.); cual = g.y;',
        '  gl_Position = al > .01 ? vec4(x / 960. - 1., 1. - y / 540., 0., 1.) : vec4(2., 2., 0., 1.);',
        '  gl_PointSize = d.y * (1. + libre * 1.3) * 2. * k;',
        '}'].join('\n')],
       [gl.FRAGMENT_SHADER, [
        'precision mediump float; varying float al, color, cual;',
        'vec4 paso(float d, vec4 p, vec4 r, vec4 s, float m, float n) { vec4 z = d < m ? mix(p, r, d / m) : d < n ? mix(r, s, (d - m) / (n - m)) : mix(s, vec4(s.rgb, 0.), (d - n) / (1. - n)); return vec4(z.rgb * z.a, z.a); }',
        'void main() {',
        '  float d = length(gl_PointCoord - .5) * 2.;',
        '  if (d > 1.) discard;',
        '  vec3 am = vec3(1., .77, .38), co = mix(vec3(1., .36, .384), vec3(1., .98, .94), cual);',
        '  vec4 luz = paso(d, vec4(1., .98, .91, 1.), vec4(am, .95), vec4(am, .3), .2, .45);',
        '  vec4 letra = paso(d, vec4(mix(co, vec3(1.), .35), 1.), vec4(co, .9), vec4(co, .25), .35, .6);',
        '  gl_FragColor = mix(luz, letra, color) * al;',
        '}'].join('\n')]].forEach(function (s) {
        var sh = gl.createShader(s[0]);
        gl.shaderSource(sh, s[1]); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(prog, sh);
      });
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      var datos = new Float32Array(l.length * 14);
      l.forEach(function (p, i) { datos.set([p.x, p.y, p.ox, p.oy, p.cx, p.cy, p.fx, p.fy, p.s, p.t, p.v, p.f, p.q, p.c], i * 14); });
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, datos, gl.STATIC_DRAW);
      [['a', 4, 0], ['b', 4, 16], ['d', 4, 32], ['g', 2, 48]].forEach(function (n) {
        var z = gl.getAttribLocation(prog, n[0]);
        gl.enableVertexAttribArray(z); gl.vertexAttribPointer(z, n[1], gl.FLOAT, false, 56, n[2]);
      });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
      var U = {}, visible = false;
      ['q', 't', 'k', 'sueltan'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      function dibuja(q, t, sueltan) {
        if (gl.isContextLost()) return false;
        if (m.width !== cv.width || m.height !== cv.height) { m.width = cv.width; m.height = cv.height; gl.viewport(0, 0, m.width, m.height); }
        if (!visible) { visible = true; m.style.display = 'block'; }
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(U.q, q); gl.uniform1f(U.t, t % 6283); gl.uniform1f(U.k, K); gl.uniform1f(U.sueltan, sueltan);
        gl.drawArrays(gl.POINTS, 0, l.length);
        return true;
      }
      dibuja(0.5, 0, 0);   // la primera vez tarda más: se hace mientras se ve la pantalla de espera
      return { dibuja: dibuja, oculta: function () { if (visible) { visible = false; m.style.display = 'none'; } } };
    } catch (e) { return null; }
  }
  function armarMarca() {
    var r = azar(77), m = document.createElement('canvas'), x = m.getContext('2d', { willReadFrequently: true });
    m.width = LOGO.w; m.height = LOGO.h;
    x.font = '700 ' + LOGO.cuerpo + 'px Inter, sans-serif';
    if ('letterSpacing' in x) x.letterSpacing = -LOGO.cuerpo * 0.06 + 'px';
    var a = x.measureText('Vita').width, b = x.measureText('Link').width, x0 = (LOGO.w - a - b) / 2 + LOGO.cuerpo * 0.03;
    var v1 = x0 + x.measureText('V').width, v2 = x0 + x.measureText('Vi').width;
    function escribir(q) { q.fillStyle = '#ff5c62'; q.fillText('Vita', x0, LOGO.base); q.fillStyle = '#fffaf0'; q.fillText('Link', x0 + a, LOGO.base); }
    escribir(x);
    var px = x.getImageData(0, 0, LOGO.w, LOGO.h).data, l = [], punto = { x: 0, y: 0, n: 0 }, techo = LOGO.base - LOGO.cuerpo * 0.58;
    function lleno(i, j) { return px[(j * LOGO.w + i) * 4 + 3] > 140; }
    for (var j = 0; j < LOGO.h; j += 6) for (var i = 0; i < LOGO.w; i += 6) {
      if (!lleno(i, j)) continue;
      if (i > v1 && i < v2 && j < techo) { punto.x += i; punto.y += j; punto.n++; }
      var lado = (i - x0) / (a + b), sale = 0.1 + lado * 0.24 + r() * 0.11;
      l.push({ x: LOGO.x + i + (r() - 0.5) * 4, y: LOGO.y + j + (r() - 0.5) * 4, c: i < x0 + a ? 0 : 1, s: sale, d: 0.42,
        ox: 960 + (r() - 0.5) * 2000, oy: 1090 + r() * 70, cx: (r() - 0.5) * 360, cy: 330 + r() * 430, fx: (r() - 0.5) * 300, fy: 90 + r() * 190,
        t: 5 + r() * 4, v: 0.7 + r() * 1.6, f: r() * 6.28, q: r() });
    }
    // la palabra terminada, con un brillo suave alrededor, se prepara una sola vez
    var n = document.createElement('canvas'), y = n.getContext('2d');
    n.width = LOGO.w * 2; n.height = LOGO.h * 2; y.scale(2, 2);
    y.font = x.font; if ('letterSpacing' in y) y.letterSpacing = x.letterSpacing;
    y.shadowColor = 'rgba(255,190,120,.4)'; y.shadowBlur = 60; escribir(y); y.shadowBlur = 0; y.shadowColor = 'transparent'; escribir(y);
    chispas = prepararChispas(l);
    marca = { luces: l, imagen: n, px: LOGO.x + punto.x / Math.max(1, punto.n), py: LOGO.y + punto.y / Math.max(1, punto.n) };
  }
  if (document.fonts && document.fonts.load) document.fonts.load('700 100px Inter').then(armarMarca, armarMarca); else armarMarca();

  function curva(u, a, b, d, e) { var w = 1 - u; return w * w * w * a + 3 * w * w * u * b + 3 * w * u * u * d + u * u * u * e; }
  function cierre(t) {
    var q = E.logo;
    if (q <= 0 || !marca) { if (chispas) chispas.oculta(); return; }
    c.setTransform(K, 0, 0, K, 0, 0);
    // primero aparece la palabra y recién después se apagan las luces, así nunca pierde brillo
    var escrita = suave(tramo(q, 0.85, 0.93)), sueltan = suave(tramo(q, 0.91, 1));
    brillo(960, 360, 900, [255, 170, 110], 0.2 * suave(tramo(q, 0.45, 0.9)));
    // detrás de la frase y los nombres se oscurece un poco, para que se lean sobre las ventanas
    var fondo = c.createLinearGradient(0, 480, 0, 1080), fo = 0.74 * suave(tramo(q, 0.6, 0.95));
    fondo.addColorStop(0, css([14, 16, 48], 0)); fondo.addColorStop(0.36, css([14, 16, 48], fo)); fondo.addColorStop(0.66, css([14, 16, 48], fo)); fondo.addColorStop(1, css([14, 16, 48], fo * 0.4));
    rect(0, 480, W, 600, fondo);
    if (!chispas || !chispas.dibuja(q, t, sueltan)) marca.luces.forEach(function (p) {
      var u = tramo(q, p.s, p.s + p.d);
      if (u <= 0) return;
      var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2, libre = 1 - e;
      var x = curva(e, p.ox, p.ox + p.cx, p.x + p.fx, p.x) + Math.sin(t * p.v + p.f) * 16 * libre;
      var y = curva(e, p.oy, p.oy - p.cy, p.y + p.fy, p.y) + Math.cos(t * p.v * 0.8 + p.f) * 10 * libre;
      // cuando la palabra ya está escrita, solo algunas luces siguen titilando
      var queda = p.q < 0.12 ? 0.75 * Math.pow(Math.max(0, Math.sin(t * p.v * 0.7 + p.f)), 6) : 0;
      var o = tramo(u, 0, 0.14) * (0.85 + 0.15 * Math.sin(t * 3 + p.f)) * (1 - sueltan + sueltan * queda), color = tramo(u, 0.6, 0.95), s = p.t * (1 + libre * 1.3);
      if (o < 0.01) return;
      if (color < 1) { c.globalAlpha = o * (1 - color); c.drawImage(destellos[0], x - s, y - s, s * 2, s * 2); }
      if (color > 0) { c.globalAlpha = o * color; c.drawImage(tinte[p.c], x - s, y - s, s * 2, s * 2); }
    });
    if (escrita > 0) { c.globalAlpha = escrita; c.drawImage(marca.imagen, LOGO.x, LOGO.y, LOGO.w, LOGO.h); }
    c.globalAlpha = 1;
    // la luz de Marta: sale primero, de su ventana, y llega al punto de la "i"
    var vx = (VENT.x + VENT.w / 2 - E.x) * E.z + 960, vy = (VENT.y + VENT.h / 2 - E.y) * E.z + 640, w = suave(tramo(q, 0.06, 0.74)), nace = suave(tramo(q, 0, 0.07));
    var lx = curva(w, vx, vx - 60, marca.px + 330, marca.px) + Math.sin(t * 1.1) * 14 * (1 - w), ly = curva(w, vy, vy - 330, marca.py + 230, marca.py), tm = 74 - 20 * w;
    tm *= 1 + 0.05 * Math.sin(t * 1.7);
    brillo(lx, ly, tm * 2.3, [255, 190, 96], nace * (0.75 - 0.3 * escrita));
    c.globalAlpha = nace * (1 - 0.85 * escrita); c.drawImage(destellos[1], lx - tm / 2, ly - tm / 2, tm, tm); c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- el comienzo y el misterio
  function enPantalla(x, y) { return [(x - E.x) * E.z + 960, (y - E.y) * E.z + 640]; }
  var motas = (function () {
    var r = azar(404), l = [];
    for (var i = 0; i < 26; i++) l.push({ a: r() * 6.28, d: 46 + Math.pow(r(), 1.4) * 250, v: (r() - 0.5) * 0.16, f: r() * 6.28, s: 2.4 + r() * 3.4 });
    return l;
  })();
  // Pantalla de espera: todo negro, salvo una luz que respira. Al arrancar viaja hasta la ventana de Marta
  function espera(t) {
    var q = E.espera;
    if (q <= 0) return;
    c.setTransform(K, 0, 0, K, 0, 0);
    rect(0, 0, W, H, css([0, 0, 0], suave(tramo(q, 0, 0.72))));
    var v = enPantalla(VENT.x + VENT.w / 2, VENT.y + VENT.h / 2), u = suave(tramo(q, 0.12, 1)), w = 1 - u;
    var x = w * w * v[0] + 2 * w * u * 960 + u * u * 960, y = w * w * v[1] + 2 * w * u * 820 + u * u * 540, respira = 0.5 + 0.5 * Math.sin(t * 1.25);
    var o = tramo(q, 0, 0.16), quieta = tramo(q, 0.8, 1);
    brillo(x, y, 150 + 70 * respira, [255, 190, 96], (0.26 + 0.22 * respira) * o);
    motas.forEach(function (m) {
      var a = m.a + t * m.v, d = m.d + Math.sin(t * 0.5 + m.f) * 14, s = m.s * 2;
      c.globalAlpha = quieta * 0.42 * Math.max(0, Math.sin(t * 0.6 + m.f)) * (1 - m.d / 340);
      c.drawImage(destellos[0], x + Math.cos(a) * d - s, y + Math.sin(a) * d * 0.72 - s, s * 2, s * 2);
    });
    var s = 30 + 12 * respira;
    c.globalAlpha = o; c.drawImage(destellos[1], x - s / 2, y - s / 2, s, s); c.globalAlpha = 1;
  }

  // Cierra la pantalla en círculo alrededor de (x, y), hasta tapar todo. q va de 0 (abierto) a 1 (cerrado)
  function cerrar(x, y, q, minimo) {
    var R = minimo + 2100 * Math.pow(1 - suave(q), 1.5), g = c.createRadialGradient(x, y, R * 0.5, x, y, R), o = tramo(q, 0, 0.14);
    c.setTransform(K, 0, 0, K, 0, 0);
    g.addColorStop(0, css([5, 5, 7], 0)); g.addColorStop(0.6, css([5, 5, 7], 0.55 * o)); g.addColorStop(1, css([5, 5, 7], o));
    rect(0, 0, W, H, g);
  }
  // De la calle a la charla (y al revés): todo se apaga alrededor de la ventana de Marta, su luz sale y queda sola.
  // "alta" indica dónde queda: en el centro (0) o arriba del título (1)
  function vela(t) {
    var q = E.vela;
    if (q <= 0) return;
    var v = enPantalla(VENT.x + VENT.w / 2, VENT.y + VENT.h / 2), u = suave(tramo(q, 0.5, 1)), w = 1 - u, fy = 540 - 390 * E.alta;
    cerrar(v[0], v[1], tramo(q, 0, 0.56), 95);
    rect(0, 0, W, H, css([5, 5, 7], suave(tramo(q, 0.44, 0.66))));
    // sale de la ventana, hace una curva y llega a su lugar
    var x = w * w * v[0] + 2 * w * u * (v[0] + 210) + u * u * 960, y = w * w * v[1] + 2 * w * u * (Math.min(v[1], fy) - 60) + u * u * fy;
    var respira = 0.5 + 0.5 * Math.sin(t * 1.25), o = suave(tramo(q, 0.3, 0.56)), s = 30 + 12 * respira;
    brillo(x, y, 150 + 70 * respira, [255, 190, 96], (0.26 + 0.22 * respira) * o);
    brillo(x, y, 520, [255, 176, 90], 0.12 * o);
    // deja una estela mientras viaja
    for (var i = 1; i < 30; i++) {
      var u2 = Math.max(0, u - i * 0.0045), w2 = 1 - u2, l = 17 - i * 0.45;
      c.globalAlpha = o * (1 - i / 30) * 0.24 * Math.sin(Math.PI * u);
      c.drawImage(destellos[0], w2 * w2 * v[0] + 2 * w2 * u2 * (v[0] + 210) + u2 * u2 * 960 - l, w2 * w2 * v[1] + 2 * w2 * u2 * (Math.min(v[1], fy) - 60) + u2 * u2 * fy - l, l * 2, l * 2);
    }
    c.globalAlpha = o; c.drawImage(destellos[1], x - s / 2, y - s / 2, s, s); c.globalAlpha = 1;
  }
  // ---------------------------------------------------------------- Marta con el mate y la pulsera
  // Es un solo dibujo: empieza de cerca, en la muñeca, y la cámara se aleja sin cortes hasta mostrarla (plano: 0 a 1)
  var manoMate = new Image(); manoMate.src = 'img/mano_mate.png'; if (manoMate.decode) manoMate.decode().catch(function () {});
  var MUNECA = { x: 1362, y: 830, giro: 0.16 }, CERCA = { x: 1170, y: 590, z: 3 }, MANO_VENTANA = [1168, 824];
  function lugarBrazo() {
    if (E.bra <= 0.001 || E.negro > 0.5) return null;
    var q = suave(E.plano), z = CERCA.z * Math.pow(1 / CERCA.z, q), x = CERCA.x + (MUNECA.x - CERCA.x) * q, y = CERCA.y + (MUNECA.y - CERCA.y) * q;
    // mientras se abrocha, la cámara se acerca apenas
    z *= 1 + 0.05 * suave(E.pone) * (1 - q);
    if (E.aro > 0.5) return { x: x, y: y, s: z, giro: MUNECA.giro, o: suave(E.bra), pone: E.pone, queda: 1 };
    var v = enPantalla(MANO_VENTANA[0], MANO_VENTANA[1]), lejos = 1 - suave(E.bra);
    return { x: x + (v[0] - x) * lejos, y: y + (v[1] - y) * lejos, s: z * Math.pow(0.4, lejos), giro: MUNECA.giro, o: E.bra > 0.5 ? 1 : 0, pone: 1, queda: suave(tramo(E.bra, 0.74, 0.95)) };
  }
  function brazoDeCerca(t) {
    if (E.aro > 0 && E.negro <= 0.5) { c.setTransform(K, 0, 0, K, 0, 0); rect(0, 0, W, H, css([5, 5, 7], E.aro)); }
    var m = lugarBrazo();
    if (!m) return;
    if (m.o > 0.002) retrato(t, m);
    if (E.aro > 0.5 && m.o < 1) { c.setTransform(K, 0, 0, K, 0, 0); rect(0, 0, W, H, css([5, 5, 7], 1 - m.o)); }
    // al alejarse, la cámara sale por la luz cálida de la cocina
    if (E.aro < 0.5 && E.bra < 1) { c.setTransform(K, 0, 0, K, 0, 0); rect(0, 0, W, H, css([255, 226, 158], Math.min(1, Math.pow(Math.sin(Math.PI * tramo(E.bra, 0.06, 0.96)), 1.6) * 1.06))); }
  }
  function retrato(t, m) {
    var calor = [255, 199, 104], k, g;
    function tono(hex) { return css(mezcla(rgb(hex), calor, 0.1)); }
    c.save(); c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = 1;
    c.translate(m.x, m.y); c.scale(m.s, m.s); c.translate(-MUNECA.x, -MUNECA.y);
    // la cocina
    g = c.createRadialGradient(1120, 300, 60, 1120, 380, 1300);
    g.addColorStop(0, '#fff2cb'); g.addColorStop(0.45, '#f5d191'); g.addColorStop(1, '#bd8052');
    rect(-2500, -2500, 7000, 6000, g);
    c.fillStyle = 'rgba(160,92,48,.07)'; for (k = -30; k < 60; k++) c.fillRect(k * 92, -2500, 38, 6000);
    c.save(); c.translate(1010, 250);
    redondo(-112, -86, 224, 178, 7, tono('#6b4128')); rect(-98, -72, 196, 150, '#bcd3c4'); c.beginPath(); c.rect(-98, -72, 196, 150); c.clip();
    c.fillStyle = tono('#3f8086'); c.beginPath(); c.ellipse(-38, 92, 54, 60, 0, 0, 6.2832); c.fill(); c.fillStyle = tono('#d9853b'); c.beginPath(); c.ellipse(44, 92, 54, 64, 0, 0, 6.2832); c.fill();
    c.fillStyle = tono('#5b3a2b'); c.beginPath(); c.ellipse(42, 2, 33, 39, 0, 0, 6.2832); c.fill(); rect(10, 2, 18, 50, tono('#5b3a2b'));
    c.fillStyle = tono('#dfe2e6'); c.beginPath(); c.arc(-38, 4, 32, 0, 6.2832); c.arc(-64, -18, 14, 0, 6.2832); c.fill();
    c.fillStyle = tono('#e6b494'); c.beginPath(); c.ellipse(-35, 14, 23, 26, 0, 0, 6.2832); c.fill(); c.fillStyle = tono('#e2a983'); c.beginPath(); c.ellipse(42, 9, 23, 27, 0, 0, 6.2832); c.fill();
    c.strokeStyle = tono('#a3493f'); c.lineWidth = 3.6; c.lineCap = 'round'; c.beginPath(); c.arc(-35, 19, 10, 0.4, 2.74); c.stroke(); c.beginPath(); c.arc(42, 15, 10, 0.4, 2.74); c.stroke();
    c.restore();
    brillo(1120, 130, 760, [255, 232, 160], 0.4);

    // Marta
    c.save(); c.translate(1570, 1235); c.scale(9.6, 9.6);
    persona(Object.assign({}, MARTA, { x: 0, y: 0, mira: -1, giro: -0.03, cabeza: 0.1 + Math.sin(t * 0.6) * 0.012, susto: 0, sinBrazos: 1, mano: [0, 0], atras: [0, 0] }), tono, t);
    c.restore();

    // la mesa
    poli('#e9d6b2', -2500, 848, 4500, 848, 4500, 908, -2500, 908);
    rect(-2500, 846, 7000, 5, 'rgba(120,66,36,.25)');
    rect(-2500, 906, 7000, 1800, '#fbefd8'); rect(-2500, 906, 7000, 8, 'rgba(120,66,36,.2)');
    rect(-2500, 946, 7000, 9, '#d56a58'); rect(-2500, 964, 7000, 4, '#d56a58');

    // ===== la mano con el mate: imagen preparada (img/mano_mate.png), en centímetros; 1 cm = 17 px
    var PX = 17, ce = Math.cos(0.22689), se = Math.sin(0.22689), CAJA = [-7.5, -8.5, 21, 12.5];
    // se ubica para que la pulsera quede 1,5 cm hacia el codo, después de la muñeca
    var bx = 8.7 + 1.5 * Math.cos(0.16), by = (-0.85 - 1.5 * Math.sin(0.16)) * ce - 3.7 * se;
    function lugar(x, y) { return [MUNECA.x + (x - bx) * PX, MUNECA.y - (y - by) * PX]; }
    var base = lugar(0, -4.6 * ce), borde = lugar(0, 5 * ce), esq = lugar(CAJA[0], CAJA[3]);
    // las sombras sobre la mesa, con el borde suave
    function apoyo(x, y, rx, ry, a) {
      c.save(); c.translate(x, y); c.scale(rx, ry); var q = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, 'rgba(84,40,24,' + a + ')'); q.addColorStop(0.55, 'rgba(84,40,24,' + a * 0.72 + ')'); q.addColorStop(1, 'rgba(84,40,24,0)');
      c.fillStyle = q; c.fillRect(-1, -1, 2, 2); c.restore();
    }
    apoyo(1440, 893, 350, 30, 0.34); apoyo(base[0] + 6, base[1] + 3, 96, 20, 0.52);
    // el vapor del mate
    c.lineCap = 'round';
    for (k = 0; k < 3; k++) {
      var sube = (t * 0.16 + k / 3) % 1, vx = borde[0] - 34 + k * 15 + Math.sin(t * 0.9 + k * 2) * 7, vy = borde[1] - 14;
      c.strokeStyle = 'rgba(255,255,255,' + (0.34 * Math.sin(Math.PI * sube)).toFixed(3) + ')'; c.lineWidth = 7 + 8 * sube;
      c.beginPath(); c.moveTo(vx, vy - 110 * sube); c.bezierCurveTo(vx + 18, vy - 20 - 110 * sube, vx - 18, vy - 38 - 110 * sube, vx + 4, vy - 62 - 110 * sube); c.stroke();
    }
    // el brazo, del hombro al codo
    var ex = MUNECA.x + 322 * Math.cos(m.giro), ey = MUNECA.y + 322 * Math.sin(m.giro) - 4;
    c.lineJoin = c.lineCap = 'round'; c.strokeStyle = tono('#2e656c'); c.lineWidth = 136; c.beginPath(); c.moveTo(1618, 660); c.lineTo(ex + 4, ey + 4); c.stroke();
    c.strokeStyle = tono('#38767d'); c.lineWidth = 122; c.beginPath(); c.moveTo(1616, 658); c.lineTo(ex, ey); c.stroke();
    // la imagen termina adentro de la manga
    if (manoMate.complete && manoMate.naturalWidth) {
      c.save(); c.save(); c.translate(MUNECA.x, MUNECA.y); c.rotate(m.giro); c.beginPath(); c.rect(-900, -700, 1090, 1500); c.restore(); c.clip();
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(manoMate, esq[0], esq[1], (CAJA[2] - CAJA[0]) * PX, (CAJA[3] - CAJA[1]) * PX); c.restore();
    }
    c.translate(MUNECA.x, MUNECA.y); c.rotate(m.giro);
    // la manga, con el puño
    c.fillStyle = tono('#3f8a91'); c.beginPath(); c.moveTo(128, -70); c.bezierCurveTo(190, -76, 260, -78, 316, -72); c.quadraticCurveTo(378, -40, 372, 22); c.quadraticCurveTo(356, 78, 296, 80); c.bezierCurveTo(230, 82, 180, 78, 128, 73); c.closePath(); c.fill();
    c.save(); c.clip(); g = c.createLinearGradient(0, -78, 0, 82); g.addColorStop(0, 'rgba(255,240,200,.2)'); g.addColorStop(0.4, 'rgba(255,240,200,0)'); g.addColorStop(1, 'rgba(16,56,64,.4)'); c.fillStyle = g; c.fillRect(100, -90, 300, 190);
    c.strokeStyle = 'rgba(22,74,82,.45)'; c.lineWidth = 5; [[214, -78, 236, -30, 214, 6], [276, 84, 256, 40, 286, 6]].forEach(function (z) { c.beginPath(); c.moveTo(z[0], z[1]); c.quadraticCurveTo(z[2], z[3], z[4], z[5]); c.stroke(); }); c.restore();
    c.fillStyle = tono('#4b9aa1'); c.beginPath(); c.moveTo(104, -60); c.quadraticCurveTo(128, -73, 152, -72); c.quadraticCurveTo(162, 0, 152, 75); c.quadraticCurveTo(128, 76, 104, 64); c.quadraticCurveTo(113, 0, 104, -60); c.fill();
    c.strokeStyle = 'rgba(22,74,82,.42)'; c.lineWidth = 2.4; for (k = 0; k < 11; k++) { c.beginPath(); c.moveTo(112, -52 + k * 10.6); c.lineTo(152, -58 + k * 11.8); c.stroke(); }

    // la sombra de la pulsera se achica y se marca a medida que baja
    var baja = suave(tramo(m.pone, 0.3, 0.58)), so = tramo(m.pone, 0.25, 0.45) * (0.12 + 0.26 * baja), rx = 84 - 44 * baja, ry = 88 - 34 * baja;
    if (so > 0) {
      c.save(); c.beginPath(); c.rect(-96, -44, 200, 90); c.clip();
      c.translate(26 * (1 - baja) + 2, 26 * (1 - baja) + 4); c.scale(rx, ry);
      g = c.createRadialGradient(0, 0, 0.35, 0, 0, 1); g.addColorStop(0, 'rgba(70,26,18,' + so.toFixed(3) + ')'); g.addColorStop(1, 'rgba(70,26,18,0)');
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    }
    // cuando se abrocha, sale una onda suave
    var on = tramo(m.pone, 0.82, 1);
    if (on > 0 && on < 1) for (k = 0; k < 2; k++) {
      var e = tramo(on, k * 0.18, 0.82 + k * 0.18);
      c.globalAlpha = 0.6 * Math.pow(1 - e, 2) * (e > 0 ? 1 : 0); c.strokeStyle = '#e5383f'; c.lineWidth = 2.6 * (1 - e) + 0.4; c.beginPath(); c.arc(0, 0, 56 + 96 * (1 - Math.pow(1 - e, 2)), 0, 6.2832); c.stroke();
    }
    // la luz de la cocina, más oscura en los bordes
    c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = 1;
    g = c.createRadialGradient(1180, 480, 420, 1180, 520, 1350); g.addColorStop(0, 'rgba(60,20,36,0)'); g.addColorStop(1, 'rgba(60,20,36,.6)');
    rect(0, 0, W, H, g);
    c.restore();
  }

  // ---------------------------------------------------------------- las dos escenas del "¿Cómo?"
  // Se dibujan una sola vez, con el mismo código de la historia, y se muestran en dos círculos
  var fotos = null;
  function sacarFotos(t) {
    var antes = Object.assign({}, E), lienzo = c;
    function foto(cambios, dibuja) {
      var m = document.createElement('canvas'); m.width = cv.width; m.height = cv.height;
      Object.assign(E, cambios); c = m.getContext('2d'); dibuja();
      Object.assign(E, antes); c = lienzo;
      return m;
    }
    paleta(19.67);
    fotos = { k: K,
      marta: foto({ div: 0, cae: 1, pul: 1, manga: 1, arco: 0 }, function () { cocina(0, 1, 1); }),
      hija: foto({ div: 1, hj: 1, sale: 0, tapa: 0, h: 19.67 }, function () { panelHija(0); }) };
    fotos.muneca = lugarMuneca.slice();
    paleta(E.h);
  }
  var IZQ = { x: 420, y: 440, r: 246, fx: 1262, fy: 822, fr: 246 }, DER = { x: 1500, y: 440, r: 246, fx: 1520, fy: 625, fr: 300 };
  function circulo(v, img, o, corre) {
    if (o <= 0) return;
    var r = v.r * (0.82 + 0.18 * o), z = v.fr * (1.06 - 0.06 * E.pal), x = v.x + corre;
    c.save(); c.globalAlpha = Math.min(1, o * 1.4);
    c.beginPath(); c.arc(x, v.y, r, 0, 6.2832); c.save(); c.clip();
    c.drawImage(img, (v.fx - z) * K, (v.fy - z) * K, z * 2 * K, z * 2 * K, x - r, v.y - r, r * 2, r * 2);
    c.restore(); c.strokeStyle = '#fffaf0'; c.lineWidth = 6; c.stroke(); c.restore();
  }

  // Un latido: dos golpes seguidos y una pausa. Se acelera antes de la revelación
  var fase = 0, latidos = 0, tAntes = 0, golpes = [], pulso = 0;
  function latir(t) {
    var dt = Math.min(0.1, Math.max(0, t - tAntes)); tAntes = t;
    if (E.negro < 0.9 || E.rev > 0.46) { fase = 0.5; golpes = []; return 0; }
    fase += dt * (0.86 + 1.25 * tramo(E.rev, 0, 0.44));
    if (fase >= 1) { fase -= 1; latidos++; golpes.push(t); if (golpes.length > 10) golpes.shift(); }
    return Math.max(Math.exp(-fase * 13), 0.7 * (fase > 0.2 ? Math.exp(-(fase - 0.2) * 13) : 0));
  }
  // "¿Cómo?": la calle se cierra y queda la luz roja de la pulsera. A la izquierda, Marta se cae; a la derecha, su hija
  // se entera a la misma hora. La luz sale de Marta y se detiene en el medio: lo que falta explicar es eso.
  // En la revelación, la luz se abre y queda brillando detrás de la pulsera que se arma
  function misterio(t) {
    var q = E.negro, r = E.rev, p = E.pal, b = pulso = latir(t);
    if (q <= 0) return;
    if (!fotos || fotos.k !== K) sacarFotos(t);
    c.setTransform(K, 0, 0, K, 0, 0);
    var v = enPantalla(VENT.x + 176, VENT.y + VENT.h - 14), cierra = suave(tramo(q, 0, 0.62)), R = 1700 * (1 - cierra) + 50;
    var g = c.createRadialGradient(v[0], v[1], R * 0.45, v[0], v[1], R);
    g.addColorStop(0, css([5, 5, 10], 0)); g.addColorStop(1, css([5, 5, 10], tramo(q, 0, 0.12)));
    rect(0, 0, W, H, g);
    rect(0, 0, W, H, css([5, 5, 10], suave(tramo(q, 0.48, 0.64))));

    // el lugar de la muñeca de Marta adentro del círculo
    var mx = IZQ.x + (fotos.muneca[0] - IZQ.fx) * IZQ.r / IZQ.fr, my = IZQ.y + (fotos.muneca[1] - IZQ.fy) * IZQ.r / IZQ.fr;
    var u = suave(tramo(q, 0.6, 1)), a = suave(tramo(r, 0, 0.26)), se_va = suave(tramo(r, 0, 0.11)), viaja = suave(tramo(p, 0.4, 0.66));
    circulo(IZQ, fotos.marta, suave(tramo(p, 0, 0.12)) * (1 - se_va), -130 * se_va);
    circulo(DER, fotos.hija, suave(tramo(p, 0.26, 0.38)) * (1 - se_va), 130 * se_va);

    var x = v[0] + (mx - v[0]) * u, y = v[1] + (my - v[1]) * u, w = 1 - viaja;
    // de la muñeca al medio, en una curva suave
    if (viaja > 0) { x = w * w * mx + 2 * w * viaja * 690 + viaja * viaja * 960; y = w * w * my + 2 * w * viaja * (my - 70) + viaja * viaja * IZQ.y; }
    y += 120 * a;
    // el camino: lleno hasta donde llegó la luz y con puntos donde todavía no se sabe qué pasa
    var camino = (1 - se_va), desdeX = IZQ.x + IZQ.r + 26, hastaX = DER.x - DER.r - 26;
    if (viaja > 0 && x > desdeX && camino > 0) {
      g = c.createLinearGradient(desdeX, 0, x, 0); g.addColorStop(0, 'rgba(255,92,98,0)'); g.addColorStop(1, 'rgba(255,92,98,.9)');
      c.globalAlpha = camino; c.strokeStyle = g; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(desdeX, IZQ.y); c.lineTo(x, y - 120 * a); c.stroke();
    }
    for (var k = 0; k < 9; k++) {
      c.globalAlpha = camino * 0.5 * suave(tramo(p, 0.64 + k * 0.014, 0.72 + k * 0.014)); c.fillStyle = '#fffaf0';
      c.beginPath(); c.arc(1026 + k * (hastaX - 1026) / 8, IZQ.y, 4, 0, 6.2832); c.fill();
    }
    c.globalAlpha = 1;

    var o = tramo(q, 0.1, 0.4) * (1 - 0.3 * viaja * (1 - a));
    brillo(x, y, 130 + 80 * b + (620 + 190 * b) * a, [255, 48, 56], (0.46 + 0.36 * b) * o * (1 - 0.4 * a));
    var polvo = a * (1 - tramo(r, 0.3, 0.46));
    if (polvo > 0) motas.forEach(function (m) {
      var an = m.a + t * m.v * 1.6, d = (m.d + 24 * b) * 2.4, s = m.s * 2.4;
      c.globalAlpha = polvo * 0.6 * Math.max(0, Math.sin(t * 0.7 + m.f));
      c.drawImage(tinte[0], x + Math.cos(an) * d * 1.4 - s, y + Math.sin(an) * d * 0.72 - s, s * 2, s * 2);
    });
    // cada latido larga una onda: chica mientras se pregunta y grande mientras se arma la pulsera
    c.strokeStyle = '#ff5c62';
    golpes.forEach(function (tg) {
      var e = (t - tg) / 1.9;
      if (e >= 1) return;
      c.globalAlpha = (0.16 * viaja + 0.34 * a) * Math.pow(1 - e, 2); c.lineWidth = 3 * (1 - e) + 1;
      c.beginPath(); c.arc(x, y, 26 + (70 + 900 * a) * (1 - Math.pow(1 - e, 2.2)), 0, 6.2832); c.stroke();
    });
    var s = (30 + 10 * b) * (1 - a);
    if (s > 1) { c.globalAlpha = tramo(q, 0.1, 0.4) * (1 - a); c.drawImage(tinte[0], x - s, y - s, s * 2, s * 2); }
    c.globalAlpha = 1;
  }

  // Las canchas del Kempes: 21 tribunas ovaladas que llenan las 12.000 luces
  function canchas() {
    var o = suave(tramo(E.kem, 0.45, 1)) * (1 - E.ido);
    if (o <= 0.01 || E.campo < 0.5) return;
    c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = o;
    for (var i = 0; i < KEMPES.n; i++) {
      var p = centroCancha(i);
      c.fillStyle = '#173f38'; c.beginPath(); c.ellipse(p[0], p[1], KEMPES.rx * 0.5, KEMPES.ry * 0.5, 0, 0, 6.2832); c.fill();
      redondo(p[0] - 42, p[1] - 15, 84, 30, 2, '#2c6b52');
      c.strokeStyle = 'rgba(255,250,240,.6)'; c.lineWidth = 1.2; c.beginPath(); c.rect(p[0] - 42, p[1] - 15, 84, 30); c.moveTo(p[0], p[1] - 15); c.lineTo(p[0], p[1] + 15); c.moveTo(p[0] + 6, p[1]); c.arc(p[0], p[1], 6, 0, 6.2832); c.stroke();
    }
    c.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- cuadro
  var K = 1;
  function tamano(escala) {
    K = Math.max(0.5, Math.min(2, escala * (window.devicePixelRatio || 1)));
    cv.width = Math.round(W * K); cv.height = Math.round(H * K);
    // se prepara de entrada, para que no se trabe al usarlo
    quieto.width = cv.width; quieto.height = cv.height; guardado = '';
    pincelQuieto.drawImage(cv, 0, 0); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(quieto, 0, 0);
  }
  // En el final, cuando la cámara ya se quedó quieta, el barrio se guarda como imagen y no se vuelve a dibujar
  var quieto = document.createElement('canvas'), pincelQuieto = quieto.getContext('2d', { alpha: false }), guardado = '';
  function dibujar(t) {
    T = t;
    var clave = E.logo >= 0.63 ? [K, E.x, E.y, E.z, E.h, E.dos].map(function (v) { return v.toFixed(4); }).join() : '';
    if (clave && clave === guardado) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(quieto, 0, 0); cierre(t); return; }
    guardado = '';
    paleta(E.h);
    AX = corte() / 2;
    var dividida = E.div > 0.001;
    if (dividida) { c.setTransform(K, 0, 0, K, 0, 0); c.save(); c.beginPath(); c.rect(0, 0, corte(), H); c.clip(); }
    // para entrar a la cocina, la cámara se acerca a la ventana hasta pasar del otro lado
    var camX = E.x, camY = E.y, camZ = E.z, entra = suave(E.coc);
    if (entra > 0) { E.z *= Math.pow(2.5, entra); E.x += (VENT.x + 150 - E.x) * entra; E.y += (VENT.y + 108 - E.y) * entra; }
    if (E.campo < 0.17 && E.negro < 0.8 && E.coc < 1) {
      cielo(t); sierras();
      dibujarCapa(lejos, 0.35, P.lejos, 830);
      dibujarCapa(medios, 0.6, P.cerca, 870);
      camara(1);
      var izq = E.x - 960 / E.z - 420, der = E.x + 960 / E.z + 420;
      fila.forEach(function (b) { if (b.x + b.w > izq && b.x < der) casaComun(b); });
      casaMarta(t); casaHija(t); calle();
      var on = tramo(P.osc, 0.5, 0.66);
      [-560, 60, 700, 1530, 2180, 3080, 3700].forEach(function (x) { if (x > izq && x < der) { farol(x, on); polillas(x, on, t); } });
      [-240, 420, 1900, 2460, 3320].forEach(function (x, i) { if (x > izq && x < der) arbol(x, SUELO + 22, 0.92 + (i % 3) * 0.1, i % 2 ? '#6f9460' : '#527f5c'); });
      gato(1268, SUELO + 29, t, tramo(P.osc, 0.86, 0.93));
      gente(t); auto(); transito(t); senal(t);
    }
    E.x = camX; E.y = camY; E.z = camZ;
    if (E.negro < 0.8) {
      cocina(t, E.cae, suave(tramo(E.coc, 0.48, 0.64)));
      var luzEntra = Math.sin(Math.PI * tramo(E.coc, 0.16, 1));
      if (E.coc > 0.16 && E.coc < 1) {
        c.setTransform(K, 0, 0, K, 0, 0); c.save(); c.beginPath(); c.rect(0, 0, corte(), H); c.clip();
        rect(0, 0, W, H, css([255, 226, 158], Math.min(1, Math.pow(luzEntra, 1.6) * 1.06))); c.restore();
      }
    }
    if (dividida) { c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = E.div; sombraTexto(0, corte()); c.globalAlpha = 1; c.restore(); panelHija(t); hilo(t); }
    campo(t);
    vela(t); brazoDeCerca(t);
    misterio(t);
    if (clave) {
      if (quieto.width !== cv.width || quieto.height !== cv.height) { quieto.width = cv.width; quieto.height = cv.height; }
      pincelQuieto.drawImage(cv, 0, 0); guardado = clave;
    }
    cierre(t);
    espera(t);
  }

  window.Barrio = { E: E,
    // cuántas de las 12.000 luces se prendieron hasta ahora
    luces: function () { return encendidas; },
    // 0 de día, casi 1 de noche
    oscuridad: function () { return P.osc; },
    // true cuando el fondo es claro y el texto tiene que ser oscuro
    esDeDia: function () { return P.osc < 0.34 && E.campo < 0.2 && E.negro < 0.3; },
    // cuántos latidos hubo en el misterio
    latidos: function () { return latidos; },
    // la fuerza del latido en este momento, de 0 a 1
    pulso: function () { return pulso; },
    // dónde va la pulsera 3D cuando se ve el brazo de cerca
    brazo: lugarBrazo,
    dibujar: dibujar, tamano: tamano, tramo: tramo, suave: suave };
})();
