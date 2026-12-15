import { sample } from "../scripts/sample.mjs";
import type { Meta, Plan, Users, Role } from "./model";

export type Change = [path: string, base: Meta | undefined, fields: object];
export type Workspace = { users: Users; plans: { main: Plan } };
const storageKey = "probation-tracker:workspace:1";
const lock = "probation-tracker:save:1";
export const key = (): string => crypto.randomUUID();
export const localUid = (role: Role) => "browser-" + role;
export function current(): Workspace {
  const raw = localStorage.getItem(storageKey);
  if (raw) return JSON.parse(raw);
  const workspace = sample();
  localStorage.setItem(storageKey, JSON.stringify(workspace));
  return workspace;
}
export function subscribe(fn: (w: Workspace) => void) {
  const load = () => fn(current());
  const changed = (e: StorageEvent) => {
    if (e.key === storageKey) load();
  };
  window.addEventListener("storage", changed);
  window.addEventListener(lock, load);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(lock, load);
  };
}
export async function saveBrowser(
  role: Role,
  changes: Change[],
  task: string,
  message: string,
) {
  const write = () => {
    const ws = current(),
      at = Date.now();
    const log: Change = [
      "activity/" + key(),
      undefined,
      { role, task, message: message.slice(0, 500) },
    ];
    for (const [path, base, fields] of [...changes, log]) {
      const parts = path.split("/");
      const id = parts.pop()!;
      let parent: Record<string, unknown> = ws.plans.main as unknown as Record<
        string,
        unknown
      >;
      for (const part of parts)
        parent = (parent[part] ??= {}) as Record<string, unknown>;
      const old = parent[id] as Meta | undefined;
      if (old?.rev !== base?.rev) throw Error("Конфликт версий");
      parent[id] = {
        ...(old ?? { created: at, author: localUid(role) }),
        ...fields,
        rev: (base?.rev ?? 0) + 1,
        by: localUid(role),
        at,
      };
    }
    localStorage.setItem(storageKey, JSON.stringify(ws));
    window.dispatchEvent(new Event(lock));
  };
  if (navigator.locks) await navigator.locks.request(lock, write);
  else write();
}
