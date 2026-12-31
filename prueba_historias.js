/* node prueba_historias.js [mapa.json lat lon radio]
   Variables: SEMILLAS=1,2  POB=300  DIAS=5  PRESION=1  LEER=3 (cuántos relatos imprimir) */
'use strict';
const fs = require('fs'), assert = require('assert');
const { construirMapa, ciudadInventada } = require('./mapa.js');
const { Historia } = require('./historias.js'), R = require('./relatos.js');
const [f, lat, lon, r] = process.argv.slice(2), v = process.env;
const mapa = f ? construirMapa(JSON.parse(fs.readFileSync(f, 'utf8')), +lat, +lon, +r) : ciudadInventada(500);

function revisar(s) {
  for (const p of s.personas) {
    const vive = p.estado === 'sano';
    assert(Number.isFinite(p.x) && Number.isFinite(p.salud) && Number.isFinite(p.hambre), 'número inválido');
    assert.strictEqual(p.grupo.m.includes(p), vive, `grupo inconsistente: ${p.nombre} ${p.estado}`);
    if (p.b >= 0) assert(vive && s.ocup[p.b].has(p), 'ocupante perdido');
  }
  for (const st of s.stock) assert(st.comida >= 0 && st.balas >= 0 && st.remedios >= 0, 'recurso negativo');
  for (const g of s.grupos) assert(!g.m.length || !g.lider || g.m.includes(g.lider), 'líder ajeno al grupo');
}
{
  const s = new Historia(mapa, { poblacion: 20 });
  for (let d = 0; d < mapa.n; d += 5) assert(s.ruta(d).every(x => x !== -1), 'hay esquinas inalcanzables');
}
function correr(semilla) {
  const s = new Historia(mapa, { semilla, poblacion: +v.POB || 300, dias: +v.DIAS || 5, presion: +v.PRESION || 1 }), t0 = Date.now();
  let n = 0, previo = null; const albas = [];
  while (!s.fin) {
    s.paso();
    if (s.dia() > albas.length + 1 && s.hora() >= 6 && !s.fin) {
      const a = R.amanecer(s, previo, s.personas.slice(0, 3)), t = [a.titulo, ...a.lineas, ...a.opciones.map(o => o[2])].join(' '); assert(!/undefined|NaN|null|\{/.test(t), 'amanecer roto: ' + t);
      for (let k = 0; k <= a.luces + 3 && a.opciones.length; k++) assert.strictEqual(a.opciones.filter(o => k >= o[0] && k <= o[1]).length, 1, 'cada resultado cae en una sola respuesta');
      if (previo) { const r = R.respuesta(previo, a), [min, max] = previo.opciones[previo.dicho] || []; if (r) assert.strictEqual(/Así fue/.test(r), a.luces >= min && a.luces <= max); }
      a.dicho = a.opciones.length ? albas.length % 3 : null; albas.push(a); previo = a;
    }
    if (++n % 1800 === 0) revisar(s); assert(n < 1e6, 'no termina'); }
  if (s.fin.como !== 'nadie') { assert.strictEqual(albas.length, s.op.dias); assert(previo.ultimo && !previo.opciones.length); }
  if (v.EPILOGO) for (const a of albas) console.log(a.titulo, a.lineas.join(' '), a.opciones.map(o => o[2]).join(' / '));
  assert.strictEqual(s.disparos.length, s.tiros || 0); assert(s.disparos.every(d => d.oyen >= 0 && Number.isFinite(d.x) && d.p));
  assert.strictEqual(s.hordas.length, s.ev.filter(e => /^Una horda/.test(e.texto)).length);
  revisar(s);
  for (const e of s.ev) for (const c of e.causas) assert(c < e.id && s.ev[c], 'una causa debe ser anterior');
  return Object.assign(s, { ms: (Date.now() - t0) / n });
}
let ultimo;
for (const semilla of (v.SEMILLAS || '1').split(',').map(Number)) {
  const s = ultimo = correr(semilla), k = {};
  for (const e of s.ev) if (e.t >= 0) k[e.tipo] = (k[e.tipo] || 0) + 1;
  console.log(`semilla ${semilla}: ${s.fin.texto} vivos por día ${s.historia.filter((_, i) => i % 48 === 0).map(h => h[1] + '/' + h[2] + 'z').join(' ')} ${s.ms.toFixed(3)} ms/paso`);
  console.log(' ', Object.entries(k).sort((a, b) => b[1] - a[1]).map(q => q.join(':')).join(' '));
  for (const a of R.arcos(s, 40)) { const t = R.aTexto(R.relato(s, a)); assert(!/undefined|NaN|null|\{/.test(t), 'texto roto: ' + t.match(/.{30}(undefined|NaN|null|\{).{30}/)); }
  for (const a of R.arcos(s, 40)) {
    const m = a.titulo.match(/^Lo que escondía (.+)$/);
    if (m) assert(a.evs.some(e => e.tipo === 'oculta' && s.personas[e.quien[0]].nombre === m[1]), 'el título culpa a quien no escondió nada: ' + a.titulo);
    assert(a.protas.length, 'relato sin protagonistas');
    for (const i of a.protas) assert(a.evs.some(e => e.quien.some((q, k) => q === i && e.texto.includes(`{${k}}`))), 'protagonista que el relato no nombra');
  }
  for (const e of s.ev) if (e.t >= 0 && e.quien.length) { const m = R.memoria(s, e); assert(m && !/undefined|NaN|null|\{/.test(m), 'memoria rota: ' + m); }
  const dis = {}; for (const e of s.ev) if (e.tipo === 'disputa') dis[e.quien[0]] = (dis[e.quien[0]] || 0) + 1;
  assert(Math.max(0, ...Object.values(dis)) < 6, 'la misma persona se queda con todo una y otra vez');
  const ep = R.epilogo(s), te = R.epilogoTexto(s, ep);
  assert(!/undefined|NaN|null|\{/.test(te), 'epílogo roto: ' + te);
  assert.strictEqual(ep.vivos.length, s.vivos().length); assert(ep.momentos.length && ep.partes.length);
  if (v.EPILOGO) console.log('\n' + te + '\n');
  for (const p of s.personas) { const t = R.aTexto(R.biografia(s, p)); assert(!/undefined|NaN|null|\{/.test(t), 'biografía rota: ' + t); }
}
if (v.IGUAL) assert.deepStrictEqual(correr(ultimo.op.semilla).ev, ultimo.ev, 'la misma semilla debe contar lo mismo');
for (const a of R.arcos(ultimo, +v.LEER || 0)) console.log('\n' + R.aTexto(R.relato(ultimo, a)));
console.log('\nTodo bien.');
