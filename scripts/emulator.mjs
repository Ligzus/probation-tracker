import { sample } from "./sample.mjs";
if (process.env.FIREBASE_DATABASE_EMULATOR_HOST !== "127.0.0.1:9000")
  throw Error("Запустите через Firebase Emulator Suite");
const probe = await fetch(
  "http://127.0.0.1:9000/.json?ns=demo-probation-default-rtdb&shallow=true",
  { headers: { Authorization: "Bearer owner" } },
);
if (!probe.ok || (await probe.json()) !== null)
  throw Error("Требуется пустой эмулятор");
const workspace = sample();
workspace.plans.main.tasks.task1.info = "Старое поле 1";
workspace.plans.main.tasks.task1.result = "Старое поле 2";
const r = await fetch(
  "http://127.0.0.1:9000/.json?ns=demo-probation-default-rtdb",
  {
    method: "PUT",
    headers: { Authorization: "Bearer owner" },
    body: JSON.stringify({
      access: {
        main: { employee: "staff@example.test", manager: "lead@example.test" },
      },
      workspaces: { main: workspace },
    }),
  },
);
if (!r.ok) throw Error("Ошибка загрузки учебных данных");
