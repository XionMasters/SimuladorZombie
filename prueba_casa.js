/* node prueba_casa.js [mapa.json lat lon radio]
   Variables: SEMILLAS=1,2  DIAS=3 */
'use strict';
const fs = require('fs'), assert = require('assert');
const { construirMapa, ciudadInventada, adentro } = require('./mapa.js'), { Historia } = require('./historias.js'), C = require('./casa.js');
const [f, lat, lon, r] = process.argv.slice(2), v = process.env;
const mapa = f ? construirMapa(JSON.parse(fs.readFileSync(f, 'utf8')), +lat, +lon, +r) : ciudadInventada(500);

let fuera = 0;
mapa.edificios.forEach((e, b) => {
  const q = C.plano(mapa, b), d = q.puerta;
  assert([d.x, d.y, d.nx, d.ny, q.lado].every(Number.isFinite), 'puerta inválida');
  for (const n of [1, 40]) { const l = C.lugares(mapa, b, n); assert(l.length >= n, 'faltan lugares'); assert.strictEqual(new Set(l.map(String)).size, l.length, 'lugares repetidos'); if (!l.every(a => adentro(e.p, a[0], a[1]))) fuera++; }
});
assert(fuera <= mapa.edificios.length * 0.01, `lugares fuera de la casa: ${fuera}`);
for (const semilla of (v.SEMILLAS || '1,2').split(',').map(Number)) {
  const op = { semilla, poblacion: 300, dias: +v.DIAS || 3 }, s = new Historia(mapa, op), limpia = new Historia(mapa, op), poses = {}, notas = {};
  let n = 0, casas = 0, asedios = 0;
  while (!s.fin) {
    s.paso(); limpia.paso();
    if (++n % 450) continue;
    s.ocup.forEach((o, b) => {
      if (!o.size) return;
      const a = C.escena(s, b), t = JSON.stringify(a.gente.map(q => [q.p.id, q.x, q.y, q.pose, q.nota])); casas++;
      assert.strictEqual(a.gente.length, o.size, 'falta o sobra gente'); assert(a.gente.every(q => o.has(q.p)));
      assert.strictEqual(new Set(a.gente.map(q => q.p)).size, o.size); assert.strictEqual(new Set(a.gente.map(q => q.x + ',' + q.y)).size, o.size, 'dos personas en el mismo lugar');
      assert.strictEqual(t, JSON.stringify(C.escena(s, b).gente.map(q => [q.p.id, q.x, q.y, q.pose, q.nota])), 'la escena tiene que ser estable');
      for (const q of a.gente) { poses[q.pose] = (poses[q.pose] || 0) + 1; if (q.nota) notas[q.nota.replace(/^con [A-ZÁÉÍÓÚÑ].*/, 'con bebé')] = 1; assert(!/undefined|null/.test(q.nota)); assert.strictEqual(q.pose === 'zombi', q.p.estado !== 'sano'); }
      if (a.golpean.length) { asedios++; assert(!a.gente.some(q => q.pose === 'duerme' && q.p.salud >= 0.45), 'nadie duerme durante un asedio'); }
      assert(s.stock[b].comida > 0 ? a.cajas.length : !a.cajas.length);
    });
  }
  while (!limpia.fin) limpia.paso();
  assert.strictEqual(JSON.stringify(s.ev.map(e => [e.t, e.texto, e.quien])), JSON.stringify(limpia.ev.map(e => [e.t, e.texto, e.quien])), 'mirar adentro no puede cambiar la historia');
  console.log(`Semilla ${semilla}: ${casas} casas vistas, ${asedios} en asedio.`, JSON.stringify(poses), Object.keys(notas).join(', '));
}
console.log('Todo bien.');
