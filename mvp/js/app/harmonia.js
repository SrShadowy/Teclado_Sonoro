// Harmonia: trilha de acordes, editor, paleta de graus, presets prontos e progressões do usuário.
'use strict';

// --- trilha de acordes --------------------------------------------------

function romanoDe(grau, qualidade) {
  let r = ROMANOS[grau] || String(grau + 1);
  if (/^m(?!aj)/.test(qualidade)) r = r.toLowerCase();
  if (qualidade === 'dim') r += '°';
  else if (qualidade === 'm7b5') r += 'ø';
  else if (qualidade === 'aug') r += '+';
  else if (qualidade.startsWith('sus') || qualidade === '7sus4') r += 'sus';
  return r;
}

function ouvirAcorde(c) {
  Teoria.acordeDe(48 + c.root, c.qualidade)
    .forEach((m, i) => setTimeout(() => Motor.tocarNota(m, 0.55), i * 45));
}

function montarPaleta() {
  els.paleta.innerHTML = '';
  const graus = Teoria.ESCALAS[estado.escala].graus;
  graus.forEach((_, grau) => {
    const rel = Teoria.acordeDoGrau(estado.escala, grau);
    const abs = (estado.tom + rel.root) % 12;
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.grau = String(grau);
    b.innerHTML = `<span>${escapar(Teoria.nomeAcordeDe(abs, rel.qualidade))}</span>`
      + `<span class="grau">${romanoDe(grau, rel.qualidade)}</span>`;
    b.title = `usar ${Teoria.nomeAcordeDe(abs, rel.qualidade)} no acorde ${estado.compassoSel + 1}`;
    b.addEventListener('click', () => aplicarGrau(grau));
    els.paleta.appendChild(b);
  });
  marcarPaleta();
}

function marcarPaleta() {
  const c = estado.progressao[estado.compassoSel];
  [...els.paleta.children].forEach((b, grau) => {
    const rel = Teoria.acordeDoGrau(estado.escala, grau);
    const abs = (estado.tom + rel.root) % 12;
    b.classList.toggle('sel', !!c && c.root === abs && c.qualidade === rel.qualidade);
  });
}

// Um clique troca o acorde selecionado por um grau do tom e avança para o próximo.
function aplicarGrau(grau) {
  const c = estado.progressao[estado.compassoSel];
  if (!c) return;
  const rel = Teoria.acordeDoGrau(estado.escala, grau);
  c.root = (estado.tom + rel.root) % 12;
  c.qualidade = rel.qualidade;
  const total = estado.progressao.length;
  estado.compassoSel = total > 1 ? (estado.compassoSel + 1) % total : 0;
  estado.barraMel = barraDoAcorde(estado.compassoSel);
  marcarPersonalizado();
  aplicarMotor();
  montarTrilha();
  sincronizarEditor();
  pintarGrade();
  salvar();
  ouvirAcorde(c);
}

function montarTrilha() {
  chips = [];
  els.trilha.innerHTML = '';
  const { itens, total } = Teoria.linhaDoTempo(estado.progressao);
  itens.forEach(({ indice: i, tempos, ini }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'compasso';
    b.style.gridColumn = `span ${tempos}`;
    b.title = `${nomeDoAcorde(i)} · ${NOME_DURACAO[tempos]} · começa no compasso ${Math.floor(ini / 4) + 1}`;
    b.innerHTML = `<span>${escapar(nomeDoAcorde(i))}</span><small>${i + 1} · ${tempos}t</small>`;
    b.addEventListener('click', () => selecionarCompasso(i));
    els.trilha.appendChild(b);
    chips.push(b);
  });
  els.totalLoop.textContent = `${textoCompassos(total)} · ${estado.progressao.length} acordes`;
  montarPaleta();
  atualizarDestaques();
}

function sincronizarEditor() {
  if (estado.compassoSel >= estado.progressao.length) estado.compassoSel = 0;
  const c = estado.progressao[estado.compassoSel];
  if (!c) return;
  els.raiz.value = String(c.root);
  els.qualidade.value = c.qualidade;
  els.duracao.value = String(Teoria.temposDe(c));
  els.baixo.value = Number.isInteger(c.baixo) ? String(c.baixo) : '';
  els.compassoAtual.textContent = String(estado.compassoSel + 1);
}

function barraDoAcorde(i) {
  const item = Teoria.linhaDoTempo(estado.progressao).itens[i];
  return item ? Math.floor(item.ini / 4) % 8 : 0;
}

function selecionarCompasso(i) {
  estado.compassoSel = i;
  estado.barraMel = barraDoAcorde(i);
  sincronizarEditor();
  pintarGrade();
  atualizarDestaques();
}

function editarAcorde() {
  const c = estado.progressao[estado.compassoSel];
  if (!c) return;
  c.root = Number(els.raiz.value);
  c.qualidade = els.qualidade.value;
  c.baixo = els.baixo.value === '' ? null : Number(els.baixo.value);
  const novo = Number(els.duracao.value);
  if (totalTempos() - Teoria.temposDe(c) + novo > Teoria.MAX_TEMPOS) {
    els.duracao.value = String(Teoria.temposDe(c));
    avisarSalvo('loop máximo: 8 compassos');
  } else {
    c.tempos = novo;
  }
  marcarPersonalizado();
  aplicarMotor();
  montarTrilha();
  pintarGrade();
  salvar();
}

function adicionarCompasso() {
  if (estado.progressao.length >= MAX_ACORDES) { avisarSalvo(`máximo ${MAX_ACORDES} acordes`); return; }
  const base = estado.progressao[estado.compassoSel] || { root: estado.tom, qualidade: 'maj7', tempos: 4, baixo: null };
  const livre = Teoria.MAX_TEMPOS - totalTempos();
  if (livre <= 0) { avisarSalvo('loop máximo: 8 compassos'); return; }
  const tempos = Teoria.DURACOES.filter((t) => t <= Math.min(livre, Teoria.temposDe(base))).pop() || 1;
  estado.progressao.splice(estado.compassoSel + 1, 0, { ...base, tempos });
  estado.compassoSel += 1;
  estado.barraMel = barraDoAcorde(estado.compassoSel);
  marcarPersonalizado();
  sincronizarControles();
  salvar();
}

function removerCompasso() {
  if (estado.progressao.length <= 1) return;
  estado.progressao.splice(estado.compassoSel, 1);
  if (estado.compassoSel >= estado.progressao.length) estado.compassoSel = estado.progressao.length - 1;
  estado.barraMel = barraDoAcorde(estado.compassoSel);
  marcarPersonalizado();
  sincronizarControles();
  salvar();
}

function moverCompasso(direcao) {
  const i = estado.compassoSel;
  const j = i + direcao;
  if (j < 0 || j >= estado.progressao.length) return;
  const troca = estado.progressao[i];
  estado.progressao[i] = estado.progressao[j];
  estado.progressao[j] = troca;
  estado.compassoSel = j;
  estado.barraMel = barraDoAcorde(j);
  marcarPersonalizado();
  sincronizarControles();
  salvar();
}

// --- presets e escala ---------------------------------------------------

function ajustarMelodia() {
  while (estado.melodia.length < 8) estado.melodia.push(Array(PASSOS).fill(null));
  if (estado.melodia.length > 8) estado.melodia.length = 8;
}

function aplicarPreset(id) {
  if (id.startsWith('meu:')) { aplicarMeu(id); return; }
  const p = PRESETS[id];
  if (!p) { els.excluirPreset.hidden = true; return; }
  estado.escala = p.escala;
  const graus = Teoria.ESCALAS[p.escala].graus;
  estado.progressao = p.acordes.map((a) => ({
    root: (estado.tom + graus[a.grau - 1]) % 12,
    qualidade: a.qualidade,
    tempos: a.tempos || 4,
    baixo: null,
  }));
  estado.compassoSel = 0;
  estado.barraMel = 0;
  els.escala.value = p.escala;
  els.preset.value = id;
  els.excluirPreset.hidden = true;
  ajustarMelodia();
  sincronizarControles();
  salvar();
}

function aplicarMeu(id) {
  const m = lerMeus().find((x) => `meu:${x.id}` === id);
  if (!m || !Array.isArray(m.acordes) || !m.acordes.length) return;
  if (Teoria.ESCALAS[m.escala]) estado.escala = m.escala;
  estado.progressao = limitarProgressao(m.acordes.map((a) => ({
    root: (estado.tom + (Number(a.intervalo) || 0)) % 12,
    qualidade: Teoria.ACORDES[a.qualidade] ? a.qualidade : 'maj7',
    tempos: Teoria.temposDe(a),
    baixo: Number.isInteger(a.baixo) ? (estado.tom + a.baixo) % 12 : null,
  })));
  if (m.ritmo) estado.ritmo = normalizarRitmo(m.ritmo);
  estado.compassoSel = 0;
  estado.barraMel = 0;
  els.preset.value = id;
  els.excluirPreset.hidden = false;
  ajustarMelodia();
  sincronizarControles();
  salvar();
}

// --- progressões do usuário ---------------------------------------------
// Guardadas em relação ao tom (intervalos), então funcionam em qualquer tom.

const MEUS = 'teclado-sonoro:progressoes:v1';

function lerMeus() {
  try {
    const m = JSON.parse(localStorage.getItem(MEUS));
    return Array.isArray(m) ? m : [];
  } catch { return []; }
}

function gravarMeus(lista) {
  try { localStorage.setItem(MEUS, JSON.stringify(lista)); } catch { /* bloqueado */ }
}

function atualizarPresets(sel) {
  const atual = sel !== undefined ? sel : els.preset.value;
  const meus = lerMeus();
  els.preset.innerHTML = '<option value="">personalizado</option>'
    + '<optgroup label="prontas">'
    + Object.entries(PRESETS).map(([id, p]) => `<option value="${id}">${p.nome}</option>`).join('')
    + '</optgroup>'
    + (meus.length
      ? '<optgroup label="minhas">'
        + meus.map((m) => `<option value="meu:${m.id}">★ ${escapar(m.nome)}</option>`).join('')
        + '</optgroup>'
      : '');
  els.preset.value = [...els.preset.options].some((o) => o.value === atual) ? atual : '';
  els.excluirPreset.hidden = !els.preset.value.startsWith('meu:');
}

// Junta progressões vindas de um arquivo às já salvas (mesmo id não duplica).
function importarMeus(lista) {
  if (!Array.isArray(lista)) return 0;
  const meus = lerMeus();
  const ids = new Set(meus.map((m) => String(m.id)));
  let novas = 0;
  lista.forEach((m) => {
    if (!m || typeof m !== 'object' || !Array.isArray(m.acordes) || !m.acordes.length) return;
    const id = String(m.id || Date.now() + novas);
    if (ids.has(id)) return;
    ids.add(id);
    meus.push({
      id,
      nome: String(m.nome || 'importada').slice(0, 40),
      escala: Teoria.ESCALAS[m.escala] ? m.escala : 'major',
      acordes: m.acordes.slice(0, MAX_ACORDES).map((a) => ({
        intervalo: Math.min(11, Math.max(0, Number(a && a.intervalo) || 0)),
        qualidade: Teoria.ACORDES[a && a.qualidade] ? a.qualidade : 'maj7',
        tempos: Teoria.temposDe(a),
        baixo: a && Number.isInteger(a.baixo) && a.baixo >= 0 && a.baixo <= 11 ? a.baixo : null,
      })),
      ritmo: m.ritmo ? normalizarRitmo(m.ritmo) : null,
    });
    novas += 1;
  });
  if (novas) gravarMeus(meus);
  return novas;
}

function salvarPreset() {
  const meus = lerMeus();
  const nome = window.prompt('Nome da progressão', `minha ${meus.length + 1}`);
  if (!nome) return;
  const id = String(Date.now());
  meus.push({
    id,
    nome: nome.slice(0, 40),
    escala: estado.escala,
    acordes: estado.progressao.map((c) => ({
      intervalo: ((c.root - estado.tom) % 12 + 12) % 12,
      qualidade: c.qualidade,
      tempos: Teoria.temposDe(c),
      baixo: Number.isInteger(c.baixo) ? ((c.baixo - estado.tom) % 12 + 12) % 12 : null,
    })),
    ritmo: { ...estado.ritmo, passos: [...estado.ritmo.passos] },
  });
  gravarMeus(meus);
  atualizarPresets(`meu:${id}`);
  avisarSalvo('progressão salva ✓');
}

function excluirPreset() {
  const v = els.preset.value;
  if (!v.startsWith('meu:')) return;
  if (!window.confirm('Excluir esta progressão do menu?')) return;
  gravarMeus(lerMeus().filter((m) => `meu:${m.id}` !== v));
  atualizarPresets('');
  avisarSalvo('progressão excluída');
}
