"""Run from the repository root with Chromium and Python Playwright."""
from pathlib import Path
from shutil import which
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root = Path.cwd()
origin = 'https://test.local/'
def serve(route):
    path = (root / urlsplit(route.request.url).path.lstrip('/')).resolve()
    if route.request.url.startswith(origin) and root in path.parents and path.is_file():
        route.fulfill(path=path)
    else:
        route.abort()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(viewport={'width':390,'height':844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*',serve)
    page.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{
        writeText: async text => { window.copied = text; }
    }})""")
    page.goto(origin+'index.html')
    rows = page.evaluate("""async () => {
      const one = s => document.querySelector(s);
      const all = s => [...document.querySelectorAll(s)];
      const check = (ok,label) => { if(!ok) throw Error(label); };
      const frame = () => new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const log = [];
      const record = (feature,name) => log.push('| '+(log.length+1)+' | '+feature+' | '+name+' |');
      const query = one('#guide-query');
      function search(value) {
        query.value = value;
        query.dispatchEvent(new Event('input'));
      }
      one('#find-open').click();
      const items = all('.guide-row a').map(link=>({
        title:link.querySelector('strong').innerText,
        hash:link.hash
      }));
      check(items.length===117,'index size '+items.length);
      search('明洞');
      check(new Set(all('.guide-row small span:first-child').map(s=>s.textContent)).size>=3,'combined search');
      record('跨類別搜尋','明洞可跨行程、景點和美食查找');
      for(const [i,item] of items.entries()) {
        if(!one('#guide').open) one('#find-open').click();
        search(item.title);
        const link=all('.guide-row a').find(a=>a.hash===item.hash && a.querySelector('strong').textContent===item.title);
        check(link,'missing '+item.title);
        const kind=link.querySelector('small span').textContent;
        const name=kind+' · '+item.title;
        link.click();
        await frame();
        const node=document.activeElement;
        const stop=kind==='行程';
        const pack=kind==='清單';
        const spot=kind==='景點';
        check(node.matches(stop?'.stop':pack?'[data-packing-id]':spot?'.spot-card':'[data-meal-day]'), 'wrong target '+name+' '+node.className);
        check((pack?node.parentElement:node).textContent.includes(item.title) && node.getClientRects().length,name);
        record('搜尋並定位',name);
        if(pack) continue;
        const heart=node.querySelector('.guide-heart');
        check(heart.getAttribute('aria-pressed')==='false','duplicate '+name);
        heart.click();
        check(heart.getAttribute('aria-pressed')==='true' && JSON.parse(localStorage.getItem('bunny-seoul-saved-2027')).includes(heart.dataset.save),name);
        record('收藏保存',name);
        if(stop||spot) {
          const button=node.querySelector('.guide-korean');
          window.copied=null;
          button.click();
          check(/[가-힣]/.test(window.copied) && window.copied===button.firstChild.textContent,name);
          record('韓文地點複製',name+' · '+window.copied);
        }
        if(stop) {
          node.querySelector('.guide-copy').click();
          check(window.copied===location.href && location.hash===item.hash && /-stop-/.test(item.hash),name);
          record('分享直達連結',name+' · '+item.hash);
        }
      }
      return log;
    }""")
    page.reload()
    page.click('#find-open')
    page.locator('#guide-kinds button').nth(1).click()
    assert page.locator('.guide-row').count()==74
    page.locator('.guide-row button').first.click()
    assert page.locator('.guide-row').count()==73
    rows.append('| 300 | 收藏篩選 | 重新整理後可查找與移除收藏 |')
    assert len(rows)==300 and not errors, (len(rows),errors)
    Path('guide-checks.md').write_text('# 首爾旅行手帳搜尋與收藏驗收表\n\n按功能在每筆資料上的實際操作計數。含 117 筆搜尋定位、74 筆收藏、64 筆韓文地點複製、43 筆分享連結及 2 項整體操作。測試以模擬剪貼簿核對文字，未測試第三方地圖的實際導航。\n\n| 編號 | 功能 | 內容 |\n|---:|---|---|\n'+'\n'.join(rows)+'\n')
    print('Verified',len(rows))
    browser.close()
