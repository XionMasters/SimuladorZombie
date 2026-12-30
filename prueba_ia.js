/* node prueba_ia.js: juega partidas con personajes de IA simulados (no usa internet ni gasta nada).
   Variables: SEMILLAS=1,2  LEER=1 (muestra decisiones y una consulta) */
'use strict';
const assert = require('assert');
const { ciudadInventada } = require('./mapa.js'), { Historia } = require('./historias.js'), R = require('./relatos.js'), IA = require('./ia.js');
const mapa = ciudadInventada(500), v = process.env, tipos = {};
// Cada modo responde distinto: la primera opción, la última, al azar, algo inválido o nada.
const MODOS = {
  primera: c => ({ opcion: c.opciones[0][0], pienso: 'Es lo que hay que hacer', digo: '“{0} No me obligues”.' }),
  ultima: c => ({ opcion: c.opciones[c.opciones.length - 1][0], pienso: 'No puedo', digo: 'Perdoname' }),
  mezcla: (c, n) => ({ opcion: c.opciones[n * 7 % c.opciones.length][0], pienso: 'Veremos', digo: n % 2 ? '' : 'Rápido, no hagas ruido' }),
  invalida: () => ({ opcion: 'volar', pienso: 'x', digo: 'Nunca se tiene que leer esto' }),
  nada: () => null,
};
function correr(semilla, modo, ia = [{ gen: 'f', nombre: 'Zoe{1}', desc: 'No confía en nadie.' }, { gen: 'm' }, { gen: 'f' }, { gen: 'm' }, { gen: 'f' }], preguntas = 60) {
  const s = new Historia(mapa, { semilla, poblacion: 300, dias: 5, ia, preguntas });
  let n = 0, pasos = 0;
  while (!s.fin) {
    s.paso(); assert(++pasos < 1e6, 'no termina');
    while (s.consultas.length) {
      const c = s.consultas[0], t = s.t, m = IA.armar(s, c);
      s.paso(); assert.strictEqual(s.t, t, 'el tiempo tiene que frenar mientras la IA piensa');
      assert(!/undefined|NaN|null|[{}]/.test(m.mensaje), 'consulta rota: ' + m.mensaje);
      assert(c.p.estado !== 'sano' || c.opciones.length > 1);
      if (v.LEER && n === 3) console.log(m.mensaje + '\n');
      tipos[c.tipo] = (tipos[c.tipo] || 0) + 1;
      s.responder(MODOS[modo](c, n++));
      for (const p of s.personas) assert.strictEqual(p.grupo.m.includes(p), p.estado === 'sano', 'grupo inconsistente');
    }
  }
  for (const e of s.ev) for (const c of e.causas) assert(c < e.id);
  const textos = [...R.arcos(s, 40).map(a => R.aTexto(R.relato(s, a))), ...s.personas.map(p => R.aTexto(R.biografia(s, p)))];
  for (const t of textos) assert(!/undefined|NaN|null|\{|Nunca se tiene/.test(t), 'texto roto: ' + t);
  assert(n <= preguntas, 'se pasó del máximo de consultas');
  return { s, n };
}
// Cada decisión, forzada con cada opción: algunas casi no aparecen en una partida.
for (const op of ['perdonar', 'atacar', 'confesar', 'callar', 'rechazar', 'compartir', 'negar', 'salir', 'soltar', null]) {
  const s = new Historia(mapa, { semilla: 9, poblacion: 100, ia: [{ gen: 'f' }], preguntas: 9 }), a = s.personas.find(p => p.ia), b = s.personas.find(p => p.edad > 20 && p.grupo !== a.grupo);
  const juntar = () => { for (const p of [a, b]) { if (p.b >= 0) s.salir(p); p.plan = null; } b.x = a.x; b.y = a.y; };
  const responder = tipo => { assert.strictEqual(s.consultas[0].tipo, tipo); const n = s.ev.length; assert(IA.armar(s, s.consultas[0]).mensaje.length > 100); s.responder(op && { opcion: op, pienso: 'Sí', digo: 'Mirame a los ojos' }); return s.ev.slice(n); };
  const m = { tipo: 'vengarse', a: b, ev: null, veces: 0 };
  juntar();
  if (['perdonar', 'atacar', null].includes(op)) { a.metas = [m]; s.vengar(a, b, m); const e = responder('venganza')[0]; if (op) { assert.strictEqual(e.tipo === 'perdona', op === 'perdonar'); assert(e.dicho); } }
  if (['confesar', 'callar'].includes(op)) {
    a.secreto = { tipo: 'accidente', de: b, con: b, ev: s.hecho('pasado', [a, b], '{0} manejaba el auto. Nunca lo confesó', { t: -1 }) }; b.ia = { desc: '', log: [] };
    assert(!IA.sabe(b, s.ev[s.ev.length - 1]), 'la víctima no lo sabe'); s.confesar(a, b, null); responder('confesar');
    if (op === 'callar') { assert(a.secreto && !s.consultas.length); s.confesar(a, b, null); assert(!s.consultas.length, 'no insiste enseguida'); }
    else { s.responder({ opcion: 'rechazar', pienso: 'No', digo: 'Andate' }); const e = s.ev.filter(q => q.tipo === 'confiesa').pop(); assert(/Mirame.*Andate/.test(e.dicho)); assert(!a.secreto); }
  }
  if (op === 'compartir' || op === 'negar') { b.hambre = 0.9; b.emp = 1; b.comida = 0; a.comida = 5; a.metas = []; s.cruzarse(a, b); const e = responder('compartir')[0]; assert.strictEqual(e.tipo, op === 'compartir' ? 'comparte' : 'niega'); }
  if (op === 'salir' || op === 'soltar') { s.entrar(a, a.casa); s.entrar(b, b.casa); a.metas = [m]; s.t = 86400; a.val = 1; for (let k = 0; k < 200 && !s.consultas.length; k++) { a.acecho = undefined; s.salirPor(a, m, a.grupo); } responder('acecho'); assert.strictEqual(!!a.plan, op === 'salir'); assert.strictEqual(a.metas.length, op === 'salir' ? 1 : 0); }
}
const semillas = (v.SEMILLAS || '1,2').split(',').map(Number);
for (const x of semillas) {
  for (const modo in MODOS) {
    const { s, n } = correr(x, modo), d = s.ev.filter(e => e.dicho);
    console.log(`semilla ${x}, ${modo}: ${n} decisiones, ${d.length} con palabras propias, ${s.vivos().length} sobrevivientes`);
    if (modo === 'invalida' || modo === 'nada') assert.strictEqual(d.length, 0);
    if (v.LEER) for (const e of d.slice(0, 6)) console.log('   ' + R.frase(s, e));
  }
  assert(correr(x, 'primera', undefined, 3).n <= 3);
  const sin = correr(x, 'nada', []).s.ev, base = new Historia(mapa, { semilla: x, poblacion: 300, dias: 5 });
  while (!base.fin) base.paso();
  assert.deepStrictEqual(sin, base.ev, 'sin personajes de IA la historia tiene que ser la misma');
}
console.log(tipos); console.log('\nTodo bien.');
