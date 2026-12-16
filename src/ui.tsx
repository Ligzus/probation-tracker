import { taskLink } from "./links";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Warn } from "./Warning";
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
  Archive,
  RotateCcw,
  ChevronDown,
  History,
  Send,
} from "lucide-react";
import Markdown from "react-markdown";
import {
  blank,
  checks,
  date,
  entries,
  links,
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
import { key, type Change } from "./browser";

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
  browserOnly: boolean;
  edit: (e: Editor) => void;
  warn: Warn;
  copy: (v: string) => void;
  save: (changes: Change[], task: string, message: string) => Promise<boolean>;
}>(null!);
export const useBoard = () => useContext(Context);
export function Form({ editor, close }: { editor: Editor; close: () => void }) {
  const { warn } = useBoard();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  function cancel() {
    if (busy || !form.current) return;
    const data = new FormData(form.current);
    const dirty = editor.fields.some(
      ([name, , value]) => data.get(name) !== value,
    );
    if (!dirty) return close();
    warn({
      title: "Закрыть без сохранения?",
      message: "Изменения в этой форме будут потеряны.",
      action: { label: "Не сохранять", destructive: true, run: close },
    });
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
            ref={form}
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const fields = e.currentTarget.elements;
              function invalid(name: string, message: string) {
                const field = fields.namedItem(name);
                warn({
                  title: "Проверьте данные",
                  message,
                  returnFocus: field instanceof HTMLElement ? field : null,
                });
              }
              const values = Object.fromEntries(
                Array.from(new FormData(e.currentTarget), ([k, v]) => [
                  k,
                  String(v).trim(),
                ]),
              );
              for (const [name, label, , , required] of editor.fields) {
                if (required && !values[name])
                  return invalid(
                    name,
                    label
                      ? "Заполните поле «" + label + "»."
                      : "Введите текст.",
                  );
                const field = fields.namedItem(name);
                if (
                  field instanceof HTMLInputElement &&
                  field.validity.badInput
                )
                  return invalid(name, "Проверьте поле «" + label + "».");
              }
              if (values.url && !safeUrl(values.url))
                return invalid("url", "Укажите ссылку с https:// или http://.");
              if (values.start && values.end <= values.start)
                return invalid(
                  "end",
                  "Дата окончания должна быть позже даты начала.",
                );
              setBusy(true);
              if (await editor.save(values)) close();
              else setBusy(false);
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
                  {label && (
                    <>
                      {label}
                      {required ? " *" : ""}
                    </>
                  )}
                  {kind === "area" ? (
                    <textarea
                      aria-label={label ? undefined : editor.title}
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
              : "Комментарий к задаче",
      fields: [["text", "", n?.text ?? "", "area", true, 6000]],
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
          ? "Общая обратная связь руководителя"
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
            {a.author === "local" ? "В этом браузере" : users[a.role]} ·{" "}
            {date(a.at, true)}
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
  const { plan, edit, save, copy, warn } = useBoard(),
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
    warn({
      title: "text" in v ? "Удалить подзадачу?" : "Удалить ссылку?",
      message: "«" + name + "»",
      action: {
        label: "Удалить",
        destructive: true,
        run: () =>
          void save(
            [[base + path, v, { deleted: true }]],
            id,
            "Удалено «" + name + "»",
          ),
      },
    });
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
    { plan, isLead, copy, save, warn } = board;
  const d = plan.details?.[id],
    items = checks(d),
    n = items.filter(([, c]) => c.done).length;
  const writable = !t.archived && (isLead || t.status !== "done");
  const last = Math.max(
    t.at,
    ...entries(plan.activity).map(([, a]) => (a.task === id ? a.at : 0)),
  );
  function update(fields: object, msg: string) {
    return save([["tasks/" + id, t, fields]], id, msg + " · " + t.title);
  }
  function change(status: Status) {
    const run = () => void update({ status }, "Статус — " + statuses[status]);
    if (t.status !== "done" && status !== "done" && status !== "changes")
      return run();
    const [title, label] =
      status === "done"
        ? ["Принять задачу?", "Принять"]
        : status === "changes"
          ? ["Вернуть задачу на доработку?", "Вернуть"]
          : ["Отменить приёмку задачи?", "Изменить статус"];
    warn({
      title,
      message:
        "«" +
        t.title +
        "»" +
        (t.status === "done"
          ? " получит статус «" + statuses[status] + "»."
          : ""),
      action: { label, run },
    });
  }
  function toggleArchive() {
    warn({
      title: t.archived ? "Восстановить задачу?" : "Перенести задачу в архив?",
      message:
        "«" +
        t.title +
        "» " +
        (t.archived
          ? "снова будет учитываться в прогрессе плана."
          : "перестанет учитываться в прогрессе плана."),
      action: {
        label: t.archived ? "Восстановить" : "В архив",
        run: () =>
          void update(
            { archived: !t.archived },
            t.archived ? "Восстановлена задача" : "Задача в архиве",
          ),
      },
    });
  }
  return (
    <article
      id={"task-" + id}
      className={"card surface " + (open ? "expanded" : "")}
    >
      <button className="summary" aria-expanded={open} onClick={toggle}>
        <span className="num">{num}.</span>
        <span className="taskname">{t.title}</span>
        <span
          className="fraction"
          aria-label={"Подзадачи " + n + " из " + items.length}
        >
          {n} / {items.length}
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
              act={() =>
                void taskLink(id, board.role, board.browserOnly).then(copy)
              }
            >
              <Link2 />
            </Icon>
            {isLead && (
              <Icon
                label={t.archived ? "Восстановить" : "Архивировать"}
                act={toggleArchive}
              >
                <Archive />
              </Icon>
            )}
            {!isLead &&
              writable &&
              t.status !== "review" &&
              t.status !== "done" && (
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
              {t.status === "done"
                ? "Принято"
                : isLead
                  ? "Подтвердить выполнение"
                  : "Подтверждение руководителя"}
            </label>
          </div>
          <div className="metadata">
            Обновлено {date(last)} · Ссылки {links(d).length} · Комментарии{" "}
            {entries(d?.comments).length}
            {t.due && " · Срок " + date(t.due)}
          </div>
          <div className="task-content">
            {[
              ["Описание", t.description],
              ["Критерии приёмки", t.criteria],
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
          <div className="task-discussion">
            <Notes id={id} role="manager" />
            <Notes id={id} role="employee" />
          </div>
          <details className="task-history">
            <summary>
              <History />
              История изменений
            </summary>
            <Events id={id} />
          </details>
        </div>
      )}
    </article>
  );
}
