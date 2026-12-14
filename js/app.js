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
  const phonePointer = document.getElementById('phone-pointer');
  const activeZoneBadge = document.getElementById('active-zone-badge');
  const dirAutoTag = document.getElementById('dir-auto-tag');
  const instructionText = document.getElementById('instruction-text');

  const inputHeight = document.getElementById('input-height');
  const inputWeight = document.getElementById('input-weight');
  const btnTap = document.getElementById('btn-tap');

  let selectedZone = null;
  let gender = 'F';
  let tapStage = 0;
  let lastAppliedDir = null;

  setTimeout(hideSplash, 200);

  const flashButton = () => {
    btnTap.classList.remove('btn-flash');
    void btnTap.offsetWidth;
    btnTap.classList.add('btn-flash');
  };

  const applyDirectionSVG = (dir) => {
    if (!dir || dir === lastAppliedDir) return;
    lastAppliedDir = dir;

    const track = document.getElementById('guide-track');
    const progQ1 = document.getElementById('guide-progress-q1');
    const progQ2 = document.getElementById('guide-progress-q2');
    const dot1 = document.getElementById('dot-1');
    const dot3 = document.getElementById('dot-3');
    const lbl1 = document.getElementById('label-1');
    const lbl3 = document.getElementById('label-3');

    if (dir === 'LR') {
      dirAutoTag.innerText = 'Левый бок → Правый';
      track.setAttribute('d', 'M 235,40 C 235,105 45,105 45,40');
      progQ1.setAttribute('d', 'M 235,40 C 235,72 190,89 140,89');
      progQ2.setAttribute('d', 'M 140,89 C 90,89 45,72 45,40');
      dot1.setAttribute('cx', '235'); lbl1.setAttribute('x', '235');
      dot3.setAttribute('cx', '45');  lbl3.setAttribute('x', '45');
    } else {
      dirAutoTag.innerText = 'Правый бок → Левый';
      track.setAttribute('d', 'M 45,40 C 45,105 235,105 235,40');
      progQ1.setAttribute('d', 'M 45,40 C 45,72 90,89 140,89');
      progQ2.setAttribute('d', 'M 140,89 C 190,89 235,72 235,40');
      dot1.setAttribute('cx', '45');  lbl1.setAttribute('x', '45');
      dot3.setAttribute('cx', '235'); lbl3.setAttribute('x', '235');
    }
  };

  const checkReadyToMeasure = (shouldScroll = false) => {
    const h = Number(inputHeight.value);
    const w = Number(inputWeight.value);
    const validParams = h >= 100 && h <= 250 && w >= 30 && w <= 250;


    if (validParams && selectedZone) {
      measurerPanel.classList.remove('hidden');
      phonePointer.classList.remove('hidden');
      activeZoneBadge.innerText = sizeConfig.zones[selectedZone].name;
      if (tapStage === 0) resetTapUI();
      if (shouldScroll) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else {
      measurerPanel.classList.add('hidden');
      phonePointer.classList.add('hidden');
    }
  };

  const resetTapUI = () => {
    tapStage = 0;
    lastAppliedDir = null;
    dirAutoTag.innerText = 'Авто-направление';
    btnTap.innerText = 'Тап 1: Старт (приложено к боку)';
    btnTap.className = 'btn btn-stage-0';
    document.getElementById('val-delta').innerText = '0°';
    document.getElementById('val-q1').innerText = '—';
    document.getElementById('val-q2').innerText = '—';
    document.getElementById('dot-2').setAttribute('fill', '#cbd5e1');
    document.getElementById('dot-3').setAttribute('fill', '#cbd5e1');

    const progQ1 = document.getElementById('guide-progress-q1');
    const progQ2 = document.getElementById('guide-progress-q2');
    if (progQ1) progQ1.style.strokeDashoffset = 118;
    if (progQ2) progQ2.style.strokeDashoffset = 118;

    const zoneName = selectedZone ? sizeConfig.zones[selectedZone].name.toLowerCase() : 'телу';
    instructionText.innerHTML =
      `Приложите <strong>верхний край</strong> к любому боку по линии «${zoneName}» и нажмите «Тап 1».`;
  };

  inputHeight.addEventListener('input', () => checkReadyToMeasure(false));
  inputWeight.addEventListener('input', () => checkReadyToMeasure(false));

  document.querySelectorAll('.gender-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.gender-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      gender = btn.dataset.gender;
      if (Object.keys(engine.measurements).length > 0) renderResultsPanel();
    });
  });

  document.querySelectorAll('.zone-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const h = Number(inputHeight.value);
      const w = Number(inputWeight.value);
      if (!h || h < 130 || h > 220 || !w || w < 35 || w > 200) {
        alert('Сначала укажите ваш рост (см) и вес (кг) выше.');
        inputHeight.focus();
        return;
      }

      document.querySelectorAll('.zone-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedZone = btn.dataset.zone;
      tapStage = 0;
      checkReadyToMeasure(true);
    });
  });

  btnTap.addEventListener('click', async () => {
    if (!selectedZone) return;

    if (!engine.sensorsReady) {
      try {
        await engine.initSensors((data) => {
          if (data.step === 0) return;
          if (data.detectedDir) applyDirectionSVG(data.detectedDir);

          document.getElementById('val-delta').innerText = data.currentArc + '°';

          const progQ1 = document.getElementById('guide-progress-q1');
          const progQ2 = document.getElementById('guide-progress-q2');

          if (data.step === 1 && progQ1) {
            // 1-я четверть (индиго): упирается ровно в точку середины (118) и не перескакивает её
            const ratio1 = Math.min(data.currentArc / 95, 1);
            progQ1.style.strokeDashoffset = 118 * (1 - ratio1);
          } else if (data.step === 2 && progQ2) {
            // 2-я четверть (изумрудная): идет от середины до противоположного бока
            document.getElementById('val-q1').innerText = data.q1 + '°';
            const arc2 = Math.max(0, data.currentArc - data.q1);
            const ratio2 = Math.min(arc2 / 95, 1);
            progQ2.style.strokeDashoffset = 118 * (1 - ratio2);
          }
        });
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    flashButton();

    if (tapStage === 0) {
      engine.tapStart();
      tapStage = 1;
      btnTap.innerText = 'Тап 2: Середина (1/4)';
      btnTap.className = 'btn btn-stage-1';
      document.getElementById('dot-2').setAttribute('fill', '#6366f1');
      instructionText.innerHTML = 'Ведите телефон до <strong>середины (центра)</strong> и нажмите «Тап 2».';
    } else if (tapStage === 1) {
      engine.tapMid();
      tapStage = 2;
      // Фиксируем полную заливку первой половины дуги
      const progQ1 = document.getElementById('guide-progress-q1');
      if (progQ1) progQ1.style.strokeDashoffset = 0;

      document.getElementById('val-q1').innerText = engine.q1Angle + '°';
      btnTap.innerText = 'Тап 3: Готово (Второй бок)';
      btnTap.className = 'btn btn-stage-2';
      document.getElementById('dot-3').setAttribute('fill', '#10b981');
      instructionText.innerHTML = 'Продолжайте вести до <strong>противоположного бока</strong> и нажмите «Тап 3».';
    } else {
      const h = Number(inputHeight.value);
      const w = Number(inputWeight.value);
      const res = engine.tapFinish(selectedZone, gender, h, w);

      document.getElementById('val-q2').innerText = engine.q2Angle + '°';
      tapStage = 0;

      const zBtn = document.querySelector(`.zone-btn[data-zone="${selectedZone}"]`);
      if (zBtn) {
        zBtn.classList.add('done');
        zBtn.innerText = `${sizeConfig.zones[selectedZone].name} · ${res.estimatedCm} см ✓`;
      }

      renderResultsPanel();
      resetTapUI();
    }
  });

  const renderResultsPanel = () => {
    resultsPanel.classList.remove('hidden');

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

    const recs = engine.getGarmentRecommendations(gender);
    const gBox = document.getElementById('garments-box');
    gBox.innerHTML = recs.map(r =>
      `<div class="garment-row"><strong>${r.title}:</strong> ${r.size}</div>`
    ).join('');

    if (engine.lastMeasurement) {
      document.getElementById('calib-zone-name').innerText =
        sizeConfig.zones[engine.lastMeasurement.zoneKey].name;
      document.getElementById('calib-msg').innerText = '';
    }

    window.parent.postMessage({
      type: 'MY_SIZE_RESULT',
      payload: { measurements: engine.measurements, recommendations: recs }
    }, '*');
  };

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
      const zKey = engine.lastMeasurement.zoneKey;
      const zBtn = document.querySelector(`.zone-btn[data-zone="${zKey}"]`);
      if (zBtn) zBtn.innerText = `${sizeConfig.zones[zKey].name} · ${realCm} см ✓`;
      renderResultsPanel();
    }
  });
})();

