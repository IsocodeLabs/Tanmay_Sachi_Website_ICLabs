const parts = (text: string) => text.split(/\n|(?<=[.;।])\s+|(?=\[https?:)/).map((p) => p.trim()).filter(Boolean);

/** The sentences and links that are only in one of two versions of a source's text, so a reviewer need not compare pages of it. */
export function textChanges(before: string, now: string) {
  const [was, is] = [parts(before), parts(now)];
  return { added: is.filter((p) => !was.includes(p)), removed: was.filter((p) => !is.includes(p)) };
}
