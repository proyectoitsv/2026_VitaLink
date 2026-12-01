/* VitaLink · Las 12.000 luces en 3D. Cada una representa a 100 personas.
   Son siempre las mismas: primero una ciudad de noche, después un Kempes lleno y al final 21.
   Expone window.Luces con:
     mover(destino, seg)  → lleva cada valor hasta su destino en esa cantidad de segundos (0: al instante)
                            ciudad: cuántas luces se prendieron y cuánto subió la cámara (0‥1)
                            uno: se llena el primer estadio · todos: se llenan los 21
                            apaga: se apagan todas, menos la de Marta
     cuadro(ahora)        → dibuja. Devuelve { n: luces prendidas, llenos: estadios llenos }
     activa               → si es false, no dibuja */
(function () {
  'use strict';
  var W = 1920, H = 1080, N = 12000, POR = 570, EST = 21, TAU = Math.PI * 2;
  var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  var lienzo = renderer.domElement, sola = document.getElementById('sola');
  document.getElementById('luces').appendChild(lienzo);
  var escena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, W / H, 1, 9000);

  function tramo(x, a, b) { return Math.min(1, Math.max(0, (x - a) / (b - a))); }
  function suave(x) { return x * x * (3 - 2 * x); }
  function mas(x) { return x * x * x * (x * (x * 6 - 15) + 10); }
  var semilla = 20221;
  function azar() { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; }

  // ---------- la ciudad: luces a los lados de las calles, hasta el horizonte. La primera es la de Marta
  var puntos = [{ x: 0, y: 0, z: 0, d: -1 }], GIRO = 0.31, CUADRA = 27;
  while (puntos.length < N) {
    // la misma cantidad de luces cerca que lejos: si no, casi todas quedarían en el horizonte
    var lejos = 300 * Math.pow(4300 / 300, Math.pow(azar(), 0.92)), z = 400 - lejos, x = (azar() * 2 - 1) * lejos * 0.74;
    var a = x * Math.cos(GIRO) - z * Math.sin(GIRO), b = x * Math.sin(GIRO) + z * Math.cos(GIRO);
    if (azar() < 0.5) a = Math.round(a / CUADRA) * CUADRA + (azar() < 0.5 ? 2.4 : -2.4); else b = Math.round(b / CUADRA) * CUADRA + (azar() < 0.5 ? 2.4 : -2.4);
    x = a * Math.cos(GIRO) + b * Math.sin(GIRO); z = -a * Math.sin(GIRO) + b * Math.cos(GIRO);
    var d = Math.sqrt(x * x + z * z);
    if (d < 9) continue;
    // a lo lejos, el terreno se levanta un poco
    var y = 95 * suave(tramo(-z, 900, 3900)) * (0.5 + 0.5 * Math.sin(x * 0.0017 + 1.2) * Math.cos(z * 0.0011));
    puntos.push({ x: x, y: y, z: z, d: Math.log(1 + d / 14) + azar() * 1.1 });
  }
  puntos.sort(function (p, q) { return p.d - q.d; });

  // ---------- los estadios: 7 por fila. El del medio es el primero que se llena
  var centros = [];
  for (var f = 0; f < 3; f++) for (var c = 0; c < 7; c++) centros.push({ x: (c - 3) * 158, z: -150 + (f - 1) * 205, o: Math.abs(c - 3) + Math.abs(f - 1) * 1.3 + (c < 3 ? 0.1 : 0) + (f < 1 ? 0.2 : 0) });
  centros.sort(function (p, q) { return p.o - q.o; });
  // asientos repartidos en dos bandejas, siempre a la misma distancia
  var FILAS = [];
  for (f = 0; f < 11; f++) { var alta = f > 5 ? 1 : 0; FILAS.push({ a: 37 + f * 2.25 + alta * 1.6, b: 24.5 + f * 2.15 + alta * 1.6, y: 2 + f * 1.0 + alta * 2.2 }); }
  function perimetro(r) { return Math.PI * (3 * (r.a + r.b) - Math.sqrt((3 * r.a + r.b) * (r.a + 3 * r.b))); }
  var largo = FILAS.reduce(function (s, r) { return s + perimetro(r); }, 0), asientos = [];
  for (var i = 0; i < POR; i++) {
    var s = (i + 0.5) / POR * largo, k = 0;
    while (s > perimetro(FILAS[k])) s -= perimetro(FILAS[k++]);
    var ang = s / perimetro(FILAS[k]) * TAU + k * 0.7;
    asientos.push({ x: FILAS[k].a * Math.cos(ang), y: FILAS[k].y, z: FILAS[k].b * Math.sin(ang) });
  }
  // al primer estadio van las luces más cercanas; al resto, mezcladas
  var reparto = [];
  for (i = POR; i < N; i++) reparto.push(i);
  for (i = reparto.length - 1; i > 0; i--) { var j = Math.floor(azar() * (i + 1)), t = reparto[i]; reparto[i] = reparto[j]; reparto[j] = t; }
  var deQue = new Int16Array(N).fill(-1);
  for (i = 0; i < POR; i++) deQue[i] = i;
  reparto.forEach(function (p, n) { if (n < POR * (EST - 1)) deQue[p] = POR + n; });

  var pos = new Float32Array(N * 3), des = new Float32Array(N * 3), dat = new Float32Array(N * 4);
  for (i = 0; i < N; i++) {
    var p = puntos[i], q = deQue[i], e = q < 0 ? -1 : Math.floor(q / POR), as = q < 0 ? p : asientos[q % POR], ce = q < 0 ? { x: 0, z: 0 } : centros[e];
    pos.set([p.x, p.y, p.z], i * 3); des.set([as.x + ce.x, as.y, as.z + ce.z], i * 3);
    dat.set([i, e, azar(), azar()], i * 4);
  }
  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('destino', new THREE.BufferAttribute(des, 3));
  geo.setAttribute('dato', new THREE.BufferAttribute(dat, 4));   // orden, estadio y dos números al azar
  var U = { t: { value: 0 }, luces: { value: 1 }, uno: { value: 0 }, todos: { value: 0 }, apaga: { value: 0 }, escala: { value: 1 } };
  var material = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: [
      'attribute vec3 destino; attribute vec4 dato;',
      'uniform float t, luces, uno, todos, apaga, escala; varying vec3 color; varying float nucleo;',
      'float ease(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }',
      'void main() {',
      '  float est = dato.y, r = dato.z, r2 = dato.w;',
      '  float g = est < -.5 ? 0. : est < .5 ? uno : clamp((todos - (est - 1.) / 20. * .5) / .5, 0., 1.);',
      '  float m = ease((g - r * .42) / .58);',
      '  vec3 p = mix(position, destino, m);',
      // el vuelo: suben, giran un poco y bajan a su asiento
      '  float v = sin(3.14159 * m);',
      '  p += v * vec3(26. * sin(r2 * 40.), 34. + 70. * r2, 26. * cos(r2 * 40.));',
      '  float prende = clamp(luces - dato.x, 0., 1.);',
      '  float titila = .8 + .2 * sin(t * (1. + 2.2 * r) + r2 * 40.);',
      '  float o = prende * titila * (1. + .7 * v);',
      // mientras se llena el primero, la ciudad queda de fondo
      '  o *= mix(1., .3, uno * (1. - todos) * (1. - m));',
      // las de la ciudad que quedan debajo del primer estadio no se ven
      '  o *= 1. - smoothstep(.2, .7, uno) * (1. - m) * (1. - smoothstep(.98, 1.2, length((position.xz - vec2(0., -150.)) / vec2(64., 54.))));',
      '  if (est < -.5) o *= 1. - smoothstep(0., .3, todos);',
      '  o *= 1. - smoothstep(r2 * .8, r2 * .8 + .2, apaga);',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.);',
      '  float dist = -mv.z, px = escala * 1483. * 4.3 / max(dist, 1.);',
      '  float chica = escala * 3.1;',
      // las más lejanas no se achican más: se ven más tenues
      '  o *= px < chica ? mix(.45, 1., px / chica) : 1.;',
      '  gl_PointSize = clamp(px, chica, escala * 74.) * (.85 + .3 * r);',
      '  nucleo = smoothstep(3., 16., px / escala);',
      '  color = mix(vec3(1., .67, .28), vec3(1., .87, .62), r2 * r2) * o;',
      '  if (o < .004 || dist < 2.) gl_PointSize = 0.;',
      '  gl_Position = projectionMatrix * mv;',
      '}'].join('\n'),
    fragmentShader: [
      'varying vec3 color; varying float nucleo;',
      'void main() {',
      '  float d = length(gl_PointCoord - .5) * 2.;',
      '  if (d > 1.) discard;',
      '  float halo = pow(1. - d, 2.6) * .62, centro = smoothstep(.36, .12, d);',
      '  gl_FragColor = vec4(color * mix(1. - d * d, halo, nucleo) + (color + vec3(.2, .2, .16) * color.r) * centro * mix(.5, 1., nucleo), 0.);',
      '}'].join('\n')
  });
  var nube = new THREE.Points(geo, material);
  nube.frustumCulled = false; nube.renderOrder = 5;
  escena.add(nube);

  // ---------- los estadios por dentro: tribuna, bandejas y cancha
  function anillo(a1, b1, y1, a2, b2, y2, c1, c2) {
    var v = [], col = [], ind = [], n = 96, A = new THREE.Color(c1), B = new THREE.Color(c2);
    for (var k = 0; k <= n; k++) {
      var an = k / n * TAU;
      v.push(a1 * Math.cos(an), y1, b1 * Math.sin(an), a2 * Math.cos(an), y2, b2 * Math.sin(an));
      col.push(A.r, A.g, A.b, B.r, B.g, B.b);
      if (k < n) ind.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    var ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); ge.setIndex(ind);
    return ge;
  }
  function elipse(a, b, y) { var v = []; for (var k = 0; k <= 96; k++) v.push(new THREE.Vector3(a * Math.cos(k / 96 * TAU), y, b * Math.sin(k / 96 * TAU))); return new THREE.BufferGeometry().setFromPoints(v); }
  function camino(l) { return new THREE.BufferGeometry().setFromPoints(l.map(function (w) { return new THREE.Vector3(w[0], 0.5, w[1]); })); }
  var F0 = FILAS[0], F5 = FILAS[5], F6 = FILAS[6], F10 = FILAS[10];
  var formas = [
    anillo(F0.a - 2, F0.b - 2, 0.6, F5.a + 1, F5.b + 1, F5.y, '#141a3c', '#1b2350'),
    anillo(F6.a - 1, F6.b - 1, F6.y - 0.6, F10.a + 2, F10.b + 2, F10.y + 0.6, '#1a2250', '#26306a'),
    anillo(F10.a + 2, F10.b + 2, F10.y + 0.6, F10.a + 3.4, F10.b + 3.4, 0, '#39447f', '#0c1230')
  ];
  var pasto = (function () {
    // franjas de pasto
    var v = [], col = [], a = new THREE.Color('#1f6b45'), b2 = new THREE.Color('#2a8054');
    for (var k = 0; k < 12; k++) {
      var x0 = -27 + k * 4.5, x1 = x0 + 4.5, cc = k % 2 ? a : b2;
      [[x0, -17], [x0, 17], [x1, 17], [x0, -17], [x1, 17], [x1, -17]].forEach(function (w) { v.push(w[0], 0.3, w[1]); col.push(cc.r, cc.g, cc.b); });
    }
    var ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return ge;
  })();
  var circulo = []; for (k = 0; k <= 40; k++) circulo.push([5 * Math.cos(k / 40 * TAU), 5 * Math.sin(k / 40 * TAU)]);
  var rayas = [camino([[-25, -15], [25, -15], [25, 15], [-25, 15], [-25, -15]]), camino([[0, -15], [0, 15]]), camino(circulo),
    camino([[-25, -8], [-17, -8], [-17, 8], [-25, 8]]), camino([[25, -8], [17, -8], [17, 8], [25, 8]])];
  var bordes = [elipse(F0.a - 2, F0.b - 2, 1.4), elipse(F5.a + 1, F5.b + 1, F5.y), elipse(F10.a + 2, F10.b + 2, F10.y + 0.6)];
  var estadios = centros.map(function (w) {
    var g = new THREE.Group(), mats = [];
    function mat(m, o) { m.transparent = true; m.userData.o = o; mats.push(m); return m; }
    var mt = mat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.96), mp = mat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.85);
    var mr = mat(new THREE.LineBasicMaterial({ color: 0xfffaf0 }), 0.6), mb = mat(new THREE.LineBasicMaterial({ color: 0x6f7cc0 }), 0.8);
    formas.forEach(function (x) { g.add(new THREE.Mesh(x, mt)); });
    g.add(new THREE.Mesh(pasto, mp));
    rayas.forEach(function (x) { g.add(new THREE.Line(x, mr)); });
    bordes.forEach(function (x) { g.add(new THREE.Line(x, mb)); });
    g.position.set(w.x, 0, w.z); g.visible = false;
    escena.add(g);
    return { g: g, mats: mats };
  });

  // ---------- la cámara. "corre" mueve la imagen en la pantalla, en px
  var S0 = centros[0];
  var VISTAS = {
    marta: { p: [0, 12, 32], m: [0, 0, 0], corre: [0, 0] },
    ciudad: { p: [0, 150, 400], m: [0, 112, 0], corre: [0, 0] },
    uno: { p: [S0.x, 138, S0.z + 148], m: [S0.x, 2, S0.z], corre: [390, 10] },
    todos: { p: [S0.x, 868, S0.z + 627], m: [S0.x, 0, S0.z], corre: [0, 74] }
  };
  var ojo = new THREE.Vector3(), mira = new THREE.Vector3(), tmp = new THREE.Vector3();
  function camara(t) {
    var v = VISTAS.marta, o = [v.p.slice(), v.m.slice(), v.corre.slice()];
    function hacia(n, q, sube) {
      var w = VISTAS[n], l = [w.p, w.m, w.corre];
      for (var a = 0; a < 3; a++) for (var b = 0; b < l[a].length; b++) o[a][b] += (l[a][b] - o[a][b]) * q;
      if (sube) o[0][1] += Math.sin(Math.PI * q) * sube;
    }
    // sale despacio desde la luz de Marta y después se eleva cada vez más rápido
    var c = mas(tramo(E.ciudad, 0, 1));
    hacia('ciudad', 1 - Math.pow(1 - c, 1.35));
    o[2][1] += 230 * Math.pow(Math.sin(Math.PI * Math.pow(c, 0.8)), 2);   // mientras sube, las luces no tapan la frase
    hacia('uno', mas(tramo(E.uno, 0, 0.9)), 60);
    hacia('todos', mas(tramo(E.todos, 0, 0.8)));
    ojo.fromArray(o[0]); mira.fromArray(o[1]);
    // apenas gira alrededor del estadio, así nunca queda quieta
    var g = 0.11 * Math.sin(t * 0.22) * mas(E.uno) * (1 - 0.75 * mas(E.todos));
    tmp.copy(ojo).sub(mira).applyAxisAngle(THREE.Object3D.DEFAULT_UP || new THREE.Vector3(0, 1, 0), g);
    cam.position.copy(mira).add(tmp); cam.lookAt(mira);
    cam.setViewOffset(W, H, -o[2][0], -o[2][1], W, H);
    cam.updateMatrixWorld();
  }

  // ---------- valores que cambian con el tiempo
  var E = { ciudad: 0, uno: 0, todos: 0, apaga: 0 }, viajes = {}, quedoSola = 0;
  function mover(destino, seg) {
    for (var k in destino) {
      if (!seg) { E[k] = destino[k]; delete viajes[k]; }
      else if (E[k] !== destino[k]) viajes[k] = { de: E[k], a: destino[k], t0: performance.now(), s: seg };
    }
  }

  // cuántas luces hay prendidas: el mismo ritmo con el que se prende la gente en "Publico general"
  function cuantas(x) { return 1 + (N - 1) * (1 - Math.pow(1 - x, 2.2)); }

  // la luz de Marta sola. Es igual a la que dibuja barrio.js, para pasar de una a la otra sin que se note
  function ponerSola(t) {
    var o = 1 - tramo(E.ciudad, 0.05, 0.2), x = 960, y = 540;
    if (E.apaga > 0) {
      var q = mas(tramo(E.apaga, 0.3, 1));
      tmp.set(des[0], des[1], des[2]).project(cam);
      x = (tmp.x + 1) / 2 * W; y = (1 - tmp.y) / 2 * H;
      x += (960 - x) * q; y += (150 - y) * q; o = suave(tramo(E.apaga, 0.12, 0.4));
    }
    var respira = 0.5 + 0.5 * Math.sin(t * 1.25);
    sola.style.opacity = o.toFixed(3);
    sola.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + (0.86 + 0.28 * respira).toFixed(4) + ')';
  }

  function cuadro(ahora) {
    for (var k in viajes) {
      var v = viajes[k], f = Math.min(1, Math.max(0, (performance.now() - v.t0) / 1000 / v.s));
      E[k] = v.de + (v.a - v.de) * f;
      if (f >= 1) delete viajes[k];
    }
    var t = ahora / 1000, x = tramo(E.ciudad, 0.7 / 6.7, 1), llenos = 0;   // espera 0,7 s y cuenta durante 6
   
    U.t.value = t; U.luces.value = cuantas(x); U.uno.value = E.uno; U.todos.value = E.todos; U.apaga.value = E.apaga;
    estadios.forEach(function (s, n) {
      var g = n ? tramo(E.todos, (n - 1) / 20 * 0.5, (n - 1) / 20 * 0.5 + 0.5) : E.uno;
      if (g > 0.86) llenos++;
      var o = suave(tramo(g, 0.1, 0.6)) * (1 - suave(tramo(E.apaga, 0, 0.5)));
      s.g.visible = o > 0.005;
      if (s.g.visible) s.mats.forEach(function (m) { m.opacity = m.userData.o * o; });
    });
    camara(t);
    ponerSola(t);
    renderer.render(escena, cam);
    return { x: x, n: Math.floor(U.luces.value + 1e-6), llenos: llenos, cielo: suave(tramo(E.ciudad, 0.5, 0.9)) * (1 - suave(tramo(E.uno, 0, 0.22))) };
  }

  function tamano(escala) {
    var r = Math.min(2, Math.max(0.5, escala * (window.devicePixelRatio || 1)));
    renderer.setPixelRatio(r); renderer.setSize(W, H, false);
    lienzo.style.width = W + 'px'; lienzo.style.height = H + 'px';
    U.escala.value = r;
  }

  // dibuja todo una vez, sin que se vea, para que no se trabe al aparecer
  tamano(1);
  estadios.forEach(function (s) { s.g.visible = true; });
  camara(0); renderer.render(escena, cam);
  estadios.forEach(function (s) { s.g.visible = false; });
  renderer.clear();

  window.Luces = { E: E, mover: mover, cuadro: cuadro, tamano: tamano, activa: false };
})();
