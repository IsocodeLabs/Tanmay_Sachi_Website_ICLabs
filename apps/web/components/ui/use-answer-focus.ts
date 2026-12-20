import { useEffect, useRef } from "react";

/**
 * After the server answers a form, put the focus back: the first field to fix, else the button (it was
 * disabled while sending, which drops the focus), else the thank-you that replaced the form.
 * Put the returned ref on the form and on the thank-you (with `tabIndex={-1}`).
 */
export function useAnswerFocus(state: { status: string }) {
  const el = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (state.status === "idle") return;
    (el.current?.querySelector<HTMLElement>("[aria-invalid]") ?? el.current?.querySelector<HTMLElement>("button[type=submit]") ?? el.current)?.focus();
  }, [state]);
  return (node: HTMLElement | null) => {
    el.current = node;
  };
}
