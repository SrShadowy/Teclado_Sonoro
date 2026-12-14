// Som: o grafo de áudio (filtros, delay, vinil) e os instrumentos sintetizados.
// Não sabe nada de compasso nem de progressão; só toca o que mandam, na hora que mandam.
// O AudioContext nasce no primeiro gesto; nada toca sozinho ao abrir a página.
window.Som = (() => {
  'use strict';

  let ctx = null;
  let master = null, tone = null, schedBus = null;
  let padBus = null, bassBus = null, leadBus = null;
  let drumBus = null, ruidoBuffer = null;
  let delay = null, vinylGain = null;
  let volume = 0.8;

  // Tudo que está soando, para poder cortar ao parar.
  const fontes = new Set();

  function ruidoMarrom(segundos) {
    const n = Math.floor(ctx.sampleRate * segundos);
    const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
    const dados = buffer.getChannelData(0);
    let marrom = 0;
    for (let i = 0; i < n; i++) {
      marrom = (marrom + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      dados[i] = marrom * 3.2;
    }
    return buffer;
  }

  // Limitador próprio no lugar do DynamicsCompressorNode. O compressor nativo tem um
  // algoritmo diferente em cada navegador (no Chrome ele ainda soma ~+3 dB de ganho
  // automático), então o mesmo código soava diferente no Firefox e no Chrome.
  // Aqui é só uma curva fixa: linear até LIMIAR e saturação suave (tanh) acima,
  // com o mesmo ganho de compensação que o Chrome dava. Sai igual em todo lugar.
  const COMPENSACAO = 1.44; // +3,2 dB, medido no compressor do Chrome
  const LIMIAR = 0.5;       // até aqui o sinal passa intacto
  const TETO = 0.98;        // o máximo que sai, sem estourar
  const FAIXA = 4;          // a curva cobre sinais de −4 a +4

  function saturar(x) {
    const a = Math.abs(x);
    if (a <= LIMIAR) return x;
    const resto = TETO - LIMIAR;
    return Math.sign(x) * (LIMIAR + resto * Math.tanh((a - LIMIAR) / resto));
  }

  function criarLimitador() {
    // O WaveShaper só lê entradas de −1 a 1: reduz por FAIXA antes e a curva desfaz isso.
    const entrada = ctx.createGain();
    entrada.gain.value = COMPENSACAO / FAIXA;
    const curva = new Float32Array(4097);
    for (let i = 0; i < curva.length; i++) {
      const x = (i / (curva.length - 1)) * 2 - 1;
      curva[i] = saturar(x * FAIXA);
    }
    const formador = ctx.createWaveShaper();
    formador.curve = curva;
    // Sem oversampling: o reamostrador também muda de navegador para navegador.
    formador.oversample = 'none';
    entrada.connect(formador);
    return { entrada, saida: formador };
  }

  function init() {
    if (ctx) return ctx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = new Ctx();

    const limiter = criarLimitador();
    limiter.saida.connect(ctx.destination);

    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(limiter.entrada);

    tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    tone.Q.value = 0.6;
    tone.connect(master);

    schedBus = ctx.createGain();
    schedBus.connect(tone);

    padBus = ctx.createGain(); padBus.gain.value = 0.5; padBus.connect(schedBus);
    bassBus = ctx.createGain(); bassBus.gain.value = 0.6; bassBus.connect(schedBus);
    leadBus = ctx.createGain(); leadBus.gain.value = 0.42; leadBus.connect(tone);

    // Bateria vai direto ao master: sem o filtro wobble, que engoliria os pratos.
    drumBus = ctx.createGain();
    drumBus.gain.value = 0.9;
    drumBus.connect(master);

    ruidoBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const amostras = ruidoBuffer.getChannelData(0);
    for (let i = 0; i < amostras.length; i++) amostras[i] = Math.random() * 2 - 1;

    delay = ctx.createDelay(1);
    delay.delayTime.value = 0.34;
    const retorno = ctx.createGain();
    retorno.gain.value = 0.3;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.24;
    delay.connect(feedback); feedback.connect(delay);
    delay.connect(retorno); retorno.connect(schedBus);

    // Wobble de fita no filtro mestre.
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.22;
    const profundidade = ctx.createGain();
    profundidade.gain.value = 220;
    lfo.connect(profundidade); profundidade.connect(tone.frequency);
    lfo.start();

    // Vinil: ruído marrom contínuo, bem baixo.
    vinylGain = ctx.createGain();
    vinylGain.gain.value = 0;
    const passaAlto = ctx.createBiquadFilter();
    passaAlto.type = 'highpass';
    passaAlto.frequency.value = 200;
    const vinil = ctx.createBufferSource();
    vinil.buffer = ruidoMarrom(2);
    vinil.loop = true;
    vinil.connect(passaAlto); passaAlto.connect(vinylGain); vinylGain.connect(master);
    vinil.start();

    return ctx;
  }

  function garantir() {
    init();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }

  function registrar(no) {
    fontes.add(no);
    no.onended = () => fontes.delete(no);
    return no;
  }

  function env(no, t0, pico, ataque, duracao) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(pico, t0 + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duracao);
    no.connect(g);
    return g;
  }

  function agendarLead(midi, vel, t) {
    const f = Teoria.freq(midi);
    const osc = registrar(ctx.createOscillator());
    osc.type = 'triangle';
    osc.frequency.value = f;
    osc.detune.value = (Math.random() - 0.5) * 6;

    const harm = registrar(ctx.createOscillator());
    harm.type = 'sine';
    harm.frequency.value = f * 2;
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.16;
    harm.connect(harmGain);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    osc.connect(lp); harmGain.connect(lp);

    const g = env(lp, t, 0.34 * Math.max(0.05, Math.min(1, vel)), 0.007, 1);
    g.connect(leadBus);
    const envio = ctx.createGain();
    envio.gain.value = 0.32;
    g.connect(envio); envio.connect(delay);

    osc.start(t); harm.start(t);
    osc.stop(t + 1.06); harm.stop(t + 1.06);
  }

  function tocarNota(midi, vel) {
    garantir();
    agendarLead(midi, vel, ctx.currentTime + 0.004);
  }

  function tocarPad(midi, t, dur, pico = 0.11) {
    const osc = registrar(ctx.createOscillator());
    osc.type = 'triangle';
    osc.frequency.value = Teoria.freq(midi);
    osc.detune.value = (Math.random() - 0.5) * 12;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1250;
    lp.Q.value = 0.7;
    osc.connect(lp);
    // Toques curtos precisam de ataque rápido; o acorde longo continua macio.
    const ataque = Math.min(0.13, Math.max(0.006, dur * 0.25));
    env(lp, t, pico, ataque, dur).connect(padBus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function tocarBaixo(midi, t, dur, vel = 1) {
    const v = Math.max(0.1, Math.min(1, vel));
    const f = Teoria.freq(midi);

    const osc = registrar(ctx.createOscillator());
    osc.type = 'sine';
    osc.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    osc.connect(lp);
    env(lp, t, 0.3 * v, 0.012, dur).connect(bassBus);

    // Um pouco de triângulo uma oitava acima: dá corpo em caixinha de notebook.
    const corpo = registrar(ctx.createOscillator());
    corpo.type = 'triangle';
    corpo.frequency.value = f * 2;
    const cg = ctx.createGain();
    cg.gain.value = 0.3;
    corpo.connect(cg);
    env(cg, t, 0.1 * v, 0.01, dur).connect(bassBus);

    osc.start(t); corpo.start(t);
    osc.stop(t + dur + 0.05); corpo.stop(t + dur + 0.05);
  }

  function tocarBumbo(t, vel) {
    const v = Math.max(0.15, Math.min(1, vel));
    const osc = registrar(ctx.createOscillator());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    env(osc, t, 0.5 * v, 0.003, 0.32).connect(drumBus);
    osc.start(t); osc.stop(t + 0.36);

    const clique = registrar(ctx.createOscillator());
    clique.type = 'triangle';
    clique.frequency.value = 780;
    env(clique, t, 0.06 * v, 0.001, 0.025).connect(drumBus);
    clique.start(t); clique.stop(t + 0.04);
  }

  function tocarCaixa(t, vel) {
    const v = Math.max(0.1, Math.min(1, vel));
    const ruido = registrar(ctx.createBufferSource());
    ruido.buffer = ruidoBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.7;
    ruido.connect(bp);
    env(bp, t, 0.3 * v, 0.002, 0.17).connect(drumBus);
    ruido.start(t); ruido.stop(t + 0.2);

    const corpo = registrar(ctx.createOscillator());
    corpo.type = 'triangle';
    corpo.frequency.setValueAtTime(195, t);
    corpo.frequency.exponentialRampToValueAtTime(125, t + 0.08);
    env(corpo, t, 0.12 * v, 0.002, 0.09).connect(drumBus);
    corpo.start(t); corpo.stop(t + 0.12);
  }

  function tocarChimbal(t, vel) {
    const v = Math.max(0.1, Math.min(1, vel));
    const ruido = registrar(ctx.createBufferSource());
    ruido.buffer = ruidoBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    ruido.connect(hp);
    const pan = ctx.createStereoPanner();
    pan.pan.value = -0.18;
    hp.connect(pan);
    env(pan, t, 0.1 * v, 0.001, 0.055).connect(drumBus);
    ruido.start(t); ruido.stop(t + 0.09);
  }

  function tocarBateria(inst, vel) {
    garantir();
    const t = ctx.currentTime + 0.004;
    if (inst === 'bumbo') tocarBumbo(t, vel);
    else if (inst === 'caixa') tocarCaixa(t, vel);
    else if (inst === 'chimbal') tocarChimbal(t, vel);
  }

  function definirVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (ctx && master) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(volume, t + 0.08);
    }
  }

  // --- liga e desliga o acompanhamento ------------------------------------

  async function abrir() {
    init();
    if (ctx.state !== 'running') {
      try { await ctx.resume(); } catch { /* sem permissão */ }
    }
    return ctx;
  }

  // Sobe o volume do acompanhamento e o chiado do vinil.
  function fadeEntrada(t) {
    schedBus.gain.cancelScheduledValues(t);
    schedBus.gain.setValueAtTime(Math.max(schedBus.gain.value, 0.0001), t);
    schedBus.gain.linearRampToValueAtTime(1, t + 0.06);

    vinylGain.gain.cancelScheduledValues(t);
    vinylGain.gain.setValueAtTime(vinylGain.gain.value, t);
    vinylGain.gain.linearRampToValueAtTime(0.006, t + 0.8);
  }

  function fadeSaida(t) {
    schedBus.gain.cancelScheduledValues(t);
    schedBus.gain.setValueAtTime(schedBus.gain.value, t);
    schedBus.gain.linearRampToValueAtTime(0, t + 0.3);
    vinylGain.gain.cancelScheduledValues(t);
    vinylGain.gain.setValueAtTime(vinylGain.gain.value, t);
    vinylGain.gain.linearRampToValueAtTime(0, t + 0.3);
  }

  function pararFontes() {
    for (const f of fontes) { try { f.stop(); } catch { /* já parou */ } }
    fontes.clear();
  }

  return {
    abrir, fadeEntrada, fadeSaida, pararFontes, definirVolume,
    agendarLead, tocarPad, tocarBaixo, tocarBumbo, tocarCaixa, tocarChimbal,
    tocarNota, tocarBateria,
    get ctx() { return ctx; },
  };
})();
