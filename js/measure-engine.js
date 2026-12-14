class BodyMeasureEngine {
  constructor(config) {
    this.config = config;
    this.isRecording = false;
    this.startTime = 0;
    this.startAlpha = null;
    this.currentAlpha = 0;
    this.currentBeta = 0;
    this.maxBeta = -180;
    this.minBeta = 180;
    this.accelMagnitudes = [];
    this.lastSweepData = null;
  }

  async initSensors(onUpdate) {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        throw new Error('Доступ к датчикам отклонен.');
      }
    }
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      await DeviceMotionEvent.requestPermission();
    }

    const handleOrientation = (event) => {
      if (event.alpha === null && event.beta === null) return;
      this.currentAlpha = event.alpha || 0;
      this.currentBeta = event.beta || 0;

      if (this.isRecording) {
        if (this.currentBeta > this.maxBeta) this.maxBeta = this.currentBeta;
        if (this.currentBeta < this.minBeta) this.minBeta = this.currentBeta;
      }

      if (onUpdate) {
        onUpdate({
          alpha: Math.round(this.currentAlpha),
          beta: Math.round(this.currentBeta),
          deltaAlpha: this.getDeltaAlpha(),
          liveCurve: this.getLiveCurve()
        });
      }
    };

    const handleMotion = (event) => {
      if (!this.isRecording) return;
      const acc = event.acceleration || event.accelerationIncludingGravity;
      if (!acc || acc.x === null) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2);
      this.accelMagnitudes.push(mag);
    };

    window.addEventListener('deviceorientationabsolute', handleOrientation, true);
    window.addEventListener('deviceorientation', handleOrientation, true);
    window.addEventListener('devicemotion', handleMotion, true);
  }

  getDeltaAlpha() {
    if (this.startAlpha === null) return 0;
    let diff = Math.abs(this.currentAlpha - this.startAlpha);
    if (diff > 180) diff = 360 - diff;
    return Math.round(diff);
  }

  getLiveCurve() {
    if (!this.isRecording) return 0;
    return Math.round(Math.abs(this.maxBeta - this.minBeta));
  }

  startSweep() {
    this.startTime = performance.now();
    this.startAlpha = this.currentAlpha;
    this.maxBeta = this.currentBeta;
    this.minBeta = this.currentBeta;
    this.accelMagnitudes = [];
    this.isRecording = true;
  }

  stopSweep(heightCm, weightKg) {
    this.isRecording = false;
    const durationSec = Math.max((performance.now() - this.startTime) / 1000, 0.5);
    const sweepAngle = Math.max(this.getDeltaAlpha(), 30);
    const profileCurve = this.getLiveCurve();

    let avgDynAccel = 0;
    if (this.accelMagnitudes.length > 2) {
      const mean = this.accelMagnitudes.reduce((a, b) => a + b, 0) / this.accelMagnitudes.length;
      avgDynAccel = this.accelMagnitudes.reduce((a, b) => a + Math.abs(b - mean), 0) / this.accelMagnitudes.length;
    }

    this.lastSweepData = { durationSec, sweepAngle, profileCurve, avgDynAccel };
    return this.calculateResult(heightCm, weightKg);
  }

  calculateResult(heightCm, weightKg) {
    if (!this.lastSweepData) return null;
    const { durationSec, sweepAngle, profileCurve, avgDynAccel } = this.lastSweepData;
    const cal = this.config.calibration;

    const estimatedSpeed = cal.baseHandSpeedCmPerSec + (avgDynAccel * cal.accelWeight);
    const halfArcCm = (estimatedSpeed * durationSec) * (180 / sweepAngle);
    const sensorFullBust = halfArcCm * 2;

    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);
    const anthroBust = (heightCm * 0.52) + (bmi - 22) * 1.8;

    const blend = cal.anthropometryBlend;
    const estimatedBust = Math.round(sensorFullBust * (1 - blend) + anthroBust * blend);

    return {
      heightCm,
      weightKg,
      sweepAngle,
      profileCurve,
      halfArcCm: Math.round(halfArcCm),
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
