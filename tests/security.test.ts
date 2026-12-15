import { it, afterAll, beforeAll, expect } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  ref,
  set,
  update,
  get,
  serverTimestamp,
  remove,
} from "firebase/database";
import { readFileSync } from "node:fs";
let env: RulesTestEnvironment;
const path = "workspaces/main/plans/main/",
  task = path + "tasks/task1";
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-probation-default-rtdb",
    database: {
      host: "127.0.0.1",
      port: 9000,
      rules: readFileSync("database.rules.json", "utf8"),
    },
  });
});
afterAll(() => env.cleanup());
function user(
  id = "staff",
  verified = true,
  provider: "google.com" | "password" = "google.com",
) {
  return env
    .authenticatedContext(id, {
      email: id + "@example.test",
      email_verified: verified,
      firebase: { sign_in_provider: provider, identities: {} },
    })
    .database();
}
const meta = (id = "staff") => ({
  at: serverTimestamp(),
  created: serverTimestamp(),
  by: id,
  author: id,
  rev: 1,
});
it("denies anonymous access, other accounts, providers and workspaces", async () => {
  for (const db of [
    env.unauthenticatedContext().database(),
    user("other"),
    user("staff", false),
    user("staff", true, "password"),
  ]) {
    await assertFails(get(ref(db, task)));
    await assertFails(set(ref(db, task + "/title"), "test"));
  }
  const db = user();
  await assertFails(get(ref(db, "workspaces/other")));
  await assertFails(get(ref(db, "access/main/manager")));
  await assertFails(set(ref(db, "access/main/manager"), "staff@example.test"));
  await assertFails(
    update(ref(db, "workspaces/main/users"), { manager: "staff" }),
  );
});
it("protects approval, review feedback, dates and archived tasks", async () => {
  const db = user(),
    t = ref(db, task);
  const old = (await assertSucceeds(get(t))).val();
  expect(old.status).toBe("todo");
  const rev = { by: "staff", at: serverTimestamp(), rev: old.rev + 1 };
  for (const change of [
    { status: "done" },
    { status: "changes" },
    { criteria: "x" },
    { due: "2027-01-01" },
    { weight: 2 },
    { archived: true },
    { extra: true },
  ])
    await assertFails(update(t, { ...rev, ...change }));
  await assertFails(remove(t));
  await assertFails(
    set(ref(db, path + "tasks/bad"), { ...old, ...meta(), status: "done" }),
  );
  await assertFails(
    set(ref(db, path + "final/a"), {
      ...meta(),
      text: "x",
      reply: "",
      role: "employee",
    }),
  );
  await assertFails(
    update(ref(db, path + "period"), { ...rev, end: "2027-03-01" }),
  );
});
it("rejects forged authors, revisions and activity mutations", async () => {
  const db = user(),
    c = ref(db, path + "details/task1/comments/a");
  const note = { ...meta(), role: "employee", text: "test", reply: "" };
  await assertFails(set(c, { ...note, author: "lead" }));
  await assertFails(set(c, { ...note, role: "manager" }));
  await assertSucceeds(set(c, note));
  await assertFails(update(c, { text: "lost", rev: 1, at: serverTimestamp() }));
  await assertFails(
    update(ref(user("lead"), path + "details/task1/comments/a"), {
      text: "x",
      by: "lead",
      rev: 2,
      at: serverTimestamp(),
    }),
  );
  const log = ref(db, path + "activity/a");
  await assertSucceeds(
    set(log, { ...meta(), role: "employee", task: "task1", message: "test" }),
  );
  await assertFails(
    update(log, { message: "edited", rev: 2, at: serverTimestamp() }),
  );
  await assertFails(remove(log));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await remove(ref(ctx.database(), path + "details/task1/comments/a"));
    await remove(ref(ctx.database(), path + "activity/a"));
  });
});
it("only the manager edits plan names without changing access", async () => {
  const m = user("lead"),
    s = user(),
    names = path + "names";
  const profile = {
    employee: "Учебный сотрудник",
    manager: "Учебный руководитель",
  };
  await assertFails(set(ref(s, names), { ...profile, ...meta() }));
  await assertFails(
    set(ref(m, names), { ...profile, ...meta("lead"), employee: "  " }),
  );
  await assertFails(
    set(ref(m, names), { ...profile, ...meta("lead"), role: "manager" }),
  );
  await assertSucceeds(set(ref(m, names), { ...profile, ...meta("lead") }));
  await assertFails(
    update(ref(s, names), {
      manager: "test",
      by: "staff",
      rev: 2,
      at: serverTimestamp(),
    }),
  );
  await assertFails(set(ref(m, "access/main/employee"), "lead@example.test"));
  await assertFails(remove(ref(m, names)));
  await env.withSecurityRulesDisabled(async (ctx) =>
    remove(ref(ctx.database(), names)),
  );
});

it("isolates link sessions by their assigned account and role", async () => {
  const base = "workspaces/links";
  const route = base + "/plans/main";
  const staff = user("link-staff", false, "password");
  const lead = user("link-lead", false, "password");
  const grants = {
    employee: { uid: "link-staff" },
    manager: { uid: "link-lead" },
  };
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.database();
    await set(ref(db, "access/links"), grants);
    await set(ref(db, base), (await get(ref(db, "workspaces/main"))).val());
  });
  try {
    for (const rejected of [
      env.unauthenticatedContext().database(),
      user("link-lead"),
      user("other", false, "password"),
      user("lead"),
    ]) {
      await assertFails(get(ref(rejected, base)));
      await assertFails(
        set(ref(rejected, route + "/names"), {
          ...meta("link-lead"),
          employee: "E",
          manager: "M",
        }),
      );
    }
    await assertSucceeds(get(ref(staff, base)));
    await assertSucceeds(get(ref(lead, base)));
    await assertFails(get(ref(staff, "workspaces/main")));
    await assertSucceeds(get(ref(staff, "access/links/employee")));
    await assertFails(get(ref(staff, "access/links/manager")));
    await assertFails(
      set(ref(staff, "access/links/manager/uid"), "link-staff"),
    );
    const names = { employee: "E", manager: "M" };
    await assertFails(
      set(ref(staff, route + "/names"), { ...meta("link-staff"), ...names }),
    );
    await assertSucceeds(
      set(ref(lead, route + "/names"), { ...meta("link-lead"), ...names }),
    );
    const profilePath = route + "/names";
    const position = {
      position: "Тестовая должность",
      rev: 2,
      at: serverTimestamp(),
    };
    await assertFails(
      update(ref(staff, profilePath), { ...position, by: "link-staff" }),
    );
    await assertFails(
      update(ref(lead, profilePath), {
        ...position,
        position: "X".repeat(101),
        by: "link-lead",
      }),
    );
    await assertSucceeds(
      update(ref(lead, profilePath), { ...position, by: "link-lead" }),
    );
    expect((await get(ref(staff, profilePath + "/position"))).val()).toBe(
      position.position,
    );
    await assertFails(remove(ref(staff, profilePath + "/position")));
    const t = ref(staff, route + "/tasks/task1");
    const patch = {
      rev: (await get(t)).val().rev + 1,
      at: serverTimestamp(),
      by: "link-staff",
    };
    await assertFails(update(t, { ...patch, status: "done" }));
    await assertSucceeds(update(t, { ...patch, status: "doing" }));
  } finally {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await remove(ref(ctx.database(), base));
      await remove(ref(ctx.database(), "access/links"));
    });
  }
});
