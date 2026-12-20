import { ContactEntry } from "@/components/contact/contact-entry";
import { TextLink } from "@/components/ui/primitives";
import { getOrganisation, type Locale } from "@/lib/content";

// content-gap: our wording, for the Foundation to approve before launch. The facts are those of the
// 20 December 2026 checks: change them only with a new check, and drop a gap once it is closed.
export const ACCESSIBILITY_TEXT = `We want everyone to be able to use this site, including people who use a screen reader, a keyboard or larger text. Our aim is to meet level AA of the Web Content Accessibility Guidelines (WCAG) 2.1. We do not claim to meet it yet: the gaps we know of are listed below.

## What we have checked

We last checked the site on 20 December 2026. We looked at:

- the public pages, with an automated accessibility checker (axe)
- using the site with only a keyboard
- zooming in and enlarging the text
- the device setting that reduces motion

Automated checks find only some of the problems a person may meet.

## Gaps we know about

- The outlines of form fields are fainter than the 3 to 1 contrast the guidelines ask for.
- Some pages hold sample text until the site is launched.
- We have not yet tested the site with a real screen reader or on real phones.
- Some PDF documents may lack tags for their sub-headings, which makes them harder to move around with a screen reader.`;

/** How to report a problem. The contact comes from the organisation record, so it stays right when staff replace the text above. */
export async function ReportProblem({ locale }: { locale: Locale }) {
  const org = await getOrganisation(locale);
  const contact = org?.contacts.find((c) => /grievance/i.test(c.role)) ?? org?.contacts[0];
  return (
    <>
      <h2 className="h-md" style={{ margin: "38px 0 12px" }}>Report a problem</h2>
      <p>
        If something on this site is hard to use, tell us through the <TextLink href="/contact">contact page</TextLink>. It helps to say which page you were on, what you were trying to do, and which device or assistive technology you use.
      </p>
      {(contact || org?.registered_address) && (
        <>
          <p>You can also reach us directly:</p>
          <dl className="small">
            {contact && <ContactEntry contact={contact} />}
            {org?.registered_address && (
              <div>
                <dt style={{ color: "var(--ink50)" }}>Registered office</dt>
                <dd>{org.registered_address}</dd>
              </div>
            )}
          </dl>
        </>
      )}
    </>
  );
}
