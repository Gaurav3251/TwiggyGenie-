import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { api, session, type User } from "./api.js";
import { Chat } from "./pages/Chat.js";
import { Login } from "./pages/Login.js";
import { ProfilePage } from "./pages/Profile.js";
import "./styles.css";

function App() {
  const [user, setUser] = useState<User | null | undefined>(session.token ? undefined : null);
  const navigate = useNavigate();

  useEffect(() => {
    if (session.token && user === undefined)
      api<User>("/me").then(setUser, () => {
        session.clear();
        setUser(null);
      });
  }, [user]);

  if (user === undefined) return <p className="p-8">Loading…</p>;

  const logout = () => {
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
            <button onClick={logout} className="btn-quiet">Log out</button>
          </nav>
        )}
      </header>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" /> : <Login onLogin={setUser} />} />
        <Route path="/profile" element={user ? <ProfilePage user={user} onSave={setUser} /> : <Navigate to="/login" />} />
        <Route path="*" element={user ? <Chat key={user.id} /> : <Navigate to="/login" />} />
      </Routes>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
