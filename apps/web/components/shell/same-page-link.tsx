"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { Link, usePathname } from "@/i18n/navigation";

type Props = Omit<ComponentProps<typeof Link>, "href">;

function WithQuery(props: Props) {
  const pathname = usePathname();
  const query = useSearchParams()!.toString(); // null only under pages/, which does not use this
  return <Link {...props} href={query ? `${pathname}?${query}` : pathname} />;
}

function WithoutQuery(props: Props) {
  return <Link {...props} href={usePathname()} />;
}

/** This page in another language, keeping what follows "?": a search, or the token from an emailed link. Prerendered pages only know it in the browser. */
export function SamePageLink(props: Props) {
  return (
    <Suspense fallback={<WithoutQuery {...props} />}>
      <WithQuery {...props} />
    </Suspense>
  );
}
