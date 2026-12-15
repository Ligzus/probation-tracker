import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
const target = process.argv[2];
const server = target
  ? undefined
  : await preview({
      preview: { port: 4173, strictPort: true, host: "127.0.0.1" },
    });
const browser = await chromium.launch({
  channel: process.platform === "darwin" ? "chrome" : undefined,
});
try {
  const url = target ?? "http://127.0.0.1:4173/";
  const manager = readFileSync(".private/manager.key", "utf8").trim();
  const employee = createHash("sha256")
    .update("employee/" + manager)
    .digest("hex");
  const context = await browser.newContext({
    colorScheme: "dark",
    viewport: { width: 390, height: 844 },
  });
  const a = await context.newPage(),
    b = await context.newPage();
  await a.goto(url + "#invalid");
  await expect(a.locator(".gate")).toBeVisible();
  await expect(a.locator(".card")).toHaveCount(0);
  for (const p of [a, b]) {
    await p.goto(url + "#" + (p === a ? manager : employee));
    await expect(p.locator(".card")).toHaveCount(4);
    await expect(p.getByText("Войти через Google")).toHaveCount(0);
    await expect(p.locator("html")).toHaveCSS("color-scheme", "light");
  }
  await expect(b.getByText("Изменить участников")).toHaveCount(0);
  await expect(b.getByLabel("Изменить даты")).toHaveCount(0);
  await expect(a.locator("header")).not.toContainText("Только в этом браузере");
  await expect(b.getByText("Сохранить копию данных")).toHaveCount(0);
  await a.locator(".avatar").click();
  const pending = a.waitForEvent("download");
  await a.getByText("Сохранить копию данных").click();
  const download = await pending;
  const backup = JSON.parse(readFileSync(await download.path(), "utf8"));
  await expect(Object.keys(backup.plans.main.tasks)).toHaveLength(4);
  await expect(Object.keys(backup).sort()).toEqual(["plans", "users"]);
  await a.getByTitle("Действия с планом").click();
  await a.getByRole("button", { name: "Изменить участников" }).click();
  await a.locator("[name=employee]").fill("Профиль для проверки");
  await a.getByRole("button", { name: "Сохранить", exact: true }).click();
  await expect(b.locator(".people")).toContainText("Профиль для проверки");
  await a.locator(".summary").first().click();
  const first = a.locator(".item input").first();
  await first.click();
  await expect(first).toBeChecked();
  await expect(b.locator(".fraction").first()).toContainText("1 / 5");
  await b.reload();
  await expect(b.locator(".fraction").first()).toContainText("1 / 5");
  const clean = await browser.newPage();
  await clean.goto(url + "#" + employee + "/task-task1");
  await expect(clean.locator("#task-task1 .details")).toBeVisible();
  await expect(clean.getByLabel("Подтверждение руководителя")).toBeDisabled();
  await expect(
    clean.getByRole("button", { name: "Добавить комментарий" }),
  ).toBeVisible();
  await expect(clean.locator(".fraction").first()).toContainText("0 / 5");
  await expect(clean.locator(".people")).not.toContainText(
    "Профиль для проверки",
  );
  console.log(
    "Direct access, name edits, cross-tab changes, reload and isolated storage verified.",
  );
} finally {
  await browser.close();
  server?.httpServer.close();
}
