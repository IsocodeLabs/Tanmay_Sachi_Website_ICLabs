"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = readonly [href: string, label: string, adminOnly?: boolean];

// Subscribers, donations, receipts, users and settings are administrator-only (TDD §7.5); the database also refuses editors.
const GROUPS: ReadonlyArray<readonly [string, ReadonlyArray<Item>]> = [
  ["Overview", [["/admin", "Dashboard"], ["/admin/analytics", "Analytics"]]],
  ["Content", [["/admin/pages", "Site pages"], ["/admin/pillars", "Pillars"], ["/admin/projects", "Projects"], ["/admin/articles", "Articles"], ["/admin/schemes", "Schemes"], ["/admin/sources", "Scheme sources"], ["/admin/curated", "Questions"], ["/admin/media", "Media"], ["/admin/seo", "Search and sharing"], ["/admin/links", "Broken links"], ["/admin/ranks", "Keyword ranks"]]],
  ["Organisation", [["/admin/organisation", "Organisation record"], ["/admin/documents", "Documents"], ["/admin/metrics", "Metrics"], ["/admin/claims", "Unproven claims"], ["/admin/content", "All content (read-only)"]]],
  ["Inbox", [["/admin/enquiries", "Enquiries"], ["/admin/subscribers", "Subscribers", true], ["/admin/donations", "Donations", true], ["/admin/receipts", "Receipts", true]]],
  ["Administration", [["/admin/redirects", "Redirects", true], ["/admin/users", "Users", true], ["/admin/message-templates", "Message templates", true], ["/admin/settings", "Settings", true]]],
];

const isCurrent = (path: string, href: string) => (href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));

export function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname()!; // null only under pages/, which has no admin
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="adm-menu btn ghost sm" aria-expanded={open} aria-controls="adm-nav" onClick={() => setOpen(!open)}>
        Menu
      </button>
      <nav id="adm-nav" aria-label="Admin" className={open ? "adm-nav open" : "adm-nav"}>
        {GROUPS.map(([title, items]) => {
          const shown = items.filter(([, , adminOnly]) => isAdmin || !adminOnly);
          if (!shown.length) return null;
          return (
            <div key={title} className="adm-group">
              <div className="adm-group-title">{title}</div>
              {shown.map(([href, label]) => (
                <Link key={href} href={href} aria-current={isCurrent(path, href) ? "page" : undefined} onClick={() => setOpen(false)}>
                  {label}
                </Link>
              ))}
            </div>
          );
        })}
      </nav>
    </>
  );
}

/** "← Projects" above every page below a section (edit, new, review), so there is always a way back. */
export function AdminBack() {
  const path = usePathname()!; // null only under pages/, which has no admin
  const parts = path.split("/").filter(Boolean); // ["admin", section, ...]
  if (parts.length < 3) return null;
  const href = `/admin/${parts[1]}`;
  const label = GROUPS.flatMap(([, items]) => items).find(([h]) => h === href)?.[1] ?? "Back";
  return (
    <Link href={href} className="adm-back small">
      ← {label}
    </Link>
  );
}
