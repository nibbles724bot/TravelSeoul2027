'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('guide');
  const results = byId('guide-results');
  const query = byId('guide-query');
  const tr = value => window.guideTranslate?.(value) ?? value;
  const storage = 'bunny-seoul-saved-2027';
  const saved = new Set();
  try {
    const ids = JSON.parse(localStorage.getItem(storage));
    if (Array.isArray(ids)) ids.forEach(id => saved.add(id));
  } catch {}
  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function action(text, handler, cls) {
    const button = element('button',text,cls);
    button.type = 'button';
    button.addEventListener('click', handler);
    return button;
  }
  let timer;
  function announce(text) {
    const status = byId('guide-status');
    status.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => status.textContent = '', 2100);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      if (editor.open) byId('entry-feedback').textContent = '已複製';
      else announce('已複製');
    } catch {
      const fallback = byId('guide-manual');
      const input = fallback.querySelector('textarea');
      input.value = text;
      fallback.showModal();
      input.select();
    }
  }

  // Korean search terms identify the meeting point when a restaurant is not fixed.
  const names = [
    ['김포공항 국제선','호텔PJ','명동 대사관환전소','롯데백화점 본점','명동교자','올리브영 명동','청계광장'],
    ['경복궁 한복대여','경복궁','삼청동','북촌한옥마을','황생가칼국수','안국역','인사동','진옥화할매원조닭한마리','동대문디자인플라자','스파렉스 동대문 굿모닝시티'],
    ['카페 어니언 성수','디올 성수','성수역','하우스 노웨어 서울','올리브영N 성수','성수역 3번 출구','서울숲 방문자센터','성수동 연무장길','디올 성수'],
    ['을지로4가역 5호선','국회의사당 여의서로 벚꽃길','해천어부','익선동 한옥거리','청계천 수표교','명동역 6번 출구'],
    ['서울 서초구 서초대로77길 55','신논현역','스타필드 코엑스몰 별마당도서관','알로 도산','도산공원','압구정역 한우'],
    ['호텔PJ','롯데면세점 명동본점','호텔PJ','김포공항 국제선','김포공항 국제선']
  ];
  const entries = [];
  // One key per note keeps independent edits in other tabs intact.
  const editor = byId('entry-editor');
  const textarea = byId('entry-note');
  const preview = byId('book-preview');
  const notesOnly = byId('noted');
  const includeNotes = byId('with-notes');
  const exportButton = byId('preview-book');
  const paper = byId('paper-content');
  const notePrefix = 'bunny-seoul-notes-2027:';
  let editing;
  let selection = [];
  function noteKey(entry) {
    return notePrefix + (entry.kind === '行程' ? entry.title + ':' + entry.sub : entry.key);
  }
  function readNote(entry) {
    try { return localStorage.getItem(noteKey(entry)) || ''; }
    catch { return ''; }
  }
  function publicLink(entry) {
    const url = new URL(location.href);
    url.search = '';
    url.hash = entry.href;
    return url.href;
  }
  function details(entry, links = true) {
    const lines = [tr(entry.sub)];
    if (entry.kind === '清單') {
      lines.push((entry.node.checked ? '☑ ' : '☐ ') + tr(entry.title));
    } else {
      lines.push(tr(entry.title), entry.korean, ...entry.description.map(tr));
      if (links) lines.push(...entry.urls, publicLink(entry));
    }
    return lines.filter(Boolean).join('\n');
  }
  function edit(entry) {
    editing = entry;
    byId('show-place').hidden = !entry.korean;
    byId('entry-title').textContent = tr(entry.title);
    byId('entry-info').textContent = details(entry);
    byId('copy-destination').hidden = entry.kind === '清單';
    byId('entry-feedback').textContent = '';
    textarea.value = readNote(entry);
    editor.showModal();
    editor.scrollTop = 0;
  }
  const card = byId('place-card');
  const mode = byId('place-mode');
  const speech = window.speechSynthesis;
  const requests = ['여기까지 어떻게 가나요?', '이 근처로 가 주세요.', '여기까지 걸어서 얼마나 걸리나요?', '여기서 만나요.'];
  let reading;
  function stopReading() {
    if (!reading) return;
    reading = null;
    speech.cancel();
  }
  function setRequest() {
    stopReading();
    byId('place-request').textContent = requests[mode.selectedIndex];
    byId('place-message').textContent = '';
  }
  mode.onchange = setRequest;
  card.addEventListener('close',stopReading);
  byId('show-place').onclick = () => {
    const name = editing.korean;
    const term = encodeURIComponent(name);
    byId('place-context').textContent = tr(editing.title);
    byId('place-name').textContent = name;
    byId('place-kakao').href = 'https://map.kakao.com/link/search/' + term;
    byId('place-google').href = 'https://www.google.com/maps/search/?api=1&query=' + term;
    mode.selectedIndex = 0;
    setRequest();
    card.showModal();
    card.scrollTop = 0;
  };
  byId('speak-place').onclick = () => {
    stopReading();
    const message = byId('place-message');
    message.textContent = '';
    const fallback = () => {
      message.textContent = tr('無法朗讀，請直接出示韓文卡片。');
      reading = null;
    };
    if (!speech || !window.SpeechSynthesisUtterance) return fallback();
    const line = new SpeechSynthesisUtterance(editing.korean + '. ' + requests[mode.selectedIndex]);
    reading = line;
    line.lang = 'ko-KR';
    line.rate = 0.85;
    line.onerror = () => { if (reading === line) fallback(); };
    line.onend = () => { if (reading === line) reading = null; };
    try { speech.speak(line); } catch { fallback(); }
  };

  function pencil(entry) {
    const button = action('✎', () => edit(entry), 'book-pencil');
    button.dataset.note = noteKey(entry);
    button.classList.toggle('written', Boolean(readNote(entry)));
    button.setAttribute('aria-label', tr('資訊與筆記')+' · '+tr(entry.title));
    return button;
  }
  byId('copy-entry').onclick = () => copy(details(editing));
  byId('copy-destination').onclick = () => copy(publicLink(editing));
  byId('save-entry').onclick = () => {
    const value = textarea.value.trim();
    const key = noteKey(editing);
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      byId('entry-feedback').textContent = '無法儲存，請檢查瀏覽器空間。';
      return;
    }
    editor.close();
    document.querySelectorAll('[data-note]').forEach(btn => {
      if (btn.dataset.note === key) btn.classList.toggle('written', Boolean(value));
    });
    if (dialog.open) {
      const pos = results.scrollTop;
      render();
      results.scrollTop = pos;
      const next = [...results.querySelectorAll('[data-note]')].find(btn => btn.dataset.note === key);
      (next || notesOnly).focus({preventScroll:true});
    }
  };
  notesOnly.onclick = () => {
    notesOnly.setAttribute('aria-pressed', String(notesOnly.getAttribute('aria-pressed') !== 'true'));
    render();
  };
  function updateSelection() {
    exportButton.querySelector('b').textContent = selection.length;
    exportButton.disabled = selection.length === 0;
  }
  function refreshPaper() {
    paper.replaceChildren(...selection.map(entry => {
      const row = element('article');
      row.append(element('h3', tr(entry.kind)+' · '+tr(entry.sub)), element('p', details(entry,false).split('\n').slice(1).join('\n')));
      if (entry.urls?.length) {
        const links = element('div');
        for (const url of entry.urls) {
          const link = element('a',new URL(url,location.href).hostname);
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          links.append(link,' ');
        }
        row.append(links);
      }
      if (includeNotes.checked) {
        const value = readNote(entry);
        if (value) row.append(element('blockquote',value));
      }
      return row;
    }));
    paper.scrollTop = 0;
  }
  exportButton.onclick = () => {
    includeNotes.checked = false;
    refreshPaper();
    preview.showModal();
  };
  includeNotes.onchange = refreshPaper;
  byId('download-book').onclick = () => {
    const text = selection.map((entry,i) =>
      [details(entry),paper.children[i].querySelector('blockquote')?.textContent].filter(Boolean).join('\n')
    ).join('\n\n────────────\n\n');
    const link = element('a');
    link.download = 'Seoul-2027.txt';
    link.href = URL.createObjectURL(new Blob(['\uFEFF',text], {type:'text/plain;charset=utf-8'}));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href),60000);
  };
  byId('print-book').onclick = () => {
    // Use an isolated print document so site-wide print styles never add unrelated pages.
    const frame = document.createElement('iframe');
    frame.className = 'book-frame';
    frame.setAttribute('aria-hidden','true');
    frame.tabIndex = -1;
    document.body.append(frame);
    const doc = frame.contentDocument;
    doc.title = 'Seoul 2027';
    doc.documentElement.lang = document.documentElement.lang;
    doc.head.append(element('style', `
      @page { margin: 14mm; }
      body { font: 11pt/1.55 sans-serif; color:#372b30; overflow-wrap:anywhere; }
      article { break-inside:avoid; border-top:1px solid #c8b7bd; }
      h3 { color:#803653; margin:10px 0 4px; }
      p, blockquote { white-space:pre-wrap; margin:4px 0 12px; }
      blockquote { border-left:3px solid #803653; padding-left:12px; }
    `));
    doc.body.append(element('h1','Seoul 2027'),paper.cloneNode(true));
    frame.contentWindow.addEventListener('afterprint', () => frame.remove(), {once:true});
    frame.contentWindow.print();
    preview.addEventListener('close', () => frame.remove(), {once:true});
  };
  preview.addEventListener('close', () => paper.replaceChildren());

  const schedule = days.map((day,i) => day.stops.map(([time,title,body,place],n) => {
    const template = document.createElement('template');
    template.innerHTML = body;
    const key = 'day-' + (i+1) + '-stop-' + (n+1);
    const entry = {key,kind:'行程',title,sub:'DAY 0'+(i+1)+' · '+time,
      korean:names[i][n],extra:place,
      description:[template.content.textContent.trim(),day.transport[n]],
      urls:[naver(place+' 서울'), ...[...template.content.querySelectorAll('a')].map(a=>a.href)],
      href:'#'+key};
    entries.push(entry);
    return entry;
  }));
  function updateHeart(button) {
    const on = saved.has(button.dataset.save);
    button.textContent = on ? '♥' : '♡';
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', tr(on ? '取消收藏' : '收藏')+' · '+tr(button.dataset.title));
  }
  function heart(entry) {
    const button = action('', () => {
      if (saved.has(entry.key)) saved.delete(entry.key);
      else saved.add(entry.key);
      try { localStorage.setItem(storage, JSON.stringify([...saved])); }
      catch { announce('僅本次瀏覽保留'); }
      document.querySelectorAll('[data-save]').forEach(updateHeart);
      if (dialog.open && current === '我的收藏') {
        const next = button.parentElement.nextElementSibling || button.parentElement.previousElementSibling;
        button.parentElement.remove();
        selection = selection.filter(x => x !== entry);
        updateSelection();
        if (!results.children.length) render();
        (next?.querySelector('button') || query).focus();
      }
    },'guide-heart');
    button.dataset.save = entry.key;
    button.dataset.title = entry.title;
    updateHeart(button);
    return button;
  }
  function koreanButton(entry) {
    const button = action('', () => copy(entry.korean), 'guide-korean');
    button.setAttribute('aria-label','複製韓文');
    const name = element('span',entry.korean);
    name.lang = 'ko';
    name.translate = false;
    button.append(name,element('span','複製韓文'));
    return button;
  }
  function decorateDay(i) {
    panel.querySelectorAll('.stop-content').forEach((node,n) => {
      const entry = schedule[i][n];
      const tools = element('div','','guide-actions');
      const link = action('複製連結', () => {
        const url = new URL(location.href);
        url.search = '';
        url.hash = entry.href;
        copy(url.href);
      },'guide-copy');
      tools.append(heart(entry),pencil(entry),link);
      node.append(koreanButton(entry),tools);
    });
  }
  panel.addEventListener('dayrender', e => decorateDay(e.detail));
  decorateDay(active);
  function registerCards(selector,kind,href) {
    document.querySelectorAll(selector).forEach((node,index) => {
      const title = node.querySelector('h4,h3').firstChild.textContent.trim();
      const map = node.querySelector('a[href*="map.naver"]');
      const korean = decodeURIComponent(new URL(map.href).pathname.split('/').pop());
      const sub = node.querySelector('.eyebrow,.spot-transit').textContent;
      const time = node.querySelector('.meal-meta strong')?.textContent || '';
      const entry = {key:kind+':'+title,kind,href:href+'-item-'+(index+1),title,korean,
        sub:[sub,time].filter(Boolean).join(' · '),node,
        description:[node.querySelector('.spot-hl, h3 + p')?.textContent || ''],
        urls:[...node.querySelectorAll('a[href^="https:"]')].map(a=>a.href)};
      const share = action('複製連結', () => copy(publicLink(entry)), 'guide-copy');
      entries.push(entry);
      if (kind === '景點') {
        const body = node.querySelector('.spot-body');
        const tools = element('div','','guide-actions');
        tools.append(heart(entry),pencil(entry),share);
        body.append(koreanButton(entry),tools);
      } else {
        node.querySelector('.meal-meta').append(heart(entry),pencil(entry));
        node.querySelector('.meal-actions').append(share);
      }
    });
  }
  registerCards('.spot-card','景點','#spots');
  registerCards('[data-meal-day]','美食','#food');
  for (const section of packSections) {
    for (const input of section.items) entries.push({
      key:input.dataset.packingId,kind:'清單',title:input.nextElementSibling.textContent,
      sub:section.group.querySelector('summary span').textContent,
      href:'#packing',node:input
    });
  }

  function reveal(node) {
    requestAnimationFrame(() => {
      if (!node?.isConnected) return;
      if (!node.matches('input')) node.tabIndex = -1;
      node.focus({preventScroll:true});
      node.scrollIntoView({block:'start',behavior:'instant'});
    });
  }
  function followStop() {
    const card = entries.find(entry => entry.node && entry.kind !== '清單' && entry.href === location.hash);
    if (card) {
      if (card.kind === '美食') document.querySelector('[data-filter="all"]').click();
      reveal(card.node);
      return;
    }
    const match = /^#day-(\d+)-stop-(\d+)$/.exec(location.hash);
    if (match && Number(match[1]) === active+1) reveal(panel.querySelectorAll('.stop')[Number(match[2])-1]);
  }
  document.addEventListener('pageviewchange', followStop);
  followStop();
  function openResult(entry) {
    dialog.close();

    if (entry.kind === '清單') {
      packSearch.value = '';
      packStatus = 'all';
      filterPacking(true);
      entry.node.closest('details').open = true;
    }
    if (entry.kind === '清單') reveal(entry.node);
  }
  let current = '全部';
  const kinds = ['全部','我的收藏','行程','景點','美食','清單'];
  const normalize = str => str.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const buttons = kinds.map(kind => action(kind, () => {
    current = kind;
    render();
  }));
  byId('guide-kinds').append(...buttons);
  function render() {
    buttons.forEach((btn,i) => btn.setAttribute('aria-pressed',String(kinds[i] === current)));
    const needle = normalize(query.value);
    const fragment = document.createDocumentFragment();
    selection = [];
    const onlyNotes = notesOnly.getAttribute('aria-pressed') === 'true';
    for (const entry of entries) {
      if (current === '我的收藏' ? !saved.has(entry.key) : current !== '全部' && current !== entry.kind) continue;
      const note = readNote(entry);
      if (onlyNotes && !note) continue;
      const fields = [entry.title,entry.sub,entry.extra,entry.korean].filter(Boolean);
      if (needle && !normalize(note).includes(needle) && !fields.some(text => normalize(text).includes(needle) || normalize(tr(text)).includes(needle))) continue;
      const row = element('div','','guide-row');
      const link = element('a');
      link.href = entry.href;
      link.onclick = e => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) openResult(entry);
      };
      const meta = element('small');
      meta.append(element('span',entry.kind),' · ',element('span',entry.sub));
      link.append(meta,element('strong',entry.title));
      selection.push(entry);
      row.append(link);
      if (entry.kind !== '清單') row.append(heart(entry));
      row.append(pencil(entry));
      fragment.append(row);
    }
    updateSelection();
    if (!fragment.children.length) fragment.append(element('p',
      onlyNotes && !entries.some(readNote) ? '尚無筆記，點鉛筆即可新增。' :
      current === '我的收藏' && !saved.size ? '點愛心就能把地點收藏在這裡。' : '找不到相符項目'));
    results.replaceChildren(fragment);
    results.scrollTop = 0;
  }
  const opener = byId('find-open');
  opener.hidden = false;
  // iOS keyboards can shrink only the visual viewport, leaving dvh unchanged.
  const viewport = window.visualViewport;
  function fitSearch() {
    const height = viewport?.height ?? innerHeight;
    dialog.classList.toggle('compact', height < 530);
    dialog.style.setProperty('--visible-height', height + 'px');
    dialog.style.setProperty('--visible-top', (viewport?.offsetTop ?? 0) + 'px');
  }
  dialog.addEventListener('close', () => {
    (viewport || window).removeEventListener('resize', fitSearch);
    viewport?.removeEventListener('scroll', fitSearch);
  });
  query.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) query.blur();
  });
  opener.onclick = () => {
    render();
    fitSearch();
    (viewport || window).addEventListener('resize', fitSearch);
    viewport?.addEventListener('scroll', fitSearch);
    dialog.showModal();
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) query.focus();
  };
  query.oninput = render;
  byId('guide-close').onclick = () => dialog.close();
  document.addEventListener('languagechange', () => {
    document.querySelectorAll('[data-save]').forEach(updateHeart);
    if (dialog.open) render();
  });
})();
