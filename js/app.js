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

  let selectedMode = '180'; // '180' (Сама) или '360' (С подружкой)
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

  // Обновление картинок и текста в шторке-подсказке при смене режима
  const updateModeAssets = () => {
    const webpEl = document.getElementById('drawer-webp');
    const imgEl = document.getElementById('drawer-img');
    const capEl = document.getElementById('drawer-caption');
    const box180 = document.getElementById('svg-box-180');
    const box360 = document.getElementById('svg-box-360');

    if (selectedMode === '180') {
      webpEl.srcset = 'assets/mode-solo.webp';
      imgEl.src = 'assets/mode-solo.jpg';
      capEl.innerText = 'Держите телефон экраном вверх. Приложите верхний край к боку (0°), отметьте центр (90°) и противоположный бок (180°).';
      box180.classList.remove('hidden');
      box360.classList.add('hidden');
      dirAutoTag.innerText = '180° · 3 точки';
    } else {
      webpEl.srcset = 'assets/mode-duo.webp';
      imgEl.src = 'assets/mode-duo.jpg';
      capEl.innerText = 'Попросите подругу обвести телефон верхним торцом вокруг выбранной зоны на полный круг (360°), нажимая кнопку в 4 точках.';
      box180.classList.add('hidden');
      box360.classList.remove('hidden');
      dirAutoTag.innerText = '360° · 4 точки';
    }
  };

  const applyDirectionSVG180 = (dir) => {
    if (selectedMode !== '180' || !dir || dir === lastAppliedDir) return;
    lastAppliedDir = dir;

    const track = document.getElementById('guide-track');
    const progQ1 = document.getElementById('guide-progress-q1');
    const progQ2 = document.getElementById('guide-progress-q2');
    const dot1 = document.getElementById('dot-1');
    const dot3 = document.getElementById('dot-3');
    const lbl1 = document.getElementById('label-1');
    const lbl3 = document.getElementById('label-3');

    if (dir === 'LR') {
      track.setAttribute('d', 'M 235,40 C 235,105 45,105 45,40');
      progQ1.setAttribute('d', 'M 235,40 C 235,72 190,89 140,89');
      progQ2.setAttribute('d', 'M 140,89 C 90,89 45,72 45,40');
      dot1.setAttribute('cx', '235'); lbl1.setAttribute('x', '235');
      dot3.setAttribute('cx', '45');  lbl3.setAttribute('x', '45');
    } else {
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
      updateModeAssets();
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
    btnTap.className = 'btn btn-stage-0';
    document.getElementById('val-delta').innerText = '0°';

    const zoneName = selectedZone ? sizeConfig.zones[selectedZone].name.toLowerCase() : 'телу';

    if (selectedMode === '180') {
      btnTap.innerText = 'Тап 1: Старт (приложено к боку)';
      document.getElementById('telemetry-sectors').innerHTML = 'Четверти: <strong id="val-q1">—</strong> / <strong id="val-q2">—</strong>';
      document.getElementById('dot-2').setAttribute('fill', '#cbd5e1');
      document.getElementById('dot-3').setAttribute('fill', '#cbd5e1');
      document.getElementById('guide-progress-q1').style.strokeDashoffset = 118;
      document.getElementById('guide-progress-q2').style.strokeDashoffset = 118;
      instructionText.innerHTML =
        `Приложите <strong>верхний край</strong> к любому боку по линии «${zoneName}» и нажмите «Тап 1».`;
    } else {
      btnTap.innerText = 'Тап 1: Старт круга (0°)';
      document.getElementById('telemetry-sectors').innerHTML = 'Сектора: <strong id="val-sectors">—</strong>';
      ['rdot-2', 'rdot-3', 'rdot-4'].forEach(id => document.getElementById(id).setAttribute('fill', '#cbd5e1'));
      ['ring-q1', 'ring-q2', 'ring-q3', 'ring-q4'].forEach(id => document.getElementById(id).style.strokeDashoffset = 88);
      instructionText.innerHTML =
        `Приложите <strong>верхний край</strong> к стартовой точке по линии «${zoneName}» и нажмите «Тап 1».`;
    }
  };

  // Выбор карточек режима (Сама 180° / С подружкой 360°)
  document.querySelectorAll('.mode-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('.mode-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selectedMode = card.dataset.mode;
      tapStage = 0;
      if (selectedZone) checkReadyToMeasure(false);
    });
  });

  // Шторка-подсказка "? Схема" внутри замеряльщика
  document.getElementById('btn-toggle-help').addEventListener('click', () => {
    document.getElementById('inline-help-drawer').classList.toggle('hidden');
  });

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
      if (!h || h < 100 || h > 250 || !w || w < 30 || w > 250) {
        alert('Сначала укажите ваш рост (100–250 см) и вес (30–250 кг).');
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
          document.getElementById('val-delta').innerText = data.currentArc + '°';

          if (selectedMode === '180') {
            if (data.detectedDir) applyDirectionSVG180(data.detectedDir);
            const progQ1 = document.getElementById('guide-progress-q1');
            const progQ2 = document.getElementById('guide-progress-q2');
            if (data.step === 1 && progQ1) {
              progQ1.style.strokeDashoffset = 118 * (1 - Math.min(data.sectorArc / 95, 1));
            } else if (data.step === 2 && progQ2) {
              progQ2.style.strokeDashoffset = 118 * (1 - Math.min(data.sectorArc / 95, 1));
            }
          } else {
            // Анимация 4 секторов круга 360°
            const ringId = `ring-q${data.step}`;
            const ringEl = document.getElementById(ringId);
            if (ringEl) {
              ringEl.style.strokeDashoffset = 88 * (1 - Math.min(data.sectorArc / 95, 1));
            }
          }
        });
      } catch (err) {
        alert(err.message);
        return;
      }
    }

    flashButton();

    if (selectedMode === '180') {
      // --- СЦЕНАРИЙ 180° (3 ТАПА) ---
      if (tapStage === 0) {
        engine.tapStart('180');
        tapStage = 1;
        btnTap.innerText = 'Тап 2: Середина (90°)';
        btnTap.className = 'btn btn-stage-1';
        document.getElementById('dot-2').setAttribute('fill', '#6366f1');
        instructionText.innerHTML = 'Ведите телефон до <strong>середины (центра)</strong> и нажмите «Тап 2».';
      } else if (tapStage === 1) {
        const q1 = engine.tapCheckpoint();
        tapStage = 2;
        document.getElementById('guide-progress-q1').style.strokeDashoffset = 0;
        document.getElementById('val-q1').innerText = q1 + '°';
        btnTap.innerText = 'Тап 3: Готово (180° · Второй бок)';
        btnTap.className = 'btn btn-stage-2';
        document.getElementById('dot-3').setAttribute('fill', '#10b981');
        instructionText.innerHTML = 'Продолжайте вести до <strong>противоположного бока</strong> и нажмите «Тап 3».';
      } else {
        finishMeasurement();
      }
    } else {
      // --- СЦЕНАРИЙ 360° (4 ТАПА С ПОДРУЖКОЙ) ---
      if (tapStage === 0) {
        engine.tapStart('360');
        tapStage = 1;
        btnTap.innerText = 'Тап 2: Четверть круга (90°)';
        btnTap.className = 'btn btn-stage-1';
        document.getElementById('rdot-2').setAttribute('fill', '#6366f1');
        instructionText.innerHTML = 'Ведите по контуру до <strong>первой четверти (90°)</strong> и нажмите «Тап 2».';
      } else if (tapStage === 1) {
        engine.tapCheckpoint();
        tapStage = 2;
        document.getElementById('ring-q1').style.strokeDashoffset = 0;
        document.getElementById('val-sectors').innerText = engine.sectors.join('° / ') + '°';
        btnTap.innerText = 'Тап 3: Половина круга (180°)';
        btnTap.className = 'btn btn-stage-3';
        document.getElementById('rdot-3').setAttribute('fill', '#8b5cf6');
        instructionText.innerHTML = 'Ведите дальше до <strong>противоположной стороны (180°)</strong> и нажмите «Тап 3».';
      } else if (tapStage === 2) {
        engine.tapCheckpoint();
        tapStage = 3;
        document.getElementById('ring-q2').style.strokeDashoffset = 0;
        document.getElementById('val-sectors').innerText = engine.sectors.join('° / ') + '°';
        btnTap.innerText = 'Тап 4: Замкнуть круг (360°)';
        btnTap.className = 'btn btn-stage-2';
        document.getElementById('rdot-4').setAttribute('fill', '#10b981');
        instructionText.innerHTML = 'Завершите полный круг до <strong>точки старта (360°)</strong> и нажмите «Тап 4».';
      } else {
        finishMeasurement();
      }
    }
  });

  const finishMeasurement = () => {
    const h = Number(inputHeight.value);
    const w = Number(inputWeight.value);
    const res = engine.tapFinish(selectedZone, gender, h, w);

    tapStage = 0;
    const zBtn = document.querySelector(`.zone-btn[data-zone="${selectedZone}"]`);
    if (zBtn) {
      zBtn.classList.add('done');
      zBtn.innerText = `${sizeConfig.zones[selectedZone].name} · ${res.estimatedCm} см ✓`;
    }

    renderResultsPanel();
    resetTapUI();
  };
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
