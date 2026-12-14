// Persistência: salvar no navegador, desfazer/refazer, exportar/importar e banco de ideias.
'use strict';

// --- persistência -------------------------------------------------------

function dados() {
  return {
    versao: 4,
    tom: estado.tom,
    escala: estado.escala,
    oitava: estado.oitava,
    bpm: estado.bpm,
    progressao: estado.progressao,
    melodia: estado.melodia,
    bateria: estado.bateria,
    swing: estado.swing,
    ritmo: estado.ritmo,
    compassoSel: estado.compassoSel,
    barraMel: estado.barraMel,
  };
}

function avisarSalvo(texto) {
  els.status.textContent = texto || 'salvo ✓';
  els.status.classList.toggle('salvo', !texto);
  clearTimeout(timerStatus);
  timerStatus = setTimeout(() => {
    els.status.textContent = 'salvo neste navegador';
    els.status.classList.remove('salvo');
  }, 1400);
}

function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados())); } catch { /* bloqueado */ }
  registrarHistorico();
  avisarSalvo();
}

// --- desfazer / refazer -------------------------------------------------

// Mudanças que só ajustam o "tempo" (slider) não criam um passo no histórico.
function soAjusteFino(a, b) {
  try {
    const limpar = (json) => {
      const o = JSON.parse(json);
      delete o.compassoSel;
      delete o.barraMel;
      delete o.bpm;
      delete o.swing;
      if (o.ritmo) delete o.ritmo.gate;
      return JSON.stringify(o);
    };
    return limpar(a) === limpar(b);
  } catch { return false; }
}

function atualizarBotoesHistorico() {
  els.desfazer.disabled = !HISTORICO.length;
  els.refazer.disabled = !FUTURO.length;
}

function registrarHistorico() {
  if (histSilencioso) return;
  const agora = JSON.stringify(dados());
  if (agora === histAtual) return;
  if (histAtual !== null && soAjusteFino(histAtual, agora)) {
    histAtual = agora;
    FUTURO.length = 0;
    atualizarBotoesHistorico();
    return;
  }
  if (histAtual !== null) {
    HISTORICO.push(histAtual);
    if (HISTORICO.length > HIST_MAX) HISTORICO.shift();
  }
  histAtual = agora;
  FUTURO.length = 0;
  atualizarBotoesHistorico();
}

function reiniciarHistorico() {
  HISTORICO.length = 0;
  FUTURO.length = 0;
  pintura = null;
  histAtual = JSON.stringify(dados());
  atualizarBotoesHistorico();
}

function restaurar(snapshot, mensagem) {
  if (!snapshot) return;
  histSilencioso = true;
  try {
    if (!aplicarDados(JSON.parse(snapshot))) return;
    bancoSelId = '';
    atualizarBanco();
    els.preset.value = '';
    els.excluirPreset.hidden = true;
    sincronizarControles();
    salvar();
  } finally {
    histSilencioso = false;
  }
  atualizarBotoesHistorico();
  avisarSalvo(mensagem);
}

function desfazer() {
  if (!HISTORICO.length) { avisarSalvo('nada para desfazer'); return; }
  const alvo = HISTORICO.pop();
  FUTURO.push(histAtual || JSON.stringify(dados()));
  histAtual = alvo;
  restaurar(alvo, 'desfeito ✓');
}

function refazer() {
  if (!FUTURO.length) { avisarSalvo('nada para refazer'); return; }
  const alvo = FUTURO.pop();
  HISTORICO.push(histAtual || JSON.stringify(dados()));
  if (HISTORICO.length > HIST_MAX) HISTORICO.shift();
  histAtual = alvo;
  restaurar(alvo, 'refeito ✓');
}

function normalizarBateria(b) {
  const base = bateriaPadrao();
  if (!b || typeof b !== 'object') return base;
  INSTRUMENTOS.forEach((inst) => {
    const linha = Array.isArray(b[inst]) ? b[inst] : base[inst];
    base[inst] = Array.from({ length: PASSOS }, (_, i) => !!linha[i]);
  });
  return base;
}

function normalizarRitmo(r) {
  const base = ritmoPadrao();
  if (!r || typeof r !== 'object') return base;
  if (Array.isArray(r.passos)) base.passos = Array.from({ length: PASSOS }, (_, i) => !!r.passos[i]);
  if (['bloco', 'arpUp', 'arpDown', 'arpUpDown'].includes(r.toque)) base.toque = r.toque;
  const g = Number(r.gate);
  if (Number.isFinite(g)) base.gate = Math.min(100, Math.max(10, Math.round(g)));
  return base;
}

// Corta a progressão para caber no limite de acordes e de tempos.
function limitarProgressao(prog) {
  const saida = [];
  let total = 0;
  for (const c of prog.slice(0, MAX_ACORDES)) {
    const t = Teoria.temposDe(c);
    if (total + t > Teoria.MAX_TEMPOS) break;
    total += t;
    saida.push(c);
  }
  return saida.length ? saida : [prog[0]];
}

function aplicarDados(d) {
  if (!d || ![1, 2, 3, 4].includes(Number(d.versao))) return false;
  if (!Array.isArray(d.progressao) || !d.progressao.length) return false;
  const tom = Math.min(11, Math.max(0, Number(d.tom) || 0));
  const esc = Teoria.ESCALAS[d.escala] ? d.escala : 'major';
  let prog;
  if (d.versao === 1) {
    const graus = Teoria.ESCALAS[esc].graus;
    prog = d.progressao.map((c) => {
      const i = Math.min(graus.length - 1, Math.max(0, (Number(c.grau) || 1) - 1));
      return { root: (tom + graus[i]) % 12, qualidade: Teoria.ACORDES[c.qualidade] ? c.qualidade : 'maj7' };
    });
  } else {
    prog = d.progressao.map((c) => ({
      root: Math.min(11, Math.max(0, Number(c.root) || 0)),
      qualidade: Teoria.ACORDES[c.qualidade] ? c.qualidade : 'maj7',
      tempos: Teoria.temposDe(c),
      baixo: Number.isInteger(c.baixo) && c.baixo >= 0 && c.baixo <= 11 ? c.baixo : null,
    }));
  }
  prog.forEach((c) => { c.tempos = Teoria.temposDe(c); if (c.baixo === undefined) c.baixo = null; });
  prog = limitarProgressao(prog);
  estado.progressao = prog;
  estado.tom = tom;
  estado.escala = esc;
  estado.oitava = [2, 3, 4, 5].includes(Number(d.oitava)) ? Number(d.oitava) : 4;
  estado.bpm = Math.min(160, Math.max(50, Number(d.bpm) || 72));
  estado.melodia = Array.from({ length: 8 }, (_, b) => {
    const origem = Array.isArray(d.melodia) && Array.isArray(d.melodia[b]) ? d.melodia[b] : [];
    return Array.from({ length: PASSOS }, (_, s) => {
      const v = origem[s];
      return Number.isInteger(v) && v >= 0 && v <= 7 ? v : null;
    });
  });
  estado.compassoSel = Math.min(prog.length - 1, Math.max(0, Number(d.compassoSel) || 0));
  estado.barraMel = Math.min(7, Math.max(0, Number(d.barraMel) || 0));
  estado.bateria = normalizarBateria(Number(d.versao) >= 3 ? d.bateria : null);
  const sw = Number(d.swing);
  estado.swing = Number.isFinite(sw) ? Math.min(60, Math.max(0, sw)) : 18;
  estado.ritmo = normalizarRitmo(d.ritmo);
  return true;
}

function carregar() {
  try {
    const bruto = localStorage.getItem(CHAVE);
    return bruto ? aplicarDados(JSON.parse(bruto)) : false;
  } catch { return false; }
}

function exportar() {
  // O rascunho vai junto com as progressões salvas no menu ("minhas").
  const arquivo = { ...dados(), progressoesMinhas: lerMeus() };
  const blob = new Blob([JSON.stringify(arquivo, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'teclado-sonoro.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importarArquivo(arquivo) {
  const leitor = new FileReader();
  leitor.onload = () => {
    try {
      const d = JSON.parse(leitor.result);
      if (!aplicarDados(d)) throw new Error('formato');
      const novas = importarMeus(d.progressoesMinhas);
      bancoSelId = '';
      atualizarPresets('');
      sincronizarControles();
      atualizarBanco();
      salvar();
      if (novas) avisarSalvo(`importado ✓ · ${novas} progress${novas === 1 ? 'ão' : 'ões'} no menu`);
    } catch {
      avisarSalvo('arquivo inválido');
    }
  };
  leitor.readAsText(arquivo);
}

// --- banco de ideias ----------------------------------------------------

const BANCO = 'teclado-sonoro:banco:v1';
let bancoSelId = '';

function lerBanco() {
  try {
    const b = JSON.parse(localStorage.getItem(BANCO));
    return Array.isArray(b) ? b : [];
  } catch { return []; }
}

function gravarBanco(banco) {
  try { localStorage.setItem(BANCO, JSON.stringify(banco)); } catch { /* bloqueado */ }
}

function atualizarBanco() {
  const banco = lerBanco();
  els.banco.innerHTML = '<option value="">rascunho atual</option>'
    + banco.map((i) => `<option value="${i.id}">${escapar(i.nome)}</option>`).join('');
  els.banco.value = bancoSelId;
}

function salvarIdeia() {
  const banco = lerBanco();
  const atual = banco.find((i) => i.id === bancoSelId);
  if (atual) {
    atual.dados = dados();
    gravarBanco(banco);
    avisarSalvo('ideia atualizada ✓');
    return;
  }
  const nome = window.prompt('Nome da ideia', `ideia ${banco.length + 1}`);
  if (!nome) return;
  const id = String(Date.now());
  banco.push({ id, nome: nome.slice(0, 40), dados: dados() });
  gravarBanco(banco);
  bancoSelId = id;
  atualizarBanco();
  avisarSalvo('ideia salva ✓');
}

function abrirIdeia(id) {
  const item = lerBanco().find((i) => i.id === id);
  if (!item) return;
  if (!aplicarDados(item.dados)) return;
  bancoSelId = id;
  els.preset.value = '';
  sincronizarControles();
  salvar();
  avisarSalvo('ideia aberta ✓');
}

function excluirIdeia() {
  if (!bancoSelId) { avisarSalvo('escolha uma ideia'); return; }
  if (!window.confirm('Excluir esta ideia?')) return;
  gravarBanco(lerBanco().filter((i) => i.id !== bancoSelId));
  bancoSelId = '';
  atualizarBanco();
  avisarSalvo('ideia excluída');
}

function novaIdeia() {
  if (!window.confirm('Começar uma ideia nova? O rascunho atual será substituído (salve antes se quiser guardar).')) return;
  bancoSelId = '';
  estado.tom = 0;
  estado.escala = 'major';
  estado.oitava = 4;
  estado.bpm = 72;
  estado.progressao = Array.from({ length: 4 }, () => ({ root: 0, qualidade: 'maj7', tempos: 4, baixo: null }));
  estado.ritmo = ritmoPadrao();
  estado.melodia = [];
  estado.bateria = bateriaPadrao();
  estado.swing = 18;
  estado.compassoSel = 0;
  estado.barraMel = 0;
  ajustarMelodia();
  els.preset.value = '';
  sincronizarControles();
  atualizarBanco();
  salvar();
}

function apagarTudo() { novaIdeia(); }
