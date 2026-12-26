(async function (w) {
  'use strict';
  // Сбор до 50 уникальных вакансий с текущей и следующих страниц поиска hh.ru.
  const TARGET = 50;
  const DELAY_MS = 2000;
  const doc = w.document;
  const origin = w.location.origin;

  if (w.location.protocol !== 'https:' || !/(^|\.)hh\.ru$/.test(w.location.hostname) ||
      !w.location.pathname.startsWith('/search/vacancy')) {
    w.console.error('Откройте страницу поиска вакансий на hh.ru и запустите скрипт там.');
    return;
  }
  if (w.hhSample?.status === 'running') {
    w.console.warn('Сбор уже выполняется. Для остановки: hhSample.stop()');
    return;
  }

  function readCandidates(page) {
    const candidates = [], ids = new Set();
    for (const link of page.querySelectorAll('a[data-qa="serp-item__title"]')) {
      const url = new w.URL(link.getAttribute('href'), origin);
      const id = url.pathname.match(/^\/vacancy\/(\d+)\/?$/)?.[1];
      if (!id || !/(^|\.)hh\.ru$/.test(url.hostname) || ids.has(id)) continue;
      ids.add(id);
      // Номер вакансии общий для региональных доменов. Запросы остаются на текущем origin.
      candidates.push({ id, url: `${origin}/vacancy/${id}` });
    }
    return candidates;
  }

  function nextPageURL(page, currentURL) {
    const current = new w.URL(currentURL);
    const pageNumber = Number(current.searchParams.get('page') || 0);
    if (!Number.isSafeInteger(pageNumber) || pageNumber < 0) throw new Error('Некорректный номер страницы выдачи.');
    for (const link of page.querySelectorAll('a[data-qa="pager-page"],a[data-qa="pager-next"]')) {
      if (!link.getAttribute('href') || link.getAttribute('aria-disabled') === 'true') continue;
      const next = new w.URL(link.getAttribute('href'), current);
      if (Number(next.searchParams.get('page')) !== pageNumber + 1) continue;
      if (next.origin !== origin || next.pathname !== '/search/vacancy' || next.username || next.password) {
        throw new Error('Ссылка следующей страницы ведёт за пределы текущей выдачи. Сбор остановлен.');
      }
      // Меняем только номер: повторяющиеся параметры и все исходные фильтры сохраняются.
      current.searchParams.set('page', String(pageNumber + 1));
      current.hash = '';
      return current.href;
    }
    return null;
  }

  let cancelled = false;
  let controller = null;
  const result = {
    status: 'running', target: TARGET, source: w.location.href,
    started_at: new Date().toISOString(), records: [], pages: [], audit: [], reason: '',
    stop() { cancelled = true; controller?.abort(); },
    downloadTXT() { download('vacancies-sample.txt', result.records.map(format).join('\n\n'), 'text/plain;charset=utf-8'); },
    downloadJSON() {
      download('vacancies-sample.json', JSON.stringify({
        status: result.status, target: TARGET, source: result.source,
        started_at: result.started_at, finished_at: result.finished_at,
        reason: result.reason, records: result.records, pages: result.pages, audit: result.audit
      }, null, 2), 'application/json;charset=utf-8');
    }
  };
  w.hhSample = result;

  function download(name, text, mime) {
    const url = w.URL.createObjectURL(new w.Blob([text + '\n'], { type: mime }));
    const a = doc.createElement('a');
    a.href = url; a.download = name;
    doc.body.append(a); a.click(); a.remove();
    w.setTimeout(() => w.URL.revokeObjectURL(url), 30000);
  }

  function plainText(element) {
    const copy = element.cloneNode(true);
    copy.querySelectorAll('script,style,template,noscript').forEach(n => n.remove());
    const pieces = [], sourcePieces = [];
    const block = /^(P|DIV|SECTION|ARTICLE|BLOCKQUOTE|H[1-6]|UL|OL|TABLE|TR|TD|TH|DL|DT|DD|PRE)$/;
    function visit(node, depth) {
      if (node.nodeType === 3) {
        const text = node.textContent.replace(/\s+/g, ' ');
        pieces.push(text); sourcePieces.push(text);
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.tagName === 'BR' || node.tagName === 'HR') { pieces.push('\n'); return; }
      if (node.tagName === 'LI') pieces.push('\n' + '  '.repeat(Math.max(0, depth - 1)) + '- ');
      else if (block.test(node.tagName)) pieces.push('\n');
      for (const child of node.childNodes) visit(child, depth + (/^(UL|OL)$/.test(node.tagName) ? 1 : 0));
      if (node.tagName === 'LI' || block.test(node.tagName)) pieces.push('\n');
    }
    visit(copy, 0);
    // Независимо от расстановки маркеров проверяем, что ни один исходный символ не потерялся.
    if (sourcePieces.join('').replace(/\s/g, '') !== copy.textContent.replace(/\s/g, '')) {
      throw new Error('Не удалось подтвердить сохранность текста.');
    }
    return pieces.join('').split('\n').map(line => /^\s*- /.test(line) ? line.trimEnd() : line.trim())
      .filter(line => line.trim()).join('\n');
  }

  function parseHTML(html) {
    // Отдельный HTML-документ; исходные узлы не вставляются на открытую страницу.
    const parsed = new w.DOMParser().parseFromString(html, 'text/html');
    if (/captcha|капч|не робот|not a robot|доступ ограничен|проверка браузера/i.test(parsed.title) ||
        parsed.querySelector('form[action*="captcha"],input[name="captcha"]')) {
      throw new Error('Появилась капча или проверка доступа. Сбор остановлен.');
    }
    return parsed;
  }

  function parseCard(html, candidate) {
    const parsed = parseHTML(html);
    const canonical = parsed.querySelector('link[rel="canonical"]')?.getAttribute('href');
    if (canonical) {
      const id = new w.URL(canonical, origin).pathname.match(/^\/vacancy\/(\d+)\/?$/)?.[1];
      if (id !== candidate.id) return { skip: 'В ответе другая страница или другой ID вакансии.' };
    }
    const title = parsed.querySelector('[data-qa="vacancy-title"]');
    const description = parsed.querySelector('[data-qa="vacancy-description"]');
    if (!title || !description) return { skip: 'Полная карточка отсутствует в HTML. Нужна проверка в открытой вкладке.' };
    const company = parsed.querySelector('[data-qa="vacancy-company-name"]');
    const companyURL = company?.getAttribute('href');
    const employerID = companyURL ? new w.URL(companyURL, origin).pathname.match(/^\/employer\/(\d+)/)?.[1] : null;
    const text = plainText(description);
    if (!text) return { skip: 'Пустое описание.' };
    const skills = Array.from(parsed.querySelectorAll('[data-qa="skills-element"]'))
      .map(n => n.textContent.replace(/\u00a0/g, ' ').trim()).filter(Boolean);
    const salaryBlock = parsed.querySelector('[data-qa="vacancy-salary"]');
    const salary = salaryBlock ? plainText(salaryBlock).replace(/\s+/g, ' ').trim() : '';
    return {
      id: candidate.id, url: candidate.url,
      title: title.textContent.replace(/\u00a0/g, ' ').trim(),
      company: company?.textContent.replace(/\u00a0/g, ' ').trim() || '[В источнике не указано: работодатель]',
      employer_id: employerID || null, salary: salary || null, description: text, description_html: description.innerHTML,
      skills, skills_status: skills.length ? 'found' : 'not_found_in_html', fetched_at: new Date().toISOString()
    };
  }

  function format(r) {
    return '-'.repeat(72) + `\n${r.company}\n${r.title}`
      + (r.salary ? `\nЗарплата: ${r.salary}` : '')
      + `\n\n${r.description}\n\nКлючевые навыки\n`
      + (r.skills.length ? r.skills.join('\n') : '[В полученном HTML не найден блок ключевых навыков]')
      + `\n\nСсылка на вакансию: ${r.url}\n` + '-'.repeat(72);
  }

  let requested = false;
  async function loadHTML(url, allowMissing = false) {
    if (requested) await new Promise(resolve => w.setTimeout(resolve, DELAY_MS));
    if (cancelled) throw new Error('Остановлено пользователем.');
    requested = true;
    controller = new w.AbortController();
    const timeout = w.setTimeout(() => controller.abort(), 25000);
    try {
      const response = await w.fetch(url, {
        credentials: 'same-origin', redirect: 'error', signal: controller.signal
      });
      if (allowMissing && (response.status === 404 || response.status === 410)) return { skip: `HTTP ${response.status}` };
      if (!response.ok) throw new Error(`HTTP ${response.status}: сбор остановлен без повторных запросов.`);
      const received = new w.URL(response.url), expected = new w.URL(url);
      if (received.origin !== origin || received.pathname !== expected.pathname ||
          received.searchParams.get('page') !== expected.searchParams.get('page')) {
        throw new Error('В ответе другой адрес или номер страницы: сбор остановлен.');
      }
      if (!response.headers.get('content-type')?.includes('text/html')) throw new Error('Получен ответ не в формате HTML.');
      return { html: await response.text() };
    } finally {
      w.clearTimeout(timeout);
      controller = null;
    }
  }

  const fingerprints = new Map(), processedIDs = new Set(), seenPages = new Set();
  let page = doc, pageURL = result.source;
  let active = { type: 'search_page', url: pageURL };
  try {
    while (result.records.length < TARGET && !cancelled) {
      active = { type: 'search_page', url: pageURL };
      const candidates = readCandidates(page);
      if (!candidates.length) throw new Error('Ссылки вакансий не найдены в HTML выдачи. Возможно, страница не загрузилась или разметка изменилась.');
      const signature = candidates.map(c => c.id).sort().join(',');
      if (seenPages.has(signature)) throw new Error('Сайт повторно вернул ту же выдачу. Сбор остановлен, чтобы не зациклиться.');
      seenPages.add(signature);
      result.pages.push({ url: pageURL, vacancy_ids: candidates.map(c => c.id) });
      for (const candidate of candidates) {
        if (result.records.length >= TARGET || cancelled) break;
        if (processedIDs.has(candidate.id)) {
          result.audit.push({ id: candidate.id, status: 'duplicate_id', page: pageURL });
          continue;
        }
        processedIDs.add(candidate.id);
        active = { id: candidate.id, url: candidate.url, page: pageURL };
        w.console.log(`Загружаю ${candidate.id}; собрано ${result.records.length}/${TARGET}`);
        const loaded = await loadHTML(candidate.url, true);
        if (cancelled) break;
        const record = loaded.skip ? loaded : parseCard(loaded.html, candidate);
        if (record.skip) {
          result.audit.push({ ...active, status: 'skipped', reason: record.skip });
        } else {
          const key = record.employer_id ? record.employer_id + '\0' + record.description.replace(/\s+/g, ' ').trim() : null;
          if (key && fingerprints.has(key)) {
            result.audit.push({ ...active, status: 'duplicate', duplicate_of: fingerprints.get(key) });
          } else {
            if (key) fingerprints.set(key, record.id);
            result.records.push(record);
            result.audit.push({ ...active, status: 'accepted' });
          }
        }
      }
      if (result.records.length >= TARGET || cancelled) break;
      active = { type: 'search_page', url: pageURL };
      const next = nextPageURL(page, pageURL);
      if (!next) {
        result.reason = 'Доступная выдача закончилась: ссылка следующей страницы не найдена.';
        break;
      }
      active = { type: 'search_page', url: next };
      w.console.log(`Загружаю следующую страницу; собрано ${result.records.length}/${TARGET}`);
      const loaded = await loadHTML(next);
      if (cancelled) break;
      page = parseHTML(loaded.html);
      pageURL = next;
    }
  } catch (error) {
    result.status = 'stopped';
    result.reason = cancelled ? 'Остановлено пользователем.' : error.name === 'AbortError'
      ? 'Истёк срок ожидания ответа (25 секунд).'
      : error instanceof TypeError ? 'Запрос не выполнен: сеть, перенаправление или ограничение браузера. Откройте адрес из реестра вручную.'
      : error.message;
    result.audit.push({ ...active, status: 'stopped', reason: result.reason });
  }
  if (result.status === 'running') {
    result.status = cancelled ? 'stopped' : result.records.length === TARGET ? 'complete' : 'partial';
    result.reason = cancelled ? 'Остановлено пользователем.' : result.records.length === TARGET
      ? 'Цель достигнута.' : result.reason;
  }
  result.finished_at = new Date().toISOString();
  w.console.table(result.records.map(r => ({ id: r.id, компания: r.company, вакансия: r.title, символов: r.description.length, навыков: r.skills.length })));
  w.console.log(`Собрано ${result.records.length}/${TARGET}. ${result.reason}`);
  w.console.table(result.audit);

  doc.getElementById('hh-sample-result')?.remove();
  const panel = doc.createElement('div'); panel.id = 'hh-sample-result';
  panel.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:2147483647;max-width:400px;padding:18px;background:white;color:#172033;border:2px solid #4168cc;border-radius:10px;box-shadow:0 4px 20px #0003;font:14px/1.5 Arial';
  const message = doc.createElement('p');
  message.textContent = `Собрано ${result.records.length}/${TARGET}. ${result.reason}`; panel.append(message);
  for (const [label, action] of [['Скачать TXT', result.downloadTXT], ['Скачать JSON с проверкой', result.downloadJSON], ['Закрыть', () => panel.remove()]]) {
    const button = doc.createElement('button'); button.type = 'button'; button.textContent = label;
    button.style.cssText = 'padding:8px;margin:4px;cursor:pointer'; button.addEventListener('click', action); panel.append(button);
  }
  doc.body.append(panel);
  w.console.log('Скачать: hhSample.downloadTXT() или hhSample.downloadJSON(). Данные в памяти до перезагрузки вкладки.');
})(window);
