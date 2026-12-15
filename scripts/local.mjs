import { createServer } from "vite";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  renameSync,
  existsSync,
} from "node:fs";
if (process.env.FIREBASE_DATABASE_EMULATOR_HOST !== "127.0.0.1:9000")
  throw Error("Требуется локальный эмулятор");
process.umask(0o077);
mkdirSync(".private", { recursive: true });
const url = "http://127.0.0.1:9000/.json?ns=demo-probation-default-rtdb";
const headers = { Authorization: "Bearer owner" };
const file = ".private/local.json";
async function current() {
  const response = await fetch(url, { headers });
  if (!response.ok) throw Error("Сбой локальной базы");
  return response.json();
}
const initial = await current();
const disk = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
const revision = (x) =>
  Math.max(
    x?.workspaces?.main?.plans?.main?.period?.at ?? 0,
    ...Object.values(x?.workspaces?.main?.plans?.main?.activity ?? {}).map(
      (e) => e.at,
    ),
  );
if (
  disk?.workspaces?.main &&
  (!initial || revision(disk) > revision(initial))
) {
  const r = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify(disk),
  });
  if (!r.ok) throw Error("Ошибка восстановления данных");
} else if (initial === null) await import("./emulator.mjs");
let last = "";
async function checkpoint() {
  const snapshot = await current();
  if (!snapshot?.workspaces?.main?.plans?.main?.period)
    throw Error("Некорректный снимок");
  const data = JSON.stringify(snapshot);
  if (data !== last) {
    writeFileSync(file + ".tmp", data, { mode: 0o600 });
    renameSync(file + ".tmp", file);
    last = data;
  }
}
await checkpoint();
async function loop() {
  try {
    await checkpoint();
  } catch {
    console.error("Не удалось обновить локальную копию базы.");
  }
  setTimeout(loop, 1500).unref();
}
void loop();
// The CLI owns the shutdown signal and exports the emulators.
process.once("SIGINT", () => {
  void server.close();
  setTimeout(() => process.exit(0), 4000);
});
const server = await createServer({
  mode: "desktop",
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    open: process.env.TRACKER_OPEN === "1",
  },
});
await server.listen();
server.printUrls();
