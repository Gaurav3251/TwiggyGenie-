import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { fetchMe, revoke } from "@/features/auth/api/auth";
import { session } from "@/lib/session";
import type { User } from "@/types";
import { HomePage } from "./routes/HomePage";
import { LoginPage } from "./routes/LoginPage";
import { ProfilePage } from "./routes/ProfilePage";

export function App() {
  const [user, setUser] = useState<User | null | undefined>(session.token ? undefined : null);
  const navigate = useNavigate();

  useEffect(() => {
    if (session.token && user === undefined)
      fetchMe().then(setUser, () => {
        session.clear();
        setUser(null);
      });
  }, [user]);

  if (user === undefined) return <p className="p-8">Loading…</p>;

  const logout = async (everywhere = false) => {
    await revoke(everywhere).catch(() => {}); // the browser forgets the token even if the server is unreachable
    session.clear();
    setUser(null);
    navigate("/login");
  };

  return (
    <div className="mx-auto flex h-dvh max-w-5xl flex-col gap-3 p-3">
      <header className="flex items-center justify-between">
        <Link to="/" className="text-xl font-bold text-orange-600">Twiggy Genie</Link>
        {user && (
          <nav className="flex items-center gap-2 text-sm">
            <Link to="/profile" className="btn-quiet">{user.city} · {user.diet}</Link>
            <button onClick={() => void logout()} className="btn-quiet">Log out</button>
          </nav>
        )}
      </header>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" /> : <LoginPage onLogin={setUser} />} />
        <Route path="/profile" element={user ? <ProfilePage user={user} onSave={setUser} onLogoutEverywhere={() => void logout(true)} /> : <Navigate to="/login" />} />
        <Route path="*" element={user ? <HomePage key={user.id} /> : <Navigate to="/login" />} />
      </Routes>
    </div>
  );
}
