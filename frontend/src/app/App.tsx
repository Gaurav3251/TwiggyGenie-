import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Footer } from "@/components/Footer";
import { GenieLoader } from "@/components/GenieLoader";
import { Icon, type IconName } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { fetchMe, revoke } from "@/features/auth/api/auth";
import { session } from "@/lib/session";
import type { User } from "@/types";
import { ChatPage } from "./routes/ChatPage";
import { ExplorePage } from "./routes/ExplorePage";
import { GuestPage } from "./routes/GuestPage";
import { LandingPage } from "./routes/LandingPage";
import { LoginPage } from "./routes/LoginPage";
import { MenuPage } from "./routes/MenuPage";
import { OrdersPage } from "./routes/OrdersPage";
import { ProfilePage } from "./routes/ProfilePage";
import { ResetPage } from "./routes/ResetPage";

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: "/chat", label: "Genie", icon: "chat" },
  { to: "/explore", label: "Explore", icon: "search" },
  { to: "/orders", label: "Orders", icon: "bag" },
  { to: "/profile", label: "Profile", icon: "user" },
];

export function App() {
  const [user, setUser] = useState<User | null | undefined>(session.token ? undefined : null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (session.token && user === undefined)
      fetchMe().then(setUser, () => {
        session.clear();
        setUser(null);
      });
  }, [user]);

  if (user === undefined) return <GenieLoader fullScreen text="Waking up the genie" />;

  const logout = async (everywhere = false) => {
    await revoke(everywhere).catch(() => {}); // the browser forgets the token even if the server is unreachable
    session.clear();
    setUser(null);
    navigate("/login");
  };
  const priv = (page: (user: User) => ReactNode) => (user ? page(user) : <Navigate to="/login" />);
  // Only the chat fills the screen exactly; other pages scroll.
  const fixed = pathname === "/chat";

  return (
    <div className={`mx-auto flex max-w-7xl flex-col px-3 md:px-6 ${fixed ? "h-dvh" : "min-h-dvh"} ${user ? "pb-20 md:pb-4" : ""}`}>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-canvas py-3">
        <Link to={user ? "/chat" : "/"} aria-label="Twiggy home"><Logo /></Link>
        {user && <Tabs className="hidden md:flex" />}
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {user ? <button onClick={() => void logout()} className="btn-quiet">Log out</button> : pathname !== "/login" && <Link to="/login" className="btn">Log in</Link>}
        </div>
      </header>
      <Routes>
        <Route path="/" element={user ? <Navigate to="/chat" /> : <LandingPage />} />
        <Route path="/login" element={user ? <Navigate to="/chat" /> : <LoginPage onLogin={setUser} />} />
        <Route path="/reset" element={<ResetPage />} />
        <Route path="/g/:code" element={<GuestPage />} />
        <Route path="/chat" element={priv((u) => <ChatPage key={u.id} />)} />
        <Route path="/explore" element={priv(() => <ExplorePage />)} />
        <Route path="/explore/:id" element={priv(() => <MenuPage />)} />
        <Route path="/orders" element={priv(() => <OrdersPage />)} />
        <Route path="/profile" element={priv((u) => <ProfilePage user={u} onSave={setUser} onLogoutEverywhere={() => void logout(true)} />)} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      {/* On a phone the chat needs the room. */}
      <Footer className={fixed ? "pt-2.5 max-md:hidden" : "border-t border-line py-5"} />
      {user && <Tabs className="fixed inset-x-3 bottom-3 z-20 flex justify-around shadow-xl shadow-black/20 md:hidden" />}
    </div>
  );
}

function Tabs({ className }: { className: string }) {
  return (
    <nav className={`gap-1 rounded-full bg-surface p-1.5 ${className}`} aria-label="Main">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          className={({ isActive }) => `flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${isActive ? "bg-accent text-on-accent" : "text-mute hover:text-ink"}`}
        >
          <Icon name={t.icon} className="size-5 md:size-4" />
          <span className="hidden sm:inline">{t.label}</span>
          <span className="sr-only sm:hidden">{t.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
