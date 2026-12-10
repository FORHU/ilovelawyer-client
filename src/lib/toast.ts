import { create } from "zustand";

/** A short message over the page, gone after a few seconds (components/ui/toaster.tsx). */
export interface Toast {
  id: number;
  /** "success" (the default): something was done. "info": nothing went wrong, it just can't happen
   * yet. "warning": it can go ahead, but something will be left out. "error": it failed. */
  tone?: "success" | "info" | "warning" | "error";
  title: string;
  description?: string;
  /** A list under the description, e.g. each file and why it can't be read. */
  items?: { label: string; detail: string }[];
  /** How long it stays up. `null` keeps it until the person dismisses it. */
  durationMs?: number | null;
  /** Where to go next, e.g. the case the request was sent for. `onClick` runs as well, e.g. to close a form. */
  link?: { href: string; label: string; onClick?: () => void };
  /** A toast with a key replaces the one already showing with that key, so it is never shown twice. */
  key?: string;
}

let nextId = 1;

export const useToasts = create<{ toasts: Toast[]; dismiss: (id: number) => void }>((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

type ToastOptions = Omit<Toast, "id" | "title" | "tone">;

function show(tone: NonNullable<Toast["tone"]>, title: string, rest: ToastOptions) {
  const id = nextId++;
  useToasts.setState((s) => ({
    toasts: [...s.toasts.filter((t) => !rest.key || t.key !== rest.key), { id, tone, title, ...rest }],
  }));
  return id;
}

/** Shows a toast from anywhere: toast.success("Request sent", { description, link }), toast.info(…),
 * toast.warning(…), toast.error(…). toast.dismiss(key) takes down the toast with that key. */
export const toast = {
  success: (title: string, rest: ToastOptions = {}) => show("success", title, rest),
  info: (title: string, rest: ToastOptions = {}) => show("info", title, rest),
  warning: (title: string, rest: ToastOptions = {}) => show("warning", title, rest),
  error: (title: string, rest: ToastOptions = {}) => show("error", title, rest),
  dismiss: (key: string) => useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.key !== key) })),
};
