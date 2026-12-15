export type Role = "employee" | "manager";
export const roles = { employee: "Сотрудник", manager: "Руководитель" };
export const statuses = {
  todo: "Не начата",
  doing: "В работе",
  review: "На проверке",
  changes: "Требуются доработки",
  done: "Выполнена",
};
export type Status = keyof typeof statuses;
export interface Meta {
  rev: number;
  created: number;
  author: string;
  at: number;
  by: string;
}
export interface Task extends Meta {
  title: string;
  description: string;
  info: string;
  criteria: string;
  result: string;
  due: string;
  status: Status;
  archived: boolean;
  weight: number;
}
export interface Check extends Meta {
  text: string;
  done: boolean;
  position: number;
  deleted: boolean;
}
export interface LinkItem extends Meta {
  title: string;
  url: string;
  deleted: boolean;
}
export interface Note extends Meta {
  role: Role;
  text: string;
  reply: string;
}
export interface Event extends Meta {
  role: Role;
  message: string;
  task: string;
}
export interface Details {
  checks?: Record<string, Check>;
  links?: Record<string, LinkItem>;
  comments?: Record<string, Note>;
}
export interface Period extends Meta {
  start: string;
  end: string;
}
export interface Plan {
  period: Period;
  names?: Users & Meta & { position?: string };
  tasks?: Record<string, Task>;
  details?: Record<string, Details>;
  activity?: Record<string, Event>;
  final?: Record<string, Note>;
}
export type Users = Record<Role, string>;
export const blank = {
  title: "",
  description: "",
  info: "",
  criteria: "",
  result: "",
  due: "",
  status: "todo",
  archived: false,
  weight: 1,
} satisfies Omit<Task, keyof Meta>;
export function entries<T extends Meta>(obj?: Record<string, T>) {
  return Object.entries(obj ?? {}).sort(
    ([a, x], [b, y]) => x.created - y.created || a.localeCompare(b),
  );
}
export const checks = (d?: Details) =>
  entries(d?.checks)
    .filter(([, s]) => !s.deleted)
    .sort(([, a], [, b]) => a.position - b.position);
export const links = (d?: Details) =>
  entries(d?.links).filter(([, l]) => !l.deleted);
export function percent(n: number, d: number) {
  return d ? Math.round((n * 100) / d) : 0;
}
export function summary(p: Plan) {
  const rows = entries(p.tasks).filter(([, t]) => !t.archived);
  const count = (s: Status) => rows.filter(([, t]) => t.status === s).length;
  const items = rows.flatMap(([id]) => checks(p.details?.[id]));
  const weight = (done: boolean) =>
    rows.reduce(
      (n, [, t]) => n + (!done || t.status === "done" ? t.weight : 0),
      0,
    );
  return {
    rows,
    total: rows.length,
    approved: count("done"),
    active: count("doing"),
    review: count("review"),
    progress: percent(weight(true), weight(false)),
    sub: items.length,
    completed: items.filter(([, s]) => s.done).length,
  };
}
export function timeline(
  { start, end }: Pick<Period, "start" | "end">,
  now = new Date(),
) {
  const day = 86400000,
    t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()),
    a = Date.parse(start),
    b = Date.parse(end);
  return {
    left: Math.max(0, (b - t) / day),
    progress: Math.min(100, Math.max(0, percent(t - a, b - a))),
    state: t < a ? "Не начался" : t > b ? "Завершён" : "Идёт",
  };
}
export const dayWord = (n: number) =>
  n % 100 >= 11 && n % 100 <= 14
    ? "дней"
    : n % 10 === 1
      ? "день"
      : [2, 3, 4].includes(n % 10)
        ? "дня"
        : "дней";
export function date(x: number | string, time = false) {
  return new Date(typeof x === "string" ? x + "T12:00:00" : x)
    .toLocaleString("ru-RU", {
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(time ? ({ hour: "2-digit", minute: "2-digit" } as const) : {}),
    })
    .replace(" г.", "");
}
export function safeUrl(s: string) {
  try {
    const u = new URL(s);
    return /^https?:\/\//i.test(s) && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}
export function report(p: Plan, users: Users, short = false) {
  const s = summary(p);
  const lines = [
    "# Испытательный срок · " + users.employee,
    "Руководитель — " + users.manager,
    ...(p.names?.position
      ? ["Должность сотрудника — " + p.names.position]
      : []),
    date(p.period.start) + " — " + date(p.period.end),
    "Принято " +
      s.approved +
      " из " +
      s.total +
      " (" +
      s.progress +
      "%). Подзадачи " +
      s.completed +
      "/" +
      s.sub +
      ". На проверке " +
      s.review +
      ".",
  ];
  s.rows.forEach(([id, t]) => {
    const d = p.details?.[id];
    lines.push("", "## " + t.title + " · " + statuses[t.status]);
    if (!short)
      lines.push(
        t.description,
        t.due ? "Срок — " + t.due : "",
        t.criteria ? "Критерии — " + t.criteria : "",
        ...checks(d).map(
          ([, c]) => "- [" + (c.done ? "x" : " ") + "] " + c.text,
        ),
        ...links(d).map(([, l]) =>
          l.url
            ? "[" + l.title + "](" + safeUrl(l.url) + ")"
            : l.title + " (добавить ссылку)",
        ),
        ...entries(d?.comments).map(
          ([, c]) =>
            users[c.role] + " · " + date(c.created, true) + " — " + c.text,
        ),
      );
  });
  if (!short)
    lines.push(
      "",
      "## Итоги",
      ...entries(p.final).map(
        ([, c]) => date(c.created, true) + " — " + c.text,
      ),
    );
  return lines.join("\n");
}
