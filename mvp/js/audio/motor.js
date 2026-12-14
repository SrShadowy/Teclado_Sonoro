// Motor: relógio com lookahead e o arranjo de cada compasso (acordes, baixo,
// bateria e melodia). Quem faz o som é o Som (som.js); aqui só se decide o quê e quando.
window.Motor = (() => {
  'use strict';

  const { agendarLead, tocarPad, tocarBaixo, tocarBumbo, tocarCaixa, tocarChimbal } = Som;

  const LOOKAHEAD = 0.4;
  const INTERVALO = 60;

  const fila = [];
  let timer = 0, tocando = false, barra = 0, proximaBarra = 0;

  const cfg = {
    raizPc: 0, escala: 'major', bpm: 72,
    progressao: [{ root: 0, qualidade: 'maj7' }],
    melodia: [], swing: 0.18,
    // Ritmo do acorde: passos em que o acorde é tocado, jeito de tocar e quanto dura cada toque.
    ritmo: { passos: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], toque: 'bloco', gate: 1 },
    bateria: {
      bumbo: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
      caixa: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      chimbal: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    },
  };

  const compasso = () => (60 / cfg.bpm) * 4;

  // --- condução de vozes ----------------------------------------------------

  let ultimaVoz = null;
  let ultimoBaixo = null;

  // Escolhe o voicing do acorde mais próximo do anterior (condução de vozes).
  // Sem isso, cada acorde saltava para a posição fundamental e a progressão soava picada.
  function vozesSuaves(root, qualidade) {
    const intervalos = Teoria.ACORDES[qualidade] || Teoria.ACORDES.maj7;
    const n = intervalos.length;
    let melhor = null;
    let melhorCusto = Infinity;

    for (const oitava of [-12, 0, 12]) {
      for (let inv = 0; inv < n; inv++) {
        const notas = [];
        for (let i = 0; i < n; i++) {
          const idx = (i + inv) % n;
          notas.push(48 + root + intervalos[idx] + (idx < inv ? 12 : 0) + oitava);
        }
        notas.sort((a, b) => a - b);
        if (notas[0] < 43 || notas[notas.length - 1] > 84) continue;

        let custo = 0;
        if (ultimaVoz && ultimaVoz.length) {
          // Cada nota procura a nota mais próxima do acorde anterior (funciona com tamanhos diferentes).
          for (const m of notas) custo += Math.min(...ultimaVoz.map((u) => Math.abs(m - u)));
        }
        const media = notas.reduce((s, m) => s + m, 0) / n;
        custo += Math.abs(media - 56) * 0.6;

        if (custo < melhorCusto) { melhorCusto = custo; melhor = notas; }
      }
    }

    ultimaVoz = melhor || Teoria.acordeDe(48 + root, qualidade);
    return ultimaVoz;
  }

  // Fundamental do baixo perto da nota anterior, para a linha não pular oitavas.
  function notaBaixo(root) {
    const base = 36 + root;
    const alvo = ultimoBaixo == null ? 40 : ultimoBaixo;
    let melhor = base;
    let dist = Infinity;
    for (const oitava of [-12, 0, 12]) {
      const nota = base + oitava;
      if (nota < 28 || nota > 50) continue;
      const d = Math.abs(nota - alvo);
      if (d < dist) { dist = d; melhor = nota; }
    }
    ultimoBaixo = melhor;
    return melhor;
  }

  // Estado do acorde que está soando: voicing e posição do arpejo.
  let vozChave = null;
  let vozAtual = [];
  let arpPasso = 0;

  function ordemArpejo(notas, toque) {
    if (toque === 'arpDown') return [...notas].reverse();
    if (toque === 'arpUpDown') return notas.length > 2 ? [...notas, ...notas.slice(1, -1).reverse()] : notas;
    return notas;
  }

  // Um passo (absoluto, 16 por compasso) dispara o acorde se o ritmo marcar
  // ou se um acorde novo começa ali.
  function ehEvento(passoAbs) {
    const passos = (cfg.ritmo && cfg.ritmo.passos) || [];
    if (passos[passoAbs % 16]) return true;
    if (passoAbs % 4 !== 0) return false;
    const a = Teoria.acordeNoTempo(cfg.progressao, passoAbs / 4);
    return !!a && a.inicioAbs === passoAbs / 4;
  }

  function proximoEvento(passoAbs) {
    for (let p = passoAbs + 1; p <= passoAbs + Teoria.MAX_TEMPOS * 4; p++) {
      if (ehEvento(p)) return p;
    }
    return passoAbs + 16;
  }

  function agendarCompasso(indice, t) {
    const prog = cfg.progressao;
    if (!prog || !prog.length) return;
    const dur = compasso();
    const passoDur = dur / 16;
    const atraso = (passo) => (passo % 2 === 1 ? cfg.swing * passoDur * 0.5 : 0);
    const base = indice * 16;
    const ritmo = cfg.ritmo || {};
    const toque = ritmo.toque || 'bloco';
    const gate = Math.max(0.1, Math.min(1, Number(ritmo.gate) || 1));

    // Acordes: um toque em cada evento, durando até o próximo evento (vezes o gate).
    for (let passo = 0; passo < 16; passo++) {
      const abs = base + passo;
      if (!ehEvento(abs)) continue;
      const a = Teoria.acordeNoTempo(prog, abs / 4);
      if (!a) continue;
      if (vozChave !== a.inicioAbs) {
        vozChave = a.inicioAbs;
        vozAtual = vozesSuaves(a.c.root, a.c.qualidade);
        arpPasso = 0;
      }
      const quando = t + passo * passoDur + atraso(passo);
      const espaco = (proximoEvento(abs) - abs) * passoDur;
      const comp = Math.max(0.08, espaco * gate * 0.97);
      if (toque === 'bloco') {
        const strum = comp > 0.6 ? 0.045 : 0.012;
        vozAtual.forEach((m, i) => tocarPad(m, quando + i * strum, comp));
      } else {
        const ordem = ordemArpejo(vozAtual, toque);
        const nota = ordem[arpPasso % ordem.length];
        arpPasso += 1;
        tocarPad(nota, quando, comp, 0.16);
      }
    }

    // Bateria: padrão de 16 passos repetido a cada compasso.
    const bat = cfg.bateria || {};
    const tocarLinha = (lista, fn) => {
      if (!Array.isArray(lista)) return;
      lista.forEach((ligado, passo) => {
        if (ligado) fn(t + passo * passoDur + atraso(passo), passo);
      });
    };
    tocarLinha(bat.bumbo, (quando) => tocarBumbo(quando, 1));
    tocarLinha(bat.caixa, (quando) => tocarCaixa(quando, 0.9));
    tocarLinha(bat.chimbal, (quando, passo) => tocarChimbal(quando, passo % 4 === 0 ? 0.95 : 0.6));

    // Baixo: toca nos golpes do bumbo e também em toda troca de acorde.
    const passosBaixo = new Set();
    if (Array.isArray(bat.bumbo)) bat.bumbo.forEach((ligado, passo) => { if (ligado) passosBaixo.add(passo); });
    for (let passo = 0; passo < 16; passo += 4) {
      const a = Teoria.acordeNoTempo(prog, (base + passo) / 4);
      if (a && a.inicioAbs === (base + passo) / 4 && (passo > 0 || !passosBaixo.size)) passosBaixo.add(passo);
    }
    if (!passosBaixo.size) { passosBaixo.add(0); passosBaixo.add(8); }
    const lista = [...passosBaixo].sort((x, y) => x - y);

    let chaveBaixo = null;
    let contagem = 0;
    let raizBaixo = 0;
    lista.forEach((passo, i) => {
      const a = Teoria.acordeNoTempo(prog, (base + passo) / 4);
      if (!a) return;
      if (chaveBaixo !== a.inicioAbs) {
        chaveBaixo = a.inicioAbs;
        contagem = 0;
        raizBaixo = notaBaixo(Number.isInteger(a.c.baixo) ? a.c.baixo : a.c.root);
      }
      const intervalos = Teoria.ACORDES[a.c.qualidade] || [0, 4, 7];
      const pedal = Number.isInteger(a.c.baixo);
      const grausBaixo = pedal ? [0, 12, 0, 0] : [0, intervalos[2] ?? 7, 12, intervalos[1] ?? 7, 0, intervalos[2] ?? 7];
      // A nota dura até o próximo golpe ou até a troca de acorde, o que vier antes.
      const fimAcorde = (a.inicioAbs + a.tempos) * 4 - base;
      const proxPasso = lista[i + 1] == null ? 16 : lista[i + 1];
      const fim = Math.min(proxPasso, fimAcorde);
      const quando = passo * passoDur + atraso(passo);
      const comprimento = Math.max(0.16, (fim - passo) * passoDur);
      const nota = raizBaixo + grausBaixo[contagem % grausBaixo.length];
      tocarBaixo(nota, t + quando, comprimento * 0.92, contagem === 0 ? 1 : 0.78);
      contagem += 1;
    });

    const melodia = cfg.melodia;
    if (melodia && melodia.length) {
      const barra = melodia[indice % melodia.length];
      if (barra && barra.length) {
        barra.forEach((midi, i) => {
          if (midi !== null && midi !== undefined) agendarLead(midi, 0.85, t + i * passoDur + atraso(i));
        });
      }
    }
  }

  // --- relógio e transporte -------------------------------------------------

  function agendar() {
    if (!tocando || !Som.ctx) return;
    const limite = Som.ctx.currentTime + LOOKAHEAD;
    while (proximaBarra < limite) {
      agendarCompasso(barra, proximaBarra);
      fila.push({ indice: barra, time: proximaBarra });
      proximaBarra += compasso();
      barra += 1;
    }
  }

  async function iniciar() {
    const ctx = await Som.abrir();
    const t = ctx.currentTime;
    tocando = true;
    barra = 0;
    fila.length = 0;
    ultimaVoz = null;
    ultimoBaixo = null;
    vozChave = null;
    vozAtual = [];
    arpPasso = 0;
    proximaBarra = t + 0.1;

    Som.fadeEntrada(t);

    clearInterval(timer);
    agendar();
    timer = setInterval(agendar, INTERVALO);
  }

  function parar() {
    if (!tocando || !Som.ctx) return;
    tocando = false;
    clearInterval(timer);
    timer = 0;
    Som.fadeSaida(Som.ctx.currentTime);
    setTimeout(() => {
      if (!tocando) Som.pararFontes();
    }, 380);
  }

  function barraAtual() {
    if (!tocando || !Som.ctx) return -1;
    const agora = Som.ctx.currentTime;
    for (let i = fila.length - 1; i >= 0; i--) {
      if (fila[i].time <= agora) return fila[i].indice;
    }
    return -1;
  }

  function posicaoAtual(passos) {
    if (!tocando || !Som.ctx) return null;
    const agora = Som.ctx.currentTime;
    for (let i = fila.length - 1; i >= 0; i--) {
      const item = fila[i];
      if (item.time <= agora) {
        const frac = (agora - item.time) / compasso();
        const dentro = frac - Math.floor(frac);
        const passo = Math.min(passos - 1, Math.floor(dentro * passos));
        return { barra: item.indice, passo };
      }
    }
    return null;
  }

  // Índice do acorde que está soando agora (ou -1 parado).
  function acordeAtual() {
    const p = posicaoAtual(16);
    if (!p) return -1;
    const a = Teoria.acordeNoTempo(cfg.progressao, (p.barra * 16 + p.passo) / 4);
    return a ? a.indice : -1;
  }

  function configurar(patch) {
    // Mudou a harmonia no meio do loop: recalcula o voicing no próximo toque.
    if (patch.progressao) vozChave = null;
    Object.assign(cfg, patch);
  }

  return {
    iniciar, parar, configurar, barraAtual, posicaoAtual, acordeAtual,
    definirVolume: Som.definirVolume, tocarNota: Som.tocarNota, tocarBateria: Som.tocarBateria,
    get tocando() { return tocando; },
  };
})();
