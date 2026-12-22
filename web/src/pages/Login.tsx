import { useState, type FormEvent } from "react";
import { api, session, type User } from "../api.js";
import { ProfileFields, toPayload, useProfileForm } from "../components/ProfileFields.js";

const DEMOS = [
  { label: "Vegetarian, peanut allergy (Bengaluru)", email: "demo-veg@twiggy.test" },
  { label: "Jain (Mumbai)", email: "demo-jain@twiggy.test" },
  { label: "Non-veg (Hyderabad)", email: "demo-nonveg@twiggy.test" },
];
const DEMO_PASSWORD = "twiggy-demo-123"; // public demo accounts created by db:setup

export function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [profile, setProfile] = useProfileForm();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enter(path: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      const res = await api<{ token: string; user: User }>(path, body);
      session.set(res.token);
      onLogin(res.user);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void enter(signup ? "/auth/signup" : "/auth/login", { email, password, ...(signup && { profile: toPayload(profile) }) });
  }

  return (
    <main className="mx-auto w-full max-w-md space-y-3 overflow-y-auto">
      <form onSubmit={submit} className="card space-y-3">
        <h1 className="text-lg font-semibold">{signup ? "Create your account" : "Log in"}</h1>
        <input className="field" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" type="password" required minLength={8} placeholder="Password (8 or more characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
        {signup && <ProfileFields form={profile} onChange={setProfile} />}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button className="btn w-full" disabled={busy}>{signup ? "Sign up" : "Log in"}</button>
        <button type="button" className="w-full text-sm text-orange-700 underline" onClick={() => setSignup(!signup)}>
          {signup ? "I already have an account" : "Create an account"}
        </button>
      </form>
      <div className="card space-y-2">
        <h2 className="text-sm font-semibold">Or try a demo account</h2>
        {DEMOS.map((d) => (
          <button key={d.email} className="btn-quiet block w-full text-left" disabled={busy}
            onClick={() => void enter("/auth/login", { email: d.email, password: DEMO_PASSWORD })}>
            {d.label}
          </button>
        ))}
      </div>
    </main>
  );
}
