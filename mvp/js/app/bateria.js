// Grades de ritmo: bateria, ritmo do acorde e a pintura arrastando (vale para todas as grades).
'use strict';

// --- pintura arrastando (melodia, bateria e ritmo) ----------------------

function iniciarPintura(tipo, valor) {
  pintura = { tipo, valor, mudou: false };
}

function marcarMudancaPintura() {
  if (pintura) pintura.mudou = true;
}

function terminarPintura() {
  if (!pintura) return;
  const mudou = pintura.mudou;
  pintura = null;
  if (mudou) salvar();
}

// --- bateria ------------------------------------------------------------

function montarBateria() {
  els.gradeBat.innerHTML = '';
  celulasBat.length = 0;
  INSTRUMENTOS.forEach((inst) => {
    const rotulo = document.createElement('button');
    rotulo.type = 'button';
    rotulo.className = 'rotulo-bat';
    rotulo.textContent = inst;
    rotulo.title = `ouvir ${inst}`;
    rotulo.addEventListener('click', () => Motor.tocarBateria(inst, 0.9));
    els.gradeBat.appendChild(rotulo);

    for (let passo = 0; passo < PASSOS; passo++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `celula bat ${inst}`;
      b.dataset.inst = inst;
      b.dataset.passo = String(passo);
      b.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        const ligar = !estado.bateria[inst][passo];
        iniciarPintura('bateria', ligar);
        definirCelulaBat(inst, passo, ligar);
        if (ligar) Motor.tocarBateria(inst, 0.9);
      });
      b.addEventListener('pointerenter', (ev) => {
        if (!pintura || pintura.tipo !== 'bateria' || !(ev.buttons & 1)) return;
        definirCelulaBat(inst, passo, pintura.valor);
      });
      b.addEventListener('click', (ev) => {
        if (ev.detail !== 0) return;
        alternarBat(inst, passo);
      });
      els.gradeBat.appendChild(b);
      celulasBat.push(b);
    }
  });
  pintarBateria();
}

function pintarBateria() {
  celulasBat.forEach((c) => {
    const linha = estado.bateria[c.dataset.inst] || [];
    const ligada = !!linha[Number(c.dataset.passo)];
    c.classList.toggle('acesa', ligada);
    c.setAttribute('aria-pressed', String(ligada));
  });
  const igual = Object.entries(GROOVES).find(([, g]) =>
    INSTRUMENTOS.every((inst) => g[inst].every((v, i) => !!v === !!estado.bateria[inst][i])));
  els.batGroove.value = igual ? igual[0] : '';
}

function definirCelulaBat(inst, passo, ligado) {
  const linha = estado.bateria[inst];
  if (!linha) return false;
  if (!!linha[passo] === !!ligado) return false;
  linha[passo] = !!ligado;
  pintarBateria();
  Motor.configurar({ bateria: estado.bateria });
  marcarMudancaPintura();
  return true;
}

function alternarBat(inst, passo) {
  const ligar = !estado.bateria[inst][passo];
  definirCelulaBat(inst, passo, ligar);
  if (ligar) Motor.tocarBateria(inst, 0.9);
  salvar();
}

function definirBateria(nova) {
  estado.bateria = normalizarBateria(nova);
  pintarBateria();
  Motor.configurar({ bateria: estado.bateria });
  salvar();
}

function aplicarGroove(id) {
  const g = GROOVES[id];
  if (!g) return;
  estado.bateria = normalizarBateria(g);
  estado.swing = g.swing;
  els.swing.value = String(estado.swing);
  els.swingOut.textContent = String(estado.swing);
  pintarBateria();
  Motor.configurar({ bateria: estado.bateria, swing: estado.swing / 100 });
  salvar();
  avisarSalvo(`groove ${g.nome} ✓`);
}

// --- ritmo do acorde ----------------------------------------------------

function montarRitmo() {
  els.gradeRitmo.innerHTML = '';
  celulasRitmo.length = 0;
  const rotulo = document.createElement('div');
  rotulo.className = 'rotulo-bat';
  rotulo.textContent = 'acorde';
  els.gradeRitmo.appendChild(rotulo);
  for (let passo = 0; passo < PASSOS; passo++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'celula bat acorde';
    b.dataset.passo = String(passo);
    b.setAttribute('aria-label', `passo ${passo + 1}`);
    b.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const ligar = !estado.ritmo.passos[passo];
      iniciarPintura('ritmo', ligar);
      definirPassoRitmo(passo, ligar);
    });
    b.addEventListener('pointerenter', (ev) => {
      if (!pintura || pintura.tipo !== 'ritmo' || !(ev.buttons & 1)) return;
      definirPassoRitmo(passo, pintura.valor);
    });
    b.addEventListener('click', (ev) => {
      if (ev.detail !== 0) return;
      definirPassoRitmo(passo, !estado.ritmo.passos[passo]);
      salvar();
    });
    els.gradeRitmo.appendChild(b);
    celulasRitmo.push(b);
  }
}

function pintarRitmo() {
  celulasRitmo.forEach((c) => {
    const ligado = !!estado.ritmo.passos[Number(c.dataset.passo)];
    c.classList.toggle('acesa', ligado);
    c.setAttribute('aria-pressed', String(ligado));
  });
  const igual = Object.entries(RITMOS)
    .find(([, r]) => r.passos.every((v, i) => v === !!estado.ritmo.passos[i]));
  els.ritmoPadrao.value = igual ? igual[0] : '';
  els.toque.value = estado.ritmo.toque;
  els.gate.value = String(estado.ritmo.gate);
  els.gateOut.textContent = `${estado.ritmo.gate}%`;
}

function definirPassoRitmo(passo, ligado) {
  if (!!estado.ritmo.passos[passo] === !!ligado) return false;
  estado.ritmo.passos[passo] = !!ligado;
  pintarRitmo();
  Motor.configurar({ ritmo: ritmoMotor() });
  marcarMudancaPintura();
  return true;
}

function mudouRitmo() {
  pintarRitmo();
  Motor.configurar({ ritmo: ritmoMotor() });
  salvar();
}
