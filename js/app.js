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

  const measurerPanel = document.getElementById('measurer-panel');
  const resultsPanel = document.getElementById('results-panel');
  const pointerStatus = document.getElementById('pointer-status');
  const activeZoneBadge = document.getElementById('active-zone-badge');
  const instructionText = document.getElementById('instruction-text');

  const inputHeight = document.getElementById('input-height');
  const inputWeight = document.getElementById('input-weight');
  const btnTap = document.getElementById('btn-tap');

  let selectedZone = null;
  let gender = 'F';
  let direction = 'LR';
  let tapStage = 0;

  setTimeout(hideSplash, 200);

  // Проверка готовности параметров для разблокировки верхнего замеряльщика
  const checkReadyToMeasure = () => {
    const h = Number(inputHeight.value);
    const w = Number(inputWeight.value);
    const validParams = h >= 130 && h <= 220 && w >= 35 && w <= 200;

    if (validParams && selectedZone) {
      measurerPanel.classList.remove('locked');
      btnTap.disabled = false;
      pointerStatus.innerText = '▲ Приложите верхним краем телефона к телу';
      activeZoneBadge.innerText = sizeConfig.zones[selectedZone].name;
      if (tapStage === 0) resetTapUI();
    } else {
      measurerPanel.classList.add('locked');
      btnTap.disabled = true;
      btnTap.innerText = !validParams ? 'Укажите рост и вес ниже ↓' : 'Выберите зону замера ниже ↓';
      pointerStatus.innerText = 'Заполните параметры и выберите зону ниже';
    }
  };

  const resetTapUI = () => {
    tapStage = 0;
    const startSide = direction === 'LR' ? 'левому боку' : 'правому боку';
    const startLabel = direction === 'LR' ? 'Левый бок' : 'Правый бок';
    btnTap.innerText = `Тап 1: Старт (${startLabel})`;
    btnTap.className = 'btn btn-primary';
    document.getElementById('val-delta').innerText = '0°';
    document.getElementById('val-q1').innerText = '—';
    document.getElementById('val-q2').innerText = '—';
    document.getElementById('dot-2').setAttribute('fill', '#94a3b8');
    document.getElementById('dot-3').setAttribute('fill', '#94a3b8');
    document.getElementById('guide-progress').style.strokeDashoffset = 235;

    const zoneName = selectedZone ? sizeConfig.zones[selectedZone].name.toLowerCase() : 'телу';
    instructionText.innerHTML =
      `Приложите <strong>верхний край</strong> к <strong>${startSide}</strong> по линии «${zoneName}» и нажмите «Тап 1».`;
  };

  const applyDirectionUI = () => {
    const track = document.getElementById('guide-track');
    const prog = document.getElementById('guide-progress');
    const dot1 = document.getElementById('dot-1');
    const dot3 = document.getElementById('dot-3');
    const lbl1 = document.getElementById('label-1');
    const lbl3 = document.getElementById('label-3');

    if (direction === 'LR') {
      track.setAttribute('d', 'M 235,40 C 235,105 45,105 45,40');
      prog.setAttribute('d', 'M 235,40 C 235,105 45,105 45,40');
      dot1.setAttribute('cx', '235'); lbl1.setAttribute('x', '235'); lbl1.innerHTML = '1. Левый бок';
      dot3.setAttribute('cx', '45');  lbl3.setAttribute('x', '45');  lbl3.innerHTML = '3. Правый бок';
    } else {
      track.setAttribute('d', 'M 45,40 C 45,105 235,105 235,40');
      prog.setAttribute('d', 'M 45,40 C 45,105 235,105 235,40');
      dot1.setAttribute('cx', '45');  lbl1.setAttribute('x', '45');  lbl1.innerHTML = '1. Правый бок';
      dot3.setAttribute('cx', '235'); lbl3.setAttribute('x', '235'); lbl3.innerHTML = '3. Левый бок';
    }
    if (selectedZone && tapStage === 0) resetTapUI();
  };

  // Слушатели ввода роста и веса
  inputHeight.addEventListener('input', checkReadyToMeasure);
  inputWeight.addEventListener('input', checkReadyToMeasure);

  // Выбор пола
  document.querySelectorAll('.gender-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.gender-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      gender = btn.dataset.gender;
      if (Object.keys(engine.measurements).length > 0) renderResultsPanel();
    });
  });

  // Выбор зоны замера
  document.querySelectorAll('.zone-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.zone-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedZone = btn.dataset.zone;
      tapStage = 0;
      checkReadyToMeasure();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Направление (Л->П / П->Л)
  document.getElementById('dir-lr').addEventListener('click', () => {
    if (tapStage !== 0) return;
    direction = 'LR';
    document.getElementById('dir-lr').classList.add('active');
    document.getElementById('dir-rl').classList.remove('active');
    applyDirectionUI();
  });

  document.getElementById('dir-rl').addEventListener('click', () => {
    if (tapStage !== 0) return;
    direction = 'RL';
    document.getElementById('dir-rl').classList.add('active');
    document.getElementById('dir-lr').classList.remove('active');
    applyDirectionUI();
  });

  // 3-таповый замер
  btnTap.addEventListener('click', async () => {
    if (!selectedZone) return;

    // Инициализируем датчики по первому клику (требование iOS/Safari)
    if (!engine.sensorsReady) {
      try {
        await engine.initSensors((data) => {
          if (data.step === 0) return;
          document.getElementById('val-delta').innerText = data.currentArc + '°';
          if (data.step === 2) document.getElementById('val-q1').innerText = data.q1 + '°';

          const progressEl = document.getElementById('guide-progress');
          if (progressEl) {
            const ratio = Math.min(data.currentArc / 180, 1);
            progressEl.style.strokeDashoffset = 235 * (1 - ratio);
          }
        });
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    const endSide = direction === 'LR' ? 'правому боку' : 'левому боку';
    const endLabel = direction === 'LR' ? 'Правый бок' : 'Левый бок';

    if (tapStage === 0) {
      engine.tapStart();
      tapStage = 1;
      btnTap.innerText = 'Тап 2: Центр (1/4)';
      btnTap.className = 'btn btn-accent';
      document.getElementById('dot-2').setAttribute('fill', '#0a7cff');
      instructionText.innerHTML = 'Ведите телефон до <strong>середины (центра)</strong> и нажмите «Тап 2».';
    } else if (tapStage === 1) {
      engine.tapMid();
      tapStage = 2;
      document.getElementById('val-q1').innerText = engine.q1Angle + '°';
      btnTap.innerText = `Тап 3: Готово (${endLabel})`;
      btnTap.className = 'btn btn-primary';
      document.getElementById('dot-3').setAttribute('fill', '#0a7cff');
      instructionText.innerHTML = `Продолжайте до <strong>${endSide}</strong> и нажмите «Тап 3: Готово».`;
    } else {
      const h = Number(inputHeight.value);
      const w = Number(inputWeight.value);
      engine.tapFinish(selectedZone, gender, h, w);

      document.getElementById('val-q2').innerText = engine.q2Angle + '°';
      tapStage = 0;

      // Отмечаем кнопку зоны галочкой
      const zBtn = document.querySelector(`.zone-btn[data-zone="${selectedZone}"]`);
      if (zBtn) zBtn.classList.add('done');

      renderResultsPanel();
      resetTapUI();
    }
  });

  const renderResultsPanel = () => {
    resultsPanel.classList.remove('hidden');

    // 1. Сетка всех снятых мерок
    const grid = document.getElementById('metrics-grid');
    grid.innerHTML = '';
    Object.entries(engine.measurements).forEach(([key, cm]) => {
      const zName = sizeConfig.zones[key].name;
      grid.innerHTML += `
        <div class="metric-item">
          <div class="metric-label">${zName}</div>
          <div class="metric-val">${cm} см</div>
        </div>
      `;
    });

    // 2. Рекомендации по изделиям
    const recs = engine.getGarmentRecommendations(gender);
    const gBox = document.getElementById('garments-box');
    gBox.innerHTML = recs.map(r =>
      `<div class="garment-row"><strong>${r.title}:</strong> ${r.size}</div>`
    ).join('');

    // Подготовка формы калибровки под последнюю измеренную зону
    if (engine.lastMeasurement) {
      document.getElementById('calib-zone-name').innerText =
        sizeConfig.zones[engine.lastMeasurement.zoneKey].name;
      document.getElementById('calib-msg').innerText = '';
    }

    // Отправка во внешнюю витрину / Telegram
    window.parent.postMessage({
      type: 'MY_SIZE_RESULT',
      payload: { measurements: engine.measurements, recommendations: recs }
    }, '*');
  };

  // Открытие и сохранение калибровки
  document.getElementById('btn-open-calib').addEventListener('click', () => {
    document.getElementById('calib-form').classList.toggle('hidden');
  });

  document.getElementById('btn-save-calib').addEventListener('click', () => {
    const realCm = Number(document.getElementById('input-real-cm').value);
    const msgEl = document.getElementById('calib-msg');
    if (!realCm) return;

    const res = engine.submitCalibration(realCm);
    msgEl.style.color = res.ok ? '#059669' : '#dc2626';
    msgEl.innerText = res.msg;

    if (res.ok) {
      document.getElementById('input-real-cm').value = '';
      renderResultsPanel();
      }
});
})();
