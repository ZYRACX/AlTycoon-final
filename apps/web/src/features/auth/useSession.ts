import { useEffect, useState } from "react";
import { refreshAccessToken } from "./api";
import { useLogout, useMe } from "./queries";

// On load, the refresh cookie gives a new access token, so a page reload keeps
// the user signed in. See docs/client-server.md §8.
export function useSession() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void refreshAccessToken().finally(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const me = useMe(ready);
  const signOutMutation = useLogout();

  return {
    ready,
    user: me.data?.user ?? null,
    isSigningOut: signOutMutation.isPending,
    signOut: () => signOutMutation.mutate(),
  };
}
