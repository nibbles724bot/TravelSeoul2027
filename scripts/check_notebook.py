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
    page.click('#find-open')
    items = page.evaluate("""() => {
      const rows = () => [...document.querySelectorAll('.guide-row')];
      const el = id => document.getElementById(id);
      return rows().map((row,i) => {
        const title = row.querySelector('strong').textContent;
        const hash = row.querySelector('a').hash;
        rows()[i].querySelector('.book-pencil').click();
        el('entry-note').value = 'private-'+i+'-<b>測試</b>';
        el('save-entry').click();
        if (i===1) {
          el('noted').click();
          if (rows().length!==2) throw Error('filter');
          el('noted').click();
        }
        return {title,hash};
      });
    }""")
    assert len(items)==117
    page.reload()
    page.click('#find-open')
    page.click('#noted')
    page.evaluate("""items => {
      const el = id => document.getElementById(id);
      const rows = [...document.querySelectorAll('.guide-row')];
      if(rows.length!==items.length) throw Error('reload');
      items.forEach(({title,hash},i)=>{
        rows[i].querySelector('.book-pencil').click();
        if(el('entry-note').value!=='private-'+i+'-<b>測試</b>') throw Error(title);
        window.copied = '';
        el('copy-entry').click();
        if(!copied.includes(title)||copied.includes('private-')) throw Error('copy '+title);
        if (/^#(spots|food)-item-/.test(hash)) {
          el('copy-destination').click();
          if(copied!==location.href+hash) throw Error(hash);
        }
        el('entry-editor').close();
      });
    }""",items)
    page.click('#preview-book')
    def download():
        with page.expect_download() as dl:
            page.click('#download-book')
        return dl.value.path().read_text(encoding='utf-8-sig')
    assert 'private-' not in download()
    page.evaluate("""() => {
      const append = document.body.append.bind(document.body);
      document.body.append = (...nodes) => {
        append(...nodes);
        for (const f of nodes) if (f.tagName==='IFRAME') f.contentWindow.print=()=>{
          window.printRows=[...f.contentDocument.querySelectorAll('article')].map(a=>a.textContent);
        };
      };
    }""")
    page.click('#print-book')
    assert 'private-' not in page.evaluate("printRows.join('')")
    page.click('#with-notes')
    exported = download().split('────────────')
    page.click('#print-book')
    printed = page.evaluate('printRows')
    assert len(printed)==len(exported)==117
    log = ['僅顯示有筆記的項目｜篩選 2 筆，重載後讀回 117 筆']
    for i,item in enumerate(items):
        title = item['title']
        for text in (exported[i],printed[i]):
            assert title in text and f'private-{i}-<b>測試</b>' in text, title
        for feature in ('儲存及讀回筆記','複製公開資訊','文字檔匯出','列印版面'):
            log.append(feature+'｜'+title)
    for item in items:
        if item['hash'].startswith(('#spots-item-','#food-item-')):
            print(item['hash'],flush=True)
            page.goto(origin+'index.html?case='+str(len(log))+item['hash'])
            page.wait_for_function("""title => document.activeElement.matches('.spot-card,[data-meal-day]')
                && document.activeElement.textContent.includes(title)""",arg=item['title'],timeout=2500)
            log.append('分享直達｜'+item['title'])
    assert not errors, errors
    assert len(log)==500
    browser.close()

Path('notebook-checks.md').write_text(
    '# 個人手帳 500 項核對紀錄\n\n以功能 × 資料項目計數。執行 `python scripts/check_notebook.py`，使用 Chromium 模擬剪貼簿與列印呼叫，核對列印文件內容及實際下載的文字檔。\n\n'
    + ''.join(f'{i}. {line}\n' for i,line in enumerate(log,1)),encoding='utf-8')
print(len(log),'checks passed')
