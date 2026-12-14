# My_size — Виджет бесконтактного подбора размера
## Архитектура модулей
1. `index.html` — HTML-каркас экранов (ввод параметров -> замер -> результат).
2. `css/style.css` — Стили и адаптация под Telegram Web App / iframe.
3. `data/size-chart.json` — Конфигурация размерных сеток и поправок на эластичность.
4. `js/measure-engine.js` — Ядро работы с DeviceOrientation API и расчет геометрии.
5. `js/app.js` — Контроллер интерфейса и отправка событий во внешние системы.
6. `js/dumper.js` — Генератор единого дампа исходного кода (`?dump=1`).

## Встраивание
- **Telegram Mini App:** указать URL `https://github.io`
- **Сайт (iframe):** `<iframe src="https://github.io" width="100%" height="520" frameborder="0"></iframe>`
- **Режим разработчика (дамп кода):** добавить `?dump=1` к URL.
