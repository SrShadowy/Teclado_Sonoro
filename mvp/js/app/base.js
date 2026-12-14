// Base: constantes, presets prontos, estado do padrão, elementos da página e
// funções pequenas usadas por todo o resto.
// Os arquivos de js/app/ dividem o mesmo escopo global (scripts comuns, sem módulos),
// por isso funcionam até abrindo o index.html direto. A ordem dos <script> importa.
'use strict';

const $ = (id) => document.getElementById(id);
const PASSOS = 16;
const CHAVE = 'teclado-sonoro:padrao:v1';
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const TECLAS = { a: 0, s: 1, d: 2, j: 3, k: 4, l: 5, q: 6, u: 7 };
const TECLAS_INV = ['a', 's', 'd', 'j', 'k', 'l', 'q', 'u'];
// As cores do teclado original, para não perder a referência.
const CORES = ['azul claro', 'verde', 'rosa', 'amarelo', 'azul forte', 'verde azulado', 'vermelho', 'laranja'];
const NOME_QUALIDADE = {
  maj7: 'maj7', m7: 'm7', '7': '7', maj: 'maior', min: 'menor',
  maj9: 'maj9', m9: 'm9', '9': '9', add9: 'add9', '6': '6', m6: 'm6',
  sus2: 'sus2', sus4: 'sus4', '7sus4': '7sus4', m7b5: 'm7♭5', dim: 'dim', aug: 'aumentado',
};
const MAX_ACORDES = 16;
const NOME_DURACAO = { 1: '1 tempo', 2: '½ compasso', 3: '3 tempos', 4: '1 compasso', 6: '1½ compasso', 8: '2 compassos' };

// Padrões prontos para o ritmo do acorde (16 passos = 1 compasso).
const marcar = (...passos) => Array.from({ length: PASSOS }, (_, i) => passos.includes(i));
const RITMOS = {
  sustentado: { nome: 'sustentado', passos: marcar(0) },
  minimas: { nome: 'mínimas', passos: marcar(0, 8) },
  seminimas: { nome: 'semínimas', passos: marcar(0, 4, 8, 12) },
  contratempo: { nome: 'contratempo', passos: marcar(2, 6, 10, 14) },
  charleston: { nome: 'charleston', passos: marcar(0, 6) },
  bossa: { nome: 'bossa', passos: marcar(0, 3, 6, 10, 13) },
  sincopado: { nome: 'sincopado', passos: marcar(0, 3, 6, 8, 11, 14) },
  colcheias: { nome: 'colcheias', passos: marcar(0, 2, 4, 6, 8, 10, 12, 14) },
  semicolcheias: { nome: 'semicolcheias', passos: marcar(...Array.from({ length: 16 }, (_, i) => i)) },
};
const ritmoPadrao = () => ({ passos: [...RITMOS.sustentado.passos], toque: 'bloco', gate: 100 });

const INSTRUMENTOS = ['bumbo', 'caixa', 'chimbal'];

const bateriaPadrao = () => ({
  bumbo: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
  caixa: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  chimbal: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
});

// Grooves prontos: a bateria e o swing vêm juntos.
const GROOVES = {
  lofi: {
    nome: 'lo-fi', swing: 18,
    bumbo: marcar(0, 7, 10),
    caixa: marcar(4, 12),
    chimbal: marcar(0, 2, 4, 6, 8, 10, 12, 14),
  },
  boombap: {
    nome: 'boom-bap', swing: 28,
    bumbo: marcar(0, 3, 7, 10),
    caixa: marcar(4, 12),
    chimbal: marcar(0, 2, 4, 6, 8, 10, 12, 14),
  },
  halftime: {
    nome: 'half-time', swing: 14,
    bumbo: marcar(0, 10),
    caixa: marcar(8),
    chimbal: marcar(0, 4, 8, 12),
  },
  trap: {
    nome: 'trap', swing: 0,
    bumbo: marcar(0, 6, 10, 11),
    caixa: marcar(8),
    chimbal: marcar(...Array.from({ length: 16 }, (_, i) => i)),
  },
  balada: {
    nome: 'balada', swing: 8,
    bumbo: marcar(0, 8),
    caixa: marcar(4, 12),
    chimbal: marcar(0, 4, 8, 12),
  },
  bossa: {
    nome: 'bossa', swing: 12,
    bumbo: marcar(0, 6, 8, 14),
    caixa: marcar(3, 7, 11, 15),
    chimbal: marcar(0, 2, 4, 6, 8, 10, 12, 14),
  },
};

// Células rítmicas para o gerador de melodia (16 passos por compasso).
const CELULAS_MELODIA = [
  [0, 3, 6, 8, 11, 14],
  [0, 2, 4, 6, 8, 10, 12, 14],
  [0, 3, 5, 8, 10, 13],
  [0, 2, 4, 7, 8, 11, 14],
  [0, 4, 6, 8, 12, 14],
  [0, 2, 4, 8, 9, 12, 14],
  [0, 3, 6, 10, 12],
  [0, 1, 4, 6, 8, 11, 14],
];

// Progressões em graus (0 = tônica) para o gerador de esboço.
const ESBOCOS = [
  [0, 5, 1, 4],
  [0, 4, 5, 3],
  [1, 4, 0, 5],
  [0, 5, 3, 4],
  [0, 2, 3, 4],
  [0, 3, 0, 4],
  [0, 5, 1, 4, 2, 5, 3, 4],
  [0, 3, 5, 4, 0, 3, 1, 4],
  [0, 5, 2, 4, 0, 3, 1, 4],
];

const PRESETS = {
  lofi: {
    nome: 'Lo-fi clássico', escala: 'major',
    acordes: [
      { grau: 1, qualidade: 'maj7' }, { grau: 6, qualidade: 'm7' },
      { grau: 2, qualidade: 'm7' }, { grau: 5, qualidade: '7' },
      { grau: 1, qualidade: 'maj7' }, { grau: 6, qualidade: 'm7' },
      { grau: 2, qualidade: 'm7' }, { grau: 5, qualidade: '7' },
    ],
  },
  descida: {
    nome: 'Descida', escala: 'major',
    acordes: [
      { grau: 4, qualidade: 'maj7' }, { grau: 3, qualidade: 'm7' },
      { grau: 2, qualidade: 'm7' }, { grau: 1, qualidade: 'maj7' },
      { grau: 4, qualidade: 'maj7' }, { grau: 3, qualidade: 'm7' },
      { grau: 2, qualidade: 'm7' }, { grau: 5, qualidade: '7' },
    ],
  },
  menor: {
    nome: 'Menor', escala: 'minor',
    acordes: [
      { grau: 1, qualidade: 'm7' }, { grau: 6, qualidade: 'maj7' },
      { grau: 3, qualidade: 'maj7' }, { grau: 7, qualidade: '7' },
      { grau: 1, qualidade: 'm7' }, { grau: 6, qualidade: 'maj7' },
      { grau: 3, qualidade: 'maj7' }, { grau: 7, qualidade: '7' },
    ],
  },
  dorico: {
    nome: 'Dórico', escala: 'dorian',
    acordes: [
      { grau: 1, qualidade: 'm7' }, { grau: 4, qualidade: '7' },
      { grau: 1, qualidade: 'm7' }, { grau: 2, qualidade: 'm7' },
    ],
  },
  pedra: { nome: 'Um acorde', escala: 'major', acordes: [{ grau: 1, qualidade: 'maj7' }] },
  doisCinco: {
    nome: 'ii–V rápido (½ compasso)', escala: 'major',
    acordes: [
      { grau: 2, qualidade: 'm9', tempos: 2 }, { grau: 5, qualidade: '9', tempos: 2 },
      { grau: 1, qualidade: 'maj9', tempos: 4 },
      { grau: 6, qualidade: 'm7', tempos: 2 }, { grau: 2, qualidade: '7', tempos: 2 },
      { grau: 2, qualidade: 'm7', tempos: 2 }, { grau: 5, qualidade: '7sus4', tempos: 2 },
    ],
  },
  lento: {
    nome: 'Lento (2 compassos)', escala: 'major',
    acordes: [{ grau: 1, qualidade: 'maj9', tempos: 8 }, { grau: 4, qualidade: 'maj7', tempos: 8 }],
  },
};

// --- estado e elementos -------------------------------------------------

const estado = {
  tom: 0, escala: 'major', oitava: 4, bpm: 72,
  seguro: false, tocando: false, rec: false,
  progressao: [], melodia: [], compassoSel: 0, barraMel: 0,
  bateria: bateriaPadrao(), swing: 18, ritmo: ritmoPadrao(),
};

const els = {
  play: $('play'), rec: $('rec'), bpm: $('bpm'), bpmOut: $('bpmOut'),
  tom: $('tom'), escala: $('escala'), oitava: $('oitava'),
  volume: $('volume'), seguro: $('seguro'), pads: $('pads'),
  barraEdit: $('barraEdit'), acordeEdit: $('acordeEdit'), grade: $('grade'),
  paginas: $('paginas'), gradeBat: $('gradeBat'),
  swing: $('swing'), swingOut: $('swingOut'),
  batGroove: $('batGroove'), batLimpar: $('batLimpar'),
  gerarMelodia: $('gerarMelodia'), gerarEsboco: $('gerarEsboco'),
  paleta: $('paleta'), desfazer: $('desfazer'), refazer: $('refazer'),
  repetir: $('repetir'), limparBarra: $('limparBarra'),
  preset: $('preset'), raiz: $('raiz'), qualidade: $('qualidade'),
  compassoAtual: $('compassoAtual'), trilha: $('trilha'),
  addCompasso: $('addCompasso'), rmCompasso: $('rmCompasso'),
  moverEsq: $('moverEsq'), moverDir: $('moverDir'),
  banco: $('banco'), salvarIdeia: $('salvarIdeia'),
  novaIdeia: $('novaIdeia'), excluirIdeia: $('excluirIdeia'),
  duracao: $('duracao'), baixo: $('baixo'), totalLoop: $('totalLoop'),
  salvarPreset: $('salvarPreset'), excluirPreset: $('excluirPreset'),
  gradeRitmo: $('gradeRitmo'), ritmoPadrao: $('ritmoPadrao'), toque: $('toque'),
  gate: $('gate'), gateOut: $('gateOut'),
  status: $('status'), exportar: $('exportar'), importarBtn: $('importarBtn'),
  arquivo: $('arquivo'), apagar: $('apagar'), mascote: $('mascote'),
  nyanTela: $('nyanTela'),
};

const pady = [];
const celulas = [];
const celulasBat = [];
const celulasRitmo = [];
const rotulos = [];
let chips = [];
let ultimoBar = -2;
let ultimaPos = '';
let iniciando = false;
let timerStatus = 0;
const apagar = [];

// Histórico de desfazer/refazer: snapshots completos do padrão.
const HISTORICO = [];
const FUTURO = [];
const HIST_MAX = 80;
let histAtual = null;
let histSilencioso = false;
let pintura = null;

// --- utilidades ---------------------------------------------------------

const raizPads = () => (estado.oitava + 1) * 12 + estado.tom;
const midiDaLinha = (linha) => Teoria.notaDoGrau(raizPads(), estado.escala, linha);

function indiceAcorde() {
  const n = estado.progressao.length;
  if (!n) return 0;
  if (estado.tocando) {
    const a = Motor.acordeAtual();
    if (a >= 0) return a % n;
  }
  return estado.compassoSel % n;
}

function notasDoAcorde(indice) {
  const c = estado.progressao[indice];
  if (!c) return [48];
  return Teoria.acordeDe(48 + c.root, c.qualidade);
}

function nomeDoAcorde(indice) {
  const c = estado.progressao[indice];
  if (!c) return '—';
  const nome = Teoria.nomeAcordeDe(c.root, c.qualidade);
  return Number.isInteger(c.baixo) && c.baixo !== c.root ? `${nome}/${Teoria.NOMES[c.baixo]}` : nome;
}

// Acorde que soa no início de um compasso da melodia.
const acordeDaBarra = (barra) => Teoria.acordeNoTempo(estado.progressao, barra * 4);

const totalTempos = (prog = estado.progressao) => Teoria.linhaDoTempo(prog).total;

function textoCompassos(tempos) {
  const inteiro = Math.floor(tempos / 4);
  const resto = ['', '¼', '½', '¾'][tempos % 4];
  if (!inteiro) return `${resto} compasso`;
  const n = `${inteiro}${resto}`;
  return `${n} ${inteiro === 1 && !resto ? 'compasso' : 'compassos'}`;
}

function marcarPersonalizado() {
  if (els.preset.value !== '') els.preset.value = '';
  els.excluirPreset.hidden = true;
}

function melodiaMidi() {
  return estado.melodia.map((barra) => barra.map((linha) => (linha == null ? null : midiDaLinha(linha))));
}

function aplicarMotor() {
  Motor.configurar({
    raizPc: estado.tom, escala: estado.escala, bpm: estado.bpm,
    progressao: estado.progressao, melodia: melodiaMidi(),
    bateria: estado.bateria, swing: estado.swing / 100,
    ritmo: ritmoMotor(),
  });
}

function ritmoMotor() {
  return { passos: estado.ritmo.passos, toque: estado.ritmo.toque, gate: estado.ritmo.gate / 100 };
}

function preencherSelects() {
  els.tom.innerHTML = Teoria.NOMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  els.escala.innerHTML = Object.entries(Teoria.ESCALAS)
    .map(([id, e]) => `<option value="${id}">${e.nome}</option>`).join('');
  els.oitava.innerHTML = [2, 3, 4, 5].map((o) => `<option value="${o}">${o}</option>`).join('');
  els.oitava.value = '4';
  els.raiz.innerHTML = Teoria.NOMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  els.qualidade.innerHTML = Object.entries(NOME_QUALIDADE)
    .map(([id, nome]) => `<option value="${id}">${nome}</option>`).join('');
  els.duracao.innerHTML = Teoria.DURACOES.map((t) => `<option value="${t}">${NOME_DURACAO[t]}</option>`).join('');
  els.baixo.innerHTML = '<option value="">fundamental</option>'
    + Teoria.NOMES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
  els.ritmoPadrao.innerHTML = '<option value="">personalizado</option>'
    + Object.entries(RITMOS).map(([id, r]) => `<option value="${id}">${r.nome}</option>`).join('');
  els.batGroove.innerHTML = '<option value="">personalizado</option>'
    + Object.entries(GROOVES).map(([id, g]) => `<option value="${id}">${g.nome}</option>`).join('');
  atualizarPresets();
}

const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
