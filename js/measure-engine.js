class BodyMeasureEngine {
  constructor(config) {
    this.config = config;
    this.isRecording = false;
    this.startAlpha = null;
    this.currentAlpha = 0;
    this.currentBeta = 0;
    this.maxBeta = -90;
    this.minBeta = 90;
    this.samples = [];
  }

  async initSensors(onUpdate) {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        throw new Error('Доступ к датчикам отклонен. Разрешите доступ в настройках браузера.');
      }
    }

    window.addEventListener('deviceorientation', (event) => {
      if (event.alpha === null) return;
      this.currentAlpha = event.alpha;
      this.currentBeta = event.beta;

      if (this.isRecording) {
        this.samples.push({ alpha: event.alpha, beta: event.beta, t: Date.now() });
        if (event.beta > this.maxBeta) this.maxBeta = event.beta;
        if (event.beta < this.minBeta) this.minBeta = event.beta;
      }

      if (onUpdate) {
        onUpdate({
          alpha: Math.round(this.currentAlpha),
          beta: Math.round(this.currentBeta),
          deltaAlpha: this.getDeltaAlpha()
        });
      }
    });
  }

  getDeltaAlpha() {
    if (this.startAlpha === null) return 0;
    let diff = Math.abs(this.currentAlpha - this.startAlpha);
    if (diff > 180) diff = 360 - diff;
    return Math.round(diff);
  }

  startSweep() {
    this.startAlpha = this.currentAlpha;
    this.maxBeta = this.currentBeta;
    this.minBeta = this.currentBeta;
    this.samples = [];
    this.isRecording = true;
  }

  stopSweep(heightCm, weightKg) {
    this.isRecording = false;
    const cal = this.config.calibration;
    const sweepAngle = this.getDeltaAlpha();
    const profileCurve = Math.abs(this.maxBeta - this.minBeta);

    // Базовая антропометрия
    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);
    const baseChest = (heightCm * cal.heightFactor) + (bmi - cal.bmiBase) * cal.bmiFactor;

    // Учет реального изгиба при ведении телефона по груди (чем сильнее изгиб/наклон, тем больше объем)
    // Нейтральный изгиб ~12°, каждый градус выше добавляет к обхвату, ниже — уменьшает
    const curveDelta = (profileCurve - 12) * 0.45;

    // Коррекция, если пользователь провел не полные 180°, а меньше/больше
    const arcCorrection = sweepAngle > 40 ? (sweepAngle - 180) * 0.05 : 0;

    const estimatedBust = Math.round(baseChest + curveDelta + arcCorrection);

    return {
      sweepAngle,
      profileCurve: Math.round(profileCurve),
      estimatedBust,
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
