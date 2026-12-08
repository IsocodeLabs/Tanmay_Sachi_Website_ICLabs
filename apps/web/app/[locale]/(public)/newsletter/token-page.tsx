import type { ReactNode } from "react";
import { Button } from "@/components/ui/primitives";

/** The shell shared by the confirm, unsubscribe and preferences pages: a heading, a message, and one button form. */
export function TokenPage(props: {
  title: string;
  children: ReactNode;
  form?: { action: (form: FormData) => Promise<void>; locale: string; token: string; label: string };
}) {
  return (
    <section>
      <div className="wrap" style={{ maxWidth: "560px" }}>
        <h1 className="h-xl">{props.title}</h1>
        <div className="lede" style={{ marginTop: "16px" }}>
          {props.children}
        </div>
        {props.form && (
          <form action={props.form.action} style={{ marginTop: "24px" }}>
            <input type="hidden" name="locale" value={props.form.locale} />
            <input type="hidden" name="token" value={props.form.token} />
            <Button type="submit">{props.form.label}</Button>
          </form>
        )}
      </div>
    </section>
  );
}
