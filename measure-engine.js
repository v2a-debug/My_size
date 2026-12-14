class BodyMeasureEngine {
  constructor() {
    this.isRecording = false;
    this.startAlpha = null;
    this.currentAlpha = 0;
    this.currentBeta = 0;
    this.maxBeta = -90;
    this.minBeta = 90;
    this.samples = [];
  }

  // Запрос прав для iOS 13+ и запуск слушателя
  async initSensors(onUpdate) {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== 'granted') {
        throw new Error('Нет доступа к датчикам движения. Разрешите доступ в настройках браузера.');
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

  // Вычисление угла поворота вокруг тела с учетом перехода через 360°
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
    const sweepAngle = this.getDeltaAlpha();
    const profileCurve = Math.abs(this.maxBeta - this.minBeta); // Насколько сильно менялся наклон (выступ формы)

    // Базовая антропометрическая оценка (ИМТ + конституция)
    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);
    const baseChest = (heightCm * 0.51) + (bmi - 21) * 1.6;

    // Коррекция по углу наклона профиля (определение полноты/проекции)
    const projectionBonus = profileCurve > 25 ? (profileCurve - 25) * 0.15 : 0;
    const estimatedBust = Math.round(baseChest + projectionBonus);

    return {
      sweepAngle,
      profileCurve: Math.round(profileCurve),
      estimatedBust,
      recommendedSize: this.mapToSize(estimatedBust)
    };
  }

  mapToSize(bustCm) {
    if (bustCm < 84) return 'XS (40-42)';
    if (bustCm < 89) return 'S (42-44)';
    if (bustCm < 95) return 'M (44-46)';
    if (bustCm < 101) return 'L (46-48)';
    return 'XL (48-50)';
  }
}

// Инициализация UI
const engine = new BodyMeasureEngine();
const btnPerm = document.getElementById('btn-permission');
const btnStart = document.getElementById('btn-start');
const btnStop = document.getElementById('btn-stop');

btnPerm.addEventListener('click', async () => {
  try {
    await engine.initSensors((data) => {
      document.getElementById('telemetry').innerHTML = `
        Угол поворота (α): ${data.alpha}°<br>
        Наклон профиля (β): ${data.beta}°<br>
        Пройденная дуга: ${data.deltaAlpha}°
      `;
    });
    btnPerm.style.display = 'none';
    document.getElementById('step-measure').style.display = 'block';
  } catch (err) {
    alert(err.message);
  }
});

btnStart.addEventListener('click', () => {
  engine.startSweep();
  btnStart.style.display = 'none';
  btnStop.style.display = 'block';
  document.getElementById('instruction').innerText = 'Плавно ведите телефон по телу вбок до подмышки (поворот ~90°) и нажмите кнопку ниже.';
});

btnStop.addEventListener('click', () => {
  const h = Number(document.getElementById('height').value);
  const w = Number(document.getElementById('weight').value);
  const res = engine.stopSweep(h, w);

  btnStop.style.display = 'none';
  document.getElementById('step-result').style.display = 'block';
  document.getElementById('result-output').innerHTML = `
    Ориентировочный обхват: ~${res.estimatedBust} см<br>
    Рекомендуемый размер: ${res.recommendedSize}<br>
    <span style="font-size:13px; color:#666; font-weight:normal;">
      (Угол дуги: ${res.sweepAngle}°, перепад наклона: ${res.profileCurve}°)
    </span>
  `;

  // Если открыто внутри Telegram Mini App — можно сразу отправить данные в бот
  if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) {
    window.Telegram.WebApp.MainButton.setText('Подобрать модели (' + res.recommendedSize + ')').show();
  }
});
