import { useEffect, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { Feather, LogIn, Home } from "lucide-react";
import { api } from "@/lib/api";
import { formatUserDisplay, useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STORAGE_KEY = "surgeons_verse_user_v1";

export default function AppLayout() {
  const { lang, setLang, t } = useLanguage();
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadDemoUsers = async () => {
    try {
      const list = await api.listDemoUsers();
      setUsers(list);
      setCurrentUser((prev) => {
        if (prev) {
          const fresh = list.find((u) => u.id === prev.id);
          if (fresh) return fresh;
        }
        return list[0] || null;
      });
    } catch {
      // backend offline fallback handled in workspace
    }
  };

  useEffect(() => {
    loadDemoUsers();
  }, []);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentUser));
    }
  }, [currentUser]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    setSubmitting(true);
    try {
      const user =
        authMode === "register"
          ? await api.register({
              username,
              display_name: displayName || username,
              password,
            })
          : await api.login({ username, password });
      setCurrentUser(user);
      setAuthOpen(false);
      setUsername("");
      setDisplayName("");
      setPassword("");
      await loadDemoUsers();
    } catch (err) {
      setAuthError(err.message || t("app.authFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Feather className="size-4" />
              </span>
              <span className="font-heading text-lg font-bold tracking-tight">
                Surgeon&apos;s Verse
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-1 border-l border-border pl-4">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/">
                  <Home className="size-3.5" />
                  {t("app.overview")}
                </Link>
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {users.length > 1 ? (
              <div className="hidden sm:flex items-center gap-1 rounded-lg border border-border bg-secondary/60 p-1">
                {users.slice(0, 3).map((u) => {
                  const active = currentUser?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setCurrentUser(u)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {formatUserDisplay(u, lang)}
                    </button>
                  );
                })}
              </div>
            ) : (
              currentUser && (
                <span className="hidden sm:inline-block text-xs font-medium text-muted-foreground">
                  {formatUserDisplay(currentUser, lang)}
                </span>
              )
            )}

            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-md border border-border bg-secondary/60 p-0.5 text-xs"
            >
              {["en", "ru"].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-xs px-2 py-0.5 font-semibold uppercase transition-colors ${
                    lang === code
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <Button variant="outline" size="sm" onClick={() => setAuthOpen(true)}>
              <LogIn className="size-3.5" />
              {t("app.signIn")}
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex flex-col">
        <Outlet context={{ currentUser, setCurrentUser }} />
      </main>

      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {authMode === "login" ? t("app.authLoginTitle") : t("app.authRegisterTitle")}
            </DialogTitle>
            <DialogDescription>{t("app.authDesc")}</DialogDescription>
          </DialogHeader>

          <div className="flex gap-2 rounded-lg bg-secondary p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                authMode === "login"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground"
              }`}
            >
              {t("app.tabLogin")}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("register");
                setAuthError("");
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                authMode === "register"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground"
              }`}
            >
              {t("app.tabRegister")}
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="auth-username" className="text-xs font-medium text-foreground">
                {t("app.username")}
              </label>
              <Input
                id="auth-username"
                name="username"
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t("app.usernamePlaceholder")}
              />
            </div>

            {authMode === "register" && (
              <div className="space-y-1">
                <label htmlFor="auth-display" className="text-xs font-medium text-foreground">
                  {t("app.displayName")}
                </label>
                <Input
                  id="auth-display"
                  name="display_name"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t("app.displayNamePlaceholder")}
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="auth-password" className="text-xs font-medium text-foreground">
                {t("app.password")}
              </label>
              <Input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={authMode === "login" ? "current-password" : "new-password"}
                required
                minLength={3}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("app.passwordPlaceholder")}
              />
            </div>

            {authError && (
              <p role="status" aria-live="polite" className="text-xs text-destructive font-medium">
                {authError}
              </p>
            )}

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting
                ? t("app.connecting")
                : authMode === "login"
                ? t("app.loginSubmit")
                : t("app.registerSubmit")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
