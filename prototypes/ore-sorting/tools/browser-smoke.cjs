"use strict";
// Optional developer check: node tools/browser-smoke.cjs [--live]
// Requires Playwright and Chrome, or set BROWSER_CHANNEL to chromium.
const {chromium} = require("playwright");
const {pathToFileURL} = require("node:url");
const {join} = require("node:path");
const assert = require("node:assert/strict");

const live = process.argv.includes("--live");
const game = pathToFileURL(join(__dirname,"..","index.html")).href;
const sizes = [[320,670],[390,844],[680,740],[760,820],[1024,680],[1280,720],[1536,864]];
const desktop = {width:1280,height:800};

async function verify(browser) {
  const page = await browser.newPage({viewport:desktop,reducedMotion:"reduce"});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e=>errors.push(String(e)));
  page.on("console", m=>{ if (m.type()==="error") errors.push(m.text()); });
  const key = k=>page.keyboard.press(k);
  const first = selector=>page.locator(selector).first();
  const visible = selector=>first(selector).waitFor();
  const ready = ()=>visible("[data-action=start]");
  const dialog = first("#receipt-dialog[open]");
  async function choose() {
    await visible("[data-action=augment]");
    await key("1");
    if (await page.locator("#dual-dialog[open]").count()) {
      await first("#dual-dialog [type=submit]").click();
    }
    await ready();
  }
  async function begin(seed) {
    await page.goto(game+"?seed="+seed);
    await key("Space");
    await choose();
  }
  async function market() {
    await key("s");
    await visible("#market-dialog[open]");
  }
  async function closeMarket() {
    await key("Escape");
    await page.locator("#market-dialog").waitFor({state:"hidden"});
  }
  async function checkLayout() {
    const overflow = await page.evaluate(()=>[document.documentElement,
      ...document.querySelectorAll(".bin,.controls,dialog[open],.process-choice,.receipt-row,.shop-card")]
      .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
    assert.deepEqual(overflow,[],JSON.stringify(page.viewportSize()));
  }

  for(const [seed,number,slot,id,payout] of [
    [196,"1","4","calcite","36,000"],[18,"2","2","malachite","750"],
    [37,"3","2","amethyst","72"],[10,"4","2","pyrite","600"],
  ]){
    await begin(seed);
    await market();
    await key(slot);
    await visible(".purchased");
    await closeMarket();
    await key(number);
    await visible("#process-dialog[open]");
    await key("s");
    assert.equal(await page.locator("#market-dialog[open]").count(),0);
    await key("2");
    await visible(".process-toggle.special");
    assert.equal(await first("#wallet").textContent(),"26");
    await key("Space");
    await key(number);
    await visible("#meter-"+id);
    assert.equal(await page.locator("dialog[open]").count(),0);
    await visible("#meter-"+id+'[data-state="lit"]');
    await visible("[data-action=augment]");
    await key("r");
    await dialog.waitFor();
    await key("1");
    assert.ok(await dialog.isVisible());
    assert.ok((await dialog.innerText()).includes(payout));
    await key("Escape");
    await choose();
    assert.equal(await first("#money-"+id).textContent(),payout);
    if(seed===196){
      for(const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await checkLayout();
        const controls = await first(".controls").boundingBox();
        assert.ok(controls.y+controls.height<=height+1,"controls at "+width);
        for(const action of ["process","receipt","shop"]) {
          await first('[data-action="'+action+'"]').click();
          await visible("dialog[open]");
          await checkLayout();
          await key("Escape");
        }
      }
      await page.setViewportSize(desktop);
    }
  }

  await begin(221);
  await market();
  await visible('[data-id="twin-crusher"] .link-ticket');
  await begin(219);
  await market();
  await first('[data-action=buy][data-id="amethyst-bin"]').click();
  await closeMarket();
  await key("3");
  await visible(".process-choice .caution");
  await key("2");
  await visible("#active-engine.paused");
  await key("3");
  await key("1");
  assert.equal(await page.locator(".paused").count(),0);

  // A failed run keeps its receipts accessible until the player retries.
  await begin(4);
  for(let t=1;t<=8;t++) {
    if([2,5,6].includes(t)) await choose();
    await ready();
    await key("Space");
    await visible("[data-action=skip]");
    assert.equal(await page.locator(".log-receipt:enabled").count(),0);
    await key("Space");
    await page.locator("[data-action=skip]").waitFor({state:"detached"});
  }
  await visible(".ending");
  assert.ok((await first(".final-totals").innerText()).includes("7,120"));
  assert.equal(await page.locator(".turn-chart button").count(),8);
  await page.setViewportSize({width:320,height:670});
  await first(".history summary").click();
  await first('.log-receipt[data-id="2"]').click();
  assert.equal(await dialog.getAttribute("data-turn"),"2");
  await key("ArrowLeft");
  await key("ArrowLeft");
  assert.equal(await dialog.getAttribute("data-turn"),"1");
  await checkLayout();
  await key("Escape");
  await first('.turn-chart [data-id="8"]').click();
  assert.equal(await dialog.getAttribute("data-turn"),"8");
  await key("r");
  await first("[data-action=retry]").click();
  await visible("[data-action=augment]");
  assert.equal(await page.locator("[data-action=receipt]").count(),0);
  assert.equal(await first("[data-action=augment]").getAttribute("data-id"),"crystal");
  await page.setViewportSize(desktop);

  // Use the public controls for a deterministic complete run. Do not alter the game's clock.
  await page.emulateMedia({reducedMotion:live?"no-preference":"reduce"});
  await begin(606);
  const times = [];
  for(let t=1;t<=20;t++) {
    if(t>1 && (t%4===1 || t%4===2)) await choose();
    await ready();
    await market();
    const buy=first(".shop-card:enabled:not(:has(.swap-tag))");
    if(await buy.count()) await buy.click();
    await closeMarket();
    const started=Date.now();
    await key("Space");
    await visible("[data-action=skip]");
    await key("s");
    await key("r");
    assert.equal(await page.locator("dialog[open]").count(),0);
    if(t===20) {
      assert.equal(await page.locator(".train-rock").count(),0);
      await visible("#machine[data-capped=true]");
    } else if(!live) await key("Space");
    await page.locator("[data-action=skip]").waitFor({state:"detached",timeout:30000});
    times.push(Date.now()-started);
  }
  await visible("[data-action=endless]");
  await first(".peak-link").click();
  assert.equal(await dialog.getAttribute("data-turn"),"19");
  await key("ArrowRight");
  assert.equal(await dialog.getAttribute("data-turn"),"20");
  const body=await dialog.innerText();
  assert.ok(body.includes("999개") && body.includes("499,500"));
  await key("Escape");
  await first("[data-action=endless]").click();
  await choose();
  assert.equal(await first("#app").getAttribute("data-turn"),"21");
  assert.deepEqual(errors,[]);
  console.log("Four processes, seven layouts, links, receipts, retry, cap, 20 turns and endless passed.");
  if(live) console.log("Playback ms",times);
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||"chrome",headless:true});
  try { await verify(browser); } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
