import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useSession } from "./auth/session";
import { useToasts } from "./toast";

interface AppState {
  /** The account the persisted data belongs to, so another account signing in on this browser
   * doesn't see it (see claimFor). */
  ownerId: string | null;
  sidebarCollapsed: boolean;

  toggleSidebar: () => void;
  /** Called when an account signs in: keeps this browser's data if it is that account's, else
   * starts it empty. */
  claimFor: (userId: string) => void;
  /** Clears the account's local data on sign-out. */
  signOut: () => void;
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ownerId: null,
      sidebarCollapsed: false,

      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      claimFor: (userId) => {
        if (get().ownerId === userId) return;
        useToasts.setState({ toasts: [] });
        set({ ownerId: userId });
      },
      signOut: () => {
        useToasts.setState({ toasts: [] });
        set({ ownerId: null });
      },
    }),
    {
      name: "ilovelawyer-client",
      // v1: auth moved to the API. v2: cases moved to the API. v3: chat credits moved to the API (since removed).
      // v4: lawyer requests became real (requestId), but still mirrored their later states
      // (accepted/closed) locally. v5: the lawyer request's whole lifecycle reads from the API
      // (lib/lawyer-requests/api.ts) instead — older local data is dropped.
      version: 5,
      migrate: (): Pick<AppState, "ownerId" | "sidebarCollapsed"> => ({ ownerId: null, sidebarCollapsed: false }),
      // Hydrate on the client (see useHydrated) so SSR markup stays stable.
      skipHydration: true,
      partialize: (s) => ({
        ownerId: s.ownerId,
        sidebarCollapsed: s.sidebarCollapsed,
      }),
    },
  ),
);

/** An async operation can finish after the signed-in account or its local data was cleared. */
export function isCurrentAccount(userId: string | undefined): userId is string {
  return !!userId && useSession.getState().user?.id === userId && useApp.getState().ownerId === userId;
}
