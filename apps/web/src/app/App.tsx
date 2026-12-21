import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/auth/useSession";
import { HomePage } from "@/pages/home/HomePage";
import { AuthPage } from "@/pages/auth/AuthPage";
import { AdminPage } from "@/pages/admin/AdminPage";

export function App() {
  const { ready, user, isSigningOut, signOut } = useSession();
  const [view, setView] = useState<"game" | "admin">(() =>
    window.location.hash.startsWith("#/admin") ? "admin" : "game",
  );
  const showAdmin = view === "admin" && user?.isAdmin === true;

  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash.startsWith("#/admin") ? "admin" : "game");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  if (ready && user && showAdmin) {
    return (
      <AdminPage
        user={user}
        isSigningOut={isSigningOut}
        onSignOut={signOut}
        onExitGame={() => {
          window.location.hash = "";
          setView("game");
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-6">
          <span className="text-sm font-semibold">AlTycoon</span>
          {user?.isAdmin ? (
            <Button
              variant={showAdmin ? "secondary" : "ghost"}
              size="sm"
              onClick={() => {
                if (showAdmin) {
                  window.location.hash = "";
                  setView("game");
                } else {
                  window.location.hash = "#/admin/dashboard";
                  setView("admin");
                }
              }}
            >
              {showAdmin ? "Back to the game" : "Admin"}
            </Button>
          ) : null}
          {user ? (
            <div className="ml-auto flex items-center gap-3">
              <span className="text-sm text-muted-foreground">{user.displayName}</span>
              <Button variant="outline" size="sm" onClick={signOut} disabled={isSigningOut}>
                Sign out
              </Button>
            </div>
          ) : null}
        </div>
      </header>
      {!ready ? (
        <main className="mx-auto w-full max-w-3xl p-6">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Loading...
          </p>
        </main>
      ) : !user ? (
        <AuthPage />
      ) : (
        <HomePage />
      )}
    </div>
  );
}
