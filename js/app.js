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
    alert('Не удалось загрузить файл размерной сетки (data/size-chart.json). Проверьте его наличие в репозитории.');
    return;
  }

  const engine = new BodyMeasureEngine(sizeConfig);

  const stepIntro = document.getElementById('step-intro');
  const stepMeasure = document.getElementById('step-measure');
  const stepResult = document.getElementById('step-result');

  const btnPerm = document.getElementById('btn-permission');
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');
  const btnReset = document.getElementById('btn-reset');

  setTimeout(hideSplash, 200);

  btnPerm.addEventListener('click', async () => {
    try {
      await engine.initSensors((data) => {
        document.getElementById('val-alpha').innerText = data.alpha + '°';
        document.getElementById('val-beta').innerText = data.beta + '°';
        document.getElementById('val-delta').innerText = data.deltaAlpha + '°';

        // Обновление SVG-дуги прогресса (от 0° до 90°)
        const progressEl = document.getElementById('guide-progress');
        if (progressEl && engine.isRecording) {
          const maxLen = 105;
          const ratio = Math.min(data.deltaAlpha / 90, 1);
          progressEl.style.strokeDashoffset = maxLen * (1 - ratio);
        }
      });
      stepIntro.classList.add('hidden');
      stepMeasure.classList.remove('hidden');
    } catch (err) {
      alert(err.message);
    }
  });


  btnStart.addEventListener('click', () => {
    engine.startSweep();
    btnStart.classList.add('hidden');
    btnStop.classList.remove('hidden');
    document.getElementById('instruction-text').innerText =
      'Плавно ведите телефон по телу вбок до подмышки (поворот ~90°) и нажмите кнопку ниже.';
  });

  btnStop.addEventListener('click', () => {
    const h = Number(document.getElementById('input-height').value);
    const w = Number(document.getElementById('input-weight').value);
    const res = engine.stopSweep(h, w);

    stepMeasure.classList.add('hidden');
    stepResult.classList.remove('hidden');

    document.getElementById('result-size').innerText = res.recommendedSize;
    document.getElementById('result-details').innerText =
      `Расчетный обхват: ~${res.estimatedBust} см (дуга: ${res.sweepAngle}°, профиль: ${res.profileCurve}°)`;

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
    btnStop.classList.add('hidden');
    btnStart.classList.remove('hidden');
    const progressEl = document.getElementById('guide-progress');
    if (progressEl) progressEl.style.strokeDashoffset = 105;
    document.getElementById('instruction-text').innerText =
      'Приложите телефон боковой гранью к центру грудины (между грудью) и нажмите «Старт».';
  });

})();
