import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import {
  ChevronDown,
  Plus,
  Search,
  Pencil,
  LogOut,
  Copy,
  Printer,
  Ellipsis,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  current,
  saveBrowser,
  subscribe,
  localUid,
  type Change,
} from "./browser";
import {
  Context,
  Form,
  Card,
  Notes,
  Events,
  Icon,
  editTask,
  Meter,
  type Editor,
} from "./ui";
import {
  checks,
  links,
  summary,
  date,
  dayWord,
  entries,
  percent,
  report,
  roles,
  statuses,
  timeline,
  type Users,
  type Plan,
  type Role,
} from "./model";
import { cloudLinks, fragment, linkRole } from "./links";
import mark from "../mark.svg";

import "@fontsource-variable/inter";
import "./style.css";
export function Brand() {
  return (
    <img
      className="mark"
      src={mark}
      width="180"
      height="52"
      alt="Uzum — probation tracker"
    />
  );
}
function BrowserPlan() {
  const [link, setLink] = useState(fragment);
  const [access, setAccess] = useState<{ token: string; role: Role | null }>();
  useEffect(() => {
    const changed = () => setLink(fragment());
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  useEffect(() => {
    let live = true;
    void linkRole(link.token).then((role) => {
      if (live) setAccess({ token: link.token, role });
    });
    return () => {
      live = false;
    };
  }, [link.token]);
  if (!access || access.token !== link.token) return null;
  if (!access.role)
    return (
      <main className="gate">
        <div className="surface">
          <Brand />
          <h1>Испытательный срок</h1>
          <p>
            Откройте личную ссылку на план. Она определяет, какие действия вам
            доступны.
          </p>
        </div>
      </main>
    );
  return <LocalBoard key={access.role} role={access.role} />;
}
function LocalBoard({ role }: { role: Role }) {
  const [ws, set] = useState(current);
  useEffect(() => subscribe(set), []);
  const plan = ws.plans.main;
  return (
    <Board
      backup={
        role === "manager"
          ? () => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(current())], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "probation-plan-" + Date.now() + ".json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 10000);
            }
          : undefined
      }
      uid={localUid(role)}
      role={role}
      users={plan.names ?? ws.users}
      plan={plan}
      online
      write={(_, role, changes, id, message) =>
        saveBrowser(role, changes, id, message)
      }
    />
  );
}
function App() {
  if (
    import.meta.env.MODE === "emulator" ||
    import.meta.env.VITE_FIREBASE_CONFIG
  ) {
    const Remote = lazy(() => import("./Cloud"));
    return (
      <Suspense fallback="Загрузка…">
        <Remote />
      </Suspense>
    );
  }
  return <BrowserPlan />;
}
function Menu({ label, children }: { label: ReactNode; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function hide(e: Event) {
      if (box.current && !box.current.contains(e.target as Node))
        box.current.open = false;
    }
    document.addEventListener("pointerdown", hide);
    return () => document.removeEventListener("pointerdown", hide);
  }, []);
  return (
    <details
      ref={box}
      className="menu"
      onKeyDown={(e) => {
        if (e.key === "Escape") box.current!.open = false;
      }}
    >
      <summary>{label}</summary>
      <div
        className="popup surface"
        onClick={() => (box.current!.open = false)}
      >
        {children}
      </div>
    </details>
  );
}
export function Board({
  write,
  backup,
  exit,
  uid,
  role,
  users,
  plan,
  online,
}: {
  write: (
    uid: string,
    role: Role,
    changes: Change[],
    id: string,
    message: string,
  ) => Promise<void>;
  exit?: () => void;
  backup?: () => void;
  uid: string;
  role: Role;
  users: Users;
  plan: Plan;
  online: boolean;
}) {
  const [editor, edit] = useState<Editor>(),
    [pending, setPending] = useState(0),
    [notice, setNotice] = useState(""),
    [tab, setTab] = useState(0),
    [open, setOpen] = useState<string[]>([]),
    [filter, setFilter] = useState(""),
    [q, search] = useState(""),
    [tools, setTools] = useState(false),
    [today, setToday] = useState(new Date());
  const timer = useRef(0),
    isLead = role === "manager";
  useEffect(() => {
    const t = setInterval(() => setToday(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (pending || editor) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, editor]);
  function go(id: string) {
    setTab(0);
    setFilter(plan.tasks?.[id]?.archived ? "archive" : "");
    search("");
    setOpen([id]);
    requestAnimationFrame(() =>
      document.getElementById("task-" + id)?.scrollIntoView({ block: "start" }),
    );
  }
  useEffect(() => {
    function jump() {
      const part =
        exit && !cloudLinks ? location.hash.slice(1) : fragment().task;
      if (part?.startsWith("task-")) go(part.slice(5));
    }
    jump();
    window.addEventListener("hashchange", jump);
    return () => window.removeEventListener("hashchange", jump);
  }, []);
  function toast(v: string) {
    setNotice(v);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(""), 5000);
  }
  async function save(changes: Change[], id: string, message: string) {
    setPending((n) => n + 1);
    try {
      await write(uid, role, changes, id, message);
      return true;
    } catch {
      toast(
        "Изменения не сохранены. Проверьте права и актуальную версию записи.",
      );
      return false;
    } finally {
      setPending((n) => n - 1);
    }
  }
  function copy(v: string) {
    void navigator.clipboard.writeText(v).then(
      () => toast("Скопировано"),
      () => toast("Нет доступа к буферу обмена"),
    );
  }
  const browserOnly = !exit;
  const board = {
    browserOnly,
    uid,
    role,
    isLead,
    users,
    plan,
    edit,
    copy,
    save,
  };
  const all = entries(plan.tasks),
    s = summary(plan),
    p = plan.period,
    cal = timeline(p, today);
  const visible = all.filter(
    ([id, t]) =>
      t.archived === (filter === "archive") &&
      (!filter || filter === "archive" || t.status === filter) &&
      [
        t.title,
        t.description,
        t.criteria,
        ...checks(plan.details?.[id]).map(([, v]) => v.text),
        ...links(plan.details?.[id]).flatMap(([, v]) => [v.title, v.url]),
        ...entries(plan.details?.[id]?.comments).map(([, v]) => v.text),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const allOpen = visible.every(([k]) => open.includes(k));
  const last = Math.max(p.at, ...entries(plan.activity).map(([, a]) => a.at));
  return (
    <Context.Provider value={board}>
      <header>
        <div className="wrap row">
          <Brand />
          <nav>
            {["План", "Активность", "Итоги"].map((label, i) => (
              <button
                key={i}
                aria-current={tab === i ? "page" : undefined}
                onClick={() => setTab(i)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="right row">
            <span
              className={"connection " + (!online ? "offline" : "")}
              title={
                browserOnly
                  ? "Локальный план"
                  : online
                    ? "Синхронизировано"
                    : "Нет связи"
              }
            >
              {pending
                ? "Не сохранено · " + pending
                : !online
                  ? "Нет связи"
                  : null}
            </span>
            <Menu
              label={
                <>
                  <span className="avatar" title={roles[role]}>
                    {users[role]
                      .split(" ")
                      .map((x) => x[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                  <ChevronDown />
                </>
              }
            >
              <b>{users[role]}</b>
              <small>{roles[role]}</small>
              <small>
                {browserOnly
                  ? "Локальная копия"
                  : online
                    ? "Синхронизировано"
                    : "Нет связи"}
              </small>
              {backup && (
                <button disabled={!!pending} onClick={backup}>
                  Сохранить копию данных
                </button>
              )}
              {exit && (
                <button disabled={!!pending} onClick={exit}>
                  <LogOut />
                  Выйти
                </button>
              )}
            </Menu>
          </div>
        </div>
      </header>
      <main className="wrap screen">
        {tab === 0 ? (
          <>
            <div className="intro row between">
              <h1>Испытательный срок</h1>
              <Menu
                label={
                  <span
                    aria-label="Действия с планом"
                    title="Действия с планом"
                  >
                    <Ellipsis />
                  </span>
                }
              >
                <button onClick={() => copy(report(plan, users, true))}>
                  <Copy />
                  Краткий отчёт
                </button>
                <button onClick={() => window.print()}>
                  <Printer />
                  Печать или PDF
                </button>
                <button
                  onClick={() =>
                    setOpen(allOpen ? [] : visible.map(([id]) => id))
                  }
                >
                  {allOpen ? "Свернуть все" : "Развернуть все"}
                </button>
              </Menu>
            </div>
            <div className="people row">
              <span>
                Сотрудник <b>{users.employee}</b>
              </span>
              <span>
                Руководитель <b>{users.manager}</b>
              </span>
              {isLead && (
                <Icon
                  label="Изменить имена"
                  act={() =>
                    edit({
                      title: "Участники плана",
                      fields: [
                        [
                          "employee",
                          "Сотрудник",
                          users.employee,
                          "text",
                          true,
                          100,
                        ],
                        [
                          "manager",
                          "Руководитель",
                          users.manager,
                          "text",
                          true,
                          100,
                        ],
                        [
                          "position",
                          "Должность сотрудника",
                          plan.names?.position ?? "",
                          "text",
                          false,
                          100,
                        ],
                      ],
                      save: (v) =>
                        save(
                          [["names", plan.names, v]],
                          "",
                          v.employee === users.employee &&
                            v.manager === users.manager
                            ? "Изменена должность сотрудника"
                            : "Изменены данные участников",
                        ),
                    })
                  }
                >
                  <Pencil />
                </Icon>
              )}
              <span className="position">
                Должность сотрудника{" "}
                <b>{plan.names?.position || "Не указана"}</b>
              </span>
            </div>
            <div className="overview">
              <section>
                <div className="row between">
                  <h2>
                    Принято {s.approved} из {s.total} задач
                  </h2>
                  <b className="official">{s.progress}%</b>
                </div>
                <Meter n={s.progress} />
                <details className="breakdown">
                  <summary>
                    Подзадачи · {s.completed} из {s.sub}
                    <ChevronDown />
                  </summary>
                  <p>
                    В работе — {s.active} · На проверке — {s.review} · Подзадачи
                    — {percent(s.completed, s.sub)}%
                  </p>
                </details>
              </section>
              <section>
                <div className="row between">
                  <h2>
                    {cal.state === "Завершён"
                      ? "Срок завершён"
                      : cal.state === "Не начался"
                        ? "Срок ещё не начался"
                        : cal.left === 0
                          ? "Последний день"
                          : cal.left + " " + dayWord(cal.left) + " до конца"}
                  </h2>
                  {isLead && (
                    <Icon
                      label="Изменить даты"
                      act={() =>
                        edit({
                          title: "Даты испытательного срока",
                          fields: [
                            ["start", "Дата начала", p.start, "date", true],
                            ["end", "Дата окончания", p.end, "date", true],
                          ],
                          save: (v) =>
                            save(
                              [["period", p, v]],
                              "",
                              "Изменены даты испытательного срока",
                            ),
                        })
                      }
                    >
                      <Pencil />
                    </Icon>
                  )}
                </div>
                <Meter n={cal.progress} />
                <div
                  className="range"
                  title={"Прошло " + cal.progress + "% времени"}
                >
                  {date(p.start)} — {date(p.end)}
                </div>
              </section>
            </div>
            <div className="toolbar row">
              <h2>Задачи</h2>
              <button
                className={"searchToggle " + (filter || q ? "active" : "")}
                aria-label="Поиск и фильтр"
                aria-expanded={tools}
                onClick={() => {
                  if (tools) {
                    setFilter("");
                    search("");
                  }
                  setTools(!tools);
                }}
              >
                {tools ? <X /> : <SlidersHorizontal />}
              </button>
              <button className="primary" onClick={() => editTask(board)}>
                <Plus />
                Добавить задачу
              </button>
            </div>
            {(tools || q || filter) && (
              <div className="filters row">
                <label className="search row">
                  <Search />
                  <input
                    aria-label="Поиск задач"
                    type="search"
                    placeholder="Поиск задач"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Фильтр"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="">Все статусы</option>
                  {Object.entries(statuses).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                  <option value="archive">Архив</option>
                </select>
                {(q || filter) && (
                  <button
                    className="plain"
                    onClick={() => {
                      search("");
                      setFilter("");
                    }}
                  >
                    Сбросить
                  </button>
                )}
              </div>
            )}
            {visible.map(([id, t]) => (
              <Card
                key={id}
                id={id}
                t={t}
                num={all.findIndex(([k]) => k === id) + 1}
                open={open.includes(id)}
                toggle={() =>
                  setOpen(
                    open.includes(id)
                      ? open.filter((x) => x !== id)
                      : [...open, id],
                  )
                }
              />
            ))}
            {!visible.length && (
              <div className="surface empty">
                Задач нет{" "}
                {Boolean(q || filter) && (
                  <button
                    onClick={() => {
                      search("");
                      setFilter("");
                    }}
                  >
                    Сбросить фильтры
                  </button>
                )}
              </div>
            )}
            <footer>Обновлено {date(last, true)}</footer>
          </>
        ) : (
          <>
            <h1>{tab === 1 ? "Активность" : "Итоги"}</h1>
            <div className="surface other">
              {tab === 1 ? <Events go={go} /> : <Notes role="manager" />}
            </div>
          </>
        )}
      </main>
      <div className="printing">
        <h1>Испытательный срок</h1>
        <p>
          {users.employee} · Руководитель — {users.manager}
        </p>
        {plan.names?.position && (
          <p>Должность сотрудника — {plan.names.position}</p>
        )}
        <p>
          {date(p.start)} — {date(p.end)} · Принято {s.approved} из {s.total} (
          {s.progress}%) · Подзадачи {s.completed} из {s.sub}
        </p>
        {s.rows.map(([id, t], i) => (
          <section key={id}>
            <h2>
              {i + 1}. {t.title} · {statuses[t.status]}
            </h2>
            {t.due && <b>Срок — {date(t.due)}</b>}
            <p>{t.description}</p>
            {t.criteria && <p>Критерии — {t.criteria}</p>}
            {checks(plan.details?.[id]).map(([k, c]) => (
              <p key={k}>
                {c.done ? "☑" : "☐"} {c.text}
              </p>
            ))}
            {links(plan.details?.[id]).map(([k, c]) => (
              <p key={k}>
                {c.title} — {c.url || "нет адреса"}
              </p>
            ))}
            {entries(plan.details?.[id]?.comments).map(([k, c]) => (
              <p key={k}>
                <b>
                  {users[c.role]} · {date(c.created, true)}
                </b>{" "}
                {c.text}
              </p>
            ))}
          </section>
        ))}
        <h2>Итоги</h2>
        {entries(plan.final).map(([k, c]) => (
          <p key={k}>{c.text}</p>
        ))}
      </div>
      {editor && <Form editor={editor} close={() => edit(undefined)} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
