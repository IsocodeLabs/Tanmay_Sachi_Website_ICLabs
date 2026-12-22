import { Button } from "@/components/ui/primitives";

/** A delete button for one item of a list. It cannot be undone, so the box has to be ticked first. */
export function ConfirmDelete({ action, item, label = "Delete" }: { action: () => Promise<void>; item: string; label?: "Delete" | "Remove" }) {
  const what = <span className="sr-only"> {item}</span>;
  return (
    <form action={action} style={{ display: "inline-flex", gap: "8px", alignItems: "center" }}>
      <label className="small" style={{ display: "flex", gap: "6px", alignItems: "center" }}>
        <input type="checkbox" required style={{ width: "auto" }} />
        <span>Sure?{what}</span>
      </label>
      <Button type="submit" ghost sm>{label}{what}</Button>
    </form>
  );
}
