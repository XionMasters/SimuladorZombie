/* El elenco: tres personas a quienes seguir. Cuando una cae, la historia pasa a quien tenía más cerca.
   No toca el motor ni usa su azar: la misma partida se cuenta igual con cualquier elenco.
   Este archivo también corre en segundo plano (ver el final): juega la partida por adelantado
   y propone a quienes van a tener más para contar. */
(function (raiz) {
  'use strict';
  const H = 3600, CALMA = H, ESPERA = 8 * H;
  const sano = p => p.estado === 'sano';
  const fuertes = (sim, p) => p.evs.map(i => sim.ev[i]).filter(e => e.t >= 0 && e.peso >= 4 && e.quien.slice(0, 2).includes(p.id));

  // Sin saber el futuro: gente con secretos, familia y cuentas pendientes.
  function porFicha(sim, cuantos, fuera = []) {
    const puntos = p => (p.secreto ? 3 : 0) + (p.embarazo ? 3 : 0) + (p.perro ? 1 : 0) + sim.fam(p).length * 0.7 + sim.fam(p).filter(q => q.edad < 13).length + [...p.rel.values()].filter(r => r.malo !== null).length * 0.5;
    const l = [];
    for (const [p] of sim.personas.filter(p => sano(p) && p.edad > 17 && !fuera.includes(p)).map(p => [p, puntos(p)]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id)) {
      if (l.length >= cuantos) break;
      if (![...fuera, ...l].some(q => q && q.casa === p.casa)) l.push(p);
    }
    return l;
  }
  // Con la partida ya jugada: quienes viven más escenas fuertes, de casas distintas y sin repetir escenas.
  function director(sim, cuantos = 8) {
    const l = [], usados = new Set(), casas = new Set(), cand = sim.personas.filter(p => p.edad > 13).map(p => [p, fuertes(sim, p)]).filter(q => q[1].length > 1);
    while (l.length < cuantos) {
      let mejor = null, max = 0;
      for (const [p, evs] of cand) {
        if (casas.has(p.casa)) continue;
        const dias = new Set(evs.map(e => sim.dia(e.t))).size, v = evs.filter(e => !usados.has(e.id)).reduce((s, e) => s + e.peso - 3, 0) + dias * 1.5;
        if (v > max) { max = v; mejor = [p, evs]; }
      }
      if (!mejor) break;
      l.push(mejor[0].id); casas.add(mejor[0].casa); mejor[1].forEach(e => usados.add(e.id));
    }
    return l;
  }
  // Quién sigue: estuvo en el final, quería a esa persona o compartió escenas con ella.
  function herederos(sim, p, fuera) {
    const ultima = sim.ev[p.evFin] ? sim.ev[p.evFin].quien : [], juntos = {};
    for (const i of p.evs) if (sim.ev[i].t >= 0) for (const q of sim.ev[i].quien) juntos[q] = (juntos[q] || 0) + 1;
    return sim.personas.filter(q => sano(q) && q.edad > 13 && !fuera.includes(q)).map(q => [q, (ultima.includes(q.id) ? 1 : 0) + sim.af(q, p) + Math.min(5, juntos[q.id] || 0) * 0.2])
      .filter(q => q[1] > 0.3).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id).map(q => q[0]);
  }

  // Cada puesto: quién lo ocupa, de dónde salió, si es tuyo y quiénes lo ocuparon antes.
  const puesto = (p, origen) => ({ p, origen, mia: false, antes: [], opciones: null, limite: 0 });
  class Elenco {
    // Arranca una persona por ficha; las otras dos llegan con "completar". Los personajes con IA van primero.
    constructor(sim, cuantos = 3) {
      this.sim = sim;
      const ia = sim.personas.filter(p => p.ia), n = Math.max(cuantos, ia.length);
      this.puestos = ia.map(p => puesto(p, 'ia'));
      // Quien encabeza la lista casi siempre tiene un amor secreto: se varía con el número de historia.
      const l = porFicha(sim, ia.length ? n - ia.length : 12, ia);
      for (const p of ia.length ? l : l.slice(sim.op.semilla % l.length).slice(0, 1)) this.puestos.push(puesto(p, 'ficha'));
      while (this.puestos.length < n) this.puestos.push(puesto(null, 'director'));
    }
    get gente() { return this.puestos.map(q => q.p).filter(Boolean); }
    get faltan() { return this.puestos.some(q => !q.p); }
    tiene(p) { return this.puestos.some(q => q.p === p); }
    // Ocupa los puestos libres con quienes propuso el director; si no alcanzan, por ficha.
    completar(ids = []) {
      const nuevas = [];
      for (const q of this.puestos) {
        if (q.p) continue;
        const casas = this.gente.map(x => x.casa), vale = i => { const p = this.sim.personas[i]; return p && sano(p) && !this.tiene(p) && !casas.includes(p.casa); };
        const i = ids.find(vale); q.p = i !== undefined ? this.sim.personas[i] : porFicha(this.sim, 1, this.gente)[0] || null;
        if (q.p) nuevas.push(q.p); else q.vacio = true;
      }
      this.puestos = this.puestos.filter(q => !q.vacio);
      return nuevas;
    }
    // Quedarse con alguien: hay una sola persona tuya. Si no estaba en el elenco, toma el lugar de la anterior o de quien entró por ficha.
    adoptar(p) {
      if (!sano(p)) return null;
      const mia = this.puestos.find(q => q.mia), ya = this.puestos.find(q => q.p === p);
      for (const q of this.puestos) q.mia = false;
      if (ya) { ya.mia = true; return ya; }
      const q = mia || this.puestos.find(x => x.p && !sano(x.p)) || this.puestos.find(x => x.p && x.origen === 'ficha') || this.puestos[0];
      this.cambiar(q, p); q.mia = true; return q;
    }
    cambiar(q, p) { if (q.p) q.antes.push(q.p); q.p = p; q.opciones = null; }
    // Se llama seguido. Devuelve qué cambió: a quién pasó la historia, o que te toca elegir.
    avanzar() {
      const s = this.sim, res = [];
      for (const q of this.puestos) {
        if (!q.p || sano(q.p) || s.fin || s.t < q.p.fin + CALMA) continue; // una hora de calma: a veces caen varias personas seguidas
        if (q.mia) {
          if (!q.opciones) { q.opciones = herederos(s, q.p, this.gente).slice(0, 2); q.limite = s.t + ESPERA; if (q.opciones.length > 1) res.push({ tipo: 'elegir', q }); }
          q.opciones = q.opciones.filter(x => sano(x) && !this.tiene(x));
          if (q.opciones.length > 1 && s.t < q.limite) continue;
        }
        const de = q.p, a = (q.opciones && q.opciones[0]) || herederos(s, de, this.gente)[0], p = a || porFicha(s, 1, this.gente)[0];
        if (!p) continue;
        this.cambiar(q, p); res.push({ tipo: 'sigue', q, de, a: p, lazo: a ? s.parentesco(de, p) : null, cerca: !!a });
      }
      return res;
    }
  }

  // La velocidad automática: rápido cuando el elenco está a salvo, lento cuando algo se le viene encima.
  const RITMO = { calma: 2400, calle: 900, tenso: 300, peligro: 120 };
  function ritmo(sim, gente) {
    const cerca = (p, q, m) => Math.hypot(p.x - q.x, p.y - q.y) < m; let r = 'calma';
    const sube = x => { if (RITMO[x] < RITMO[r]) r = x; };
    for (const p of gente) {
      if (!sano(p)) continue;
      if (p.b < 0) {
        sube('calle');
        if (sim.zombis.some(z => z.vivo && z.b < 0 && cerca(p, z, 45))) sube('peligro');
        const pl = p.plan; if (pl && pl.a && (pl.tipo === 'vengarse' || pl.tipo === 'encontrar') && sano(pl.a) && cerca(p, pl.a, 90)) sube('tenso');
      } else if (sim.zombis.some(z => z.vivo && z.b < 0 && z.asedio === p.b)) sube('tenso');
      if (p.mord && p.mord.fin - sim.t < 900) sube('tenso');
      for (const q of sim.personas) if (sano(q) && q.b < 0 && q.plan && q.plan.a === p && q.plan.tipo === 'vengarse' && cerca(p, q, 90)) sube('tenso');
    }
    return { nombre: r, v: RITMO[r] };
  }

  const api = { Elenco, porFicha, director, herederos, ritmo, RITMO };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Elencos = api;

  // En segundo plano: recibe el mapa y los ajustes, juega la partida entera y devuelve candidatos.
  if (typeof WorkerGlobalScope !== 'undefined' && raiz instanceof WorkerGlobalScope) {
    raiz.importScripts('historias.js');
    raiz.onmessage = ev => {
      const s = new raiz.Historias.Historia(ev.data.mapa, ev.data.op); while (!s.fin) s.paso();
      raiz.postMessage(director(s));
    };
  }
})(typeof self !== 'undefined' ? self : this);
