(async function initApp() {
  const response = await fetch('data/size-chart.json');
  const sizeConfig = await response.json();
  const engine = new BodyMeasureEngine(sizeConfig);

  const stepIntro = document.getElementById('step-intro');
  const stepMeasure = document.getElementById('step-measure');
  const stepResult = document.getElementById('step-result');

  const btnPerm = document.getElementById('btn-permission');
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');
  const btnReset = document.getElementById('btn-reset');

  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();
  }

  btnPerm.addEventListener('click', async () => {
    try {
      await engine.initSensors((data) => {
        document.getElementById('val-alpha').innerText = data.alpha + '°';
        document.getElementById('val-beta').innerText = data.beta + '°';
        document.getElementById('val-delta').innerText = data.deltaAlpha + '°';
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

    // Передача во внешнее окно (если встроено через iframe)
    window.parent.postMessage({ type: 'MY_SIZE_RESULT', payload: res }, '*');

    // Интеграция с Telegram Mini App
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
    document.getElementById('instruction-text').innerText =
      'Приложите телефон боковой гранью к центру грудины (между грудью) и нажмите «Старт».';
  });
})();
