import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { auth } from "../src/firebase";
export async function enter(id: string) {
  if (
    !import.meta.env.DEV ||
    import.meta.env.MODE !== "emulator" ||
    !auth.emulatorConfig ||
    auth.app.options.projectId !== "demo-probation"
  )
    throw Error("Only for isolated emulator tests");
  const credential = GoogleAuthProvider.credential(
    JSON.stringify({
      sub: id,
      email: id + "@example.test",
      email_verified: true,
      iss: "https://accounts.google.com",
      aud: "demo-probation",
    }),
  );
  await signInWithCredential(auth, credential);
}
