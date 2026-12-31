/* La casa por dentro: dónde está cada persona y qué se le nota. No usa azar ni cambia la partida.
   El motor solo sabe quién está en cada casa. El lugar exacto y quién duerme lo pone esta pantalla;
   las heridas, el hambre, las mordidas, la comida y la puerta son los de la simulación. */
'use strict';
(raiz => {
  const adentro = typeof module !== 'undefined' ? require('./mapa.js').adentro : Mapa.adentro;
  const planos = new WeakMap();
  // El punto del contorno más cercano a (x, y), con la dirección de esa pared.
  function pared(p, x, y) {
    let m = null;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy); if (l < 1e-6) continue;
      const u = Math.max(0, Math.min(1, ((x - p[i]) * dx + (y - p[i + 1]) * dy) / (l * l))), a = p[i] + dx * u, b = p[i + 1] + dy * u, d = Math.hypot(x - a, y - b);
      if (!m || d < m.d) m = { d, x: a, y: b, tx: dx / l, ty: dy / l, l, i, u };
    }
    return m;
  }
  // Tamaño, puerta (hacia la calle por la que se entra) y pared para las provisiones.
  function plano(mapa, b) {
    const e = mapa.edificios[b]; let q = planos.get(e); if (q) return q;
    const p = e.p; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    const hacia = m => { const nx = -m.ty, ny = m.tx, s = adentro(p, m.x + nx * 0.2, m.y + ny * 0.2) ? -1 : 1; return Object.assign(m, { nx: nx * s, ny: ny * s }); };
    const m = pared(p, mapa.nx[e.nodo], mapa.ny[e.nodo]), medio = Math.min(0.5, 1 / m.l), u = Math.max(medio, Math.min(1 - medio, m.u)); // que no quede en la esquina
    m.x = p[m.i] + m.tx * m.l * u; m.y = p[m.i + 1] + m.ty * m.l * u; hacia(m);
    let g = null;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy), x = p[i] + dx / 2, y = p[i + 1] + dy / 2;
      if (l > 1e-6 && (!g || l * Math.min(3, Math.hypot(x - m.x, y - m.y)) > g.v)) g = { v: l * Math.min(3, Math.hypot(x - m.x, y - m.y)), x, y, tx: dx / l, ty: dy / l, l };
    }
    q = { x0, y0, x1, y1, lado: Math.max(x1 - x0, y1 - y0), puerta: m, fondo: hacia(g), lugares: new Map() };
    planos.set(e, q); return q;
  }
  // Lugares donde pararse, del más cercano a la puerta al más lejano. Alcanzan para n personas.
  function lugares(mapa, b, n) {
    const q = plano(mapa, b), e = mapa.edificios[b]; let cupo = 8; while (cupo < n) cupo *= 2;
    if (q.lugares.has(cupo)) return q.lugares.get(cupo);
    let l = [];
    for (let paso = 4; paso > 0.05; paso *= 0.88) {
      const orilla = Math.min(1.1, paso * 0.4); l = [];
      const nx = Math.max(1, Math.floor((q.x1 - q.x0) / paso)), ny = Math.max(1, Math.floor((q.y1 - q.y0) / paso)), dx = (q.x1 - q.x0) / nx, dy = (q.y1 - q.y0) / ny;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = q.x0 + (i + 0.5) * dx, y = q.y0 + (j + 0.5) * dy; if (adentro(e.p, x, y) && pared(e.p, x, y).d >= orilla) l.push([x, y]); }
      if (l.length >= cupo) break;
    }
    if (l.length < n) for (let i = l.length; i < cupo; i++) l.push([e.x + Math.cos(i * 2.4) * 0.03 * i, e.y + Math.sin(i * 2.4) * 0.03 * i]);
    // En un edificio enorme la gente no se desparrama.
    if (l.length > cupo * 1.5) { const d = a => Math.hypot(a[0] - (e.x + q.puerta.x) / 2, a[1] - (e.y + q.puerta.y) / 2); l = l.sort((a, c) => d(a) - d(c)).slice(0, Math.ceil(cupo * 1.5)); }
    const d = a => Math.hypot(a[0] - q.puerta.x, a[1] - q.puerta.y); l.sort((a, c) => d(a) - d(c) || a[0] - c[0] || a[1] - c[1]);
    q.lugares.set(cupo, l); return l;
  }
  function nota(sim, p, pose, peligro) {
    if (pose === 'puerta') return 'en la puerta';
    if (p.mord) return p.mord.oculta ? 'esconde una mordida' : 'tiene una mordida';
    if (p.evHerida && p.salud < 0.6) return sim.o(p, 'malherida', 'malherido');
    if (p.enfermo && p.remedios < 1 && p.salud < 0.9) return 'sin su medicación';
    if (p.salud < 0.45) return 'muy débil';
    if (peligro) return p.miedo > 0.5 ? 'con mucho miedo' : '';
    if (p.hambre > 0.9) return 'sin comer';
    if (pose === 'guardia') return 'de guardia';
    if (p.bebe) return `con ${p.bebe.n}`;
    if (p.duelo > 0.6) return 'de duelo';
    return p.miedo > 0.7 ? 'con miedo' : '';
  }
  function escena(sim, b) {
    const q = plano(sim.mapa, b), todos = [...sim.ocup[b]], sanos = todos.filter(p => p.estado === 'sano').sort((a, c) => a.id - c.id), malos = todos.filter(p => p.estado !== 'sano').sort((a, c) => a.id - c.id);
    const afuera = sim.zombis.filter(z => z.vivo && z.b < 0 && z.asedio === b), l = lugares(sim.mapa, b, todos.length), libre = l.map(() => true), h = sim.hora(), peligro = malos.length || afuera.length;
    const tomar = (i, salto) => { while (!libre[i]) i = (i + salto + l.length) % l.length; libre[i] = false; return l[i]; }, gente = [];
    const poner = (p, pose, i, salto) => { const [x, y] = tomar(i, salto); gente.push({ p, x, y, pose, nota: p.estado === 'sano' ? nota(sim, p, pose, peligro) : '' }); };
    const adultos = sanos.filter(p => p.edad > 15 && p.edad < 71 && p.salud > 0.45 && !p.mord).sort((a, c) => c.val - a.val || a.id - c.id);
    const traban = afuera.length && !malos.length ? adultos.slice(0, 4) : [], duermen = !peligro && (h >= 23 || h < 6), guardia = duermen && sanos.length > 1 && sanos.some(p => p.cree) ? adultos[0] : null;
    for (const z of malos) poner(z, 'zombi', 0, 1);
    for (const p of traban) poner(p, 'puerta', 0, 1);
    if (guardia) poner(guardia, 'guardia', 0, 1);
    for (const p of sanos) if (!traban.includes(p) && p !== guardia) {
      const pose = duermen || (p.salud < 0.45 && !malos.length) ? 'duerme' : 'pie';
      // Los chicos se alejan de la puerta cuando hay peligro; quien tiene una mordida se sienta lejos de todos.
      if (p.mord || (peligro && p.edad < 13)) poner(p, pose, l.length - 1, -1); else poner(p, pose, p.id * 7 % l.length, 1);
    }
    const st = sim.stock[b], cajas = [], n = Math.min(12, Math.ceil(st.comida / 4), Math.max(1, Math.floor(q.fondo.l / 0.8))), f = q.fondo;
    for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * 0.75; cajas.push([f.x + f.tx * s - f.nx * 0.5, f.y + f.ty * s - f.ny * 0.5]); }
    const d = q.puerta, golpean = afuera.map((z, i) => { const s = (i % 4 - (Math.min(4, afuera.length - i + i % 4) - 1) / 2) * 1.1, k = 0.9 + Math.floor(i / 4) * 1.1; return { z, x: d.x + d.nx * k + d.tx * s, y: d.y + d.ny * k + d.ty * s }; });
    return { gente, golpean, cajas: st.comida > 0 ? cajas : [], puerta: d, traba: sim.puerta[b] > 1.2 };
  }
  const api = { plano, lugares, escena };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Casas = api;
})(typeof self !== 'undefined' ? self : this);
