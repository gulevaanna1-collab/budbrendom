(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const config = window.BRAND_TEST_CONFIG || {};
  let data, index = 0, answers = Array(8).fill(null), busy = false;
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
    if (!config.endpoint) { $('formError').textContent = 'Регистрация пока не подключена. Данные не отправлены.'; return; }
    busy = true; $('submit').disabled = true; $('submit').textContent = 'Отправляем заявку…'; $('formError').textContent = '';
    const form = new FormData(e.target);
    const scores = [0,0,0,0];
    answers.forEach(a => scores[a]++);
    const priorities = scores.map((score,n) => score === Math.max(...scores) ? n : -1).filter(n => n >= 0);
    const payload = {
      _subject: 'Результат теста — Будь брендом',
      _honey: form.get('website'),
      name: form.get('name').trim(), surname: form.get('surname').trim(),
      phone: form.get('phone').trim(), email: form.get('email').trim(),
      'Номер прохождения': requestId,
      'Дата прохождения': new Date().toLocaleString('ru-RU', {timeZone:'Europe/Moscow'}) + ' (Москва)',
      'Результат теста': priorities.map(n => data.results[n].title).join('; '),
      'Баллы по направлениям': scores.map((score,n) => data.results[n].title + ': ' + score + ' из 8').join('\n'),
      'Источник перехода': Object.entries(source).map(([k,v])=>k+': '+v).join('\n') || 'Не указан',
      'Согласие на обработку данных': 'Дано отдельной галочкой; версия 2026-12-13-v2; https://budbrendom.ru/test-consent.html',
      'Версия теста': data.version,
      'Рекламная подписка': 'Не оформлялась'
    };
    answers.forEach((value,n) => { payload['Вопрос '+(n+1)] = data.questions[n].title + '\nОтвет: ' + data.questions[n].options[value]; });
    try {
      const response = await fetch(config.endpoint, {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload), signal: AbortSignal.timeout(25000)});
      let receipt;
      try { receipt = await response.json(); } catch { throw new Error('Не удалось отправить заявку. Ответы остались на странице. Попробуй позже.'); }
      if (!response.ok || receipt.ok !== true) throw new Error('Не удалось отправить заявку. Повтори попытку.');
      const body = {registration_id: requestId, result: {scores, priorities}};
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
      $('registrationId').textContent = `Заявка отправлена. Номер прохождения: ${body.registration_id}. Сохрани его для обращения по результату.`;
      show('results'); $('resultTitle').focus();
      // Personal data and answers are not written to browser storage or URL.
      e.target.reset(); answers = Array(8).fill(null); source = {};
    } catch (error) {
      $('formError').textContent = (error instanceof TypeError ? '' : error.message) || 'Ошибка соединения. Ответы остались на этой странице — повтори отправку.';
    } finally { busy = false; $('submit').disabled = false; $('submit').textContent = 'Получить мой результат'; }
  });
  (async () => {
    try {
      const r = await fetch('brand-test-data.json'); if (!r.ok) throw new Error(); data = await r.json();
      if (!config.endpoint) { $('availability').textContent = 'Регистрация временно недоступна. Попробуй позже.'; return; }
      $('availability').textContent = 'Результат откроется после отправки формы: имя, фамилия, телефон и почта обязательны.'; $('start').disabled = false;
    } catch { $('availability').textContent = 'Регистрация временно недоступна. Личные данные не отправлялись. Попробуй зайти позже.'; }
  })();
})();
