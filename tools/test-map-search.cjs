const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function check(page, query, name, area = false) {
  const input = page.locator('.place-search input');
  await input.fill(query);
  if (query === 'NVIT') await input.press('Enter');
  else await page.locator('[role=option]').first().tap();
  const label = page.locator('.search-focus span');
  await page.waitForFunction(text => document.querySelector('.search-focus span')?.textContent.includes(text), name);
  const panel = page.locator('.resource-details');
  const action = area ? panel.getByRole('button', {name:'Use my location'}) : panel.getByRole('button', {name:'Directions'});
  assert((await panel.locator('h2').innerText()).includes(name));
  if (area) {
    assert.equal(await panel.locator('a[href]').count(), 0);
    assert.equal(await panel.getByRole('button', {name:'Directions'}).count(), 0);
  }
  await page.waitForTimeout(150);
  const rect = await label.boundingBox(), card = await panel.boundingBox(), bar = await input.boundingBox();
  const button = await action.boundingBox();
  const info = JSON.stringify({query,viewport:page.viewportSize(),rect,card,button});
  assert(rect.y > bar.y + bar.height && (rect.y + rect.height < card.y || rect.x > card.x + card.width), info);
  assert(rect.x >= 0 && rect.x + rect.width <= page.viewportSize().width, info);
  assert(button.y >= card.y && button.y + button.height <= card.y + card.height + 1, info);
  await action.tap({trial:true});
}

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage({hasTouch:true, permissions:['geolocation'], serviceWorkers:'block'});
    await page.addInitScript(() => {
      localStorage.setItem('lifeline-guide-seen','1');
      navigator.geolocation.getCurrentPosition = callback => { window.deliverFix = () => callback({
        coords:{latitude:7.202,longitude:8.15,accuracy:10}
      }); };
    });
    await page.route('**/api/**', route => route.fulfill({json:[]}));
    await page.goto(process.env.SEARCH_URL || 'http://127.0.0.1:5187/', {waitUntil:'domcontentloaded'});
    page.setDefaultTimeout(5000);
    await page.locator('.gra-area-label').waitFor();
    assert.equal(await page.locator('.gra-area-label').innerText(), 'GRA \u00b7 FUHSO / NVIT area');
    for (const [width,height] of [[360,720],[320,568],[640,360],[1366,768]]) {
      await page.setViewportSize({width,height});
      await check(page,'St. Anthony','St. Anthony');
      if (width === 360) {
        await page.evaluate(() => window.deliverFix());
        await page.waitForTimeout(250);
        assert.equal(await page.locator('.you-pin').count(),0);
      }
      await check(page,'Old Double K','FUHSO',true);
      await check(page,'NVIT','NVIT',true);
      await check(page,'Otia Hospital','Otia Hospital');
      console.log('PASS search and directions', width, height);
    }
    // With an explicit start, an exact search result should open native directions offline.
    await page.setViewportSize({width:360,height:720});
    await check(page, 'St. Anthony', 'St. Anthony');
    await page.getByRole('button', {name:'I am here', exact:true}).tap();
    await page.context().setOffline(true);
    await check(page, 'Otia Hospital', 'Otia Hospital');
    await page.locator('.resource-details').getByRole('button', {name:'Directions'}).tap();
    await page.locator('.route-result').waitFor();
    assert.equal(await page.locator('.search-focus').count(), 0);
    console.log('PASS offline route from a searched landmark');
  } finally { await browser.close(); }
})();
