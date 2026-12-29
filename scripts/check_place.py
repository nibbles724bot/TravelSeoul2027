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
    page.set_viewport_size({'width':320,'height':640})
    page.add_init_script("""Object.defineProperty(window,'speechSynthesis',{value:{
        speak: u => window.spoken=u, cancel: () => window.spoken=null
    }})""")
    page.goto(origin+'index.html')
    page.click('#find-open')
    rows = page.evaluate("""() => {
      const get = id => document.getElementById(id);
      const check = (ok,msg) => { if (!ok) throw Error(msg); };
      const log = [];
      const card = get('place-card');
      const mode = get('place-mode');
      const say = get('speak-place');
      for(const row of document.querySelectorAll('.guide-row')) {
        row.querySelector('.book-pencil').click();
        const title = row.querySelector('strong').textContent;
        const button = get('show-place');
        if (row.querySelector('.guide-heart')) {
          get('entry-note').value = 'private';
          button.click();
          const name = get('place-name').textContent;
          const label = title+' · '+name;
          check(card.open && /[가-힣]/.test(name) && get('entry-info').textContent.includes(name)
            && card.scrollWidth<=card.clientWidth && !card.textContent.includes('private'), label);
          log.push('韓文大字卡｜'+label);
          const kakao = new URL(get('place-kakao').href);
          check(kakao.host==='map.kakao.com' && decodeURIComponent(kakao.pathname)==='/link/search/'+name,label);
          log.push('Kakao Map 搜尋｜'+label);
          const google = new URL(get('place-google').href);
          check(google.host==='www.google.com' && google.searchParams.get('query')===name,label);
          log.push('Google Maps 搜尋｜'+label);
          say.click();
          check(spoken.lang==='ko-KR' && spoken.text===name+'. 여기까지 어떻게 가나요?', label);
          log.push('韓語朗讀請求｜'+label);
          if(log.length===4) {
            ['여기까지 어떻게 가나요?', '이 근처로 가 주세요.', '여기까지 걸어서 얼마나 걸리나요?', '여기서 만나요.'].forEach((phrase,i)=>{
              mode.selectedIndex=i;
              mode.dispatchEvent(new Event('change'));
              say.click();
              check(get('place-request').textContent===phrase && spoken.text===name+'. '+phrase,phrase);
              log.push(mode.options[i].text+' · '+phrase);
            });
            spoken.onerror();
            check(get('place-message').textContent.includes('無法朗讀'),'fallback');
          }
          card.close();
        } else check(button.hidden,title);
        get('entry-editor').close();
      }
      return log;
    }""")
    assert len(rows)==300 and not errors, (len(rows), errors)
    browser.close()

Path('place-checks.md').write_text(
    '# 韓文問路卡 300 項核對紀錄\n\n以功能 × 項目計數。執行 `python scripts/check_place.py`，以 320px Chromium 檢查卡片、搜尋網址、模擬朗讀請求及情境切換。未驗證外部搜尋結果或實機發音。\n\n'
    + ''.join(f'{i}. {line}\n' for i,line in enumerate(rows,1)),encoding='utf-8')
print(len(rows),'checks passed')
