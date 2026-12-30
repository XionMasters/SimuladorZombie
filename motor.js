/* Motor de la simulación. No toca la pantalla: también corre en Node (prueba.js).
   Cada paso equivale a 1 segundo simulado. */
(function (raiz) {
  'use strict';

  const E = { SANO: 0, MORDIDO: 1, ZOMBI: 2, MUERTO: 3, EVACUADO: 4 };
  const M = { RUTINA: 0, HUIR: 1, PELEAR: 2, FAMILIA: 3, CASA: 4, REFUGIO: 5, EVACUAR: 6 };
  const METAS = ['Seguir con su día', 'Huir', 'Pelear', 'Buscar a su familia', 'Encerrarse en casa', 'Ir a un refugio', 'Irse de la ciudad'];
  const RASGOS = ['Valentía', 'Empatía', 'Sociabilidad', 'Prudencia', 'Confianza'];
  const V = 0, EM = 1, SO = 2, PR = 3, CO = 4;
  const CARACTER = [
    ['Evita el conflicto', 'Va de frente'], ['Primero se cuida a sí', 'Cuida a los demás'],
    ['Prefiere la soledad', 'Busca compañía'], ['Se arriesga', 'Planifica todo'], ['Desconfía de todos', 'Confía en los demás'],
  ];
  const NOMBRES = ('Ana Bruno Carla Diego Elena Fabián Gabriela Hugo Inés Joaquín Karina Lucas Marta Nicolás Olga Pablo Romina Sergio ' +
    'Teresa Ulises Valeria Walter Ximena Yamila Agustín Belén Camilo Delfina Emilio Florencia Gastón Helena Iván Julia Leandro Mónica ' +
    'Néstor Paula Ramiro Silvia Tomás Victoria Andrés Beatriz Clara Damián Estela Facundo Graciela Ignacio Lorena Martín Noelia Oscar ' +
    'Patricia Raúl Sofía Tobías Vera Alicia').split(' ');
  const APELLIDOS = ('Acosta Benítez Cabrera Domínguez Escobar Ferreyra Giménez Herrera Ibarra Juárez Ledesma Maldonado Navarro Ojeda ' +
    'Peralta Quiroga Ríos Sosa Toledo Vega Aguirre Bravo Correa Duarte Figueroa Godoy Luna Medina Núñez Ponce Rivero Suárez Vera Zárate ' +
    'Molina Paz Roldán Silva Torres Bianchi Rossi Fontana').split(' ');
  const MAX_REFUGIOS = 24, CELDA = 25;

  const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

  class Simulacion {
    constructor(mapa, op) {
      this.mapa = mapa;
      this.op = Object.assign({ poblacion: 3000, semilla: 1, hora: 9, zombis: 5, velZombi: 1.8, incubacion: 10, origen: null, cerrada: false }, op);
      this.s = this.op.semilla >>> 0;
      this.t = 0;
      this.cronica = []; this.historia = [];
      this.social = { avisos: 0, rescates: 0, reencuentros: 0, grupos: 0, ocultas: 0, expulsados: 0, falsas: 0, cuidados: 0, abandonos: 0 };
      this.infectadosFuera = 0; this.muertosZombi = 0;
      this.patrullas = []; this.refugios = []; this.barricadas = [];
      this.bloq = new Uint8Array(mapa.nAristas);
      this.rutas = new Map();
      this.maxRutas = Math.max(200, Math.floor(160e6 / (4 * mapa.n)));
      this.fin = null; this.alerta = false; this.primeros = {};
      this.crear();
      this.medir();
    }

    rnd() {
      let t = this.s = (this.s + 0x6D2B79F5) | 0;
      t = Math.imul(t ^ t >>> 15, 1 | t);
      t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    ent(n) { return Math.floor(this.rnd() * n); }
    campana() { return (this.rnd() + this.rnd() + this.rnd()) / 3; }

    /* ---------- creación de la población ---------- */
    crear() {
      const m = this.mapa, N = this.N = this.op.poblacion, nE = m.edificios.length;
      const f = () => new Float32Array(N), i32 = v => new Int32Array(N).fill(v), u8 = () => new Uint8Array(N);
      this.x = f(); this.y = f(); this.pos = f();
      this.na = i32(0); this.nb = i32(0); this.largo = f();
      this.estado = u8(); this.meta = u8(); this.dentro = i32(-1); this.dest = i32(-1); this.destEd = i32(-1);
      this.casa = i32(0); this.trabajo = i32(0); this.edad = u8(); this.nom = new Uint16Array(N); this.ape = new Uint16Array(N);
      this.famIni = i32(0); this.famTam = u8(); this.sabe = new Uint32Array(N); this.amigo = i32(-1);
      this.rasgo = new Float32Array(N * 5);
      this.miedo = f(); this.duelo = f(); this.culpa = f(); this.sospecha = f(); this.cree = f(); this.energia = f().fill(1);
      this.lider = i32(-1); this.cambia = i32(0); this.pausa = i32(0); this.salir = i32(0); this.objetivo = i32(-1);
      this.oculta = u8(); this.aviso = u8(); this.asedio = i32(-1); this.motivo = u8(); this.susto = i32(0);
      this.memoria = new Array(N);
      this.ocup = Array.from({ length: nE + MAX_REFUGIOS }, () => []);
      this.edx = new Float32Array(nE + MAX_REFUGIOS); this.edy = new Float32Array(nE + MAX_REFUGIOS);
      this.edn = new Int32Array(nE + MAX_REFUGIOS); this.puerta = new Float32Array(nE + MAX_REFUGIOS).fill(1);
      this.nE = nE;
      this.edPorNodo = new Map();
      const ac = new Float64Array(nE), lugares = [];
      let suma = 0;
      m.edificios.forEach((e, k) => {
        this.edx[k] = e.x; this.edy[k] = e.y; this.edn[k] = e.nodo;
        this.agregarANodo(k);
        if (e.tipo <= 1) suma += Math.min(e.area, 2500) * e.pisos;
        ac[k] = suma;
        if (e.tipo >= 2) lugares.push(k);
      });
      if (!suma) for (let k = 0; k < nE; k++) ac[k] = suma = k + 1;
      const sortear = () => {
        const r = this.rnd() * suma; let a = 0, b = nE - 1;
        while (a < b) { const c = (a + b) >> 1; if (ac[c] > r) b = c; else a = c + 1; }
        return a;
      };
      const tamanos = [1, 1, 2, 2, 2, 3, 3, 4, 4, 5];
      for (let i = 0; i < N;) {
        const tam = Math.min(N - i, tamanos[this.ent(10)]), casa = sortear(), ap = this.ent(APELLIDOS.length), base = 24 + this.ent(50);
        for (let k = 0; k < tam; k++, i++) {
          this.famIni[i] = i - k; this.famTam[i] = tam; this.casa[i] = casa; this.ape[i] = ap; this.nom[i] = this.ent(NOMBRES.length);
          this.edad[i] = k < 2 ? lim(base + this.ent(7) - 3, 18, 90) : base < 58 ? 4 + this.ent(Math.max(3, Math.min(22, base - 20))) : 18 + this.ent(30);
          for (let r = 0; r < 5; r++) this.rasgo[i * 5 + r] = lim((this.campana() - 0.5) * 1.7 + 0.5, 0.02, 0.98);
          this.trabajo[i] = lugares.length && this.rnd() < 0.7 ? lugares[this.ent(lugares.length)] : this.ent(nE);
          this.amigo[i] = this.ent(N);
          this.cambia[i] = this.ent(6);
          this.entrar(i, casa);
          this.salir[i] = this.ent(3600);
        }
      }
      // Parte de la gente ya está en la calle cuando empieza.
      const calle = this.esNoche() ? 0.05 : 0.3;
      for (let i = 0; i < N; i++) if (this.edad[i] >= 13 && this.rnd() < calle) {
        this.ponerEnNodo(i, this.edn[this.rnd() < 0.5 ? this.trabajo[i] : sortear()]);
        this.irA(i, this.rnd() < 0.5 ? this.trabajo[i] : this.casa[i]);
      }
      this.brote();
      this.elegirProtagonistas();
      this.grilla();
    }

    agregarANodo(b) {
      const n = this.edn[b];
      if (!this.edPorNodo.has(n)) this.edPorNodo.set(n, []);
      this.edPorNodo.get(n).push(b);
    }

    brote() {
      const o = this.op.origen || (() => { const n = this.ent(this.mapa.n); return { x: this.mapa.nx[n], y: this.mapa.ny[n] }; })();
      this.origen = o;
      const orden = Array.from({ length: this.N }, (_, i) => i).sort((a, b) =>
        (this.x[a] - o.x) ** 2 + (this.y[a] - o.y) ** 2 - (this.x[b] - o.x) ** 2 - (this.y[b] - o.y) ** 2 || a - b);
      const n0 = this.mapa.nodoCercano(o.x, o.y);
      for (let k = 0; k < Math.min(this.op.zombis, this.N - 1); k++) {
        const i = orden[k];
        this.salirDe(i); this.ponerEnNodo(i, n0);
        this.estado[i] = E.MORDIDO; this.recordar(i, 'Tengo fiebre. No sé qué me pasa.', 'mal');
        this.convertir(i, true);
      }
      this.contar(`Empieza el brote en ${this.lugar(orden[0])}`, 'mal', orden[0]);
    }

    elegirProtagonistas() {
      this.protas = [];
      const usados = new Set();
      for (let r = 0; r < 5; r++) for (const signo of [1, -1]) {
        let mejor = -1, pm = -9;
        for (let q = 0; q < 300; q++) {
          const i = this.ent(this.N);
          if (this.estado[i] !== E.SANO || this.edad[i] < 16 || this.famTam[i] < 2 || usados.has(this.famIni[i])) continue;
          const p = (this.rasgo[i * 5 + r] - 0.5) * signo;
          if (p > pm) { pm = p; mejor = i; }
        }
        if (mejor >= 0) { this.protas.push(mejor); usados.add(this.famIni[mejor]); }
      }
      this.esProta = new Uint8Array(this.N);
      for (const i of this.protas) this.esProta[i] = 1;
    }

    /* ---------- textos ---------- */
    nombre(i) { return NOMBRES[this.nom[i]] + ' ' + APELLIDOS[this.ape[i]]; }
    pila(i) { return NOMBRES[this.nom[i]]; }
    caracter(i) {
      let r = 0;
      for (let k = 1; k < 5; k++) if (Math.abs(this.rasgo[i * 5 + k] - 0.5) > Math.abs(this.rasgo[i * 5 + r] - 0.5)) r = k;
      return CARACTER[r][this.rasgo[i * 5 + r] > 0.5 ? 1 : 0];
    }
    lugar(i) {
      if (this.dentro[i] >= this.nE) return 'el refugio';
      const m = this.mapa;
      for (const n of [this.na[i], this.nb[i]]) for (let k = m.ini[n]; k < m.ini[n + 1]; k++) if (m.nombres[m.arista[k]]) return m.nombres[m.arista[k]];
      return 'una calle sin nombre';
    }
    segundosDelDia(t = this.t) { return (this.op.hora * 3600 + t) % 86400; }
    reloj(t = this.t) {
      const s = this.segundosDelDia(t), d = Math.floor((this.op.hora * 3600 + t) / 86400) + 1;
      return `Día ${d}, ${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
    }
    esNoche() { const h = this.segundosDelDia() / 3600; return h < 7 || h >= 21; }
    recordar(i, texto, tipo = 'neutro') {
      const l = this.memoria[i] || (this.memoria[i] = []);
      // No anotar lo mismo una y otra vez en pocos minutos.
      const c = texto.startsWith('Corro.') ? 6 : 99;
      for (let k = l.length - 1; k >= Math.max(0, l.length - 8) && l[k].t > this.t - 900; k--) if (l[k].texto.slice(0, c) === texto.slice(0, c)) return;
      l.push({ t: this.t, texto, tipo });
      if (l.length > 40) l.splice(1, 1); // conserva el primer recuerdo y los últimos
      if (this.esProta && this.esProta[i] && tipo !== 'neutro') this.contar(`${this.nombre(i)}: “${texto}”`, tipo, i);
    }
    contar(texto, tipo, quien = -1) {
      this.cronica.push({ t: this.t, texto, tipo, quien });
      if (this.cronica.length > 400) this.cronica.shift();
    }
    primera(clave, texto, tipo, i) { if (!this.primeros[clave]) { this.primeros[clave] = 1; this.contar(texto, tipo, i); } }

    /* ---------- posición y rutas ---------- */
    entrar(i, b) {
      this.dentro[i] = b; this.ocup[b].push(i);
      this.x[i] = this.edx[b]; this.y[i] = this.edy[b]; this.na[i] = this.nb[i] = this.edn[b]; this.pos[i] = this.largo[i] = 0;
    }
    salirDe(i) {
      const b = this.dentro[i];
      if (b < 0) return;
      const l = this.ocup[b], k = l.indexOf(i);
      l[k] = l[l.length - 1]; l.pop();
      this.dentro[i] = -1;
      this.ponerEnNodo(i, this.edn[b]);
    }
    ponerEnNodo(i, n) {
      if (this.dentro[i] >= 0) { this.salirDe(i); }
      this.na[i] = this.nb[i] = n; this.pos[i] = this.largo[i] = 0; this.x[i] = this.mapa.nx[n]; this.y[i] = this.mapa.ny[n];
    }
    irA(i, b) { this.destEd[i] = b; this.dest[i] = this.edn[b]; }

    // Tabla "desde cada esquina, por dónde sigo" hacia un destino (-2 = cualquier salida).
    ruta(dest) {
      let r = this.rutas.get(dest);
      if (r) return r;
      if (this.presupuesto <= 0) return null;
      this.presupuesto--;
      const m = this.mapa, n = m.n;
      r = new Int32Array(n).fill(-1);
      const d = this._d || (this._d = new Float64Array(n)); d.fill(Infinity);
      const hq = [], hd = [];
      const meter = (q, v) => {
        let k = hq.length; hq.push(q); hd.push(v);
        while (k) { const p = (k - 1) >> 1; if (hd[p] <= v) break; hq[k] = hq[p]; hd[k] = hd[p]; k = p; }
        hq[k] = q; hd[k] = v;
      };
      const sacar = () => {
        const q = hq[0], v = hq.pop(), w = hd.pop(), L = hq.length;
        if (L) {
          let k = 0;
          for (;;) { let c = 2 * k + 1; if (c >= L) break; if (c + 1 < L && hd[c + 1] < hd[c]) c++; if (hd[c] >= w) break; hq[k] = hq[c]; hd[k] = hd[c]; k = c; }
          hq[k] = v; hd[k] = w;
        }
        return q;
      };
      for (const o of dest === -2 ? m.salidas : [dest]) { d[o] = 0; r[o] = -2; meter(o, 0); }
      while (hq.length) {
        const dv = hd[0], u = sacar();
        if (dv > d[u]) continue;
        for (let k = m.ini[u]; k < m.ini[u + 1]; k++) {
          if (this.bloq[m.arista[k]]) continue;
          const v = m.hacia[k], nd = dv + m.largo[k];
          if (nd < d[v]) { d[v] = nd; r[v] = u; meter(v, nd); }
        }
      }
      if (this.rutas.size >= this.maxRutas) this.rutas.delete(this.rutas.keys().next().value);
      this.rutas.set(dest, r);
      return r;
    }

    tomar(i, a, b) {
      const m = this.mapa;
      for (let k = m.ini[a]; k < m.ini[a + 1]; k++) if (m.hacia[k] === b && !this.bloq[m.arista[k]]) {
        this.na[i] = a; this.nb[i] = b; this.largo[i] = m.largo[k]; this.pos[i] = 0; return true;
      }
      return false;
    }
    girar(i) { const a = this.na[i]; this.na[i] = this.nb[i]; this.nb[i] = a; this.pos[i] = this.largo[i] - this.pos[i]; }

    avanzar(i, metros, elegir) {
      const m = this.mapa;
      for (let g = 0; g < 12 && metros > 0; g++) {
        const falta = this.largo[i] - this.pos[i];
        if (falta > metros) { this.pos[i] += metros; break; }
        metros -= falta; this.pos[i] = this.largo[i];
        const n = this.nb[i], sig = elegir(n);
        if (sig < 0 || !this.tomar(i, n, sig)) break;
      }
      const a = this.na[i], b = this.nb[i], q = this.largo[i] ? this.pos[i] / this.largo[i] : 0;
      this.x[i] = m.nx[a] + (m.nx[b] - m.nx[a]) * q; this.y[i] = m.ny[a] + (m.ny[b] - m.ny[a]) * q;
    }

    /* ---------- vecindad ---------- */
    grilla() {
      const R = this.mapa.radio * 1.1, W = this.W = Math.ceil(2 * R / CELDA) + 1;
      this.R = R;
      for (const [nom, z] of [['gh', false], ['gz', true]]) {
        const g = this[nom] || (this[nom] = { ini: new Int32Array(W * W + 1), lista: new Int32Array(this.N) });
        g.ini.fill(0);
        for (let i = 0; i < this.N; i++) if (this.enCalle(i, z)) g.ini[this.celda(this.x[i], this.y[i]) + 1]++;
        for (let c = 0; c < W * W; c++) g.ini[c + 1] += g.ini[c];
        const p = this._p || (this._p = new Int32Array(W * W + 1)); p.set(g.ini);
        for (let i = 0; i < this.N; i++) if (this.enCalle(i, z)) g.lista[p[this.celda(this.x[i], this.y[i])]++] = i;
      }
    }
    enCalle(i, z) { return this.dentro[i] < 0 && (z ? this.estado[i] === E.ZOMBI : this.estado[i] <= E.MORDIDO); }
    celda(x, y) { const W = this.W; return lim(Math.floor((y + this.R) / CELDA), 0, W - 1) * W + lim(Math.floor((x + this.R) / CELDA), 0, W - 1); }
    // Recorre los cercanos vigentes; f(j, d²) puede devolver true para cortar.
    cerca(g, x, y, r, f, z) {
      const W = this.W, a = lim(Math.floor((x - r + this.R) / CELDA), 0, W - 1), b = lim(Math.floor((x + r + this.R) / CELDA), 0, W - 1);
      const c = lim(Math.floor((y - r + this.R) / CELDA), 0, W - 1), d = lim(Math.floor((y + r + this.R) / CELDA), 0, W - 1);
      for (let cy = c; cy <= d; cy++) for (let k = g.ini[cy * W + a]; k < g.ini[cy * W + b + 1]; k++) {
        const j = g.lista[k];
        if (!this.enCalle(j, z)) continue;
        const q = (this.x[j] - x) ** 2 + (this.y[j] - y) ** 2;
        if (q <= r * r && f(j, q)) return;
      }
    }
    masCerca(g, i, r, z) {
      let mejor = -1, dm = Infinity;
      this.cerca(g, this.x[i], this.y[i], r, (j, q) => { if (j !== i && q < dm && (z || this.estado[j] === E.SANO)) { dm = q; mejor = j; } }, z);
      this.dist = Math.sqrt(dm);
      return mejor;
    }

    /* ---------- mente ---------- */
    // Cuánto pesa cada opción para esta persona, ahora mismo.
    pesos(i, peligro) {
      const r = i * 5, R = this.rasgo, c = this.cree[i], nino = this.edad[i] < 13;
      const val = lim(R[r + V] + this.culpa[i] * 0.3 - this.duelo[i] * 0.1), emp = R[r + EM], pru = R[r + PR], con = R[r + CO];
      const w = this._w || (this._w = new Float32Array(7));
      const enCasa = this.dentro[i] === this.casa[i];
      w[M.RUTINA] = 0.55 * (1 - c) + 0.05;
      w[M.HUIR] = peligro > 0 ? 0.5 + peligro * (1.25 - val) + this.miedo[i] * 0.3 : 0;
      w[M.PELEAR] = peligro > 0.35 && !nino && this.edad[i] < 75 ? peligro * val * 1.25 + (this.lider[i] >= 0 ? 0.12 : 0) - this.miedo[i] * 0.25 : 0;
      w[M.FAMILIA] = this.familiarAfuera(i) >= 0 && !nino ? c * (0.15 + emp * 0.95) : 0;
      w[M.CASA] = c * (0.25 + pru * 0.55) + (enCasa ? 0.12 : 0) - (enCasa && this.puerta[this.casa[i]] < 0.5 ? 0.6 : 0);
      w[M.REFUGIO] = this.refugioLibre(i) >= 0 ? c * (0.15 + con * 0.8 + (this.alerta ? 0.1 : 0)) : 0;
      w[M.EVACUAR] = !this.op.cerrada && this.mapa.salidas.length && !nino ? c * (0.2 + (1 - pru) * 0.3 + this.miedo[i] * 0.35 + this.duelo[i] * 0.1) : 0;
      return w;
    }
    familiarAfuera(i) {
      const a = this.famIni[i];
      for (let k = 0; k < this.famTam[i]; k++) {
        const j = a + k;
        if (j !== i && this.estado[j] <= E.MORDIDO && this.dentro[j] < 0 && !(this.sabe[i] >> k & 1) && this.lider[j] !== i && this.lider[i] !== j &&
          !(this.cree[j] > 0.5 && (this.meta[j] === M.CASA || this.meta[j] === M.REFUGIO || (this.lider[j] >= 0 && this.lider[j] === this.lider[i])))) return j;
      }
      return -1;
    }
    refugioLibre(i) {
      let m = -1, dm = Infinity;
      for (const r of this.refugios) {
        if (this.dentro[i] !== r.b && this.ocup[r.b].length >= r.cupo) continue;
        if (this.puerta[r.b] <= 0) continue;
        const d = (r.x - this.x[i]) ** 2 + (r.y - this.y[i]) ** 2;
        if (d < dm) { dm = d; m = r.b; }
      }
      return m;
    }
    peligroPara(i) {
      if (this.dentro[i] >= 0) return this.puerta[this.dentro[i]] < 0.5 ? 0.6 : 0;
      const vista = this.esNoche() ? 28 : 50, z = this.masCerca(this.gz, i, vista, true);
      this.zc = z;
      return z < 0 ? 0 : lim(1.1 - this.dist / vista, 0.05, 1);
    }

    creer(i, cuanto) {
      const antes = this.cree[i];
      this.cree[i] = Math.max(antes, lim(cuanto));
      if (antes < 0.55 && this.cree[i] >= 0.55 && !(this.aviso[i] & 1)) this.avisar(i);
    }
    avisar(i) {
      this.aviso[i] |= 1;
      const ids = [];
      for (let k = 0; k < this.famTam[i]; k++) ids.push(this.famIni[i] + k);
      if (this.rasgo[i * 5 + SO] > 0.4) ids.push(this.amigo[i]);
      for (const j of ids) {
        if (j === i || this.estado[j] > E.MORDIDO || this.cree[j] >= 0.55) continue;
        const conf = this.rasgo[j * 5 + CO];
        this.social.avisos++;
        if (this.rnd() < 0.25 + conf * 0.7) {
          this.recordar(j, `Me llamó ${this.pila(i)}. Dice que hay gente atacando gente. Le creo.`, 'alerta');
          // Se propaga en pasos siguientes, no en cadena instantánea.
          this.cree[j] = Math.max(this.cree[j], 0.54); this.sospecha[j] += 0.1; this.cambia[j] = this.t + 20 + this.ent(120);
        } else this.recordar(j, `${this.pila(i)} me contó algo de unos ataques. No le creí.`);
      }
    }

    fijarMeta(i, meta) {
      const antes = this.meta[i];
      this.meta[i] = meta;
      if (meta === M.FAMILIA) {
        const j = this.familiarAfuera(i);
        if (j >= 0) {
          this.objetivo[i] = j; this.dest[i] = this.nb[j]; this.destEd[i] = -1;
          if (antes !== meta) this.recordar(i, `Salgo a buscar a ${this.pila(j)}.`, 'alerta');
        }
      } else if (meta === M.CASA) {
        this.irA(i, this.casa[i]);
        if (antes !== meta && this.dentro[i] !== this.casa[i]) this.recordar(i, 'Vuelvo a casa y cierro todo.');
      } else if (meta === M.REFUGIO) {
        this.irA(i, this.refugioLibre(i));
        if (antes !== meta) this.recordar(i, 'Voy para el refugio.');
      } else if (meta === M.EVACUAR) {
        this.dest[i] = -2; this.destEd[i] = -1;
        if (antes !== meta) this.recordar(i, 'Me voy de la ciudad.', 'alerta');
      } else if (meta === M.HUIR && antes !== meta) {
        this.recordar(i, `Corro. Están en ${this.lugar(i)}.`);
      } else if (meta === M.PELEAR && antes !== meta) {
        this.recordar(i, 'No voy a correr. Me defiendo.', 'alerta');
      }
    }

    decidir(i) {
      const t = this.t, r = i * 5;
      const peligro = this.peligroPara(i), z = this.dentro[i] < 0 ? this.zc : -1;
      this.miedo[i] = lim(this.miedo[i] * 0.985 + peligro * 0.12 * (1.4 - this.rasgo[r + V]));
      this.duelo[i] *= 0.9995;
      if (z >= 0) {
        if (this.cree[i] < 0.55 && !(this.aviso[i] & 4)) {
          this.aviso[i] |= 4;
          this.recordar(i, `Vi a alguien morder a otra persona en ${this.lugar(i)}.`, 'mal');
          this.primera('visto', `${this.nombre(i)} es la primera persona en ver un ataque y entenderlo`, 'alerta', i);
        }
        // Entender lo que se ve lleva unos segundos, más para quien no lo esperaba.
        this.creer(i, this.cree[i] + 0.08 + this.rasgo[r + PR] * 0.2 + peligro * 0.1);
      } else if (this.cree[i] > 0.5 && !(this.aviso[i] & 1)) this.creer(i, 0.7);
      this.cambia[i] = t + (peligro > 0 ? 2 : this.dentro[i] >= 0 ? 25 + this.ent(20) : 6 + this.ent(5));

      if (peligro > 0) this.susto[i] = t + 40;
      else if (this.meta[i] === M.HUIR && this.dentro[i] < 0 && t < this.susto[i]) return; // sigue corriendo un rato

      if (this.dentro[i] < 0) this.conversar(i);
      if (this.cree[i] > 0.5) this.extrañar(i);
      if (this.estado[i] === E.MORDIDO) this.vivirMordido(i);
      if (this.estado[i] > E.MORDIDO) return;

      let L = this.lider[i];
      if (L >= 0 && this.lider[L] >= 0) L = this.lider[i] = this.lider[L] === i ? -1 : this.lider[L]; // sin cadenas de líderes
      if (L >= 0 && peligro < 0.4) {
        const roto = this.estado[L] > E.MORDIDO || (this.dentro[L] < 0 && this.dentro[i] < 0 && Math.hypot(this.x[L] - this.x[i], this.y[L] - this.y[i]) > 90);
        if (roto) {
          if (this.estado[L] === E.ZOMBI || this.estado[L] === E.MUERTO) this.recordar(i, `Perdimos a ${this.pila(L)}. No sé a quién seguir.`, 'mal');
          this.lider[i] = -1;
        } else {
          this.motivo[i] = 1;
          if (this.meta[L] !== M.HUIR && this.meta[L] !== M.PELEAR) {
            this.meta[i] = this.meta[L]; this.objetivo[i] = this.objetivo[L]; this.dest[i] = this.dest[L]; this.destEd[i] = this.destEd[L];
            if (this.dentro[i] >= 0 && this.dentro[L] < 0) this.salir[i] = t;
            else if (this.dentro[i] >= 0 && this.dentro[i] === this.dentro[L]) this.salir[i] = this.salir[L] + 1;
          }
          return;
        }
      }
      this.motivo[i] = 0;
      const w = this.pesos(i, this.dentro[i] < 0 ? peligro * lim(this.cree[i] * 1.6 - 0.3) : peligro);
      let mejor = 0, pm = -1;
      for (let k = 0; k < 7; k++) {
        // Pequeña preferencia personal fija y apego a lo que ya venía haciendo.
        const p = w[k] > 0 ? w[k] + ((i * 31 + k * 17) % 11) * 0.008 + (this.meta[i] === k ? 0.1 : 0) : 0;
        if (p > pm) { pm = p; mejor = k; }
      }
      if (this.dentro[i] >= 0) return this.decidirAdentro(i, mejor, peligro);
      if (mejor === M.HUIR && z >= 0 && this.largo[i]) {
        const a = this.na[i], b = this.nb[i], m = this.mapa, vx = m.nx[b] - m.nx[a], vy = m.ny[b] - m.ny[a];
        if (vx * (this.x[z] - this.x[i]) + vy * (this.y[z] - this.y[i]) > 0) this.girar(i);
      }
      if (mejor === M.PELEAR) this.objetivo[i] = z;
      if (mejor === M.RUTINA && this.dest[i] < 0) this.irA(i, this.casa[i]);
      this.fijarMeta(i, mejor);
    }

    decidirAdentro(i, mejor, peligro) {
      const b = this.dentro[i], t = this.t;
      if (peligro > 0) {
        this.creer(i, 1);
        if (this.puerta[b] < 0.25 && this.rnd() < 0.2 + this.rasgo[i * 5 + V] * 0.3) {
          this.recordar(i, 'Rompieron la puerta. Hay que salir.', 'mal');
          this.salirDe(i); this.fijarMeta(i, M.HUIR); this.cambia[i] = t + 15;
        } else if (this.rasgo[i * 5 + PR] > 0.35) this.puerta[b] += 0.04;
        return;
      }
      if (mejor === M.RUTINA) {
        this.meta[i] = mejor;
        if (t < this.salir[i] || this.edad[i] < 13) return;
        if (this.esNoche() && b === this.casa[i]) { this.salir[i] = t + 1800 + this.ent(3600); return; }
        this.salir[i] = t + 900 + this.ent(5400) * (this.edad[i] > 65 ? 2 : 1);
        const u = this.rnd(), d = b === this.casa[i] ? (u < 0.6 ? this.trabajo[i] : u < 0.8 ? this.casa[this.amigo[i]] : this.ent(this.nE)) : this.casa[i];
        if (d !== b) { this.salirDe(i); this.irA(i, d); }
        return;
      }
      const refugio = b >= this.nE;
      if (mejor === M.CASA && b === this.casa[i]) {
        this.meta[i] = mejor;
        if (this.puerta[b] < 1 + this.rasgo[i * 5 + PR] * 1.5) {
          this.puerta[b] += 0.05;
          if (this.puerta[b] > 1.4) this.recordar(i, 'Trabamos la puerta con muebles.');
        }
        return;
      }
      if (refugio && mejor !== M.FAMILIA) { this.meta[i] = M.REFUGIO; return; }
      if (mejor === M.HUIR || mejor === M.PELEAR) return;
      this.salirDe(i); this.fijarMeta(i, mejor);
    }

    conversar(i) {
      const soc = this.rasgo[i * 5 + SO], fam = this.famIni[i];
      let vistos = 0;
      this.cerca(this.gh, this.x[i], this.y[i], 11, j => {
        if (j === i) return false;
        if (++vistos > 6) return true;
        if (this.cree[i] > this.cree[j] + 0.15 && this.rnd() < 0.15 + soc * 0.3) {
          this.cree[j] = lim(this.cree[j] + 0.3 * (0.4 + this.rasgo[j * 5 + CO]), 0, 0.9);
        }
        if (this.famIni[j] === fam && this.meta[i] === M.FAMILIA && this.objetivo[i] === j && this.lider[i] < 0 && this.lider[j] !== i) {
          this.social.reencuentros++;
          this.recordar(i, `Encontré a ${this.pila(j)}. Volvemos.`, 'bien'); this.recordar(j, `${this.pila(i)} vino a buscarme.`, 'bien');
          this.miedo[i] *= 0.6; this.miedo[j] *= 0.6;
          this.lider[j] = i;
          this.fijarMeta(i, M.CASA); this.cambia[j] = this.t;
          return true;
        }
        // Formar grupo con desconocidos.
        if (this.cree[i] > 0.6 && this.cree[j] > 0.6 && this.lider[i] < 0 && this.meta[i] !== M.FAMILIA && this.rnd() < 0.05) {
          const L = this.lider[j] >= 0 ? this.lider[j] : j;
          const quiere = soc * 0.6 + this.rasgo[i * 5 + CO] * 0.5 - this.sospecha[i] * 0.5;
          if (L !== i && this.lider[L] < 0 && quiere > 0.5 && !this.lideraA(i) && this.rasgo[L * 5 + V] >= this.rasgo[i * 5 + V] - 0.1 && this.edad[L] > 15) {
            this.lider[i] = L; this.social.grupos++;
            this.recordar(i, `Sigo a ${this.nombre(L)}. En grupo estamos mejor.`, 'bien');
            return true;
          }
        }
        return false;
      }, false);
    }
    lideraA(i) {
      let si = false;
      this.cerca(this.gh, this.x[i], this.y[i], 40, j => (si = this.lider[j] === i), false);
      return si;
    }

    // Se da cuenta de que un familiar no contesta.
    extrañar(i) {
      if (this.rnd() > 0.03) return;
      const a = this.famIni[i];
      for (let k = 0; k < this.famTam[i]; k++) {
        const j = a + k, e = this.estado[j];
        if (j === i || (this.sabe[i] >> k & 1) || (e !== E.ZOMBI && e !== E.MUERTO)) continue;
        this.sabe[i] |= 1 << k;
        this.duelo[i] = lim(this.duelo[i] + 0.3 + this.rasgo[i * 5 + EM] * 0.4);
        this.recordar(i, `${this.pila(j)} ya no contesta el teléfono.`, 'mal');
        return;
      }
    }

    // Los que estaban cerca cuando alguien cae.
    presenciar(v) {
      const visto = j => {
        if (j === v || this.estado[j] > E.MORDIDO) return;
        this.miedo[j] = lim(this.miedo[j] + 0.15); this.sospecha[j] = lim(this.sospecha[j] + 0.08); this.creer(j, 0.95);
        const mismo = this.famIni[j] === this.famIni[v], k = v - this.famIni[v];
        if (!mismo || (this.sabe[j] >> k & 1)) return;
        this.sabe[j] |= 1 << k;
        const emp = this.rasgo[j * 5 + EM];
        this.duelo[j] = lim(this.duelo[j] + 0.4 + emp * 0.5);
        if (this.meta[j] === M.HUIR) {
          this.social.abandonos++; this.culpa[j] = lim(this.culpa[j] + emp);
          this.recordar(j, `Dejé atrás a ${this.pila(v)}. Seguí corriendo.`, 'mal');
          this.contar(`${this.nombre(j)} deja atrás a ${this.pila(v)} para salvarse`, 'mal', j);
        } else this.recordar(j, `Vi morir a ${this.pila(v)}.`, 'mal');
      };
      if (this.dentro[v] >= 0) this.ocup[this.dentro[v]].slice().forEach(visto);
      else this.cerca(this.gh, this.x[v], this.y[v], 40, j => { visto(j); }, false);
    }

    /* ---------- contagio, estigma ---------- */
    morder(i, z) {
      this.pausa[z] = this.t + 6;
      if (this.estado[i] !== E.SANO) return;
      this.estado[i] = E.MORDIDO; this.creer(i, 1); this.miedo[i] = lim(this.miedo[i] + 0.4);
      const grave = this.rnd() < 0.3;
      this.salir[i] = this.t;
      this.objetivo[i] = -1;
      this.fiebre = this.fiebre || new Int32Array(this.N);
      this.fiebre[i] = this.t + (grave ? 40 + this.ent(80) : Math.round(this.op.incubacion * 60 * (0.4 + this.campana() * 1.2)));
      const r = i * 5, honesto = this.rasgo[r + EM] * 0.6 + this.rasgo[r + CO] * 0.4;
      this.recordar(i, `Me mordieron en ${this.lugar(i)}.`, 'mal');
      this.primera('mordida', `Primera mordida: ${this.nombre(i)}, ${this.edad[i]} años`, 'mal', i);
      if (!grave && honesto < 0.42 + this.miedo[i] * 0.12) {
        this.oculta[i] = 1; this.social.ocultas++;
        this.recordar(i, 'Me tapé la herida. No se lo voy a decir a nadie.', 'mal');
      }
      this.cambia[i] = this.t + 1;
    }

    vivirMordido(i) {
      const b = this.dentro[i];
      if (b < 0 || this.rnd() > 0.12) return;
      const otros = this.ocup[b];
      if (otros.length < 2) return;
      const j = otros[this.ent(otros.length)];
      if (j === i || this.estado[j] !== E.SANO || this.edad[j] < 16) return;
      if (this.oculta[i]) {
        if (this.rnd() > 0.2 + this.sospecha[j] * 0.4) return;
        this.oculta[i] = 0;
        this.recordar(j, `${this.pila(i)} escondía una mordida.`, 'mal'); this.sospecha[j] = lim(this.sospecha[j] + 0.35);
        this.contar(`${this.nombre(j)} descubre que ${this.nombre(i)} escondía una mordida`, 'alerta', i);
      }
      this.juzgar(j, i, false);
    }
    juzgar(j, i, falsa) {
      const emp = this.rasgo[j * 5 + EM], fam = this.famIni[i] === this.famIni[j];
      if (!falsa && emp + (fam ? 0.35 : 0) > 0.55 + this.miedo[j] * 0.35) {
        if (!(this.aviso[i] & 2)) {
          this.aviso[i] |= 2; this.social.cuidados++;
          this.recordar(j, `No voy a echar a ${this.pila(i)}. Me quedo a su lado.`, 'bien'); this.recordar(i, `${this.pila(j)} se queda conmigo aunque sabe lo que va a pasar.`, 'bien');
        }
        return;
      }
      this.social.expulsados++; if (falsa) this.social.falsas++;
      this.recordar(j, falsa ? `Eché a ${this.nombre(i)}. Seguro tiene una mordida.` : `Eché a ${this.pila(i)}. No había otra opción.`, 'mal');
      this.recordar(i, falsa ? `${this.nombre(j)} me echó. No tengo ninguna mordida.` : `${this.pila(j)} me echó a la calle.`, 'mal');
      this.contar(falsa ? `${this.nombre(j)} echa a ${this.nombre(i)} por una mordida que no existe` : `${this.nombre(j)} echa a ${this.nombre(i)} por estar con una mordida`, 'mal', i);
      this.culpa[j] = lim(this.culpa[j] + emp * 0.6);
      this.salirDe(i); this.lider[i] = -1; this.fijarMeta(i, this.op.cerrada || !this.mapa.salidas.length ? M.HUIR : M.EVACUAR); this.cambia[i] = this.t + 60;
    }
    sospechar() {
      // En los lugares compartidos, el miedo busca culpables.
      for (let q = 0; q < 3; q++) {
        const j = this.ent(this.N), b = this.dentro[j];
        if (b < 0 || this.estado[j] !== E.SANO || this.edad[j] < 18 || this.sospecha[j] < 0.4 || this.ocup[b].length < 3) continue;
        const i = this.ocup[b][this.ent(this.ocup[b].length)];
        if (i === j || this.famIni[i] === this.famIni[j] || this.estado[i] > E.MORDIDO || this.edad[i] < 16) continue;
        if (this.rnd() < (this.sospecha[j] + this.miedo[j]) * 0.12 * (1.1 - this.rasgo[j * 5 + EM])) this.juzgar(j, i, this.estado[i] === E.SANO);
      }
    }

    convertir(i, silencio) {
      this.estado[i] = E.ZOMBI; this.lider[i] = -1; this.oculta[i] = 0; this.asedio[i] = -1; this.objetivo[i] = -1; this.pausa[i] = this.t + 5;
      this.cambia[i] = this.t;
      if (silencio) return;
      this.recordar(i, 'Tengo frío. Escucho mi nombre muy lejos.', 'mal');
      if (this.dentro[i] >= this.nE) this.contar(`${this.nombre(i)} se transforma dentro del refugio`, 'mal', i);
      this.presenciar(i);
    }
    matarZombi(z, quien) {
      this.salirDe(z); this.estado[z] = E.MUERTO; this.muertosZombi++;
      if (quien >= 0) {
        if (this.famIni[quien] === this.famIni[z]) {
          this.duelo[quien] = 1; this.recordar(quien, `Tuve que terminar con ${this.pila(z)}.`, 'mal');
          this.contar(`${this.nombre(quien)} tiene que enfrentar a ${this.pila(z)}, de su propia familia`, 'mal', quien);
        } else this.recordar(quien, 'Bajé a uno.', 'bien');
      }
    }

    /* ---------- movimiento de cada persona ---------- */
    paso_humano(i) {
      if (this.estado[i] === E.MORDIDO && this.t >= this.fiebre[i]) return this.convertir(i);
      if (this.t >= this.cambia[i]) { this.decidir(i); if (this.estado[i] > E.MORDIDO) return; }
      if (this.dentro[i] >= 0) return;
      const meta = this.meta[i], ed = this.edad[i];
      const forma = (ed < 10 ? 0.7 : ed > 65 ? 0.6 : 1) * (this.estado[i] === E.MORDIDO ? 0.8 : 1);
      let v = 1.35 * forma;
      if (meta === M.HUIR && this.energia[i] > 0.05) { v = 3.4 * forma; this.energia[i] -= 0.006; }
      else if (meta === M.HUIR) v *= 0.95; // sin aire
      else { this.energia[i] = Math.min(1, this.energia[i] + 0.004); if (meta !== M.RUTINA) v *= 1.35; }
      if (meta === M.PELEAR) v = 0.6;

      let destino = this.dest[i];
      if (meta === M.HUIR) {
        const z = this.masCerca(this.gz, i, 60, true), m = this.mapa;
        this.avanzar(i, v, n => {
          let mejor = -1, pm = -Infinity;
          for (let k = m.ini[n]; k < m.ini[n + 1]; k++) {
            if (this.bloq[m.arista[k]]) continue;
            const q = m.hacia[k];
            const p = (z >= 0 ? Math.hypot(m.nx[q] - this.x[z], m.ny[q] - this.y[z]) : 0) + (q === this.na[i] ? -25 : 0) + this.rnd() * 15;
            if (p > pm) { pm = p; mejor = q; }
          }
          return mejor;
        });
        return;
      }
      if (meta === M.FAMILIA && this.objetivo[i] >= 0) {
        const j = this.objetivo[i];
        if (this.estado[j] > E.MORDIDO || this.dentro[j] >= 0) { this.cambia[i] = this.t; this.objetivo[i] = -1; this.meta[i] = M.RUTINA; return; }
      }
      if (destino === -1) return;
      const rt = this.ruta(destino);
      if (!rt) return;
      let llego = false;
      this.avanzar(i, v, n => {
        const s = rt[n];
        if (s === -2) { llego = true; return -1; }
        return s; // -1: sin camino (barricadas)
      });
      if (llego) this.llegar(i);
      else if (this.nb[i] !== undefined && rt[this.nb[i]] === -1 && this.pos[i] >= this.largo[i]) { this.dest[i] = -1; this.cambia[i] = this.t + 30; }
    }
    llegar(i) {
      if (this.dest[i] === -2) {
        this.recordar(i, this.estado[i] === E.MORDIDO ? 'Salí de la ciudad. No le dije a nadie de la mordida.' : 'Salí de la ciudad. No miré atrás.', 'bien');
        if (this.estado[i] === E.MORDIDO) { this.infectadosFuera++; this.contar(`${this.nombre(i)} sale de la ciudad con una mordida`, 'mal', i); }
        this.estado[i] = E.EVACUADO; return;
      }
      const b = this.destEd[i];
      if (b < 0) return;
      if (b >= this.nE) {
        const r = this.refugios[b - this.nE];
        if (this.ocup[b].length >= r.cupo) { this.recordar(i, 'El refugio está lleno. No me dejaron entrar.', 'mal'); this.meta[i] = M.RUTINA; this.cambia[i] = this.t; this.dest[i] = -1; return; }
        this.recordar(i, 'Llegué al refugio.', 'bien');
      }
      this.entrar(i, b); this.salir[i] = this.t + 600 + this.ent(5400);
    }

    /* ---------- zombis ---------- */
    paso_zombi(z) {
      if (this.t < this.pausa[z]) return;
      const b = this.dentro[z];
      if (b >= 0) {
        const v = this.ocup[b].find(j => this.estado[j] === E.SANO);
        if (v === undefined) { this.salirDe(z); return; }
        if (this.rnd() < 0.12) this.atacar(z, v);
        return;
      }
      if (this.asedio[z] >= 0) {
        const a = this.asedio[z];
        if (!this.ocup[a].some(j => this.estado[j] === E.SANO)) { this.asedio[z] = -1; return; }
        this.puerta[a] -= a >= this.nE ? 0.003 : 0.0035;
        if (this.puerta[a] <= 0) { this.asedio[z] = -1; this.entrar(z, a); this.pausa[z] = this.t + 4; }
        return;
      }
      if (this.t >= this.cambia[z]) {
        this.cambia[z] = this.t + 3;
        this.objetivo[z] = this.masCerca(this.gh, z, this.esNoche() ? 35 : 45, false);
      }
      const h = this.objetivo[z], m = this.mapa;
      if (h >= 0 && this.estado[h] === E.SANO && this.dentro[h] < 0) {
        const dx = this.x[h] - this.x[z], dy = this.y[h] - this.y[z], d = Math.hypot(dx, dy);
        if (d < 3.5) { if (this.rnd() < 0.45) this.atacar(z, h); return; }
        if (this.largo[z] && (m.nx[this.nb[z]] - m.nx[this.na[z]]) * dx + (m.ny[this.nb[z]] - m.ny[this.na[z]]) * dy < 0) this.girar(z);
        this.avanzar(z, this.op.velZombi, n => {
          let mejor = -1, pm = Infinity;
          for (let k = m.ini[n]; k < m.ini[n + 1]; k++) {
            if (this.bloq[m.arista[k]]) continue;
            const q = m.hacia[k], ux = m.nx[q] - m.nx[n], uy = m.ny[q] - m.ny[n], l = m.largo[k];
            const p = -(ux * (this.x[h] - m.nx[n]) + uy * (this.y[h] - m.ny[n])) / l;
            if (p < pm) { pm = p; mejor = q; }
          }
          return mejor;
        });
        return;
      }
      this.avanzar(z, this.op.velZombi * 0.6, n => {
        for (const e of this.edPorNodo.get(n) || []) {
          const o = this.ocup[e].length;
          if (o && this.rnd() < 0.05 + Math.min(0.15, o * 0.015)) { this.asedio[z] = e; return -1; }
        }
        const g = m.ini[n + 1] - m.ini[n];
        let q = m.hacia[m.ini[n] + this.ent(g)];
        if (q === this.na[z] && g > 1) q = m.hacia[m.ini[n] + this.ent(g)];
        return q;
      });
    }

    atacar(z, i) {
      const r = i * 5, val = this.rasgo[r + V], fuerza = this.edad[i] < 13 ? 0.15 : this.edad[i] > 65 ? 0.5 : 1;
      this.pausa[z] = this.t + 2;
      this.creer(i, 1);
      // ¿Alguien cerca se mete a ayudar?
      let ayuda = -1;
      const puede = j => {
        if (j === i || this.estado[j] > E.MORDIDO || this.edad[j] < 15) return false;
        const lazo = this.famIni[j] === this.famIni[i] ? 0.35 : this.lider[j] === i || this.lider[i] === j ? 0.15 : 0;
        if (this.rasgo[j * 5 + V] + this.rasgo[j * 5 + EM] + lazo + this.culpa[j] * 0.3 - this.miedo[j] * 0.3 > 1.15 && this.rnd() < 0.5) { ayuda = j; return true; }
        return false;
      };
      if (this.dentro[i] >= 0) this.ocup[this.dentro[i]].some(puede);
      else this.cerca(this.gh, this.x[i], this.y[i], 14, puede, false);
      if (ayuda >= 0 && this.rnd() < 0.12 + this.rasgo[ayuda * 5 + V] * 0.25) {
        this.social.rescates++;
        this.recordar(i, `${this.nombre(ayuda)} me salvó la vida.`, 'bien'); this.recordar(ayuda, `Me metí a defender a ${this.nombre(i)}.`, 'bien');
        this.contar(`${this.nombre(ayuda)} salva a ${this.nombre(i)}`, 'bien', ayuda);
        this.culpa[ayuda] *= 0.4; this.sospecha[i] *= 0.7;
        this.matarZombi(z, ayuda);
        return;
      }
      if (ayuda >= 0 && this.rnd() < 0.25) { this.recordar(ayuda, `Quise ayudar a ${this.nombre(i)}.`, 'mal'); this.morder(ayuda, z); return; }
      const pelea = this.meta[i] === M.PELEAR ? 0.09 + val * 0.26 : 0.02 + val * 0.07;
      if (this.rnd() < pelea * fuerza) { this.matarZombi(z, i); return; }
      if (this.rnd() < 0.6) this.morder(i, z);
      else this.cambia[i] = this.t;
    }

    /* ---------- intervenciones ---------- */
    alertar() {
      if (this.alerta) return;
      this.alerta = true; this.contar('Alerta oficial: “No salgan. Eviten a cualquier persona con mordidas.”', 'alerta');
      for (let i = 0; i < this.N; i++) {
        if (this.estado[i] > E.MORDIDO) continue;
        if (this.rnd() < 0.2 + this.rasgo[i * 5 + CO] * 0.8) { if (this.cree[i] < 0.55) this.recordar(i, 'Salió la alerta en el teléfono. Va en serio.', 'alerta'); this.cree[i] = Math.max(this.cree[i], 0.75); this.aviso[i] |= 1; }
        else if (this.cree[i] < 0.55) this.recordar(i, 'Llegó una alerta oficial. Debe ser una exageración.');
      }
    }
    agregarRefugio(x, y, cupo = 400) {
      if (this.refugios.length >= MAX_REFUGIOS) return false;
      const n = this.mapa.nodoCercano(x, y), b = this.nE + this.refugios.length;
      this.edx[b] = this.mapa.nx[n]; this.edy[b] = this.mapa.ny[n]; this.edn[b] = n; this.puerta[b] = 10;
      this.agregarANodo(b);
      this.refugios.push({ b, x: this.edx[b], y: this.edy[b], cupo });
      this.contar(`Se abre un refugio para ${cupo} personas`, 'bien');
      return true;
    }
    agregarPatrulla(x, y) {
      const n = this.mapa.nodoCercano(x, y);
      this.patrullas.push({ x: this.mapa.nx[n], y: this.mapa.ny[n], bajas: 0 });
      this.contar('Llega una patrulla armada', 'alerta');
      return true;
    }
    agregarBarricada(x, y) {
      const m = this.mapa;
      let mejor = -1, dm = 40;
      m.extremos.forEach(([a, b], k) => {
        const ax = m.nx[a], ay = m.ny[a], vx = m.nx[b] - ax, vy = m.ny[b] - ay;
        const q = lim(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)), d = Math.hypot(ax + vx * q - x, ay + vy * q - y);
        if (d < dm && !this.bloq[k]) { dm = d; mejor = k; }
      });
      if (mejor < 0) return false;
      const [a, b] = m.extremos[mejor];
      this.bloq[mejor] = 1; this.rutas.clear();
      this.barricadas.push({ x: (m.nx[a] + m.nx[b]) / 2, y: (m.ny[a] + m.ny[b]) / 2, ang: Math.atan2(m.ny[b] - m.ny[a], m.nx[b] - m.nx[a]) });
      this.contar(`Barricada en ${m.nombres[mejor] || 'una calle sin nombre'}`, 'alerta');
      return true;
    }

    /* ---------- reloj ---------- */
    paso() {
      if (this.fin) return;
      this.t++;
      this.presupuesto = 25;
      this.grilla();
      for (let i = 0; i < this.N; i++) {
        const e = this.estado[i];
        if (e <= E.MORDIDO) this.paso_humano(i); else if (e === E.ZOMBI) this.paso_zombi(i);
      }
      for (const p of this.patrullas) if (this.rnd() < 0.3) {
        let z = -1, dm = Infinity;
        this.cerca(this.gz, p.x, p.y, 70, (j, q) => { if (q < dm) { dm = q; z = j; } }, true);
        if (z >= 0) { this.matarZombi(z, -1); p.bajas++; }
      }
      if (this.t % 5 === 0) this.sospechar();
      if (this.t % 30 === 0) this.medir();
    }
    medir() {
      const c = [0, 0, 0, 0, 0];
      for (let i = 0; i < this.N; i++) c[this.estado[i]]++;
      this.cuenta = c;
      this.historia.push([this.t, ...c]);
      if (this.historia.length > 1200) this.historia = this.historia.filter((_, k) => k % 2 === 0 || k === this.historia.length - 1);
      const vivos = c[0] + c[1];
      if (!this.t || this.fin) return;
      if (!c[E.ZOMBI] && !c[E.MORDIDO]) this.terminar('contenido', `Brote contenido. Quedan ${vivos} personas en la ciudad.`, 'bien');
      else if (!vivos) this.terminar('caida', c[E.EVACUADO] ? `Ya no queda nadie con vida en la ciudad. ${c[E.EVACUADO]} lograron irse.` : 'Nadie sobrevivió.', 'mal');
      else if (vivos < this.N / 2) this.primera('mitad', 'La ciudad perdió a la mitad de su gente', 'mal', -1);
    }
    terminar(cual, texto, tipo) { this.fin = { cual, texto }; this.contar(texto, tipo); }
  }

  const api = { Simulacion, E, M, METAS, RASGOS };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Motor = api;
})(typeof self !== 'undefined' ? self : this);
