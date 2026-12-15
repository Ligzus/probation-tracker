import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { onValue, ref, get } from "firebase/database";
import {
  LayoutGrid,
  History,
  Flag,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
  Download,
  Plus,
  CloudCheck,
  CloudOff,
  Search,
  SlidersHorizontal,
  ChevronsUpDown,
  ChevronsDownUp,
  CalendarDays,
  Pencil,
  UserRound,
  UsersRound,
  LogOut,
  Copy,
  FileDown,
  Printer,
  Clock3,
  CircleCheck,
  LoaderCircle,
  Eye,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import {
  auth,
  db,
  root,
  enter,
  personal,
  login,
  commit,
  type Change,
} from "./firebase";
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
import mark from "../mark.svg";
import mountain from "./mountain.svg";
import "@fontsource-variable/inter";
import "./style.css";
type Workspace = { users: Users; plans: { main: Plan } };
function Brand() {
  return (
    <div className="brand row">
      <img src={mark} alt="" />
      Трекер
    </div>
  );
}
function Gate({
  message,
  action,
  label,
}: {
  message: string;
  action?: () => void;
  label?: string;
}) {
  return (
    <main className="gate">
      <div className="surface">
        <Brand />
        <img src={mountain} className="banner" alt="" />
        <h1>Испытательный срок</h1>
        <p>{message}</p>
        {action && (
          <button className="primary" onClick={action}>
            {label}
            <ArrowRight />
          </button>
        )}
      </div>
    </main>
  );
}
function App() {
  const [user, setUser] = useState<User | null>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (user === undefined) return <Gate message="Подключение…" />;
  if (!user && personal)
    return (
      <main className="gate">
        <div className="surface">
          <Brand />
          <img src={mountain} className="banner" alt="" />
          <h1>Испытательный срок</h1>
          <p>
            {error ||
              "Локальная версия с учебными данными. Выберите роль для входа."}
          </p>
          {(["employee", "manager"] as const).map((r) => (
            <button
              key={r}
              disabled={busy}
              className={r === "employee" ? "primary" : "mt-2"}
              onClick={() => {
                setBusy(true);
                enter(r)
                  .catch(() =>
                    setError("Не удалось войти. Проверьте локальный эмулятор."),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              {roles[r]}
              <ArrowRight />
            </button>
          ))}
        </div>
      </main>
    );
  if (!user)
    return (
      <Gate
        message={
          error ||
          "Войдите с разрешённым аккаунтом Google, чтобы открыть свой план."
        }
        label={busy ? "Вход…" : "Войти через Google"}
        action={
          busy
            ? undefined
            : () => {
                setBusy(true);
                setError("");
                login()
                  .catch(() =>
                    setError(
                      "Вход не выполнен. Разрешите всплывающие окна и попробуйте ещё раз.",
                    ),
                  )
                  .finally(() => setBusy(false));
              }
        }
      />
    );
  return <Session key={user.uid} user={user} />;
}
function logout() {
  void signOut(auth).then(() => location.reload());
}
function Session({ user }: { user: User }) {
  const [role, setRole] = useState<Role>(),
    [ws, setWs] = useState<Workspace>(),
    [denied, setDenied] = useState(false);
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let valid = true;
    const off = onValue(ref(db, ".info/connected"), (s) =>
      setOnline(s.val() === true),
    );
    const stop = onValue(
      ref(db, root),
      (s) => {
        if (s.exists()) setWs(s.val());
        else setDenied(true);
      },
      () => {
        setDenied(true);
        setWs(undefined);
      },
    );
    void Promise.any(
      (["manager", "employee"] as const).map(async (r) => {
        const s = await get(ref(db, "access/main/" + r));
        if (s.val() !== user.email) throw Error();
        return r;
      }),
    )
      .then((r) => {
        if (valid) setRole(r);
      })
      .catch(() => {
        if (valid) setDenied(true);
      });
    return () => {
      valid = false;
      stop();
      off();
    };
  }, [user]);
  if (denied)
    return (
      <Gate
        message="Нет доступа к плану. Проверьте аккаунт и подключение."
        action={logout}
        label="Выйти"
      />
    );
  if (!role || !ws?.plans?.main)
    return <Gate message="Загружаем план…" action={logout} label="Выйти" />;
  return (
    <Board
      uid={user.uid}
      role={role}
      users={ws.users}
      plan={ws.plans.main}
      online={online}
    />
  );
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
function Board({
  uid,
  role,
  users,
  plan,
  online,
}: {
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
    [theme, setTheme] = useState(localStorage.theme || "system"),
    [today, setToday] = useState(new Date());
  const timer = useRef(0),
    isLead = role === "manager";
  useEffect(() => {
    const t = setInterval(() => setToday(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    localStorage.theme = theme;
    document.documentElement.dataset.theme = theme;
  }, [theme]);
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
      if (location.hash.startsWith("#task-")) go(location.hash.slice(6));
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
      await commit(uid, role, changes, id, message);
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
  const board = { uid, role, isLead, users, plan, edit, copy, save };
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
        t.result,
        t.info,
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
  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  function download() {
    const url = URL.createObjectURL(
        new Blob([report(plan, users)], {
          type: "text/markdown;charset=utf-8",
        }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = "plan.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <Context.Provider value={board}>
      <header>
        <div className="wrap row">
          <Brand />
          <nav>
            {[LayoutGrid, History, Flag].map((I, i) => (
              <button
                key={i}
                aria-current={tab === i ? "page" : undefined}
                onClick={() => setTab(i)}
              >
                <I />
                {["Обзор", "Активность", "Итоги"][i]}
              </button>
            ))}
          </nav>
          <div className="right row">
            <span
              className={"connection row " + (!online ? "offline" : "")}
              title={
                !online
                  ? "Нет связи"
                  : pending
                    ? "Сохранение"
                    : "Синхронизировано"
              }
            >
              {online ? <CloudCheck /> : <CloudOff />}
              <span className={pending || !online ? "warning" : ""}>
                {pending
                  ? "Не сохранено · " + pending
                  : online
                    ? "Синхронизировано"
                    : "Нет связи"}
              </span>
            </span>
            <Menu
              label={
                <span title="Тема">
                  <ThemeIcon />
                </span>
              }
            >
              {[Sun, Moon, Monitor].map((I, i) => (
                <button
                  key={i}
                  onClick={() => setTheme(["light", "dark", "system"][i])}
                >
                  <I />
                  {["Светлая", "Тёмная", "Системная"][i]}
                </button>
              ))}
            </Menu>
            <Menu
              label={
                <>
                  <span className="avatar">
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
              <button disabled={!!pending} onClick={logout}>
                <LogOut />
                Выйти
              </button>
            </Menu>
          </div>
        </div>
      </header>
      <main className="wrap screen">
        {tab === 0 ? (
          <>
            <div className="intro row between">
              <div>
                <div className="row">
                  <h1>Испытательный срок</h1>
                  <span className="badge live">
                    <i />
                    {cal.state}
                  </span>
                </div>
                <div className="people row">
                  <span>
                    <UserRound />
                    {users.employee}
                  </span>
                  <span>
                    <UsersRound />
                    Руководитель — {users.manager}
                  </span>
                </div>
              </div>
              <div className="row tools">
                <Menu
                  label={
                    <>
                      <Download />
                      Экспорт
                      <ChevronDown />
                    </>
                  }
                >
                  <button onClick={() => copy(report(plan, users, true))}>
                    <Copy />
                    Краткий отчёт
                  </button>
                  <button onClick={download}>
                    <FileDown />
                    План в Markdown
                  </button>
                  <button onClick={() => window.print()}>
                    <Printer />
                    Печать или PDF
                  </button>
                </Menu>
                <button className="primary" onClick={() => editTask(board)}>
                  <Plus />
                  Добавить задачу
                </button>
              </div>
            </div>
            <div className="dash">
              <section className="surface stats">
                <h2>Прогресс задач</h2>
                <div className="statrow">
                  <div className="ring">
                    <svg viewBox="0 0 120 120">
                      <circle cx="60" cy="60" r="53" />
                      <circle
                        className="arc"
                        cx="60"
                        cy="60"
                        r="53"
                        pathLength="100"
                        strokeDasharray={s.progress + " 100"}
                      />
                    </svg>
                    <b>{s.progress}%</b>
                  </div>
                  <div className="counts">
                    <div>
                      <CircleCheck />
                      Принято
                      <b>
                        {s.approved} из {s.total}
                      </b>
                    </div>
                    <div>
                      <LoaderCircle />В работе<b>{s.active}</b>
                    </div>
                    <div>
                      <Eye />
                      На проверке<b>{s.review}</b>
                    </div>
                  </div>
                </div>
                <div className="row between sub">
                  <span>
                    Подзадачи{" "}
                    <b>
                      {s.completed} из {s.sub}
                    </b>
                  </span>
                  <b>{percent(s.completed, s.sub)}%</b>
                </div>
                <Meter n={percent(s.completed, s.sub)} />
              </section>
              <section className="surface calendar">
                <img src={mountain} alt="" />
                <div className="row between">
                  <h2>
                    Срок испытания{" "}
                    <small>
                      ·{" "}
                      {Math.round(
                        (Date.parse(p.end) - Date.parse(p.start)) / 86400000,
                      )}{" "}
                      дн.
                    </small>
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
                <div className="deadline">
                  <b>{cal.left}</b> {dayWord(cal.left)} <span>осталось</span>
                </div>
                <div className="row range">
                  <CalendarDays />
                  {date(p.start)} — {date(p.end)}
                </div>
                <div className="row between sub">
                  <span>
                    <Clock3 />
                    Прошло времени
                  </span>
                  <b>{cal.progress}%</b>
                </div>
                <Meter n={cal.progress} />
              </section>
            </div>
            <div className="toolbar row">
              <h2>
                Задачи <span>{visible.length}</span>
              </h2>
              <label className="search row">
                <Search />
                <input
                  type="search"
                  placeholder="Поиск задач"
                  aria-label="Поиск задач"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <label className="filter row">
                <SlidersHorizontal />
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
                <ChevronDown />
              </label>
              <button
                className="expand"
                disabled={!visible.length}
                onClick={() =>
                  setOpen(allOpen ? [] : visible.map(([id]) => id))
                }
              >
                {allOpen ? <ChevronsDownUp /> : <ChevronsUpDown />}
                {allOpen ? "Свернуть все" : "Развернуть все"}
              </button>
            </div>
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
            <footer className="row">
              {personal ? "Локально · " : ""}
              <Clock3 />
              Последнее обновление · {date(last, true)}
            </footer>
          </>
        ) : (
          <>
            <h1>{tab === 1 ? "Активность" : "Итоги"}</h1>
            <div className="surface other">
              {tab === 1 ? (
                <Events go={go} />
              ) : (
                <>
                  <ShieldCheck />
                  <Notes role="manager" />
                </>
              )}
            </div>
          </>
        )}
      </main>
      <div className="printing">
        <h1>Испытательный срок</h1>
        <p>
          {users.employee} · Руководитель — {users.manager}
        </p>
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
            <p>{t.info}</p>
            {t.criteria && <p>Критерии — {t.criteria}</p>}
            {t.result && <p>Результаты — {t.result}</p>}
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
