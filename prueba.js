/* Prueba del motor sin pantalla.
   node prueba.js                      ciudad inventada
   node prueba.js mapa.json lat lon r  mapa descargado */
'use strict';
const fs = require('fs'), assert = require('assert');
const { construirMapa, ciudadInventada } = require('./mapa.js');
const { Simulacion, E } = require('./motor.js');

const [archivo, lat, lon, radio] = process.argv.slice(2);
const mapa = archivo ? construirMapa(JSON.parse(fs.readFileSync(archivo, 'utf8')), +lat, +lon, +radio) : ciudadInventada(700);
console.log(`mapa: ${mapa.n} esquinas, ${mapa.edificios.length} edificios (${mapa.estimados} estimados), ${mapa.salidas.length} salidas, sugerida ${mapa.sugerida}`);

// Desde cualquier esquina se tiene que poder llegar a cualquier otra.
{
  const s = new Simulacion(mapa, { poblacion: 50 });
  for (let d = 0; d < mapa.n; d += 7) { s.presupuesto = 1; assert(s.ruta(d).every(x => x !== -1), 'hay esquinas inalcanzables'); }
}
function correr(op, horas, intervenir) {
  const s = new Simulacion(mapa, op), t0 = Date.now();
  if (intervenir) intervenir(s);
  while (!s.fin && s.t < horas * 3600) {
    s.paso();
    if (s.t % 600 === 0) revisar(s);
  }
  s.medir(); revisar(s);
  console.log(JSON.stringify(op), '\n ', s.reloj(), s.fin ? s.fin.cual : 'sigue', 'sanos/mordidos/zombis/muertos/evacuados', s.cuenta.join('/'),
    `${((Date.now() - t0) / s.t).toFixed(2)} ms/paso`, JSON.stringify(s.social));
  return s;
}
function revisar(s) {
  assert.strictEqual(s.cuenta.reduce((a, b) => a + b), s.N, 'la población no cierra');
  let adentro = 0;
  s.ocup.forEach((l, b) => { adentro += l.length; for (const i of l) assert.strictEqual(s.dentro[i], b); });
  let n = 0;
  for (let i = 0; i < s.N; i++) {
    if (s.dentro[i] >= 0) n++;
    assert(Number.isFinite(s.x[i]) && Number.isFinite(s.y[i]), 'posición inválida');
    assert(s.estado[i] < E.MUERTO || s.dentro[i] < 0, 'un muerto ocupa un edificio');
  }
  assert.strictEqual(n, adentro, 'ocupantes duplicados');
}

// PARTE=1, 2 o 3 corre solo un tercio, para repartir en paralelo. Sin PARTE corre todo.
const parte = +process.env.PARTE || 0, toca = n => !parte || parte === n;
const base = { poblacion: 3000, semilla: 1 };
if (toca(1)) {
  const a = correr({ ...base, semilla: 7 }, 2), b = correr({ ...base, semilla: 7 }, 2);
  assert.deepStrictEqual(a.historia, b.historia, 'la misma semilla debe dar el mismo resultado');
  const p = a.protas.slice().sort((x, y) => (a.memoria[y] || []).length - (a.memoria[x] || []).length)[0];
  console.log('Diario de', a.nombre(p), a.edad[p], a.caracter(p));
  for (const m of a.memoria[p] || []) console.log('  ', a.reloj(m.t), m.texto);
}
if (toca(2)) {
  correr(base, 3);
  correr({ ...base, poblacion: 600 }, 3);
  correr({ ...base, velZombi: 0.9 }, 3);
  correr({ ...base, velZombi: 2.8 }, 3);
}
if (toca(3)) {
  correr({ ...base, poblacion: 10000 }, 1);
  const c = correr({ ...base, cerrada: true, hora: 22 }, 3);
  assert.strictEqual(c.cuenta[E.EVACUADO], 0, 'nadie sale de una ciudad cerrada');
  correr(base, 3, s => { s.alertar(); assert(s.agregarRefugio(0, 0)); s.agregarPatrulla(s.origen.x, s.origen.y); s.agregarBarricada(100, 100); });
}
console.log('Todo bien.');
