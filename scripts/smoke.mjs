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
  const context = await browser.newContext({
    colorScheme: "dark",
    viewport: { width: 390, height: 844 },
  });
  const a = await context.newPage(),
    b = await context.newPage();
  for (const p of [a, b]) {
    await p.goto(url);
    await expect(p.locator(".card")).toHaveCount(4);
    await expect(p.getByText("Войти через Google")).toHaveCount(0);
    await expect(p.locator("html")).toHaveCSS("color-scheme", "light");
  }
  await a.getByLabel("Изменить имена").click();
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
  await clean.goto(url);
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
