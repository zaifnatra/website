// Run against npm run preview with Chrome and playwright-core available.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 640 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(process.argv[2] || 'http://localhost:4173');
  await page.waitForSelector('body.walking');
  page.setDefaultTimeout(6000);
  assert.equal(await page.isVisible('.radar-map'), false);
  await page.mouse.click(675, 305);
  await page.waitForSelector('#register-dialog[open]');
  await page.keyboard.press('Escape');
  await page.keyboard.press('f');
  assert.equal(await page.getAttribute('#torch-button', 'aria-pressed'), 'true');
  await page.keyboard.press('g');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#controls-dialog[open]');
  assert.equal(await page.isChecked('#gi'), false);
  assert.equal(await page.isChecked('#motion-toggle'), false);
  await page.selectOption('#quality', 'low');
  assert.equal(await page.innerText('#dimensions'), '672 × 448 · JPEG');
  async function still() {
    const downloading = page.waitForEvent('download');
    await page.click('#still');
    const photo = await readFile(await (await downloading).path());
    assert.equal(photo.readUInt16BE(), 0xffd8);
    return photo;
  }
  let previous = await still();
  for (const id of ['gi', 'torch', 'shafts', 'reflections']) {
    await page.click('#' + id);
    const photo = await still();
    assert.ok(!previous.equals(photo), id + ' should change the captured frame');
    previous = photo;
  }
  await page.keyboard.press('Escape');
  for (const [width, height] of [[390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.click('[data-open="controls-dialog"]');
    await page.click('#restart');
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.click('[data-camp-visit]');
  const pad = await page.locator('.touch-controls').boundingBox();
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height - 12);
  await page.mouse.down();
  await page.waitForFunction(() => Number(document.querySelector('#walk-distance').textContent) > 0);
  await page.mouse.up();
  await page.click('#reset-button');
  await page.waitForSelector('#welcome-note');
  assert.equal(await page.isVisible('.touch-controls'), false);
  await page.click('[data-camp-time]');
  await page.click('nav [data-open="projects-dialog"]');
  await page.waitForSelector('#projects-dialog[open]');
  assert.deepEqual(errors, []);
  console.log('Camera, JPEG, lighting, mobile controls and portfolio checks passed.');
} finally {
  await browser.close();
}
