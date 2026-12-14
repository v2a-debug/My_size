(async function initApp() {
  const hideSplash = () => {
    const splash = document.getElementById('splash-screen');
    if (splash) splash.classList.add('fade-out');
  };

  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
  }

  let sizeConfig;
  try {
    const response = await fetch('data/size-chart.json?v=' + Date.now());
    if (!response.ok) throw new Error('HTTP ' + response.status);
    sizeConfig = await response.json();
  } catch (e) {
    hideSplash();
    alert('Ошибка загрузки data/size-chart.json');
    return;
  }

  const engine = new BodyMeasureEngine(sizeConfig);

  const stepIntro = document.getElementById('step-intro');
  const stepMeasure = document.getElementById('step-measure');
  const stepResult = document.getElementById('step-result');
  const phonePointer = document.getElementById('phone-pointer');

  const inputHeight = document.getElementById('input-height');
  const inputWeight = document.getElementById('input-weight');
  const editHeight = document.getElementById('edit-height');
  const editWeight = document.getElementById('edit-weight');

  const btnPerm = document.getElementById('btn-permission');
  const btnTap = document.getElementById('btn-tap');
  const btnRecalc = document.getElementById('btn-recalc');
  const btnReset = document.getElementById('btn-reset');
  const dirLr = document.getElementById('dir-lr');
  const dirRl = document.getElementById('dir-rl');

  let tapStage = 0;
  let direction = 'LR'; // LR = от левого бока к правому, RL = от правого к левому

  setTimeout(hideSplash, 200);

  const applyDirectionUI = () => {
    const track = document.getElementById('guide-track');
    const prog = document.getElementById('guide-progress');
    const dot1 = document.getElementById('dot-1');
    const dot3 = document.getElementById('dot-3');
    const lbl1 = document.getElementById('label-1');
    const lbl3 = document.getElementById('label-3');

    if (direction === 'LR') {
      // Левый бок человека находится справа на экране -> ведем справа налево
      track.setAttribute('d', 'M 235,45 C 235,115 45,115 45,45');
      prog.setAttribute('d', 'M 235,45 C 235,115 45,115 45,45');
      dot1.setAttribute('cx', '235');
      lbl1.setAttribute('x', '235');
      lbl1.innerHTML = '1. Левый бок';
      dot3.setAttribute('cx', '45');
      lbl3.setAttribute('x', '45');
      lbl3.innerHTML = '3. Правый бок';
      btnTap.innerText = 'Тап 1: Старт (Левый бок)';
      document.getElementById('instruction-text').innerHTML =
        'Приложите <strong>верхний край</strong> телефона к <strong>левому боку</strong> и нажмите «Тап 1: Старт».';
    } else {
      // Правый бок человека находится слева на экране -> ведем слева направо
      track.setAttribute('d', 'M 45,45 C 45,115 235,115 235,45');
      prog.setAttribute('d', 'M 45,45 C 45,115 235,115 235,45');
      dot1.setAttribute('cx', '45');
      lbl1.setAttribute('x', '45');
      lbl1.innerHTML = '1. Правый бок';
      dot3.setAttribute('cx', '235');
      lbl3.setAttribute('x', '235');
      lbl3.innerHTML = '3. Левый бок';
      btnTap.innerText = 'Тап 1: Старт (Правый бок)';
      document.getElementById('instruction-text').innerHTML =
        'Приложите <strong>верхний край</strong> телефона к <strong>правому боку</strong> и нажмите «Тап 1: Старт».';
    }
  };

  dirLr.addEventListener('click', () => {
    if (tapStage !== 0) return;
    direction = 'LR';
    dirLr.classList.add('active');
    dirRl.classList.remove('active');
    applyDirectionUI();
  });

  dirRl.addEventListener('click', () => {
    if (tapStage !== 0) return;
    direction = 'RL';
    dirRl.classList.add('active');
    dirLr.classList.remove('active');
    applyDirectionUI();
  });

  const renderResult = (res) => {
    if (!res) return;
    document.getElementById('result-size').innerText = res.recommendedSize;
    document.getElementById('result-details').innerText =
      `Полный обхват: ~${res.estimatedBust} см (полудуга: ~${res.halfArcCm} см)`;
    document.getElementById('result-symmetry').innerText = res.symmetryNote;
    document.getElementById('result-base-params').innerText =
      `Расчет для параметров: рост ${res.heightCm} см, вес ${res.weightKg} кг`;

    editHeight.value = res.heightCm;
    editWeight.value = res.weightKg;

    window.parent.postMessage({ type: 'MY_SIZE_RESULT', payload: res }, '*');

    if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) {
      const tg = window.Telegram.WebApp;
      tg.MainButton.setText('Выбрать размер ' + res.recommendedSize);
      tg.MainButton.show();
      tg.MainButton.onClick(() => tg.sendData(JSON.stringify(res)));
    }
  };

  btnPerm.addEventListener('click', async () => {
    const h = Number(inputHeight.value);
    const w = Number(inputWeight.value);
    if (!h || h < 130 || h > 220 || !w || w < 35 || w > 200) {
      alert('Пожалуйста, укажите ваш реальный рост (в см) и вес (в кг).');
      return;
    }

    try {
      await engine.initSensors((data) => {
        if (data.step === 0) return;
        document.getElementById('val-delta').innerText = data.currentArc + '°';
        if (data.step === 2) {
          document.getElementById('val-q1').innerText = data.q1 + '°';
        }

        const progressEl = document.getElementById('guide-progress');
        if (progressEl) {
          const maxLen = 235;
          const ratio = Math.min(data.currentArc / 180, 1);
          progressEl.style.strokeDashoffset = maxLen * (1 - ratio);
        }
      });
      stepIntro.classList.add('hidden');
      stepMeasure.classList.remove('hidden');
      phonePointer.classList.remove('hidden');
      applyDirectionUI();
    } catch (err) {
      alert(err.message);
    }
  });

  btnTap.addEventListener('click', () => {
    const endSide = direction === 'LR' ? 'правому боку' : 'левому боку';
    const endSideLabel = direction === 'LR' ? 'Правый бок' : 'Левый бок';

    if (tapStage === 0) {
      engine.tapStart();
      tapStage = 1;
      btnTap.innerText = 'Тап 2: Середина груди (1/4)';
      btnTap.className = 'btn btn-accent';
      document.getElementById('dot-2').setAttribute('fill', '#0a7cff');
      document.getElementById('instruction-text').innerHTML =
        'Ведите телефон по груди до <strong>середины (центра грудины)</strong> и нажмите «Тап 2».';
    } else if (tapStage === 1) {
      engine.tapMid();
      tapStage = 2;
      document.getElementById('val-q1').innerText = engine.q1Angle + '°';
      btnTap.innerText = `Тап 3: Готово (${endSideLabel})`;
      btnTap.className = 'btn btn-primary';
      document.getElementById('dot-3').setAttribute('fill', '#0a7cff');
      document.getElementById('instruction-text').innerHTML =
        `Продолжайте вести до <strong>${endSide}</strong> и нажмите «Тап 3: Готово».`;
    } else {
      const h = Number(inputHeight.value);
      const w = Number(inputWeight.value);
      const res = engine.tapFinish(h, w);

      document.getElementById('val-q2').innerText = engine.q2Angle + '°';
      tapStage = 0;

      stepMeasure.classList.add('hidden');
      phonePointer.classList.add('hidden');
      stepResult.classList.remove('hidden');
      renderResult(res);
    }
  });

  btnRecalc.addEventListener('click', () => {
    const h = Number(editHeight.value);
    const w = Number(editWeight.value);
    if (!h || h < 130 || h > 220 || !w || w < 35 || w > 200) {
      alert('Укажите корректные рост и вес для пересчета.');
      return;
    }
    inputHeight.value = h;
    inputWeight.value = w;
    const res = engine.calculateResult(h, w);
    renderResult(res);
  });

  btnReset.addEventListener('click', () => {
    tapStage = 0;
    stepResult.classList.add('hidden');
    stepMeasure.classList.remove('hidden');
    phonePointer.classList.remove('hidden');

    btnTap.className = 'btn btn-primary';
    document.getElementById('val-delta').innerText = '0°';
    document.getElementById('val-q1').innerText = '—';
    document.getElementById('val-q2').innerText = '—';
    document.getElementById('dot-2').setAttribute('fill', '#94a3b8');
    document.getElementById('dot-3').setAttribute('fill', '#94a3b8');

    const progressEl = document.getElementById('guide-progress');
    if (progressEl) progressEl.style.strokeDashoffset = 235;
    applyDirectionUI();
  });
})();
