'use strict';
// Requires playwright-core, a running HTTP server and a Chromium executable.
// BASE_URL and CHROMIUM_PATH can be set for non-default installations.
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--single-process', '--no-zygote']
  });
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    await page.goto(process.env.BASE_URL || 'http://127.0.0.1:8000/', {waitUntil: 'networkidle'});
    await page.locator('#menu-play').click();
    assert.equal(await page.locator('#opponent-picker').evaluate(element => element.open), true);
    await page.locator('#encounter-skip').click();
    assert.equal(await page.locator('#opponent-picker').evaluate(element => element.open), false);
    assert.equal(await page.locator('.spot').count(), 1);
    assert.match(await page.locator('#player-glove img').first().getAttribute('src'), /player\.png/);

    await page.locator('#shop-toggle').click();
    await page.locator('.shop-item').filter({hasText: 'ЛУПА'}).click();
    await page.locator('#shop-toggle').click();
    await page.locator('#inventory-selected').click();
    await page.locator('.inventory-option').filter({has: page.locator('img[src*="magnifier"]')}).click();
    assert.equal(await page.locator('#next-card-preview').isVisible(), true);

    await page.locator('#deck').click();
    assert.equal(await page.locator('.deck-entry').count(), 52);
    await page.locator('#discard').click();
    assert.equal(await page.locator('#deck-summary').textContent(), '0 карт');
    await page.locator('#show-deck').click();
    await page.locator('#close-deck').click();

    await page.locator('.wager').click();
    assert.equal(await page.locator('#deal').isEnabled(), true);
    // Fix the next four cards so this test always reaches the player's turn.
    await page.evaluate(() => {
      deck = [...freshDeck(), {rank:'7',suit:'♦'}, {rank:'6',suit:'♥'}, {rank:'9',suit:'♣'}, {rank:'10',suit:'♠'}];
    });
    await page.locator('#deal').click();
    await page.waitForFunction(() => !document.querySelector('#stand').hidden, null, {timeout: 6000});
    assert.equal(await page.locator('#dealer-hand .card').count(), 2);
    assert.equal(await page.locator('.spot .hand .card').count(), 2);
    assert.equal(await page.locator('#next-card-preview').isHidden(), true);

    for (const [width, height] of [[320,568], [390,844], [844,390], [1024,572], [1920,1080]]) {
      await page.setViewportSize({width, height});
      const table = await page.locator('.table').boundingBox();
      const bar = await page.locator('.action-bar').boundingBox();
      const dealer = await page.locator('#dealer-hand .card').first().boundingBox();
      const player = await page.locator('.spot .hand .card').first().boundingBox();
      assert.equal(Math.round(table.width), width, `table width at ${width}x${height}`);
      assert.equal(Math.round(table.y), 0, `table top at ${width}x${height}`);
      assert.equal(Math.round(table.height + bar.height), height, `viewport coverage at ${width}x${height}`);
      assert.ok(dealer.y + dealer.height < player.y, `hands overlap at ${width}x${height}`);
    }

    await page.setViewportSize({width: 390, height: 844});
    await page.locator('#stand').click();
    await page.waitForFunction(() => ['ДАЛЬШЕ', 'НОВАЯ ИГРА'].includes(document.querySelector('#deal-label').textContent), null, {timeout: 12000});
    // A long hand should overlap compactly rather than leave the viewport.
    await page.evaluate(() => {
      hands[0].cards = Array.from({length: 11}, () => ({rank: '2', suit: '♠'}));
      render();
    });
    assert.equal(await page.locator('.spot .hand.crowded .card').count(), 11);
    const first = await page.locator('.spot .hand .card').first().boundingBox();
    const last = await page.locator('.spot .hand .card').last().boundingBox();
    assert.ok(first.x >= 0 && last.x + last.width <= 390, 'long hand leaves the screen');
    // Exercise both special opponents with deterministic cards.
    await page.evaluate(() => {
      resetRun(); sound = false; opponent = opponents.find(person => person.id === 'magician');
      hands[0].bet = 10; hands[0].cards = [{rank:'10',suit:'♠'}, {rank:'8',suit:'♣'}];
      dealer = [{rank:'9',suit:'♥'}, {rank:'4',suit:'♦'}]; phase = 'playing'; render();
    });
    await page.evaluate(() => finishPlayers());
    await page.waitForFunction(() => phase === 'result', null, {timeout: 8000});
    assert.equal(await page.evaluate(() => dealer[1].rank), '8');
    assert.equal(await page.evaluate(() => hands[0].cards[1].rank), '4');

    await page.evaluate(() => {
      resetRun(); sound = false; opponent = opponents.find(person => person.id === 'sharper');
      hands[0].bet = 10; hands[0].cards = [{rank:'10',suit:'♠'}, {rank:'8',suit:'♣'}];
      dealer = [{rank:'9',suit:'♥'}, {rank:'4',suit:'♦'}];
      deck = [{rank:'K',suit:'♠'}, {rank:'2',suit:'♠'}]; discard = [];
      dealerValue = cards => cards[cards.length - 1].rank === '2' ? 0 : 5;
      phase = 'dealer'; render();
    });
    await page.evaluate(() => drawForDealer());
    assert.equal(await page.evaluate(() => replacementUsed), true);
    assert.equal(await page.evaluate(() => dealer[dealer.length - 1].rank), 'K');
    assert.equal(await page.evaluate(() => discard[0].rank), '2');

    // Winning the fifth finger must advance to a new encounter.
    await page.evaluate(() => {
      resetRun(); sound = false; opponent = opponents[0]; dealerFingers = 4;
      hands[0].bet = 10; hands[0].cards = [{rank:'10',suit:'♠'}, {rank:'9',suit:'♣'}];
      dealer = [{rank:'10',suit:'♥'}, {rank:'7',suit:'♦'}];
    });
    await page.evaluate(() => settle());
    assert.equal(await page.evaluate(() => matchOver), true);
    await page.locator('#deal').click();
    assert.equal(await page.locator('#opponent-picker').evaluate(element => element.open), true);
    assert.equal(await page.evaluate(() => defeated.includes('beggar')), true);
    await page.locator('#encounter-skip').click();
    assert.deepEqual(errors, []);
    console.log('Браузер: меню, встреча, магазин, предмет, колода, ставки, раздача, способности, победа и адаптивность проверены');
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
