// Local administrator utility. Never imported by Vite or executed in Actions.
// Uses the firebase-tools version pinned by package-lock.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { sample } from "./sample.mjs";
const require = createRequire(import.meta.url);
const lib = (name) =>
  require("../node_modules/firebase-tools/lib/" + name + ".js");
const auth = lib("auth"),
  db = lib("management/database"),
  apps = lib("management/apps"),
  domains = lib("gcp/auth");
const file = ".private/project",
  action = process.argv[2];
const cli = (...args) =>
  execFileSync("node_modules/.bin/firebase", [...args, "--non-interactive"], {
    stdio: "inherit",
  });
function stop(s) {
  console.error(s);
  process.exit(1);
}
function write(path, data) {
  writeFileSync(path, data, { mode: 0o600 });
}
async function run() {
  if (
    process.env.CI ||
    process.env.FIREBASE_DATABASE_EMULATOR_HOST ||
    process.env.FIREBASE_TOKEN
  )
    stop("Запускайте вне CI, без токенов окружения и эмуляторов.");
  const account = auth.getGlobalDefaultAccount();
  if (!account) stop("Сначала выполните firebase login.");
  mkdirSync(".private", { recursive: true, mode: 0o700 });
  if (action === "create") {
    if (existsSync(file)) stop("Уже есть локальная привязка к проекту.");
    const id = "probation-" + randomBytes(6).toString("hex");
    cli("projects:create", id, "--display-name", "Probation Tracker");
    writeFileSync(file, id, { mode: 0o600, flag: "wx" });
    console.log("https://console.firebase.google.com/project/" + id);
    return;
  }
  if (!existsSync(file))
    stop("Сначала создайте отдельный проект через create.");
  const project = readFileSync(file, "utf8").trim();
  if (!/^probation-[a-f0-9]{12}$/.test(project))
    stop("Неверная привязка проекта.");
  const options = { project };
  auth.setActiveAccount(options, account);
  await lib("requireAuth").requireAuth(options);
  if (action === "setup") {
    const list = await apps.listFirebaseApps(project, apps.AppPlatform.WEB);
    const app =
      list[0] ?? (await apps.createWebApp(project, { displayName: "Tracker" }));
    const instances = await db.listDatabaseInstances(project, "-");
    const instance =
      instances[0] ??
      (await db.createInstance(
        project,
        project + "-default-rtdb",
        "europe-west1",
        db.DatabaseInstanceType.DEFAULT_DATABASE,
      ));
    cli("deploy", "--only", "database", "--project", project);
    const config = await apps.getAppConfig(app.appId, apps.AppPlatform.WEB);
    const { apiKey, appId, authDomain, projectId } = config;
    write(
      ".private/web.json",
      JSON.stringify({
        apiKey,
        appId,
        authDomain,
        projectId,
        databaseURL: instance.databaseUrl,
      }),
    );
    await lib("deploy/auth/deploy").deploy(
      { auth: { appId: app.appId, platform: apps.AppPlatform.WEB } },
      {
        project,
        projectId: project,
        config: {
          src: {
            auth: {
              providers: {
                googleSignIn: {
                  oAuthBrandDisplayName: "Tracker",
                  supportEmail: account.user.email,
                },
              },
            },
          },
        },
      },
    );
  } else if (action === "domain") {
    const host = process.argv[3];
    if (!/^[a-z0-9-]+\.github\.io$/.test(host))
      stop("Укажите домен GitHub Pages без пути.");
    const current = await domains.getAuthDomains(project);
    if (!current.includes(host))
      await domains.updateAuthDomains(project, [...current, host]);
    if (!(await domains.getAuthDomains(project)).includes(host))
      stop("Домен не подтверждён.");
  } else if (action === "seed") {
    const { employee, manager } = JSON.parse(
      readFileSync(".private/access.json", "utf8"),
    );
    if (
      employee === manager ||
      ![employee, manager].every(
        (v) => typeof v === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),
      )
    )
      stop("Нужны два разных адреса.");
    const workspace = process.argv[3]
      ? JSON.parse(readFileSync(process.argv[3], "utf8"))
      : sample();
    if (
      !workspace.users?.manager ||
      !workspace.users?.employee ||
      !workspace.plans?.main?.period ||
      !workspace.plans.main.tasks
    )
      stop("Некорректная структура плана.");
    const instance = await db.getDatabaseInstanceDetails(
      project,
      project + "-default-rtdb",
    );
    const url = new URL(instance.databaseUrl);
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".firebasedatabase.app")
    )
      stop("Непредвиденный адрес базы.");
    const r = await fetch(url.origin + "/.json?print=silent", {
      method: "PUT",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + (await lib("apiv2").getAccessToken()),
        "If-Match": "null_etag",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        access: { main: { employee, manager } },
        workspaces: { main: workspace },
      }),
    });
    if (!r.ok)
      stop(
        "Запись отклонена, HTTP " +
          r.status +
          ". Загрузка предусмотрена только в пустую БД.",
      );
  } else stop("Допустимые команды — create, setup, domain, seed.");
  console.log("Готово.");
}
run().catch(() =>
  stop(
    "Ошибка на этапе " +
      action +
      ". Проверьте вход, доступ к новому проекту и его настройки.",
  ),
);
