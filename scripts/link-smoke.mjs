import { createHash, randomBytes } from "node:crypto";
import { createServer } from "vite";
import { chromium, expect } from "@playwright/test";
import { sample } from "./sample.mjs";
if (
  process.env.FIREBASE_DATABASE_EMULATOR_HOST !== "127.0.0.1:9000" ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099"
)
  throw Error("Only run with the local demo emulators");
const path = "http://127.0.0.1:9000/.json?ns=demo-probation-default-rtdb";
const headers = {
  Authorization: "Bearer owner",
  "Content-Type": "application/json",
};
const hash = (v) => createHash("sha256").update(v).digest("hex");
const manager = randomBytes(32).toString("hex"),
  employee = hash("employee/" + manager);
const grants = {};
for (const [role, token] of Object.entries({ employee, manager })) {
  const r = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: hash("account/" + token).slice(0, 32) + "@example.invalid",
        password: "Tr!9" + hash("password/" + token),
        returnSecureToken: true,
      }),
    },
  );
  const { localId } = await r.json();
  if (!localId) throw Error("Emulator signup");
  grants[role] = { uid: localId };
}
const db = await fetch(path, {
  method: "PUT",
  headers,
  body: JSON.stringify({
    access: { main: grants },
    workspaces: { main: sample() },
  }),
});
if (!db.ok) throw Error("Emulator seed");
process.env.VITE_CLOUD_LINKS = "1";
const server = await createServer({
  mode: "emulator",
  server: { port: 5184, host: "127.0.0.1", strictPort: true },
});
await server.listen();
const base = "http://127.0.0.1:5184/";
const browser = await chromium.launch({
  channel: process.platform === "darwin" ? "chrome" : undefined,
});
try {
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const [m, s] = await Promise.all([context.newPage(), context.newPage()]);
  await s.setViewportSize({ width: 390, height: 844 });
  await m.goto(base);
  await expect(m.locator(".gate")).toBeVisible();
  await Promise.all([
    m.goto(base + "#" + manager),
    s.goto(base + "#" + employee),
  ]);
  for (const page of [m, s])
    await expect(page.locator(".card")).toHaveCount(4, { timeout: 12000 });
  await m.getByTitle("Действия с планом").click();
  await expect(
    m.getByRole("button", { name: "Изменить участников" }),
  ).toBeVisible();
  await m.getByTitle("Действия с планом").click();
  await expect(s.getByText("Изменить участников")).toHaveCount(0);
  await m.locator(".summary").first().click();
  await m.getByLabel("Скопировать ссылку на задачу").click();
  const shared = await m.evaluate(() => navigator.clipboard.readText());
  if (shared !== base + "#" + employee + "/task-task1")
    throw Error("Wrong role on task link");
  await s.locator(".summary").first().click();
  await s.locator(".item input").first().click();
  await expect(m.locator(".fraction").first()).toContainText("1 / 5");
  await m.reload();
  await expect(m.locator(".fraction").first()).toContainText("1 / 5");
  await m.goto(shared);
  await expect(m.locator("#task-task1 .details")).toBeVisible();
  await expect(m.getByText("Изменить участников")).toHaveCount(0);
  console.log("Link sessions, task sharing and synchronization passed");
} finally {
  await browser.close();
  await server.close();
}
