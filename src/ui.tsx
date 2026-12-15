import { createContext, useContext, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  Pencil,
  Reply,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Link2,
  Copy,
  CalendarClock,
  Archive,
  CheckCircle2,
  RotateCcw,
  ChevronDown,
  MessageSquare,
  History,
  Files,
  NotebookPen,
  Workflow,
  PanelsTopLeft,
  ListChecks,
  Send,
} from "lucide-react";
import Markdown from "react-markdown";
import {
  blank,
  checks,
  date,
  entries,
  links,
  percent,
  roles,
  safeUrl,
  statuses,
  type Role,
  type Users,
  type Plan,
  type Check,
  type Task,
  type LinkItem,
  type Note,
  type Status,
} from "./model";
import { key, type Change } from "./firebase";

export type Field = [
  name: string,
  label: string,
  value: string,
  kind?: "area" | "date" | "url" | "text",
  required?: boolean,
  max?: number,
];
export type Editor = {
  title: string;
  fields: Field[];
  save: (values: Record<string, string>) => Promise<boolean>;
};
export const Context = createContext<{
  plan: Plan;
  users: Users;
  uid: string;
  role: Role;
  isLead: boolean;
  edit: (e: Editor) => void;
  copy: (v: string) => void;
  save: (changes: Change[], task: string, message: string) => Promise<boolean>;
}>(null!);
export const useBoard = () => useContext(Context);
export function Form({ editor, close }: { editor: Editor; close: () => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  function cancel() {
    if (!busy && (!dirty || confirm("Закрыть без сохранения изменений?")))
      close();
  }
  return (
    <Dialog.Root open onOpenChange={cancel}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content aria-describedby={undefined} className="modal">
          <div className="row between">
            <Dialog.Title>{editor.title}</Dialog.Title>
            <Icon label="Закрыть" act={cancel}>
              <X />
            </Icon>
          </div>
          <form
            onChange={() => setDirty(true)}
            onSubmit={async (e) => {
              e.preventDefault();
              const values = Object.fromEntries(
                Array.from(new FormData(e.currentTarget), ([k, v]) => [
                  k,
                  String(v).trim(),
                ]),
              );
              if (
                editor.fields.some(
                  ([k, , , , required]) => required && !values[k],
                )
              )
                return setError("Заполните обязательные поля.");
              if (values.url && !safeUrl(values.url))
                return setError("Укажите ссылку с https:// или http://.");
              if (values.start && values.end <= values.start)
                return setError("Окончание должно быть позже начала.");
              setBusy(true);
              if (await editor.save(values)) close();
              else {
                setError(
                  "Не удалось сохранить. Возможно, запись изменилась или доступ ограничен. Скопируйте свой текст и откройте форму заново.",
                );
                setBusy(false);
              }
            }}
          >
            {editor.fields.map(
              ([
                name,
                label,
                value,
                kind = "text",
                required = false,
                max = 12000,
              ]) => (
                <label key={name}>
                  {label}
                  {required ? " *" : ""}
                  {kind === "area" ? (
                    <textarea
                      name={name}
                      rows={editor.fields.length === 1 ? 5 : 3}
                      defaultValue={value}
                      required={required}
                      maxLength={max}
                    />
                  ) : (
                    <input
                      type={kind}
                      name={name}
                      required={required}
                      defaultValue={value}
                      maxLength={max}
                    />
                  )}
                </label>
              ),
            )}
            {error && <p role="alert">{error}</p>}
            <div className="row justify-end">
              <button type="button" disabled={busy} onClick={cancel}>
                Отмена
              </button>
              <button className="primary" disabled={busy}>
                {busy ? "Сохранение…" : "Сохранить"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Icon({
  label,
  act,
  children,
  disabled,
}: {
  label: string;
  act: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="icon"
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={act}
    >
      {children}
    </button>
  );
}
export function Rich({ text }: { text: string }) {
  return (
    <div className="rich">
      <Markdown
        skipHtml
        allowedElements={[
          "p",
          "em",
          "strong",
          "ul",
          "ol",
          "li",
          "pre",
          "code",
          "blockquote",
          "a",
          "br",
          "h1",
          "h2",
          "h3",
          "hr",
          "del",
        ]}
        components={{
          a: ({ href, children }) =>
            safeUrl(href ?? "") ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
export function Meter({ n }: { n: number }) {
  return (
    <div className="meter">
      <i style={{ width: n + "%" }} />
    </div>
  );
}
export function editTask(
  board: ReturnType<typeof useBoard>,
  id = key(),
  t?: Task,
) {
  const v = t ?? blank;
  const fields: Field[] = [
    ["title", "Название", v.title, "text", true, 240],
    ["description", "Описание · Markdown", v.description, "area"],
    ["info", "Дополнительная информация", v.info, "area"],
    ["result", "Результаты", v.result, "area"],
  ];
  if (board.isLead)
    fields.push(
      ["criteria", "Критерии приёмки", v.criteria, "area"],
      ["due", "Срок выполнения", v.due, "date"],
    );
  board.edit({
    title: t ? "Редактировать задачу" : "Новая задача",
    fields,
    save: (values) => {
      const diff = t
        ? Object.fromEntries(
            Object.entries(values).filter(([k, s]) => s !== t[k as keyof Task]),
          )
        : { ...blank, ...values };
      return board.save(
        [["tasks/" + id, t, diff]],
        id,
        (t
          ? t.due !== values.due && board.isLead
            ? "Изменён срок"
            : "Изменена задача"
          : "Создана задача") +
          " «" +
          values.title +
          "»",
      );
    },
  });
}
export function Notes({ id = "", role }: { id?: string; role: Role }) {
  const { plan, users, uid, role: me, edit, save } = useBoard();
  const notes = id ? plan.details?.[id]?.comments : plan.final;
  function open(k = key(), n?: Note, reply = "") {
    edit({
      title: n
        ? "Изменить комментарий"
        : reply
          ? "Ответить"
          : !id
            ? "Итоговая обратная связь"
            : me === "manager"
              ? "Обратная связь"
              : "Рабочая заметка",
      fields: [["text", "Текст · Markdown", n?.text ?? "", "area", true, 6000]],
      save: (v) =>
        save(
          [
            [
              (id ? "details/" + id + "/comments/" : "final/") + k,
              n,
              n ? v : { ...v, role: me, reply },
            ],
          ],
          id,
          n
            ? "Изменён комментарий"
            : !id
              ? "Добавлены итоги"
              : me === "manager"
                ? "Добавлена обратная связь"
                : "Добавлен комментарий",
        ),
    });
  }
  const locked = id && plan.tasks?.[id]?.archived;
  const list = entries(notes).filter(([, c]) => c.role === role);
  return (
    <section className={"notes " + role}>
      <h3>
        {!id
          ? "Итоги испытательного срока"
          : role === "manager"
            ? "Обратная связь руководителя"
            : "Комментарии сотрудника"}
      </h3>
      {!list.length && (
        <p className="muted">
          {id
            ? "Пока нет комментариев"
            : "Руководитель ещё не оставил итоговую обратную связь."}
        </p>
      )}
      {list.map(([k, n]) => (
        <article key={k}>
          <div className="row flex-wrap">
            <b>{users[n.role]}</b>
            <small>
              {roles[n.role]} · {date(n.created, true)}{" "}
              {n.rev > 1 ? "· изменено" : ""}
            </small>
            {!locked && uid === n.author && (
              <Icon label="Изменить комментарий" act={() => open(k, n)}>
                <Pencil />
              </Icon>
            )}
            {!locked && id && (
              <Icon label="Ответить" act={() => open(key(), undefined, k)}>
                <Reply />
              </Icon>
            )}
          </div>
          {n.reply && notes?.[n.reply] && (
            <blockquote>{notes[n.reply].text.slice(0, 150)}</blockquote>
          )}
          <Rich text={n.text} />
        </article>
      ))}
      {!locked && role === me && (
        <button className="plain" onClick={() => open()}>
          <Plus />
          {!id
            ? "Добавить итоги"
            : role === "manager"
              ? "Оставить обратную связь"
              : "Добавить комментарий"}
        </button>
      )}
    </section>
  );
}
export function Events({ id, go }: { id?: string; go?: (id: string) => void }) {
  const { plan, users } = useBoard();
  const list = entries(plan.activity)
    .reverse()
    .filter(([, a]) => !id || a.task === id);
  return (
    <div className="events">
      {!list.length && <p className="muted">Изменений пока нет</p>}
      {list.map(([k, a]) => (
        <article key={k}>
          <small>
            {users[a.role]} · {date(a.at, true)}
          </small>
          <div>{a.message}</div>
          {go && plan.tasks?.[a.task] && (
            <button className="plain" onClick={() => go(a.task)}>
              {plan.tasks[a.task].title}
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
function Items({ id, writable }: { id: string; writable: boolean }) {
  const { plan, edit, save, copy } = useBoard(),
    d = plan.details?.[id],
    items = checks(d);
  const base = "details/" + id + "/";
  function check(k = key(), c?: Check) {
    edit({
      title: c ? "Изменить подзадачу" : "Новая подзадача",
      fields: [["text", "Подзадача", c?.text ?? "", "area", true, 1500]],
      save: (v) =>
        save(
          [
            [
              base + "checks/" + k,
              c,
              c
                ? v
                : {
                    ...v,
                    done: false,
                    deleted: false,
                    position: (items.at(-1)?.[1].position ?? -1) + 1,
                  },
            ],
          ],
          id,
          (c ? "Изменена" : "Добавлена") + " подзадача «" + v.text + "»",
        ),
    });
  }
  function link(k = key(), l?: LinkItem) {
    edit({
      title: l ? "Изменить ссылку" : "Новая ссылка",
      fields: [
        ["title", "Название ссылки", l?.title ?? "", "text", true, 200],
        [
          "url",
          "Адрес · можно заполнить позже",
          l?.url ?? "",
          "url",
          false,
          3000,
        ],
      ],
      save: (v) =>
        save(
          [[base + "links/" + k, l, l ? v : { ...v, deleted: false }]],
          id,
          (l ? "Изменена" : "Добавлена") + " ссылка «" + v.title + "»",
        ),
    });
  }
  function move(i: number, j: number) {
    const sorted = items.slice();
    [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
    const updates: Change[] = [];
    sorted.forEach(([k, x], position) => {
      if (x.position !== position)
        updates.push([base + "checks/" + k, x, { position }]);
    });
    void save(updates, id, "Изменён порядок подзадач");
  }
  function remove(path: string, v: Check | LinkItem, name: string) {
    if (confirm("Удалить «" + name + "»?"))
      void save(
        [[base + path, v, { deleted: true }]],
        id,
        "Удалено «" + name + "»",
      );
  }
  return (
    <>
      <section>
        <h3>
          Подзадачи · {items.filter(([, s]) => s.done).length} из {items.length}
        </h3>
        {items.map(([k, c], i) => (
          <div className="item" key={k}>
            <label className={c.done ? "strike" : ""}>
              <input
                type="checkbox"
                checked={c.done}
                disabled={!writable}
                onChange={() =>
                  save(
                    [[base + "checks/" + k, c, { done: !c.done }]],
                    id,
                    (c.done ? "Снята отметка" : "Выполнена подзадача") +
                      " «" +
                      c.text +
                      "»",
                  )
                }
              />
              {c.text}
            </label>
            {writable && (
              <div className="row">
                <Icon label="Выше" disabled={!i} act={() => move(i, i - 1)}>
                  <ArrowUp />
                </Icon>
                <Icon
                  label="Ниже"
                  disabled={i === items.length - 1}
                  act={() => move(i, i + 1)}
                >
                  <ArrowDown />
                </Icon>
                <Icon label="Изменить подзадачу" act={() => check(k, c)}>
                  <Pencil />
                </Icon>
                <Icon
                  label="Удалить подзадачу"
                  act={() => remove("checks/" + k, c, c.text)}
                >
                  <Trash2 />
                </Icon>
              </div>
            )}
          </div>
        ))}
        {writable && (
          <button className="plain" onClick={() => check()}>
            <Plus />
            Добавить подзадачу
          </button>
        )}
      </section>
      <section>
        <h3>Ссылки</h3>
        {links(d).map(([k, l]) => (
          <div className="item" key={k}>
            <div className="row">
              <Link2 />
              {safeUrl(l.url) ? (
                <a target="_blank" rel="noopener noreferrer" href={l.url}>
                  {l.title}
                </a>
              ) : (
                <span>
                  {l.title} · <small>Нет адреса</small>
                </span>
              )}
            </div>
            <div className="row">
              {safeUrl(l.url) && (
                <Icon label="Скопировать адрес" act={() => copy(l.url)}>
                  <Copy />
                </Icon>
              )}
              {writable && (
                <>
                  <Icon label="Изменить ссылку" act={() => link(k, l)}>
                    <Pencil />
                  </Icon>
                  <Icon
                    label="Удалить ссылку"
                    act={() => remove("links/" + k, l, l.title)}
                  >
                    <Trash2 />
                  </Icon>
                </>
              )}
            </div>
          </div>
        ))}
        {writable && (
          <button className="plain" onClick={() => link()}>
            <Plus />
            Добавить ссылку
          </button>
        )}
      </section>
    </>
  );
}
export function Card({
  id,
  t,
  num,
  open,
  toggle,
}: {
  id: string;
  t: Task;
  num: number;
  open: boolean;
  toggle: () => void;
}) {
  const board = useBoard(),
    { plan, isLead, copy, save } = board;
  const d = plan.details?.[id],
    items = checks(d),
    n = items.filter(([, c]) => c.done).length;
  const writable = !t.archived && (isLead || t.status !== "done");
  const last = Math.max(
    t.at,
    ...entries(plan.activity).map(([, a]) => (a.task === id ? a.at : 0)),
  );
  const i = (num - 1) % 4,
    Symbol = [Files, NotebookPen, Workflow, PanelsTopLeft][i];
  function update(fields: object, msg: string) {
    return save([["tasks/" + id, t, fields]], id, msg + " · " + t.title);
  }
  function change(status: Status) {
    if (
      (t.status === "done" || status === "done" || status === "changes") &&
      !confirm("Установить статус «" + statuses[status] + "»?")
    )
      return;
    void update({ status }, "Статус — " + statuses[status]);
  }
  return (
    <article
      id={"task-" + id}
      className={"card surface " + (open ? "expanded" : "")}
    >
      <button className="summary" aria-expanded={open} onClick={toggle}>
        <span className={"stamp tone" + i}>
          <Symbol />
        </span>
        <span className="maintext">
          <strong>
            <span className="num">{String(num).padStart(2, "0")}</span>
            {t.title}
          </strong>
          <span className="brief">
            {t.description
              .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
              .replace(/[*#_`]/g, "") || "Нет описания"}
          </span>
          <span className="meta row">
            <span>
              <Link2 />
              {links(d).length}
            </span>
            <span>
              <MessageSquare />
              {entries(d?.comments).length}
            </span>
            {t.due && (
              <span>
                <CalendarClock />
                {date(t.due)}
              </span>
            )}
            <span>Обновлено {date(last)}</span>
          </span>
        </span>
        <span className="mini">
          <span className="row between">
            <span className="row">
              <ListChecks />
              {n} из {items.length}
            </span>
            <b>{percent(n, items.length)}%</b>
          </span>
          <Meter n={percent(n, items.length)} />
        </span>
        <span className={"badge " + t.status}>
          <i />
          {statuses[t.status]}
        </span>
        <ChevronDown className="chev" />
      </button>
      {open && (
        <div className="details">
          <div className="row flex-wrap actions">
            <select
              aria-label="Статус задачи"
              disabled={!writable}
              value={t.status}
              onChange={(e) => change(e.target.value as Status)}
            >
              {Object.entries(statuses).map(([s, label]) => (
                <option
                  key={s}
                  value={s}
                  disabled={!isLead && ["done", "changes"].includes(s)}
                >
                  {label}
                </option>
              ))}
            </select>
            {writable && (
              <Icon label="Изменить задачу" act={() => editTask(board, id, t)}>
                <Pencil />
              </Icon>
            )}
            <Icon
              label="Скопировать ссылку на задачу"
              act={() => copy(location.href.split("#")[0] + "#task-" + id)}
            >
              <Link2 />
            </Icon>
            {isLead && (
              <Icon
                label={t.archived ? "Восстановить" : "Архивировать"}
                act={() => {
                  if (
                    confirm(
                      t.archived
                        ? "Восстановить задачу?"
                        : "Перенести задачу в архив?",
                    )
                  )
                    void update(
                      { archived: !t.archived },
                      t.archived ? "Восстановлена задача" : "Задача в архиве",
                    );
                }}
              >
                <Archive />
              </Icon>
            )}
            {!isLead && writable && t.status !== "review" && (
              <button className="primary" onClick={() => change("review")}>
                <Send />
                На проверку
              </button>
            )}
            {isLead && !t.archived && t.status === "review" && (
              <button onClick={() => change("changes")}>
                <RotateCcw />
                На доработку
              </button>
            )}
            <label className="approval row">
              <input
                type="checkbox"
                disabled={!isLead || t.archived}
                checked={t.status === "done"}
                onChange={() => change(t.status === "done" ? "review" : "done")}
              />
              {t.status === "done" ? (
                <>
                  <CheckCircle2 />
                  Принято
                </>
              ) : isLead ? (
                "Подтвердить выполнение"
              ) : (
                "Подтверждение руководителя"
              )}
            </label>
          </div>
          <div className="columns">
            <div>
              {[
                ["Описание", t.description],
                ["Дополнительно", t.info],
                ["Критерии приёмки", t.criteria],
                ["Результаты", t.result],
              ].map(
                ([label, text]) =>
                  text && (
                    <section key={label}>
                      <h3>{label}</h3>
                      <Rich text={text} />
                    </section>
                  ),
              )}
              <Items id={id} writable={writable} />
            </div>
            <div>
              <Notes id={id} role="manager" />
              <Notes id={id} role="employee" />
              <details>
                <summary>
                  <History />
                  История изменений
                </summary>
                <Events id={id} />
              </details>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
