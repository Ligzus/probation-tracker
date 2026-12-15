import { initializeApp } from "firebase/app";
import {
  getAuth,
  setPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
} from "firebase/auth";
import {
  getDatabase,
  connectDatabaseEmulator,
  ref,
  update,
  serverTimestamp,
  push,
} from "firebase/database";
import type { Role, Meta } from "./model";
export const personal =
  import.meta.env.DEV && import.meta.env.MODE === "desktop";
const local =
  personal || (import.meta.env.DEV && import.meta.env.MODE === "emulator");
export async function enter(role: Role) {
  if (!personal) throw Error();
  await setPersistence(auth, browserSessionPersistence);
  const email =
    role === "employee" ? "staff@example.test" : "lead@example.test";
  return signInWithCredential(
    auth,
    GoogleAuthProvider.credential(
      JSON.stringify({
        sub: role,
        email,
        email_verified: true,
        iss: "https://accounts.google.com",
        aud: "demo-probation",
      }),
    ),
  );
}
const app = initializeApp(
  local
    ? {
        apiKey: "demo-key",
        authDomain: "demo-probation.firebaseapp.com",
        projectId: "demo-probation",
        databaseURL: "https://demo-probation-default-rtdb.firebaseio.com",
      }
    : JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG || "{}"),
);
export const auth = getAuth(app),
  db = getDatabase(app);
if (local) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectDatabaseEmulator(db, "127.0.0.1", 9000);
}
export async function login() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return signInWithPopup(auth, provider);
}
export const key = () => push(ref(db, "ids")).key!;
export const root = "workspaces/main";
export type Change = [path: string, base: Meta | undefined, fields: object];
export function commit(
  uid: string,
  role: Role,
  changes: Change[],
  task: string,
  message: string,
) {
  const patch: Record<string, unknown> = {};
  const at = serverTimestamp();
  for (const [path, base, fields] of [
    ...changes,
    [
      "activity/" + key(),
      undefined,
      { task, message: message.slice(0, 500), role },
    ] as Change,
  ]) {
    const values = {
      ...fields,
      at,
      by: uid,
      rev: (base?.rev ?? 0) + 1,
      ...(!base && { created: at, author: uid }),
    };
    for (const [field, value] of Object.entries(values))
      patch[path + "/" + field] = value;
  }
  return update(ref(db, root + "/plans/main"), patch);
}
