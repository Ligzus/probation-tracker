import { test, expect, type Page } from "@playwright/test";
async function login(page: Page, id: string) {
  page.on("dialog", async (d) => {
    await d.dismiss();
    throw new Error("Unexpected browser dialog: " + d.type());
  });
  await page.goto("/");
  await expect(page.getByText("Войти через Google")).toBeVisible();
  await page.evaluate(async (id) => {
    const modulePath = "/tests/emulator-login.ts";
    const emulator = await import(modulePath);
    await emulator.enter(id);
  }, id);
  await expect(
    id === "other"
      ? page.getByText("Нет доступа к плану.")
      : page.locator(".overview"),
  ).toBeVisible();
}
function button(p: Page, name: string) {
  return p.getByRole("button", { name, exact: true });
}
async function submit(p: Page) {
  await button(p, "Сохранить").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
}
async function respond(p: Page, title: string, action: string) {
  const modal = p.getByRole("alertdialog", { name: title, exact: true });
  await expect(modal).toBeVisible();
  await modal.getByRole("button", { name: action, exact: true }).click();
  await expect(modal).toHaveCount(0);
}
test("access, two sessions, workflow, edits, offline recovery and responsive layout", async ({
  browser,
}) => {
  const a = await browser.newPage({ colorScheme: "light" }),
    m = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    }),
    o = await browser.newPage();
  await login(o, "other");
  await expect(o.locator(".card")).toHaveCount(0);
  await login(a, "staff");
  await login(m, "lead");
  const brand = a.getByRole("img", {
    name: "Uzum — probation tracker",
    exact: true,
  });
  const edges = await brand.evaluate(async (el) => {
    const img = el as HTMLImageElement;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth * 4;
    canvas.height = img.naturalHeight * 4;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const bottom = (x: number, w: number) => {
      const data = ctx.getImageData(x, 0, w, canvas.height).data;
      for (let i = data.length - 1; i >= 0; i -= 4)
        if (data[i] > 100) return Math.floor(i / (4 * w));
      throw Error("Missing logo element");
    };
    return [bottom(0, 220), bottom(260, 460)];
  });
  expect(Math.abs(edges[0] - edges[1])).toBeLessThanOrEqual(1);
  for (const [width, height] of [
    [320, 700],
    [361, 750],
    [410, 840],
    [390, 844],
    [768, 1024],
    [1440, 900],
    [1920, 1080],
  ]) {
    await a.setViewportSize({ width, height });
    await a.evaluate(() => document.fonts.ready);
    await expect(a.locator(".card")).toHaveCount(4);
    await expect(brand).toBeVisible();
    const separator = a.locator(".people h1 [aria-hidden]");
    if (width <= 850) await expect(separator).toBeHidden();
    else await expect(separator).toBeVisible();
    await expect
      .poll(() => brand.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBe(180);
    await expect
      .poll(() =>
        a
          .locator("header .wrap")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      )
      .toBe(true);
    await expect
      .poll(() => a.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    expect(
      await a
        .locator(".people h1")
        .evaluate(
          (el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight),
        ),
    ).toBeLessThan(2.1);
    await a.screenshot({
      path: "test-results/" + width + ".png",
      fullPage: true,
    });
  }
  await a.getByTitle("Действия с планом").click();
  await expect(button(a, "Изменить участников")).toHaveCount(0);
  await a.getByTitle("Действия с планом").click();
  await expect(m.locator(".people button")).toHaveCount(0);
  await m.getByTitle("Действия с планом").click();
  await button(m, "Изменить участников").click();
  await m.locator("[name=employee]").fill("Тестовый сотрудник");
  await m.locator("[name=manager]").fill("Тестовый руководитель");
  await m.getByLabel("Должность сотрудника").fill("Тестовая должность");
  await submit(m);
  await expect(a.locator(".people h1")).toHaveText(
    "План на испытательный срок — Тестовый сотрудник",
  );
  await expect(a.locator(".people h1 strong")).toHaveText("Тестовый сотрудник");
  await expect(a.locator(".people p")).toHaveText([
    "Должность: Тестовая должность",
    "Руководитель: Тестовый руководитель",
  ]);
  await expect(a.locator(".people .position")).toContainText(
    "Тестовая должность",
  );
  await expect(a.locator(".printing")).toContainText("Тестовая должность");
  await expect(m.locator(".people .position")).toContainText(
    "Тестовая должность",
  );
  await button(m, "Изменить даты").click();
  await m.locator("[name=end]").fill("2027-02-10");
  await submit(m);
  await expect(a.locator(".range")).toContainText("10 февр");
  await button(a, "Добавить задачу").click();
  await expect(a.locator('[name="info"],[name="result"]')).toHaveCount(0);
  await a.locator("[name=title]").fill("Тестовый план");
  await submit(a);
  const card = (p: Page) =>
    p.locator(".card").filter({ hasText: "Тестовый план" });
  for (const p of [a, m]) await card(p).locator(".summary").click();
  await button(a, "Изменить задачу").click();
  await a
    .locator("[name=description]")
    .fill("**Идея** ![img](https://example.test/tracker)");
  await submit(a);
  await expect(card(m).locator(".rich strong")).toHaveText("Идея");
  await expect(card(m).locator("img")).toHaveCount(0);
  await button(a, "Добавить подзадачу").click();
  await a.locator("[name=text]").fill("Первый шаг");
  await submit(a);
  await a.getByLabel("Первый шаг").check();
  await expect(m.getByLabel("Первый шаг")).toBeChecked();
  await expect(a.locator(".official")).toHaveText("0%");
  await button(a, "Добавить ссылку").click();
  await a.locator("[name=title]").fill("Материал");
  await a.locator("[name=url]").fill("https://example.org/");
  await submit(a);
  await expect(m.getByRole("link", { name: "Материал" })).toBeVisible();
  await button(a, "Добавить комментарий").click();
  await expect(a.getByRole("dialog")).not.toContainText("Markdown");
  await a.getByRole("textbox", { name: "Комментарий к задаче" }).fill("Вопрос");
  await submit(a);
  await expect(card(m).locator(".task-discussion .employee")).toContainText(
    "Вопрос",
  );
  await expect(m.locator(".screen .task-discussion")).toHaveCount(1);
  await expect(card(m).locator(".task-content + .task-discussion")).toHaveCount(
    1,
  );
  await card(a).getByLabel("Статус задачи").selectOption("doing");
  await button(a, "На проверку").click();
  await button(m, "Оставить обратную связь").click();
  await m.locator("[name=text]").fill("Проверьте выводы");
  await submit(m);
  await expect(a.getByText("Проверьте выводы", { exact: true })).toBeVisible();
  await button(m, "На доработку").click();
  await respond(m, "Вернуть задачу на доработку?", "Вернуть");
  await expect(card(a).locator(".badge")).toHaveText("Требуются доработки");
  for (const p of [m, a]) {
    await button(p, "Изменить задачу").click();
    await expect(p.locator('[name="info"],[name="result"]')).toHaveCount(0);
  }
  await a.locator("[name=description]").fill("Итог");
  await submit(a);
  await m.locator("[name=description]").fill("Параллельная правка");
  await button(m, "Сохранить").click();
  await respond(m, "Не удалось сохранить изменения", "Понятно");
  await expect(m.locator("[name=description]")).toHaveValue(
    "Параллельная правка",
  );
  await button(m, "Отмена").click();
  await respond(m, "Закрыть без сохранения?", "Не сохранять");
  await expect(card(m).getByText("Итог", { exact: true })).toBeVisible();
  await a.context().setOffline(true);
  await expect(a.locator(".offline")).toBeAttached({ timeout: 18000 });
  await a.getByLabel("Первый шаг").uncheck();
  await expect(a.locator(".connection")).toContainText("Не сохранено");
  await respond(a, "Изменения ещё не сохранены", "Понятно");
  await a.context().setOffline(false);
  await expect(m.getByLabel("Первый шаг")).not.toBeChecked({ timeout: 20000 });
  await a.getByLabel("Первый шаг").check();
  await button(a, "На проверку").click();
  await expect(card(m).locator(".badge")).toHaveText("На проверке");
  await m.getByLabel("Подтвердить выполнение").click();
  await expect(m.getByRole("alertdialog")).toBeVisible();
  await m.screenshot({ path: "test-results/approval.png" });
  await respond(m, "Принять задачу?", "Отмена");
  await expect(m.getByLabel("Подтвердить выполнение")).not.toBeChecked();
  await m.getByLabel("Подтвердить выполнение").click();
  await respond(m, "Принять задачу?", "Принять");
  await expect(a.locator(".official")).toHaveText("20%");
  await card(m).getByLabel("Статус задачи").selectOption("doing");
  await respond(m, "Отменить приёмку задачи?", "Отмена");
  await expect(card(m).getByLabel("Статус задачи")).toHaveValue("done");
  for (const page of [a, m]) {
    await expect(
      card(page).getByRole("checkbox", { name: "Принято" }),
    ).toBeChecked();
    await expect(card(page).locator(".approval svg")).toHaveCount(0);
    await expect(card(page).locator(".task-discussion .manager")).toContainText(
      "Проверьте выводы",
    );
  }
  await m.screenshot({
    path: "test-results/mobile-details.png",
    fullPage: true,
  });
  await a.reload();
  await expect(a.locator(".official")).toHaveText("20%");
  await m.getByRole("button", { name: "Итоги", exact: true }).click();
  await expect(m.locator(".screen .task-discussion")).toHaveCount(0);
  await expect(m.locator(".screen")).not.toContainText("Проверьте выводы");
  await button(m, "Добавить итоги").click();
  await m.locator("[name=text]").fill("Отзыв");
  await submit(m);
  await button(a, "Итоги").click();
  await expect(
    a.locator(".screen").getByText("Отзыв", { exact: true }),
  ).toBeVisible();
  await a.locator(".avatar").click();
  await button(a, "Выйти").click();
  await expect(a.getByText("Войти через Google")).toBeVisible();
  await expect(
    a.locator(".screen").getByText("Отзыв", { exact: true }),
  ).toHaveCount(0);
});
test("deep link, edits, search, archive, light theme, exports", async ({
  browser,
}) => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(p, "lead");
  await p.goto("/#task-task1");
  const card = p.locator("#task-task1");
  await expect(card.locator(".details")).toBeVisible();
  await expect(card.locator(".details")).not.toContainText("Старое поле");
  await expect(p.locator(".printing")).not.toContainText("Старое поле");
  await card.getByLabel("Ниже", { exact: true }).first().click();
  await expect(card.locator(".item").first()).toContainText(
    "Пройти вводный курс",
  );
  await card.getByLabel("Изменить подзадачу").first().click();
  await p.locator("[name=text]").fill("Поисковый маркер");
  await submit(p);
  await button(p, "Поиск и фильтр").click();
  await p.getByLabel("Поиск задач").fill("Старое поле");
  await expect(p.locator(".card")).toHaveCount(0);
  await p.getByLabel("Поиск задач").fill("маркер");
  await expect(p.locator(".card")).toHaveCount(1);
  await p.getByLabel("Поиск задач").fill("");
  await card.getByLabel("Удалить подзадачу").first().click();
  await expect(p.getByRole("alertdialog")).toContainText("Поисковый маркер");
  await expect(button(p, "Отмена")).toBeFocused();
  await p.screenshot({ path: "test-results/delete.png" });
  await p.keyboard.press("Escape");
  await expect(p.getByRole("alertdialog")).toHaveCount(0);
  await expect(card.locator(".item")).toHaveCount(5);
  await expect(card.getByLabel("Удалить подзадачу").first()).toBeFocused();
  await card.getByLabel("Удалить подзадачу").first().click();
  await respond(p, "Удалить подзадачу?", "Удалить");
  await expect(card.locator(".item")).toHaveCount(4);
  await card.getByLabel("Архивировать").click();
  await respond(p, "Перенести задачу в архив?", "В архив");
  await expect(card).toHaveCount(0);
  await p.getByLabel("Фильтр", { exact: true }).selectOption("archive");
  await card.getByLabel("Восстановить").click();
  await respond(p, "Восстановить задачу?", "Восстановить");
  await p.getByLabel("Фильтр", { exact: true }).selectOption("");
  await expect(card).toBeVisible();
  await p.emulateMedia({ colorScheme: "dark" });
  await expect(p.locator("html")).toHaveCSS("color-scheme", "light");
  await p.getByTitle("Действия с планом").click();
  await expect(button(p, "План в Markdown")).toHaveCount(0);
  await expect(button(p, "Печать или PDF")).toBeVisible();
  await p.emulateMedia({ media: "print" });
  await expect(p.locator(".printing")).toBeVisible();
  await expect(p.locator(".screen")).toBeHidden();
  expect((await p.pdf({ format: "A4" })).length).toBeGreaterThan(3000);
});

test("small warnings preserve input and close only the top dialog", async ({
  browser,
}) => {
  const p = await browser.newPage({ viewport: { width: 320, height: 700 } });
  await login(p, "lead");
  await p.goto("/#task-task2");
  const card = p.locator("#task-task2");
  await button(p, "Добавить ссылку").click();
  await button(p, "Сохранить").click();
  await respond(p, "Проверьте данные", "Понятно");
  const title = p.locator("[name=title]");
  await expect(title).toBeFocused();
  await title.fill("Учебный материал");
  const url = p.locator("[name=url]");
  await url.fill("invalid");
  await button(p, "Сохранить").click();
  await respond(p, "Проверьте данные", "Понятно");
  await expect(url).toBeFocused();
  await p.keyboard.press("Escape");
  const warning = p.getByRole("alertdialog");
  await expect(warning).toHaveAccessibleName("Закрыть без сохранения?");
  await p.screenshot({ path: "test-results/discard.png" });
  await p.keyboard.press("Escape");
  await expect(warning).toHaveCount(0);
  await expect(title).toHaveValue("Учебный материал");
  await expect(url).toHaveValue("invalid");
  await button(p, "Закрыть").click();
  await respond(p, "Закрыть без сохранения?", "Отмена");
  await url.fill("https://example.org/");
  await submit(p);
  const link = card.getByRole("link", { name: "Учебный материал" });
  await expect(link).toBeVisible();
  const remove = card
    .locator(".item")
    .filter({ hasText: "Учебный материал" })
    .getByRole("button", { name: "Удалить ссылку" });
  await remove.click();
  await respond(p, "Удалить ссылку?", "Отмена");
  await expect(link).toBeVisible();
  await remove.click();
  await respond(p, "Удалить ссылку?", "Удалить");
  await expect(link).toHaveCount(0);
  await button(p, "Изменить даты").click();
  await p.locator("[name=end]").fill("2025-01-01");
  await button(p, "Сохранить").click();
  await respond(p, "Проверьте данные", "Понятно");
  await expect(p.locator("[name=end]")).toBeFocused();
  await button(p, "Отмена").click();
  await respond(p, "Закрыть без сохранения?", "Не сохранять");
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await button(p, "Добавить задачу").click();
  await button(p, "Отмена").click();
  await expect(p.getByRole("dialog")).toHaveCount(0);
  await expect(warning).toHaveCount(0);
  await button(p, "Добавить задачу").click();
  await p.locator("[name=title]").fill("Черновик");
  await p.locator(".shade").click({ position: { x: 4, y: 4 } });
  await expect(warning).toBeVisible();
  await p.locator(".warning-shade").click({ position: { x: 4, y: 4 } });
  await expect(warning).toHaveCount(0);
  await expect(title).toHaveValue("Черновик");
  await p.reload();
  await expect(p.getByRole("alertdialog")).toHaveCount(0);
  await expect(card.locator(".details")).toBeVisible();
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await button(p, "Скопировать ссылку на задачу").click();
  await respond(p, "Не удалось скопировать", "Понятно");
});
