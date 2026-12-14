// Início: pads, tom/escala, transporte (tocar/gravar), atalhos de teclado e a montagem da página.
// É o último script: só aqui o código roda de fato, quando todos os outros já carregaram.
'use strict';

// --- pads ---------------------------------------------------------------

function acender(i) {
  const b = pady[i];
  b.classList.add('tocando');
  clearTimeout(apagar[i]);
  apagar[i] = setTimeout(() => b.classList.remove('tocando'), 120);
}

function tocar(i, vel) {
  const base = midiDaLinha(i);
  const midi = estado.seguro ? Teoria.maisProximo(base, notasDoAcorde(indiceAcorde())) : base;
  Motor.tocarNota(midi, vel);
  if (estado.rec && estado.tocando) gravarNota(i);
}

function montarPads() {
  for (let i = 0; i < 8; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pad';
    b.innerHTML = `<span class="tecla">${TECLAS_INV[i]}</span><span class="nota"></span><span class="grau"></span>`;
    b.title = `${TECLAS_INV[i]} · ${CORES[i]}`;
    b.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      acender(i);
      tocar(i, 0.9);
    });
    b.addEventListener('pointerup', () => b.classList.remove('tocando'));
    b.addEventListener('pointerleave', () => b.classList.remove('tocando'));
    b.addEventListener('pointercancel', () => b.classList.remove('tocando'));
    b.addEventListener('click', (ev) => {
      if (ev.detail === 0) { acender(i); tocar(i, 0.9); }
    });
    els.pads.appendChild(b);
    pady.push(b);
  }
}

function atualizarDestaques() {
  if (!estado.progressao.length) return;
  const idx = indiceAcorde();
  const pcs = new Set(notasDoAcorde(idx).map(Teoria.pc));
  pady.forEach((b, i) => {
    b.classList.toggle('no-acorde', pcs.has(Teoria.pc(midiDaLinha(i))));
  });
  chips.forEach((c, i) => {
    c.classList.toggle('atual', i === idx);
    c.classList.toggle('sel', i === estado.compassoSel);
  });
  els.pads.classList.toggle('seguro', estado.seguro);
  marcarPaleta();
}

function atualizarPads() {
  const graus = Teoria.ESCALAS[estado.escala].graus.length;
  pady.forEach((b, i) => {
    b.querySelector('.nota').textContent = Teoria.nome(midiDaLinha(i));
    b.querySelector('.grau').textContent = `grau ${(i % graus) + 1}`;
  });
  atualizarDestaques();
}

// --- tom, escala e sincronização ----------------------------------------

function aplicarEscala() {
  const novoTom = Number(els.tom.value);
  const delta = novoTom - estado.tom;
  estado.tom = novoTom;
  if (delta !== 0) {
    estado.progressao.forEach((c) => {
      c.root = ((c.root + delta) % 12 + 12) % 12;
    });
  }
  estado.escala = els.escala.value;
  estado.oitava = Number(els.oitava.value);
  aplicarMotor();
  atualizarPads();
  montarTrilha();
  sincronizarEditor();
  pintarGrade();
  salvar();
}

function sincronizarControles() {
  els.tom.value = String(estado.tom);
  els.escala.value = estado.escala;
  els.oitava.value = String(estado.oitava);
  els.bpm.value = String(estado.bpm);
  els.bpmOut.textContent = String(estado.bpm);
  els.swing.value = String(estado.swing);
  els.swingOut.textContent = String(estado.swing);
  aplicarMotor();
  atualizarPads();
  montarTrilha();
  sincronizarEditor();
  pintarGrade();
  pintarBateria();
  pintarRitmo();
}

// --- transporte ---------------------------------------------------------

function atualizarBotao() {
  els.play.setAttribute('aria-pressed', String(estado.tocando));
  els.play.textContent = estado.tocando ? '■ parar' : '▶ tocar';
  els.rec.setAttribute('aria-pressed', String(estado.rec));
  els.rec.textContent = estado.rec ? '● gravando' : '● gravar';
  els.mascote.classList.toggle('tocando', estado.tocando);
  els.nyanTela.classList.toggle('ativo', estado.tocando);
}

async function alternar() {
  if (iniciando) return;
  if (estado.tocando) {
    Motor.parar();
    estado.tocando = false;
    atualizarBotao();
    pintarPlayhead();
    atualizarDestaques();
    return;
  }
  iniciando = true;
  try {
    aplicarMotor();
    await Motor.iniciar();
    estado.tocando = true;
    ultimoBar = -2;
    ultimaPos = '';
    atualizarBotao();
    requestAnimationFrame(laco);
  } finally {
    iniciando = false;
  }
}

function alternarRec() {
  estado.rec = !estado.rec;
  if (estado.rec && !estado.tocando) alternar();
  atualizarBotao();
}

function laco() {
  if (!estado.tocando) return;
  const b = Motor.acordeAtual();
  if (b !== ultimoBar) { ultimoBar = b; atualizarDestaques(); }
  const pos = Motor.posicaoAtual(PASSOS);
  const chave = pos ? `${pos.barra % 8}:${pos.passo}` : '';
  if (chave !== ultimaPos) {
    ultimaPos = chave;
    pintarPlayhead(pos);
  }
  requestAnimationFrame(laco);
}

// --- eventos e início ---------------------------------------------------

function ligar() {
  els.play.addEventListener('click', alternar);
  els.rec.addEventListener('click', alternarRec);

  els.bpm.addEventListener('input', () => {
    estado.bpm = Number(els.bpm.value);
    els.bpmOut.textContent = String(estado.bpm);
    Motor.configurar({ bpm: estado.bpm });
    salvar();
  });

  els.volume.addEventListener('input', () => Motor.definirVolume(Number(els.volume.value) / 100));

  els.swing.addEventListener('input', () => {
    estado.swing = Number(els.swing.value);
    els.swingOut.textContent = String(estado.swing);
    Motor.configurar({ swing: estado.swing / 100 });
    salvar();
  });

  els.batGroove.addEventListener('change', () => {
    if (els.batGroove.value) aplicarGroove(els.batGroove.value);
  });
  els.batLimpar.addEventListener('click', () => definirBateria({
    bumbo: Array(PASSOS).fill(false),
    caixa: Array(PASSOS).fill(false),
    chimbal: Array(PASSOS).fill(false),
  }));

  els.gerarMelodia.addEventListener('click', novaMelodia);
  els.gerarEsboco.addEventListener('click', gerarEsboco);
  els.desfazer.addEventListener('click', desfazer);
  els.refazer.addEventListener('click', refazer);

  els.seguro.addEventListener('change', () => {
    estado.seguro = els.seguro.checked;
    els.pads.classList.toggle('seguro', estado.seguro);
  });

  els.tom.addEventListener('change', aplicarEscala);
  els.escala.addEventListener('change', aplicarEscala);
  els.oitava.addEventListener('change', aplicarEscala);
  els.preset.addEventListener('change', () => aplicarPreset(els.preset.value));
  els.raiz.addEventListener('change', editarAcorde);
  els.qualidade.addEventListener('change', editarAcorde);
  els.duracao.addEventListener('change', editarAcorde);
  els.baixo.addEventListener('change', editarAcorde);
  els.salvarPreset.addEventListener('click', salvarPreset);
  els.excluirPreset.addEventListener('click', excluirPreset);

  els.ritmoPadrao.addEventListener('change', () => {
    const r = RITMOS[els.ritmoPadrao.value];
    if (r) { estado.ritmo.passos = [...r.passos]; mudouRitmo(); }
  });
  els.toque.addEventListener('change', () => { estado.ritmo.toque = els.toque.value; mudouRitmo(); });
  els.gate.addEventListener('input', () => { estado.ritmo.gate = Number(els.gate.value); mudouRitmo(); });

  els.addCompasso.addEventListener('click', adicionarCompasso);
  els.rmCompasso.addEventListener('click', removerCompasso);
  els.moverEsq.addEventListener('click', () => moverCompasso(-1));
  els.moverDir.addEventListener('click', () => moverCompasso(1));

  els.banco.addEventListener('change', () => {
    const id = els.banco.value;
    if (!id) { bancoSelId = ''; return; }
    abrirIdeia(id);
  });
  els.salvarIdeia.addEventListener('click', salvarIdeia);
  els.novaIdeia.addEventListener('click', novaIdeia);
  els.excluirIdeia.addEventListener('click', excluirIdeia);

  els.repetir.addEventListener('click', repetirBarra);
  els.limparBarra.addEventListener('click', limparBarra);
  els.exportar.addEventListener('click', exportar);
  els.importarBtn.addEventListener('click', () => els.arquivo.click());
  els.arquivo.addEventListener('change', () => {
    const f = els.arquivo.files && els.arquivo.files[0];
    if (f) importarArquivo(f);
    els.arquivo.value = '';
  });
  els.apagar.addEventListener('click', apagarTudo);

  document.addEventListener('pointerup', terminarPintura);
  document.addEventListener('pointercancel', terminarPintura);

  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey) {
      const k = ev.key.toLowerCase();
      if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); desfazer(); return; }
      if ((k === 'z' && ev.shiftKey) || k === 'y') { ev.preventDefault(); refazer(); return; }
    }
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const alvo = ev.target;
    const digitando = alvo && (alvo.tagName === 'SELECT' || alvo.tagName === 'TEXTAREA'
      || (alvo.tagName === 'INPUT' && alvo.type === 'text'));
    if (digitando) return;
    if (ev.key === ' ') {
      if (alvo && alvo.tagName === 'BUTTON') return;
      ev.preventDefault();
      alternar();
      return;
    }
    const i = TECLAS[ev.key.toLowerCase()];
    if (i !== undefined) {
      ev.preventDefault();
      acender(i);
      tocar(i, 0.9);
    }
  });
}

preencherSelects();
montarPads();
montarGrade();
montarPaginas();
montarBateria();
montarRitmo();
atualizarBanco();
if (carregar()) {
  els.preset.value = '';
  sincronizarControles();
} else {
  aplicarPreset('lofi');
}
reiniciarHistorico();
ligar();
Motor.definirVolume(Number(els.volume.value) / 100);
atualizarBotao();
