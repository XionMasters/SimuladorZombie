'use strict';
(() => {
  const { Historia, ARMAS } = Historias, R = Relatos, $ = id => document.getElementById(id);
  const COLOR = { sano: '#2563b8', mord: '#d98a00', zombi: '#c22455', muerto: '#7d8894', ia: '#6b3fa0', prota: '#0b7a75', mia: '#a86f00' };
  const NOCTURNO = { ...COLOR, sano: '#8fc1ff', mord: '#ffb648', zombi: '#ff4d7d', ia: '#b48cf0', prota: '#4fd6c8', mia: '#ffd24a' };
  const DIA = { suelo: '#e6eaee', verde: '#cfe0cb', agua: '#aecbe2', borde: '#c4ccd4', calle: '#ffffff', casa: '#d3dae1', uso: '#93a5ba', letra: '#536170' };
  const NOCHE = { suelo: '#0d1625', verde: '#11242a', agua: '#0a2340', borde: '#0a101b', calle: '#27364e', casa: '#19263b', uso: '#2e4060', letra: '#93a8c4' };
  const SITIO = { comisaria: 'Comisaría', salud: 'Hospital', farmacia: 'Farmacia', escuela: 'Escuela', iglesia: 'Iglesia', comida: 'Almacén', ferreteria: 'Ferretería', armeria: 'Armería' };
  const lienzo = $('mapa'), g = lienzo.getContext('2d'), [fondo, fondoNoche, fondoLuces] = [0, 0, 0].map(() => document.createElement('canvas'));
  let mapa = null, sim = null, centro = null, origen = null, partida = null, epilogo = null, parada = -1, vista = { x: 0, y: 0, k: 1 }, sucio = true, corriendo = false, vel = 0, deuda = 0;
  let elegido = null, casa = -1, siguiendo = false, pestana = 'historias', leyendo = null, visto = 0, frenoHasta = 0, frenoLibre = 0, firma = '', apretado = false, iba = false;

  const el = (tag, props = {}, ...h) => { const e = Object.assign(document.createElement(tag), props); e.append(...h.filter(x => x !== null && x !== undefined)); return e; };
  const dpr = () => window.devicePixelRatio || 1;
  let relojAviso;
  function aviso(t, fijo) { clearTimeout(relojAviso); $('aviso').textContent = t; $('aviso').hidden = !t; if (!fijo) relojAviso = setTimeout(() => { $('aviso').hidden = true; }, 4500); }

  /* ---------- mapa ---------- */
  function medidas() {
    const r = lienzo.getBoundingClientRect(), d = dpr(), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (lienzo.width !== w || lienzo.height !== h) { for (const c of [lienzo, fondo, fondoNoche, fondoLuces]) { c.width = w; c.height = h; } sucio = true; }
    return d;
  }
  const general = () => { medidas(); return { x: 0, y: 0, k: Math.min(lienzo.width, lienzo.height) / (mapa.radio * 2.15) }; };
  const encuadrar = () => { soltarCamara(); vista = general(); sucio = true; };
  // La cámara va sola a los momentos importantes y después vuelve a donde estaba.
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  let viaje = null, previa = null, costoFondo = 0;
  const soltarCamara = () => { viaje = previa = null; };
  function mover(a) {
    if (calma.matches || costoFondo > 14) { viaje = null; vista = { ...a }; sucio = true; } else viaje = { de: { ...vista }, a: { ...a }, t0: performance.now() };
  }
  function viajar(ahora) {
    if (!viaje) return;
    const u = Math.min(1, (ahora - viaje.t0) / 650), s = u * u * (3 - 2 * u), { de, a } = viaje;
    vista = { x: de.x + (a.x - de.x) * s, y: de.y + (a.y - de.y) * s, k: de.k * Math.pow(a.k / de.k, s) }; sucio = true;
    if (u === 1) viaje = null;
  }
  const px = x => (x - vista.x) * vista.k + lienzo.width / 2, py = y => (y - vista.y) * vista.k + lienzo.height / 2;
  function trazo(c, p, cierra) { c.moveTo(px(p[0]), py(p[1])); for (let i = 2; i < p.length; i += 2) c.lineTo(px(p[i]), py(p[i + 1])); if (cierra) c.closePath(); }
  function dibujarFondo(donde, T) {
    const c = donde.getContext('2d'), k = vista.k;
    c.fillStyle = T.suelo; c.fillRect(0, 0, fondo.width, fondo.height); c.lineJoin = c.lineCap = 'round';
    const llenar = (l, color) => { c.fillStyle = color; c.beginPath(); for (const p of l) if (p.length > 4) trazo(c, p, true); c.fill('evenodd'); };
    llenar(mapa.verde, T.verde); llenar(mapa.agua, T.agua); c.strokeStyle = T.agua;
    for (const r of mapa.rios) { c.lineWidth = Math.max(1, r.ancho * k); c.beginPath(); trazo(c, r.p); c.stroke(); }
    for (const [mas, color] of [[2.5, T.borde], [0, T.calle]]) { c.strokeStyle = color; for (const q of mapa.calles) { c.lineWidth = Math.max(mas ? 2 : 1, (q.ancho + mas) * k); c.beginPath(); trazo(c, q.p); c.stroke(); } }
    c.fillStyle = T.casa; c.beginPath(); for (const e of mapa.edificios) if (!sim || !e.uso) trazo(c, e.p, true); c.fill();
    if (sim) { c.fillStyle = T.uso; c.beginPath(); for (const e of mapa.edificios) if (e.uso) trazo(c, e.p, true); c.fill(); }
    if (k > 1.6) {
      c.font = `${Math.round(11 * dpr())}px Bahnschrift, "Segoe UI", sans-serif`; c.fillStyle = T.letra; c.textAlign = 'center'; c.textBaseline = 'middle';
      const puestos = [];
      for (const q of mapa.calles) {
        if (!q.nombre) continue;
        let m = 0, l = 0;
        for (let i = 0; i + 3 < q.p.length; i += 2) { const d = Math.hypot(q.p[i + 2] - q.p[i], q.p[i + 3] - q.p[i + 1]); if (d > l) { l = d; m = i; } }
        const x = px((q.p[m] + q.p[m + 2]) / 2), y = py((q.p[m + 1] + q.p[m + 3]) / 2);
        if (l * k < c.measureText(q.nombre).width + 10 || x < 0 || y < 0 || x > fondo.width || y > fondo.height || puestos.some(o => o[2] === q.nombre && Math.hypot(o[0] - x, o[1] - y) < 260)) continue;
        puestos.push([x, y, q.nombre]);
        let a = Math.atan2(q.p[m + 3] - q.p[m + 1], q.p[m + 2] - q.p[m]); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
        c.save(); c.translate(x, y); c.rotate(a); c.fillText(q.nombre, 0, 0); c.restore();
      }
    }
  }
  /* ---------- luz ---------- */
  const lim01 = v => Math.max(0, Math.min(1, v));
  const APAGON = 1.45 * 86400; // el mismo momento en que historias.js corta la luz
  // 0 de día, 1 de noche cerrada. Anochece de 18:30 a 20 y amanece de 6 a 7:30.
  const oscuridad = t => { const h = sim.hora(t); return h < 12 ? 1 - lim01((h - 6) / 1.5) : lim01((h - 18.5) / 1.5); };
  function mancha(rgb) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 64;
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${rgb},.95)`); gr.addColorStop(0.35, `rgba(${rgb},.35)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c;
  }
  const LUZ = { farol: mancha('255,214,150'), ventana: mancha('255,190,95'), roja: mancha('255,60,95'), gente: mancha('150,195,255') };
  const brillo = (c, m, x, y, r, a) => { c.globalAlpha = lim01(a); c.drawImage(m, x - r, y - r, r * 2, r * 2); };
  let faroles = [], corte = null, luzVieja = '';
  // Un farol cada 45 metros de calle; más separados si la zona es muy densa.
  function ponerFaroles() {
    for (let paso = 45; ; paso *= 1.4) {
      faroles = [];
      for (const q of mapa.calles) {
        let falta = paso / 2;
        for (let i = 0; i + 3 < q.p.length; i += 2) {
          const x = q.p[i], y = q.p[i + 1], dx = q.p[i + 2] - x, dy = q.p[i + 3] - y, l = Math.hypot(dx, dy); let s = falta;
          for (; s < l; s += paso) faroles.push([x + dx * s / l, y + dy * s / l]);
          falta = s - l;
        }
      }
      if (faroles.length < 2500) break;
    }
  }
  // u: cuánto avanzó el apagón, de 0 (todo prendido) a 1 (todo a oscuras). Cruza el barrio de oeste a este.
  function dibujarLuces(u) {
    const c = fondoLuces.getContext('2d'), r = Math.max(5 * dpr(), 17 * vista.k); c.globalAlpha = 1; c.clearRect(0, 0, fondoLuces.width, fondoLuces.height);
    if (u >= 1) return;
    for (const [x, y] of faroles) {
      if ((x / mapa.radio + 1.1) / 2.2 + Math.sin(x * 0.7 + y) * 0.04 < u * 1.1 - 0.05) continue;
      const a = px(x), b = py(y); if (a > -r && b > -r && a < fondoLuces.width + r && b < fondoLuces.height + r) brillo(c, LUZ.farol, a, b, r, 0.42);
    }
    c.globalAlpha = 1;
  }
  function rotulo(t, x, y, color, tam = 12) {
    const d = dpr(); g.font = `600 ${tam * d}px Bahnschrift, "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(t).width + 10 * d, h = (tam + 7) * d;
    g.fillStyle = color; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillStyle = '#fff'; g.fillText(t, x, y + d * 0.5);
  }
  const corrido = p => [p.x + (p.id % 7 - 3) * 0.7, p.y + (p.id % 5 - 2) * 0.9];
  // Una casa con gente: azul de día, una ventana encendida de noche. Con el apagón quedan velas.
  function pintarCasa(b, n, z, noche, velas, ahora, fuerza = 1) {
    const e = mapa.edificios[b], d = dpr(), x = px(e.x), y = py(e.y), a = asedios.get(b), tiembla = a && !calma.matches && corriendo ? Math.sin(ahora / 28 + b) * 1.6 * d : 0;
    g.save(); g.translate(tiembla, 0); g.beginPath(); trazo(g, e.p, true);
    if (z) { g.globalAlpha = 0.68; g.fillStyle = noche > 0.5 ? NOCTURNO.zombi : COLOR.zombi; g.fill(); if (noche > 0) brillo(g, LUZ.roja, x, y, Math.max(12 * d, 16 * vista.k), noche * 0.7); }
    else {
      if (noche < 1) { g.globalAlpha = 0.47 * (1 - noche) * fuerza; g.fillStyle = COLOR.sano; g.fill(); }
      if (noche > 0) {
        const vela = velas ? 0.62 + (calma.matches ? 0 : 0.1 * Math.sin(ahora / 170 + b * 1.7) + 0.06 * Math.sin(ahora / 71 + b)) : 1, f = noche * fuerza * vela;
        g.globalAlpha = lim01(f); g.fillStyle = velas ? '#ffab4a' : '#ffd27a'; g.fill();
        brillo(g, LUZ.ventana, x, y, Math.max(9 * d, 13 * vista.k) * (1 + Math.min(8, n) * 0.09), f * 0.75);
      }
    }
    g.restore();
  }

  /* ---------- la casa abierta ---------- */
  // Al acercarse, el techo se desvanece. "dentro" guarda dónde se dibuja cada quien; "abiertas", cuánto se abrió cada casa.
  let dentro = new Map(), abiertas = new Map();
  const donde = p => dentro.get(p) || (p.b >= 0 ? [p.x, p.y] : p.horda && marcha(p) ? tropel(p) : corrido(p));
  // Una horda camina toda junta: se la abre un poco para que de lejos se vea que son muchos.
  const marcha = z => z.vivo && z.b < 0 && z.asedio < 0 && !z.presa && z.ruido && z.ruido.x === 0 && z.ruido.y === 0;
  function tropel(z) { const a = z.id * 2.4, m = Math.sqrt((z.id % 13 + 0.5) / 13) * Math.max(3.5, Math.min(18, 13 * dpr() / vista.k)); return [z.x + Math.cos(a) * m, z.y + Math.sin(a) * m]; }
  const apertura = (b, k = vista.k) => k < 3 * dpr() ? 0 : Math.min(lim01((k / dpr() - 3) / 2), lim01((Casas.plano(mapa, b).lado * k / dpr() - 75) / 45));
  const zoomCasa = b => { medidas(); return Math.min(40 * dpr(), Math.max(5.5 * dpr(), Math.min(lienzo.width, lienzo.height) * 0.5 / Casas.plano(mapa, b).lado)); };
  function mirando(b) { const v = viaje ? viaje.a : vista, e = mapa.edificios[b]; return apertura(b, v.k) > 0.5 && Math.hypot(v.x - e.x, v.y - e.y) < Casas.plano(mapa, b).lado; }
  function abrirCasa(b) { cerrarAlba(null, true); cortarPelicula(); soltarCamara(); siguiendo = false; const e = mapa.edificios[b]; mover({ x: e.x, y: e.y, k: zoomCasa(b) }); firma = ''; pintar(true); }
  function botonCasa(b) { const ya = mirando(b); return el('button', { textContent: ya ? 'Volver al barrio' : 'Ver adentro', onclick: () => { if (!mirando(b)) return abrirCasa(b); soltarCamara(); siguiendo = false; mover(general()); firma = ''; pintar(true); } }); }
  function dibujarAdentro(noche, velas, ahora, r, d) {
    const antes = dentro, k = vista.k, ocupado = []; dentro = new Map();
    const lugar = (o, x, y, puerta, estaba) => { // cada quien camina hasta su lugar; quien entra, desde la puerta
      const v = antes.get(o) || (estaba ? [puerta.x, puerta.y] : [x, y]), u = calma.matches ? 1 : 0.12, n = [v[0] + (x - v[0]) * u, v[1] + (y - v[1]) * u]; dentro.set(o, n); return n;
    };
    for (const [b, q] of abiertas) {
      const e = mapa.edificios[b], a = Casas.escena(sim, b), p = a.puerta, sombra = velas && noche > 0.5, CC = sombra ? NOCTURNO : COLOR, tinta = sombra ? '#fff1d6' : '#2a1f12', pared = sombra ? '#1d140b' : '#5d4934', alfa = q.alfa;
      g.save(); g.globalAlpha = alfa; g.beginPath(); trazo(g, e.p, true); g.fillStyle = !sombra ? (noche > 0.5 ? '#e3c48c' : '#efe3cd') : '#5c4022'; g.fill();
      g.save(); g.clip(); g.strokeStyle = sombra ? '#00000030' : '#7a5a3020'; g.lineWidth = d; g.beginPath(); const z = Casas.plano(mapa, b); for (let y = z.y0; y < z.y1; y += 0.9) { g.moveTo(px(z.x0), py(y)); g.lineTo(px(z.x1), py(y)); } g.stroke();
      if (sombra) { brillo(g, LUZ.ventana, px(e.x), py(e.y), z.lado * 0.75 * k, alfa * (0.5 + (calma.matches ? 0 : 0.05 * Math.sin(ahora / 170 + b)))); g.globalAlpha = alfa; }
      g.restore();
      g.lineJoin = 'round'; g.strokeStyle = pared; g.lineWidth = Math.max(2 * d, 0.35 * k); g.beginPath(); trazo(g, e.p, true); g.stroke();
      g.fillStyle = sombra ? '#a87a42' : '#b58a52'; g.strokeStyle = pared; g.lineWidth = d; for (const [x, y] of a.cajas) { const s = 0.55 * k; g.fillRect(px(x) - s / 2, py(y) - s / 2, s, s); g.strokeRect(px(x) - s / 2, py(y) - s / 2, s, s); }
      // La puerta: una hoja clara en la pared, con tablas si la reforzaron.
      const hoja = (s, m, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(px(p.x + p.tx * s - p.nx * m), py(p.y + p.ty * s - p.ny * m)); g.lineTo(px(p.x - p.tx * s - p.nx * m), py(p.y - p.ty * s - p.ny * m)); g.stroke(); };
      g.lineCap = 'butt'; hoja(0.8, 0, Math.max(3 * d, 0.45 * k), '#d9a441'); if (a.traba) hoja(1.1, 0.4, Math.max(2 * d, 0.2 * k), '#8a5a2b');
      a.golpean.forEach((o, i) => { const s = calma.matches || !corriendo ? 0 : Math.max(0, Math.sin(ahora / 130 + i * 2)) * 0.25; dentro.set(o.z, [o.x - p.nx * s, o.y - p.ny * s]); });
      const nombrar = [];
      for (const o of a.gente) {
        const [mx, my] = lugar(o.p, o.x, o.y, p, q.estaba), x = px(mx), y = py(my), R1 = o.p.edad < 13 ? r * 0.75 : r;
        if (o.pose === 'zombi') { const s = r * 1.4; g.fillStyle = CC.zombi; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5 * d; g.stroke(); nombrar.push({ x, y: y + s, t: o.p.quien ? o.p.quien.nombre : '', nota: '', orden: 1 }); continue; }
        if (o.pose === 'duerme') { g.fillStyle = sombra ? '#8b6b45' : '#fffaf0'; g.strokeStyle = pared; g.lineWidth = d; const c = o.x > e.x ? -1 : 1, cama = (a, w) => [c > 0 ? x + R1 * a : x - R1 * (a + w), y - R1 * 1.25, R1 * w, R1 * 2.5]; g.fillRect(...cama(-1.5, 5)); g.strokeRect(...cama(-1.5, 5)); // los pies, hacia el centro
          g.fillStyle = o.p.mord ? CC.mord : CC.sano; g.globalAlpha = alfa * 0.45; g.fillRect(...cama(0.9, 2.6)); g.globalAlpha = alfa; }
        g.fillStyle = o.p.mord ? CC.mord : CC.sano; g.beginPath(); g.arc(x, y, R1, 0, 7); g.fill(); g.strokeStyle = o.p.arma ? (sombra ? '#fff' : '#1a2531') : sombra ? '#1d140b' : '#fff'; g.lineWidth = (o.p.arma ? 2.5 : 1.5) * d; g.stroke();
        const suyo = o.p === elegido || o.p.ia || (equipo && equipo.tiene(o.p));
        nombrar.push({ x, y: y + R1 * (o.pose === 'duerme' ? 1.25 : 1), t: suyo && parada < 0 ? '' : o.p.nombre, nota: o.nota, orden: suyo ? 0 : o.nota ? 1 : 2 });
        if (suyo && parada < 0) ocupado.push([x, y - r * 1.5 - 13 * d, (o.p.nombre.length * 8 + 26) * d, 20 * d]); // ahí va su rótulo
      }
      // Los nombres que no entran sin pisarse no se escriben.
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = tinta;
      const cabe = (x, y, w, h) => { if (ocupado.some(c => Math.abs(c[0] - x) < (c[2] + w) / 2 && Math.abs(c[1] - y) < (c[3] + h) / 2)) return false; ocupado.push([x, y, w, h]); return true; };
      for (const n of nombrar.sort((a, b) => a.orden - b.orden)) {
        let y = n.y + 9 * d;
        for (const [t, f] of [[n.t, 600], [n.nota, 400]]) { if (!t) continue; g.font = `${f} ${(f === 600 ? 12 : 11) * d}px Bahnschrift, "Segoe UI", sans-serif`; if (!cabe(n.x, y, g.measureText(t).width + 4 * d, 12 * d)) break; g.fillText(t, n.x, y); y += 13 * d; }
      }
      g.restore();
    }
  }

  /* ---------- asedios ---------- */
  // Casa atacada: cuánto le queda a la puerta desde que empezaron los golpes.
  const asedios = new Map(), avisadas = new Set();
  let destellos = [], foco = null, velFreno = 60, marcaMomento = null;
  const sanosEn = b => [...sim.ocup[b]].filter(q => q.estado === 'sano');
  function cartel(texto, abajo) { $('momento').replaceChildren(el('span', { textContent: texto }), ...(abajo ? [el('small', { textContent: abajo })] : [])); $('momento').hidden = false; }
  function irA(x, y, b = -1) { if (siguiendo || arr) return; if (!previa) previa = { ...(viaje ? viaje.a : vista) }; mover({ x, y, k: b >= 0 ? zoomCasa(b) * 0.8 : Math.max(previa.k, 1.7 * dpr()) }); }
  function vigilar(ahora) {
    if (!sim || sim.fin) { asedios.clear(); foco = null; return; }
    const hoy = new Map(); for (const z of sim.zombis) if (z.vivo && z.b < 0 && z.asedio >= 0) hoy.set(z.asedio, (hoy.get(z.asedio) || 0) + 1);
    const sigue = b => hoy.has(b) && sim.ocup[b].size && [...sim.ocup[b]].every(q => q.estado === 'sano');
    for (const [b, n] of hoy) {
      if (!sigue(b)) continue;
      let a = asedios.get(b); if (!a) asedios.set(b, a = { ini: 0.2 });
      a.n = n; a.ini = Math.max(a.ini, sim.puerta[b]); a.queda = lim01(sim.puerta[b] / a.ini);
    }
    for (const b of [...asedios.keys()]) if (!sigue(b)) {
      const cayo = [...sim.ocup[b]].some(q => q.estado !== 'sano') || sim.puerta[b] === 0.5; asedios.delete(b);
      destellos.push({ b, cayo, t0: ahora });
      if (foco && foco.b === b) {
        cartel(cayo ? 'La puerta no aguantó.' : sanosEn(b).length ? 'La puerta aguantó. Esta vez.' : 'Los golpes paran. Ya no queda nadie adentro.');
        frenoHasta = ahora + 2800; frenoLibre = ahora + 2800; foco = null;
      }
    }
    if (foco && ahora > frenoHasta) foco = null;
    if (foco) { if (corriendo) Sonido.hecho({ tipo: 'irrupcion' }, desde(mapa.edificios[foco.b])); return; }
    if (!corriendo || alba || !$('freno').checked || ahora < frenoLibre) return;
    // Solo frena por gente conocida, una vez por casa y por noche: hay cientos de asedios por partida.
    for (const [b, a] of asedios) {
      const clave = b + '|' + Math.floor(sim.t / 43200); if (a.queda > 0.8 || avisadas.has(clave)) continue;
      const l = sanosEn(b), conocidos = l.filter(p => p === elegido || equipo.tiene(p)); if (!conocidos.length) continue;
      const orden = [...new Set([...conocidos, ...l])], e = mapa.edificios[b], mas = orden.length - 2;
      avisadas.add(clave); foco = { b }; evMomento = { quien: orden.map(p => p.id) }; marcaMomento = { x: e.x, y: e.y, nombres: orden.slice(0, 3).map(p => p.nombre), t0: ahora };
      cartel(`${a.n === 1 ? 'Un zombi golpea' : `${a.n} zombis golpean`} la puerta. Adentro ${l.length === 1 ? 'está' : 'están'} ${orden.length === 1 ? orden[0].nombre : orden.length === 2 ? `${orden[0].nombre} y ${orden[1].nombre}` : `${orden[0].nombre}, ${orden[1].nombre} y ${mas === 1 ? 'otra persona' : `otras ${mas} personas`}`}.`.replace(/ y (?=H?[IÍií])/g, ' e '), (() => { const z = sim.zombis.find(z => z.vivo && z.b < 0 && z.asedio === b && sim.trajo(z)); return z ? `${a.n === 1 ? 'Lo' : 'Los'} atrajo el disparo de ${sim.trajo(z).p.nombre}. ¿Aguanta?` : '¿Aguanta?'; })());
      velFreno = 120; frenoHasta = ahora + 14000; frenoLibre = ahora + 20000; deuda = 0; irA(e.x, e.y, b); break;
    }
  }
  // El aro de la puerta: alrededor de la casa cerrada, o de la puerta misma si está abierta.
  function aro(b, d) { const e = mapa.edificios[b]; if (!abiertas.has(b)) return [px(e.x), py(e.y), Math.max(9 * d, 11 * vista.k)]; const p = Casas.plano(mapa, b).puerta; return [px(p.x), py(p.y), Math.max(16 * d, 1.9 * vista.k)]; }
  function dibujarAsedios(ahora, noche, d) {
    for (const [b, a] of asedios) {
      const [x, y, r] = aro(b, d), grave = a.queda < 0.4;
      g.lineWidth = 3 * d; g.strokeStyle = noche > 0.5 ? '#ffffff30' : '#1a253130'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
      g.strokeStyle = grave ? (noche > 0.5 ? NOCTURNO.zombi : COLOR.zombi) : noche > 0.5 ? '#ffffff' : '#1a2531'; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * a.queda); g.stroke();
    }
    destellos = destellos.filter(q => ahora - q.t0 < 700);
    if (!calma.matches) for (const q of destellos) {
      const [x, y, r] = aro(q.b, d), u = (ahora - q.t0) / 700; g.globalAlpha = (1 - u) * 0.8; g.lineWidth = 3 * d; g.strokeStyle = q.cayo ? NOCTURNO.zombi : noche > 0.5 ? '#ffffff' : '#14386b';
      g.beginPath(); g.arc(x, y, r * (1 + u * (q.cayo ? 1.6 : 0.5)), 0, 7); g.stroke(); g.globalAlpha = 1;
    }
  }

  /* ---------- el ruido ---------- */
  // Cada disparo abre una onda hasta donde se oye. Los zombis que van hacia un ruido se dibujan como flechas que lo apuntan.
  let ondas = [], oidos = 0, hordasVistas = 0, horda = null;
  function oir(ahora) {
    let suyo = null;
    for (; oidos < sim.disparos.length; oidos++) { const q = sim.disparos[oidos]; ondas.push({ q, t0: ahora }); if (q.oyen >= 3 && (q.p === elegido || equipo.tiene(q.p)) && (!suyo || q.oyen > suyo.oyen)) suyo = q; }
    if (ondas.length > 12) ondas = ondas.slice(-12);
    for (; hordasVistas < sim.hordas.length; hordasVistas++) horda = sim.hordas[hordasVistas];
    if (horda && sim.t - horda.t > 1800) horda = null; // si había otra pausa, el aviso espera un rato; después ya es viejo
    if ((!suyo && !horda) || !$('freno').checked || sim.fin || foco || ahora < frenoHasta + 400) return false;
    if (suyo) {
      evMomento = { quien: [suyo.p.id] }; marcaMomento = { x: suyo.x, y: suyo.y, nombres: [suyo.p.nombre], t0: ahora };
      cartel(`${suyo.p.nombre} dispara. ${suyo.oyen} zombis lo escuchan.`, 'Ahora van hacia ahí.');
      if (ondas.length) ondas[ondas.length - 1].t0 = ahora + 500; // que la onda se vea al llegar la cámara
      encarar({ x: suyo.x, y: suyo.y, k: Math.min(lienzo.width, lienzo.height) / (suyo.r * 2.5) });
    } else {
      evMomento = null; marcaMomento = { x: horda.x, y: horda.y, nombres: [], horda, t0: ahora };
      cartel(`Una horda de ${horda.n} entró al barrio.`, 'Va hacia el centro.'); encarar(general()); horda = null;
    }
    velFreno = 60; frenoHasta = ahora + 5000; frenoLibre = ahora + 12000; deuda = 0; return true;
  }
  function encarar(v) { if (siguiendo || arr) return; if (!previa) previa = { ...(viaje ? viaje.a : vista) }; mover(v); }
  function dibujarOndas(ahora, noche, d) {
    ondas = ondas.filter(o => ahora - o.t0 < 1300);
    for (const { q, t0 } of ondas) {
      const u = lim01((ahora - t0) / 1300), x = px(q.x), y = py(q.y), v = calma.matches ? 1 : 1 - (1 - u) * (1 - u), R0 = q.r * vista.k; if (ahora < t0) continue;
      g.strokeStyle = noche > 0.5 ? '#ffe9a8' : '#8a4b00'; g.lineWidth = 3 * d;
      for (const k of calma.matches ? [1] : [1, 0.66, 0.33]) { g.globalAlpha = (1 - u) * 0.85 * k; g.beginPath(); g.arc(x, y, R0 * v * k, 0, 7); g.stroke(); }
      if (u < 0.2 && !calma.matches) { g.globalAlpha = 1 - u * 5; g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(x, y, 9 * d, 0, 7); g.fill(); }
    }
    // Un hilo tenue une a cada zombi con el disparo que lo llama.
    g.globalAlpha = 0.35; g.strokeStyle = noche > 0.5 ? NOCTURNO.zombi : COLOR.zombi; g.lineWidth = 1.2 * d; g.setLineDash([4 * d, 5 * d]); g.beginPath();
    for (const z of sim.zombis) if (z.vivo && z.b < 0 && z.asedio < 0 && z.ruido && z.oyo && z.oyo.x === z.ruido.x && z.oyo.y === z.ruido.y) { const [a, b] = donde(z); g.moveTo(px(a), py(b)); g.lineTo(px(z.ruido.x), py(z.ruido.y)); }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    for (const h of sim.hordas) {
      if (sim.t - h.t > 3 * 3600) continue;
      const l = h.z.filter(marcha); if (l.length < 4) continue;
      // El rótulo va donde está el grueso: el zombi del medio, no el promedio con los rezagados.
      const x = l.map(z => z.x).sort((a, b) => a - b)[l.length >> 1], y = l.map(z => z.y).sort((a, b) => a - b)[l.length >> 1];
      if (marcaMomento && marcaMomento.horda === h) { marcaMomento.x = x; marcaMomento.y = y; }
      rotulo(`Horda de ${l.length}`, px(x), py(y) - Math.max(34 * d, 9 * vista.k), COLOR.zombi, 12);
    }
  }

  /* ---------- la película ---------- */
  // Toda la partida en 20 segundos, con lo que ya guarda el motor: cuándo se sostuvo cada casa y dónde cayó cada persona.
  let peli = null;
  const DURA = 20000;
  function verPelicula() {
    elegido = null; casa = -1; siguiendo = false; parada = -1; evMomento = null; encuadrar();
    peli = { t0: performance.now(), fin: sim.t, T: 0,
      caidas: sim.ev.filter(e => e.tipo === 'irrupcion'), muertes: sim.personas.filter(p => p.estado !== 'sano').map(p => ({ t: p.fin, x: sim.ev[p.evFin].x, y: sim.ev[p.evFin].y })) };
    $('momento').hidden = false;
  }
  function cortarPelicula() { if (!peli) return; peli = null; $('momento').hidden = true; $('reloj').textContent = sim ? sim.reloj() : ''; }
  function pasarPelicula(ahora) {
    if (!peli) return;
    if (ahora - peli.t0 > DURA + 3500) return cortarPelicula();
    const T = peli.T = lim01((ahora - peli.t0) / DURA) * peli.fin; let v = sim.personas.length;
    if (T >= peli.fin) v = sim.vivos().length; else for (const h of sim.historia) { if (h[0] > T) break; v = h[1]; }
    const texto = T >= peli.fin ? `Quedan ${v} de ${sim.personas.length}.` : `Día ${sim.dia(T)}. ${v} con vida.`;
    if (peli.texto !== texto) { peli.texto = texto; cartel(texto, 'Toda la partida en 20 segundos. Tocá acá para saltearla.'); }
    $('reloj').textContent = sim.reloj(T);
  }
  function dibujarPelicula(ahora, noche, velas, d) {
    const T = peli.T, luces = new Map();
    g.strokeStyle = '#b4c3d8'; g.lineWidth = 1.4 * d; g.beginPath();
    for (const m of peli.muertes) if (m.t <= T) { const x = px(m.x), y = py(m.y), q = 3 * d; g.moveTo(x, y - q); g.lineTo(x, y + q); g.moveTo(x - q * 0.7, y - q * 0.3); g.lineTo(x + q * 0.7, y - q * 0.3); }
    g.stroke();
    // Las casas se miden cada media hora: la luz se desvanece en ese rato.
    for (const r of sim.refugios) if (r.desde <= T) { const f = r.hasta >= peli.fin - 1 ? 1 : 1 - lim01((T - r.hasta) / 1800); if (f > 0) luces.set(r.b, { f: Math.max(f, (luces.get(r.b) || { f: 0 }).f), n: r.gente }); }
    for (const [b, l] of luces) pintarCasa(b, l.n, 0, noche, velas, ahora, l.f);
    for (const e of peli.caidas) { const u = (T - e.t) / 9000; if (u >= 0 && u < 1) { brillo(g, LUZ.roja, px(e.x), py(e.y), 20 * d, 1 - u); g.globalAlpha = 1; } }
  }

  function dibujar(ahora) {
    const d = medidas();
    if (!mapa) return;
    if (sim && siguiendo && elegido) { const dx = elegido.x - vista.x, dy = elegido.y - vista.y; if (Math.hypot(dx, dy) * vista.k > 1) { vista.x += dx * 0.15; vista.y += dy * 0.15; sucio = true; } }
    viajar(ahora);
    // En el recorrido final, cada momento se ve con la luz de su hora. La película es siempre penumbra: así se ven las ventanas.
    const T = !sim ? 0 : peli ? peli.T : epilogo && parada >= 0 ? epilogo.ep.momentos[parada].t : sim.t;
    const noche = !sim ? 0 : peli ? 0.88 + 0.12 * oscuridad(T) : oscuridad(T), velas = T >= APAGON, N = noche > 0.5, C = N ? NOCTURNO : COLOR, tinta = N ? '#dce9ff' : '#14386b', oscuro = N ? '#e8f0fb' : '#1a2531';
    if (sucio) { fondo.viejo = fondoNoche.viejo = true; luzVieja = ''; sucio = false; }
    if (fondo.viejo && noche < 1) { const a = performance.now(); dibujarFondo(fondo, DIA); costoFondo = performance.now() - a; fondo.viejo = false; }
    if (fondoNoche.viejo && noche > 0) { const a = performance.now(); dibujarFondo(fondoNoche, NOCHE); costoFondo = Math.max(noche < 1 ? costoFondo : 0, performance.now() - a); fondoNoche.viejo = false; }
    if (noche < 1) g.drawImage(fondo, 0, 0);
    if (noche > 0) {
      g.globalAlpha = noche; g.drawImage(fondoNoche, 0, 0);
      const u = !velas ? 0 : peli ? lim01((T - APAGON) / 9000) : corte !== null && !calma.matches ? lim01((ahora - corte) / 3000) : 1, f = u.toFixed(2);
      if (f !== luzVieja) { luzVieja = f; dibujarLuces(u); }
      if (u < 1) g.drawImage(fondoLuces, 0, 0);
      g.globalAlpha = 1;
    }
    if (!sim) return;
    if (peli) return dibujarPelicula(ahora, noche, velas, d);
    const r = Math.max(2.4 * d, Math.min(6 * d, 2 * vista.k), Math.min(12 * d, 0.42 * vista.k)), ver = (x, y) => x > -20 && y > -20 && x < lienzo.width + 20 && y < lienzo.height + 20;
    const yaAbiertas = abiertas; abiertas = new Map();
    sim.ocup.forEach((o, b) => {
      const e = mapa.edificios[b], abre = o.size || b === casa ? apertura(b) : 0;
      if (abre > 0) { const m = Casas.plano(mapa, b).lado * vista.k, x = px(e.x), y = py(e.y); if (x > -m && y > -m && x < lienzo.width + m && y < lienzo.height + m) abiertas.set(b, { alfa: abre, estaba: yaAbiertas.has(b) }); }
      if (!o.size) return;
      let n = 0, z = 0; for (const q of o) if (q.estado === 'sano') n++; else z++;
      pintarCasa(b, n, z, noche, velas, ahora);
      if (vista.k > 1.3 * d && abre < 0.5) { const x = px(e.x), y = py(e.y); if (ver(x, y) && n) { g.fillStyle = N ? (z ? '#ffffff' : '#3a2200') : '#14386b'; g.font = `600 ${11 * d}px Bahnschrift, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x, y); } }
    });
    dibujarAdentro(noche, velas, ahora, r, d);
    dibujarAsedios(ahora, noche, d); dibujarOndas(ahora, noche, d);
    if (casa >= 0 && !abiertas.has(casa)) { g.strokeStyle = tinta; g.lineWidth = 3 * d; g.beginPath(); trazo(g, mapa.edificios[casa].p, true); g.stroke(); }
    const puestos = [];
    for (const u in sim.lug) for (const b of sim.lug[u]) {
      const e = mapa.edificios[b], x = px(e.x), y = py(abiertas.has(b) ? Casas.plano(mapa, b).y0 : e.y) - 15 * d;
      if (!ver(x, y) || (vista.k < 0.75 * d && puestos.some(q => Math.abs(q[0] - x) < 74 * d && Math.abs(q[1] - y) < 20 * d))) continue;
      puestos.push([x, y]); rotulo(vista.k > 1.6 * d && e.nombre ? e.nombre : SITIO[u], x, y, N ? '#3b4c68' : '#5a6c80', 11);
    }
    for (const p of sim.personas) if (p.estado === 'sano' && p.b < 0) {
      const [ax, ay] = corrido(p), x = px(ax), y = py(ay); if (!ver(x, y)) continue;
      if (noche > 0) { brillo(g, LUZ.gente, x, y, r * 4, noche * 0.6); g.globalAlpha = 1; }
      g.fillStyle = p.mord ? C.mord : C.sano; g.beginPath(); g.arc(x, y, p.edad < 13 ? r * 0.75 : r, 0, 7); g.fill();
      if (p.arma) { g.strokeStyle = oscuro; g.lineWidth = 1.5 * d; g.stroke(); }
      if (vista.k > 2.2 * d) { g.fillStyle = oscuro; g.font = `${11 * d}px Bahnschrift, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(p.nombre, x + r + 3 * d, y); }
    }
    if (noche > 0) { for (const z of sim.zombis) if (z.vivo && z.b < 0) { const [ax, ay] = donde(z), x = px(ax), y = py(ay); if (ver(x, y)) brillo(g, LUZ.roja, x, y, r * 4.5, noche * 0.75); } g.globalAlpha = 1; }
    g.fillStyle = C.zombi; g.beginPath();
    for (const z of sim.zombis) if (z.vivo && z.b < 0) { const [ax, ay] = donde(z), x = px(ax), y = py(ay), q = r * 1.4;
      if (z.ruido && !z.presa && z.asedio < 0) { const c = Math.atan2(z.ruido.y - z.y, z.ruido.x - z.x), f = q * 1.35, en = a => [x + Math.cos(c + a) * f, y + Math.sin(c + a) * f]; g.moveTo(...en(0)); g.lineTo(...en(2.5)); g.lineTo(x - Math.cos(c) * f * 0.3, y - Math.sin(c) * f * 0.3); g.lineTo(...en(-2.5)); g.closePath(); continue; }
      g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.closePath(); }
    g.fill();
    for (const p of sim.personas) if (p.ia && p.estado === 'sano' && p !== elegido) {
      const [ax, ay] = donde(p), x = px(ax), y = py(ay); if (!ver(x, y)) continue;
      g.strokeStyle = C.ia; g.lineWidth = 2.5 * d; g.beginPath(); g.arc(x, y, Math.max(9 * d, r * 1.4), 0, 7); g.stroke(); rotulo(p.nombre, x, y - 20 * d, COLOR.ia, 11);
    }
    if (equipo && parada < 0) for (const q of equipo.puestos) {
      const p = q.p; if (!p || p.ia || p.estado !== 'sano' || p === elegido || (marcaMomento && !dentro.has(p) && !$('momento').hidden && marcaMomento.nombres.includes(p.nombre))) continue;
      const [ax, ay] = donde(p), x = px(ax), y = py(ay), h = dentro.has(p) ? r * 1.4 : Math.max(9 * d, Math.min(9 * vista.k, 60 * d)); if (!ver(x, y)) continue;
      g.strokeStyle = q.mia ? C.mia : C.prota; g.lineWidth = 2.5 * d; g.beginPath(); g.arc(x, y, h, 0, 7); g.stroke();
      rotulo((q.mia ? '★ ' : '') + p.nombre, x, y - h - 12 * d, q.mia ? COLOR.mia : COLOR.prota, 12);
    }
    // Con la casa abierta los nombres ya están sobre cada persona.
    if (marcaMomento && !$('momento').hidden && parada < 0 && ![...abiertas].some(([b, q]) => q.alfa > 0.5 && mapa.edificios[b].x === marcaMomento.x && mapa.edificios[b].y === marcaMomento.y)) {
      const m = marcaMomento, x = px(m.x), y = py(m.y), u = calma.matches ? 1 : ((ahora - m.t0) % 1500) / 1500, r = Math.max(17 * d, Math.min(15 * vista.k, 90 * d));
      if (!foco) { // en un asedio, el anillo es el de la puerta
        g.strokeStyle = tinta; g.lineWidth = 3 * d; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
        g.globalAlpha = 1 - u; g.lineWidth = 2 * d; g.beginPath(); g.arc(x, y, r * (1 + u * 0.7), 0, 7); g.stroke(); g.globalAlpha = 1;
      }
      m.nombres.forEach((n, i) => rotulo(n, x, y - r - (14 + (m.nombres.length - 1 - i) * 22) * d, '#14386b', 13));
    }
    if (epilogo && parada >= 0) {
      const e = epilogo.ep.momentos[parada], x = px(e.x), y = py(e.y);
      g.strokeStyle = tinta; g.lineWidth = 3 * d; g.beginPath(); g.arc(x, y, 14 * d, 0, 7); g.stroke(); rotulo(sim.reloj(e.t), x, y - 28 * d, '#14386b', 13);
    }
    if (elegido && elegido.estado === 'sano') {
      const [ax, ay] = donde(elegido), x = px(ax), y = py(ay);
      g.strokeStyle = tinta; g.lineWidth = 3 * d; g.beginPath(); g.arc(x, y, Math.max(12 * d, r * 1.5), 0, 7); g.stroke(); rotulo(elegido.nombre, x, y - Math.max(12 * d, r * 1.5) - 14 * d, '#14386b', 13);
    }
  }
  const punto = ev => { const r = lienzo.getBoundingClientRect(), d = dpr(); return { x: ((ev.clientX - r.left) * d - lienzo.width / 2) / vista.k + vista.x, y: ((ev.clientY - r.top) * d - lienzo.height / 2) / vista.k + vista.y }; };
  let arr = null;
  lienzo.addEventListener('pointerdown', ev => { cortarPelicula(); arr = { cx: ev.clientX, cy: ev.clientY, x: vista.x, y: vista.y, m: false }; lienzo.setPointerCapture(ev.pointerId); });
  lienzo.addEventListener('pointermove', ev => { if (!arr) return; const dx = ev.clientX - arr.cx, dy = ev.clientY - arr.cy; if (Math.hypot(dx, dy) > 4) arr.m = true; if (arr.m) { soltarCamara(); siguiendo = false; vista.x = arr.x - dx * dpr() / vista.k; vista.y = arr.y - dy * dpr() / vista.k; sucio = true; } });
  lienzo.addEventListener('pointercancel', () => { arr = null; });
  lienzo.addEventListener('pointerup', ev => { const a = arr; arr = null; if (a && !a.m && sim) tocar(punto(ev)); });
  function acercar(f, p) { soltarCamara(); const k = Math.min(40 * dpr(), Math.max(0.1, vista.k * f)); if (p && !siguiendo) { vista.x = p.x - (p.x - vista.x) * vista.k / k; vista.y = p.y - (p.y - vista.y) * vista.k / k; } vista.k = k; sucio = true; }
  lienzo.addEventListener('wheel', ev => { ev.preventDefault(); acercar(Math.exp(-ev.deltaY * 0.0015), punto(ev)); }, { passive: false });
  lienzo.addEventListener('dblclick', ev => { if (!sim) return; const p = punto(ev), b = mapa.edificios.findIndex(e => Mapa.adentro(e.p, p.x, p.y)); if (b >= 0 && !mirando(b)) abrirCasa(b); });
  lienzo.addEventListener('keydown', ev => { const p = 60 / vista.k, m = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[ev.key]; if (m) { soltarCamara(); siguiendo = false; vista.x += m[0]; vista.y += m[1]; sucio = true; ev.preventDefault(); } else if (ev.key === '+') acercar(1.3); else if (ev.key === '-') acercar(1 / 1.3); });
  $('mas').onclick = () => acercar(1.4); $('menos').onclick = () => acercar(1 / 1.4);
  function tocar(p) {
    let m = null, dm = 14 * dpr() / vista.k;
    for (const q of [...sim.personas.filter(x => x.estado === 'sano' && x.b < 0), ...sim.zombis.filter(z => z.vivo && z.b < 0 && z.quien), ...[...dentro.keys()].filter(x => x.b >= 0 && (x.nombre || x.quien))]) { const [x, y] = donde(q), d = Math.hypot(x - p.x, y - p.y); if (d < dm) { dm = d; m = q.quien || q; } }
    if (m) return elegir(m);
    casa = mapa.edificios.findIndex(e => Mapa.adentro(e.p, p.x, p.y)); elegido = null; siguiendo = false;
    if (casa >= 0) mostrar('personas');
  }
  function elegir(p, ir) {
    cerrarAlba(null, true);
    cortarPelicula(); soltarCamara();
    elegido = p; casa = -1; leyendo = null; siguiendo = !!ir && p.estado === 'sano';
    if (siguiendo) { vista.k = Math.max(vista.k, 1.7 * dpr()); sucio = true; }
    mostrar('personas');
    const n = $('personas'); if (n.scrollIntoView) document.querySelector('aside').scrollTop = 0;
  }

  /* ---------- panel ---------- */
  function mostrar(p) {
    pestana = p; firma = '';
    if (p !== 'epilogo' && parada >= 0) { parada = -1; $('momento').hidden = true; }
    document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b.dataset.p === p));
    for (const q of ['epilogo', 'historias', 'personas', 'cronica']) $(q).hidden = q !== p;
    pintar(true);
  }
  document.querySelectorAll('nav button').forEach(b => { b.onclick = () => { if (b.dataset.p === pestana) { cerrarLectura(); elegido = null; casa = -1; siguiendo = false; } mostrar(b.dataset.p); }; });
  const estado = p => p.estado === 'zombi' || p.estado === 'muerto' ? p.estado : p.mord ? 'mord' : 'sano';
  const marca = p => { const e = estado(p), m = el('span', { className: 'marcaColor' + (e === 'zombi' ? ' rombo' : '') }); m.style.background = COLOR[e]; return m; };
  function haciendo(p) {
    if (p.estado === 'muerto') return sim.o(p, 'Muerta', 'Muerto');
    if (p.estado === 'zombi') return 'Zombi';
    const pl = p.plan, a = pl && pl.a ? pl.a.nombre : '';
    if (p.huye > sim.t && p.b < 0) return 'Corriendo';
    if (pl) return { volver: 'Volviendo a la casa', comida: 'Buscando comida', arma: 'Buscando un arma', remedio: `Buscando la medicación de ${a}`, encontrar: `Buscando a ${a}`, vengarse: `Yendo a enfrentar a ${a}`, techo: 'Buscando quién abra la puerta', ocupar: 'Buscando dónde esconderse', seguir: 'Siguiendo a su grupo', asalto: 'Yendo a robar comida' }[pl.tipo] || 'En la calle';
    if (p.b >= 0 && !p.cree) return p.b === p.casa ? 'En casa' : 'Con su rutina';
    if (p.b >= 0) return p.b === p.grupo.base ? (p.b === p.casa ? 'En su casa' : 'En su refugio') : 'Esperando en un edificio';
    return 'En la calle';
  }
  const fila = p => el('button', { className: 'persona', onclick: () => elegir(p, true) }, marca(p), el('span', {}, `${p.nombre} ${p.apellido}, ${p.edad}${p.ia ? ' (IA)' : ''}`, el('small', { textContent: `${mayus(sim.oficio(p))}. ${haciendo(p)}` })));
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
  const barra = (t, v) => { const i = el('i'); i.style.width = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%'; return el('div', { className: 'rasgo' }, el('span', { textContent: t }), el('div', { className: 'riel suave' }, i)); };
  function cuerpoRelato(r) {
    return el('article', { className: 'relato' }, el('h1', { textContent: r.titulo }), ...r.intro.map(t => el('p', { textContent: t })), ...r.dias.flatMap(d => [el('h2', { textContent: d.titulo }), el('p', { textContent: d.frases.join(' ') })]), el('p', { className: 'cierre', textContent: r.cierre }));
  }
  async function copiar(r, b) { try { await navigator.clipboard.writeText(R.aTexto(r)); b.textContent = 'Copiada'; } catch { aviso('No se pudo copiar. Seleccioná el texto a mano.'); } }
  function leer(a) { iba = corriendo; pausar(false); leyendo = { a, r: R.relato(sim, a) }; firma = ''; pintar(true); document.querySelector('aside').scrollTop = 0; }
  function cerrarLectura() { if (!leyendo) return; leyendo = null; if (iba && !sim.fin) pausar(true); }

  let ultimo = 0;
  function pintar(ya) {
    if (!sim) return;
    const t = performance.now();
    if (!ya && (t - ultimo < (pestana === 'historias' ? 2500 : 500) || apretado)) { if (!peli) $('reloj').textContent = sim.reloj(); return; }
    ultimo = t; if (!peli) $('reloj').textContent = sim.reloj();
    const v = sim.personas.filter(p => p.estado === 'sano').length;
    $('resumen').textContent = `${v} con vida de ${sim.personas.length}. ${sim.zombis.filter(z => z.vivo).length} zombis a la vista.${sim.op.ia.length ? ` IA: ${sim.preguntas} de ${topeIA} consultas${tokens ? `, ${tokens.toLocaleString('es-AR')} tokens` : ''}.` : ''}`;
    if (sim.fin && $('fin').hidden) { $('fin').hidden = false; $('fin').textContent = sim.fin.texto; pausar(false); $('play').disabled = true; $('play').textContent = 'Terminó'; $('momento').hidden = true; $('tabEpilogo').hidden = false; if (!(pestana === 'personas' && elegido)) { mostrar('epilogo'); if (!calma.matches) verPelicula(); return; } }
    ({ epilogo: pintarEpilogo, historias: pintarHistorias, personas: pintarPersonas, cronica: pintarCronica })[pestana]();
  }
  // Lleva el mapa al lugar de un momento clave y lo cuenta.
  function irMomento(k) {
    const l = epilogo.ep.momentos; if (!l.length) return; cortarPelicula(); soltarCamara();
    parada = Math.max(0, Math.min(l.length - 1, k)); const e = l[parada];
    elegido = null; siguiendo = false; casa = -1; vista.x = e.x; vista.y = e.y; vista.k = Math.max(vista.k, 1.7 * dpr()); sucio = true;
    evMomento = e; cartel(R.frase(sim, e) + '.', R.memoria(sim, e));
    epilogo.botones.forEach((b, i) => b.setAttribute('aria-current', i === parada));
    epilogo.antes.disabled = parada === 0; epilogo.sigue.disabled = parada === l.length - 1; epilogo.sigue.textContent = 'Siguiente'; epilogo.cuenta.textContent = `${parada + 1} de ${l.length}`;
  }
  function pintarEpilogo() {
    if (firma === 'epilogo') return; firma = 'epilogo';
    const ep = R.epilogo(sim), c = el('button', { textContent: 'Copiar epílogo', onclick: async () => { try { await navigator.clipboard.writeText(R.epilogoTexto(sim, ep)); c.textContent = 'Copiado'; } catch { aviso('No se pudo copiar. Seleccioná el texto a mano.'); } } });
    const verCasa = b => { cortarPelicula(); soltarCamara(); const e = mapa.edificios[b]; casa = b; vista.x = e.x; vista.y = e.y; vista.k = Math.max(vista.k, 1.7 * dpr()); sucio = true; };
    const persona = p => el('button', { className: 'persona', onclick: () => elegir(p, true) }, marca(p), el('span', {}, `${p.nombre} ${p.apellido}, ${p.edad}`, el('small', { textContent: R.destino(sim, p) })));
    const antes = el('button', { textContent: 'Anterior', disabled: true, onclick: () => irMomento(parada - 1) }), sigue = el('button', { className: 'fuerte', textContent: 'Recorrer', onclick: () => irMomento(parada + 1) }), cuenta = el('span', { className: 'nota' });
    const botones = ep.momentos.map((e, k) => el('button', { onclick: () => irMomento(k) }, el('time', { textContent: sim.reloj(e.t) }), R.frase(sim, e) + '.'));
    epilogo = { ep, botones, antes, sigue, cuenta }; parada = -1;
    $('epilogo').replaceChildren(el('div', { className: 'botones' }, el('button', { className: 'fuerte', textContent: 'Ver la película', onclick: verPelicula }), c, botonEnlace()),
      ...ep.partes.map(q => el('div', { className: 'parte' }, el('h2', { textContent: q.titulo }), el('p', { textContent: q.texto }),
        q.lugar !== undefined ? el('button', { className: 'ver', textContent: 'Ver en el mapa', onclick: () => verCasa(q.lugar) }) : null,
        ...(q.ev ? [...new Set(q.ev.quien)].slice(0, 2) : q.quien !== undefined ? [q.quien] : []).flatMap(i => [el('button', { className: 'ver', textContent: `Ver a ${sim.personas[i].nombre}`, onclick: () => elegir(sim.personas[i], true) }), ' ']))),
      el('h2', { textContent: 'A quiénes seguiste' }), ...equipo.puestos.filter(q => q.p).map(q => el('div', { className: 'prota' + (q.mia ? ' mia' : '') }, ...[...q.antes, q.p].map(persona))),
      el('h2', { textContent: 'Los momentos clave' }), el('p', { className: 'nota', textContent: 'El mapa te lleva a donde pasó cada cosa. La gente se ve donde quedó al final.' }), el('div', { className: 'botones' }, antes, sigue, cuenta), el('div', { className: 'momentos' }, ...botones),
      ...(ep.vivos.length ? [el('h2', { textContent: `Quiénes sobrevivieron: ${ep.resumen}` }), ...ep.vivos.slice(0, 12).map(persona), ep.vivos.length > 12 ? el('details', {}, el('summary', { textContent: `Ver a los demás (${ep.vivos.length - 12})` }), ...ep.vivos.slice(12).map(persona)) : null].filter(Boolean) : []),
      el('button', { className: 'ancho', textContent: 'Empezar otra', onclick: otra }));
  }
  function pintarHistorias() {
    const caja = $('historias');
    if (leyendo) {
      if (firma === 'leyendo') return; firma = 'leyendo';
      const c = el('button', { textContent: 'Copiar', onclick: () => copiar(leyendo.r, c) });
      caja.replaceChildren(el('div', { className: 'botones' }, el('button', { textContent: 'Volver', onclick: () => { cerrarLectura(); mostrar('historias'); } }), c), cuerpoRelato(leyendo.r), el('h2', { textContent: 'Quiénes son' }), ...leyendo.a.protas.map(i => fila(sim.personas[i])));
      return;
    }
    const f = sim.ev.length + '|' + !!sim.fin;
    if (f === firma) return; firma = f;
    const l = R.arcos(sim, 14);
    caja.replaceChildren(l.length ? el('p', { className: 'nota', textContent: sim.fin ? 'Estas son las historias que dejó el brote.' : 'Se van armando solas a medida que pasan cosas. Al abrir una, la simulación se pausa.' }) : el('p', { textContent: 'Todavía no pasó nada que contar. Las primeras historias aparecen durante el primer día.' }),
      ...l.map(a => el('button', { className: 'tarjeta', onclick: () => leer(a) }, el('strong', { textContent: a.titulo }), el('span', { textContent: R.frase(sim, a.fin) + '.' }))),
      l.length ? el('button', { className: 'ancho', textContent: 'Guardar todas en un archivo', onclick: guardar }) : null,
      el('div', { className: 'botones enlace' }, botonEnlace()), el('button', { className: 'ancho', textContent: 'Empezar otra', onclick: otra }));
  }
  function guardar() {
    const t = `${$('lugar').textContent}. Historia ${sim.op.semilla}. ${sim.reloj()}\n\n` + (sim.fin ? R.epilogoTexto(sim, R.epilogo(sim)) + '\n\n\n' : '') + R.arcos(sim, 14).map(a => R.aTexto(R.relato(sim, a))).join('\n\n\n');
    const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/plain;charset=utf-8' })), download: `historias-${sim.op.semilla}.txt` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  let destacadas = [];
  const suParte = p => { const e = p.evs.map(i => sim.ev[i]).filter(e => e.t >= 0 && e.peso >= 3).pop(); return e ? `${sim.reloj(e.t)}. ${R.frase(sim, e)}.` : quienEs(p); };
  function tarjetaProta(q) {
    if (!q.p) return el('div', { className: 'prota' }, el('p', { textContent: 'Buscando a quién más seguir…' }));
    const caja = el('div', { className: 'prota' + (q.mia ? ' mia' : '') }, fila(q.p), el('p', { textContent: suParte(q.p) }));
    if (q.antes.length) caja.append(el('p', { textContent: `Antes seguías a ${q.antes.map(p => p.nombre).join(', ')}.` }));
    if (q.p.estado !== 'sano') {
      const o = (q.opciones || []).filter(p => p.estado === 'sano' && !equipo.tiene(p));
      if (q.mia && o.length > 1) caja.append(el('p', {}, el('strong', { textContent: '¿A quién seguís ahora?' }), ' Si no elegís, decide la historia.'), el('div', { className: 'botones' }, ...o.map(p => { const l = sim.parentesco(q.p, p); return el('button', { textContent: `${p.nombre} ${p.apellido}${l ? `, ${l}` : ''}`, onclick: () => { if (p.estado !== 'sano') return; equipo.cambiar(q, p); firma = ''; pintar(true); } }); })));
      else if (!sim.fin) caja.append(el('p', { textContent: 'La historia va a pasar a quien tenía más cerca.' }));
    }
    return caja;
  }
  function pintarPersonas() {
    const caja = $('personas');
    if (!elegido) {
      const l = casa >= 0 ? [...sim.ocup[casa]].map(q => q.quien || q).filter(q => q.nombre) : destacadas.filter(p => !equipo.tiene(p)), f = casa + '|' + (casa >= 0 && mirando(casa)) + l.map(p => p.id + haciendo(p)).join() + (casa >= 0 ? '' : equipo.puestos.map(q => q.p ? q.p.id + haciendo(q.p) + q.p.evs.length + q.mia + (q.opciones || []).map(p => p.id + p.estado) : '-').join());
      if (f === firma) return; firma = f;
      const e = casa >= 0 ? mapa.edificios[casa] : null, st = casa >= 0 ? sim.stock[casa] : null;
      caja.replaceChildren(...(e ? [] : [el('h2', { textContent: 'A quiénes seguir' }), ...equipo.puestos.map(tarjetaProta), el('p', { className: 'nota', textContent: 'Si cae alguien, la historia pasa a quien tenía más cerca. Para elegir vos a quién seguir, tocá a cualquiera y usá “Quedarme con…”.' })]), el('h2', { textContent: e ? e.nombre || SITIO[e.uso] || (sim.duenos[casa] ? `Casa de los ${sim.duenos[casa]}` : 'Una casa') : 'Otra gente con algo que esconder' }),
        el('p', { className: 'nota', textContent: e ? `${l.length ? `${l.length} adentro.` : 'No hay nadie.'} Quedan ${Math.round(st.comida)} raciones${st.armas.length ? `, ${st.armas.length} armas` : ''}${st.remedios ? ` y ${st.remedios} dosis de remedios` : ''}.` : 'También podés hacer clic en cualquier persona o casa del mapa. Con doble clic, ves la casa por dentro.' }), e ? el('div', { className: 'botones' }, botonCasa(casa)) : '', ...l.map(fila));
      return;
    }
    const p = elegido, f = p.id + haciendo(p) + p.evs.length + estado(p) + Math.round(p.miedo * 10) + Math.round(p.duelo * 10) + Math.round(p.culpa * 10) + Math.round(p.hambre * 10) + siguiendo + (p.ia ? p.ia.log.length : '') + equipo.puestos.some(q => q.p === p && q.mia) + (p.b >= 0 && mirando(p.b)) + p.b;
    if (f === firma) return; firma = f;
    const vive = p.estado === 'sano', bio = R.biografia(sim, p), c = el('button', { textContent: 'Copiar su historia', onclick: () => copiar(bio, c) });
    const quiere = p.metas.map(m => m.tipo === 'encontrar' ? `Encontrar a ${sim.parentesco(p, m.a) || ''} ${m.a.nombre}`.replace('  ', ' ') : `Vengarse de ${m.a.nombre}`);
    const lleva = [p.arma ? ARMAS[p.arma].f + (ARMAS[p.arma].tiro ? ` con ${p.balas} balas` : '') : null, p.comida ? `${Math.floor(p.comida)} raciones` : null, p.remedios ? `${p.remedios} dosis` : null].filter(Boolean);
    const lazos = [...p.rel].map(([i, r]) => [sim.personas[i], r]).filter(([, r]) => r.tipo || Math.abs(r.af) > 0.3).sort((a, b) => Math.abs(b[1].af) + (b[1].tipo && b[1].tipo !== 'amistad' ? 1 : 0) - Math.abs(a[1].af) - (a[1].tipo && a[1].tipo !== 'amistad' ? 1 : 0)).slice(0, 10);
    const siente = a => a > 0.7 ? 'Daría todo por esa persona' : a > 0.35 ? 'Le importa' : a > 0.1 ? 'Le cae bien' : a > -0.15 ? 'Le da igual' : a > -0.5 ? 'Le guarda rencor' : 'No quiere ni verla';
    const s = p.secreto, sec = s ? (s.tipo === 'amante' ? `Se ve a escondidas con ${s.con.nombre} ${s.con.apellido}.` : `Manejaba el auto que mató al hermano de ${s.de.nombre} ${s.de.apellido}.`) : p.mord && p.mord.oculta ? 'Tiene una mordida y no lo dijo.' : p.escondida ? 'Esconde comida.' : null;
    const foco = caja.contains(document.activeElement) ? [...caja.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    caja.replaceChildren(
      el('div', { className: 'botones' }, el('button', { textContent: 'Volver', onclick: () => { elegido = null; siguiendo = false; mostrar('personas'); } }), vive ? el('button', { textContent: siguiendo ? 'Dejar de seguir' : 'Seguir en el mapa', onclick: () => { siguiendo = !siguiendo; if (siguiendo) { vista.k = Math.max(vista.k, 1.7 * dpr()); sucio = true; } firma = ''; pintar(true); } }) : null, vive && p.b >= 0 ? botonCasa(p.b) : null,
        vive && !sim.fin && !equipo.puestos.some(q => q.p === p && q.mia) ? el('button', { textContent: `Quedarme con ${p.nombre}`, onclick: () => { if (equipo.adoptar(p)) { aviso(`Ahora seguís a ${p.nombre}. Lleva una estrella en el mapa.`); firma = ''; pintar(true); } } }) : null, c),
      cuerpoRelato(bio),
      ...(p.ia ? [el('h2', { textContent: 'Lo que decidió con IA' }), ...(p.ia.log.length ? p.ia.log.map(q => el('div', { className: 'decision' }, el('time', { textContent: sim.reloj(q.t) }), el('p', { textContent: q.texto }), el('p', {}, el('strong', { textContent: q.eligio ? q.eligio + '.' : 'La IA no respondió: decidieron las reglas.' })), q.pienso ? el('p', { textContent: `Pensó: ${q.pienso}` }) : null, q.digo ? el('p', { textContent: `Dijo: “${q.digo}”` }) : null)) : [el('p', { className: 'nota', textContent: 'Todavía no le tocó ninguna decisión difícil.' })])] : []),
      ...(vive ? [el('h2', { textContent: 'Ahora' }), el('p', { className: 'datos' }, marca(p), ` ${haciendo(p)}.${lleva.length ? ` Lleva ${lleva.join(', ')}.` : ''}${quiere.length ? ` Quiere: ${quiere.join('; ').toLowerCase().replace(/(^|\s)(a su \S+ |de |a )(\S)/g, (_, x, y, z) => x + y + z.toUpperCase())}.` : ''}`),
        ...(sec ? [el('p', { className: 'datos', textContent: 'Secreto: ' + sec })] : []),
        barra('Hambre', p.hambre), barra('Salud', p.salud), barra('Miedo', p.miedo), barra('Duelo', p.duelo), barra('Culpa', p.culpa)] : []),
      el('h2', { textContent: 'Vínculos' }),
      ...lazos.map(([q, r]) => {
        const m = r.af < 0.1 ? r.malo : r.bueno, e = m !== null ? sim.ev[m] : null, par = sim.parentesco(p, q);
        return el('div', { className: 'vinculo' }, marca(q), ' ', el('button', { textContent: `${q.nombre} ${q.apellido}`, onclick: () => elegir(q, true) }), par ? `, ${par}` : '', el('small', { textContent: `${siente(r.af)}.${e ? ' ' + R.frase(sim, e) + '.' : ''}` }));
      }));
    if (foco >= 0) { const b = caja.querySelectorAll('button')[foco]; if (b) b.focus({ preventScroll: true }); }
  }
  function pintarCronica() {
    const l = sim.ev.filter(e => e.t >= 0 && e.peso >= 2), f = String(l.length);
    if (f === firma) return; firma = f;
    $('eventos').replaceChildren(...l.slice(-150).reverse().map(e => el('li', {}, el('time', { textContent: sim.reloj(e.t) }), e.quien.length ? el('button', { textContent: R.frase(sim, e) + '.', onclick: () => elegir(sim.personas[e.quien[0]], true) }) : el('span', { textContent: e.texto + '.' }))));
  }
  document.querySelector('aside').addEventListener('pointerdown', () => { apretado = true; });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => setTimeout(() => { apretado = false; }, 0));

  /* ---------- enlace a la partida ---------- */
  function enlace() {
    const { c, radio, op } = partida, q = new URLSearchParams(c.lat === undefined ? { ciudad: 'inventada' } : { lugar: c.nombre, lat: c.lat, lon: c.lon });
    for (const [k, v] of Object.entries({ radio, personas: op.poblacion, dias: op.dias, zombis: op.presion, historia: op.semilla })) q.set(k, v);
    return `${location.origin}${location.pathname}?${q}`;
  }
  function botonEnlace() {
    const b = el('button', { textContent: 'Copiar enlace', onclick: async () => {
      const u = enlace(), nota = sim.op.ia.length ? ' No incluye los personajes con IA.' : '';
      try { await navigator.clipboard.writeText(u); b.textContent = 'Enlace copiado'; aviso('Enlace copiado. Quien lo abra necesita tener el simulador en marcha.' + nota); } catch { aviso(`Copialo a mano: ${u}`, true); }
    } });
    return b;
  }
  // Completa el formulario con lo que trae la dirección. Lo que no sirve se ignora.
  function leerEnlace() {
    const q = new URLSearchParams(location.search), num = (k, a, b) => { const t = q.get(k), v = Number(t); return t && Number.isFinite(v) && v >= a && v <= b ? v : null; };
    for (const [k, id] of [['radio', 'radio'], ['personas', 'pob'], ['historia', 'semilla']]) { const v = num(k, +$(id).min, +$(id).max); if (v !== null) $(id).value = Math.round(v); }
    for (const [k, id] of [['dias', 'dias'], ['zombis', 'presion']]) if ([...$(id).options].some(o => o.value === q.get(k))) $(id).value = q.get(k);
    if (q.get('ciudad') === 'inventada') return { nombre: 'Ciudad inventada' };
    const lat = num('lat', -90, 90), lon = num('lon', -180, 180);
    return lat === null || lon === null ? null : { lat, lon, nombre: (q.get('lugar') || 'Lugar compartido').slice(0, 80) };
  }

  /* ---------- lugar ---------- */
  let pedido = 0;
  async function traer(u, o) { const r = await fetch(u, o), j = await r.json(); if (!r.ok) throw new Error(j.error || 'No se pudo completar el pedido.'); return j; }
  async function cargar(c) {
    centro = c; const n = ++pedido, radio = +$('radio').value; $('empezar').disabled = true;
    aviso(`Bajando el mapa de ${c.nombre}. Puede tardar hasta un minuto.`, true);
    try {
      const m = c.lat === undefined ? Mapa.ciudadInventada(radio) : Mapa.construirMapa(await traer(`/api/mapa?lat=${c.lat}&lon=${c.lon}&radio=${radio}`), c.lat, c.lon, radio);
      if (n !== pedido) return;
      mapa = m; ponerFaroles(); origen = { c, radio }; $('lugar').textContent = c.nombre; encuadrar(); $('empezar').disabled = false; aviso('');
      const u = m.edificios.filter(e => e.uso).length;
      $('notaLugares').textContent = u ? `OpenStreetMap conoce ${u} lugares útiles acá: comercios, farmacias, escuelas y otros. Los que falten se ubican al azar.` : 'OpenStreetMap no tiene comercios ni comisarías cargados acá: se ubican al azar.';
    } catch (e) { if (n !== pedido) return; console.error(e); aviso(`No se pudo cargar ${c.nombre}: ${e.message}`, true); $('empezar').disabled = !mapa; if (!mapa) $('lugar').textContent = 'Sin mapa'; }
  }
  const textos = () => { $('oRadio').textContent = $('radio').value + ' m'; $('oPob').textContent = $('pob').value; };
  $('radio').oninput = $('pob').oninput = textos; $('radio').onchange = () => centro && cargar(centro);
  async function buscarLugar() {
    const q = $('q').value.trim(); if (!q) return; $('buscar').disabled = true;
    try {
      const l = await traer('/api/buscar?q=' + encodeURIComponent(q));
      $('resultados').replaceChildren(...(l.length ? l.map(r => el('li', {}, el('button', { type: 'button', textContent: r.nombre, onclick: () => { $('resultados').replaceChildren(); cargar({ lat: r.lat, lon: r.lon, nombre: r.nombre.split(',')[0] }); } }))) : [el('li', { className: 'nota', textContent: 'No hay resultados. Probá agregando la provincia o el país.' })]));
    } catch (e) { aviso('No se pudo buscar: ' + e.message); }
    $('buscar').disabled = false;
  }
  $('buscar').onclick = buscarLugar; $('q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); buscarLugar(); } };
  document.querySelectorAll('[data-lugar]').forEach(b => { b.onclick = () => { const [lat, lon, nombre] = b.dataset.lugar.split(','); cargar({ lat: +lat, lon: +lon, nombre }); }; });
  $('inventada').onclick = () => cargar({ nombre: 'Ciudad inventada' });

  /* ---------- personajes con IA ---------- */
  let cfgIA = null, topeIA = 0, tokens = 0, esperando = null, fallas = 0, pensarHasta = 0, pensador = null;
  const enviar = (u, d) => traer(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
  const NOTA_IA = {
    claude: 'La clave se crea en platform.claude.com y se paga por uso. Queda en el archivo ia.json de tu computadora.',
    compatible: 'Sirve para OpenAI y para otros servicios con el mismo formato. Poné la dirección hasta /v1 y el nombre exacto del modelo. La clave queda en el archivo ia.json de tu computadora.',
    ollama: 'Gratis y sin clave. Necesitás tener Ollama abierto y un modelo descargado.',
  };
  function pintarIA(editar) {
    const n = +$('cuantosIA').value, caja = $('elencoIA'), listo = cfgIA && cfgIA.tipo && !editar;
    $('cajaIA').hidden = !n;
    while (caja.children.length > n) caja.lastChild.remove();
    while (caja.children.length < n) {
      const k = caja.children.length + 1, sel = el('select', { className: 'gen', ariaLabel: `Personaje ${k}: ella o él` }, el('option', { value: 'f', textContent: 'Ella' }), el('option', { value: 'm', textContent: 'Él' })); sel.value = k % 2 ? 'f' : 'm';
      caja.append(el('div', { className: 'elenco' }, sel, el('input', { type: 'text', className: 'nombre', maxLength: 24, placeholder: `Nombre del personaje ${k} (opcional)`, ariaLabel: `Nombre del personaje ${k}` }), el('input', { type: 'text', className: 'desc', maxLength: 300, placeholder: 'Cómo es (opcional). Ej.: miente cuando tiene miedo', ariaLabel: `Cómo es el personaje ${k}` })));
    }
    $('ajustesIA').hidden = !!listo; $('botonesIA').hidden = !listo;
    if (listo) $('estadoIA').textContent = `Listo: ${cfgIA.modelo} (${{ claude: 'Claude', compatible: new URL(cfgIA.url).hostname, ollama: 'en tu computadora' }[cfgIA.tipo]}).`;
  }
  function camposIA() {
    const t = $('tipoIA').value, igual = cfgIA && cfgIA.tipo === t;
    $('filaUrl').hidden = t === 'claude'; $('filaClave').hidden = t === 'ollama';
    $('urlIA').value = igual ? cfgIA.url : cfgIA ? cfgIA.bases[t] : ''; $('modeloIA').value = igual ? cfgIA.modelo : cfgIA ? cfgIA.modelos[t] : '';
    $('claveIA').value = ''; $('claveIA').placeholder = igual && cfgIA.tieneClave ? 'Ya guardada. Escribí otra para cambiarla' : '';
    $('modeloIA').placeholder = t === 'ollama' ? 'Nombre del modelo descargado' : 'Nombre exacto del modelo'; $('notaIA').textContent = NOTA_IA[t]; $('estadoIA').textContent = ''; $('modelosIA').replaceChildren();
    if (t === 'ollama') buscarModelos();
  }
  async function buscarModelos() {
    try {
      const { modelos } = await enviar('/api/ia/modelos', { url: $('urlIA').value });
      if ($('tipoIA').value !== 'ollama') return;
      $('modelosIA').replaceChildren(...modelos.map(value => el('option', { value })));
      if (!$('modeloIA').value && modelos.length) $('modeloIA').value = modelos[0];
      $('estadoIA').textContent = modelos.length ? `Modelos encontrados: ${modelos.join(', ')}.` : 'Ollama está abierto, pero no tiene modelos descargados.';
    } catch (e) { if ($('tipoIA').value === 'ollama') $('estadoIA').textContent = e.message; }
  }
  $('cuantosIA').onchange = async () => {
    if (+$('cuantosIA').value && !cfgIA) { try { cfgIA = await traer('/api/ia'); } catch (e) { aviso(e.message); } $('tipoIA').value = (cfgIA && cfgIA.tipo) || 'claude'; camposIA(); }
    pintarIA();
  };
  $('tipoIA').onchange = camposIA; $('urlIA').onchange = () => { if ($('tipoIA').value === 'ollama') buscarModelos(); };
  $('cambiarIA').onclick = () => { $('tipoIA').value = cfgIA.tipo; pintarIA(true); camposIA(); };
  $('borrarIA').onclick = async () => { try { cfgIA = await enviar('/api/ia/borrar', {}); camposIA(); pintarIA(); $('estadoIA').textContent = 'Configuración borrada.'; } catch (e) { aviso(e.message); } };
  $('probarIA').onclick = async () => {
    const b = $('probarIA'); b.disabled = true; $('estadoIA').textContent = 'Probando con una pregunta corta…';
    try { cfgIA = await enviar('/api/ia/guardar', { tipo: $('tipoIA').value, url: $('urlIA').value, modelo: $('modeloIA').value, clave: $('claveIA').value }); $('claveIA').value = ''; pintarIA(); }
    catch (e) { $('estadoIA').textContent = e.message; }
    b.disabled = false;
  };
  const elenco = () => [...$('elencoIA').children].map(c => ({ gen: c.querySelector('.gen').value, nombre: c.querySelector('.nombre').value.trim(), desc: c.querySelector('.desc').value.trim() }));
  function cartelIA(t, p) { pensador = p || null; $('pensando').textContent = t; $('pensando').hidden = !t; }
  $('pensando').onclick = () => { if (pensador) elegir(pensador, true); };
  async function preguntar() {
    const s = esperando = sim, c = s.consultas[0]; let r = null, error = '';
    cartelIA(`${c.p.nombre} está decidiendo…`, c.p); pensarHasta = Infinity;
    if (topeIA) { try { r = await enviar('/api/ia/decidir', IA.armar(s, c)); } catch (e) { error = e.message; } }
    if (sim !== s) return; // empezó otra partida
    esperando = null; deuda = 0;
    if (r) { fallas = 0; tokens += r.tokens; } else if (error && ++fallas >= 3) { s.op.preguntas = 0; aviso(`${error} Falló tres veces: desde ahora deciden las reglas.`); } else if (error) aviso(`${error} Esta vez deciden las reglas.`);
    const op = s.responder(r), q = c.p.ia.log[c.p.ia.log.length - 1];
    if (op && q && c.p.estado === 'sano') { cartelIA(`${c.p.nombre} elige: ${q.eligio.charAt(0).toLowerCase() + q.eligio.slice(1)}.${q.pienso ? ` “${q.pienso.replace(/\.$/, '')}”` : ''}`, c.p); pensarHasta = performance.now() + 7000; if ($('freno').checked) { frenoHasta = Math.max(frenoHasta, performance.now() + 5000); } } else cartelIA('');
    firma = '';
  }

  /* ---------- sonido ---------- */
  let tiros = 0, ultimoAmbiente = 0;
  try { $('sonido').checked = localStorage.getItem('sonido') !== 'no'; } catch { /* sin permiso para guardar */ }
  Sonido.prender($('sonido').checked);
  $('sonido').onchange = () => { Sonido.prender($('sonido').checked); try { localStorage.setItem('sonido', $('sonido').checked ? 'si' : 'no'); } catch { /* sin permiso para guardar */ } };
  // Lo que pasa fuera de la pantalla suena más bajo y del lado que corresponde.
  function desde(e) {
    const x = (px(e.x) / lienzo.width - 0.5) * 2, y = (py(e.y) / lienzo.height - 0.5) * 2, l = Math.max(Math.abs(x), Math.abs(y));
    return { pan: x * 0.7, vol: l < 1 ? 1 : Math.max(0.12, 0.5 / l) };
  }
  function ambiente(ahora) {
    if (ahora - ultimoAmbiente < 500) return;
    ultimoAmbiente = ahora;
    if (!sim) return Sonido.ambiente({ noche: false, tension: 0, corre: false });
    const cerca = sim.zombis.filter(z => z.vivo && desde(z).vol === 1).length;
    Sonido.ambiente({ noche: sim.noche(), tension: Math.min(1, Math.max(foco && asedios.has(foco.b) ? 1.1 - asedios.get(foco.b).queda * 0.5 : 0, cerca / 12 + (sim.noche() ? 0.25 : 0))), corre: corriendo && !sim.fin });
  }

  /* ---------- el elenco ---------- */
  let equipo = null, calculo = null, presentar = [], ultimoPropio = 0;
  function quienEs(p) { const m = R.memoria(sim, { id: sim.ev.length, t: sim.t, quien: [p.id], texto: '{0}', causas: [] }); return m.startsWith('Antes') ? m : mayus(R.rasgo(p)) + '.'; }
  const soltarCalculo = () => { if (calculo) { calculo.w.terminate(); clearTimeout(calculo.reloj); calculo = null; } };
  function armarEquipo() {
    soltarCalculo(); equipo = new Elencos.Elenco(sim); presentar = equipo.gente.map(p => ({ p })); ultimoPropio = performance.now();
    if (!equipo.faltan) return;
    // La misma partida se juega aparte para encontrar a quienes van a tener más historia. Si falla o tarda, se elige por la ficha.
    const s = sim, listo = ids => { soltarCalculo(); if (sim !== s || s.fin) return; for (const p of equipo.completar(ids)) presentar.push({ p }); firma = ''; };
    try {
      const w = new Worker('elenco.js'); calculo = { w, reloj: setTimeout(() => listo([]), 60000) };
      w.onmessage = ev => listo(ev.data); w.onerror = ev => { ev.preventDefault(); listo([]); };
      const { ia, preguntas, ...op } = sim.op; w.postMessage({ mapa: Object.fromEntries(Object.entries(mapa).filter(([, v]) => typeof v !== 'function')), op });
    } catch (e) { console.error(e); listo([]); }
  }
  function seguirEquipo(ahora) {
    if (!sim || sim.fin || !equipo) return;
    for (const c of equipo.avanzar()) {
      firma = '';
      if (c.tipo === 'elegir') aviso(`Cayó ${c.q.p.nombre}. En Personas podés elegir a quién seguir ahora.`); else presentar.push({ p: c.a, de: c.de, lazo: c.lazo });
    }
    if (!presentar.length || !corriendo || alba || foco || ahora < frenoHasta + 400) return;
    const { p, de, lazo } = presentar.shift(); if (p.estado !== 'sano' || !equipo.tiene(p) || !$('freno').checked) return;
    evMomento = { quien: [p.id] }; marcaMomento = { x: p.x, y: p.y, nombres: [p.nombre], t0: ahora };
    cartel(de ? `Cayó ${de.nombre}. La historia sigue con ${p.nombre} ${p.apellido}${lazo ? `, ${lazo}` : ''}.` : `${p.nombre} ${p.apellido}, ${sim.oficio(p)}, ${p.edad} años.`, quienEs(p));
    velFreno = 60; frenoHasta = ahora + 4500; frenoLibre = Math.max(frenoLibre, ahora + 6000); deuda = 0; irA(p.x, p.y);
  }

  /* ---------- correr ---------- */
  $('inicio').onsubmit = ev => {
    ev.preventDefault(); if (!mapa) return;
    const ia = elenco();
    if (ia.length && !(cfgIA && cfgIA.tipo && $('ajustesIA').hidden)) { $('estadoIA').textContent = 'Antes de empezar, probá la conexión con la IA. O elegí "Ninguno" para jugar sin IA.'; $('probarIA').focus(); return; }
    topeIA = +$('topeIA').value; tokens = fallas = 0; esperando = null; cartelIA('');
    ondas = []; oidos = hordasVistas = 0; horda = null; dentro.clear(); abiertas.clear(); epilogo = peli = foco = marcaMomento = corte = null; parada = -1; asedios.clear(); avisadas.clear(); destellos = []; soltarCamara(); $('tabEpilogo').hidden = true;
    sim = new Historia(mapa, { ia, preguntas: ia.length ? topeIA : 0, semilla: +$('semilla').value || 1, poblacion: +$('pob').value, dias: +$('dias').value, presion: +$('presion').value });
    partida = { ...origen, op: sim.op }; history.replaceState(null, '', enlace());
    const con = sim.personas.filter(p => p.edad > 17), pick = (f, n) => con.filter(p => f(p) && !destacadas.includes(p)).slice(0, n).forEach(p => destacadas.push(p));
    destacadas = sim.personas.filter(p => p.ia); pick(p => p.secreto && p.secreto.tipo === 'amante', 2); pick(p => p.secreto && p.secreto.tipo === 'accidente', 2); pick(p => p.oficio === 'policia', 2); pick(p => p.enfermo, 1); pick(p => /medicina|enfermeria/.test(p.oficio), 1); pick(p => p.emp < 0.2 && p.val > 0.6, 1); pick(p => p.oficio === 'docente', 1);
    elegido = null; casa = -1; leyendo = null; siguiendo = false; deuda = 0; visto = sim.ev.length; tiros = 0; Sonido.empezar(); frenoHasta = frenoLibre = 0; sucio = true;
    $('inicio').hidden = true; $('panel').hidden = $('barra').hidden = false; $('fin').hidden = $('momento').hidden = true; $('play').disabled = false;
    velAuto = 600; alba = albaPrevia = null; $('alba').hidden = true; armarEquipo(); mostrar('personas'); pausar(true);
  };
  function otra() { cerrarAlba(null, true); soltarCalculo(); presentar = []; cortarPelicula(); soltarCamara(); sim = null; epilogo = null; parada = -1; esperando = null; cartelIA(''); leyendo = null; pausar(false); sucio = true; $('inicio').hidden = false; $('panel').hidden = $('barra').hidden = $('momento').hidden = true; $('reloj').textContent = ''; $('semilla').value = (+$('semilla').value || 0) + 1; document.querySelector('aside').scrollTop = 0; }
  function pausar(v) { corriendo = v; $('play').textContent = sim && sim.fin ? 'Terminó' : v ? 'Pausar' : 'Seguir'; }
  $('play').onclick = () => pausar(!corriendo);
  document.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => { vel = +b.dataset.v; velAuto = 600; if (vel) $('auto').textContent = 'Auto'; deuda = 0; frenoHasta = 0; document.querySelectorAll('[data-v]').forEach(o => o.setAttribute('aria-pressed', o === b)); }; });
  let evMomento = null;
  $('momento').onclick = () => { if (peli) return cortarPelicula(); if (evMomento && evMomento.quien.length) elegir(sim.personas[evMomento.quien[0]], true); };
  // Manda el elenco. El resto del barrio entra solo si hace rato que a esas personas no les pasa nada.
  function novedades(ahora) {
    let mejor = null, suyo = null;
    for (; visto < sim.ev.length; visto++) { const e = sim.ev[visto]; if (e.peso >= 2) Sonido.hecho(e, e.quien.length ? desde(e) : {}); if (e.peso >= 4 && e.quien.length && (!mejor || e.peso > mejor.peso)) mejor = e;
      if (e.peso >= 4 && e.quien.slice(0, 3).some(i => equipo.tiene(sim.personas[i])) && (!suyo || e.peso > suyo.peso)) suyo = e; }
    if (corte === null && !sim.telefonos) {
      corte = ahora;
      if ($('freno').checked && !sim.fin) { evMomento = marcaMomento = foco = null; cartel('Se cortan la luz y los teléfonos.', 'Desde ahora, velas.'); velFreno = 60; frenoHasta = ahora + 4500; frenoLibre = ahora + 8000; deuda = 0; if (!siguiendo && !arr) { if (!previa) previa = { ...(viaje ? viaje.a : vista) }; mover(general()); } return true; }
    }
    if (!mejor || !$('freno').checked || sim.fin) return false;
    if (suyo && !foco && ahora > frenoHasta + 1000) { mejor = suyo; ultimoPropio = ahora; } else if (ahora < frenoLibre || ahora - ultimoPropio < 40000) return false;
    evMomento = mejor; cartel(R.frase(sim, mejor) + '.', R.memoria(sim, mejor)); velFreno = 60;
    marcaMomento = { x: mejor.x, y: mejor.y, nombres: [...new Set(mejor.quien.filter((_, k) => mejor.texto.includes(`{${k}}`)))].slice(0, 3).map(i => sim.personas[i].nombre), t0: ahora };
    frenoHasta = ahora + 6000; frenoLibre = ahora + 15000; deuda = 0;
    // Si le pasó a un protagonista puertas adentro, la cámara entra a la casa.
    const b = mejor === suyo ? mejor.quien.map(i => sim.personas[i].b).find(b => b >= 0 && mapa.edificios[b].x === mejor.x && mapa.edificios[b].y === mejor.y) : undefined;
    irA(mejor.x, mejor.y, b);
    return true;
  }
  // Velocidad automática (vel = 0): frena de golpe y acelera de a poco.
  let velAuto = 600, rotuloAuto = 0;
  function velocidad(ahora, dt) {
    if (vel) return vel;
    const l = siguiendo && elegido && !equipo.tiene(elegido) ? [...equipo.gente, elegido] : equipo.gente, r = Elencos.ritmo(sim, l).v;
    const meta = calculo ? Math.min(600, r) : r; // sin apuro hasta que esté completo el elenco
    velAuto = meta < velAuto ? meta : Math.min(meta, velAuto * Math.pow(6, dt));
    if (ahora - rotuloAuto > 250) { rotuloAuto = ahora; $('auto').textContent = `Auto ×${ahora < frenoHasta ? Math.min(velFreno, velAuto) : Math.round(velAuto / 10) * 10}`; }
    return velAuto;
  }
  /* ---------- el corte del amanecer ---------- */
  // A las 6, todavía de noche, el mapa se aleja y cuenta las ventanas que quedan. Si nadie toca nada, sigue solo.
  let alba = null, albaPrevia = null;
  const ESPERA_ALBA = 16000;
  function amanece(ahora) {
    if (sim.fin || sim.dia() < 2 || sim.hora() < 6 || (albaPrevia && albaPrevia.dia >= sim.dia())) return false;
    if (sim.hora() > 8) { albaPrevia = R.amanecer(sim, albaPrevia, equipo.gente); return false; } // ya es de día: se anota sin mostrar
    if (foco || ahora < frenoHasta) return false; // que termine lo que está pasando
    const a = R.amanecer(sim, albaPrevia, equipo.gente), res = R.respuesta(albaPrevia, a); albaPrevia = a;
    if (!$('freno').checked) return false;
    alba = { a, hasta: ahora + ESPERA_ALBA }; deuda = 0; $('momento').hidden = true; marcaMomento = null;
    if (!siguiendo && !arr) { if (!previa) previa = { ...(viaje ? viaje.a : vista) }; mover(general()); }
    $('alba').replaceChildren(el('h2', { textContent: a.titulo }), ...(res ? [el('p', { textContent: res })] : []), ...a.lineas.map(t => el('p', { textContent: t })), ...(a.ultimo ? [el('p', { textContent: 'Hoy llega el rescate.' })] : []),
      ...(a.opciones.length ? [el('p', { className: 'pregunta', textContent: '¿Cuántas quedarán mañana?' })] : []),
      el('div', { className: 'botones' }, ...a.opciones.map((o, i) => el('button', { textContent: o[2], onclick: () => cerrarAlba(i) })), el('button', { textContent: a.opciones.length ? 'Prefiero no saber' : 'Seguir', onclick: () => cerrarAlba(null) })));
    $('alba').hidden = false; Sonido.hecho({ tipo: 'cancion' }, {});
    return true;
  }
  function cerrarAlba(dicho, quieta) {
    if (!alba) return;
    alba.a.dicho = dicho; alba = null; $('alba').hidden = true; frenoLibre = Math.max(frenoLibre, performance.now() + 1500);
    if (quieta) soltarCamara(); else if (previa && !siguiendo) { mover(previa); previa = null; }
  }

  let antes = performance.now();
  function cuadro(ahora) {
    const dt = Math.min(0.1, (ahora - antes) / 1000); antes = ahora;
    if (sim && sim.consultas.length && !esperando) preguntar();
    if (!$('pensando').hidden && ahora > pensarHasta) cartelIA('');
    if (alba && corriendo && ahora > alba.hasta) cerrarAlba(null);
    if (alba && !corriendo) alba.hasta = ahora + ESPERA_ALBA;
    if (sim && corriendo && !alba && !sim.consultas.length) {
      const w = velocidad(ahora, dt), v = ahora < frenoHasta ? Math.min(velFreno, w) : w;
      deuda = Math.min(deuda + dt * v / 2, v * 0.1);
      const tope = performance.now() + 20;
      while (deuda >= 1 && !sim.fin && performance.now() < tope) { sim.paso(); deuda--; if (sim.consultas.length) break; if (sim.ev.length > visto && novedades(ahora)) break; if (oir(ahora)) break; if (amanece(ahora)) break; }
    }
    vigilar(ahora); seguirEquipo(ahora); pasarPelicula(ahora);
    if (!$('momento').hidden && ahora > frenoHasta && corriendo && !alba) { $('momento').hidden = true; marcaMomento = null; if (previa && !siguiendo) { mover(previa); previa = null; } }
    if (sim && sim.tiros > tiros) { tiros = sim.tiros; Sonido.disparo(desde(sim.tiroEn)); }
    ambiente(ahora); dibujar(ahora); pintar(false); requestAnimationFrame(cuadro);
  }
  const compartido = leerEnlace(); textos(); requestAnimationFrame(cuadro);
  cargar(compartido || { lat: -34.2437, lon: -59.4734, nombre: 'San Antonio de Areco' });
})();
