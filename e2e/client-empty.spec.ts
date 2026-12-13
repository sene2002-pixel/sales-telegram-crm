import { expect, type Locator, type Page, test } from '@playwright/test';
import { clients, navigate, prepareDemoAuth } from './helpers';

async function openEmptyAccount(page: Page, mobile: boolean) {
  await prepareDemoAuth(page);
  await page.route('**/api/companies', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/records/project', (route) => route.fulfill({ json: [] }));
  if (mobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      (window as typeof window & { Telegram: unknown }).Telegram = {
        WebApp: {
          initData: 'synthetic-empty-client-session',
          platform: 'ios',
          safeAreaInset: { top: 47, bottom: 34 },
          contentSafeAreaInset: { top: 48 },
        },
      };
    });
    await page.route('**/api/auth/telegram', async (route) => {
      const response = await page.request.post('/api/auth/dev', { data: { role: 'manager' } });
      expect(response.ok()).toBe(true);
      await route.fulfill({ response });
    });
  }
  await page.goto('/');
  if (!mobile) await page.getByRole('button', { name: 'Менеджер', exact: true }).click();
}

test('New manager can read the empty client card and start adding a client', async ({
  page,
}, info) => {
  const mobile = info.project.name === 'mobile';
  await openEmptyAccount(page, mobile);
  await clients(page);

  const empty = page.getByRole('heading', { name: 'Клиентов пока нет', exact: true });
  const guide = page.locator('.pico-guide').filter({
    has: page.getByRole('heading', { name: 'Что будет в карточке клиента', exact: true }),
  });
  await expect(empty).toBeVisible();
  await expect(
    page.getByText('Добавьте первого клиента: щитовика, монтажника или конечного заказчика', {
      exact: true,
    }),
  ).toBeVisible();
  for (const name of ['Все', 'В работе', 'Закрытые', 'Фильтры клиентов'])
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  const add = page.getByRole('button', { name: 'Добавить клиента', exact: true });
  const search = page.getByPlaceholder('Поиск клиента, компании или контакта');
  await expect(search).toBeVisible();
  for (const text of [
    'Бизнес клиента',
    'Чем занимается и с кем работает',
    'Контакты',
    'Кто принимает решение и как связаться',
    'Потенциал',
    'Суммы по оборудованию',
    'Заметки',
    'Итоги встреч и договорённости',
  ])
    await expect(guide.getByText(text, { exact: true })).toBeVisible();

  if (mobile) {
    await expect(page.locator('.app-shell')).toHaveClass(/telegram-native-header/);
  } else {
    await page.screenshot({ path: info.outputPath('clients-empty-desktop.png') });
    await page.setViewportSize({ width: 390, height: 844 });
  }
  const gear = page.getByRole('button', { name: 'Дополнительное меню' });
  await expect(gear).toBeVisible();
  const filter = page.getByRole('button', { name: 'Фильтры клиентов', exact: true });
  const title = page.getByRole('heading', { name: 'Клиенты', exact: true });
  await page.evaluate(() => document.fonts.ready);
  const [filterBox, titleBox, gearBox] = await Promise.all([
    filter.boundingBox(),
    title.boundingBox(),
    gear.boundingBox(),
  ]);
  expect(filterBox!.x).toBeGreaterThan(titleBox!.x + titleBox!.width);
  expect(filterBox!.y + filterBox!.height / 2).toBeCloseTo(titleBox!.y + titleBox!.height / 2, 0);
  if (mobile) {
    const searchBox = (await search.locator('..').boundingBox())!;
    expect(gearBox!.x + gearBox!.width).toBeCloseTo(searchBox.x + searchBox.width, 0);
    expect(gearBox!.x - (filterBox!.x + filterBox!.width)).toBeCloseTo(8, 0);
  }
  const footer = page.getByRole('navigation', { name: 'Основная навигация' });
  await expect(async () => {
    const [nav, card] = await Promise.all([footer.boundingBox(), guide.boundingBox()]);
    const gap = nav!.y - card!.y - card!.height;
    expect(gap).toBeGreaterThanOrEqual(16);
    expect(gap).toBeLessThanOrEqual(32);
  }).toPass();
  await expect(search.locator('..')).toHaveCSS('height', '40px');
  await expect(page.getByRole('button', { name: 'Закрытые', exact: true })).toHaveCSS(
    'height',
    '36px',
  );
  await expect(add).toHaveCSS('height', '48px');
  const rows = guide.locator('.pico-guide-row');
  await expect(rows).toHaveCount(4);
  for (const row of await rows.all()) {
    await expect(row).toHaveCSS('height', '56px');
    await expect(row.locator('strong')).toHaveCSS('font-size', '15px');
    await expect(row.locator('small')).toHaveCSS('font-size', '13px');
  }
  const dimensions = await page.locator('.workspace').evaluate((main) => ({
    documentOverflow: document.scrollingElement!.scrollHeight - innerHeight,
    mainOverflow: main.scrollHeight - main.clientHeight,
    horizontalOverflow: document.documentElement.scrollWidth - innerWidth,
  }));
  for (const overflow of Object.values(dimensions)) expect(overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('clients-empty-390.png') });

  if (mobile) {
    await page.evaluate(() => {
      Object.assign(window.Telegram!.WebApp!.safeAreaInset!, { left: 12, right: 18 });
    });
    await page.setViewportSize({ width: 320, height: 568 });
    // Telegram updates the layout insets on the resize event.
    await expect(page.locator('.workspace')).toHaveCSS('padding-left', '28px');
    await expect(page.locator('.workspace')).toHaveCSS('padding-right', '34px');
    const last = guide.getByText('Итоги встреч и договорённости', { exact: true });
    await last.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const bounds = (await last.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual((await footer.boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  await filter.focus();
  await filter.press('Enter');
  const filters = page.getByRole('dialog', { name: 'Фильтры', exact: true });
  await expect(filters).toBeVisible();
  await filters.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(filter).toBeFocused();
  await search.fill('Неизвестная компания');
  await expect(search).toBeFocused();
  await expect(
    page.getByRole('heading', { name: 'Нет компаний по выбранным фильтрам' }),
  ).toBeVisible();
  await expect(guide).toHaveCount(0);
  await search.fill('');
  await expect(empty).toBeVisible();
  await expect(guide).toBeVisible();
  await add.click();
  const sheet = page.getByRole('dialog', { name: 'Новый клиент' });
  await expect(sheet.getByLabel('Название', { exact: true })).toBeVisible();
  if (mobile) {
    const viewport = page.viewportSize()!;
    const expectInsideSafeArea = async (control: Locator) => {
      await expect(control).toBeInViewport();
      const button = (await control.boundingBox())!;
      expect(button.x).toBeGreaterThanOrEqual(12);
      expect(button.x + button.width).toBeLessThanOrEqual(viewport.width - 18);
      expect(button.y + button.height).toBeLessThanOrEqual(viewport.height - 34);
    };
    await expectInsideSafeArea(sheet.getByRole('button', { name: 'Сохранить клиента' }));
    await expectInsideSafeArea(sheet.getByRole('button', { name: 'Закрыть', exact: true }));
    await sheet.getByText('Потенциал', { exact: true }).click();
    await sheet.getByRole('textbox', { name: 'Выключатели 0,4 кВ', exact: true }).click();
    const keypad = page.getByRole('region', { name: 'Клавиатура Pico' });
    await expectInsideSafeArea(keypad.getByRole('button', { name: 'Готово', exact: true }));
  }
});

test('Empty projects fit above navigation with settings and usable filters', async ({
  page,
}, info) => {
  const mobile = info.project.name === 'mobile';
  await openEmptyAccount(page, mobile);
  await page.setViewportSize({ width: 390, height: 844 });
  await navigate(page, 'Проекты');
  const guide = page.locator('.pico-guide');
  await expect(guide.getByText('Срок реализации')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath('projects-empty-390.png') });
  const nav = page.getByRole('navigation', { name: 'Основная навигация' });
  const footer = (await nav.boundingBox())!;
  const card = (await guide.boundingBox())!;
  expect(footer.y - card.y - card.height).toBeCloseTo(24, 0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(845);
  const gear = page.getByRole('button', { name: 'Дополнительное меню' });
  await expect(gear).toHaveCSS('width', '44px');
  await expect(gear).toHaveCSS('height', '44px');
  await gear.click();
  await expect(page.getByRole('button', { name: 'Обновить', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  const search = page.getByLabel('Поиск проектов');
  await expect(search.locator('..')).toHaveCSS('height', '40px');
  const filter = page.getByRole('button', { name: 'Фильтры проектов', exact: true });
  await expect(filter).toHaveCSS('height', '36px');
  const add = page.getByRole('button', { name: 'Добавить проект', exact: true });
  await expect(add).toHaveCSS('height', '48px');
  await expect(guide.locator('.pico-guide-row')).toHaveCount(4);
  for (const row of await guide.locator('.pico-guide-row').all())
    await expect(row).toHaveCSS('height', '56px');
  await filter.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Закрыть', exact: true }).click();
  await page.setViewportSize({ width: 320, height: 568 });
  const last = guide.getByText('Когда закупка и поставка');
  await last.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect(last).toBeInViewport({ ratio: 1 });
  const box = (await last.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Новый проект' })).toBeVisible();
});
