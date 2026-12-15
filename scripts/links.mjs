import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
process.umask(0o077);
const hash = (value) => createHash("sha256").update(value).digest("hex");
mkdirSync(".private", { recursive: true });
const path = ".private/manager.key";
if (!existsSync(path))
  writeFileSync(path, randomBytes(32).toString("hex"), { flag: "wx" });
const manager = readFileSync(path, "utf8").trim();
if (!/^[0-9a-f]{64}$/.test(manager)) throw Error("Invalid key");
const employee = hash("employee/" + manager);
const digests = [hash(employee), hash(manager)].join(",");
writeFileSync(".private/digests", digests);
const base = new URL(
  process.argv[2] || "https://ligzus.github.io/probation-tracker/",
);
if (base.protocol !== "https:" || base.hash || base.search)
  throw Error("Нужен HTTPS-адрес Pages");
const doc = [
  '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width"><title>Ссылки на план</title><style>body{font:16px/1.55 system-ui;margin:10vh auto;padding:24px;max-width:610px;color:#20212a}a{color:#7000ff;font-weight:600;font-size:20px}p{margin:6px 0 28px}input{box-sizing:border-box;width:100%;padding:10px;margin:8px 0 24px;border-radius:6px;border:1px solid #ddd;background:#fafafa}</style><h1>Испытательный срок</h1><p>Откройте нужную ссылку или скопируйте её из поля. Передавайте только ту ссылку, которая предназначена получателю. Этот файл содержит обе.</p>',
];
for (const [name, token] of [
  ["Сотрудник", employee],
  ["Руководитель", manager],
]) {
  const url = base.href + "#" + token;
  doc.push(
    '<a href="' +
      url +
      '" target="_blank" rel="noreferrer">' +
      name +
      ' ↗</a><input readonly aria-label="' +
      name +
      '" value="' +
      url +
      '" onclick="this.select()">',
  );
  writeFileSync(
    ".private/" + name + ".webloc",
    '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>URL</key><string>' +
      url +
      "</string></dict></plist>",
  );
}
const local = doc.join("\n").replaceAll(base.href, "http://localhost:5173/");
writeFileSync(".private/Локальные ссылки.html", local + "</html>");
doc.push(
  "<p>Оба режима работают с одним планом в пределах профиля браузера. На другом устройстве откроется отдельная копия. Не вводите рабочие данные.</p></html>",
);
writeFileSync(".private/Ссылки.html", doc.join("\n"));
console.log("Ссылки сохранены в .private/Ссылки.html");
