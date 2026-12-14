class BodyMeasureEngine {
  constructor(config) {
    this.config = config;
    this.step = 0; // 0 = ожидание, 1 = идет 1-я четверть, 2 = идет 2-я четверть
    this.smoothAlpha = null;
    this.smoothBeta = null;
    this.prevAlpha = null;
    this.accumulatedAngle = 0;

    this.q1Angle = 0;
    this.q2Angle = 0;
    this.maxBeta = -180;
    this.minBeta = 180;
    this.lastSweepData = null;
  }

  async initSensors(onUpdate) {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        throw new Error('Доступ к датчикам отклонен.');
      }
    }

    // Используем только относительный deviceorientation (без дерганого магнитометра) + сглаживание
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

      // Вычисляем плавное приращение угла с защитой от перехода через 360° и фильтрацией шума (< 0.4°)
      let stepDiff = rawAlpha - this.prevAlpha;
      if (stepDiff > 180) stepDiff -= 360;
      if (stepDiff < -180) stepDiff += 360;
      this.prevAlpha = rawAlpha;

      // Фильтр дребезга руки в покое
      if (Math.abs(stepDiff) < 0.45) stepDiff = 0;

      // Сглаживание наклона (EMA)
      this.smoothBeta = this.smoothBeta * 0.8 + rawBeta * 0.2;

      if (this.step === 1 || this.step === 2) {
        this.accumulatedAngle += Math.abs(stepDiff);
        if (this.smoothBeta > this.maxBeta) this.maxBeta = this.smoothBeta;
        if (this.smoothBeta < this.minBeta) this.minBeta = this.smoothBeta;
      }

      if (onUpdate) {
        onUpdate({
          step: this.step,
          currentArc: Math.round(this.accumulatedAngle),
          q1: Math.round(this.q1Angle),
          q2: Math.round(this.q2Angle)
        });
      }
    }, true);
  }

  // Тап 1: Старт на левом боку
  tapStart() {
    this.step = 1;
    this.accumulatedAngle = 0;
    this.q1Angle = 0;
    this.q2Angle = 0;
    this.maxBeta = this.smoothBeta || 0;
    this.minBeta = this.smoothBeta || 0;
  }

  // Тап 2: Середина груди (фиксация 1-й четверти)
  tapMid() {
    this.q1Angle = Math.round(this.accumulatedAngle);
    this.step = 2;
  }

  // Тап 3: Правый бок (фиксация 2-й четверти и расчет)
  tapFinish(heightCm, weightKg) {
    const total = Math.round(this.accumulatedAngle);
    this.q2Angle = Math.max(0, total - this.q1Angle);
    this.step = 0;

    const profileCurve = Math.round(Math.abs(this.maxBeta - this.minBeta));
    this.lastSweepData = {
      q1Angle: this.q1Angle,
      q2Angle: this.q2Angle,
      profileCurve
    };

    return this.calculateResult(heightCm, weightKg);
  }

  calculateResult(heightCm, weightKg) {
    if (!this.lastSweepData) return null;
    const { q1Angle, q2Angle, profileCurve } = this.lastSweepData;
    const cal = this.config.calibration;

    // Сверка симметрии 1-й и 2-й четвертей
    const diffQ = Math.abs(q1Angle - q2Angle);
    const isSymmetric = diffQ <= cal.symmetryToleranceDeg;

    let effectiveQuarterAngle;
    let symmetryNote;

    if (isSymmetric) {
      effectiveQuarterAngle = (q1Angle + q2Angle) / 2;
      symmetryNote = `Симметрия четвертей отличная (${q1Angle}° и ${q2Angle}°, разница ${diffQ}°)`;
    } else {
      // Если одна из четвертей сбилась, берем ту, что ближе к эталонным 90°
      effectiveQuarterAngle = Math.abs(q1Angle - 90) <= Math.abs(q2Angle - 90) ? q1Angle : q2Angle;
      symmetryNote = `Коррекция асимметрии (${q1Angle}° и ${q2Angle}° → за основу взята ровная четверть ${effectiveQuarterAngle}°)`;
    }

    // Антропометрическая база по реальным росту и весу
    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);
    const anthroBust = (heightCm * cal.heightFactor) + (bmi - cal.bmiBase) * cal.bmiFactor;

    // Поправка по форме и полноте дуги (отклонение от стандартной четверти 90° и изгиб профиля)
    const arcFactor = effectiveQuarterAngle > 30 ? (effectiveQuarterAngle / 90) : 1;
    const shapeCorrection = (arcFactor - 1) * 18 + (profileCurve * cal.projectionFactor);

    const estimatedBust = Math.round(anthroBust + shapeCorrection);
    const halfArcCm = Math.round(estimatedBust / 2);

    return {
      heightCm,
      weightKg,
      q1Angle,
      q2Angle,
      profileCurve,
      halfArcCm,
      estimatedBust,
      symmetryNote,
      recommendedSize: this.mapToSize(estimatedBust)
    };
  }

  mapToSize(bustCm) {
    const match = this.config.sizes.find(s => bustCm >= s.minBust && bustCm <= s.maxBust);
    if (match) return match.label;
    return bustCm < this.config.sizes[0].minBust
      ? this.config.sizes[0].label
      : this.config.sizes[this.config.sizes.length - 1].label;
  }
}
