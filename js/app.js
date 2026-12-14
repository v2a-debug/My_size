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

  let tapStage = 0; // 0 = ждет 1-й тап, 1 = ждет 2-й тап (центр), 2 = ждет 3-й тап (финиш)

  setTimeout(hideSplash, 200);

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
        if (data.step === 0) return; // В покое шкала не дергается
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
    } catch (err) {
      alert(err.message);
    }
  });

  btnTap.addEventListener('click', () => {
    if (tapStage === 0) {
      // Тап 1: Старт
      engine.tapStart();
      tapStage = 1;
      btnTap.innerText = 'Тап 2: Середина груди (1/4)';
      btnTap.className = 'btn btn-accent';
      document.getElementById('dot-2').setAttribute('fill', '#0a7cff');
      document.getElementById('instruction-text').innerHTML =
        'Ведите телефон по груди до <strong>середины (центра грудины)</strong> и нажмите «Тап 2».';
    } else if (tapStage === 1) {
      // Тап 2: Середина груди
      engine.tapMid();
      tapStage = 2;
      document.getElementById('val-q1').innerText = engine.q1Angle + '°';
      btnTap.innerText = 'Тап 3: Готово (Правый бок)';
      btnTap.className = 'btn btn-primary';
      document.getElementById('dot-3').setAttribute('fill', '#0a7cff');
      document.getElementById('instruction-text').innerHTML =
        'Продолжайте вести до <strong>правого бока</strong> и нажмите «Тап 3: Готово».';
    } else {
      // Тап 3: Финиш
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

    btnTap.innerText = 'Тап 1: Старт (Левый бок)';
    btnTap.className = 'btn btn-primary';
    document.getElementById('val-delta').innerText = '0°';
    document.getElementById('val-q1').innerText = '—';
    document.getElementById('val-q2').innerText = '—';
    document.getElementById('dot-2').setAttribute('fill', '#94a3b8');
    document.getElementById('dot-3').setAttribute('fill', '#94a3b8');

    const progressEl = document.getElementById('guide-progress');
    if (progressEl) progressEl.style.strokeDashoffset = 235;
    document.getElementById('instruction-text').innerHTML =
      'Приложите <strong>верхний край</strong> телефона к <strong>левому боку</strong> и нажмите «Тап 1: Старт».';
  });
})();
