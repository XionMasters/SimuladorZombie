/* Sonido del modo historias. Todo se genera acá con Web Audio: no hay archivos de audio.
   Tres capas: ambiente (viento, grillos), música (notas sueltas que se tensan) y efectos. */
(function (raiz) {
  'use strict';
  const NOTAS = [0, 3, 5, 7, 10, 12, 15]; // menor pentatónica
  const HZ = n => 110 * Math.pow(2, n / 12);
  // Qué suena con cada tipo de hecho.
  const EFECTO = {
    irrupcion: 'golpes', rechaza: 'puerta', abre: 'puerta', asalta: 'golpes', asaltoFalla: 'golpes', llanto: 'golpes',
    mordida: 'tenso', convierte: 'tenso', abandona: 'tenso', dormido: 'tenso', expulsa: 'puerta', banda: 'tenso', acecha: 'tenso', engano: 'tenso', elige: 'tenso',
    mata: 'grave', muere: 'grave', despedida: 'grave', terminar: 'grave', entierro: 'grave', hallazgo: 'grave', perro: 'grave', sacrificio: 'grave', final: 'tenso',
    nace: 'calido', hereda: 'calido', amor: 'calido', reconcilia: 'calido', reencuentro: 'calido', perdona: 'calido', perdonaRegla: 'calido', adopta: 'calido', cumple: 'calido', cancion: 'calido', pan: 'calido', consuela: 'calido',
    radio: 'radio', mundo: 'radio', primero: 'tenso',
  };
  let ctx = null, salida, seco, eco, ruido, viento, grillos, bajo, musica, activo = true, tension = 0, noche = false, corre = false, reloj = 0;
  const ultimo = {};

  function armar() {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return false;
    ctx = new C();
    const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    salida = ganancia(0, comp); seco = ganancia(1, salida);
    // Eco de calle vacía: ruido que se apaga.
    const largo = ctx.sampleRate * 2.4, b = ctx.createBuffer(2, largo, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 3); }
    eco = ctx.createConvolver(); eco.buffer = b; eco.connect(ganancia(0.35, salida));
    ruido = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Viento
    viento = ganancia(0.0, seco); const f = filtro('lowpass', 320, 0.6, viento); bucle(f);
    oscilar(0.07, 160, f.frequency);
    // Grillos: un tono agudo que se corta rápido
    grillos = ganancia(0, seco); const corte = ganancia(0.5, grillos); oscilador('sine', 4300, corte).start(); oscilar(17, 0.5, corte.gain, 'square');
    // Bajo sostenido: crece con el peligro
    bajo = ganancia(0, seco); const g = filtro('lowpass', 190, 1, bajo);
    for (const h of [55, 55.4, 82.2]) oscilador('sawtooth', h, g).start();
    musica = ganancia(0.8, seco); musica.connect(eco);
    reloj = ctx.currentTime + 1;
    setInterval(tocar, 400);
    return true;
  }
  function ganancia(v, a) { const g = ctx.createGain(); g.gain.value = v; if (a) g.connect(a); return g; }
  function filtro(tipo, hz, q, a) { const f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = hz; f.Q.value = q; f.connect(a); return f; }
  function oscilador(tipo, hz, a) { const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = hz; o.connect(a); return o; }
  function oscilar(hz, cuanto, param, tipo = 'sine') { oscilador(tipo, hz, ganancia(cuanto, param)).start(); }
  function bucle(a) { const s = ctx.createBufferSource(); s.buffer = ruido; s.loop = true; s.connect(a); s.start(); }
  const ir = (p, v, t = 1.5) => p.setTargetAtTime(v, ctx.currentTime, t);

  // Una nota con ataque y caída.
  function nota(hz, t, dura, vol, tipo, a, ataque = 0.02) {
    const g = ganancia(0, a), o = oscilador(tipo, hz, g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    o.start(t); o.stop(t + dura + 0.05); o.onended = () => g.disconnect(); return o;
  }
  function soplo(t, dura, vol, tipo, hz, a) {
    const g = ganancia(0, a), f = filtro(tipo, hz, 0.8, g), s = ctx.createBufferSource(); s.buffer = ruido;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    s.connect(f); s.start(t, Math.random() * 2, dura + 0.05); s.onended = () => g.disconnect();
  }
  // La música: pocas notas; con peligro bajan, se acercan y desafinan.
  function tocar() {
    if (!activo || !corre || ctx.state !== 'running') { reloj = Math.max(reloj, ctx.currentTime + 0.5); return; }
    while (reloj < ctx.currentTime + 0.8) {
      const n = NOTAS[Math.floor(Math.random() * NOTAS.length)], alto = tension > 0.6 ? 0 : 12;
      nota(HZ(n + alto), reloj, 3.2, 0.10, 'triangle', musica);
      if (Math.random() < 0.3) nota(HZ(n + alto + (tension > 0.6 ? 1 : 7)), reloj + 0.25, 3, 0.05, 'sine', musica);
      reloj += (tension > 0.6 ? 1.3 : 2.4) + Math.random() * 2.2;
    }
  }
  const EF = {
    golpes(t, a) { for (const [d, v] of [[0, 0.8], [0.28, 0.65], [0.5, 0.9], [0.95, 1]]) { nota(70, t + d, 0.22, 0.5 * v, 'sine', a, 0.004).frequency.exponentialRampToValueAtTime(38, t + d + 0.2); soplo(t + d, 0.12, 0.3 * v, 'lowpass', 500, a); } },
    puerta(t, a) { for (const d of [0, 0.19, 0.38]) { nota(135, t + d, 0.1, 0.28, 'sine', a, 0.003); soplo(t + d, 0.05, 0.16, 'bandpass', 900, a); } },
    disparo(t, a) { soplo(t, 0.09, 0.5, 'highpass', 900, a); soplo(t, 0.55, 0.4, 'lowpass', 700, a); },
    tenso(t, a) { for (const h of [HZ(12), HZ(13), HZ(18)]) nota(h, t, 2.6, 0.05, 'sawtooth', filtro('lowpass', 900, 1, a), 0.6); },
    grave(t, a) { nota(HZ(0), t, 4, 0.3, 'sine', a, 0.01); nota(HZ(7), t + 0.02, 3.4, 0.09, 'triangle', a, 0.01); nota(HZ(3), t + 0.7, 3.6, 0.09, 'triangle', a, 0.01); },
    calido(t, a) { [12, 16, 19, 24].forEach((n, i) => nota(HZ(n), t + i * 0.16, 2.8, 0.09, 'triangle', a)); },
    radio(t, a) { soplo(t, 1.5, 0.12, 'bandpass', 1900, a); for (const d of [0.15, 0.4, 0.55, 0.95]) nota(620 + Math.random() * 500, t + d, 0.14, 0.05, 'square', a); },
  };
  // pan: -1 izquierda, 1 derecha. vol: más bajo cuanto más lejos.
  function suena(cual, { pan = 0, vol = 1 } = {}) {
    if (!ctx || !activo || ctx.state !== 'running') return false;
    const t = ctx.currentTime;
    if (t - (ultimo[cual] || -9) < (cual === 'disparo' ? 0.5 : 3) || t - (ultimo.todos || -9) < 0.35) return false; // a ×3000 no se amontonan
    ultimo[cual] = ultimo.todos = t;
    const g = ganancia(vol); let fin = g;
    if (ctx.createStereoPanner) { fin = ctx.createStereoPanner(); fin.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(fin); }
    fin.connect(seco); fin.connect(eco); setTimeout(() => { g.disconnect(); fin.disconnect(); }, 7000);
    EF[cual](t + 0.02, g); return true;
  }
  const Sonido = {
    // Los navegadores solo dejan sonar después de un clic: se llama desde "Empezar".
    empezar() { if (!ctx && !armar()) return; ctx.resume(); this.prender(activo); },
    prender(v) { activo = v; if (ctx) ir(salida.gain, v ? 0.7 : 0, 0.15); },
    hecho(e, donde) { const c = EFECTO[e.tipo]; return c ? suena(c, donde) : false; },
    disparo(donde) { return suena('disparo', donde); },
    ambiente(o) {
      if (!ctx) return;
      noche = o.noche; tension = o.tension; corre = o.corre;
      const k = corre ? 1 : 0.25;
      ir(viento.gain, (noche ? 0.10 : 0.06) * k); ir(grillos.gain, noche ? 0.006 * k : 0); ir(bajo.gain, 0.10 * tension * k);
    },
    get estado() { return { hay: !!ctx, contexto: ctx && ctx.state, activo, tension, noche, corre }; },
    get salida() { return salida; }, get contexto() { return ctx; },
  };
  raiz.Sonido = Sonido;
})(window);
