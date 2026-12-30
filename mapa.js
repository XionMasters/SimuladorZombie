/* Convierte la respuesta de OpenStreetMap en calles transitables y edificios.
   Todas las posiciones quedan en metros respecto del centro elegido. */
(function (raiz) {
  'use strict';

  const TIPO = { VIVIENDA: 0, EDIFICIO: 1, COMERCIO: 2, OTRO: 3 };
  const ANCHO = { motorway: 14, trunk: 13, primary: 12, secondary: 10, tertiary: 9, residential: 7, unclassified: 7,
    living_street: 6, pedestrian: 6, service: 4, track: 3, path: 2 };

  function tipoEdificio(t) {
    const b = t.building;
    if (/^(apartments|dormitory|residential)$/.test(b)) return TIPO.EDIFICIO;
    if (/^(house|detached|semidetached_house|terrace|bungalow|hut|cabin)$/.test(b)) return TIPO.VIVIENDA;
    if (t.shop || t.amenity || t.office || /^(retail|commercial|office|supermarket|school|hospital|church|university|public|civic|hotel|kiosk)$/.test(b)) return TIPO.COMERCIO;
    if (/^(industrial|warehouse|garage|garages|shed|roof|carport|greenhouse|barn|service|ruins|construction)$/.test(b)) return TIPO.OTRO;
    return null;
  }

  // Para qué sirve un lugar en el modo historias.
  function usoDe(t) {
    const a = t.amenity, s = t.shop;
    if (a === 'police') return 'comisaria';
    if (/^(hospital|clinic|doctors)$/.test(a)) return 'salud';
    if (a === 'pharmacy') return 'farmacia';
    if (/^(school|kindergarten)$/.test(a)) return 'escuela';
    if (a === 'place_of_worship') return 'iglesia';
    if (/^(supermarket|convenience|greengrocer|butcher|bakery|general)$/.test(s)) return 'comida';
    if (/^(hardware|doityourself)$/.test(s)) return 'ferreteria';
    if (/^(weapons|hunting)$/.test(s)) return 'armeria';
    return null;
  }

  function medir(p) {
    let a = 0, cx = 0, cy = 0;
    const ox = p[0], oy = p[1];
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      const x1 = p[i] - ox, y1 = p[i + 1] - oy, x2 = p[j] - ox, y2 = p[j + 1] - oy;
      const c = x1 * y2 - x2 * y1;
      a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c;
    }
    if (Math.abs(a) < 1e-6) return { area: 0, x: ox, y: oy };
    return { area: Math.abs(a / 2), x: ox + cx / (3 * a), y: oy + cy / (3 * a) };
  }

  function adentro(p, x, y) {
    let si = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > y !== p[j + 1] > y && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) si = !si;
    return si;
  }

  // Une los tramos sueltos de una relación (por ejemplo, las orillas de un río).
  function coser(tramos) {
    const pend = tramos.map(t => t.slice()), anillos = [];
    const igual = (a, i, b, j) => Math.abs(a[i] - b[j]) < 0.5 && Math.abs(a[i + 1] - b[j + 1]) < 0.5;
    while (pend.length) {
      let r = pend.pop(), sigue = true;
      while (sigue && !igual(r, 0, r, r.length - 2)) {
        sigue = false;
        for (let k = 0; k < pend.length; k++) {
          let t = pend[k];
          if (igual(t, t.length - 2, r, r.length - 2)) {
            const inv = [];
            for (let i = t.length - 2; i >= 0; i -= 2) inv.push(t[i], t[i + 1]);
            t = inv;
          }
          if (igual(t, 0, r, r.length - 2)) { r = r.concat(t.slice(2)); pend.splice(k, 1); sigue = true; break; }
        }
      }
      if (r.length >= 6) anillos.push(r);
    }
    return anillos;
  }

  function construirMapa(osm, lat0, lon0, radio) {
    const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574;
    const plano = g => {
      const p = [];
      for (const q of g) if (q) p.push((q.lon - lon0) * kx, (lat0 - q.lat) * ky);
      return p;
    };
    const ids = new Map(), nx = [], ny = [], aristas = [], cortes = new Set();
    const edificios = [], agua = [], rios = [], verde = [], calles = [], puntos = [];
    const lim = radio * 1.04;

    for (const e of osm.elements) {
      const t = e.tags || {};
      if (e.type === 'relation') {
        const tr = (e.members || []).filter(m => m.role !== 'inner' && m.geometry).map(m => plano(m.geometry)).filter(p => p.length >= 4);
        agua.push(...coser(tr));
        continue;
      }
      if (e.type === 'node') { puntos.push({ x: (e.lon - lon0) * kx, y: (lat0 - e.lat) * ky, uso: usoDe(t), nombre: t.name || '' }); continue; }
      if (!e.geometry) continue;
      if (!t.building && !t.highway && usoDe(t)) { const m = medir(plano(e.geometry)); puntos.push({ x: m.x, y: m.y, uso: usoDe(t), nombre: t.name || '' }); }
      if (t.highway) {
        if (t.area === 'yes') continue;
        const nombre = t.name || t.ref || '', ancho = ANCHO[t.highway.replace('_link', '')] || 6;
        let previo = -1, tramo = [], afuera = false;
        const cerrar = () => { if (tramo.length >= 4) calles.push({ p: tramo, ancho, nombre }); tramo = []; };
        for (let k = 0; k < e.geometry.length; k++) {
          const g = e.geometry[k];
          const x = g ? (g.lon - lon0) * kx : Infinity, y = g ? (lat0 - g.lat) * ky : Infinity;
          if (Math.hypot(x, y) > lim) { if (previo >= 0) cortes.add(previo); previo = -1; afuera = true; cerrar(); continue; }
          let id = ids.get(e.nodes[k]);
          if (id === undefined) { id = nx.length; ids.set(e.nodes[k], id); nx.push(x); ny.push(y); }
          if (afuera) { cortes.add(id); afuera = false; }
          if (previo >= 0 && previo !== id) aristas.push([previo, id, nombre]);
          previo = id; tramo.push(x, y);
        }
        cerrar();
      } else if (t.building) {
        const p = plano(e.geometry); p.length -= 2;
        if (p.length < 6) continue;
        const m = medir(p);
        if (m.area < 12 || Math.hypot(m.x, m.y) > lim) continue;
        let tipo = tipoEdificio(t);
        if (tipo === null) tipo = (parseInt(t['building:levels']) || 1) > 2 ? TIPO.EDIFICIO : TIPO.VIVIENDA;
        const pisos = Math.min(60, Math.max(1, parseInt(t['building:levels']) || (tipo === TIPO.EDIFICIO ? 4 : 1)));
        edificios.push({ p, x: m.x, y: m.y, area: m.area, pisos, tipo, nombre: t.name || '', uso: usoDe(t) });
      } else if (t.natural === 'water') agua.push(plano(e.geometry));
      else if (t.waterway) rios.push({ p: plano(e.geometry), ancho: t.waterway === 'river' ? 14 : t.waterway === 'canal' ? 8 : 3 });
      else if (t.leisure) verde.push(plano(e.geometry));
    }
    const m = terminar({ nx, ny, aristas, cortes, edificios, agua, rios, verde, calles, radio });
    for (const q of puntos) {
      let mejor = null, dm = 80;
      for (const e of m.edificios) { const d = Math.hypot(e.x - q.x, e.y - q.y) + (e.uso ? 40 : 0); if (d < dm) { dm = d; mejor = e; } }
      if (mejor && q.uso && !mejor.uso) { mejor.uso = q.uso; if (q.nombre) mejor.nombre = q.nombre; }
    }
    return m;
  }

  function terminar(m) {
    // Solo la red conectada más grande: evita gente atrapada en calles sueltas.
    const n0 = m.nx.length;
    if (!n0) throw new Error('No hay calles en esa zona. Probá otro lugar o un radio mayor.');
    const padre = Int32Array.from({ length: n0 }, (_, i) => i);
    const raizDe = i => { while (padre[i] !== i) { padre[i] = padre[padre[i]]; i = padre[i]; } return i; };
    for (const [a, b] of m.aristas) padre[raizDe(a)] = raizDe(b);
    const tam = new Int32Array(n0);
    for (let i = 0; i < n0; i++) tam[raizDe(i)]++;
    let mayor = 0;
    for (let i = 0; i < n0; i++) if (tam[i] > tam[mayor]) mayor = i;
    const nuevo = new Int32Array(n0).fill(-1), nx = [], ny = [];
    for (let i = 0; i < n0; i++) if (raizDe(i) === mayor) { nuevo[i] = nx.length; nx.push(m.nx[i]); ny.push(m.ny[i]); }
    const n = nx.length, vistas = new Set(), ar = [];
    for (const [a, b, nom] of m.aristas) {
      const u = nuevo[a], v = nuevo[b];
      if (u < 0 || u === v) continue;
      const k = Math.min(u, v) * n + Math.max(u, v);
      if (vistas.has(k)) continue;
      vistas.add(k);
      ar.push([u, v, Math.max(0.5, Math.hypot(nx[u] - nx[v], ny[u] - ny[v])), nom]);
    }
    if (n < 10) throw new Error('La zona tiene muy pocas calles para simular. Probá un radio mayor.');
    const ini = new Int32Array(n + 1);
    for (const [u, v] of ar) { ini[u + 1]++; ini[v + 1]++; }
    for (let i = 0; i < n; i++) ini[i + 1] += ini[i];
    const pos = ini.slice(), hacia = new Int32Array(ar.length * 2), largo = new Float32Array(ar.length * 2), arista = new Int32Array(ar.length * 2);
    ar.forEach(([u, v, l], k) => {
      hacia[pos[u]] = v; largo[pos[u]] = l; arista[pos[u]++] = k;
      hacia[pos[v]] = u; largo[pos[v]] = l; arista[pos[v]++] = k;
    });
    const metros = ar.reduce((s, a) => s + a[2], 0);

    // En muchos pueblos nadie dibujó las casas: se completan sobre las calles.
    let estimados = 0;
    const zonas = m.agua.concat(m.verde).filter(p => p.length >= 6);
    const ocupado = (x, y) => zonas.some(p => adentro(p, x, y)) || m.rios.some(r => {
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const vx = r.p[i + 2] - r.p[i], vy = r.p[i + 3] - r.p[i + 1];
        const q = Math.max(0, Math.min(1, ((x - r.p[i]) * vx + (y - r.p[i + 1]) * vy) / (vx * vx + vy * vy || 1)));
        if (Math.hypot(r.p[i] + vx * q - x, r.p[i + 1] + vy * q - y) < r.ancho / 2 + 8) return true;
      }
      return false;
    });
    if (m.edificios.length < metros / 70) {
      const celdas = new Set(m.edificios.map(e => Math.floor(e.x / 16) + ',' + Math.floor(e.y / 16)));
      for (const [u, v, l] of ar) {
        const dx = (nx[v] - nx[u]) / l, dy = (ny[v] - ny[u]) / l;
        for (let s = 14; s < l - 12; s += 18) for (const lado of [-1, 1]) {
          const x = nx[u] + dx * s - dy * lado * 14, y = ny[u] + dy * s + dx * lado * 14;
          const c = Math.floor(x / 16) + ',' + Math.floor(y / 16);
          if (celdas.has(c)) continue;
          if (ocupado(x, y)) continue;
          celdas.add(c);
          const a = 6, b = 5, q = [];
          for (const [i, j] of [[-a, -b], [a, -b], [a, b], [-a, b]]) q.push(x + dx * i - dy * j, y + dy * i + dx * j);
          m.edificios.push({ p: q, x, y, area: 120, pisos: 1, tipo: TIPO.VIVIENDA, nombre: '', estimado: true });
          estimados++;
        }
      }
    }
    if (!m.edificios.length) throw new Error('No se encontraron edificios en la zona.');

    const paso = 60, grilla = new Map(), clave = (a, b) => a * 100003 + b;
    for (let i = 0; i < n; i++) {
      const k = clave(Math.floor(nx[i] / paso), Math.floor(ny[i] / paso));
      (grilla.get(k) || grilla.set(k, []).get(k)).push(i);
    }
    const nodoCercano = (x, y) => {
      const cx = Math.floor(x / paso), cy = Math.floor(y / paso);
      let mejor = -1, dm = Infinity;
      for (let r = 0; r < 60; r++) {
        for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          for (const q of grilla.get(clave(cx + i, cy + j)) || []) {
            const d = (nx[q] - x) ** 2 + (ny[q] - y) ** 2;
            if (d < dm) { dm = d; mejor = q; }
          }
        }
        if (mejor >= 0 && dm <= (r * paso) ** 2) break;
      }
      return mejor;
    };
    for (const e of m.edificios) e.nodo = nodoCercano(e.x, e.y);

    const salidas = [...m.cortes].map(i => nuevo[i]).filter(i => i >= 0);
    // Población sugerida: 1 persona cada 38 m² construidos de vivienda.
    let hab = 0;
    for (const e of m.edificios) if (e.tipo <= 1) hab += Math.max(1, Math.min(e.area, 2500) * e.pisos / 38);
    return {
      n, nx: Float32Array.from(nx), ny: Float32Array.from(ny), ini, hacia, largo, arista, nAristas: ar.length,
      extremos: ar.map(a => [a[0], a[1]]), nombres: ar.map(a => a[3]), edificios: m.edificios, estimados, salidas,
      agua: m.agua, rios: m.rios, verde: m.verde, calles: m.calles, radio: m.radio, metros,
      sugerida: Math.round(hab), nodoCercano,
    };
  }

  // Ciudad inventada, para jugar sin conexión.
  function ciudadInventada(radio) {
    const nx = [], ny = [], aristas = [], cortes = new Set(), calles = [], edificios = [], id = new Map();
    const paso = 90, k = Math.floor(radio / paso), sub = 3;
    const nodo = (x, y) => {
      const c = Math.round(x) + ',' + Math.round(y);
      if (!id.has(c)) { id.set(c, nx.length); nx.push(x); ny.push(y); }
      return id.get(c);
    };
    for (let i = -k; i <= k; i++) for (const v of [0, 1]) {
      const nombre = (v ? 'Avenida ' : 'Calle ') + (i + k + 1), p = [];
      let prev = -1;
      for (let s = -k * sub; s <= k * sub; s++) {
        const a = i * paso, b = s * paso / sub, x = v ? a : b, y = v ? b : a;
        if (Math.hypot(x, y) > radio) { if (prev >= 0) cortes.add(prev); prev = -1; continue; }
        const q = nodo(x, y);
        if (prev >= 0) aristas.push([prev, q, nombre]); else cortes.add(q);
        prev = q; p.push(x, y);
      }
      if (prev >= 0) cortes.add(prev);
      if (p.length > 2) calles.push({ p, ancho: i % 4 ? 7 : 11, nombre });
    }
    return terminar({ nx, ny, aristas, cortes, edificios, agua: [], rios: [], verde: [], calles, radio });
  }

  const api = { construirMapa, ciudadInventada, adentro, TIPO };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Mapa = api;
})(typeof self !== 'undefined' ? self : this);
