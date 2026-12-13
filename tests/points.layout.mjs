import { defineScenario } from '@uilint/cli';
import { defineLayoutSpec, inside, gte } from '@uilint/core';

const spec = defineLayoutSpec(ctx => {
  const main = ctx.el('main', 'Points portfolio');
  ctx.must(inside(main, ctx.view, { left: gte(0), right: gte(0) }, 'Wallet content stays visible'));
});

export default defineScenario('balances', async runtime => {
  const { page } = runtime;
  const legacy = JSON.stringify([{id: 9, name:'backpack points', quantity:32000, price:999}]);
  await page.addInitScript(s => {
    if (localStorage.getItem('customAssets') === null) localStorage.setItem('customAssets',s);
  }, legacy);
  let count = null;
  let release = 'Season one';
  let wrong = false;
  await page.route('**/api/portfolio?*', r => r.fulfill({status:503,json:{message:'Offline'}}));
  await page.route('**/api/user-points?*', r => {
    if (count === null) return r.fulfill({status:503,json:{}});
    const account = new URL(r.request().url()).searchParams.get('account');
    return r.fulfill({json:{status:'OK',data:{
      account:wrong ? 'not-the-wallet' : account, provider:'Rewards',release,observedAt:'2026-11-10T12:00:00Z',
      points:[{id:'asset-1',name:'Round',quantity:count}]
    }}});
  });
  await runtime.goto('index.html');
  const click = name => page.getByRole('button',{name,exact:true}).click({timeout:6000});
  const wait = selector => page.waitForSelector(selector,{timeout:6000});
  const refresh = () => click('Refresh balances');
  const fit = async label => {
    const issues = await page.evaluate(() => {
      const errors = [];
      if(document.documentElement.scrollWidth > innerWidth+1) errors.push('page');
      for (const el of document.querySelectorAll('main [data-origin],main [data-review],main [data-estimate],main form,main [data-source-status]')) {
        const box=el.getBoundingClientRect();
        if (box.width<=0 || box.right>innerWidth+1 || box.left<-1 || el.scrollWidth>el.clientWidth+1) errors.push(el.outerHTML.slice(0,55));
      }
      return errors;
    });
    if(issues.length)throw Error(issues.join('; '));
    await runtime.snapshot(label,spec);
  };
  await wait('[data-review]');
  await page.getByText(/Source unavailable/).waitFor({timeout:6000});
  if(await page.locator('[data-origin]').count()) throw Error('outage created a holding');
  await page.getByLabel('Manual asset').fill('Round');
  await page.getByLabel('Quantity',{exact:true}).fill('8');
  await click('Add balance');
  await wait('[data-origin="manual"] [data-quantity="8"]');
  await fit('offline');
  count=17;
  await refresh();
  await wait('[data-origin="source"] [data-quantity="17"]');
  await page.fill('#projectName','Round');
  await page.fill('#projectFDV','1000');
  await page.fill('#tokenPercent','10');
  await page.fill('#totalPoints','50');
  await click('Save scenario');
  await page.locator('[data-origin="source"] select').selectOption({label:'Round'});
  await wait('[data-origin="source"] [data-estimate="34"]');
  count=19;
  await refresh();
  await wait('[data-origin="source"] [data-estimate="38"]');
  await page.reload();
  await wait('[data-origin="source"] [data-estimate="38"]');
  await wait('[data-origin="manual"] [data-quantity="8"]');
  await wait('[data-origin="manual"] [data-estimate=""]');
  const text = await page.evaluate(() => localStorage.getItem('customAssets'));
  if(text!==legacy) throw Error('legacy source changed');
  await click('Copy as manual');
  await wait('[data-origin="manual"] [data-quantity="32000"]');
  await fit('confirmed');
  release='New release with an unusually long name '.repeat(5).trim();
  await refresh();
  await wait('[data-origin="source"] [data-estimate=""]');
  await fit('new-release');
  wrong=true;
  await refresh();
  await page.getByText(/Source unavailable/).waitFor({timeout:6000});
  if(await page.locator('[data-origin="source"]').count()) throw Error('mismatched wallet accepted');
});
