"use client";

import { startTransition, useActionState, useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { submitDonationIntent } from "@/app/[locale]/(public)/give/actions";
import { AmountPicker, type GivingTier } from "@/components/give/amount-picker";
import { Button, TextLink } from "@/components/ui/primitives";
import { ToggleGroup } from "@/components/ui/toggle-group";
import type { DonationState } from "@/lib/forms/donation";
import { formatPaise, rupeesToPaise } from "@/lib/format/money";
import { DESIGNATIONS, FREQUENCIES, HONEYPOT_FIELD, PAN_COLLECTION_ENABLED } from "@/lib/forms/client";
import { useAnswerFocus } from "@/components/ui/use-answer-focus";
import { WaitedField } from "@/components/ui/waited-field";

type Checkout = Extract<DonationState, { status: "checkout" }>;

// Razorpay Standard Checkout: its script is loaded only once a gift is ready to pay.
// Success goes to the thanks page, which reads the real status from the database.
function openCheckout(c: Checkout, locale: string) {
  const open = () => {
    const Razorpay = (window as unknown as { Razorpay: new (options: object) => { open(): void } }).Razorpay;
    new Razorpay({
      key: c.keyId,
      ...("orderId" in c ? { order_id: c.orderId } : { subscription_id: c.subscriptionId }),
      name: "Tanmaysaachi Mahila Empower Foundation",
      notes: { intent_id: c.intentId },
      handler: () => window.location.assign(`/${locale}/donate/thanks?intent=${c.intentId}`),
    }).open();
  };
  if ("Razorpay" in window) return open();
  const script = document.createElement("script");
  script.src = "https://checkout.razorpay.com/v1/checkout.js";
  script.onload = open;
  document.body.appendChild(script);
}

/*
 * The Give form (`#p-give`, left column), markup unchanged from the Approved
 * Design, now saved as a donation intent through a server action. Works without
 * JavaScript: the choices travel in hidden inputs holding the mockup's defaults.
 */
// Published tiers from the page; with none, the picker keeps its mockup tiers, or asks for an amount when the gift is for a project.
export function GiveForm({ tiers = [], project }: { tiers?: GivingTier[]; project?: { slug: string; title: string } }) {
  const locale = useLocale();
  const t = useTranslations("Give");
  const [state, action, pending] = useActionState<DonationState, FormData>(submitDonationIntent, { status: "idle" });
  const answer = useAnswerFocus(state);
  const [amount, setAmount] = useState("");
  const monthly = rupeesToPaise(amount);
  useEffect(() => {
    if (state.status === "checkout") openCheckout(state, locale);
  }, [state, locale]);

  // Send without React's automatic form reset, so a failed send keeps what was typed.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }
  const invalid = state.status === "invalid" ? state.fields : [];
  const bad = (field: (typeof invalid)[number]) => (invalid.includes(field) ? { "aria-invalid": true, "aria-describedby": "give-error" } : {});
  const values = state.status === "invalid" || state.status === "error" || state.status === "limited" ? (state.values ?? {}) : {};
  const pressed = (options: readonly (readonly [string, string])[], value: string | undefined) =>
    Math.max(0, options.findIndex(([v]) => v === value));

  if (state.status === "checkout") {
    return (
      <div ref={answer} role="status" tabIndex={-1}>
        <h2 className="h-sm">Complete your gift in the Razorpay window.</h2>
        <p className="small" style={{ marginTop: "10px" }}>
          Nothing is charged until you confirm there. Closed it by mistake?
        </p>
        <Button style={{ marginTop: "16px" }} onClick={() => openCheckout(state, locale)}>
          Open the payment window again
        </Button>
      </div>
    );
  }

  // Reached only while no payment page is configured; otherwise the action redirects there.
  if (state.status === "saved") {
    return (
      <div ref={answer} role="status" tabIndex={-1}>
        <h2 className="h-sm">{t("savedTitle")}</h2>
        <p className="small" style={{ marginTop: "10px" }}>
          {t("savedBody")}
        </p>
      </div>
    );
  }

  return (
    <form ref={answer} action={action} onSubmit={send} noValidate>
      <input type="hidden" name="locale" value={locale} />
      <WaitedField />
      <input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
      <h2 className="h-sm">
        Where should it go?
      </h2>
      {project ? (
        <>
          <p className="body" style={{ marginTop: "12px" }}>{t.rich("forProject", { title: project.title, b: (text) => <b>{text}</b> })}</p>
          <p className="small" style={{ marginTop: "6px" }}><TextLink href="/give">{t("elsewhere")}</TextLink></p>
          <input type="hidden" name="designation" value="specific_project" />
          <input type="hidden" name="project" value={project.slug} />
        </>
      ) : (
        <ToggleGroup
          className="askrow"
          style={{ marginTop: "12px" }}
          label="Where should it go?"
          items={DESIGNATIONS.map(([, label]) => label)}
          name="designation"
          values={DESIGNATIONS.map(([value]) => value)}
          defaultPressed={pressed(DESIGNATIONS, values.designation)}
        />
      )}
      <h2 className="h-sm" style={{ marginTop: "26px" }}>
        How much?
      </h2>
      <AmountPicker {...(tiers.length || project ? { tiers: [...tiers, { label: "Other", funds: "an amount you choose" }], defaultIndex: 0 } : {})} defaultAmount={values.amount} invalid={invalid.includes("amount")} onAmount={setAmount} />
      <h2 className="h-sm" style={{ marginTop: "26px" }}>
        How often?
      </h2>
      <ToggleGroup
        className="askrow"
        style={{ marginTop: "12px" }}
        label="How often?"
        items={FREQUENCIES.map(([, label]) => label)}
        name="frequency"
        values={FREQUENCIES.map(([value]) => value)}
        defaultPressed={pressed(FREQUENCIES, values.frequency)}
      />
      <p className="small" style={{ marginTop: "10px" }}>
        {monthly ? `${formatPaise(monthly)} a month is ${formatPaise(monthly * 12)} over a year. ` : ""}Monthly giving runs on UPI Autopay and you can stop it at any time.
      </p>
      <h2 className="h-sm" style={{ marginTop: "26px" }}>
        Your details
      </h2>
      <div style={{ marginTop: "12px", maxWidth: "520px" }}>
        <div className="field">
          <label htmlFor="dn">
            Full name
          </label>
          <input id="dn" name="name" defaultValue={values.name} autoComplete="name" placeholder="As it should appear on the receipt" required {...bad("name")} />
        </div>
        <div className="field">
          <label htmlFor="de">
            Email
          </label>
          <input id="de" name="email" defaultValue={values.email} type="email" autoComplete="email" placeholder="For your receipt" required {...bad("email")} />
        </div>
        {PAN_COLLECTION_ENABLED && (
          <div className="field">
            <label htmlFor="dp">
              PAN
            </label>
            <input id="dp" placeholder="ABCDE1234F" />
            <div className="hint">
              Required to issue your tax certificate under Form 10BE. Stored encrypted, never shared.
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="da">
            Address
          </label>
          <input id="da" name="address" defaultValue={values.address} autoComplete="street-address" placeholder="For your receipt" required {...bad("address")} />
        </div>
        <label className="small" style={{ display: "flex", gap: "9px", alignItems: "flex-start", marginBottom: "16px" }}>
          <input type="checkbox" name="marketing" defaultChecked={values.marketing === "on"} style={{ width: "auto", marginTop: "4px" }} />
          {" "}
          <span>
            Send me one email a month about the work. Unticked by default, and you can withdraw at any time.
          </span>
        </label>
        {(state.status === "invalid" || state.status === "error" || state.status === "limited") && (
          <p className="small" role="alert" id="give-error" style={{ marginBottom: "16px", color: "var(--coral-ink)" }}>
            {state.status === "invalid" ? invalid.map((f) => t(`invalid.${f}`)).join(" ") : t(state.status)}
          </p>
        )}
        {" "}
        <Button full type="submit" disabled={pending}>
          Continue to payment
        </Button>
        <p className="small" style={{ marginTop: "10px" }}>
          UPI, cards and netbanking. Four screens, no account needed.
        </p>
      </div>
    </form>
  );
}
