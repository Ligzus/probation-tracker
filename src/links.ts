import type { Role } from "./model";
export const cloudLinks = import.meta.env.VITE_CLOUD_LINKS === "1";
export async function linkCredentials(token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) throw Error("Некорректная ссылка");
  return {
    email: (await digest("account/" + token)).slice(0, 32) + "@example.invalid",
    password: "Tr!9" + (await digest("password/" + token)),
  };
}
export async function digest(value: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(buf), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export function fragment() {
  const [token, task] = location.hash.slice(1).split("/");
  return { token, task };
}
export async function linkRole(token: string): Promise<Role | null> {
  const pair = String(import.meta.env.VITE_LINK_DIGESTS ?? "").split(",");
  if (!/^[0-9a-f]{64}$/.test(token) || pair.length !== 2 || pair[0] === pair[1])
    return null;
  const actual = await digest(token);
  return actual === pair[0]
    ? "employee"
    : actual === pair[1]
      ? "manager"
      : null;
}
export async function taskLink(id: string, role: Role, local: boolean) {
  const base = location.href.split("#")[0] + "#";
  if (!local && !cloudLinks) return base + "task-" + id;
  const { token } = fragment();
  // A shared task link must never transfer manager controls.
  const employee =
    role === "manager" ? await digest("employee/" + token) : token;
  return base + employee + "/task-" + id;
}
