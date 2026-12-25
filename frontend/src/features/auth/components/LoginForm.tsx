import { useState, type FormEvent, type ReactNode } from "react";
import { session } from "@/lib/session";
import type { User } from "@/types";
import { forgotPassword, login, signup } from "../api/auth";

const DEMOS = [
  { label: "Vegetarian", detail: "Peanut allergy, Bengaluru", email: "demo-veg@example.com" },
  { label: "Jain", detail: "Mumbai", email: "demo-jain@example.com" },
  { label: "Non-veg", detail: "Hyderabad", email: "demo-nonveg@example.com" },
];
const DEMO_PASSWORD = "twiggy-demo-123"; // public demo accounts created by the setup script

const TITLES = { login: "Log in", signup: "Create your account", forgot: "Reset your password" };
const ACTIONS = { login: "Log in", signup: "Sign up", forgot: "Email me a link" };

interface Props {
  onLogin: (user: User) => void;
  /** Profile inputs shown on sign-up, provided by the page. */
  profileFields: ReactNode;
  profile: unknown;
}

export function LoginForm({ onLogin, profileFields, profile }: Props) {
  const [mode, setMode] = useState<keyof typeof TITLES>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  function switchTo(next: keyof typeof TITLES) {
    setMode(next);
    setError("");
    setNote("");
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  const enter = (request: () => Promise<{ token: string; user: User }>) =>
    run(async () => {
      const res = await request();
      session.set(res.token);
      onLogin(res.user);
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === "forgot") void run(async () => setNote((await forgotPassword(email)).message));
    else void enter(() => (mode === "signup" ? signup(email, password, profile) : login(email, password)));
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="card space-y-4">
        <h1 className="text-2xl font-semibold">{TITLES[mode]}</h1>
        <label className="block text-sm font-medium">Email
          <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== "forgot" && (
          <label className="block text-sm font-medium">Password
            <input className="field" type="password" required minLength={8} maxLength={72} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
            {mode === "signup" && <span className="font-normal text-mute">At least 8 characters</span>}
          </label>
        )}
        {mode === "signup" && profileFields}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {note && <p role="status" className="text-sm">{note}</p>}
        <button className="btn w-full" disabled={busy}>{ACTIONS[mode]}</button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <button type="button" className="link" onClick={() => switchTo(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "Create an account" : "Back to log in"}
          </button>
          {mode === "login" && <button type="button" className="link" onClick={() => switchTo("forgot")}>Forgot password?</button>}
        </div>
      </form>
      <section className="card">
        <h2 className="font-semibold">Just looking? Use a demo account</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {DEMOS.map((d) => (
            <button key={d.email} className="rounded-2xl bg-raised p-3 text-left text-sm transition hover:-translate-y-0.5 disabled:opacity-50" disabled={busy}
              onClick={() => void enter(() => login(d.email, DEMO_PASSWORD))}>
              <span className="block font-semibold">{d.label}</span>
              <span className="text-mute">{d.detail}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
