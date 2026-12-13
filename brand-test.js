(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const config = window.BRAND_TEST_CONFIG || {};
  let data, index = 0, answers = Array(8).fill(null), csrf = '', busy = false;
  const requestId = crypto.randomUUID();
  let source = {};
  const params = new URLSearchParams(location.search);
  for (const key of ['utm_source','utm_medium','utm_campaign','utm_content']) {
    if (params.has(key)) source[key] = params.get(key).slice(0,120);
  }
  function show(id) {
    for (const section of ['intro','questions','registration','results']) $(section).hidden = section !== id;
  }
  function render() {
    show('questions');
    const q = data.questions[index];
    $('progressText').textContent = `Вопрос ${index + 1} из ${data.questions.length}`;
    $('progress').value = index + 1;
    $('questionTitle').textContent = q.title;
    $('options').replaceChildren();
    q.options.forEach((text, value) => {
      const label = document.createElement('label'); label.className = 'choice';
      const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'answer'; radio.value = value;
      radio.checked = answers[index] === value;
      radio.addEventListener('change', () => { answers[index] = value; $('next').disabled = false; });
      label.append(radio, document.createTextNode(text)); $('options').append(label);
    });
    $('back').disabled = index === 0;
    $('next').disabled = answers[index] === null;
    $('next').textContent = index === 7 ? 'Перейти к регистрации' : 'Далее';
    $('questionTitle').focus();
  }
  $('start').addEventListener('click', render);
  $('back').addEventListener('click', () => { if (index > 0) { index--; render(); } });
  $('next').addEventListener('click', () => {
    if (answers[index] === null) return;
    if (index < 7) { index++; render(); }
    else { show('registration'); $('registrationTitle').focus(); }
  });
  $('edit').addEventListener('click', () => { index = 7; render(); });
  $('registrationForm').addEventListener('submit', async e => {
    e.preventDefault(); if (busy || !e.target.reportValidity()) return;
    if (!config.endpoint || !csrf) { $('formError').textContent = 'Регистрация пока не подключена. Данные не отправлены.'; return; }
    busy = true; $('submit').disabled = true; $('submit').textContent = 'Сохраняем результат…'; $('formError').textContent = '';
    const form = new FormData(e.target);
    const payload = {request_id: requestId, version: data.version, answers: [...answers], name: form.get('name').trim(), email: form.get('email').trim(), telegram: form.get('telegram').trim(), website: form.get('website'), consent: form.get('consent') === 'on', source};
    try {
      const response = await fetch(config.endpoint, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type':'application/json','X-CSRF-Token':csrf}, body: JSON.stringify(payload)});
      let body;
      try { body = await response.json(); } catch { throw new Error('Не удалось сохранить регистрацию. Ответы остались на странице. Попробуй позже.'); }
      if (!response.ok || !body.ok || !Array.isArray(body.result?.priorities) || !body.registration_id) throw new Error(body.error || 'Не удалось сохранить регистрацию. Попробуй ещё раз.');
      $('resultCards').replaceChildren(); $('scores').replaceChildren();
      for (const n of body.result.priorities) {
        const r = data.results[n]; if (!r) throw new Error('Некорректный результат сервера');
        const card = document.createElement('div'); card.className = 'result-card';
        const title = document.createElement('h3'); title.textContent = r.title;
        const text = document.createElement('p'); text.textContent = r.text;
        const list = document.createElement('ol'); r.steps.forEach(step => { const li = document.createElement('li'); li.textContent = step; list.append(li); });
        card.append(title,text,list); $('resultCards').append(card);
      }
      body.result.scores.forEach((score,n) => {
        const row = document.createElement('div'); row.className = 'score-line';
        const label = document.createElement('span'); label.textContent = data.results[n].title;
        const value = document.createElement('span'); value.textContent = `${score} из 8`;
        row.append(label,value); $('scores').append(row);
      });
      $('registrationId').textContent = `Регистрация № ${body.registration_id}. Сохрани этот номер для обращения по своему результату.`;
      show('results'); $('resultTitle').focus();
      // Personal data and answers are not written to browser storage or URL.
      e.target.reset(); answers = Array(8).fill(null); source = {}; csrf = '';
    } catch (error) {
      $('formError').textContent = (error instanceof TypeError ? '' : error.message) || 'Ошибка соединения. Ответы сохранены на этой странице — повтори отправку.';
    } finally { busy = false; $('submit').disabled = false; $('submit').textContent = 'Получить мой результат'; }
  });
  (async () => {
    try {
      const r = await fetch('brand-test-data.json'); if (!r.ok) throw new Error(); data = await r.json();
      if (!config.endpoint) { $('availability').textContent = 'Тест подготовлен. Регистрация откроется после подключения сервера хранения данных в России.'; return; }
      const endpoint = new URL(config.endpoint, location.href);
      if (endpoint.origin !== location.origin) throw new Error();
      const r2 = await fetch(endpoint.href, {credentials: 'same-origin', cache: 'no-store'}); const health = await r2.json();
      if (!r2.ok || !health.ready || !health.csrf) throw new Error();
      csrf = health.csrf; $('availability').textContent = 'Результат откроется после регистрации: имя и email обязательны, Telegram — по желанию.'; $('start').disabled = false;
    } catch { $('availability').textContent = 'Регистрация временно недоступна. Личные данные не отправлялись. Попробуй зайти позже.'; }
  })();
})();
