import { SLOTS } from "./slots";

/** One row of media_usages (0036): a place that shows a picture, or a record that points at it. */
export type Usage = { entity_type: string; entity_id: string | null; slot: string };

const PLACE: Record<string, string> = {
  gallery: "Gallery page",
  pillar: "Pillar",
  project: "Project",
  article: "Article",
  team_member: "Team member",
  document: "Document",
  credential: "Certificate",
  share_image: "Share image of",
  receipt_signature: "Signature on receipts",
  issued_receipt: "Receipts already issued",
};

/** "Home: hero", "Pillar: skills", "Share image of: /en/about". */
export function usageText({ entity_type, slot }: Usage): string {
  if (entity_type === "slot") return SLOTS.find(([key]) => key === slot)?.[1] ?? `${slot} (no page shows this slot)`;
  return [PLACE[entity_type] ?? entity_type, slot].filter(Boolean).join(": ");
}
