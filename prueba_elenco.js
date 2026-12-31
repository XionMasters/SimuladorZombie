/* node prueba_elenco.js: el elenco de tres personas y sus relevos.
   Variables: SEMILLAS=1,2  DIAS=5  LEER=1 (muestra los relevos) */
'use strict';
const assert = require('assert');
const { ciudadInventada } = require('./mapa.js'), { Historia } = require('./historias.js'), { Elenco, director, porFicha, ritmo, RITMO } = require('./elenco.js');
const v = process.env, mapa = ciudadInventada(500);
// Lo mismo que viaja al cálculo en segundo plano: el mapa sin sus funciones.
const copia = structuredClone(Object.fromEntries(Object.entries(mapa).filter(([, x]) => typeof x !== 'function')));

function jugar(op, armar, cada) {
  const s = new Historia(mapa, op), e = armar(s), cuentan = new Set(), gente = new Set(); let visto = s.ev.length, relevos = 0, n = 0;
  while (!s.fin) {
    s.paso();
    for (; visto < s.ev.length; visto++) { const h = s.ev[visto]; if (h.peso >= 4 && h.quien.slice(0, 2).some(i => e.gente.some(p => p.id === i))) cuentan.add(h.id); }
    if (++n % 5) continue;
    for (const c of e.avanzar()) if (c.tipo === 'sigue') { relevos++; assert(c.a.estado === 'sano' && c.a !== c.de, 'el relevo tiene que estar con vida'); if (v.LEER) console.log('  ', s.reloj(), c.de.nombre, '->', c.a.nombre, c.a.apellido, c.lazo || (c.cerca ? '' : '(nadie cerca)')); }
    e.gente.forEach(p => gente.add(p.id));
    assert.strictEqual(new Set(e.gente).size, e.gente.length, 'nadie ocupa dos puestos');
    if (cada) cada(s, e, n);
  }
  return { s, e, fuertes: cuentan.size, gente: gente.size, relevos };
}
let mezcla = 0, ficha = 0;
for (const semilla of (v.SEMILLAS || '1,2').split(',').map(Number)) {
  const op = { semilla, poblacion: 300, dias: +v.DIAS || 5, presion: 1 };
  const antes = new Historia(copia, op); while (!antes.fin) antes.paso();
  const ids = director(antes); assert(ids.length >= 2, 'el director tiene que proponer gente');
  const a = jugar(op, s => { const e = new Elenco(s); assert.strictEqual(e.gente.length, 1); e.completar(ids); assert.strictEqual(e.gente.length, 3); assert.strictEqual(new Set(e.gente.map(p => p.casa)).size, 3); return e; });
  const b = jugar(op, s => { const e = new Elenco(s); e.completar([]); assert.strictEqual(e.gente.length, 3); return e; });
  assert.deepStrictEqual(a.s.ev, antes.ev, 'la copia en segundo plano tiene que contar la misma historia'); assert.deepStrictEqual(b.s.ev, antes.ev, 'el elenco no puede cambiar la historia');
  mezcla += a.fuertes / a.gente; ficha += b.fuertes / b.gente; // escenas por persona: menos caras y más historia de cada una
  console.log(`semilla ${semilla}: con director ${a.fuertes} hechos fuertes, ${a.gente} personas, ${a.relevos} relevos. Solo por ficha ${b.fuertes}, ${b.gente} personas, ${b.relevos} relevos`);

  // Una persona tuya, que no estaba en el elenco: cuando cae te toca elegir, y si no elegís decide la historia.
  let elegir = 0, mio = null;
  const c = jugar(op, s => { const e = new Elenco(s); e.completar(ids); const p = s.personas.find(q => q.edad > 17 && antes.personas[q.id].estado !== 'sano' && antes.personas[q.id].fin < 2 * 86400 && s.fam(q).length > 1 && !e.tiene(q)); mio = e.adoptar(p); assert(mio.p === p && mio.mia && e.gente.length === 3); return e; },
    (s, e) => { assert.strictEqual(e.puestos.filter(q => q.mia).length, 1, 'hay una sola persona tuya'); if (mio.opciones && mio.opciones.length > 1 && !elegir) { elegir++; const o = mio.opciones[1]; e.cambiar(mio, o); assert(mio.p === o && mio.mia); } });
  assert(mio.antes.length, 'el puesto tuyo también pasa'); assert.deepStrictEqual(c.s.ev, antes.ev);
}
assert(mezcla > ficha, 'el director tiene que dar más escenas por persona que la ficha');
{ // con IA, esas personas son el elenco
  const s = new Historia(mapa, { semilla: 1, poblacion: 100, ia: [{ gen: 'f' }, { gen: 'm' }, { gen: 'f' }, { gen: 'm' }], preguntas: 1 }), e = new Elenco(s);
  assert.strictEqual(e.gente.length, 4); assert(e.gente.every(p => p.ia) && !e.faltan);
  const t = new Historia(mapa, { semilla: 1, poblacion: 100, ia: [{ gen: 'f' }], preguntas: 1 }), f = new Elenco(t); assert.strictEqual(f.gente.length, 3); assert(f.gente[0].ia && !f.faltan);
  assert(porFicha(t, 3).every(p => p.edad > 17));
}
{ // la velocidad baja cuando hay peligro cerca y no mira a quien no está en el elenco
  const s = new Historia(mapa, { semilla: 1, poblacion: 100 }), p = s.personas.find(q => q.edad > 20 && q.b >= 0), v = () => ritmo(s, [p]).v;
  s.zombis = []; assert.strictEqual(v(), RITMO.calma);
  const z = { vivo: true, b: -1, x: p.x, y: p.y, asedio: p.b }; s.zombis = [z]; assert.strictEqual(v(), RITMO.tenso); assert.strictEqual(ritmo(s, []).v, RITMO.calma);
  z.asedio = -1; s.salir(p); assert.strictEqual(v(), RITMO.peligro); z.x += 500; assert.strictEqual(v(), RITMO.calle);
}
console.log('\nTodo bien.');
