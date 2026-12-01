const { test, expect } = require('@playwright/test');

async function setup(page) {
  await page.clock.install();
  await page.goto('/panel/');
  await page.evaluate(async () => {
    const { batteryReminder } = await import('./battery-reminder.js');
    const { store, t } = await import('./main.js');
    window.updateReminder = batteryReminder({ store, t });
  });
  return page.locator('.battery-reminder');
}

function reading(page, { level, plugged, route = 'usb', reminders = true, reminderAutoDismiss = false }) {
  return page.evaluate(({ options, battery, route }) => window.updateReminder(options, route, battery), {
    options: { reminders, reminderAutoDismiss, min: 35, max: 95 },
    battery: { level, plugged },
    route,
  });
}

test('the Android panel uses the native transport and cached thresholds after USB falls back to Wi-Fi', async ({ page }) => {
  await page.addInitScript(() => {
    window.route = 'wifi';
    window.reading = { level: 95, plugged: true };
    window.Android = {
      transport: () => window.route,
      battery: () => JSON.stringify(window.reading),
    };
    localStorage.setItem('pb-demo-config', JSON.stringify({
      charge: { enabled: false, reminders: true, min: 35, max: 95 },
      pages: [{ id: 'home', title: 'Home', enabled: true, widgets: [] }],
    }));
  });
  await page.goto('/panel/');
  const card = page.locator('.battery-reminder');
  await page.waitForFunction(async () => (await import('./main.js')).cfg.charge?.reminders === true);
  await expect(card).toHaveCount(0);
  await page.evaluate(() => { window.route = 'usb'; });
  await expect(card).toContainText('Unplug your device', { timeout: 8000 });
  await page.evaluate(() => { window.route = 'wifi'; });
  await expect(card).toHaveCount(0);
  await page.evaluate(() => { window.reading = { level: 35, plugged: false }; });
  await expect(card).toContainText('Plug in your device');
});

test('reminders are opt-in and require a USB charging session', async ({ page }) => {
  const card = await setup(page);
  await reading(page, { level: 100, plugged: true, reminders: false });
  await expect(card).toHaveCount(0);
  await reading(page, { level: 95, plugged: true, route: 'wifi' });
  await reading(page, { level: 35, plugged: false, route: 'tailscale' });
  await expect(card).toHaveCount(0);
  await reading(page, { level: 94, plugged: true });
  await expect(card).toHaveCount(0);
  await reading(page, { level: 95, plugged: true });
  await expect(card).toContainText('Unplug your device');
  await reading(page, { level: 94, plugged: true });
  await expect(card).toContainText('Unplug your device');
  await reading(page, { level: 36, plugged: false, route: '' });
  await expect(card).toHaveCount(0);
  await reading(page, { level: 35, plugged: false, route: 'wifi' });
  await expect(card).toContainText('Plug in your device');
  await reading(page, { level: 35, plugged: true, route: '' });
  await expect(card).toHaveCount(0);
  await reading(page, { level: 35, plugged: false, route: 'wifi' });
  await expect(card).toHaveCount(0);
});

test('snooze rechecks the condition and releases on a cable change', async ({ page }) => {
  const card = await setup(page);
  const high = { level: 96, plugged: true };
  await reading(page, high);
  await card.getByRole('button', { name: 'Snooze for 15 minutes' }).click();
  await page.clock.fastForward(14 * 60_000);
  await reading(page, high);
  await expect(card).toHaveCount(0);
  await page.clock.fastForward(60_000);
  await reading(page, high);
  await expect(card).toContainText('Unplug your device');
  await card.getByRole('button', { name: 'Snooze for 15 minutes' }).click();
  await page.clock.fastForward(15 * 60_000);
  await reading(page, { ...high, level: 94 });
  await expect(card).toHaveCount(0);
  await reading(page, high);
  await card.getByRole('button', { name: 'Snooze for 15 minutes' }).click();
  await reading(page, { level: 96, plugged: false, route: '' });
  await page.clock.fastForward(15 * 60_000);
  await reading(page, { level: 96, plugged: false, route: '' });
  await expect(card).toHaveCount(0);
});

test('auto-dismiss stays quiet for the event, and a synced off setting resets a mute', async ({ page }) => {
  const card = await setup(page);
  const high = { level: 96, plugged: true };
  await reading(page, { ...high, reminderAutoDismiss: true });
  await page.clock.fastForward(3000);
  await reading(page, { ...high, reminderAutoDismiss: true });
  await expect(card).toHaveCount(0);
  await reading(page, { ...high, level: 94, reminderAutoDismiss: true });
  await reading(page, { ...high, reminderAutoDismiss: true });
  await expect(card).toHaveCount(0);
  await reading(page, { level: 96, plugged: false });
  await reading(page, high);
  await card.getByRole('button', { name: 'Don’t ask again' }).click();
  await reading(page, high);
  await expect(card).toHaveCount(0);
  await reading(page, { ...high, reminders: false });
  await reading(page, high);
  await expect(card).toContainText('Unplug your device');
});

test('changing auto-dismiss updates the visible reminder timer', async ({ page }) => {
  const card = await setup(page);
  const high = { level: 96, plugged: true };
  await reading(page, { ...high, reminderAutoDismiss: true });
  await expect(card).toBeVisible();

  await reading(page, high);
  await page.clock.fastForward(3000);
  await expect(card).toBeVisible();

  await reading(page, { ...high, reminderAutoDismiss: true });
  await reading(page, { ...high, reminderAutoDismiss: true });
  await page.clock.fastForward(3000);
  await expect(card).toHaveCount(0);
});

for (const width of [320, 1280]) {
  test(`reminder fits a ${width}px panel`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 720 });
    const card = await setup(page);
    await reading(page, { level: 95, plugged: true });
    await expect(card).toBeVisible();
    const bounds = await card.boundingBox();
    expect(bounds.x).toBeGreaterThan(0);
    expect(bounds.x + bounds.width).toBeLessThan(width);
    await page.screenshot({ path: testInfo.outputPath('battery-reminder.png') });
  });
}
