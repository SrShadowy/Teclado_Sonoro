// Teoria musical do MVP: escalas, acordes e conversões. Sem dependências.
window.Teoria = (() => {
  'use strict';

  const NOMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Graus em semitons a partir da tônica.
  const ESCALAS = {
    major: { nome: 'Maior', graus: [0, 2, 4, 5, 7, 9, 11] },
    minor: { nome: 'Menor natural', graus: [0, 2, 3, 5, 7, 8, 10] },
    dorian: { nome: 'Dórico', graus: [0, 2, 3, 5, 7, 9, 10] },
    mixolydian: { nome: 'Mixolídio', graus: [0, 2, 4, 5, 7, 9, 10] },
    pentatonicMinor: { nome: 'Pentatônica menor', graus: [0, 3, 5, 7, 10] },
    pentatonicMajor: { nome: 'Pentatônica maior', graus: [0, 2, 4, 7, 9] },
  };

  // Intervalos do acorde a partir da fundamental.
  const ACORDES = {
    maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10],
    '7': [0, 4, 7, 10],
    maj: [0, 4, 7],
    min: [0, 3, 7],
    m7b5: [0, 3, 6, 10],
    dim: [0, 3, 6],
    sus4: [0, 5, 7],
    sus2: [0, 2, 7],
    '7sus4': [0, 5, 7, 10],
    '6': [0, 4, 7, 9],
    m6: [0, 3, 7, 9],
    add9: [0, 4, 7, 14],
    maj9: [0, 4, 7, 11, 14],
    m9: [0, 3, 7, 10, 14],
    '9': [0, 4, 7, 10, 14],
    aug: [0, 4, 8],
  };

  const SUFIXOS = {
    maj7: 'maj7', m7: 'm7', '7': '7', maj: '', min: 'm',
    m7b5: 'm7♭5', dim: '°', sus4: 'sus4', sus2: 'sus2', '7sus4': '7sus4',
    '6': '6', m6: 'm6', add9: 'add9', maj9: 'maj9', m9: 'm9', '9': '9', aug: '+',
  };

  // Durações possíveis de um acorde, em tempos (4 tempos = 1 compasso).
  const DURACOES = [1, 2, 3, 4, 6, 8];
  const MAX_TEMPOS = 32;

  const temposDe = (c) => (DURACOES.includes(Number(c && c.tempos)) ? Number(c.tempos) : 4);

  // Linha do tempo da progressão: onde cada acorde começa, em tempos.
  function linhaDoTempo(prog) {
    let ini = 0;
    const itens = (prog || []).map((c, indice) => {
      const item = { c, indice, ini, tempos: temposDe(c) };
      ini += item.tempos;
      return item;
    });
    return { itens, total: ini };
  }

  // Acorde que soa num tempo absoluto (o loop da progressão se repete).
  function acordeNoTempo(prog, tempo) {
    const { itens, total } = linhaDoTempo(prog);
    if (!total) return null;
    const volta = Math.floor(tempo / total);
    const local = tempo - volta * total;
    for (const item of itens) {
      if (local < item.ini + item.tempos) {
        return { ...item, inicioAbs: volta * total + item.ini };
      }
    }
    return { ...itens[itens.length - 1], inicioAbs: volta * total + itens[itens.length - 1].ini };
  }

  const A4 = 440;
  const MIDI_A4 = 69;

  const pc = (midi) => ((midi % 12) + 12) % 12;
  const freq = (midi) => A4 * 2 ** ((midi - MIDI_A4) / 12);
  const nome = (midi) => NOMES[pc(midi)] + (Math.floor(midi / 12) - 1);

  // Índice 0..N sobe pela escala e continua na oitava seguinte.
  function notaDoGrau(raizMidi, escala, indice) {
    const graus = ESCALAS[escala].graus;
    return raizMidi + graus[indice % graus.length] + 12 * Math.floor(indice / graus.length);
  }

  function acorde(raizMidi, escala, grau, qualidade) {
    const raiz = notaDoGrau(raizMidi, escala, grau - 1);
    return ACORDES[qualidade].map((intervalo) => raiz + intervalo);
  }

  function acordeDe(raizMidi, qualidade) {
    return ACORDES[qualidade].map((intervalo) => raizMidi + intervalo);
  }

  // Acorde diatônico do grau (0..N-1), montado empilhando terças dentro da escala.
  // Devolve a raiz relativa à tônica (0..11) e a qualidade mais próxima.
  function acordeDoGrau(escala, indice) {
    const graus = ESCALAS[escala].graus;
    const n = graus.length;
    const nota = (k) => graus[(indice + k) % n] + 12 * Math.floor((indice + k) / n);
    const notas = [nota(0), nota(2), nota(4)];
    if (n >= 7) notas.push(nota(6));
    const base = notas[0];
    const intervalos = notas.map((m) => m - base);
    const chave = intervalos.join(',');

    let qualidade = null;
    for (const [id, ints] of Object.entries(ACORDES)) {
      if (ints.join(',') === chave) { qualidade = id; break; }
    }
    if (!qualidade) {
      const tem = (x) => intervalos.includes(x);
      if (tem(3) && tem(6)) qualidade = 'dim';
      else if (tem(3)) qualidade = 'min';
      else if (tem(4)) qualidade = 'maj';
      else if (tem(5)) qualidade = 'sus4';
      else qualidade = 'maj';
    }
    return { root: ((base % 12) + 12) % 12, qualidade };
  }

  function nomeAcordeDe(rootPc, qualidade) {
    return NOMES[pc(rootPc)] + SUFIXOS[qualidade];
  }

  function nomeAcorde(raizMidi, escala, grau, qualidade) {
    const raiz = notaDoGrau(raizMidi, escala, grau - 1);
    return NOMES[pc(raiz)] + SUFIXOS[qualidade];
  }

  // Nota do acorde mais próxima de um alvo (para o modo "só tons do acorde").
  function maisProximo(midi, alvos) {
    let melhor = midi;
    let dist = Infinity;
    for (const alvo of alvos) {
      for (const oitava of [-12, 0, 12]) {
        const candidato = alvo + oitava;
        const d = Math.abs(candidato - midi);
        if (d < dist) { dist = d; melhor = candidato; }
      }
    }
    return melhor;
  }

  return { NOMES, ESCALAS, ACORDES, SUFIXOS, DURACOES, MAX_TEMPOS, temposDe, linhaDoTempo, acordeNoTempo, pc, freq, nome, notaDoGrau, acorde, acordeDe, acordeDoGrau, nomeAcordeDe, nomeAcorde, maisProximo };
})();
