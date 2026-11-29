const { test, expect } = require('@playwright/test');

async function seed(page, control) {
  await page.goto('/panel/style.css');
  await page.evaluate((control) => {
    localStorage.setItem('pb-demo-config', JSON.stringify({
      night: { enabled: false }, display: { idleReturnSec: 0 }, shortcuts: [],
      pages: [{ id: 'work', title: 'Work', enabled: true, widgets: [
        { id: 'keys', type: 'numpad', x: 0, y: 0, w: 6, h: 6, options: { control } },
      ] }],
    }));
  }, control);
}

test('all 17 keys fit in both orientations and rapid taps send the native key IDs in order', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 360 });
  await seed(page, true);
  await page.goto('/panel/');
  const pad = page.locator('.w-numpad');
  const key = (name) => pad.getByRole('button', { name, exact: true });

  for (const viewport of [{ width: 780, height: 360 }, { width: 360, height: 780 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    await expect(pad.locator('button')).toHaveCount(17);
    await expect.poll(async () => {
      const bounds = await pad.boundingBox();
      const boxes = await Promise.all((await pad.locator('button').all()).map(button => button.boundingBox()));
      return boxes.every(b => b && b.width >= 30 && b.height >= 30 && b.x >= bounds.x && b.y >= bounds.y
        && b.x + b.width <= bounds.x + bounds.width + 1 && b.y + b.height <= bounds.y + bounds.height + 1);
    }).toBe(true);
    expect((await key('0').boundingBox()).width).toBeGreaterThan((await key('1').boundingBox()).width * 1.8);
    expect((await key('+').boundingBox()).height).toBeGreaterThan((await key('9').boundingBox()).height * 1.8);
    expect((await key('Enter').boundingBox()).height).toBeGreaterThan((await key('3').boundingBox()).height * 1.8);
  }

  await page.evaluate(() => {
    const original = window.fetch;
    window.keyPosts = [];
    window.fetch = async (input, init) => {
      const path = String(input);
      if (path.includes('/api/widget/work/keys/numpad/')) {
        const response = await original(input, init);
        window.keyPosts.push([path.split('/').pop(), init.method, response.status]);
        return response;
      }
      return original(input, init);
    };
    for (const button of document.querySelectorAll('.w-numpad button')) button.click();
  });
  await expect.poll(() => page.evaluate(() => window.keyPosts)).toEqual([
    'numlock', 'numpaddivide', 'numpadmultiply', 'numpadsubtract', 'numpad7', 'numpad8', 'numpad9', 'numpadadd',
    'numpad4', 'numpad5', 'numpad6', 'numpad1', 'numpad2', 'numpad3', 'numpadenter', 'numpad0', 'numpaddecimal',
  ].map(id => [id, 'POST', 200]));
});

test('control starts disabled and Live preview draws the keypad without sending a key', async ({ page }) => {
  await seed(page, false);
  await page.goto('/panel/');
  await expect(page.locator('.w-numpad').getByRole('button', { name: '5', exact: true })).toBeDisabled();
  await seed(page, true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/settings/#pages');
  await expect(page.locator('#canvas .wb')).toContainText('Numpad');
  await page.locator('#stageSeg [data-v="live"]').click();
  const frame = page.frameLocator('#previewBox iframe');
  const keypad = frame.locator('.w-numpad');
  const five = keypad.getByRole('button', { name: '5', exact: true });
  await expect(keypad.locator('button')).toHaveCount(17);
  const panel = page.frames().find(f => f.url().includes('preview=1'));
  await panel.evaluate(() => {
    const original = window.fetch;
    window.keyPosts = 0;
    window.fetch = (input, init) => {
      if (String(input).includes('/numpad/')) window.keyPosts++;
      return original(input, init);
    };
  });
  await five.click();
  await page.locator('#screenSeg [data-screen="upright"]').click();
  await expect(keypad.locator('button')).toHaveCount(17);
  await five.click();
  expect(await panel.evaluate(() => window.keyPosts)).toBe(0);
});
