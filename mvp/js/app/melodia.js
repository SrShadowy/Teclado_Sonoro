// Melodia: a grade de 8 compassos, gravação ao vivo e os geradores de melodia e de esboço.
'use strict';

// --- grade de melodia ---------------------------------------------------

function montarGrade() {
  els.grade.innerHTML = '';
  celulas.length = 0;
  for (let linha = 7; linha >= 0; linha--) {
    const rotulo = document.createElement('div');
    rotulo.className = 'rotulo';
    rotulo.dataset.linha = String(linha);
    els.grade.appendChild(rotulo);
    rotulos[linha] = rotulo;
    for (let passo = 0; passo < PASSOS; passo++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'celula';
      b.dataset.linha = String(linha);
      b.dataset.passo = String(passo);
      b.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        const barra = estado.melodia[estado.barraMel];
        if (!barra) return;
        const ligada = barra[passo] === linha;
        iniciarPintura('melodia', ligada ? null : linha);
        definirCelula(linha, passo, !ligada);
        if (!ligada) Motor.tocarNota(midiDaLinha(linha), 0.8);
      });
      b.addEventListener('pointerenter', (ev) => {
        if (!pintura || pintura.tipo !== 'melodia' || !(ev.buttons & 1)) return;
        definirCelula(linha, passo, pintura.valor !== null);
      });
      b.addEventListener('click', (ev) => {
        if (ev.detail !== 0) return;
        alternarCelula(linha, passo);
      });
      els.grade.appendChild(b);
      celulas.push(b);
    }
  }
}

function montarPaginas() {
  els.paginas.innerHTML = '';
  for (let i = 0; i < 8; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pagina';
    b.textContent = String(i + 1);
    b.addEventListener('click', () => selecionarBarra(i));
    els.paginas.appendChild(b);
  }
}

function selecionarBarra(i) {
  estado.barraMel = i;
  const a = acordeDaBarra(i);
  if (a) estado.compassoSel = a.indice;
  sincronizarEditor();
  pintarGrade();
  atualizarDestaques();
}

function definirCelula(linha, passo, ligada) {
  const barra = estado.melodia[estado.barraMel];
  if (!barra) return false;
  const valor = ligada ? linha : null;
  if (barra[passo] === valor) return false;
  barra[passo] = valor;
  pintarGrade();
  aplicarMotor();
  marcarMudancaPintura();
  return true;
}

function alternarCelula(linha, passo) {
  const barra = estado.melodia[estado.barraMel];
  if (!barra) return;
  const ligada = barra[passo] !== linha;
  definirCelula(linha, passo, ligada);
  if (ligada) Motor.tocarNota(midiDaLinha(linha), 0.8);
  salvar();
}

function pintarGrade() {
  if (!estado.progressao.length || !estado.melodia.length) return;
  const barra = estado.melodia[estado.barraMel] || [];
  const indice = (acordeDaBarra(estado.barraMel) || { indice: 0 }).indice;
  const pcs = new Set(notasDoAcorde(indice).map(Teoria.pc));
  celulas.forEach((b) => {
    const linha = Number(b.dataset.linha);
    const passo = Number(b.dataset.passo);
    b.classList.toggle('acesa', barra[passo] === linha);
    b.classList.toggle('linha-acorde', pcs.has(Teoria.pc(midiDaLinha(linha))));
  });
  rotulos.forEach((el, linha) => {
    if (!el) return;
    el.textContent = Teoria.nome(midiDaLinha(linha));
    el.classList.toggle('linha-acorde', pcs.has(Teoria.pc(midiDaLinha(linha))));
  });
  [...els.paginas.children].forEach((b, i) => b.classList.toggle('sel', i === estado.barraMel));
  els.barraEdit.textContent = String(estado.barraMel + 1);
  // Pode haver mais de um acorde no compasso: mostra todos.
  const nomes = [];
  for (let t = 0; t < 4; t++) {
    const a = Teoria.acordeNoTempo(estado.progressao, estado.barraMel * 4 + t);
    if (a && (!nomes.length || nomes[nomes.length - 1].i !== a.indice)) nomes.push({ i: a.indice, n: nomeDoAcorde(a.indice) });
  }
  els.acordeEdit.textContent = nomes.map((x) => x.n).join(' · ');
  pintarPlayhead();
}

function pintarPlayhead(pos) {
  celulas.forEach((c) => c.classList.remove('agora'));
  celulasBat.forEach((c) => c.classList.remove('agora'));
  celulasRitmo.forEach((c) => c.classList.remove('agora'));
  if (!estado.tocando) return;
  const p = pos || Motor.posicaoAtual(PASSOS);
  if (!p) return;
  if (p.barra % 8 === estado.barraMel) {
    celulas.forEach((c) => {
      if (Number(c.dataset.passo) === p.passo) c.classList.add('agora');
    });
  }
  celulasBat.forEach((c) => {
    if (Number(c.dataset.passo) === p.passo) c.classList.add('agora');
  });
  celulasRitmo.forEach((c) => {
    if (Number(c.dataset.passo) === p.passo) c.classList.add('agora');
  });
}

function repetirBarra() {
  const origem = estado.melodia[estado.barraMel];
  if (!origem) return;
  estado.melodia = estado.melodia.map(() => [...origem]);
  pintarGrade();
  aplicarMotor();
  salvar();
}

function limparBarra() {
  const barra = estado.melodia[estado.barraMel];
  if (!barra) return;
  barra.fill(null);
  pintarGrade();
  aplicarMotor();
  salvar();
}

function gravarNota(linha) {
  const pos = Motor.posicaoAtual(PASSOS);
  if (!pos || !estado.melodia.length) return;
  const barra = pos.barra % 8;
  estado.barraMel = barra;
  const a = Teoria.acordeNoTempo(estado.progressao, (pos.barra * 16 + pos.passo) / 4);
  if (a) estado.compassoSel = a.indice;
  estado.melodia[barra][pos.passo] = linha;
  sincronizarEditor();
  pintarGrade();
  aplicarMotor();
  salvar();
}

// --- geradores ----------------------------------------------------------

function linhasDoAcorde(indice) {
  const pcs = new Set(notasDoAcorde(indice).map(Teoria.pc));
  const linhas = [];
  for (let l = 0; l < 8; l++) if (pcs.has(Teoria.pc(midiDaLinha(l)))) linhas.push(l);
  return linhas.length ? linhas : [0, 2, 4, 6];
}

function gerarMelodia() {
  const saida = [];
  let atual = 4;
  let celula = CELULAS_MELODIA[Math.floor(Math.random() * CELULAS_MELODIA.length)];

  for (let b = 0; b < 8; b++) {
    if (b % 2 === 0 || Math.random() < 0.3) {
      celula = CELULAS_MELODIA[Math.floor(Math.random() * CELULAS_MELODIA.length)];
    }
    const a = acordeDaBarra(b);
    const alvo = linhasDoAcorde(a ? a.indice : 0);
    const vizinhos = [];
    alvo.forEach((x) => {
      if (x > 0) vizinhos.push(x - 1);
      if (x < 7) vizinhos.push(x + 1);
    });

    const barra = Array(PASSOS).fill(null);
    celula.forEach((passo, k) => {
      let candidatos = alvo;
      if (k > 0 && Math.random() < 0.3) candidatos = [...new Set([...alvo, ...vizinhos])];
      let nota = candidatos[0];
      let melhor = Infinity;
      candidatos.forEach((x) => {
        let custo = Math.abs(x - atual);
        if (passo === 0) custo += Math.abs(x - 4) * 0.35;
        if (x === atual && k > 0) custo += 0.9;
        custo += Math.random() * 1.5;
        if (custo < melhor) { melhor = custo; nota = x; }
      });
      barra[passo] = nota;
      atual = nota;
    });
    saida.push(barra);
  }
  return saida;
}

function novaMelodia() {
  estado.melodia = gerarMelodia();
  pintarGrade();
  Motor.configurar({ melodia: melodiaMidi() });
  salvar();
  avisarSalvo('melodia nova ✓');
}

function gerarEsboco() {
  const modelo = ESBOCOS[Math.floor(Math.random() * ESBOCOS.length)];
  const graus = Teoria.ESCALAS[estado.escala].graus.length;
  estado.progressao = modelo.map((g) => {
    const rel = Teoria.acordeDoGrau(estado.escala, ((g % graus) + graus) % graus);
    return { root: (estado.tom + rel.root) % 12, qualidade: rel.qualidade, tempos: 4, baixo: null };
  });
  estado.progressao = limitarProgressao(estado.progressao);

  const grooves = Object.values(GROOVES);
  const g = grooves[Math.floor(Math.random() * grooves.length)];
  estado.bateria = normalizarBateria(g);
  estado.swing = g.swing;

  const ritmos = Object.values(RITMOS);
  const r = ritmos[Math.floor(Math.random() * ritmos.length)];
  estado.ritmo = { passos: [...r.passos], toque: estado.ritmo.toque, gate: estado.ritmo.gate };

  estado.compassoSel = 0;
  estado.barraMel = 0;
  estado.melodia = gerarMelodia();
  els.preset.value = '';
  els.excluirPreset.hidden = true;
  sincronizarControles();
  salvar();
  avisarSalvo(`esboço novo · ${g.nome} ✓`);
}
