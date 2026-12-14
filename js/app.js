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
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');
  const btnRecalc = document.getElementById('btn-recalc');
  const btnReset = document.getElementById('btn-reset');

  setTimeout(hideSplash, 200);

  const renderResult = (res) => {
    if (!res) return;
    document.getElementById('result-size').innerText = res.recommendedSize;
    document.getElementById('result-details').innerText =
      `Полный обхват: ~${res.estimatedBust} см (полудуга: ~${res.halfArcCm} см, угол: ${res.sweepAngle}°)`;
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
        document.getElementById('val-delta').innerText = data.deltaAlpha + '°';
        document.getElementById('val-beta').innerText = (engine.isRecording ? data.liveCurve : data.beta) + '°';

        const progressEl = document.getElementById('guide-progress');
        if (progressEl && engine.isRecording) {
          const maxLen = 235;
          const ratio = Math.min(data.deltaAlpha / 180, 1);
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

  btnStart.addEventListener('click', () => {
    engine.startSweep();
    btnStart.classList.add('hidden');
    btnStop.classList.remove('hidden');
    document.getElementById('instruction-text').innerHTML =
      'Плавно ведите <strong>верхним краем</strong> телефона по линии груди до <strong>другого бока</strong>.';
  });

  btnStop.addEventListener('click', () => {
    const h = Number(inputHeight.value);
    const w = Number(inputWeight.value);
    const res = engine.stopSweep(h, w);

    stepMeasure.classList.add('hidden');
    phonePointer.classList.add('hidden');
    stepResult.classList.remove('hidden');
    renderResult(res);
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
    stepResult.classList.add('hidden');
    stepMeasure.classList.remove('hidden');
    phonePointer.classList.remove('hidden');
    btnStop.classList.add('hidden');
    btnStart.classList.remove('hidden');
    const progressEl = document.getElementById('guide-progress');
    if (progressEl) progressEl.style.strokeDashoffset = 235;
    document.getElementById('instruction-text').innerHTML =
      'Держите телефон экраном вверх. Приложите <strong>верхний край</strong> к <strong>левому боку</strong> (под подмышкой) и нажмите «Старт».';
  });
})();
