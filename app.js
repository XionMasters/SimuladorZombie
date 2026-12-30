'use strict';
(() => {
  const { Simulacion, E, M, METAS, RASGOS } = Motor;
  const $ = id => document.getElementById(id);
  const ESTADOS = [
    { n: 'Sanos', uno: 'Sin contagio', c: '#2563b8' }, { n: 'Mordidos', uno: 'Con una mordida', c: '#d98a00' },
    { n: 'Zombis', uno: 'Zombi', c: '#c22455' }, { n: 'Muertos', uno: 'Sin vida', c: '#7d8894' }, { n: 'Evacuados', uno: 'Fuera de la ciudad', c: '#3a9d78' },
  ];
  const ORDEN = [E.SANO, E.MORDIDO, E.ZOMBI, E.EVACUADO, E.MUERTO];
  const lienzo = $('mapa'), g = lienzo.getContext('2d'), fondo = document.createElement('canvas');
  let mapa = null, sim = null, titulo = '', origen = null, centro = null;
  let vista = { x: 0, y: 0, k: 1 }, sucio = true, corriendo = false, vel = 60, herramienta = null, elegido = -1, edificio = -1, deuda = 0;

  const el = (tag, props = {}, ...hijos) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...hijos.filter(h => h !== null && h !== undefined));
    return e;
  };
  const num = v => v.toLocaleString('es-AR');
  let relojAviso;
  function aviso(texto, fijo) {
    clearTimeout(relojAviso);
    $('aviso').textContent = texto; $('aviso').hidden = !texto;
    if (!fijo) relojAviso = setTimeout(() => { $('aviso').hidden = true; }, 4500);
  }

  /* ---------- mapa ---------- */
  function medidas() {
    const r = lienzo.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = fondo.width = w; lienzo.height = fondo.height = h; sucio = true; }
    return d;
  }
  function encuadrar() {
    medidas();
    vista = { x: 0, y: 0, k: Math.min(lienzo.width, lienzo.height) / (mapa.radio * 2.15) }; sucio = true;
  }
  const px = x => (x - vista.x) * vista.k + lienzo.width / 2, py = y => (y - vista.y) * vista.k + lienzo.height / 2;
  function trazo(c, p, cerrado) {
    c.moveTo(px(p[0]), py(p[1]));
    for (let i = 2; i < p.length; i += 2) c.lineTo(px(p[i]), py(p[i + 1]));
    if (cerrado) c.closePath();
  }
  function dibujarFondo() {
    const c = fondo.getContext('2d'), k = vista.k;
    c.fillStyle = '#e6eaee'; c.fillRect(0, 0, fondo.width, fondo.height);
    if (!mapa) return;
    c.lineJoin = c.lineCap = 'round';
    const llenar = (lista, color) => { c.fillStyle = color; c.beginPath(); for (const p of lista) if (p.length > 4) trazo(c, p, true); c.fill('evenodd'); };
    llenar(mapa.verde, '#cfe0cb'); llenar(mapa.agua, '#aecbe2');
    c.strokeStyle = '#aecbe2';
    for (const r of mapa.rios) { c.lineWidth = Math.max(1, r.ancho * k); c.beginPath(); trazo(c, r.p); c.stroke(); }
    for (const [mas, color] of [[2.5, '#c4ccd4'], [0, '#ffffff']]) {
      c.strokeStyle = color;
      for (const q of mapa.calles) { c.lineWidth = Math.max(mas ? 2 : 1, (q.ancho + mas) * k); c.beginPath(); trazo(c, q.p); c.stroke(); }
    }
    const tonos = ['#d3dae1', '#c5ced8', '#cdd2e0', '#d9dcdf'];
    for (let t = 0; t < 4; t++) {
      c.fillStyle = tonos[t]; c.beginPath();
      for (const e of mapa.edificios) if (e.tipo === t) trazo(c, e.p, true);
      c.fill();
    }
    // Nombres de calle al acercarse
    if (k > 1.6) {
      c.font = `${Math.round(11 * (window.devicePixelRatio || 1))}px Bahnschrift, "Segoe UI", sans-serif`; c.fillStyle = '#536170'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const puestos = [];
      for (const q of mapa.calles) {
        if (!q.nombre) continue;
        let m = 0, l = 0;
        for (let i = 0; i + 3 < q.p.length; i += 2) { const d = Math.hypot(q.p[i + 2] - q.p[i], q.p[i + 3] - q.p[i + 1]); if (d > l) { l = d; m = i; } }
        if (l * k < c.measureText(q.nombre).width + 10) continue;
        const x = px((q.p[m] + q.p[m + 2]) / 2), y = py((q.p[m + 1] + q.p[m + 3]) / 2);
        if (x < 0 || y < 0 || x > fondo.width || y > fondo.height || puestos.some(o => o[2] === q.nombre && Math.hypot(o[0] - x, o[1] - y) < 260)) continue;
        puestos.push([x, y, q.nombre]);
        let a = Math.atan2(q.p[m + 3] - q.p[m + 1], q.p[m + 2] - q.p[m]);
        if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
        c.save(); c.translate(x, y); c.rotate(a); c.fillText(q.nombre, 0, 0); c.restore();
      }
    }
  }
  function cartelito(texto, x, y, color) {
    const d = window.devicePixelRatio || 1;
    g.font = `600 ${12 * d}px Bahnschrift, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(texto).width + 12 * d;
    g.fillStyle = color; g.fillRect(x - w / 2, y - 10 * d, w, 20 * d); g.fillStyle = '#fff'; g.fillText(texto, x, y + d * 0.5);
  }
  function dibujar() {
    const d = medidas();
    if (sucio) { dibujarFondo(); sucio = false; }
    g.drawImage(fondo, 0, 0);
    if (!mapa) return;
    if (!sim) {
      if (origen) { g.strokeStyle = ESTADOS[2].c; g.lineWidth = 3 * d; g.beginPath(); g.arc(px(origen.x), py(origen.y), 11 * d, 0, 7); g.stroke(); cartelito('Empieza acá', px(origen.x), py(origen.y) - 26 * d, ESTADOS[2].c); }
      return;
    }
    const s = sim, W = lienzo.width, H = lienzo.height;
    g.fillStyle = '#c2245555'; g.beginPath();
    for (let b = 0; b < s.nE; b++) if (s.puerta[b] <= 0) trazo(g, mapa.edificios[b].p, true);
    g.fill();
    if (edificio >= 0 && edificio < s.nE) { g.strokeStyle = '#14386b'; g.lineWidth = 2.5 * d; g.beginPath(); trazo(g, mapa.edificios[edificio].p, true); g.stroke(); }
    const r = Math.max(1.7 * d, Math.min(5 * d, 1.5 * vista.k));
    for (const est of [E.SANO, E.MORDIDO, E.ZOMBI]) {
      g.fillStyle = ESTADOS[est].c; g.beginPath();
      const q = est === E.ZOMBI ? r * 1.6 : r;
      for (let i = 0; i < s.N; i++) {
        if (s.estado[i] !== est || s.dentro[i] >= 0) continue;
        // Desplazamiento fijo para que no se superpongan sobre el eje de la calle.
        const x = px(s.x[i] + (i % 7 - 3) * 0.7), y = py(s.y[i] + (i % 5 - 2) * 0.9);
        if (x < -9 || y < -9 || x > W + 9 || y > H + 9) continue;
        if (est === E.ZOMBI) { g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.closePath(); }
        else if (r < 2.4) g.rect(x - q, y - q, q * 2, q * 2);
        else { g.moveTo(x + q, y); g.arc(x, y, q, 0, 6.3); }
      }
      g.fill();
    }
    for (const b of s.barricadas) { g.save(); g.translate(px(b.x), py(b.y)); g.rotate(b.ang); g.fillStyle = '#1a2531'; g.fillRect(-3 * d, -Math.max(7 * d, 6 * vista.k), 6 * d, Math.max(14 * d, 12 * vista.k)); g.restore(); }
    for (const p of s.patrullas) {
      g.strokeStyle = '#1a253188'; g.lineWidth = d; g.setLineDash([5 * d, 5 * d]); g.beginPath(); g.arc(px(p.x), py(p.y), 70 * vista.k, 0, 7); g.stroke(); g.setLineDash([]);
      cartelito(`Patrulla: ${p.bajas}`, px(p.x), py(p.y), '#1a2531');
    }
    for (const f of s.refugios) cartelito(s.puerta[f.b] <= 0 ? 'Refugio caído' : `Refugio ${s.ocup[f.b].length}/${f.cupo}`, px(f.x), py(f.y), s.puerta[f.b] <= 0 ? '#9c1840' : '#1f6b50');
    if (elegido >= 0 && s.estado[elegido] <= E.ZOMBI) {
      const x = px(s.x[elegido]), y = py(s.y[elegido]);
      g.lineWidth = 1.5 * d; g.strokeStyle = '#14386b99';
      for (let k = 0; k < s.famTam[elegido]; k++) {
        const j = s.famIni[elegido] + k;
        if (j !== elegido && s.estado[j] <= E.ZOMBI) { g.beginPath(); g.moveTo(x, y); g.lineTo(px(s.x[j]), py(s.y[j])); g.stroke(); }
      }
      g.lineWidth = 3 * d; g.strokeStyle = '#14386b'; g.beginPath(); g.arc(x, y, 11 * d, 0, 7); g.stroke();
      cartelito(s.pila(elegido), x, y - 25 * d, '#14386b');
    }
  }

  /* ---------- puntero ---------- */
  const punto = ev => {
    const r = lienzo.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    return { x: ((ev.clientX - r.left) * d - lienzo.width / 2) / vista.k + vista.x, y: ((ev.clientY - r.top) * d - lienzo.height / 2) / vista.k + vista.y };
  };
  let arrastre = null;
  lienzo.addEventListener('pointerdown', ev => { arrastre = { cx: ev.clientX, cy: ev.clientY, x: vista.x, y: vista.y, movio: false }; lienzo.setPointerCapture(ev.pointerId); });
  lienzo.addEventListener('pointermove', ev => {
    if (!arrastre) return;
    const d = window.devicePixelRatio || 1, dx = ev.clientX - arrastre.cx, dy = ev.clientY - arrastre.cy;
    if (Math.hypot(dx, dy) > 4) arrastre.movio = true;
    if (arrastre.movio) { vista.x = arrastre.x - dx * d / vista.k; vista.y = arrastre.y - dy * d / vista.k; sucio = true; }
  });
  lienzo.addEventListener('pointercancel', () => { arrastre = null; });
  lienzo.addEventListener('pointerup', ev => { const a = arrastre; arrastre = null; if (a && !a.movio && mapa) tocar(punto(ev)); });
  function acercar(f, p) {
    const k = Math.min(30, Math.max(0.1, vista.k * f));
    if (p) { vista.x = p.x - (p.x - vista.x) * vista.k / k; vista.y = p.y - (p.y - vista.y) * vista.k / k; }
    vista.k = k; sucio = true;
  }
  lienzo.addEventListener('wheel', ev => { ev.preventDefault(); acercar(Math.exp(-ev.deltaY * 0.0015), punto(ev)); }, { passive: false });
  lienzo.addEventListener('keydown', ev => {
    const p = 60 / vista.k, m = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[ev.key];
    if (m) { vista.x += m[0]; vista.y += m[1]; sucio = true; ev.preventDefault(); }
    else if (ev.key === '+') acercar(1.3); else if (ev.key === '-') acercar(1 / 1.3);
    else if (ev.key === 'Escape') usar(null);
  });
  $('mas').onclick = () => acercar(1.4); $('menos').onclick = () => acercar(1 / 1.4);

  function tocar(p) {
    if (!sim) {
      if (Math.hypot(p.x, p.y) > mapa.radio) return aviso('Elegí un punto dentro de la zona cargada.');
      const n = mapa.nodoCercano(p.x, p.y);
      origen = { x: mapa.nx[n], y: mapa.ny[n] }; $('notaOrigen').textContent = 'El brote empieza en el punto marcado. Hacé clic en otro lugar para cambiarlo.';
      return;
    }
    if (herramienta) {
      const h = herramienta;
      const ok = h === 'refugio' ? sim.agregarRefugio(p.x, p.y) : h === 'patrulla' ? sim.agregarPatrulla(p.x, p.y) : sim.agregarBarricada(p.x, p.y);
      if (!ok) aviso(h === 'barricada' ? 'Hacé clic más cerca de una calle libre.' : 'Ya no se pueden abrir más refugios.');
      else if (h !== 'barricada') usar(null);
      return pintarPanel(true);
    }
    const alcance = 14 * (window.devicePixelRatio || 1) / vista.k;
    let mejor = -1, dm = alcance;
    for (let i = 0; i < sim.N; i++) if (sim.dentro[i] < 0 && sim.estado[i] <= E.ZOMBI) {
      const q = Math.hypot(sim.x[i] + (i % 7 - 3) * 0.7 - p.x, sim.y[i] + (i % 5 - 2) * 0.9 - p.y);
      if (q < dm) { dm = q; mejor = i; }
    }
    if (mejor >= 0) return elegir(mejor);
    let b = mapa.edificios.findIndex(e => Mapa.adentro(e.p, p.x, p.y));
    for (const r of sim.refugios) if (Math.hypot(r.x - p.x, r.y - p.y) < alcance * 1.6) b = r.b;
    elegido = -1; edificio = b;
    if (b >= 0) mostrar('personas'); else pintarPanel(true);
  }
  function elegir(i, centrar) {
    elegido = i; edificio = -1;
    if (centrar) { vista.x = sim.x[i]; vista.y = sim.y[i]; vista.k = Math.max(vista.k, 1.8 * (window.devicePixelRatio || 1)); sucio = true; }
    mostrar('personas'); $('personas').scrollIntoView({ block: 'nearest' });
  }

  /* ---------- panel ---------- */
  let pestana = 'ciudad';
  function mostrar(cual) {
    pestana = cual;
    for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', b.dataset.p === cual);
    for (const p of ['ciudad', 'personas', 'cronica']) $(p).hidden = p !== cual;
    firma = ''; pintarPanel(true);
  }
  document.querySelectorAll('nav button').forEach(b => { b.onclick = () => { if (b.dataset.p === 'personas' && pestana === 'personas') { elegido = edificio = -1; } mostrar(b.dataset.p); }; });

  const marca = e => { const m = el('span', { className: 'marcaColor' + (e === E.ZOMBI ? ' rombo' : '') }); m.style.background = ESTADOS[e].c; return m; };
  const filas = ORDEN.map(e => {
    const b = el('b'), p = el('small');
    $('cuentas').append(el('li', {}, marca(e), el('span', { textContent: ESTADOS[e].n }), b, p));
    return { e, b, p };
  });
  const SOCIAL = [['rescates', 'Personas salvadas por otras'], ['reencuentros', 'Familiares que se encontraron'], ['grupos', 'Veces que alguien se unió a un grupo'], ['cuidados', 'Se quedaron junto a alguien con mordidas'],
    ['ocultas', 'Escondieron su mordida'], ['expulsados', 'Expulsiones por sospecha o mordida'], ['falsas', 'Expulsiones por error'], ['abandonos', 'Dejaron atrás a un familiar'], ['fuera', 'Salieron de la ciudad con una mordida']];
  const filasSociales = SOCIAL.map(([k, t]) => { const v = el('dd'); $('social').append(el('div', {}, el('dt', { textContent: t }), v)); return { k, v }; });

  let ultimo = 0, firma = '';
  function pintarPanel(ya) {
    if (!sim) return;
    const t = performance.now();
    if (!ya && t - ultimo < 250) return;
    ultimo = t;
    $('reloj').textContent = sim.reloj();
    if (sim.fin && $('fin').hidden) { $('fin').hidden = false; $('fin').textContent = sim.fin.texto; pausar(false); $('play').disabled = true; $('play').textContent = 'Terminó'; }
    if (pestana === 'ciudad') {
      const c = [0, 0, 0, 0, 0];
      for (let i = 0; i < sim.N; i++) c[sim.estado[i]]++;
      for (const f of filas) { f.b.textContent = num(c[f.e]); f.p.textContent = (c[f.e] / sim.N * 100).toFixed(1).replace('.', ',') + '%'; }
      for (const f of filasSociales) f.v.textContent = num(f.k === 'fuera' ? sim.infectadosFuera : sim.social[f.k]);
      curva();
      if (document.querySelector('details').open) tabla();
    } else if (pestana === 'cronica') {
      const u = sim.cronica[sim.cronica.length - 1], f = sim.cronica.length + '|' + (u ? u.t + u.texto : '');
      if (f === firma) return;
      firma = f;
      $('eventos').replaceChildren(...sim.cronica.slice(-150).reverse().map(e => el('li', {},
        el('time', { textContent: sim.reloj(e.t) }),
        e.quien >= 0 ? el('button', { className: 't-' + e.tipo, textContent: e.texto, onclick: () => elegir(e.quien, true) }) : el('span', { className: 't-' + e.tipo, textContent: e.texto }))));
    } else personas();
  }

  const situacion = i => {
    const e = sim.estado[i];
    if (e > E.MORDIDO) return ESTADOS[e].uno;
    if (sim.dentro[i] >= 0) return sim.dentro[i] === sim.casa[i] ? 'En casa' : sim.dentro[i] >= sim.nE ? 'En un refugio' : 'En un edificio';
    return METAS[sim.meta[i]] + ', en la calle';
  };
  const fila = i => el('button', { className: 'persona', onclick: () => elegir(i, true) }, marca(sim.estado[i]),
    el('span', {}, `${sim.nombre(i)}, ${sim.edad[i]}`, el('small', { textContent: `${sim.caracter(i)}. ${situacion(i)}` })));
  const barra = (t, v, clase = '') => { const i = el('i'); i.style.width = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%'; return el('div', { className: 'rasgo ' + clase }, el('span', { textContent: t }), el('div', { className: 'riel suave' }, i)); };

  function personas() {
    // No redibujar mientras hay un botón en foco con el mouse apretado: se perdería el clic.
    if (apretado) return;
    const caja = $('personas');
    if (elegido < 0) {
      const lista = edificio >= 0 ? sim.ocup[edificio].slice(0, 60) : sim.protas;
      const f = edificio + '|' + lista.map(i => i + situacion(i)).join();
      if (f === firma) return;
      firma = f;
      caja.replaceChildren(
        el('h2', { textContent: edificio >= 0 ? (edificio >= sim.nE ? 'Dentro del refugio' : mapa.edificios[edificio].nombre || 'Dentro del edificio') : 'Diez personas para seguir' }),
        el('p', { className: 'nota', textContent: edificio >= 0 ? `${sim.ocup[edificio].length} adentro en este momento.` : 'Tienen caracteres opuestos. También podés hacer clic en cualquier punto o edificio del mapa.' }),
        ...lista.map(fila), edificio >= 0 ? el('button', { className: 'ancho', textContent: 'Ver personas destacadas', onclick: () => { edificio = -1; mostrar('personas'); } }) : null);
      return;
    }
    const i = elegido, s = sim, vivo = s.estado[i] <= E.MORDIDO;
    const familia = Array.from({ length: s.famTam[i] }, (_, k) => s.famIni[i] + k).filter(j => j !== i);
    const nodos = [el('button', { textContent: 'Volver a la lista', onclick: () => { elegido = -1; mostrar('personas'); } }),
      el('h1', { textContent: `${s.nombre(i)}, ${s.edad[i]}` }),
      el('p', {}, marca(s.estado[i]), ` ${ESTADOS[s.estado[i]].uno}${s.oculta[i] ? ', y lo está ocultando' : ''}. ${vivo ? situacion(i) + '.' : ''}`)];
    if (vivo) {
      const w = s.pesos(i, s.peligroPara(i)), orden = METAS.map((t, k) => [t, w[k], k]).filter(a => a[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 5);
      nodos.push(el('h2', { textContent: 'Qué pesa en su decisión' }));
      if (s.motivo[i] && s.lider[i] >= 0) nodos.push(el('p', { className: 'nota', textContent: `Ahora sigue a ${s.nombre(s.lider[i])}. Por su cuenta haría esto:` }));
      for (const [t, v, k] of orden) nodos.push(barra(t, v / 1.3, k === s.meta[i] ? 'elegida' : ''));
      nodos.push(el('h2', { textContent: 'Qué siente' }), barra('Miedo', s.miedo[i]), barra('Duelo', s.duelo[i]), barra('Culpa', s.culpa[i]), barra('Sospecha', s.sospecha[i]), barra('Cree en el brote', s.cree[i]));
    }
    nodos.push(el('h2', { textContent: 'Carácter' }), el('p', { textContent: s.caracter(i) + '.' }), ...RASGOS.map((t, k) => barra(t, s.rasgo[i * 5 + k])),
      el('h2', { textContent: 'Familia' }), ...(familia.length ? familia.map(fila) : [el('p', { textContent: 'Vive sin familiares en la ciudad.' })]),
      el('h2', { textContent: 'Lo que recuerda' }),
      s.memoria[i] ? el('ol', { className: 'diario' }, ...s.memoria[i].slice().reverse().map(m => el('li', {}, el('time', { textContent: s.reloj(m.t) }), el('span', { className: 't-' + m.tipo, textContent: m.texto })))) : el('p', { textContent: 'Todavía no le pasó nada fuera de lo común.' }));
    const n = el('div', { className: 'ficha' }, ...nodos), foco = caja.contains(document.activeElement) ? [...caja.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    caja.replaceChildren(n);
    if (foco >= 0) { const b = caja.querySelectorAll('button')[foco]; if (b) b.focus({ preventScroll: true }); }
  }
  let apretado = false;
  $('personas').addEventListener('pointerdown', () => { apretado = true; });
  addEventListener('pointerup', () => setTimeout(() => { apretado = false; }, 0));
  addEventListener('pointercancel', () => { apretado = false; });

  /* ---------- gráfico: composición de la población ---------- */
  let cursor = null;
  function curva() {
    const c = $('curva'), d = window.devicePixelRatio || 1, r = c.getBoundingClientRect();
    if (!r.width) return;
    c.width = r.width * d; c.height = r.height * d;
    const x = c.getContext('2d'), w = r.width, alto = r.height - 20, h = sim.historia, T = Math.max(60, h[h.length - 1][0]);
    x.scale(d, d);
    const X = t => t / T * w, Y = v => 4 + (alto - 4) * (1 - v / sim.N);
    // De abajo hacia arriba: zombis, muertos, mordidos, sanos, evacuados.
    const capas = [E.ZOMBI, E.MUERTO, E.MORDIDO, E.SANO, E.EVACUADO], base = new Float64Array(h.length);
    for (const e of capas) {
      x.beginPath();
      h.forEach((q, k) => x[k ? 'lineTo' : 'moveTo'](X(q[0]), Y(base[k])));
      for (let k = h.length - 1; k >= 0; k--) x.lineTo(X(h[k][0]), Y(base[k] + h[k][e + 1]));
      x.closePath(); x.fillStyle = ESTADOS[e].c; x.fill();
      h.forEach((q, k) => { base[k] += q[e + 1]; });
      x.beginPath(); h.forEach((q, k) => x[k ? 'lineTo' : 'moveTo'](X(q[0]), Y(base[k]))); x.strokeStyle = '#f6f8fa'; x.lineWidth = 1.5; x.stroke();
    }
    x.fillStyle = '#536170'; x.font = '12px "Segoe UI", sans-serif'; x.textBaseline = 'bottom';
    x.textAlign = 'left'; x.fillText(sim.reloj(0), 0, r.height); x.textAlign = 'right'; x.fillText(sim.reloj(T), w, r.height);
    const gl = $('globo');
    gl.hidden = cursor === null;
    if (cursor !== null) {
      const t = cursor / w * T, q = h.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a);
      x.fillStyle = '#1a2531'; x.fillRect(X(q[0]) - 0.5, 4, 1, alto - 4);
      gl.replaceChildren(el('div', { textContent: sim.reloj(q[0]) }), ...ORDEN.map(e => { const i = el('i'); i.style.background = ESTADOS[e].c; return el('div', {}, i, el('b', { textContent: num(q[e + 1]) }), ESTADOS[e].n.toLowerCase()); }));
      gl.style.left = cursor > w / 2 ? '4px' : ''; gl.style.right = cursor > w / 2 ? '' : '4px';
    }
  }
  $('curva').addEventListener('pointermove', ev => { cursor = ev.offsetX; if (sim) curva(); });
  $('curva').addEventListener('pointerleave', () => { cursor = null; if (sim) curva(); });
  function tabla() {
    const h = sim.historia, paso = Math.max(1, Math.ceil(h.length / 12)), sel = h.filter((_, k) => k % paso === 0 || k === h.length - 1);
    $('tabla').replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Hora' }), ...ORDEN.map(e => el('th', { textContent: ESTADOS[e].n })))),
      el('tbody', {}, ...sel.map(q => el('tr', {}, el('td', { textContent: sim.reloj(q[0]).replace('Día ', 'D') }), ...ORDEN.map(e => el('td', { textContent: num(q[e + 1]) })))))));
  }
  document.querySelector('details').addEventListener('toggle', () => sim && tabla());

  /* ---------- carga del lugar ---------- */
  let pedido = 0;
  async function traer(url) {
    const r = await fetch(url), j = await r.json();
    if (!r.ok) throw new Error(j.error || 'No se pudo completar el pedido.');
    return j;
  }
  function usarMapa(m, nombre) {
    mapa = m; titulo = nombre; origen = null;
    $('lugar').textContent = nombre; $('notaOrigen').textContent = 'Hacé clic en el mapa si querés elegir dónde empieza el brote.';
    $('pob').value = Math.max(200, Math.min(5000, Math.round(m.sugerida / 100) * 100)); textos(); encuadrar(); $('empezar').disabled = false;
  }
  async function cargar(c) {
    centro = c;
    const n = ++pedido, radio = +$('radio').value;
    $('empezar').disabled = true;
    aviso(`Bajando el mapa de ${c.nombre}. Puede tardar hasta un minuto.`, true);
    try {
      const m = c.lat === undefined ? Mapa.ciudadInventada(radio) : Mapa.construirMapa(await traer(`/api/mapa?lat=${c.lat}&lon=${c.lon}&radio=${radio}`), c.lat, c.lon, radio);
      if (n !== pedido) return;
      usarMapa(m, c.nombre); aviso('');
    } catch (e) {
      if (n !== pedido) return;
      console.error(e);
      aviso(`No se pudo cargar ${c.nombre}: ${e.message}`, true);
      $('empezar').disabled = !mapa;
      if (!mapa) { $('lugar').textContent = 'Sin mapa'; }
    }
  }
  function textos() {
    $('oRadio').textContent = $('radio').value + ' m'; $('oPob').textContent = num(+$('pob').value);
    if (!mapa) return;
    const km = Math.PI * (mapa.radio / 1000) ** 2;
    $('notaPob').textContent = `${num(Math.round(+$('pob').value / km))} habitantes por km². Por sus edificios, esta zona tendría unos ${num(mapa.sugerida)}.` +
      (mapa.estimados ? ` OpenStreetMap no tiene dibujadas todas las casas: ${num(mapa.estimados)} de ${num(mapa.edificios.length)} son estimadas.` : '');
  }
  $('radio').oninput = textos; $('pob').oninput = textos; $('radio').onchange = () => centro && cargar(centro);
  async function buscarLugar() {
    const q = $('q').value.trim();
    if (!q) return;
    $('buscar').disabled = true;
    try {
      const l = await traer('/api/buscar?q=' + encodeURIComponent(q));
      $('resultados').replaceChildren(...(l.length ? l.map(r => el('li', {}, el('button', { type: 'button', textContent: r.nombre, onclick: () => { $('resultados').replaceChildren(); cargar({ lat: r.lat, lon: r.lon, nombre: r.nombre.split(',')[0] }); } }))) : [el('li', { className: 'nota', textContent: 'No hay resultados. Probá agregando la provincia o el país.' })]));
    } catch (e) { aviso('No se pudo buscar: ' + e.message); }
    $('buscar').disabled = false;
  }
  $('buscar').onclick = buscarLugar;
  $('q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); buscarLugar(); } };
  document.querySelectorAll('[data-lugar]').forEach(b => { b.onclick = () => { const [lat, lon, nombre] = b.dataset.lugar.split(','); cargar({ lat: +lat, lon: +lon, nombre }); }; });
  $('inventada').onclick = () => cargar({ nombre: 'Ciudad inventada' });

  /* ---------- correr ---------- */
  $('inicio').onsubmit = ev => {
    ev.preventDefault();
    if (!mapa) return;
    sim = new Simulacion(mapa, { poblacion: +$('pob').value, semilla: +$('semilla').value || 1, hora: +$('hora').value, zombis: +$('zom').value, velZombi: +$('vel').value, incubacion: +$('inc').value, cerrada: $('cerrada').checked, origen });
    elegido = edificio = -1; deuda = 0;
    $('inicio').hidden = true; $('panel').hidden = false; $('barra').hidden = false; $('fin').hidden = true;
    $('play').disabled = false; $('alerta').disabled = false; $('alerta').textContent = 'Dar la alerta';
    mostrar('ciudad'); pausar(true);
  };
  $('otra').onclick = () => { sim = null; pausar(false); usar(null); $('inicio').hidden = false; $('panel').hidden = true; $('barra').hidden = true; $('reloj').textContent = ''; };
  function pausar(v) { corriendo = v; $('play').textContent = v ? 'Pausar' : 'Seguir'; }
  $('play').onclick = () => pausar(!corriendo);
  document.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { vel = +b.dataset.v; deuda = 0; document.querySelectorAll('[data-v]').forEach(o => o.setAttribute('aria-pressed', o === b)); }; });
  function usar(h) {
    herramienta = h; lienzo.classList.toggle('apunta', !!h);
    document.querySelectorAll('[data-h]').forEach(o => o.setAttribute('aria-pressed', o.dataset.h === h));
    if (h) aviso(h === 'barricada' ? 'Hacé clic en las calles que querés cortar. Volvé a tocar el botón para terminar.' : 'Hacé clic en el mapa para elegir el lugar.');
  }
  document.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => usar(herramienta === b.dataset.h ? null : b.dataset.h); });
  $('alerta').onclick = () => { sim.alertar(); $('alerta').disabled = true; $('alerta').textContent = 'Alerta dada'; pintarPanel(true); };

  let antes = performance.now();
  function cuadro(ahora) {
    const dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
    if (sim && corriendo) {
      deuda = Math.min(deuda + dt * vel, vel * 0.2);
      const tope = performance.now() + 22;
      while (deuda >= 1 && !sim.fin && performance.now() < tope) { sim.paso(); deuda--; }
    }
    dibujar(); pintarPanel(false);
    requestAnimationFrame(cuadro);
  }
  textos(); requestAnimationFrame(cuadro);
  cargar({ lat: -34.2437, lon: -59.4734, nombre: 'San Antonio de Areco' });
})();
