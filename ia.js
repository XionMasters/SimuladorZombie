/* Le explica a la IA quién es el personaje, qué sabe y qué puede hacer.
   Solo cuenta lo que esa persona sabe: no le revela secretos ajenos. */
(function (raiz) {
  'use strict';
  const R = typeof module !== 'undefined' ? require('./relatos.js') : raiz.Relatos;
  const SISTEMA = `Interpretás a una persona común en una novela sobre un brote zombi en un barrio argentino. En cada consulta te cuento quién sos, qué viviste y qué está pasando, y elegís una de las opciones.

Decidí como decidiría esa persona, con su carácter, sus afectos, sus rencores y su miedo. No busques quedar bien ni ganar: una persona egoísta es egoísta, y alguien con miedo se equivoca. Usá solo lo que te cuento; no inventes hechos, lugares ni objetos.

Escribí en español rioplatense, sencillo y sin adornos.
- "pienso": una o dos frases cortas en primera persona, con el motivo concreto de la decisión.
- "digo": lo que decís en voz alta en ese momento, con menos de 20 palabras y sin comillas. Dejalo vacío si te quedás en silencio.`;
  // Hechos que solo conoce quien los hace.
  const CALLADOS = new Set(['oculta', 'acapara', 'rumor', 'siguerumor', 'planea', 'acecha', 'amante', 'calla', 'niega', 'piadosa', 'culpa', 'busca']);
  const sabe = (p, e) => {
    const k = e.quien.indexOf(p.id);
    if (k === 0) return true;
    if (e.tipo === 'pasado') return !/Nunca lo confesó/.test(e.texto) && !(k > 1 && /a escondidas/.test(e.texto));
    return !CALLADOS.has(e.tipo);
  };
  const NIVEL = [['val', 'te cuesta enfrentar el peligro', 'tenés mucho valor'], ['emp', 'pensás primero en vos', 'te duele lo que les pasa a los demás'], ['soc', 'preferís estar por tu cuenta', 'necesitás a la gente'], ['pru', 'actuás sin pensar', 'medís cada paso'], ['conf', 'desconfiás de todos', 'confiás con facilidad']];
  const lazo = a => a > 0.7 ? 'darías todo por esta persona' : a > 0.35 ? 'te importa' : a > 0.1 ? 'te cae bien' : a > -0.15 ? 'te da igual' : a > -0.5 ? 'le guardás rencor' : 'no la querés ni ver';
  const lista = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1];

  function armar(sim, c) {
    const p = c.p, l = [], evs = p.evs.map(i => sim.ev[i]).filter(e => sabe(p, e)), frase = e => R.frase(sim, e);
    l.push(`QUIÉN SOS\n${p.nombre} ${p.apellido}, ${p.edad} años, ${sim.oficio(p)}.`);
    if (p.ia.desc) l.push(p.ia.desc);
    const car = NIVEL.filter(([k]) => Math.abs(p[k] - 0.5) > 0.15).map(([k, bajo, alto]) => p[k] < 0.5 ? bajo : alto);
    if (car.length) l.push(`Tu carácter: ${lista(car)}.`);
    const fam = sim.fam(p); // lo que les pasó solo se dice si se enteró
    if (fam.length) l.push(`Tu familia: ${lista(fam.map(q => `${sim.parentesco(p, q).replace(/^su/, 'tu')} ${q.nombre}${p.sabe.has(q.id) ? ' (murió)' : ''}`))}.`);
    const antes = evs.filter(e => e.t < 0).slice(0, 5).map(frase);
    if (antes.length) l.push(`Antes del brote: ${antes.join('. ')}.`);
    const ahora = [p.hambre > 0.6 ? 'tenés hambre' : '', p.salud < 0.6 ? 'estás mal de salud' : '', p.miedo > 0.5 ? 'tenés mucho miedo' : '', p.duelo > 0.5 ? 'estás de duelo' : '', p.culpa > 0.5 ? 'cargás con mucha culpa' : '', p.mord ? 'tenés una mordida y vas a transformarte' : ''].filter(Boolean);
    if (ahora.length) l.push(`Ahora ${lista(ahora)}.`);
    const viv = evs.filter(e => e.t >= 0).slice(-8);
    if (viv.length) l.push(`\nLO ÚLTIMO QUE VIVISTE\n${viv.map(e => `- ${sim.reloj(e.t)}: ${frase(e)}.`).join('\n')}`);
    const q = c.otro;
    if (q) {
      const par = sim.parentesco(p, q), m = sim.motivo(p, q), e = m === null ? null : sim.ev[m];
      l.push(`\nLA OTRA PERSONA\n${q.nombre} ${q.apellido}, ${q.edad} años, ${sim.oficio(q)}${par ? `. Es ${par.replace(/^su/, 'tu')}` : ''}. Lo que sentís: ${lazo(sim.af(p, q))}.${e && sabe(p, e) ? ` Lo que más pesa entre ustedes: ${frase(e)}.` : ''}`);
    }
    l.push(`\nQUÉ PASA AHORA (${sim.reloj()})\n${c.texto}`);
    l.push(`\nOPCIONES\n${c.opciones.map(([id, t]) => `- ${id}: ${t}.`).join('\n')}`);
    return { sistema: SISTEMA, mensaje: l.join('\n'), opciones: c.opciones.map(o => o[0]) };
  }
  const api = { armar, sabe };
  if (typeof module !== 'undefined') module.exports = api; else raiz.IA = api;
})(typeof self !== 'undefined' ? self : this);
