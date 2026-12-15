import { readFileSync, readdirSync } from "node:fs";
const config = JSON.parse(process.env.VITE_FIREBASE_CONFIG || "{}");
const keys = ["apiKey", "appId", "authDomain", "projectId", "databaseURL"];
if (
  process.env.VITE_FIREBASE_CONFIG &&
  (Object.keys(config).length !== keys.length ||
    keys.some((k) => typeof config[k] !== "string" || !config[k]) ||
    !config.databaseURL.startsWith("https://"))
)
  throw Error("Проверьте VITE_FIREBASE_CONFIG. Публикация остановлена.");
for (const name of readdirSync("dist", { recursive: true })) {
  if (!/\.(js|html|css|map|json|svg)$/.test(name)) continue;
  const source = readFileSync("dist/" + name, "utf8");
  if (/#(?:[a-f0-9]{64})/.test(source))
    throw Error("В сборке обнаружена личная ссылка");
  if (
    /-----BEGIN (?:RSA )?PRIVATE KEY|gh[pousr]_[a-zA-Z0-9]{30}|github_pat_|staff@example\.test|lead@example\.test|demo-probation-default-rtdb|\.slack\.com\/archives\/|figma\.com\/design\/|jira\.[^/]+\/browse\//i.test(
      source,
    )
  )
    throw Error("Найдены запрещённые данные. Публикация остановлена.");
}
