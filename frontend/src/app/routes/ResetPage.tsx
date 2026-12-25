import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { resetPassword } from "@/features/auth/api/auth";

/** Opened from the emailed link. The token is after the #, so it is never sent in the page request. */
export function ResetPage() {
  const [token] = useState(() => location.hash.slice(1));
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await resetPassword(token, password);
      history.replaceState(null, "", "/reset");
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md">
      <form onSubmit={submit} className="card space-y-4">
        <h1 className="text-2xl font-semibold">Choose a new password</h1>
        {done ? (
          <p role="status">Password changed. You were signed out everywhere. <Link to="/login" className="link">Log in</Link></p>
        ) : !token ? (
          <p>This link is incomplete. <Link to="/login" className="link">Ask for a new one</Link></p>
        ) : (
          <>
            <label className="block text-sm font-medium">New password
              <input className="field" type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p role="alert" className="text-sm text-danger">{error} <Link to="/login" className="link">Back to log in</Link></p>}
            <button className="btn w-full">Save password</button>
          </>
        )}
      </form>
    </main>
  );
}
