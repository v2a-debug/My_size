class BodyMeasureEngine {
  constructor(config) {
    this.config = config;
    this.isRecording = false;
    this.startAlpha = null;
    this.currentAlpha = 0;
    this.currentBeta = 0;
    this.currentGamma = 0;
    this.maxBeta = -180;
    this.minBeta = 180;
    this.maxGamma = -180;
    this.minGamma = 180;
    this.samples = [];
  }

  async initSensors(onUpdate) {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        throw new Error('Доступ к датчикам отклонен. Разрешите доступ в настройках браузера.');
      }
    }

    const handleOrientation = (event) => {
      if (event.alpha === null && event.beta === null && event.gamma === null) return;
      
      this.currentAlpha = event.alpha || 0;
      this.currentBeta = event.beta || 0;
      this.currentGamma = event.gamma || 0;

      if (this.isRecording) {
        this.samples.push({ alpha: this.currentAlpha, beta: this.currentBeta, gamma: this.currentGamma });
        if (this.currentBeta > this.maxBeta) this.maxBeta = this.currentBeta;
        if (this.currentBeta < this.minBeta) this.minBeta = this.currentBeta;
        if (this.currentGamma > this.maxGamma) this.maxGamma = this.currentGamma;
        if (this.currentGamma < this.minGamma) this.minGamma = this.currentGamma;
      }

      if (onUpdate) {
        onUpdate({
          alpha: Math.round(this.currentAlpha),
          beta: Math.round(this.currentBeta),
          gamma: Math.round(this.currentGamma),
          deltaAlpha: this.getDeltaAlpha(),
          liveCurve: this.getLiveCurve()
        });
      }
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);
  }

  getDeltaAlpha() {
    if (this.startAlpha === null) return 0;
    let diff = Math.abs(this.currentAlpha - this.startAlpha);
    if (diff > 180) diff = 360 - diff;
    return Math.round(diff);
  }

  getLiveCurve() {
    if (!this.isRecording) return 0;
    const dBeta = Math.abs(this.maxBeta - this.minBeta);
    const dGamma = Math.abs(this.maxGamma - this.minGamma);
    return Math.round(Math.max(dBeta, dGamma));
  }

  startSweep() {
    this.startAlpha = this.currentAlpha;
    this.maxBeta = this.currentBeta;
    this.minBeta = this.currentBeta;
    this.maxGamma = this.currentGamma;
    this.minGamma = this.currentGamma;
    this.samples = [];
    this.isRecording = true;
  }

  stopSweep(heightCm, weightKg) {
    this.isRecording = false;
    const cal = this.config.calibration;
    const sweepAngle = this.getDeltaAlpha();
    const profileCurve = this.getLiveCurve();

    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);
    const baseChest = (heightCm * cal.heightFactor) + (bmi - cal.bmiBase) * cal.bmiFactor;

    const curveDelta = (profileCurve - 12) * 0.45;
    const arcCorrection = sweepAngle > 40 ? (sweepAngle - 180) * 0.05 : 0;

    const estimatedBust = Math.round(baseChest + curveDelta + arcCorrection);

    return {
      sweepAngle,
      profileCurve,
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
