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
      announce('已複製');
    } catch {
      const fallback = byId('guide-manual');
      const input = fallback.querySelector('input');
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
  const schedule = days.map((day,i) => day.stops.map(([time,title,,place],n) => {
    const key = 'day-' + (i+1) + '-stop-' + (n+1);
    const entry = {key,kind:'行程',title,sub:'DAY 0'+(i+1)+' · '+time,
      korean:names[i][n],extra:place,href:'#'+key};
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
      tools.append(heart(entry),link);
      node.append(koreanButton(entry),tools);
    });
  }
  panel.addEventListener('dayrender', e => decorateDay(e.detail));
  decorateDay(active);
  function registerCards(selector,kind,href) {
    document.querySelectorAll(selector).forEach(node => {
      const title = node.querySelector('h4,h3').firstChild.textContent.trim();
      const map = node.querySelector('a[href*="map.naver"]');
      const korean = decodeURIComponent(new URL(map.href).pathname.split('/').pop());
      const sub = node.querySelector('.eyebrow,.spot-transit').textContent;
      const entry = {key:kind+':'+title,kind,href,title,korean,sub,node};
      entries.push(entry);
      if (kind === '景點') {
        const body = node.querySelector('.spot-body');
        body.append(koreanButton(entry),heart(entry));
      } else {
        node.querySelector('.meal-meta').append(heart(entry));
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
    const match = /^#day-(\d+)-stop-(\d+)$/.exec(location.hash);
    if (match && Number(match[1]) === active+1) reveal(panel.querySelectorAll('.stop')[Number(match[2])-1]);
  }
  document.addEventListener('pageviewchange', followStop);
  followStop();
  function openResult(entry) {
    dialog.close();
    if (entry.kind === '美食') document.querySelector('[data-filter="all"]').click();
    if (entry.kind === '清單') {
      packSearch.value = '';
      packStatus = 'all';
      filterPacking(true);
      entry.node.closest('details').open = true;
    }
    if (entry.node) reveal(entry.node);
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
    for (const entry of entries) {
      if (current === '我的收藏' ? !saved.has(entry.key) : current !== '全部' && current !== entry.kind) continue;
      const fields = [entry.title,entry.sub,entry.extra,entry.korean].filter(Boolean);
      if (needle && !fields.some(text => normalize(text).includes(needle) || normalize(tr(text)).includes(needle))) continue;
      const row = element('div','','guide-row');
      const link = element('a');
      link.href = entry.href;
      link.onclick = e => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) openResult(entry);
      };
      const meta = element('small');
      meta.append(element('span',entry.kind),' · ',element('span',entry.sub));
      link.append(meta,element('strong',entry.title));
      row.append(link);
      if (entry.kind !== '清單') row.append(heart(entry));
      fragment.append(row);
    }
    if (!fragment.children.length) fragment.append(element('p',
      current === '我的收藏' && !saved.size ? '點愛心就能把地點收藏在這裡。' : '找不到相符項目'));
    results.replaceChildren(fragment);
    results.scrollTop = 0;
  }
  const opener = byId('find-open');
  opener.hidden = false;
  opener.onclick = () => {
    render();
    dialog.showModal();
    query.focus();
  };
  query.oninput = render;
  byId('guide-close').onclick = () => dialog.close();
  document.addEventListener('languagechange', () => {
    document.querySelectorAll('[data-save]').forEach(updateHeart);
    if (dialog.open) render();
  });
})();
