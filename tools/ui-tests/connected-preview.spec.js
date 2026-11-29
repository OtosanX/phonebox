const { test, expect } = require('@playwright/test');

test('automatic detects the selected display and manual presets keep the editor and preview in step', async ({ page }) => {
  await page.goto('/panel/style.css');
  await page.evaluate(() => localStorage.removeItem('pb-editor-screen'));
  await page.goto('/settings/#pages');
  const canvas = page.locator('#canvas');
  await expect(canvas).toHaveAttribute('data-rows', '6');
  await page.evaluate(async () => {
    cfg.display.tabletRows = true;
    window.deviceFixture = [
      { id: 'tablet', name: 'Tablet', lastSeen: Date.now(), viewport: { width: 1024, height: 768 } },
      { id: 'phone', name: 'Phone', lastSeen: Date.now(), viewport: { width: 844, height: 390 } },
    ];
    const fetchDemo = window.fetch;
    window.fetch = (input, init) => String(input).endsWith('/api/phones')
      ? Promise.resolve(Response.json(window.deviceFixture)) : fetchDemo(input, init);
    await loadPhones(false);
  });
  const picker = page.locator('#stage .preview-device');
  const preview = page.locator('#previewBox iframe');
  const previewRoot = page.frameLocator('#previewBox iframe').locator('html');
  const preset = (name) => page.locator(`#screenSeg [data-screen="${name}"]`);
  await expect(preset('auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toHaveAttribute('data-rows', '10');
  await picker.selectOption('phone');
  await expect(canvas).toHaveAttribute('data-rows', '6');
  await picker.selectOption('');
  await expect(canvas).toHaveAttribute('data-rows', '10');
  await page.locator('#stageSeg [data-v="live"]').click();
  await expect(preview).toHaveCSS('width', '1024px');
  await expect(previewRoot).toHaveCSS('--pb-rows', '10');
  await preset('phone').click();
  await expect(canvas).toHaveAttribute('data-rows', '6');
  await expect(preview).toHaveCSS('width', '780px');
  await expect(previewRoot).toHaveCSS('--pb-rows', '6');
  await preset('wide').click();
  await expect(canvas).toHaveAttribute('data-rows', '8');
  await expect(preview).toHaveCSS('width', '1280px');
  await expect(previewRoot).toHaveCSS('--pb-rows', '8');

  await page.evaluate(async () => {
    window.deviceFixture[0].viewport = { width: 768, height: 1024 };
    await loadPhones(false);
  });
  await expect(preview).toHaveCSS('width', '1280px');
  await preset('auto').click();
  await expect(preview).toHaveCSS('width', '768px');
  await expect(preview).toHaveCSS('height', '1024px');
  await expect(canvas).toHaveAttribute('data-cols', '12');
  await picker.selectOption('phone');
  await preset('upright').click();
  await expect(preview).toHaveCSS('width', '390px');
  await expect(canvas).toHaveAttribute('data-cols', '6');

  await preset('auto').click();
  await page.evaluate(async () => { window.deviceFixture = []; await loadPhones(false); });
  await expect(picker).toBeHidden();
  await expect(preview).toHaveCSS('width', '780px');
  await expect(canvas).toHaveAttribute('data-rows', '6');
});

test('both previews follow the connected device, its rotation, and the fallback', async ({ page }) => {
  await page.goto('/settings/#pages');
  await expect(page.locator('#pageTabs .ptab').first()).toBeVisible();
  await page.evaluate(async () => {
    setStage('live');
    const toggle = [...document.querySelectorAll('#appearanceSettings button')].find(el =>
      el.textContent === window.PhoneBoxI18n.t('s.appearance.showPreview'));
    toggle.click();
    window.previewFixture = [
      { id: 'tablet', model: 'Tablet', lastSeen: Date.now(), viewport: { width: 1138, height: 711 } },
      { id: 'phone', model: 'Phone', lastSeen: Date.now(), viewport: { width: 800, height: 400 } },
    ];
    const fetchDemo = window.fetch;
    window.fetch = (input, init) => String(input).endsWith('/api/phones')
      ? Promise.resolve(Response.json(window.previewFixture)) : fetchDemo(input, init);
    await loadPhones(false);
  });
  const layout = page.locator('#previewBox iframe');
  const appearance = page.locator('#appearanceSettings iframe');
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('width', '1138px');
  await page.locator('#stage .preview-device').selectOption('phone');
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('width', '800px');
  await expect(page.locator('#appearanceSettings .preview-device')).toHaveValue('phone');

  await page.evaluate(async () => {
    window.previewFixture[1].viewport = { width: 400, height: 800 };
    await loadPhones(false);
  });
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('height', '800px');

  await page.evaluate(async () => {
    window.previewFixture = [];
    await loadPhones(false);
  });
  for (const frame of [layout, appearance]) await expect(frame).toHaveCSS('width', '780px');
});
