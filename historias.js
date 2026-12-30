/* Motor del modo historias: pocos habitantes, varios días y mucha memoria.
   Cada hecho guarda qué otros hechos lo causaron; relatos.js los une.
   Cada paso equivale a 2 segundos simulados. */
(function (raiz) {
  'use strict';
  const DT = 2, H = 3600, D = 86400;
  const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  const ELLAS = ('Ana Carla Elena Gabriela Inés Karina Marta Olga Romina Teresa Valeria Ximena Yamila Belén Delfina Florencia Helena Julia Mónica Paula Silvia Victoria Beatriz Clara Estela ' +
    'Graciela Lorena Noelia Patricia Sofía Vera Alicia Abril Camila Celeste Diana Emilia Fernanda Irene Juana Laura Lucía Malena Marina Mercedes Micaela Nora Pilar Raquel Rocío Rosa Sabrina ' +
    'Sandra Susana Tamara Violeta Zulma Amalia Azul Bianca Cecilia Daniela Débora Elisa Eva Flavia Gisela Haydée Ivana Jimena Lidia Liliana Magdalena Mirta Nadia Norma Pamela Renata Selva Tatiana Úrsula Viviana').split(' ');
  const ELLOS = ('Bruno Diego Fabián Hugo Joaquín Lucas Nicolás Pablo Sergio Ulises Walter Agustín Camilo Emilio Gastón Iván Leandro Néstor Ramiro Tomás Andrés Damián Facundo Ignacio Martín Oscar ' +
    'Raúl Tobías Abel Adrián Alberto Aníbal Ariel Bautista Benjamín Carlos Claudio Cristian Darío Edgardo Eduardo Enzo Ernesto Esteban Federico Félix Franco Germán Gonzalo Guillermo Gustavo ' +
    'Héctor Horacio Ismael Jorge Julián Lautaro Lorenzo Luciano Manuel Marcelo Marcos Mariano Mateo Matías Mauro Miguel Omar Osvaldo Pedro Ricardo Roberto Rodrigo Rubén Santiago Saúl Teo Valentín Vicente').split(' ');
  const APELLIDOS = ('Acosta Benítez Cabrera Domínguez Escobar Ferreyra Giménez Herrera Ibarra Juárez Ledesma Maldonado Navarro Ojeda Peralta Quiroga Ríos Sosa Toledo Vega Aguirre Bravo Correa ' +
    'Duarte Figueroa Godoy Luna Medina Núñez Ponce Rivero Suárez Zárate Molina Paz Roldán Silva Torres Bianchi Rossi Fontana Arce Bustos Campos Díaz Espósito Funes Guerra Heredia Iriarte Lagos Moyano Olmos Pereyra Roca Sayago Tapia Urquiza Villalba').split(' ');

  // [clave, femenino, masculino, frecuencia, lugar de trabajo]
  const OFICIOS = [
    ['policia', 'policía', 'policía', 5, 'comisaria'], ['medicina', 'médica', 'médico', 2, 'salud'], ['enfermeria', 'enfermera', 'enfermero', 4, 'salud'],
    ['farmacia', 'farmacéutica', 'farmacéutico', 2, 'farmacia'], ['comercio', 'comerciante', 'comerciante', 9, 'comida'], ['docente', 'maestra', 'maestro', 6, 'escuela'],
    ['construccion', 'albañil', 'albañil', 8, null], ['mecanica', 'mecánica', 'mecánico', 5, null], ['cocina', 'cocinera', 'cocinero', 5, null], ['campo', 'cazadora', 'cazador', 3, null],
    ['chofer', 'chofer', 'chofer', 6, null], ['oficina', 'empleada administrativa', 'empleado administrativo', 14, null], ['seguridad', 'guardia de seguridad', 'guardia de seguridad', 3, 'comida'],
    ['fe', 'catequista', 'cura', 1, 'iglesia'], ['desempleo', 'desocupada', 'desocupado', 6, null], ['musica', 'música', 'músico', 2, null],
  ];
  const ARMAS = { pistola: { f: 'una pistola', p: 0.75, tiro: true }, escopeta: { f: 'una escopeta', p: 0.85, tiro: true }, hacha: { f: 'un hacha', p: 0.42 }, cuchillo: { f: 'un cuchillo', p: 0.28 } };
  const LUGAR = { comisaria: 'la comisaría', salud: 'el hospital', farmacia: 'la farmacia', escuela: 'la escuela', iglesia: 'la iglesia', comida: 'el almacén', ferreteria: 'la ferretería', armeria: 'la armería' };
  const INVERSO = { pareja: 'pareja', hijo: 'padre', padre: 'hijo', hermano: 'hermano', abuelo: 'nieto', nieto: 'abuelo' };

  class Historia {
    constructor(mapa, op) {
      this.mapa = mapa;
      this.op = Object.assign({ poblacion: 300, semilla: 1, dias: 5, presion: 1 }, op);
      this.s = this.op.semilla >>> 0; this.t = 0; this.inicio = 9 * H;
      this.ev = []; this.personas = []; this.zombis = []; this.grupos = []; this.rutas = new Map(); this.cruces = new Map();
      this.telefonos = true; this.radio = false; this.fin = null; this.historia = []; this.zid = 0;
      this.lugares(); this.poblar(); this.pasados(); this.arrancar(); this.medir();
    }
    rnd() {
      let t = this.s = (this.s + 0x6D2B79F5) | 0;
      t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
    ent(n) { return Math.floor(this.rnd() * n); }
    uno(l) { return l[this.ent(l.length)]; }
    dia(t = this.t) { return Math.floor((t + this.inicio) / D) + 1; }
    hora(t = this.t) { return ((t + this.inicio) % D) / H; }
    noche() { const h = this.hora(); return h < 7 || h >= 20; }
    reloj(t = this.t) { const h = this.hora(t); return `Día ${this.dia(t)}, ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; }

    /* ---------- hechos ---------- */
    // {0}, {1}… son personas. "sub" cuenta el mismo hecho como causa: "que {0} le había…".
    hecho(tipo, quien, texto, o = {}) {
      const e = { id: this.ev.length, t: o.t === undefined ? this.t : o.t, tipo, quien: quien.map(p => p.id), texto, sub: o.sub || null, peso: o.peso || 1,
        causas: [...new Set((o.causas || []).filter(c => c !== null && c !== undefined))], nexo: o.nexo || null, b: o.b, x: quien[0] ? quien[0].x : 0, y: quien[0] ? quien[0].y : 0 };
      this.ev.push(e);
      for (const p of new Set(quien)) p.evs.push(e.id);
      return e.id;
    }
    calle(p) {
      const m = this.mapa;
      for (const n of [p.na, p.nb]) for (let k = m.ini[n]; k < m.ini[n + 1]; k++) if (m.nombres[m.arista[k]]) return m.nombres[m.arista[k]];
      return 'una calle sin nombre';
    }
    nombreLugar(b) {
      const e = this.mapa.edificios[b];
      if (e.uso) {
        if (!e.nombre) return LUGAR[e.uso];
        return e.uso === 'comida' ? `${LUGAR.comida} ${e.nombre.replace(/^(almacén|supermercado|mercado) /i, '')}` : `${LUGAR[e.uso]}`;
      }
      const g = this.grupoEn(b);
      if (g) return `la casa de {L${g.lider.id}}`;
      return this.duenos[b] ? `la casa de los ${this.duenos[b]}` : 'una casa vacía';
    }
    donde(p) { return p.b >= 0 && p.b === p.grupo.base ? (p.b === p.casa ? 'su casa' : 'su refugio') : p.b >= 0 ? this.nombreLugar(p.b) : this.calle(p); }

    /* ---------- vínculos ---------- */
    rel(a, b) {
      let r = a.rel.get(b.id);
      if (!r) a.rel.set(b.id, r = { af: 0, tipo: null, bueno: null, malo: null });
      return r;
    }
    af(a, b) { const r = a.rel.get(b.id); return r ? r.af : 0; }
    siente(a, b, d, ev) {
      if (a === b) return;
      const r = this.rel(a, b);
      r.af = lim(r.af + d, -1, 1);
      if (ev !== undefined && Math.abs(d) >= 0.15) { if (d > 0) r.bueno = ev; else r.malo = ev; }
    }
    // El motivo que pesa hoy en lo que a siente por b.
    motivo(a, b) { const r = a.rel.get(b.id); return !r ? null : r.af < 0.1 ? (r.malo !== null ? r.malo : null) : r.bueno; }
    fam(p) { return [...p.rel].filter(([, r]) => r.tipo in INVERSO && r.tipo !== 'ex').map(([i]) => this.personas[i]); }
    parentesco(a, b) { // "su hija": lo que b es de a
      if ((a.secreto && a.secreto.con === b) || (b.secreto && b.secreto.con === a)) return 'su amante';
      const r = a.rel.get(b.id), f = b.gen === 'f';
      const n = { pareja: 'pareja', hijo: f ? 'hija' : 'hijo', padre: f ? 'madre' : 'padre', hermano: f ? 'hermana' : 'hermano', abuelo: f ? 'abuela' : 'abuelo', nieto: f ? 'nieta' : 'nieto', amistad: f ? 'amiga' : 'amigo', ex: 'ex' }[r && r.tipo];
      return n ? `su ${n}` : null;
    }
    con(a, b, i = 1) { const p = this.parentesco(a, b); return p ? `${p} {${i}}` : `{${i}}`; }

    /* ---------- creación ---------- */
    lugares() {
      const E = this.mapa.edificios, n = E.length, N = this.op.poblacion;
      this.lug = {}; this.duenos = {}; this.puerta = new Float32Array(n).fill(1); this.ocup = Array.from({ length: n }, () => new Set());
      this.stock = Array.from({ length: n }, () => ({ comida: 0, balas: 0, armas: [], remedios: 0 }));
      this.porNodo = new Map();
      E.forEach((e, b) => { if (!this.porNodo.has(e.nodo)) this.porNodo.set(e.nodo, []); this.porNodo.get(e.nodo).push(b); });
      const cupo = { comisaria: 1, salud: 1, farmacia: 2, escuela: 1, iglesia: 1, comida: Math.max(3, Math.round(N / 70)), ferreteria: 1, armeria: 1 };
      for (const e of E) if (e.usoReal === undefined) e.usoReal = e.uso || null; else e.uso = e.usoReal;
      for (const uso in cupo) {
        const l = E.map((e, b) => b).filter(b => E[b].uso === uso).sort((a, b) => Math.hypot(E[a].x, E[a].y) - Math.hypot(E[b].x, E[b].y));
        this.lug[uso] = l.slice(0, cupo[uso]);
        for (const b of l.slice(cupo[uso])) E[b].uso = null;
        while (this.lug[uso].length < (uso === 'farmacia' ? 1 : cupo[uso])) {
          const b = this.ent(n);
          if (E[b].uso || Math.hypot(E[b].x, E[b].y) > this.mapa.radio * 0.8) continue;
          E[b].uso = uso; E[b].usoEstimado = true; this.lug[uso].push(b);
        }
      }
      for (const b of this.lug.comida) this.stock[b].comida = Math.round(N * (0.6 + this.op.dias * 0.55 + Math.max(0, this.op.dias - 5) * 0.8) / this.lug.comida.length * (0.6 + this.rnd() * 0.8));
      const st = (u, o) => { for (const b of this.lug[u]) Object.assign(this.stock[b], o()); };
      st('comisaria', () => ({ armas: ['pistola', 'pistola', 'pistola', 'escopeta'], balas: 50 })); st('armeria', () => ({ armas: ['escopeta', 'pistola', 'escopeta', 'cuchillo'], balas: 60 }));
      st('ferreteria', () => ({ armas: ['hacha', 'hacha', 'hacha', 'cuchillo', 'hacha', 'cuchillo'] })); st('farmacia', () => ({ remedios: 10 })); st('salud', () => ({ remedios: 18 }));
    }

    persona(edad, gen, apellido, casa) {
      const lista = gen === 'f' ? ELLAS : ELLOS, us = this.usados || (this.usados = {});
      let nombre;
      for (let k = 0; k < 60; k++) { nombre = this.uno(lista); if (!us[nombre + apellido] && (k > 30 || !(us[nombre] > k / 8))) break; }
      us[nombre] = (us[nombre] || 0) + 1; us[nombre + apellido] = 1;
      const c = () => lim(((this.rnd() + this.rnd()) / 2 - 0.5) * 1.5 + 0.5, 0.03, 0.97);
      const p = { id: this.personas.length, nombre, apellido, gen, edad, casa, trabajo: -1, oficio: null, val: c(), emp: c(), soc: c(), pru: c(), conf: c(),
        miedo: 0, duelo: 0, culpa: 0, hambre: this.rnd() * 0.25, salud: 1, aire: 1, comida: 0, balas: 0, remedios: 0, arma: null, estado: 'sano', cree: false,
        rel: new Map(), evs: [], sabe: new Set(), metas: [], plan: null, grupo: null, mord: null, secreto: null, enfermo: false, rechazo: null, x: 0, y: 0, b: -1, na: 0, nb: 0, pos: 0, largo: 0, huye: 0, prox: 0, ruido: 0 };
      if (edad < 13) p.val *= 0.6;
      this.personas.push(p);
      return p;
    }
    o(p, f, m) { return p.gen === 'f' ? f : m; }
    oficio(p) {
      if (p.edad < 6) return this.o(p, 'nena', 'nene');
      if (p.edad < 19) return this.o(p, 'alumna', 'alumno');
      if (p.oficio === 'jubilacion') return this.o(p, 'jubilada', 'jubilado');
      const f = OFICIOS.find(q => q[0] === p.oficio);
      return f ? this.o(p, f[1], f[2]) : '';
    }

    poblar() {
      const E = this.mapa.edificios, N = this.op.poblacion, libres = [];
      E.forEach((e, b) => { if (!e.uso && e.tipo <= 1) libres.push(b); });
      const total = OFICIOS.reduce((s, q) => s + q[3], 0);
      const lazo = (a, b, tipo, af) => { const r = this.rel(a, b), q = this.rel(b, a); r.tipo = tipo; q.tipo = INVERSO[tipo] || tipo; r.af = af; q.af = lim(af + this.rnd() * 0.3 - 0.15, -1, 1); };
      this.lazo = lazo;
      while (this.personas.length < N) {
        const casa = libres.length ? libres.splice(this.ent(libres.length), 1)[0] : this.ent(E.length), ap = this.uno(APELLIDOS), base = 25 + this.ent(45), u = this.rnd(), g = this.rnd() < 0.5 ? 'f' : 'm', otro = g === 'f' ? 'm' : 'f';
        const fam = [], q = (e, s, a) => { const p = this.persona(e, s, a, casa); fam.push(p); return p; };
        if (u < 0.2) q(base, g, ap);
        else if (u < 0.36) lazo(q(base, g, ap), q(lim(base + this.ent(9) - 4, 20, 90), this.rnd() < 0.08 ? g : otro, this.uno(APELLIDOS)), 'pareja', 0.45 + this.rnd() * 0.5);
        else if (u < 0.44) lazo(q(18 + this.ent(20), g, ap), q(18 + this.ent(20), otro, ap), 'hermano', 0.4 + this.rnd() * 0.5);
        else {
          const ed = 27 + this.ent(28), padres = [q(ed, g, ap)];
          if (u < 0.86) { padres.push(q(ed + this.ent(7) - 3, otro, this.uno(APELLIDOS))); lazo(padres[0], padres[1], 'pareja', 0.35 + this.rnd() * 0.6); }
          const hijos = [];
          for (let k = 1 + this.ent(3); k; k--) hijos.push(q(lim(ed - 21 - this.ent(12), 3, 24), this.rnd() < 0.5 ? 'f' : 'm', ap));
          for (const h of hijos) { for (const p of padres) lazo(p, h, 'hijo', 0.8 + this.rnd() * 0.2); for (const h2 of hijos) if (h.id < h2.id) lazo(h, h2, 'hermano', 0.4 + this.rnd() * 0.5); }
          if (this.rnd() < 0.2) { const ab = q(ed + 24 + this.ent(10), this.rnd() < 0.6 ? 'f' : 'm', ap); lazo(ab, padres[0], 'hijo', 0.7); for (const h of hijos) lazo(h, ab, 'abuelo', 0.6); }
        }
        this.duenos[casa] = ap;
        const G = this.nuevoGrupo(fam, casa);
        G.origen = true;
        this.stock[casa].comida = fam.length * (2 + this.ent(5));
        for (const p of fam) {
          if (p.edad >= 67) p.oficio = 'jubilacion';
          else if (p.edad >= 19) {
            let r = this.rnd() * total, f;
            for (f of OFICIOS) if ((r -= f[3]) < 0) break;
            if (p.edad < 27 && /medicina|fe|farmacia|docente/.test(f[0])) f = OFICIOS.find(q => q[0] === 'comercio');
            p.oficio = f[0]; p.trabajo = f[4] ? this.uno(this.lug[f[4]]) : p.oficio === 'desempleo' ? -1 : this.ent(E.length);
          } else if (p.edad >= 5) p.trabajo = this.lug.escuela[0];
          if (p.oficio === 'policia') { p.arma = 'pistola'; p.balas = 14; p.val = lim(p.val + 0.15); }
          if (p.oficio === 'seguridad' && this.rnd() < 0.5) { p.arma = 'pistola'; p.balas = 6; }
          if (p.oficio === 'campo') { p.arma = 'escopeta'; p.balas = 10; }
          if (p.oficio === 'cocina') p.arma = 'cuchillo';
          if (p.oficio === 'medicina' || p.oficio === 'enfermeria') p.remedios = 2;
        }
      }
    }
    nuevoGrupo(gente, base) {
      const g = { id: this.grupos.length, m: gente.slice(), base, lider: null, vacios: new Set(), intentos: 0, muertes: 0, desde: this.t };
      this.grupos.push(g);
      for (const p of gente) { const v = p.grupo; p.grupo = g; if (v) { v.m = v.m.filter(q => q !== p); if (v.lider === p) this.elegirLider(v); } }
      this.elegirLider(g);
      return g;
    }
    puntaje(p) { return p.edad < 17 ? -1 : p.edad < 20 ? -0.5 + p.val * 0.1 : p.val * 0.45 + p.soc * 0.35 + p.pru * 0.2 + (p.oficio === 'policia' ? 0.1 : 0) - Math.max(0, p.edad - 65) * 0.01; }
    elegirLider(g) { g.lider = g.m.slice().sort((a, b) => this.puntaje(b) - this.puntaje(a) || b.edad - a.edad)[0] || null; }
    grupoEn(b) { return this.grupos.find(g => g.base === b && g.m.length) || null; }

    // Lo que ya había entre la gente antes del brote. De acá salen las mejores historias.
    pasados() {
      const ad = this.personas.filter(p => p.edad >= 19), antes = (q, tx, sub, peso = 2) => this.hecho('pasado', q, tx, { sub, peso, t: -1 });
      const anos = () => this.uno(['hace dos años', 'hace tres años', 'hace más de diez años', 'el verano pasado', 'el año pasado']);
      for (const a of ad) {
        const cerca = ad.filter(q => q.casa !== a.casa && this.mapa.edificios[q.casa] && Math.hypot(this.mapa.edificios[q.casa].x - this.mapa.edificios[a.casa].x, this.mapa.edificios[q.casa].y - this.mapa.edificios[a.casa].y) < 180);
        const trabajo = ad.filter(q => q !== a && a.trabajo >= 0 && q.trabajo === a.trabajo && q.casa !== a.casa);
        for (let k = 0; k < 2 + a.soc * 3; k++) {
          const b = this.uno(this.rnd() < 0.4 && cerca.length ? cerca : this.rnd() < 0.5 && trabajo.length ? trabajo : ad);
          if (b.casa === a.casa || a.rel.has(b.id)) continue;
          const u = this.rnd();
          if (u < 0.62) this.lazo(a, b, 'amistad', 0.3 + this.rnd() * 0.45);
          else if (u < 0.70) {
            this.lazo(a, b, null, -0.35);
            const e = antes([b, a], `{0} le debe plata a {1} desde ${anos()}`, '{0} nunca le había devuelto la plata a {1}');
            this.rel(a, b).malo = e; this.rel(b, a).af = -0.1;
          } else if (u < 0.76 && a.gen !== b.gen && Math.abs(a.edad - b.edad) < 12 && a.edad > 22 && b.edad > 22) {
            this.lazo(a, b, 'ex', this.rnd() < 0.5 ? 0.3 : -0.3);
            const e = antes([a, b], `{0} y {1} estuvieron en pareja y se separaron ${anos()}`, '{0} y {1} habían sido pareja');
            this.rel(a, b).malo = this.rel(b, a).malo = this.rel(a, b).bueno = this.rel(b, a).bueno = e;
          } else if (u < 0.82) {
            this.lazo(a, b, null, -0.45);
            const [tx, sub] = this.uno([['{0} y {1} no se hablan por una pelea entre vecinos', '{0} y {1} arrastraban una vieja pelea'], ['{0} hizo echar a {1} del trabajo ' + anos(), '{0} había hecho echar a {1} del trabajo'], ['{0} denunció a {1} ' + anos(), '{0} había denunciado a {1}']]);
            const e = antes([a, b], tx, sub); this.rel(a, b).malo = this.rel(b, a).malo = e;
          } else if (u < 0.88) {
            this.lazo(b, a, 'amistad', 0.65);
            const [tx, sub] = this.uno([['{0} cuidó a {1} durante una enfermedad larga', '{0} había cuidado a {1} en una enfermedad larga'], ['{0} le prestó su casa a {1} cuando no tenía adónde ir', '{0} le había prestado su casa a {1} cuando no tenía adónde ir'], ['{0} le consiguió trabajo a {1} ' + anos(), '{0} le había conseguido trabajo a {1}']]);
            this.rel(b, a).bueno = antes([a, b], tx, sub);
          }
        }
        const par = this.fam(a).find(q => a.rel.get(q.id).tipo === 'pareja');
        if (par && this.rnd() < 0.09 && !a.secreto && !a.amante) {
          const c = ad.find(q => q.casa !== a.casa && !a.rel.has(q.id) && q.gen === par.gen && Math.abs(q.edad - a.edad) < 12 && !q.secreto && !q.amante);
          if (c) {
            this.lazo(a, c, 'amistad', 0.75);
            const e = antes([a, c, par], '{0} y {1} se ven a escondidas. {2} no lo sabe', '{0} y {1} tenían una relación a espaldas de {2}', 3);
            a.amante = c.amante = true;
            a.secreto = { tipo: 'amante', con: c, de: par, ev: e }; this.rel(a, c).bueno = this.rel(c, a).bueno = e;
          }
        } else if (this.rnd() < 0.03 && !a.secreto) {
          const v = this.uno(ad);
          if (v.casa !== a.casa && !a.rel.has(v.id)) {
            const e = antes([a, v], `{0} manejaba el auto que mató ${this.o(v, 'al hermano', 'al hermano')} de {1}. Nunca lo confesó`, '{0} manejaba el auto que había matado al hermano de {1}', 3);
            a.secreto = { tipo: 'accidente', con: v, de: v, ev: e }; a.culpa = 0.5;
          }
        }
      }
      for (const p of this.personas) if (p.edad > 5 && this.rnd() < 0.035) {
        p.enfermo = true;
        p.evEnf = antes([p], `{0} necesita medicación todos los días`, `{0} necesitaba medicación todos los días`);
        p.remedios = 2 + this.ent(2);
      }
    }

    arrancar() {
      for (const p of this.personas) {
        const va = p.trabajo >= 0 && this.rnd() < (p.edad < 19 ? 0.9 : 0.72);
        this.entrar(p, va ? p.trabajo : p.casa);
        p.prox = this.ent(60) * 2;
      }
      const lejos = this.mapa.salidas.length ? this.mapa.salidas : [0];
      for (let k = 0; k < 2 + Math.round(this.op.presion); k++) this.nuevoZombi(this.uno(lejos));
      this.proxZombi = 1.5 * H;
    }
    nuevoZombi(n, p) {
      const z = { id: this.zid++, quien: p || null, x: 0, y: 0, b: -1, na: n, nb: n, pos: 0, largo: 0, pausa: 0, presa: null, asedio: -1, ruido: null, vivo: true, vence: this.t + (1.2 + this.rnd() * 1.6) * D };
      this.enNodo(z, n); this.zombis.push(z); return z;
    }

    /* ---------- movimiento ---------- */
    entrar(p, b) { this.salir(p); p.b = b; this.ocup[b].add(p); const e = this.mapa.edificios[b]; p.x = e.x; p.y = e.y; p.na = p.nb = e.nodo; p.pos = p.largo = 0; }
    salir(p) { if (p.b < 0) return; const n = this.mapa.edificios[p.b].nodo; this.ocup[p.b].delete(p); p.b = -1; this.enNodo(p, n); }
    enNodo(p, n) { p.na = p.nb = n; p.pos = p.largo = 0; p.x = this.mapa.nx[n]; p.y = this.mapa.ny[n]; }
    ruta(dest) {
      let r = this.rutas.get(dest);
      if (r) return r;
      const m = this.mapa, d = new Float64Array(m.n).fill(Infinity), hq = [[0, dest]];
      r = new Int32Array(m.n).fill(-1); d[dest] = 0; r[dest] = -2;
      while (hq.length) {
        const [dv, u] = hq[0], v = hq.pop();
        if (hq.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= hq.length) break; if (c + 1 < hq.length && hq[c + 1][0] < hq[c][0]) c++; if (hq[c][0] >= v[0]) break; hq[k] = hq[c]; k = c; } hq[k] = v; }
        if (dv > d[u]) continue;
        for (let k = m.ini[u]; k < m.ini[u + 1]; k++) {
          const w = m.hacia[k], nd = dv + m.largo[k];
          if (nd >= d[w]) continue;
          d[w] = nd; r[w] = u;
          let q = hq.length; const it = [nd, w]; hq.push(it);
          while (q) { const pa = (q - 1) >> 1; if (hq[pa][0] <= nd) break; hq[q] = hq[pa]; q = pa; } hq[q] = it;
        }
      }
      if (this.rutas.size > 1500) this.rutas.delete(this.rutas.keys().next().value);
      this.rutas.set(dest, r); return r;
    }
    avanzar(p, metros, elegir) {
      const m = this.mapa;
      for (let g = 0; g < 15 && metros > 0; g++) {
        const falta = p.largo - p.pos;
        if (falta > metros) { p.pos += metros; break; }
        metros -= falta; p.pos = p.largo;
        const n = p.nb, s = elegir(n);
        if (s < 0) break;
        let k = m.ini[n]; while (k < m.ini[n + 1] && m.hacia[k] !== s) k++;
        if (k === m.ini[n + 1]) break;
        p.na = n; p.nb = s; p.largo = m.largo[k]; p.pos = 0;
      }
      const q = p.largo ? p.pos / p.largo : 0;
      p.x = m.nx[p.na] + (m.nx[p.nb] - m.nx[p.na]) * q; p.y = m.ny[p.na] + (m.ny[p.nb] - m.ny[p.na]) * q;
    }
    girar(p) { const a = p.na; p.na = p.nb; p.nb = a; p.pos = p.largo - p.pos; }
    // Elige en cada esquina la calle que más acerca (o aleja) de un punto.
    haciaPunto(p, q, signo) {
      const m = this.mapa;
      return n => {
        let mejor = -1, pm = -Infinity;
        for (let k = m.ini[n]; k < m.ini[n + 1]; k++) {
          const w = m.hacia[k], v = -signo * Math.hypot(m.nx[w] - q.x, m.ny[w] - q.y) - (w === p.na ? 15 : 0) + this.rnd() * 10;
          if (v > pm) { pm = v; mejor = w; }
        }
        return mejor;
      };
    }

    /* ---------- reloj ---------- */
    vivos() { return this.personas.filter(p => p.estado === 'sano'); }
    paso() {
      if (this.fin) return;
      this.t += DT;
      const t = this.t, k = t / DT;
      this.afuera = this.personas.filter(p => p.estado === 'sano' && p.b < 0);
      this.zafuera = this.zombis.filter(z => z.b < 0);
      for (const p of this.personas) if (p.estado === 'sano') this.vive(p, k);
      for (const z of this.zombis) if (z.vivo) this.anda(z, k);
      if (k % 30 === 0) this.zombis = this.zombis.filter(z => z.vivo);
      for (const g of this.grupos) if (g.m.length && (k + g.id * 37) % 900 === 0) this.vidaGrupo(g);
      if (t >= this.proxZombi) this.llegan();
      if (!this.radio && t >= 1.2 * H) { this.radio = true; this.hecho('mundo', [], 'La radio confirma los ataques y pide no salir. El ejército cierra las rutas: nadie entra ni sale', { peso: 3 }); for (const p of this.vivos()) if (!p.cree && p.edad >= 8) this.enterarse(p, null, 60 + this.ent(1500)); }
      if (this.telefonos && t >= 1.45 * D) { this.telefonos = false; this.hecho('mundo', [], 'Se cortan la luz y los teléfonos', { peso: 3 }); }
      if (k % 900 === 0) this.medir();
      if (this.dia() > this.op.dias && this.hora() >= 9) this.terminar('rescate');
    }
    llegan() {
      const d = this.t / D, cupo = 14 + this.op.poblacion * 0.16 * this.op.presion, h = this.noche();
      this.proxZombi = this.t + H / (this.op.presion * Math.pow(this.op.poblacion / 300, 0.8) * (1.8 + Math.min(d, 5) * 0.05)) * (0.5 + this.rnd());
      // En las partidas largas la comida no alcanza: el ejército tira cajones cada tanto.
      if (this.op.dias > 5 && d > 3.2 + (this.envios || 0) * 1.4 && !h && this.lug.comida.length) {
        this.envios = (this.envios || 0) + 1;
        const b = this.uno(this.lug.comida); this.stock[b].comida += Math.round(this.op.poblacion * 1.5);
        this.hecho('mundo', [], `Un helicóptero tira cajones de comida sobre ${this.nombreLugar(b)}`, { peso: 3 });
        for (const g of this.grupos) g.vacios.delete(b); // todos lo vieron caer
      }
      if (this.zombis.length > cupo) return;
      const n = this.uno(this.mapa.salidas.length ? this.mapa.salidas : [0]);
      const cuantos = h && d > 1.5 && this.rnd() < 0.14 ? 9 + this.ent(8) : 1 + this.ent(2);
      const destino = cuantos > 5 ? { x: 0, y: 0, hasta: this.t + 3 * H } : null;
      for (let q = 0; q < cuantos; q++) this.nuevoZombi(n).ruido = destino;
      if (cuantos > 5) this.hecho('mundo', [], `Una horda de ${cuantos} entra por el borde de la ciudad en plena noche`, { peso: 3 });
    }
    medir() { const v = this.vivos().length; this.historia.push([this.t, v, this.zombis.length]); if (!v && !this.fin) this.terminar('nadie'); }
    terminar(como) {
      const v = this.vivos();
      this.fin = { como, texto: como === 'nadie' ? 'No quedó nadie con vida en la ciudad.' : `Llega el rescate. Sobrevivieron ${v.length} de ${this.personas.length} personas.${v.some(p => p.mord) ? ` ${v.filter(p => p.mord).length > 1 ? v.filter(p => p.mord).length + ' suben' : 'Una sube'} con una mordida que nadie revisó.` : ''}` };
      for (const p of v) if (p.mord) this.hecho('final', [p], '{0} sube al camión del rescate con la manga baja, tapando la mordida', { peso: 5, causas: [p.mord.ev, p.mord.oculta] });
      this.hecho('mundo', [], this.fin.texto, { peso: 3 });
    }

    /* ---------- cuerpo y mente ---------- */
    vive(p, k) {
      if ((k + p.id) % 30 === 0 && this.cuerpo(p)) return;
      if (p.b >= 0) {
        if (!p.plan) { if ((k + p.id) % 60 === 0) this.quieto(p); return; }
        if (this.t < p.prox) return;
        if (p.plan.b === p.b) return this.llega(p);
        this.salir(p);
      }
      if ((k + p.id) % 3 === 0) this.alerta(p);
      if (p.estado !== 'sano') return;
      const lento = (p.edad < 10 ? 0.72 : p.edad > 68 ? 0.65 : 1) * (0.55 + p.salud * 0.45);
      if (p.huye > this.t) {
        const v = p.aire > 0 ? 3.3 : 1.7; p.aire = Math.max(0, p.aire - 0.012);
        return this.avanzar(p, v * lento * DT, this.haciaPunto(p, p.susto, -1));
      }
      p.aire = Math.min(1, p.aire + 0.006);
      if (!p.plan) this.volver(p);
      if ((k + p.id) % 8 === 0) this.encuentros(p);
      if (p.estado !== 'sano' || !p.plan) return;
      const r = this.ruta(this.mapa.edificios[p.plan.b].nodo);
      let ya = false;
      this.avanzar(p, (p.cree ? 1.6 : 1.3) * lento * DT, n => { if (r[n] === -2) ya = true; return r[n]; });
      if (ya) this.llega(p);
    }
    quieto(p) {
      if (!p.cree) return;
      if (p.edad < 13 && p.b !== p.grupo.base) { this.chicoSolo(p); return; }
      if (p.b !== p.grupo.base && this.t > (p.espera || 0)) this.volver(p);
    }
    volver(p) {
      const g = p.grupo;
      if (g.base >= 0) p.plan = { tipo: 'volver', b: g.base };
      else if (g.lider === p || !g.lider || (!g.lider.plan && g.lider.b < 0)) this.buscarTecho(g);
      else if (g.lider.plan) p.plan = { tipo: 'seguir', b: g.lider.plan.b };
      else p.plan = { tipo: 'volver', b: p.casa };
    }
    chicoSolo(p) {
      const adulto = [...this.ocup[p.b]].find(q => q.edad >= 18 && q.estado === 'sano' && this.fam(p).includes(q));
      if (adulto) { if (adulto.plan) p.plan = { tipo: 'volver', b: p.grupo.base >= 0 ? p.grupo.base : p.casa }; return; }
      if (this.t < 8 * H) return;
      const doc = [...this.ocup[p.b]].filter(q => q.edad >= 18 && q.estado === 'sano').sort((a, b) => b.emp - a.emp)[0];
      if (doc && doc.grupo.base >= 0 && doc.grupo !== p.grupo) {
        const e = this.hecho('adopta', [doc, p], `Nadie pasa a buscar a {1}. {0}, ${this.oficio(doc)}, se ${this.o(p, 'la', 'lo')} lleva a su casa`, { sub: `{0} se había hecho cargo de {1}`, peso: 4 });
        this.siente(p, doc, 0.7, e); this.siente(doc, p, 0.5, e); this.mover(p, doc.grupo);
        for (const f of this.fam(p)) if (f.estado === 'sano') this.meta(f, 'encontrar', p, e);
        for (const q of [p, doc]) q.plan = { tipo: 'volver', b: doc.grupo.base };
      } else if (this.t > 11 * H) this.volver(p);
    }

    cuerpo(p) {
      p.hambre += 60 / (30 * H); p.miedo *= 0.997; p.duelo *= 0.9997;
      if (p.hambre > 0.4) {
        const st = p.b >= 0 && p.b === p.grupo.base ? this.stock[p.b] : null;
        if (st && st.comida >= 1) { st.comida--; p.hambre -= 0.4; }
        else if (p.comida >= 1) { p.comida--; p.hambre -= 0.4; }
      }
      if (p.hambre > 1) { p.salud -= 60 / (40 * H); p.hambre = 1; if (!p.evHambre) { p.evHambre = this.hecho('hambre', [p], '{0} lleva más de un día sin comer', { sub: '{0} llevaba días sin comer', peso: 2 }); } }
      else if (p.hambre < 0.5) p.evHambre = null;
      if (p.enfermo && Math.floor(this.t / D) > (p.ultimoRem || 0)) {
        p.ultimoRem = Math.floor(this.t / D);
        const st = p.grupo.base >= 0 ? this.stock[p.grupo.base] : null;
        if (p.remedios > 0) p.remedios--; else if (st && st.remedios > 0) st.remedios--;
        else { p.salud -= 0.34; p.evMal = this.hecho('sinremedio', [p], '{0} se queda sin medicación y empeora', { sub: '{0} se había quedado sin medicación', peso: 3, causas: [p.evMal || p.evEnf], nexo: 'origen' }); }
      } else if (p.salud < 1 && p.hambre < 0.8 && !p.enfermo) p.salud = Math.min(1, p.salud + 60 / (4 * D));
      if (p.salud <= 0) {
        const c = p.evHerida || (p.enfermo && p.evMal) || p.evHambre;
        this.morir(p, this.hecho('muere', [p], p.evHerida ? '{0} muere por las heridas' : p.enfermo ? '{0} muere por falta de medicación' : '{0} muere de hambre', { sub: '{0} había muerto', peso: 5, causas: [c], nexo: 'origen' }), p.culpable || null);
        return true;
      }
      if (p.mord && this.t >= p.mord.fin) { this.convertir(p); return true; }
      return false;
    }

    enterarse(p, por, demora) {
      if (p.cree) return;
      p.cree = true;
      if (p.b >= 0) p.prox = this.t + demora;
      const g = p.grupo;
      if (p.edad < 13) return;
      // Avisa a los suyos.
      if (this.telefonos && !this.radio) for (const [i, r] of p.rel) if (r.af > 0.5) { const q = this.personas[i]; if (q.estado === 'sano' && !q.cree && q.edad >= 10 && this.rnd() < 0.8) this.enterarse(q, p, 120 + this.ent(900)); }
      const chico = this.fam(p).find(q => q.edad < 13 && q.estado === 'sano' && p.rel.get(q.id).tipo === 'hijo' && q.b !== g.base && !q.vanPor);
      if (p.secreto && p.secreto.tipo === 'amante' && p.secreto.con.estado === 'sano' && !chico && this.rnd() < 0.5) {
        const c = p.secreto.con, e = this.hecho('amante', [p, c, p.secreto.de], '{0} no va primero a su casa: sale a buscar a {1}. A {2} le dice que está en camino', { sub: '{0} había ido a buscar a {1} antes que a {2}', peso: 3, causas: [p.secreto.ev], nexo: 'origen' });
        p.secreto.ev = e; p.plan = { tipo: 'encontrar', b: c.b >= 0 ? c.b : c.casa, a: c, ev: e }; return;
      }
      if (p.oficio === 'policia' && p.b === p.trabajo) {
        const w = p.conf * 0.5 + p.val * 0.5, f = this.fam(p)[0];
        if (!chico && (!f || w > 0.55)) {
          this.hecho('deber', [p], `{0} se queda en la comisaría a cumplir su turno${f ? `. En casa ${this.fam(p).length > 1 ? 'lo esperan' : 'espera {1}'}`.replace('lo', this.o(p, 'la', 'lo')) : ''}`, { peso: 2, sub: '{0} se había quedado cumpliendo su turno' });
          const id = this.ev.length - 1; if (f) this.ev[id].quien.push(f.id);
          p.deber = id; p.espera = this.t + 6 * H; p.plan = null; return;
        }
        if (f) p.evDeja = this.hecho('deserta', [p, chico || f], `{0} deja el arma reglamentaria en la cintura y su puesto vacío: va por ${this.con(p, chico || f)}`, { sub: '{0} había abandonado su puesto', peso: 3 });
      }
      if (chico) {
        chico.vanPor = p;
        const e = this.hecho('busca', [p, chico], `{0} sale corriendo a buscar a ${this.con(p, chico)} a la escuela`, { sub: '{0} había salido a buscar a {1}', peso: 2, causas: [p.evDeja] });
        p.plan = { tipo: 'encontrar', b: chico.b >= 0 ? chico.b : chico.casa, a: chico, ev: e };
        return;
      }
      if (p.oficio === 'docente' && p.b === this.lug.escuela[0]) { p.espera = this.t + 9 * H; return; }
      if (p.b !== g.base) p.plan = { tipo: 'volver', b: g.base };
    }

    meta(p, tipo, a, ev) {
      if (p.edad < 16 || p.metas.some(m => m.tipo === tipo && m.a === a)) return;
      p.metas.push({ tipo, a, ev, veces: 0 });
    }

    // Peligro en la calle: pelear, correr o quedarse sin aire.
    alerta(p) {
      const vista = this.noche() ? 26 : 45;
      let z = null, d = vista, n = 0;
      for (const q of this.zafuera) if (q.vivo) { const e = dist(p, q); if (e < vista) n++; if (e < d) { d = e; z = q; } }
      if (!z) return;
      if (!p.cree) {
        if (d > 18) return;
        this.enterarse(p, null, 0);
        if (!this.visto) this.visto = this.hecho('primero', [p], `{0}, ${this.oficio(p)}, ve el primer ataque en ${this.calle(p)}. Nadie le cree cuando lo cuenta`, { peso: 3 });
      }
      p.miedo = lim(p.miedo + 0.02 * n * (1.3 - p.val));
      const A = p.arma && ARMAS[p.arma], querido = z.quien && this.af(p, z.quien) > 0.5;
      const valiente = p.val - p.miedo * 0.35 + (A ? 0.2 : -0.1) - (n - 1) * 0.12;
      if (A && A.tiro && p.balas > 0 && d < 30 && valiente > 0.25 && !querido) {
        if (this.t < (p.tiro || 0)) return;
        p.tiro = this.t + 6; p.balas--; this.estruendo(p, 170);
        if (this.rnd() < A.p * (p.oficio === 'policia' || p.oficio === 'campo' ? 0.8 : 0.45)) this.bajar(z, p);
        return;
      }
      if (d < 12 && valiente > 0.55 && p.edad > 14 && !querido) return; // aguanta: el choque se resuelve en atacar()
      if (d < vista * 0.75) {
        p.huye = this.t + 14; p.susto = { x: z.x, y: z.y };
        const m = this.mapa;
        if (p.largo && (m.nx[p.nb] - m.nx[p.na]) * (z.x - p.x) + (m.ny[p.nb] - m.ny[p.na]) * (z.y - p.y) > 0) this.girar(p);
      }
    }
    estruendo(p, r) { for (const z of this.zafuera) if (!z.presa && dist(z, p) < r) z.ruido = { x: p.x, y: p.y, hasta: this.t + 400 }; }

    bajar(z, p) {
      z.vivo = false;
      if (z.b >= 0) this.ocup[z.b].delete(z);
      const q = z.quien;
      if (q) { q.estado = 'muerto'; }
      if (!p || !q) return;
      p.sabe.add(q.id);
      const par = this.parentesco(p, q);
      if (par && this.af(p, q) > 0.35) {
        p.duelo = 1;
        this.hecho('terminar', [p, q], `{0} reconoce a ${par} {1} entre los zombis. Levanta ${p.arma ? ARMAS[p.arma].f.replace(/^una? /, m => m === 'una ' ? 'la ' : 'el ') : 'una piedra'} y termina con todo`, { sub: '{0} había tenido que matar a {1}', peso: 5, causas: [q.evFin], nexo: 'origen' });
        p.metas = p.metas.filter(m => m.a !== q);
      }
    }

    /* ---------- zombis ---------- */
    anda(z, k) {
      if (this.t < z.pausa) return;
      if (this.t > z.vence && z.b < 0) return this.bajar(z, null); // sin comer, se apagan
      if (z.b >= 0) {
        const v = [...this.ocup[z.b]].filter(q => q.estado === 'sano');
        if (!v.length) { const n = this.mapa.edificios[z.b].nodo; z.b = -1; this.enNodo(z, n); return; }
        if (this.rnd() < 0.2) this.atacar(z, this.uno(v));
        return;
      }
      if (z.asedio >= 0) return this.asediar(z);
      if ((k + z.id) % 4 === 0) {
        let d = this.noche() ? 32 : 42; z.presa = null;
        for (const p of this.afuera) if (p.estado === 'sano' && p.b < 0 && !p.mord) { const e = dist(p, z); if (e < d) { d = e; z.presa = p; } }
      }
      const h = z.presa;
      if (h && h.estado === 'sano' && h.b < 0) {
        if (dist(z, h) < 4.5) { if (this.rnd() < 0.5) this.atacar(z, h); return; }
        const m = this.mapa;
        if (z.largo && (m.nx[z.nb] - m.nx[z.na]) * (h.x - z.x) + (m.ny[z.nb] - m.ny[z.na]) * (h.y - z.y) < 0) this.girar(z);
        return this.avanzar(z, 1.7 * DT, this.haciaPunto(z, h, 1));
      }
      if (z.ruido && (this.t > z.ruido.hasta || dist(z, z.ruido) < 25)) z.ruido = null;
      const m = this.mapa, sigue = z.ruido ? this.haciaPunto(z, z.ruido, 1) : null;
      this.avanzar(z, (z.ruido ? 1.2 : 0.55) * DT, n => {
        for (const b of this.porNodo.get(n) || []) {
          let o = 0; for (const q of this.ocup[b]) if (q.estado === 'sano') o++;
          if (o && this.rnd() < 0.005 + Math.min(0.03, o * 0.003) + (z.ruido ? 0.015 : 0)) { z.asedio = b; return -1; }
        }
        if (sigue) return sigue(n);
        const g = m.ini[n + 1] - m.ini[n]; let w = m.hacia[m.ini[n] + this.ent(g)];
        if (w === z.na && g > 1) w = m.hacia[m.ini[n] + this.ent(g)];
        return w;
      });
    }
    asediar(z) {
      const b = z.asedio, dentro = [...this.ocup[b]].filter(q => q.estado === 'sano');
      if (!dentro.length) { z.asedio = -1; return; }
      for (const p of dentro) if (!p.cree) this.enterarse(p, null, 0);
      const def = dentro.find(q => q.arma && ARMAS[q.arma].tiro && q.balas > 0 && q.val > 0.3);
      if (def && this.rnd() < 0.05) { def.balas--; this.estruendo(def, 140); if (this.rnd() < 0.6) { this.bajar(z, def); return; } }
      else if (this.rnd() < 0.0032 * dentro.filter(q => q.edad > 15 && q.val > 0.45).length) { this.bajar(z, this.uno(dentro)); return; }
      this.puerta[b] -= 0.0026;
      if (this.puerta[b] > 0) return;
      z.asedio = -1; z.b = b; this.ocup[b].add(z); z.estado = 'z'; z.pausa = this.t + 6; this.puerta[b] = 0.5;
      this.irrupcion(b, dentro);
    }
    irrupcion(b, dentro) {
      const g = dentro[0].grupo, L = g.lider && dentro.includes(g.lider) ? g.lider : dentro[0];
      const uno = dentro.length === 1, deQuien = g.m.length > 1 && !uno;
      const e = this.hecho('irrupcion', uno ? [L] : [L, ...dentro.filter(q => q !== L).slice(0, 2)], `Los zombis rompen la puerta de ${b === g.base ? (deQuien ? 'la casa donde se refugian {0} y ' + (dentro.length > 2 ? 'su grupo' : '{1}') : 'la casa de {0}') : this.nombreLugar(b)}`, { sub: `los zombis habían entrado a la casa`, peso: 3 });
      g.irrup = e; g.muertes++;
      if (b === g.base) g.base = -1;
      const chicos = dentro.filter(q => q.edad < 13);
      const heroe = dentro.length > 1 && dentro.filter(q => q.edad > 16 && (q.val + q.emp + q.culpa * 0.5 + (q.mord ? 0.5 : 0)) > 1.25).sort((a, c) => (c.mord ? 1 : 0) - (a.mord ? 1 : 0) || c.val + c.emp - a.val - a.emp)[0];
      if (heroe && this.rnd() < 0.75) {
        const s = this.hecho('sacrificio', [heroe, ...dentro.filter(q => q !== heroe).slice(0, 2)], heroe.mord ? '{0}, que ya tiene una mordida, se queda en la entrada para que los demás salgan por atrás' : `{0} se planta en la entrada para que ${chicos.length ? 'los chicos y los demás' : 'los demás'} salgan por atrás`, { sub: '{0} se había quedado en la puerta para que los demás salieran', peso: 4, causas: [e, heroe.mord && heroe.mord.ev], nexo: 'origen' });
        for (const q of dentro) if (q !== heroe) { this.siente(q, heroe, 0.45, s); this.escapa(q, s); }
        heroe.aguanta = s;
      } else for (const q of dentro) if (this.rnd() < 0.8) this.escapa(q, e);
    }
    escapa(p, ev) { this.salir(p); p.huye = this.t + 26; p.susto = { x: p.x + this.rnd() * 6 - 3, y: p.y + this.rnd() * 6 - 3 }; p.plan = null; p.evHuida = ev; }

    atacar(z, p) {
      z.pausa = this.t + 4;
      if (!p.cree) this.enterarse(p, null, 0);
      const cerca = (p.b >= 0 ? [...this.ocup[p.b]] : this.afuera.filter(q => q.b < 0 && dist(p, q) < 14)).filter(q => q !== p && q.estado === 'sano' && q.edad > 14);
      const quien = cerca.map(q => [q, q.val + q.emp * 0.5 + this.af(q, p) * 0.5 - q.miedo * 0.3 + (q.arma ? 0.15 : 0)]).sort((a, b) => b[1] - a[1])[0];
      if (quien && quien[1] > 0.95 && this.rnd() < 0.5) {
        const q = quien[0], mot = this.motivo(q, p), malo = this.af(q, p) < -0.2;
        if (this.rnd() < 0.55 + (q.arma ? 0.25 : 0)) {
          this.bajar(z, q);
          const nuevo = this.t - ((q.rel.get(p.id) || {}).salvo || -D) > 6 * H;
          if (nuevo) {
            const e = this.hecho('salva', [q, p], malo ? '{0} duda un segundo, pero se mete y le salva la vida a {1}' : `{0} se mete en el medio y le salva la vida a ${this.con(q, p)}`, { sub: '{0} le había salvado la vida a {1}', peso: malo ? 5 : 3, causas: [mot, malo ? null : p.plan && p.plan.ev], nexo: malo ? 'pese' : 'gratitud' });
            this.rel(q, p).salvo = this.t; this.siente(p, q, 0.5, e); this.siente(q, p, 0.15, e); q.culpa *= 0.4;
            this.quizasConfiesa(q, p, e);
          }
          return;
        }
        if (this.rnd() < 0.5) return this.morder(z, q, `{0} recibe una mordida por defender a {1}`, [p], [mot]);
      }
      const A = p.arma && ARMAS[p.arma], balazo = A && A.tiro && p.balas > 0;
      const duda = z.quien && this.af(p, z.quien) > 0.5;
      let f = (A ? (A.tiro ? (balazo ? 0.5 : 0.12) : A.p) : 0.07) + p.val * 0.16 + (p.aguanta ? 0.1 : 0);
      f *= (p.edad < 13 ? 0.15 : p.edad > 68 ? 0.5 : 1) * (duda ? 0.4 : 1);
      if (balazo) { p.balas--; this.estruendo(p, 170); }
      if (this.rnd() < f) return this.bajar(z, p);
      if (this.rnd() > 0.3) return;
      // Quien iba con la víctima puede salvarse solo.
      const otro = cerca.find(q => (q.grupo === p.grupo || this.af(q, p) > 0.4) && q.val + q.emp * 0.6 < 0.72 && q.b < 0);
      let ab = null;
      if (otro && !otro.mord) {
        ab = this.hecho('abandona', [otro, p], `{0} ve caer a ${this.con(otro, p)} en ${this.calle(p)} y sigue corriendo`, { sub: '{0} había dejado atrás a {1}', peso: 4, causas: [otro.plan && otro.plan.ev] });
        this.siente(p, otro, -0.9, ab); otro.culpa = lim(otro.culpa + 0.3 + otro.emp * 0.6); otro.huye = this.t + 30; otro.susto = { x: p.x, y: p.y };
        p.abandono = otro; p.abandonoEv = ab;
      }
      this.morder(z, p, null, [], [ab]);
    }
    morder(z, p, texto, otros, causas) {
      if (p.mord) { if (this.rnd() < 0.25) { p.mord.fin = this.t; } return; }
      const Q = z.quien, conocido = Q && this.af(p, Q) > 0.35;
      const c = [...causas, p.aguanta, p.plan && p.plan.ev, p.rechazo && this.t - p.rechazo.t < 12 * H ? p.rechazo.ev : null, p.b >= 0 || this.t - 600 < 0 ? null : p.evHuida, conocido ? Q.evFin : null];
      const e = this.hecho('mordida', [p, ...otros, ...(conocido && !texto ? [Q] : [])], texto || (conocido ? `{0} no puede levantar la mano contra lo que queda de ${this.con(p, Q)}. Recibe una mordida` : `Un zombi muerde a {0} en ${this.donde(p)}`), { sub: `a {0} ${this.o(p, 'la', 'lo')} habían mordido`, peso: conocido ? 5 : 3, causas: c, nexo: 'origen' });
      if (p.edad < 13 || (p.b >= 0 && this.rnd() < 0.2)) { p.mord = { t: this.t, fin: this.t + 120, ev: e }; p.miedo = 1; return; }
      p.mord = { t: this.t, fin: this.t + (2 + this.rnd() * 9) * H, ev: e, oculta: null }; p.huye = this.t + 20; p.susto = { x: z.x, y: z.y }; p.miedo = lim(p.miedo + 0.4);
    }
    convertir(p) {
      const c = p.mord, b = p.b, n = b >= 0 ? this.mapa.edificios[b].nodo : p.nb;
      const testigos = b >= 0 ? [...this.ocup[b]].filter(q => q !== p && q.estado === 'sano') : [];
      const vela = testigos.filter(q => q.edad > 17).sort((a, d) => this.af(d, p) - this.af(a, p))[0];
      if (vela && !c.oculta && c.acompana) {
        const ok = this.rnd() < 0.66 + vela.val * 0.32;
        const e = this.hecho('despedida', [vela, p], ok ? `{0} le sostiene la mano a ${this.con(vela, p)} hasta el final. Después hace lo que habían acordado` : `{0} no se anima a hacer lo que le había prometido a ${this.con(vela, p)}. Cuando quiere reaccionar, es tarde`, { sub: '{0} había acompañado a {1} hasta el final', peso: 5, causas: [c.acompana, c.ev], nexo: 'origen' });
        vela.duelo = 1; p.evFin = e; this.morir(p, e, null, !ok);
        if (!ok) { const z = this.nuevoZombi(n, p); z.b = b; this.ocup[b].add(z); z.estado = 'z'; this.morder(z, vela, 'Lo que queda de {1} muerde a {0}', [p], [e]); }
        return;
      }
      const e = this.hecho('convierte', [p, ...testigos.slice(0, 2)], testigos.length ? (c.oculta ? `{0} se transforma ${this.noche() ? 'en medio de la noche' : 'de golpe'}. Nadie en la casa sabía de la mordida` : '{0} se transforma delante de los suyos') : `{0} se transforma, sin nadie cerca, en ${this.donde(p)}`, { sub: c.oculta ? '{0} había escondido su mordida' : '{0} se había transformado', peso: testigos.length ? 5 : 4, causas: [c.oculta, c.ev, p.echado, p.abandonoEv, p.rechazo && this.t - p.rechazo.t < 14 * H ? p.rechazo.ev : null], nexo: 'origen' });
      p.evFin = e;
      this.morir(p, e, p.abandono || (p.rechazo && this.t - p.rechazo.t < 14 * H ? p.rechazo.por : null), true);
      const z = this.nuevoZombi(n, p);
      if (testigos.length) { z.b = b; this.ocup[b].add(z); z.estado = 'z'; z.pausa = this.t + 4; }
    }

    /* ---------- muerte y duelo ---------- */
    morir(p, ev, culpable, zombi) {
      p.estado = zombi ? 'zombi' : 'muerto'; p.evFin = ev; p.fin = this.t;
      const lugar = p.b, g = p.grupo;
      if (p.b >= 0) { const st = this.stock[p.b]; st.comida += p.comida; st.balas += p.balas; if (p.arma) st.armas.push(p.arma); this.salir(p); }
      g.m = g.m.filter(q => q !== p); g.muertes++;
      const eraLider = g.lider === p;
      if (eraLider) { this.elegirLider(g); if (g.lider && g.m.length > 3) this.hecho('lider', [g.lider, p], `Con {1} ${this.o(p, 'muerta', 'muerto')}, el grupo empieza a mirar a {0}`, { peso: 2, causas: [ev], sub: '{0} había quedado al frente del grupo' }); }
      if (p.b < 0 && lugar < 0) { /* queda en la calle */ }
      for (const q of this.vivos()) if (q.grupo === g || (lugar >= 0 ? q.b === lugar : q.b < 0 && dist(p, q) < 40)) this.saberMuerte(q, p, ev, culpable);
      if (culpable && culpable.estado === 'sano' && culpable !== p) culpable.culpa = lim(culpable.culpa + culpable.emp * 0.5);
    }
    saberMuerte(q, p, ev, culpable) {
      if (q.sabe.has(p.id)) return;
      q.sabe.add(p.id); q.metas = q.metas.filter(m => m.a !== p);
      const a = this.af(q, p);
      if (a < 0.35) return;
      q.duelo = lim(q.duelo + a);
      if (culpable && culpable !== q && culpable.estado === 'sano') {
        this.siente(q, culpable, -0.7 * a, ev);
        if (a > 0.55 && q.val > 0.45 && q.edad > 17) { q.metas.push({ tipo: 'vengarse', a: culpable, ev, por: p, veces: 0 }); }
      }
    }

    /* ---------- cruces entre personas ---------- */
    encuentros(p) {
      if (!p.cree || p.edad < 14) return;
      for (const q of this.afuera) if (q.id > p.id && q.b < 0 && q.estado === 'sano' && q.grupo !== p.grupo && q.edad > 13 && q.cree && dist(p, q) < 12) { this.cruzarse(p, q); if (p.estado !== 'sano') return; }
    }
    cruzarse(p, q) {
      const k = Math.min(p.id, q.id) * 1e4 + Math.max(p.id, q.id);
      if (this.t - (this.cruces.has(k) ? this.cruces.get(k) : -D) < 7 * H) return;
      this.cruces.set(k, this.t);
      for (const [a, b] of [[p, q], [q, p]]) {
        for (const m of a.metas) if (m.tipo === 'encontrar' && m.a.estado !== 'sano' && b.sabe.has(m.a.id)) {
          this.hecho('noticia', [b, a, m.a], `{0} le cuenta a {1} lo que le pasó a ${this.parentesco(a, m.a) || ''} {2}`.replace('  ', ' '), { sub: '{0} le había dado la noticia a {1}', peso: 3, causas: [m.a.evFin], nexo: 'origen' });
          this.saberMuerte(a, m.a, m.a.evFin, m.a.abandono || null); break;
        }
        const v = a.metas.find(m => m.tipo === 'vengarse' && m.a === b);
        if (v) return this.vengar(a, b, v);
      }
      for (const [a, b] of [[p, q], [q, p]]) if (a.hambre > 0.6 && a.comida < 1 && b.comida >= 2 && this.t - (a.pidio || -D) > 14 * H) {
        a.pidio = this.t;
        const af = this.af(b, a), mot = this.motivo(b, a);
        if (a.emp < 0.42 && this.fuerza([a]) > this.fuerza([b]) + 0.2) return this.robar(a, b);
        if (b.emp * 0.7 + af * 0.6 > 0.45) {
          b.comida--; a.hambre -= 0.4;
          const e = this.hecho('comparte', [b, a], `{0} parte su comida al medio con {1}, ${af < -0.15 ? 'aunque no se lo perdonó' : 'que no come desde ayer'}`, { sub: '{0} había compartido su comida con {1}', peso: 2, causas: [mot], nexo: af < -0.15 ? 'pese' : 'gratitud' });
          this.siente(a, b, 0.35, e); return;
        }
        const e = this.hecho('niega', [b, a], '{1} pide algo de comer. {0} esconde la mochila y sigue de largo', { sub: '{0} le había negado comida a {1}', peso: 2, causas: [mot], nexo: 'rencor' });
        this.siente(a, b, -0.35, e); return;
      }
      for (const [a, b] of [[p, q], [q, p]]) if (a.grupo.m.length === 1 && a.edad > 15 && b.grupo.base >= 0 && a.soc + this.af(a, b) > 0.45 && !a.mord) {
        const L = b.grupo.lider;
        if (!L || b.grupo.m.length > 11) continue;
        const [ok, c] = this.aceptan(b.grupo, [a]);
        if (!ok) continue;
        const e = this.hecho('une', [b, a], `{0} encuentra a {1} ${this.o(a, 'sola', 'solo')} en ${this.calle(a)} y le ofrece lugar`, { sub: '{0} le había ofrecido lugar a {1}', peso: 2, causas: [c], nexo: 'gratitud' });
        this.siente(a, b, 0.3, e); this.mover(a, b.grupo); a.plan = { tipo: 'volver', b: b.grupo.base }; return;
      }
    }
    fuerza(l) { return l.reduce((s, q) => s + (q.edad < 15 ? 0.1 : 0.3 + q.val * 0.6 + (q.arma ? (ARMAS[q.arma].tiro ? (q.balas ? 1.3 : 0.4) : 0.5) : 0)) * q.salud, 0); }
    robar(a, b) {
      const n = Math.floor(b.comida), e = this.hecho('roba', [a, b], `{0} le saca la comida a {1}${a.arma ? `, apuntándole con ${ARMAS[a.arma].f}` : ' a los empujones'}`, { sub: '{0} le había robado la comida a {1}', peso: 3, causas: [a.evHambre, this.af(a, b) < 0 ? this.motivo(a, b) : null], nexo: 'origen' });
      a.comida += n; b.comida = 0; this.siente(b, a, -0.7, e); a.culpa = lim(a.culpa + a.emp * 0.5);
      if (b.val > 0.72 && this.rnd() < 0.3) this.herir(a, b, e);
    }
    herir(a, b, causa) {
      const grave = a.arma && ARMAS[a.arma].tiro && a.balas > 0;
      if (grave) { a.balas--; this.estruendo(a, 190); }
      const muere = this.rnd() < (grave ? 0.5 : 0.18);
      if (muere) {
        const e = this.hecho('mata', [a, b], `{0} mata a {1}${grave ? ' de un disparo' : ''} en ${this.donde(b)}`, { sub: '{0} había matado a {1}', peso: 5, causas: [causa, this.af(a, b) < 0 ? this.motivo(a, b) : null], nexo: 'origen' });
        a.culpa = lim(a.culpa + 0.3 + a.emp * 0.7); a.mato = e; this.morir(b, e, a);
      } else {
        const e = this.hecho('hiere', [a, b], `{0} deja ${this.o(b, 'malherida', 'malherido')} a {1}`, { sub: '{0} había herido a {1}', peso: 3, causas: [causa], nexo: 'origen' });
        b.salud = Math.min(b.salud, 0.45) - 0.1; b.evHerida = e; b.culpable = a; this.siente(b, a, -0.8, e);
      }
    }
    vengar(a, b, m) {
      a.metas = a.metas.filter(q => q !== m);
      const r = this.rnd();
      if (a.emp * 0.7 + this.af(a, b) * 0.2 + (b.culpa > 0.6 ? 0.15 : 0) > 0.42 + r * 0.25) {
        const e = this.hecho('perdona', [a, b], `{0} tiene a {1} enfrente, por fin. Baja las manos. “Andate antes de que me arrepienta”`, { sub: '{0} había dejado ir a {1}', peso: 5, causas: [m.ev], nexo: 'rencor' });
        b.culpa = lim(b.culpa + 0.2); this.siente(b, a, 0.5, e); this.rel(a, b).af = -0.2; return;
      }
      if (this.rnd() < 0.62 + (this.fuerza([a]) - this.fuerza([b])) * 0.3) this.herir(a, b, m.ev);
      else { const e = this.hecho('vengaFalla', [a, b], '{0} va por {1}, pero {1} estaba en guardia', { sub: '{0} había querido matar a {1}', peso: 3, causas: [m.ev], nexo: 'rencor' }); this.herir(b, a, e); }
    }
    quizasConfiesa(culpable, victima, ev) {
      // Quien debe una verdad la suelta cuando la vida lo pone al lado del otro.
      for (const [a, b] of [[culpable, victima], [victima, culpable]]) if (a.secreto && a.secreto.tipo === 'accidente' && a.secreto.de === b && this.rnd() < 0.7) return this.confesar(a, b, ev);
    }
    confesar(a, b, ev) {
      const s = a.secreto; a.secreto = null; a.culpa *= 0.5;
      const perdona = b.emp + this.af(b, a) * 0.5 > 0.62;
      const e = this.hecho('confiesa', [a, b], perdona ? '{0} le confiesa a {1} que manejaba el auto que mató a su hermano. {1} tarda en contestar: “Ya lo sospechaba. Quedate”' : '{0} le confiesa a {1} que manejaba el auto que mató a su hermano. {1} no vuelve a mirarle la cara', { sub: '{0} le había confesado a {1} la verdad sobre el accidente', peso: 5, causas: [s.ev, ev], nexo: 'origen' });
      this.siente(b, a, perdona ? 0.2 : -1, e);
      if (!perdona && b.val > 0.6 && b.emp < 0.45) this.meta(b, 'vengarse', a, e);
    }

    /* ---------- techo ---------- */
    mover(p, g) { const v = p.grupo; if (v === g) return; v.m = v.m.filter(q => q !== p); if (v.lider === p) this.elegirLider(v); g.m.push(p); p.grupo = g; if (!g.lider) this.elegirLider(g); }
    aceptan(g, gente) {
      const L = g.lider;
      if (!L) return [true, null];
      const st = g.base >= 0 ? this.stock[g.base].comida / g.m.length : 1;
      let mejor = null, v = -9;
      for (const q of gente) { const a = this.af(L, q); if (Math.abs(a) > Math.abs(v === -9 ? 0 : v) || v === -9) { v = a; mejor = q; } }
      const util = gente.some(q => /medicina|enfermeria/.test(q.oficio)) ? 0.25 : gente.some(q => q.arma) ? 0.1 : 0, chicos = gente.some(q => q.edad < 13) ? 0.2 : 0;
      const s = L.emp * 0.6 + L.conf * 0.25 + v * 0.8 + util + chicos - (st < 1.5 ? 0.25 : 0) - L.miedo * 0.15 - g.m.length * 0.02 - gente.length * 0.02;
      return [s > 0.42, this.motivo(L, mejor), mejor];
    }
    buscarTecho(g) {
      const L = g.lider;
      if (!L) return;
      const E = this.mapa.edificios, op = [];
      if (g.intentos < 3) for (const h of this.grupos) if (h !== g && h.base >= 0 && h.m.length && !(L.no || []).includes(h.id)) {
        let a = 0, q = null;
        for (const x of g.m) for (const y of h.m) { const v = this.af(x, y); if (v > a) { a = v; q = y; } }
        if (a > 0.25) op.push([a - Math.hypot(E[h.base].x - L.x, E[h.base].y - L.y) / 1500, h, q]);
      }
      op.sort((a, b) => b[0] - a[0]);
      let plan;
      if (op.length) plan = { tipo: 'techo', b: op[0][1].base, h: op[0][1], a: op[0][2], ev: g.irrup };
      else {
        let mb = -1, dm = Infinity;
        for (let k = 0; k < 40; k++) { const b = this.ent(E.length), d = Math.hypot(E[b].x - L.x, E[b].y - L.y); if (E[b].tipo <= 2 && !this.grupoEn(b) && d < dm && ![...this.ocup[b]].some(q => q.estado === 'z')) { dm = d; mb = b; } }
        if (mb < 0) mb = L.casa;
        plan = { tipo: 'ocupar', b: mb, ev: g.irrup };
      }
      for (const q of g.m) if (q.estado === 'sano' && (q === L || !q.plan || q.plan.tipo === 'volver' || q.plan.tipo === 'seguir')) { q.plan = q === L ? plan : { tipo: 'seguir', b: plan.b }; q.prox = this.t; }
    }
    pedirTecho(L, plan) {
      const g = L.grupo, h = plan.h;
      if (h.base !== plan.b || !h.m.length || !h.lider || h === g) { this.buscarTecho(g); return; }
      const gente = g.m.filter(q => q.b === L.b || dist(q, L) < 60), A = h.lider, [ok, c, porQuien] = this.aceptan(h, gente);
      const vienen = gente.length > 1 ? `{1} y ${gente.length === 2 ? 'otra persona' : `otras ${gente.length - 1} personas`}` : '{1}';
      if (ok) {
        const af = this.af(A, L);
        const x = porQuien !== L && this.af(A, porQuien) > 0.3;
        const e = this.hecho('abre', x ? [A, L, porQuien] : [A, L], x ? `{0} reconoce a ${this.con(A, porQuien, 2)} entre quienes piden entrar con {1}, y abre` : af < -0.1 ? `{0} mira a {1} por la ventana un rato largo. Al final abre` : `{0} abre la puerta y hace lugar para ${vienen}`, { sub: '{0} le había abierto la puerta a {1}', peso: af < -0.1 ? 4 : 2, causas: [c, plan.ev], nexo: af < -0.1 ? 'pese' : 'gratitud', b: h.base });
        for (const q of g.m.slice()) { this.siente(q, A, 0.35, e); this.mover(q, h); q.plan = q.b === h.base ? null : { tipo: 'volver', b: h.base }; }
        this.stock[h.base].comida += gente.reduce((s, q) => { const n = q.comida; q.comida = 0; return s + n; }, 0);
        return;
      }
      const dice = this.uno(['“No hay lugar”, dice', '“Acá no entra nadie más”, dice', '“Perdoname. No puedo”, dice', 'Apaga la vela y se queda en silencio']);
      const odio = porQuien !== L && this.af(A, porQuien) < -0.1;
      const e = this.hecho('rechaza', odio ? [A, L, porQuien] : [A, L], `${vienen.charAt(0).toUpperCase() + vienen.slice(1)} ${gente.length > 1 ? 'golpean' : 'golpea'} la puerta de {0} y ${gente.length > 1 ? 'piden' : 'pide'} entrar. ${dice.startsWith('“') ? dice + ' {0} sin abrir' : '{0} apaga la vela y se queda en silencio'}${odio ? '. Entre ellos vio a {2}' : ''}`, { sub: '{0} le había negado la entrada a {1}', peso: 4, causas: [c, plan.ev], nexo: c !== null && this.af(A, porQuien) < 0.1 ? 'rencor' : 'origen', b: h.base });
      A.culpa = lim(A.culpa + A.emp * 0.4);
      g.intentos++;
      for (const q of gente) { (q.no = q.no || []).push(h.id); this.siente(q, A, -0.5, e); q.rechazo = { ev: e, por: A, t: this.t }; if (q.b >= 0) this.salir(q); }
      const d = h.m.filter(m => m !== A && m.edad > 16).map(m => [m, gente.slice().sort((x, y) => this.af(m, y) - this.af(m, x))[0]]).filter(([m, q]) => this.af(m, q) > 0.5).sort((x, y) => this.af(y[0], y[1]) - this.af(x[0], x[1]))[0];
      if (d) {
        const [m, q] = d;
        if (m.val + m.emp > 0.95) {
          const e2 = this.hecho('sevacon', [m, q, A], `{0} no lo soporta: junta sus cosas y se va con ${this.con(m, q)}. A {2} no le dice nada`, { sub: '{0} había dejado la casa para irse con {1}', peso: 4, causas: [e, this.motivo(m, q)], nexo: 'gratitud' });
          this.siente(q, m, 0.4, e2); this.siente(m, A, -0.5, e); this.mover(m, g); if (m.b >= 0) this.salir(m);
        } else { this.hecho('calla', [m, q, A], `{0} escucha la voz de ${this.con(m, q)} del otro lado y no dice nada`, { sub: '{0} había callado cuando {2} rechazó a {1}', peso: 3, causas: [e] }); m.culpa = lim(m.culpa + 0.5); this.siente(m, A, -0.4, e); }
      }
      for (const q of g.m) q.plan = null;
      this.buscarTecho(g);
    }

    /* ---------- llegadas ---------- */
    llega(p) {
      const pl = p.plan, g = p.grupo;
      if (pl.tipo === 'techo') { p.plan = null; return this.pedirTecho(p, pl); }
      if (pl.tipo === 'seguir') { p.plan = null; const L = g.lider; if (g.base === pl.b) this.entrar(p, pl.b); else if (L && L !== p && L.plan) p.plan = { tipo: 'seguir', b: L.plan.b }; else if (g.base >= 0) p.plan = { tipo: 'volver', b: g.base }; else if (!L || !L.plan) this.buscarTecho(g); return; }
      if (pl.tipo === 'asalto') { p.plan = null; return this.asaltar(p, pl); }
      if (p.b !== pl.b) {
        if ([...this.ocup[pl.b]].some(q => q.estado === 'z') && pl.tipo !== 'encontrar') { // hay zombis adentro
          p.huye = this.t + 20; p.susto = { x: p.x, y: p.y }; p.plan = null; if (g.base === pl.b) g.base = -1; return;
        }
        this.entrar(p, pl.b);
      }
      p.plan = null;
      const st = this.stock[p.b];
      if (pl.tipo === 'ocupar') { if (g.base < 0) { g.base = p.b; g.intentos = 0; this.puerta[p.b] = Math.max(1, this.puerta[p.b]); this.hecho('ocupa', [p], `{0}${g.m.length > 1 ? ' y su grupo se meten' : ' se mete'} en ${this.nombreLugar(p.b).replace(/la casa de \{L\d+\}/, 'una casa vacía')} y ${g.m.length > 1 ? 'traban' : 'traba'} la puerta`, { peso: 1, causas: [pl.ev] }); } }
      if (p.b === g.base) return this.enCasa(p);
      if (pl.tipo === 'encontrar') return this.hallar(p, pl);
      if (pl.tipo === 'vengarse') { const m = p.metas.find(q => q.tipo === 'vengarse' && q.a === pl.a); if (pl.a.estado === 'sano' && pl.a.b === p.b && m) this.vengar(p, pl.a, m); if (p.estado === 'sano') this.volver(p); return; }
      // Otras personas buscando lo mismo.
      const clave = { comida: 'comida', arma: 'armas', remedio: 'remedios' }[pl.tipo];
      const rival = clave && [...this.ocup[p.b]].find(q => q.estado === 'sano' && q.grupo !== g && q.edad > 15 && q.cree);
      if (rival) {
        this.cruzarse(p, rival);
        if (p.estado !== 'sano') return;
        const cuanto = clave === 'armas' ? st.armas.length : st[clave];
        if (cuanto > 0 && cuanto < 6 && p.emp + rival.emp < 0.85 && this.af(p, rival) < 0.2) {
          const fuerte = this.fuerza([p]) >= this.fuerza([rival]) ? p : rival, debil = fuerte === p ? rival : p;
          const e = this.hecho('disputa', [fuerte, debil], `Queda poco en ${this.nombreLugar(p.b)}. {0} se lo queda todo y a {1} ${this.o(debil, 'la', 'lo')} echa`, { sub: '{0} se había quedado con lo último y había echado a {1}', peso: 3, causas: [pl.ev, this.motivo(fuerte, debil)], nexo: 'origen' });
          this.siente(debil, fuerte, -0.6, e);
          if (debil === p) { this.volver(p); return; }
        }
      }
      if (pl.tipo === 'comida') {
        const n = Math.min(st.comida, 9 + Math.round(p.val * 4)); st.comida -= n; p.comida += n;
        if (st.comida < 1) { g.vacios.add(p.b); if (this.lug.comida.includes(p.b) && !this.stock[p.b].avisado) { st.avisado = true; this.hecho('vacio', [p], `{0} se lleva lo último que quedaba en ${this.nombreLugar(p.b)}`, { peso: 2 }); } }
        if (!n && this.rnd() < 0.3) this.hecho('nada', [p], `{0} revisa ${this.nombreLugar(p.b)} estante por estante. No queda nada`, { peso: 1, causas: [pl.ev] });
      } else if (pl.tipo === 'arma') {
        const otra = st.armas.sort((a, b) => ARMAS[b].p - ARMAS[a].p)[0];
        if (otra && (!p.arma || ARMAS[otra].p > ARMAS[p.arma].p)) { st.armas.shift(); if (p.arma) st.armas.push(p.arma); p.arma = otra; const n = ARMAS[otra].tiro ? Math.min(st.balas, 10) : 0; st.balas -= n; p.balas += n; this.hecho('arma', [p], `{0} sale de ${this.nombreLugar(p.b)} con ${ARMAS[otra].f}`, { sub: '{0} había conseguido un arma', peso: 2, causas: [pl.ev] }); }
        else g.vacios.add(p.b);
      } else if (pl.tipo === 'remedio') {
        const n = Math.min(st.remedios, 5); st.remedios -= n; p.remedios += n;
        if (n) { p.trae = this.hecho('remedios', [p, pl.a], `{0} encuentra la medicación de ${this.con(p, pl.a)} en ${this.nombreLugar(p.b)}`, { sub: '{0} había conseguido la medicación de {1}', peso: 3, causas: [pl.ev], nexo: 'origen' }); }
        else { g.vacios.add(p.b); this.hecho('nada', [p, pl.a], `En ${this.nombreLugar(p.b)} no queda nada para {1}. {0} vuelve con las manos vacías`, { peso: 2, causas: [pl.ev] }); }
      }
      p.prox = this.t + 300; this.volver(p);
    }
    enCasa(p) {
      const st = this.stock[p.b], g = p.grupo;
      if (p.comida > 0) {
        if (p.comida > 5 && p.emp < 0.34 && g.m.length > 2 && !p.acapara) { p.acapara = this.hecho('acapara', [p], '{0} vuelve con comida y guarda la mitad para sí, sin decirlo', { sub: '{0} había escondido comida', peso: 3 }); p.escondida = Math.floor(p.comida / 2); p.comida -= p.escondida; }
        st.comida += Math.floor(p.comida); p.comida = 0;
      }
      if (p.trae) { const e = g.m.find(q => q.enfermo); if (e && e !== p) { this.siente(e, p, 0.4, p.trae); } p.trae = null; }
      if (p.remedios && !p.enfermo) { st.remedios += p.remedios; p.remedios = 0; }
      if (p.mord && !p.mord.visto) {
        p.mord.visto = true;
        const otros = g.m.filter(q => q !== p && q.b === p.b);
        if (!otros.length) return;
        if (p.emp * 0.6 + p.conf * 0.4 < 0.5 + p.miedo * 0.08) p.mord.oculta = this.hecho('oculta', [p, otros[0]], '{0} vuelve a la casa, se baja la manga y dice que está bien', { sub: '{0} había escondido su mordida', peso: 3, causas: [p.mord.ev], nexo: 'origen' });
        else this.juicio(p, otros, false);
      }
    }
    juicio(p, otros, descubierta) {
      const L = p.grupo.lider === p ? otros.filter(q => q.edad > 15).sort((a, b) => this.puntaje(b) - this.puntaje(a))[0] : p.grupo.lider;
      if (!L || L.b !== p.b) return;
      const med = otros.find(q => /medicina|enfermeria/.test(q.oficio)), cerca = otros.filter(q => q.edad > 17).sort((a, b) => this.af(b, p) - this.af(a, p))[0] || L;
      let e0 = p.mord.ev;
      if (descubierta) {
        const d = med || cerca;
        e0 = this.hecho('descubre', [d, p], '{0} le ve la venda a {1} y entiende', { sub: '{0} había descubierto la mordida de {1}', peso: 3, causas: [p.mord.oculta], nexo: 'origen' });
        for (const q of otros) this.siente(q, p, -0.2, e0);
        p.mord.oculta = null;
      }
      if (!descubierta && p.val + p.emp > 1.15 && this.rnd() < 0.6) {
        const e = this.hecho('sevasolo', [p, cerca], `{0} muestra la mordida, abraza a ${this.con(p, cerca)} y se va antes de que oscurezca`, { sub: '{0} se había ido para no poner a nadie en peligro', peso: 5, causas: [e0], nexo: 'origen' });
        for (const q of otros) { q.duelo = lim(q.duelo + this.af(q, p) * 0.6); }
        this.solo(p, e); return;
      }
      if (cerca.emp * 0.5 + this.af(cerca, p) * 0.7 + L.emp * 0.3 - L.miedo * 0.2 > 0.72) {
        p.mord.acompana = this.hecho('acompana', [cerca, p], `{0} decide quedarse al lado de ${this.con(cerca, p)} hasta el final`, { sub: '{0} había prometido acompañar a {1}', peso: 4, causas: [e0, this.motivo(cerca, p)], nexo: 'origen' }); return;
      }
      const e = this.hecho('expulsa', [L, p], `{0} abre la puerta y le pide a {1} que se vaya. Nadie dice nada`, { sub: '{0} había echado a {1}', peso: 4, causas: [e0, this.af(L, p) < 0 ? this.motivo(L, p) : null], nexo: 'origen' });
      p.echado = e; this.siente(p, L, -0.7, e); L.culpa = lim(L.culpa + L.emp * 0.5);
      for (const q of otros) if (q !== L && this.af(q, p) > 0.6) { this.siente(q, L, -0.5, e); }
      this.solo(p, e);
    }
    solo(p, ev) { (p.no = p.no || []).push(p.grupo.id); if (p.b >= 0) this.salir(p); const g = this.nuevoGrupo([p], -1); g.intentos = 9; g.irrup = ev; p.plan = null; }

    hallar(p, pl) {
      const a = pl.a, m = p.metas.find(q => q.tipo === 'encontrar' && q.a === a);
      if (a.estado !== 'sano') {
        if (a.b === p.b || this.rnd() < 0.5) {
          const e = this.hecho('hallazgo', [p, a], `{0} encuentra ${a.estado === 'zombi' ? 'las cosas de' : 'el cuerpo de'} ${this.con(p, a)}. Llegó tarde`, { sub: '{0} había llegado tarde para {1}', peso: 4, causas: [pl.ev, a.evFin], nexo: 'origen' });
          this.saberMuerte(p, a, e, a.abandono || null);
        } else if (m) m.veces++;
        return this.volver(p);
      }
      if (a.b === p.b || (a.b < 0 && dist(a, p) < 60)) return this.reencuentro(p, a, pl);
      if (m && ++m.veces > 3) p.metas = p.metas.filter(q => q !== m);
      if (this.rnd() < 0.4) this.hecho('noesta', [p, a], `{0} llega a ${this.nombreLugar(p.b)}. ${this.con(p, a).replace(/^s/, 'S')} no está`, { peso: 1, causas: [pl.ev] });
      this.volver(p);
    }
    reencuentro(p, a, pl) {
      p.metas = p.metas.filter(q => q.a !== a || q.tipo !== 'encontrar'); a.metas = a.metas.filter(q => q.a !== p || q.tipo !== 'encontrar');
      a.vanPor = null;
      const h = a.grupo, g = p.grupo, tarde = this.t > 5 * H, cuida = h !== g && h.lider !== a ? h.lider : null;
      const amante = p.secreto && p.secreto.con === a;
      const e = this.hecho('reencuentro', cuida && a.edad < 13 ? [p, a, cuida] : [p, a], amante ? '{0} llega adonde está {1}. Se abrazan sin importar quién mira' : tarde ? `{0} encuentra a ${this.con(p, a)}${cuida && a.edad < 13 ? ' en la casa de {2}' : ''}. No se sueltan por un rato largo` : `{0} llega a buscar a ${this.con(p, a)}`, { sub: '{0} había encontrado a {1}', peso: tarde || amante ? 4 : 2, causas: [pl.ev], nexo: 'origen' });
      this.siente(a, p, 0.25, tarde ? e : undefined); this.siente(p, a, 0.1);
      if (cuida && a.edad < 13) this.siente(p, cuida, 0.6, e);
      if (h === g) { a.plan = a.plan || (a.b === g.base ? null : { tipo: 'volver', b: g.base >= 0 ? g.base : a.casa }); return this.volver(p); }
      if (h.m.length > g.m.length && h.base >= 0 && this.aceptan(h, [p])[0]) { this.mover(p, h); p.plan = p.b === h.base ? null : { tipo: 'volver', b: h.base }; }
      else { this.mover(a, g); if (g.base < 0) this.buscarTecho(g); a.plan = { tipo: 'volver', b: g.base >= 0 ? g.base : p.casa }; this.volver(p); }
      if (amante) p.secreto.juntos = e;
    }

    asaltar(p, pl) {
      const g = p.grupo, h = pl.h, b = pl.b;
      const banda = g.m.filter(q => q.estado === 'sano' && (q === p || (q.plan && q.plan.tipo === 'asalto' && dist(p, q) < 60)));
      for (const q of banda) q.plan = null;
      const def = [...this.ocup[b]].filter(q => q.estado === 'sano');
      if (!h.m.length || h.base !== b || !def.length || !h.lider) { this.entrar(p, b); const n = Math.min(this.stock[b].comida, 12); this.stock[b].comida -= n; p.comida += n; return this.volver(p); }
      const A = def.includes(h.lider) ? h.lider : def.find(q => q.edad > 15) || def[0], fa = this.fuerza(banda), fd = this.fuerza(def) * 1.25;
      if (fa > fd * 1.3) {
        const n = Math.floor(this.stock[b].comida * 0.85); this.stock[b].comida -= n; p.comida += n;
        const e = this.hecho('asalta', [p, A], `{0}${banda.length > 1 ? ' y los suyos entran' : ' entra'} por la fuerza a la casa de {1} y ${banda.length > 1 ? 'se llevan' : 'se lleva'} casi toda la comida`, { sub: '{0} había asaltado la casa de {1}', peso: 4, causas: [pl.ev, this.motivo(p, A)], nexo: 'origen', b });
        for (const q of h.m) { this.siente(q, p, -0.8, e); if (q.val > 0.7 && q.emp < 0.5) this.meta(q, 'vengarse', p, e); }
      } else {
        const e = this.hecho('asaltoFalla', [p, A], `{0} quiere entrar por la fuerza a la casa de {1}. {1} ${this.o(A, 'la', 'lo')} esperaba`.replace(/ (la|lo) esperaba/, ` ${this.o(p, 'la', 'lo')} esperaba`), { sub: '{0} había querido asaltar la casa de {1}', peso: 4, causas: [pl.ev, this.motivo(p, A)], nexo: 'origen', b });
        for (const q of h.m) this.siente(q, p, -0.7, e);
        this.herir(def.sort((x, y) => this.fuerza([y]) - this.fuerza([x]))[0], p, e);
      }
      for (const q of banda) if (q.estado === 'sano') this.volver(q);
    }

    /* ---------- la vida adentro de cada casa ---------- */
    vidaGrupo(g) {
      if (!g.lider || g.lider.estado !== 'sano') this.elegirLider(g);
      const L = g.lider;
      if (!g.m.some(p => p.cree)) return;
      if (g.base < 0) { if (g.m.every(p => !p.plan)) this.buscarTecho(g); return; }
      const M = g.m, en = M.filter(p => p.b === g.base), st = this.stock[g.base], ad = en.filter(p => p.edad > 15 && !p.plan);
      if (!en.length) return;
      // Reparto de armas, refuerzo de puertas y cuidados
      for (const p of ad) if (!p.arma && st.armas.length) { p.arma = st.armas.shift(); const n = ARMAS[p.arma].tiro ? Math.min(8, st.balas) : 0; p.balas += n; st.balas -= n; }
      if (this.puerta[g.base] < (en.some(p => p.oficio === 'construccion') ? 2.6 : 1.5)) this.puerta[g.base] += 0.06 * ad.length;
      const med = en.find(p => /medicina|enfermeria/.test(p.oficio)), her = en.find(p => p.evHerida && p.salud < 0.6);
      if (her && med && med !== her) { const e = this.hecho('cura', [med, her], '{0} cose las heridas de {1} con lo que hay', { sub: '{0} le había curado las heridas a {1}', peso: 3, causas: [her.evHerida, this.af(med, her) < -0.1 ? this.motivo(med, her) : null], nexo: this.af(med, her) < -0.1 ? 'pese' : 'origen' }); her.salud = 0.8; her.evHerida = null; this.siente(her, med, 0.5, e); }
      for (const p of en) if (p.mord && p.mord.oculta && this.rnd() < (med ? 0.22 : 0.08)) { this.juicio(p, en.filter(q => q !== p), true); return; }
      if (en.length > 1 && this.dramas(g, en, ad, st)) return;
      if (g.base < 0) return;
      this.extranar(g, en);
      const h = this.hora();
      if (h < 7.5 || h > 17.5 || !ad.length || this.t < 4 * H) return;
      if (M.some(p => p.plan && p.b !== g.base && p.plan.tipo !== 'volver')) return;
      const por = st.comida / M.length, enf = en.find(p => p.enfermo && p.remedios + st.remedios < 1);
      if (enf && this.expedicion(g, ad.filter(p => p !== enf), 'remedio', [...this.lug.farmacia, ...this.lug.salud], enf)) return;
      if (por < 1.6) {
        const casas = []; for (let k = 0; k < 60; k++) { const b = this.ent(this.stock.length); if (this.stock[b].comida > 0 && !this.grupoEn(b)) casas.push(b); }
        if (this.expedicion(g, ad, 'comida', this.lug.comida)) return;
        if (this.rnd() < 0.8 && this.expedicion(g, ad, 'comida', casas)) return;
        if (por < 0.6 && L.emp < 0.5 && this.t - (g.asalto || -D) > 20 * H && L.b === g.base && !L.plan && this.rnd() < 0.5) return this.planAsalto(g, ad);
        if (por < 0.6 && this.t - (g.pidio || -D) > 20 * H && this.pedirComida(g, L)) return;
      }
      const sinArma = ad.filter(p => !p.arma && p.val > 0.4 && p.edad < 66).sort((a, b) => b.val - a.val);
      if (sinArma.length && !ad.some(p => p.arma) && this.rnd() < 0.16) { if (this.expedicion(g, [sinArma[0]], 'arma', [...this.lug.comisaria, ...this.lug.armeria, ...this.lug.ferreteria])) return; }
      for (const p of ad) for (const m of p.metas) if (this.salirPor(p, m, g)) return;
    }
    expedicion(g, ad, tipo, lista, a) {
      const E = this.mapa.edificios, l = lista.filter(b => !g.vacios.has(b)).sort((x, y) => Math.hypot(E[x].x - E[g.base].x, E[x].y - E[g.base].y) - Math.hypot(E[y].x - E[g.base].x, E[y].y - E[g.base].y));
      const v = ad.filter(p => p.edad < 71 && p.salud > 0.45 && p.b === g.base).map(p => [p, p.val + (p.arma ? 0.3 : 0) + (p.oficio === 'policia' ? 0.2 : 0) + (a ? this.af(p, a) * 0.5 : 0) + p.culpa * 0.2]).sort((x, y) => y[1] - x[1]).map(x => x[0]);
      if (!l.length || !v.length) return false;
      const b = l[0], va = v.slice(0, v.length > 2 ? 2 : 1), p = va[0], q = va[1];
      const tx = { comida: `{0}${q ? ' y {1} salen' : ' sale'} a buscar comida ${this.aLugar(b)}`, arma: `{0} sale a buscar un arma ${this.aLugar(b)}`, remedio: `{0} sale a buscar la medicación de ${a ? this.con(p, a, q ? 2 : 1) : ''}${q ? '. {1} va también' : ''}` }[tipo];
      const e = this.hecho('sale', [p, ...(q ? [q] : []), ...(a ? [a] : [])], tx, { sub: { comida: '{0} había salido a buscar comida', arma: '{0} había salido a buscar un arma', remedio: `{0} había salido a buscar la medicación de {${q ? 2 : 1}}` }[tipo], peso: tipo === 'remedio' ? 2 : 1, causas: [a && (a.evMal || a.evEnf), p.evHambre], nexo: 'origen' });
      for (const x of va) { x.plan = { tipo, b, a, ev: e }; x.prox = this.t; }
      return true;
    }
    aLugar(b) { return ('a ' + this.nombreLugar(b)).replace('a el ', 'al '); }
    salirPor(p, m, g) {
      const a = m.a;
      if (m.tipo === 'encontrar') {
        if (this.rnd() > 0.12 + this.af(p, a) * 0.3 + p.val * 0.12 || a.grupo === g) return false;
        const saben = this.telefonos && a.estado === 'sano';
        const b = saben || this.rnd() < 0.55 ? (a.b >= 0 ? a.b : a.grupo.base >= 0 && a.estado === 'sano' ? a.grupo.base : a.casa) : this.uno([a.casa, a.trabajo >= 0 ? a.trabajo : a.casa]);
        if (b === g.base) return false;
        const e = this.hecho('busca', [p, a], `{0} sale a buscar a ${this.con(p, a)}${m.veces ? ' otra vez' : ''}`, { sub: '{0} había salido a buscar a {1}', peso: 2, causas: [m.ev], nexo: 'origen' });
        p.plan = { tipo: 'encontrar', b, a, ev: e }; return true;
      }
      if (m.tipo === 'vengarse') {
        if (a.estado !== 'sano') { p.metas = p.metas.filter(q => q !== m); return false; }
        if (a.grupo === g || this.rnd() > 0.1 + p.val * 0.15 || a.b < 0) return false;
        const e = this.hecho('acecha', m.por ? [p, a, m.por] : [p, a], `${m.por ? '{0} culpa a {1} por la muerte de {2}. Averigua dónde está' : '{0} averigua dónde está {1}'} y sale sin avisar${p.arma ? `, con ${ARMAS[p.arma].f}` : ''}`, { sub: '{0} había salido a buscar venganza', peso: 3, causas: [m.ev], nexo: 'rencor' });
        m.ev = e; p.plan = { tipo: 'vengarse', b: a.b, a, ev: e }; return true;
      }
      return false;
    }
    extranar(g, en) {
      if (this.t < 5 * H) return;
      for (const p of en) for (const q of this.fam(p)) {
        if (q.grupo === g && q.b === g.base) continue;
        if (q.estado !== 'sano' && p.sabe.has(q.id)) continue;
        if (q.estado === 'sano' && q.grupo === g && q.plan) continue;
        this.meta(p, 'encontrar', q, null);
      }
    }
    planAsalto(g, ad) {
      const E = this.mapa.edificios, h = this.grupos.filter(o => o !== g && o.base >= 0 && o.m.length && this.stock[o.base].comida > 6 && this.af(g.lider, o.lider || g.lider) < 0.3)
        .sort((a, b) => Math.hypot(E[a.base].x - E[g.base].x, E[a.base].y - E[g.base].y) - Math.hypot(E[b.base].x - E[g.base].x, E[b.base].y - E[g.base].y) + (this.af(g.lider, a.lider) - this.af(g.lider, b.lider)) * 300)[0];
      if (!h) return;
      g.asalto = this.t;
      if (this.fuerza(ad) < this.fuerza(h.m) * (0.8 + this.rnd() * 0.5)) return; // no les da
      const L = g.lider, se = ad.find(p => p !== L && p.emp > 0.62);
      const e = this.hecho('planea', [L, h.lider, ...(se ? [se] : [])], `No queda comida. {0} propone tomar la de {1}${se ? '. {2} se niega a ir' : ''}`, { sub: '{0} había decidido robarle la comida a {1}', peso: 3, causas: [L.evHambre, this.af(L, h.lider) < 0 ? this.motivo(L, h.lider) : null], nexo: 'rencor' });
      if (se) this.siente(se, L, -0.35, e);
      for (const p of ad) if (p !== se && (p === L || p.val > 0.4) && p.edad < 66) p.plan = { tipo: 'asalto', b: h.base, h, ev: e };
    }
    pedirComida(g, L) {
      const h = this.grupos.filter(o => o !== g && o.base >= 0 && o.lider && this.stock[o.base].comida / o.m.length > 1.5 && this.af(L, o.lider) > 0.2).sort((a, b) => this.af(L, b.lider) - this.af(L, a.lider))[0];
      if (!h) return false;
      g.pidio = this.t;
      const A = h.lider;
      if (A.emp * 0.6 + this.af(A, L) * 0.6 > 0.4) {
        const n = Math.min(6, Math.floor(this.stock[h.base].comida / 3)); this.stock[h.base].comida -= n; this.stock[g.base].comida += n;
        const e = this.hecho('ayuda', [A, L], `{0} deja una bolsa con comida en la puerta de {1}`, { sub: '{0} le había dado comida a {1}', peso: 3, causas: [this.motivo(A, L)], nexo: 'gratitud' }); this.siente(L, A, 0.4, e);
      } else { const e = this.hecho('niega', [A, L], '{1} pide comida. {0} le dice que a ellos tampoco les alcanza. No es cierto', { sub: '{0} le había mentido a {1} sobre la comida', peso: 3, causas: [this.motivo(A, L)], nexo: 'rencor' }); this.siente(L, A, -0.4, e); }
      return true;
    }

    // Lo que pasa puertas adentro. Como mucho un hecho por vez.
    dramas(g, en, ad, st) {
      const L = g.lider;
      for (const p of ad) if (p.secreto && p.secreto.tipo === 'amante' && en.includes(p.secreto.de) && (en.includes(p.secreto.con) ? this.rnd() < 0.2 : p.secreto.juntos && this.rnd() < 0.05)) {
        const s = p.secreto, D0 = s.de, e = this.hecho('engano', [D0, p, s.con], '{0} descubre lo que había entre {1} y {2}', { sub: '{0} había descubierto lo de {1} y {2}', peso: 5, causas: [s.juntos, s.ev], nexo: 'origen' });
        p.secreto = null; this.siente(D0, p, -1, e); this.siente(D0, s.con, -0.9, e); p.culpa = lim(p.culpa + 0.4);
        if (D0.emp < 0.45 && D0.val > 0.6) this.meta(D0, 'vengarse', s.con, e);
        else if (this.rnd() < 0.6) this.partir(D0, g, e, `{0} no pasa ni una noche más bajo el mismo techo que {1}`, p);
        return true;
      }
      for (const p of ad) if (p.secreto && p.secreto.tipo === 'accidente' && en.includes(p.secreto.de) && this.rnd() < 0.05) { this.confesar(p, p.secreto.de, null); return true; }
      for (const p of en) if (p.acapara && p.escondida && st.comida < g.m.length && this.rnd() < 0.12) {
        const q = ad.find(x => x !== p); if (!q) continue;
        const e = this.hecho('hallaComida', [q, p], '{0} encuentra la comida que escondía {1} mientras los demás pasaban hambre', { sub: '{0} había encontrado la comida que escondía {1}', peso: 4, causas: [p.acapara], nexo: 'origen' });
        st.comida += p.escondida; p.escondida = 0; for (const x of en) this.siente(x, p, -0.5, e);
        if (L && L !== p && L.emp + this.af(L, p) < 0.55) { const e2 = this.hecho('expulsa', [L, p], '{0} no levanta la voz. Le señala la puerta a {1}', { sub: '{0} había echado a {1}', peso: 4, causas: [e], nexo: 'origen' }); this.siente(p, L, -0.7, e2); p.echado = e2; this.solo(p, e2); p.grupo.intentos = 0; }
        return true;
      }
      // Rencores que conviven
      for (const p of ad) for (const q of ad) if (p !== q && this.af(p, q) < -0.3 && this.rnd() < 0.05) {
        const v = p.metas.find(m => m.tipo === 'vengarse' && m.a === q);
        if (v) { this.vengar(p, q, v); return true; }
        const mot = this.motivo(p, q);
        if (this.rel(p, q).pelea === mot && this.rnd() < 0.6) {
          if (p.val > 0.4) { this.partir(p, g, mot, '{0} se va de la casa. No puede seguir viviendo con {1}', q); return true; }
          continue;
        }
        this.rel(p, q).pelea = mot;
        const e = this.hecho('pelea', [p, q], this.uno(['{0} y {1} terminan a los gritos por un plato de comida', '{0} le echa en cara a {1} todo lo que venía callando', '{0} y {1} se van a las manos y los tienen que separar']), { sub: '{0} y {1} se habían peleado', peso: 2, causas: [mot], nexo: 'rencor' });
        this.siente(q, p, -0.2, e); return true;
      }
      // Liderazgo
      if (L && en.length > 4 && g.muertes >= 2 && L.b === g.base) {
        const r = ad.filter(p => p !== L && this.puntaje(p) > this.puntaje(L) - 0.12 && this.af(p, L) < 0.35).sort((a, b) => this.puntaje(b) - this.puntaje(a))[0];
        if (r && this.rnd() < 0.08) {
          let si = 0, no = 0; for (const p of en) if (p.edad > 13) { const v = this.af(p, r) - this.af(p, L) + (this.puntaje(r) - this.puntaje(L)) + (this.rnd() - 0.4) * 0.5; if (p === r || (p !== L && v > 0)) si++; else no++; }
          g.muertes = 0;
          const gana = si > no, e = this.hecho('voto', [r, L], gana ? `{0} dice en voz alta lo que varios pensaban: que {1} los está llevando a la muerte. Votan. Gana {0}, ${si} a ${no}` : `{0} pide que {1} deje de decidir por todos. Votan. Pierde, ${no} a ${si}`, { sub: gana ? '{0} le había sacado el mando a {1}' : '{0} había querido sacarle el mando a {1}', peso: 4, causas: [g.irrup], nexo: 'origen' });
          this.siente(L, r, -0.45, e); if (gana) g.lider = r;
          const pierde = gana ? L : r;
          if (this.rnd() < 0.35 && pierde.val > 0.45) this.partir(pierde, g, e, '{0} no acepta el resultado y se va', gana ? r : L);
          return true;
        }
      }
      // Lo que une
      const p = this.uno(en), q = this.uno(en);
      if (p !== q && p.edad > 12 && q.edad > 12) {
        const a = this.af(p, q), r = this.rel(p, q), b = this.af(q, p);
        this.siente(p, q, 0.035 * (0.5 + q.emp)); this.siente(q, p, 0.035 * (0.5 + p.emp));
        if (p.duelo > 0.6 && q.emp > 0.55 && this.noche() && this.rnd() < 0.25 && !r.consuelo) {
          r.consuelo = true; const m = this.personas.filter(x => p.sabe.has(x.id) && this.af(p, x) > 0.35).pop();
          if (m) { const e = this.hecho('consuela', [q, p, m], `{1} no puede dormir. {0} se sienta al lado y ${this.o(p, 'la', 'lo')} deja hablar de {2}`, { sub: '{0} había acompañado a {1} en el duelo', peso: 2, causas: [m.evFin], nexo: 'origen' }); this.siente(p, q, 0.4, e); return true; }
        }
        const libre = x => !this.fam(x).some(y => x.rel.get(y.id).tipo === 'pareja' && y.estado === 'sano');
        if (this.t > 1.3 * D && a > 0.5 && b > 0.5 && !(r.tipo in INVERSO) && !p.mord && !q.mord && p.edad > 19 && q.edad > 19 && Math.abs(p.edad - q.edad) < 13 && (p.gen !== q.gen || this.rnd() < 0.08) && libre(p) && libre(q) && this.rnd() < 0.3) {
          const e = this.hecho('amor', [p, q], this.uno(['{0} y {1} hacen guardia juntos. A la madrugada se están besando', 'En medio de todo esto, {0} y {1} se enamoran']), { sub: '{0} y {1} se habían enamorado', peso: 4, causas: [r.bueno], nexo: 'gratitud' });
          this.lazo(p, q, 'pareja', 0.9); this.rel(p, q).bueno = this.rel(q, p).bueno = e; return true;
        }
      }
      if (this.rnd() < 0.012) {
        const c = en.find(x => x.culpa > 0.65 && x.edad > 16 && !x.redime);
        if (c) { const mot = c.evs.map(i => this.ev[i]).filter(x => ['abandona', 'rechaza', 'mata', 'expulsa', 'roba', 'calla'].includes(x.tipo) && x.quien[0] === c.id).pop(); if (mot) { c.redime = this.hecho('culpa', [c, this.personas[mot.quien[1]]], '{0} no duerme. Se ofrece para todas las guardias y todas las salidas', { sub: '{0} quería pagar lo que había hecho', peso: 3, causas: [mot.id], nexo: 'origen' }); c.val = lim(c.val + 0.2); c.emp = lim(c.emp + 0.15); return true; } }
      }
      return false;
    }
    partir(p, g, ev, texto, q) {
      const siguen = g.m.filter(x => x !== p && x !== q && x.b === p.b && ((x.edad < 14 && this.fam(p).includes(x) && p.rel.get(x.id).tipo === 'hijo' && !this.fam(x).includes(q)) || (x.edad > 15 && this.af(x, p) > 0.55 && this.af(x, p) > this.af(x, q) + 0.1))).slice(0, 4);
      this.hecho('parte', [p, q, ...siguen.slice(0, 1)], texto + (siguen.length ? `. ${siguen.length > 1 ? 'Otras ' + siguen.length + ' personas se van también' : '{2} se va también'}` : ''), { sub: '{0} se había ido de la casa', peso: 3, causas: [ev], nexo: 'rencor' });
      for (const x of [p, ...siguen]) (x.no = x.no || []).push(g.id);
      const n = this.nuevoGrupo([p, ...siguen], -1), st = this.stock[g.base], c = Math.floor(st.comida * n.m.length / (g.m.length + n.m.length));
      if (st) { st.comida -= c; p.comida += c; }
      if (g.lider === p || !g.m.includes(g.lider)) this.elegirLider(g);
      this.buscarTecho(n);
    }
  }

  const api = { Historia, ARMAS };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Historias = api;
})(typeof self !== 'undefined' ? self : this);
