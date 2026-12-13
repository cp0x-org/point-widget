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
  let portfolio=false;
  let collision=false;
  await page.route('**/api/portfolio?*', r => {
    const address=new URL(r.request().url()).searchParams.get('addresses');
    return portfolio ? r.fulfill({json:[{address,assetByProtocols:{remote:{name:'Remote portfolio',value:25}}}]})
      : r.fulfill({status:503,json:{message:'Offline'}});
  });
  await page.route('**/api/user-points?*', r => {
    if (count === null) return r.fulfill({status:503,json:{}});
    const account = new URL(r.request().url()).searchParams.get('account');
    return r.fulfill({json:{status:'OK',data:{
      account:wrong ? 'not-the-wallet' : account, provider:'Rewards',release,observedAt:'2026-11-10T12:00:00Z',
      points:(collision?['asset-2','asset-1']:['asset-1']).map(id=>({id,name:'Round',quantity:count}))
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
  wrong=false;
  collision=true;
  release='Season one';
  portfolio=true;
  await page.reload();
  await wait('[data-origin="source"] [data-estimate="38"]');
  await page.getByText('Remote portfolio', {exact:true}).first().waitFor({timeout:6000});
  portfolio=false;
  const failed=page.waitForResponse(r=>r.url().includes('/api/portfolio?')&&r.status()===503,{timeout:6000});
  await page.evaluate(()=>window.dispatchEvent(new Event('visibilitychange')));
  await failed;
  await page.getByText(/Portfolio unavailable/).waitFor({timeout:6000});
  if(await page.getByText('Remote portfolio',{exact:true}).count()) throw Error('stale portfolio counted');
  await wait('[data-origin="source"] [data-estimate="38"]');
  const published=page.locator('[data-origin="source"]');
  for (const id of ['asset-1','asset-2']) {
    const target=published.filter({hasText:id});
    if(await target.count()!==1)throw Error('source ID missing from balance');
    if(!(await target.locator('select').getAttribute('aria-label')).includes(id))throw Error('ambiguous selector');
    await target.locator('select').selectOption({label:'Round'});
    await page.locator('.recharts-legend-item').filter({hasText:id}).waitFor({timeout:6000});
  }
  await fit('same-name');
  await page.getByLabel('Manual asset').fill('Round');
  await page.getByLabel('Quantity',{exact:true}).fill('8');
  await click('Add balance');
  const matches=page.locator('[data-origin="manual"]').filter({has:page.locator('strong').filter({hasText:/^Round/})});
  if(await matches.count()!==2)throw Error('manual duplicates missing');
  for(const row of await matches.all())await row.locator('select').selectOption({label:'Round'});
  const slice=page.locator('.recharts-pie-sector path').first();
  await page.waitForFunction(()=>document.querySelectorAll('.recharts-pie-sector path').length===4,undefined,{timeout:6000});
  await page.locator('.recharts-wrapper').first().evaluate(el=>el.scrollIntoView({block:'center'}));
  await slice.hover({timeout:6000});
  const shown=page.locator('.recharts-tooltip-item-value').filter({hasText:'$16.00'}).first();
  await shown.waitFor({timeout:6000});
  const within=await shown.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
  });
  await page.mouse.move(0,0);
  await page.fill('#projectName','Grouped input');
  await page.locator('#projectFDV').pressSequentially('1,234,567');
  if(await page.inputValue('#projectFDV')!=='1,234,567')throw Error('grouping changed while typing');
  await page.fill('#tokenPercent','1');
  await page.fill('#totalPoints','100');
  await click('Save scenario');
  const group=page.locator('tbody tr').filter({hasText:'Grouped input'});
  await group.getByRole('button',{name:'Edit'}).click({timeout:6000});
  const editedRow=page.locator('tbody tr').filter({has:page.locator('input[value="Grouped input"]')});
  const fdv=editedRow.locator('input').nth(1);
  await fdv.click();
  await fdv.press('ControlOrMeta+a');
  await fdv.press('Backspace');
  if(await fdv.inputValue())throw Error('could not clear the previous value');
  await fdv.pressSequentially('2,345,678');
  const typed=await fdv.inputValue();
  if(typed!=='2,345,678')throw Error('inline grouped edit mismatch '+typed);
  await editedRow.getByRole('button',{name:'Save',exact:true}).click({timeout:6000});
  await group.getByText(/2,345,678/).waitFor({timeout:6000});
  if(!within)throw Error('manual tooltip outside the viewport');
  await page.evaluate(()=>Object.defineProperty(window.crypto,'randomUUID',{value:undefined,configurable:true}));
  await page.getByLabel('Manual asset').fill('Small');
  for(const ambiguous of ['0,001','1,234']){
    const snapshot=await page.evaluate(()=>JSON.stringify(localStorage));
    await page.getByLabel('Quantity',{exact:true}).fill(ambiguous);
    await click('Add balance');
    if(await page.evaluate(()=>JSON.stringify(localStorage))!==snapshot)throw Error('comma input changed saved balances');
    if(await page.getByLabel('Quantity',{exact:true}).inputValue()!==ambiguous)throw Error('invalid input disappeared');
    await page.getByRole('alert').filter({hasText:/decimal point/}).waitFor({timeout:4000});
  }
  await page.getByLabel('Quantity',{exact:true}).fill('0.0000001');
  await click('Add balance');
  const small=page.locator('[data-origin="manual"]').filter({hasText:'Small'});
  await small.getByRole('button',{name:'Edit'}).click({timeout:5000});
  if(await page.getByLabel('Quantity',{exact:true}).inputValue()!=='0.0000001')throw Error('small number changed');
  await click('Save balance');
  await page.fill('#projectName','Fractional');
  await page.fill('#projectFDV','0.0000001');
  await page.fill('#tokenPercent','.5');
  await page.fill('#totalPoints','5');
  await click('Save scenario');
  const scenario=page.locator('tbody tr').filter({hasText:'Fractional'});
  await scenario.getByRole('button',{name:'Edit'}).click({timeout:5000});
  const editor=page.locator('tbody tr').filter({has:page.locator('input[value="Fractional"]')});
  await editor.getByRole('button',{name:'Save',exact:true}).click({timeout:5000});
  await scenario.getByRole('button',{name:'Edit'}).waitFor({timeout:5000});
  const mixed=JSON.stringify([null, {name:'Bad ',quantity:5}, {name:'Older balance',quantity:7}]);
  const projects=JSON.stringify({bad:null,valid:{id:8,name:'Prior',fdv:10,percent:1,totalPoints:100}});
  await page.evaluate(([balances,projects])=>{
    localStorage.setItem('customAssets',balances);
    localStorage.setItem('projects',projects);
  },[mixed,projects]);
  await page.reload();
  await page.getByText(/Older balance · 7/).waitFor({timeout:6000});
  await page.getByText('Use inputs from Prior').waitFor({timeout:6000});
  await page.getByText(/older records could not be read/i).waitFor({timeout:6000});
  await fit('partial-migration');
  portfolio=true;
  await page.evaluate(()=>localStorage.setItem(Object.keys(localStorage).find(k=>k.startsWith('points:v2:')),'{bad'));
  await page.reload();
  await wait('[data-origin="source"] [data-quantity="19"]');
  await page.getByText('Remote portfolio',{exact:true}).first().waitFor({timeout:6000});
  if(await page.locator('[data-origin="manual"]').count()||await page.locator('[data-origin] select:enabled').count())
    throw Error('unavailable storage accepted changes');
  if(await page.locator('#projectName:enabled, form button:enabled, [data-review] button:enabled').count())
    throw Error('writable controls after storage failure');
  if(!await page.evaluate(([b,p])=>localStorage.getItem('customAssets')===b && localStorage.getItem('projects')===p &&
     localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('points:v2:')))==='{bad',[mixed,projects]))
    throw Error('original data changed');
  await fit('read-only');
});
