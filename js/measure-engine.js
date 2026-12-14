class BodyMeasureEngine {
  constructor(config) {
    this.config = config;
    this.sensorsReady = false;
    this.step = 0;
    this.smoothAlpha = null;
    this.smoothBeta = null;
    this.prevAlpha = null;
    this.accumulatedAngle = 0;
    this.signedAngle = 0;
    this.detectedDir = null; // Автоопределение: 'LR' или 'RL'

    this.q1Angle = 0;
    this.q2Angle = 0;
    this.maxBeta = -180;
    this.minBeta = 180;

    this.measurements = {};
    this.lastMeasurement = null;
    this.userOffsets = JSON.parse(localStorage.getItem('my_size_offsets') || '{}');
  }

  async initSensors(onUpdate) {
    if (this.sensorsReady) return;

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        throw new Error('Доступ к датчикам отклонен. Разрешите доступ в настройках браузера.');
      }
    }

    window.addEventListener('deviceorientation', (event) => {
      if (event.alpha === null) return;
      const rawAlpha = event.alpha;
      const rawBeta = event.beta || 0;

      if (this.smoothAlpha === null) {
        this.smoothAlpha = rawAlpha;
        this.smoothBeta = rawBeta;
        this.prevAlpha = rawAlpha;
        return;
      }

      let stepDiff = rawAlpha - this.prevAlpha;
      if (stepDiff > 180) stepDiff -= 360;
      if (stepDiff < -180) stepDiff += 360;
      this.prevAlpha = rawAlpha;

      if (Math.abs(stepDiff) < 0.45) stepDiff = 0;
      this.smoothBeta = this.smoothBeta * 0.8 + rawBeta * 0.2;

      if (this.step === 1 || this.step === 2) {
        this.accumulatedAngle += Math.abs(stepDiff);
        this.signedAngle += stepDiff;

        // Автоопределение направления при отклонении более чем на 6 градусов
        if (!this.detectedDir && Math.abs(this.signedAngle) >= 6) {
          this.detectedDir = this.signedAngle > 0 ? 'LR' : 'RL';
        }

        if (this.smoothBeta > this.maxBeta) this.maxBeta = this.smoothBeta;
        if (this.smoothBeta < this.minBeta) this.minBeta = this.smoothBeta;
      }

      if (onUpdate) {
        onUpdate({
          step: this.step,
          currentArc: Math.round(this.accumulatedAngle),
          detectedDir: this.detectedDir,
          q1: Math.round(this.q1Angle),
          q2: Math.round(this.q2Angle)
        });
      }
    }, true);

    this.sensorsReady = true;
  }

  tapStart() {
    this.step = 1;
    this.accumulatedAngle = 0;
    this.signedAngle = 0;
    this.detectedDir = null;
    this.q1Angle = 0;
    this.q2Angle = 0;
    this.maxBeta = this.smoothBeta || 0;
    this.minBeta = this.smoothBeta || 0;
  }


  tapMid() {
    this.q1Angle = Math.round(this.accumulatedAngle);
    this.step = 2;
  }

  tapFinish(zoneKey, gender, heightCm, weightKg) {
    const total = Math.round(this.accumulatedAngle);
    this.q2Angle = Math.max(0, total - this.q1Angle);
    this.step = 0;

    const profileCurve = Math.round(Math.abs(this.maxBeta - this.minBeta));
    const cal = this.config.calibration;

    const diffQ = Math.abs(this.q1Angle - this.q2Angle);
    const effectiveQuarterAngle = diffQ <= cal.symmetryToleranceDeg
      ? (this.q1Angle + this.q2Angle) / 2
      : (Math.abs(this.q1Angle - 90) <= Math.abs(this.q2Angle - 90) ? this.q1Angle : this.q2Angle);

    const anthroBase = this.getGostBaseline(zoneKey, gender, heightCm, weightKg);
    const arcFactor = effectiveQuarterAngle > 30 ? (effectiveQuarterAngle / 90) : 1;
    const shapeCorrection = (arcFactor - 1) * 16 + (profileCurve * cal.projectionFactor);

    // Применяем персональную калибровку пользователя, если она ранее сохранялась
    const personalOffset = this.userOffsets[zoneKey] || 0;
    const finalCm = Math.round(anthroBase + shapeCorrection + personalOffset);

    this.measurements[zoneKey] = finalCm;
    this.lastMeasurement = {
      zoneKey,
      gender,
      heightCm,
      weightKg,
      q1Angle: this.q1Angle,
      q2Angle: this.q2Angle,
      profileCurve,
      estimatedCm: finalCm,
      anthroBase: Math.round(anthroBase)
    };

    return this.lastMeasurement;
  }

  // Расчет базовой антропометрической нормы по ГОСТ/ИМТ для выбранной зоны и пола
  getGostBaseline(zoneKey, gender, heightCm, weightKg) {
    const z = this.config.zones[zoneKey];
    const cal = this.config.calibration;
    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);

    const hFactor = gender === 'M' ? z.mHeight : z.fHeight;
    const bFactor = gender === 'M' ? z.mBmi : z.fBmi;

    return (heightCm * hFactor) + (bmi - cal.bmiBase) * bFactor;
  }

  // Валидация и сохранение калибровки с фильтром от шутников (сверка с ГОСТ)
  submitCalibration(realCm) {
    if (!this.lastMeasurement) return { ok: false, msg: 'Сначала проведите замер.' };

    const { zoneKey, gender, heightCm, weightKg, estimatedCm } = this.lastMeasurement;
    const z = this.config.zones[zoneKey];
    const limitPct = this.config.calibration.gostDeviationLimitPct;

    // 1. Проверка абсолютных границ ГОСТ
    if (realCm < z.gostMin || realCm > z.gostMax) {
      return { ok: false, msg: `Отклонено: значение выходит за пределы типовых мерок (${z.gostMin}–${z.gostMax} см).` };
    }

    // 2. Сверка с антропометрической базой для данного роста, веса и пола
    const expected = this.getGostBaseline(zoneKey, gender, heightCm, weightKg);
    const deviationPct = Math.abs(realCm - expected) / expected;

    if (deviationPct > limitPct) {
      return {
        ok: false,
        msg: `Отклонено фильтром: для роста ${heightCm} см и веса ${weightKg} кг ожидается около ${Math.round(expected)} см (±${Math.round(limitPct * 100)}%).`
      };
    }

    // Сохраняем поправку для будущих замеров этого пользователя
    const rawWithoutOffset = estimatedCm - (this.userOffsets[zoneKey] || 0);
    const newOffset = realCm - rawWithoutOffset;
    this.userOffsets[zoneKey] = newOffset;
    localStorage.setItem('my_size_offsets', JSON.stringify(this.userOffsets));

    // Обновляем текущий результат на экране
    this.measurements[zoneKey] = realCm;
    this.lastMeasurement.estimatedCm = realCm;

    return {
      ok: true,
      msg: `Спасибо! Эталон (${realCm} см) принят и учтён для будущих замеров.`,
      calibPayload: { ...this.lastMeasurement, realCm, newOffset }
    };
  }

  // Формирование рекомендаций по изделиям на основе всех снятых мерок
  getGarmentRecommendations(gender) {
    const recs = [];
    const m = this.measurements;

    // 1. Бюстгальтер (если есть ОГ и ОПГ у женщины)
    if (gender === 'F' && m.bust && m.underbust) {
      const band = Math.round(m.underbust / 5) * 5;
      const diff = m.bust - m.underbust;
      const cupObj = this.config.braCups.find(c => diff >= c.minDiff && diff <= c.maxDiff);
      const cupLabel = cupObj ? cupObj.cup : (diff < 9 ? 'AA' : 'F+');
      recs.push({ title: 'Бюстгальтер / лиф', size: `${band}${cupLabel} (разница ${diff} см)` });
    }

    // 2. Верх: сорочки, ночнушки, топы, футболки (по ОГ)
    if (m.bust) {
      const top = this.config.topsSizes.find(s => m.bust >= s.min && m.bust <= s.max)
        || (m.bust < this.config.topsSizes[0].min ? this.config.topsSizes[0] : this.config.topsSizes[this.config.topsSizes.length - 1]);
      recs.push({ title: gender === 'F' ? 'Сорочка / топ / платье' : 'Футболка / верх', size: top.label });
    }

    // 3. Низ: трусики, брюки, юбки (по ОБ, с уточнением по ОТ)
    if (m.hips) {
      const bot = this.config.bottomsSizes.find(s => m.hips >= s.minHips && m.hips <= s.maxHips)
        || (m.hips < this.config.bottomsSizes[0].minHips ? this.config.bottomsSizes[0] : this.config.bottomsSizes[this.config.bottomsSizes.length - 1]);
      const waistNote = m.waist ? ` (талия ${m.waist} см)` : '';
      recs.push({ title: gender === 'F' ? 'Трусики / брюки / юбка' : 'Брюки / нижнее бельё', size: `${bot.label}${waistNote}` });
    } else if (m.waist) {
      recs.push({ title: 'Пояс / талия', size: `${m.waist} см (добавьте замер бёдер для точного размера низа)` });
    }

    return recs;
  }
}
