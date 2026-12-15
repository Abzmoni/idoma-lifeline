const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function check(browser, lang) {
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  await page.addInitScript(code => localStorage.setItem('lifeline-language', code), lang);
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  await page.goto(process.env.GUIDE_URL || 'http://127.0.0.1:5187/', {waitUntil:'domcontentloaded'});
  for (const [width, height] of [[360,720],[320,568],[390,844],[640,360],[844,390],[1366,768]]) {
    await page.setViewportSize({width, height});
    await page.click(width === 360 ? '.guide-prompt .primary' : '.header-guide');
    for (let i = 1; i <= 5; i++) {
      await page.waitForSelector('.guide-step', {state:'visible'});
      const result = await page.evaluate(() => {
        const box = selector => document.querySelector(selector)?.getBoundingClientRect();
        const card = document.querySelector('.guide-card');
        const r = box('.guide-card'), s = box('.guide-spotlight');
        return {
          step: document.querySelector('.guide-step').textContent,
          overflow: card.scrollHeight - card.clientHeight,
          visible: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
          lit: !!s,
          aligned: !s || (s.left >= 4 && s.top >= 4 && s.right <= innerWidth - 4 && s.bottom <= innerHeight - 4 &&
            (r.top > s.bottom || r.bottom < s.top || r.right < s.left || r.left > s.right))
        };
      });
      assert.equal(result.overflow, 0, lang + ' ' + width + ' step ' + i);
      assert.equal(result.step, 'Step ' + i + ' of 5');
      assert(result.visible && result.aligned && result.lit === (i !== 5), JSON.stringify({width,i,result}));
      if (i === 5) assert.equal(await page.getAttribute('.guide-call','href'), 'tel:112');
      await page.click('.guide-actions .primary');
    }
    assert.equal(await page.locator('.guide-layer,.guide-prompt').count(), 0);
  }
  await page.click('.header-guide');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.guide-layer', {state:'detached'});
  console.log(lang, 'passed');
}
(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try { await Promise.all(['en','pcm'].map(lang => check(browser, lang))); }
  finally { await browser.close(); }
})();
