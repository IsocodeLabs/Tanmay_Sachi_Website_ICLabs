import type { ReactNode } from "react";
import { Button } from "@/components/ui/primitives";
import { Result } from "@/components/ui/result";
import type { List } from "@/lib/forms/newsletter";

/** The shell shared by the confirm and unsubscribe pages: a heading, a message, and one button form. */
export function TokenPage(props: {
  title: string;
  children: ReactNode;
  /** The page answers a press of the button. */
  result?: boolean;
  form?: { action: (form: FormData) => Promise<void>; locale: string; token: string; list: List; label: string };
}) {
  return (
    <section>
      <div className="wrap" style={{ maxWidth: "560px" }}>
        {props.result ? <Result as="h1" className="h-xl">{props.title}</Result> : <h1 className="h-xl">{props.title}</h1>}
        <div className="lede" style={{ marginTop: "16px" }}>
          {props.children}
        </div>
        {props.form && (
          <form action={props.form.action} style={{ marginTop: "24px" }}>
            <input type="hidden" name="locale" value={props.form.locale} />
            <input type="hidden" name="token" value={props.form.token} />
            <input type="hidden" name="list" value={props.form.list} />
            <Button type="submit">{props.form.label}</Button>
          </form>
        )}
      </div>
    </section>
  );
}
