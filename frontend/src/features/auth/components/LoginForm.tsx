import { useState, type FormEvent, type ReactNode } from "react";
import { session } from "@/lib/session";
import type { User } from "@/types";
import { login, signup } from "../api/auth";

const DEMOS = [
  { label: "Vegetarian, peanut allergy (Bengaluru)", email: "demo-veg@example.com" },
  { label: "Jain (Mumbai)", email: "demo-jain@example.com" },
  { label: "Non-veg (Hyderabad)", email: "demo-nonveg@example.com" },
];
const DEMO_PASSWORD = "twiggy-demo-123"; // public demo accounts created by the setup script

interface Props {
  onLogin: (user: User) => void;
  /** Profile inputs shown on sign-up, provided by the page. */
  profileFields: ReactNode;
  profile: unknown;
}

export function LoginForm({ onLogin, profileFields, profile }: Props) {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enter(request: () => Promise<{ token: string; user: User }>) {
    setBusy(true);
    setError("");
    try {
      const res = await request();
      session.set(res.token);
      onLogin(res.user);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void enter(() => (creating ? signup(email, password, profile) : login(email, password)));
  }

  return (
    <>
      <form onSubmit={submit} className="card space-y-3">
        <h1 className="text-lg font-semibold">{creating ? "Create your account" : "Log in"}</h1>
        <input className="field" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" required minLength={8} placeholder="Password (8 or more characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
        {creating && profileFields}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className="btn w-full" disabled={busy}>{creating ? "Sign up" : "Log in"}</button>
        <button type="button" className="w-full text-sm text-orange-700 underline" onClick={() => setCreating(!creating)}>
          {creating ? "I already have an account" : "Create an account"}
        </button>
      </form>
      <div className="card space-y-2">
        <h2 className="text-sm font-semibold">Or try a demo account</h2>
        {DEMOS.map((d) => (
          <button key={d.email} className="btn-quiet block w-full text-left" disabled={busy}
            onClick={() => void enter(() => login(d.email, DEMO_PASSWORD))}>
            {d.label}
          </button>
        ))}
      </div>
    </>
  );
}
