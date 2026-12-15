import { useState, useEffect } from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { get, ref, onValue } from "firebase/database";
import { ArrowRight } from "lucide-react";
import { auth, db, root, login, commit } from "./firebase";
import type { Role } from "./model";
import type { Workspace } from "./browser";
import { Board, Brand } from "./main";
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
export default function Cloud() {
  const [user, setUser] = useState<User | null>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (user === undefined) return <Gate message="Подключение…" />;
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
      write={commit}
      exit={logout}
      uid={user.uid}
      role={role}
      users={ws.plans.main.names ?? ws.users}
      plan={ws.plans.main}
      online={online}
    />
  );
}
