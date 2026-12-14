(async function initDumper() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('dump') !== '1') return;

  const splash = document.getElementById('splash-screen');
  if (splash) splash.remove();

  const files = [
    'README.md',
    'index.html',
    'css/style.css',
    'data/size-chart.json',
    'js/measure-engine.js',
    'js/app.js',
    'js/dumper.js'
  ];

  document.body.innerHTML = `
    <div style="max-width:800px;margin:20px auto;font-family:monospace;padding:16px;">
      <h2>Дамп проекта My_size</h2>
      <p>Собираем актуальные файлы из репозитория...</p>
      <button id="btn-copy-dump" style="padding:10px 16px;font-size:14px;cursor:pointer;margin:10px 0;">Скопировать весь дамп</button>
      <a href="?" style="margin-left:12px;">← Вернуться в виджет</a>
      <textarea id="dump-output" style="width:100%;height:75vh;margin-top:10px;padding:12px;font-size:12px;"></textarea>
    </div>
  `;

  let fullDump = `=== DUMP PROJECT: My_size | ${new Date().toISOString()} ===\n\n`;

  for (const file of files) {
    try {
      const res = await fetch(file + '?nocache=' + Date.now());
      const text = await res.text();
      fullDump += `========================================\nFILE: ${file} (lines: ${text.split('\n').length})\n========================================\n${text}\n\n`;
    } catch (e) {
      fullDump += `FILE: ${file} [ERROR LOADING]\n\n`;
    }
  }

  const textarea = document.getElementById('dump-output');
  textarea.value = fullDump;

  document.getElementById('btn-copy-dump').addEventListener('click', () => {
    textarea.select();
    navigator.clipboard.writeText(fullDump);
    alert('Весь код проекта скопирован в буфер обмена!');
  });
})();
