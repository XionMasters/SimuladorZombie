/* El narrador: toma los hechos de historias.js, sigue sus causas hacia atrás
   y arma relatos que se pueden leer. */
(function (raiz) {
  'use strict';
  const NUM = ['primer', 'segundo', 'tercer', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo', 'undécimo'];
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

  // Nombre completo la primera vez; después, solo el de pila si no hay confusión.
  function nombrador(sim, ids) {
    const vistos = new Set(), pila = {};
    for (const i of ids) { const n = sim.personas[i].nombre; pila[n] = (pila[n] || 0) + 1; }
    return i => {
      const p = sim.personas[i];
      if (vistos.has(i) && !(pila[p.nombre] > 1)) return p.nombre;
      vistos.add(i); return `${p.nombre} ${p.apellido}`;
    };
  }
  function poner(texto, quien, nom) {
    return texto.replace(/\{(\d)\}/g, (_, k) => nom(quien[+k])).replace(/\{L(\d+)\}/g, (_, i) => nom(+i)).replace(/ de el /g, ' del ').replace(/ a el /g, ' al ').replace(/ y (?=H?[IÍií])/g, ' e ');
  }
  const frase = (sim, e, nom) => mayus(poner(e.texto, e.quien, nom || nombrador(sim, e.quien))) + (e.dicho ? `. ${e.dicho}` : ''); // "dicho": palabras de un personaje con IA

  function momento(sim, t) {
    const h = sim.hora(t);
    return h < 6 ? 'de madrugada' : h < 12 ? 'a la mañana' : h < 14 ? 'al mediodía' : h < 20 ? 'a la tarde' : 'a la noche';
  }
  const NEXOS = {
    rencor: ['No olvidaba que', 'Le pesaba todavía que', 'Venía de antes:', 'Hay cosas que no se borran:', 'La cuenta estaba abierta:'], pese: ['Y eso que', 'Lo hizo aunque', 'Nadie lo hubiera dicho:'],
    gratitud: ['Tenía presente que', 'Era una forma de devolver algo:', 'No se había olvidado de que', 'Se lo debía:'], origen: ['Todo venía de antes:', 'Había una razón:', 'Hacía tiempo que se veía venir:', 'Para entenderlo hay que volver atrás:', 'No era la primera señal:'],
  };
  // Causas que valen la pena recordarle a quien lee; las obvias se omiten.
  const OBVIAS = new Set(['mordida', 'irrupcion', 'convierte', 'sale', 'busca', 'descubre', 'acompana', 'hambre', 'sinremedio', 'muere', 'despedida', 'oculta', 'acapara']);
  // En estos, el origen ya se entiende solo.
  const CLAROS = new Set(['nace', 'hereda', 'perro', 'llanto']);

  // Convierte una lista de hechos en párrafos, uno por día.
  function contar(sim, evs, nom) {
    const partes = [], dichos = new Set();
    let dia = 0, mom = '', actual = null, anterior = null;
    const usos = {};
    for (const e of evs) {
      if (e.t < 0) continue;
      const d = sim.dia(e.t), m = momento(sim, e.t);
      let tx = frase(sim, e, nom);
      if (d !== dia) { actual = { dia: d, titulo: `El ${NUM[d - 1] || d + '.º'} día`, frases: [] }; partes.push(actual); dia = d; mom = ''; }
      if (m !== mom && !/noche|madrugada|oscurezca/.test(tx)) { tx = `${mayus(m)}, ${!/^[{“]/.test(e.texto) && e.tipo !== 'llanto' ? tx.charAt(0).toLowerCase() + tx.slice(1) : tx}`; }
      mom = m;
      actual.frases.push(tx + (/[.”]$/.test(tx) ? '' : '.'));
      dichos.add(e.id);
      // Recordar la causa solo si es vieja o no se contó recién.
      const c = e.causas.map(i => sim.ev[i]).filter(q => q.sub && !OBVIAS.has(q.tipo) && q !== anterior && (q.t < 0 ? e.t > 86400 : e.t - q.t > 5 * 3600) && q.quien.slice(0, 2).every(i => e.quien.includes(i)))
        .sort((a, b) => b.peso - a.peso)[0];
      if (c && e.nexo && !CLAROS.has(e.tipo) && !dichos.has('c' + c.id) && !(dichos.has(c.id) && e.t - c.t < 86400)) {
        const gente = c.quien.every(i => nomConoce(nom, i, evs));
        if (gente || c.peso > 2) { const l = NEXOS[e.nexo], n = usos[e.nexo] = (usos[e.nexo] || 0) + 1; actual.frases.push(`${l[(n + e.id) % l.length]} ${poner(c.sub, c.quien, nom)}.`); dichos.add('c' + c.id); }
      }
      anterior = e;
    }
    return partes;
  }
  const nomConoce = (nom, i, evs) => evs.some(e => e.quien.includes(i));

  // [rasgo, presente y pasado del extremo bajo, presente y pasado del extremo alto]
  const RASGO = [
    ['val', [['le cuesta enfrentar los problemas', 'Le costaba enfrentar los problemas'], ['prefiere no meterse', 'Prefería no meterse']], [['no le escapa a nada', 'No le escapaba a nada'], ['es de quienes van al frente', 'Era de quienes van al frente']]],
    ['emp', [['piensa primero en sí', 'Pensaba primero en sí'], ['no regala nada', 'No regalaba nada']], [['no puede ver sufrir a nadie', 'No podía ver sufrir a nadie'], ['siempre tiene un plato de más', 'Siempre tenía un plato de más']]],
    ['soc', [['prefiere estar por su cuenta', 'Prefería estar por su cuenta'], ['habla poco', 'Hablaba poco']], [['conoce a todo el mundo', 'Conocía a todo el mundo'], ['saluda a toda la cuadra', 'Saludaba a toda la cuadra']]],
    ['pru', [['actúa sin pensar', 'Actuaba sin pensar'], ['siempre llega tarde', 'Siempre llegaba tarde']], [['tiene un plan para todo', 'Tenía un plan para todo'], ['cierra dos veces la puerta', 'Cerraba dos veces la puerta']]],
    ['conf', [['no confía en nadie', 'No confiaba en nadie'], ['desconfía hasta de los vecinos', 'Desconfiaba hasta de los vecinos']], [['confía en la gente', 'Confiaba en la gente'], ['deja la llave puesta', 'Dejaba la llave puesta']]],
  ];
  const CHICOS = [['pregunta por todo', 'Preguntaba por todo'], ['le tiene miedo a la oscuridad', 'Le tenía miedo a la oscuridad'], ['junta piedras', 'Juntaba piedras'], ['no se queda quieto un minuto', 'No paraba un minuto'], ['habla con las hormigas', 'Hablaba con las hormigas'], ['duerme con la luz prendida', 'Dormía con la luz prendida']];
  function rasgos(p) {
    if (p.edad < 13) return CHICOS[p.id % CHICOS.length];
    const r = RASGO.map(q => [q, p[q[0] + '0'] === undefined ? p[q[0]] : p[q[0] + '0']]).sort((a, b) => Math.abs(b[1] - 0.5) - Math.abs(a[1] - 0.5))[0];
    return (r[1] > 0.5 ? r[0][2] : r[0][1])[p.id % 2];
  }
  const rasgo = p => rasgos(p)[0];
  function lista(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + (/^h?i/i.test(l[l.length - 1]) ? ' e ' : ' y ') + l[l.length - 1]; }
  function presentar(sim, p, nom, ya) {
    const casa = sim.fam(p).filter(q => q.casa === p.casa), n = nom(p.id);
    const con = ya && ya.casa === p.casa ? '' : casa.length ? ` Vivía con ${lista(casa.slice(0, 4).map(q => `${sim.parentesco(p, q)} ${nom(q.id)}`))}.` : ` Vivía ${sim.o(p, 'sola', 'solo')}.`;
    const of = sim.oficio(p), quien = [`${n} tenía ${p.edad} años y era ${of}. ${rasgos(p)[1]}.`, `${n}, ${of}, tenía ${p.edad} años. ${rasgos(p)[1]}.`, `${n} era ${of} y tenía ${p.edad} años. ${rasgos(p)[1]}.`][p.id % 3];
    return quien + con;
  }
  function destino(sim, p, nom) {
    const n = nom ? nom(p.id) : p.nombre;
    if (p.estado === 'zombi') return `${n} todavía camina por ahí, pero ya no es ${sim.o(p, 'ella', 'él')}.`;
    if (p.estado === 'muerto') return `${n} murió el ${NUM[sim.dia(p.fin) - 1] || sim.dia(p.fin) + '.º'} día.`;
    if (sim.fin) return p.bebe ? `${n} subió al camión con ${p.bebe.n} en brazos.` : p.mord ? `${n} llegó al rescate con una mordida.` : p.culpa > 0.75 ? `${n} sobrevivió, y no habla de eso.` : p.perro && p.perro.vivo ? `${n} sobrevivió. ${p.perro.n}, ${p.perro.el}, también.` : [`${n} sobrevivió.`, `${n} llegó al rescate.`, `${n} vivió para contarlo.`][p.id % 3];
    if (p.mord) return p.mord.oculta ? `${n} sigue escondiendo su mordida.` : `A ${n} le quedan pocas horas.`;
    return p.culpa > 0.6 ? `${n} sigue con vida, y no se lo perdona.` : p.duelo > 0.6 ? `${n} sigue con vida, y extraña.` : `${n} sigue con vida.`;
  }

  /* ---------- arcos: historias unidas por sus causas ---------- */
  const TITULO = {
    rechaza: q => `La puerta que ${q[0]} no abrió`, abandona: q => `${q[0]} siguió corriendo`, amor: q => `${q[0]} y ${q[1]}`, engano: q => `Lo que ${q[0]} descubrió`, confiesa: q => `La verdad de ${q[0]}`,
    perdona: q => `El perdón de ${q[0]}`, mata: q => `Lo que ${q[0]} le hizo a ${q[1]}`, terminar: q => `${q[0]} reconoce a ${q[1]}`, despedida: q => `La promesa de ${q[0]}`, sacrificio: q => `${q[0]} se queda en la puerta`,
    sevasolo: q => `La despedida de ${q[0]}`, convierte: (q, oculto) => oculto ? `Lo que escondía ${q[0]}` : `La última noche de ${q[0]}`, voto: q => `${q[0]} contra ${q[1]}`, asalta: q => `El asalto de ${q[0]}`, asaltoFalla: q => `${q[1]} estaba esperando`,
    adopta: q => `${q[0]} y ${q[1]}`, reencuentro: q => `${q[0]} encuentra a ${q[1]}`, hallazgo: q => `${q[0]} llegó tarde`, sevacon: q => `${q[0]} elige a ${q[1]}`, expulsa: q => `${q[1]}, del otro lado de la puerta`, hallaComida: q => `La comida de ${q[1]}`,
    dormido: q => `La guardia de ${q[0]}`, cancion: q => `La canción de ${q[0]}`, entierro: q => `${q[0]} entierra a ${q[1]}`, promesa: q => `Lo que ${q[0]} le pidió a ${q[1]}`, rompe: q => `La falta de ${q[0]}`, regla: q => `Las reglas de ${q[0]}`, perdonaRegla: q => `${q[0]} mira para otro lado`,
    reconcilia: q => `${q[0]} y ${q[1]} hacen las paces`, declara: q => `Lo que ${q[0]} sentía`, piadosa: q => `La mentira de ${q[0]}`, sospecha: q => `La sospecha de ${q[0]}`, elige: q => `${q[0]} tiene que elegir`, rumor: q => `Lo que ${q[0]} le contó a ${q[1]}`, rumorFalso: q => `${q[0]} creyó un rumor`,
    banda: q => `La banda de ${q[0]}`, nace: q => `Un nacimiento en la casa de ${q[0]}`, hereda: q => `${q[0]} se queda con el bebé`, perro: q => `El guardián de ${q[0]}`, parte: q => `${q[0]} se va`, noticia: q => `La noticia que llevó ${q[0]}`,
    muere: q => `Los últimos días de ${q[0]}`, salva: q => `${q[0]} se mete en el medio`, final: q => `La manga de ${q[0]}`, mordida: q => `La herida de ${q[0]}`, abre: q => `${q[0]} abre la puerta`, culpa: q => `Las noches de ${q[0]}`, acecha: q => `${q[0]} busca a ${q[1]}`,
  };
  // Lo que la gente se hace entre sí interesa más que las mordidas.
  const HUMANOS = new Set(['rechaza', 'abandona', 'roba', 'mata', 'engano', 'confiesa', 'asalta', 'perdona', 'amor', 'voto', 'adopta', 'hallaComida', 'sevacon', 'amante', 'acecha', 'deserta', 'culpa', 'niega', 'expulsa', 'reencuentro', 'remedios', 'promesa', 'rompe', 'perdonaRegla', 'reconcilia', 'declara', 'piadosa', 'sospecha', 'elige', 'rumor', 'rumorFalso', 'banda', 'nace', 'hereda', 'perro', 'entierro', 'dormido']);
  function arcos(sim, cuantos = 12) {
    const hijos = new Map();
    for (const e of sim.ev) for (const c of e.causas) hijos.set(c, (hijos.get(c) || 0) + (e.peso >= 3 ? 1 : 0));
    const cand = [];
    for (const f of sim.ev) {
      if (f.peso < 3 || f.t < 0 || !f.quien.length || (hijos.get(f.id) || 0) > 0) continue;
      const set = new Set([f.id]), cola = [f.id];
      while (cola.length && set.size < 14) for (const c of sim.ev[cola.shift()].causas) if (!set.has(c)) { set.add(c); cola.push(c); }
      const evs = [...set].map(i => sim.ev[i]).sort((a, b) => a.t - b.t || a.id - b.id), gente = new Set(evs.flatMap(e => e.quien));
      const tipos = new Set(evs.map(e => e.tipo));
      const puntos = evs.reduce((s, e) => s + (e.peso - 1) ** 1.6, 0) + tipos.size * 2 + (tipos.has('pasado') ? 10 : 0) + (new Set(evs.filter(e => e.t >= 0).map(e => sim.dia(e.t))).size - 1) * 5 - Math.max(0, gente.size - 6)
        + [...tipos].filter(t => HUMANOS.has(t)).length * 7 - Math.max(0, evs.filter(e => e.tipo === 'mordida' || e.tipo === 'convierte').length - 2) * 9;
      if (evs.filter(e => e.t >= 0).length > 2) cand.push({ id: f.id, evs, gente, tipos, puntos });
    }
    cand.sort((a, b) => b.puntos - a.puntos || a.id - b.id);
    const usados = new Set(), temas = {}, res = [];
    for (const c of cand) {
      const nuevos = c.evs.filter(e => !usados.has(e.id)).length;
      if (nuevos / c.evs.length < 0.6) continue;
      const clave = c.evs.filter(e => e.t >= 0 && TITULO[e.tipo]).sort((a, b) => b.peso + (temas[b.tipo] ? -temas[b.tipo] : 0) - a.peso - (temas[a.tipo] ? -temas[a.tipo] : 0) || b.t - a.t)[0];
      if (!clave || (temas[clave.tipo] || 0) > 2) continue;
      const titulo = TITULO[clave.tipo](clave.quien.map(i => sim.personas[i].nombre), c.evs.some(e => e.tipo === 'oculta' && e.quien[0] === clave.quien[0]));
      if (res.some(r => r.titulo === titulo)) continue;
      temas[clave.tipo] = (temas[clave.tipo] || 0) + 1;
      c.evs.forEach(e => usados.add(e.id));
      // Un hecho puede involucrar a alguien que el texto no nombra (el padre que nadie dijo): no es protagonista.
      const cuenta = {}; for (const e of c.evs) e.quien.slice(0, 2).forEach((i, k) => { if (e.texto.includes(`{${k}}`)) cuenta[i] = (cuenta[i] || 0) + e.peso * (k ? 0.8 : 1); });
      const prota = Object.keys(cuenta).map(Number).sort((a, b) => cuenta[b] - cuenta[a]).slice(0, 3);
      res.push({ id: c.id, titulo, evs: c.evs, protas: prota, puntos: c.puntos, fin: c.evs[c.evs.length - 1] });
      if (res.length >= cuantos) break;
    }
    return res;
  }
  // El relato completo: presentación, lo que ya había, los hechos y cómo quedó cada quien.
  function relato(sim, arco) {
    const ids = new Set(arco.evs.flatMap(e => e.quien));
    for (const i of arco.protas) for (const q of sim.fam(sim.personas[i])) ids.add(q.id);
    const nom = nombrador(sim, ids), P = arco.protas.slice(0, 2).map(i => sim.personas[i]);
    const intro = [P.map((p, k) => presentar(sim, p, nom, k ? P[0] : null)).join(' ')];
    const antes = arco.evs.filter(e => e.t < 0).map(e => frase(sim, e, nom) + '.');
    if (antes.length) intro.push('Antes de todo esto: ' + antes.join(' '));
    // Se suma lo grave que les pasó a los protagonistas después del final del arco.
    const evs = arco.evs.slice(), ult = arco.fin;
    for (const i of arco.protas.slice(0, 2)) { const f = sim.personas[i].evFin; if (f !== undefined && f !== null && f !== ult.id && !evs.some(e => e.id === f) && sim.ev[f].t > ult.t) evs.push(sim.ev[f]); }
    evs.sort((a, b) => a.t - b.t || a.id - b.id);
    return { titulo: arco.titulo, intro, dias: contar(sim, evs, nom), cierre: arco.protas.map(i => destino(sim, sim.personas[i], nom)).join(' ') };
  }
  function biografia(sim, p) {
    const evs = p.evs.map(i => sim.ev[i]), ids = new Set([p.id, ...evs.flatMap(e => e.quien), ...sim.fam(p).map(q => q.id)]), nom = nombrador(sim, ids);
    const intro = [presentar(sim, p, nom)], antes = evs.filter(e => e.t < 0).slice(0, 5).map(e => frase(sim, e, nom) + '.');
    if (antes.length) intro.push(antes.join(' '));
    let v = evs.filter(e => e.t >= 0);
    if (v.length > 26) { const c = v.map(e => e.peso).sort((a, b) => b - a)[25]; v = v.filter(e => e.peso >= Math.max(2, c)); }
    return { titulo: `${p.nombre} ${p.apellido}`, intro, dias: contar(sim, v, nom), cierre: destino(sim, p, nom) };
  }
  // Una línea para el cartel: qué arrastra la persona o, si no hay nada, quién es.
  function memoria(sim, e) {
    const nombrados = e.quien.filter((_, k) => k < 2 && e.texto.includes(`{${k}}`)), entero = i => `${sim.personas[i].nombre} ${sim.personas[i].apellido}`;
    for (const i of nombrados) {
      const c = sim.personas[i].evs.map(k => sim.ev[k]).filter(c => c.id < e.id && c.sub && c.peso >= 3 && !OBVIAS.has(c.tipo) && (c.t < 0 || e.t - c.t > 3 * 3600) && c.quien.some((q, k) => q === i && c.sub.includes(`{${k}}`)))
        .sort((a, b) => e.causas.includes(b.id) - e.causas.includes(a.id) || b.peso - a.peso || b.id - a.id)[0];
      if (c) return `Antes: ${poner(c.sub, c.quien, entero)}.`;
    }
    const p = sim.personas[nombrados.length ? nombrados[0] : e.quien[0]];
    return p ? `${p.nombre}: ${sim.oficio(p)}, ${p.edad} años.` : '';
  }

  /* ---------- el corte del amanecer ---------- */
  // Cuántas ventanas siguen encendidas, qué costó el último día y quién espera a alguien que ya cayó.
  // "previo" es lo que devolvió el amanecer anterior; "gente", a quienes se sigue.
  // CORTES: qué parte de las luces separa las tres respuestas, según la dificultad (pocos, normal, muchos) y la noche.
  // Salen de 36 partidas de 300 personas y 5 días, para que ninguna respuesta sea la obvia.
  const CORTES = [[[0.87, 0.92]], [[0.79, 0.83], [0.81, 0.86], [0.75, 0.83], [0.49, 0.64]], [[0.73, 0.77], [0.72, 0.77], [0.51, 0.63], [0.32, 0.42]]];
  function amanecer(sim, previo, gente = []) {
    const vivos = sim.vivos(), dia = sim.dia(), luces = sim.ocup.filter(o => [...o].some(q => q.estado === 'sano')).length, ultimo = dia > sim.op.dias;
    const cayeron = previo ? previo.vivos - vivos.length : sim.personas.length - vivos.length, lineas = [];
    lineas.push(cayeron <= 0 ? 'Desde ayer no cayó nadie.' : cayeron === 1 ? 'Desde ayer cayó una persona.' : `Desde ayer cayeron ${cayeron} personas.`);
    const espera = vivos.flatMap(p => p.metas.filter(m => m.tipo === 'encontrar' && m.a.estado !== 'sano' && !p.sabe.has(m.a.id)).map(m => [p, m.a, (gente.includes(p) ? 5 : 0) + sim.af(p, m.a) - (previo && previo.espera.includes(m.a.id) ? 9 : 0)])).sort((a, b) => b[2] - a[2] || a[0].id - b[0].id)[0];
    if (espera) { const [p, a] = espera, l = sim.parentesco(p, a); lineas.push(`${p.nombre} ${p.apellido} todavía busca a ${l ? l + ' ' : ''}${a.nombre}. No sabe que ya es tarde.`); }
    const pr = sim.op.presion, tabla = CORTES[pr < 0.8 ? 0 : pr < 1.2 ? 1 : 2], corte = tabla[Math.max(0, Math.min(dia - 2, tabla.length - 1))];
    const alto = Math.max(2, Math.ceil(luces * corte[1])), bajo = Math.max(1, Math.min(alto - 1, Math.ceil(luces * corte[0])));
    const opciones = ultimo || luces < 4 ? [] : [[alto, Infinity, `${alto} o más`], [bajo, alto - 1, bajo === alto - 1 ? String(bajo) : `De ${bajo} a ${alto - 1}`], [0, bajo - 1, `Menos de ${bajo}`]];
    return { dia, luces, espera: [...(previo ? previo.espera : []), ...(espera ? [espera[1].id] : [])], vivos: vivos.length, cayeron, ultimo, lineas, opciones, dicho: null, titulo: `${ultimo ? 'Último amanecer' : `Amanece el ${NUM[dia - 1] || dia + '.º'} día`}. ${luces === 1 ? 'Queda una ventana encendida' : luces ? `Quedan ${luces} ventanas encendidas` : 'No queda ninguna ventana encendida'}.` };
  }
  // Qué pasó con lo que dijiste ayer. Sin puntos: solo se cuenta.
  function respuesta(previo, hoy) {
    if (!previo || previo.dicho === null) return '';
    const [min, max, texto] = previo.opciones[previo.dicho], n = hoy.luces;
    return `Dijiste “${texto.charAt(0).toLowerCase() + texto.slice(1)}”. ${n >= min && n <= max ? 'Así fue.' : n < min ? 'Fue peor.' : 'Fue mejor de lo que pensabas.'}`;
  }

  /* ---------- epílogo: qué dejó la partida ---------- */
  // Quién le falla a quién en cada hecho: [quien falla, víctima].
  const TRAICION = { abandona: [0, 1], rechaza: [0, 1], roba: [0, 1], asalta: [0, 1], expulsa: [0, 1], mata: [0, 1], engano: [1, 0] };
  function origenes(sim, id) {
    const set = new Set(), cola = [id];
    while (cola.length) for (const c of sim.ev[cola.pop()].causas) if (!set.has(c)) { set.add(c); cola.push(c); }
    return set;
  }
  function peorTraicion(sim) {
    let mejor = null, max = 0;
    for (const e of sim.ev) {
      const r = TRAICION[e.tipo]; if (!r || e.t < 0 || e.quien.length < 2) continue;
      const a = sim.personas[e.quien[r[0]]], b = sim.personas[e.quien[r[1]]], par = sim.parentesco(b, a);
      if (e.tipo === 'mata' && !par) continue; // matar a alguien ajeno es otra cosa
      const fatal = b.evFin !== undefined && b.evFin !== null && (b.evFin === e.id || origenes(sim, b.evFin).has(e.id));
      const puntos = e.peso * 2 + (par ? 6 : 0) + (fatal ? 5 : 0);
      if (puntos > max) { max = puntos; mejor = { e, fatal: fatal && e.tipo !== 'mata' ? b : null }; }
    }
    return mejor;
  }
  function duracion(s) {
    const h = Math.round(s / 3600), d = Math.floor(h / 24), r = h % 24, di = `${d} ${d === 1 ? 'día' : 'días'}`, ho = `${r} ${r === 1 ? 'hora' : 'horas'}`;
    return !d ? ho : r ? `${di} y ${ho}` : di;
  }
  function epilogo(sim) {
    const vivos = sim.vivos(), total = sim.personas.length, entero = i => `${sim.personas[i].nombre} ${sim.personas[i].apellido}`, partes = [];
    const bajas = {}; for (const p of sim.personas) if (p.estado !== 'sano') { const d = sim.dia(p.fin); bajas[d] = (bajas[d] || 0) + 1; }
    const peor = Object.keys(bajas).map(Number).sort((a, b) => bajas[b] - bajas[a] || a - b)[0];
    if (peor) partes.push({ titulo: 'El peor día', texto: `El ${NUM[peor - 1] || peor + '.º'} día ${bajas[peor] === 1 ? 'cayó una persona' : `cayeron ${bajas[peor]} personas`}.` });
    if (!vivos.length) { const u = sim.personas.reduce((a, b) => b.fin > a.fin ? b : a); partes.push({ titulo: 'La última persona', texto: `${entero(u.id)} cayó después que el resto. ${sim.reloj(u.fin)}.`, quien: u.id }); }
    const tr = peorTraicion(sim);
    if (tr) partes.push({ titulo: 'La peor traición', texto: `${frase(sim, tr.e)}.${tr.fatal ? ` ${tr.fatal.nombre} no sobrevivió.` : ''}`, ev: tr.e });
    const max = sim.refugios.reduce((m, r) => Math.max(m, r.hasta - r.desde), 0), iguales = sim.refugios.filter(r => r.hasta - r.desde === max);
    if (max > 0) {
      const r = iguales.reduce((a, b) => b.gente > a.gente ? b : a), n = poner(sim.nombreLugar(r.b), [], entero), g = r.gente === 1 ? 'una sola persona' : `hasta ${r.gente} personas`;
      partes.push({ titulo: 'El refugio que más duró', lugar: r.b, texto: iguales.length > 1 ? `${iguales.length} refugios resistieron ${duracion(max)}. El que más gente reunió fue ${n}, con ${g}.` : `${mayus(n)} resistió ${duracion(max)}, con ${g}.` });
    }
    // Los momentos: lo más fuerte de cada día, variando el tipo de hecho.
    const hijos = {}, usos = {}, dias = new Map(), momentos = [];
    for (const e of sim.ev) if (e.peso >= 3) for (const c of e.causas) hijos[c] = (hijos[c] || 0) + 1;
    const puntos = e => e.peso * 2 + Math.min(3, hijos[e.id] || 0) + (HUMANOS.has(e.tipo) ? 3 : 0);
    for (const e of sim.ev) if (e.t >= 0 && e.peso >= 3 && e.quien.length) { const d = sim.dia(e.t); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(e); }
    for (const l of dias.values()) {
      const valor = e => puntos(e) - 4 * (usos[e.tipo] || 0); l.sort((a, b) => valor(b) - valor(a) || a.id - b.id);
      const otro = l.find(e => e.tipo !== l[0].tipo);
      for (const e of otro && dias.size < 7 ? [l[0], otro] : [l[0]]) { momentos.push(e); usos[e.tipo] = (usos[e.tipo] || 0) + 1; }
    }
    momentos.sort((a, b) => a.t - b.t || a.id - b.id);
    const peso = p => p.evs.reduce((s, i) => s + (sim.ev[i].t >= 0 ? sim.ev[i].peso : 0), 0);
    return { resumen: `${vivos.length} de ${total}`, partes, momentos, vivos: vivos.map(p => [p, peso(p)]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id).map(q => q[0]) };
  }
  const epilogoTexto = (sim, ep) => ['EPÍLOGO', sim.fin.texto, ...ep.partes.map(p => `${p.titulo}\n${p.texto}`), 'Los momentos clave\n' + ep.momentos.map(e => `${sim.reloj(e.t)}. ${frase(sim, e)}.`).join('\n'),
    ...(ep.vivos.length ? ['Quiénes sobrevivieron\n' + ep.vivos.map(p => `${p.nombre} ${p.apellido}, ${p.edad}`).join('\n')] : [])].join('\n\n');

  const aTexto = r => [r.titulo.toUpperCase(), ...r.intro, ...r.dias.map(d => `${d.titulo}\n${d.frases.join(' ')}`), r.cierre].join('\n\n');

  const api = { arcos, relato, biografia, epilogo, epilogoTexto, memoria, amanecer, respuesta, frase, destino, aTexto, rasgo };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Relatos = api;
})(typeof self !== 'undefined' ? self : this);
