"use client";

import { useEffect, useRef, type ComponentPropsWithoutRef } from "react";

/** The answer to a form that reloaded the page: the focus goes to it, so it is read out. */
export function Result({ as, ...rest }: ComponentPropsWithoutRef<"p"> & { as?: "h1" }) {
  const Tag = as ?? "p";
  const ref = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <Tag ref={ref} tabIndex={-1} {...rest} />;
}
