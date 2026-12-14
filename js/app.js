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

  const btnPerm = document.getElementById('btn-permission');
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');
  const btnReset = document.getElementById('btn-reset');

  setTimeout(hideSplash, 200);

  btnPerm.addEventListener('click', async () => {
    try {
      await engine.initSensors((data) => {
        document.getElementById('val-delta').innerText = data.deltaAlpha + '°';
        document.getElementById('val-beta').innerText = (engine.isRecording ? data.liveCurve : data.beta) + '°';


        // Обновление SVG-дуги прогресса (от 0° до 180°)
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
      'Плавно ведите <strong>верхним краем</strong> телефона по линии груди к <strong>правому боку</strong> (пока синяя дуга не дойдет до конца).';
  });

  btnStop.addEventListener('click', () => {
    const h = Number(document.getElementById('input-height').value);
    const w = Number(document.getElementById('input-weight').value);
    const res = engine.stopSweep(h, w);

    stepMeasure.classList.add('hidden');
    phonePointer.classList.add('hidden');
    stepResult.classList.remove('hidden');

    document.getElementById('result-size').innerText = res.recommendedSize;
    document.getElementById('result-details').innerText =
      `Расчетный обхват груди: ~${res.estimatedBust} см (дуга: ${res.sweepAngle}°, изгиб: ${res.profileCurve}°)`;

    window.parent.postMessage({ type: 'MY_SIZE_RESULT', payload: res }, '*');

    if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) {
      const tg = window.Telegram.WebApp;
      tg.MainButton.setText('Выбрать размер ' + res.recommendedSize);
      tg.MainButton.show();
      tg.MainButton.onClick(() => tg.sendData(JSON.stringify(res)));
    }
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
