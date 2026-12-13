import { getProjectBySlug, type Locale } from "@/lib/content";
import { shareImage } from "@/lib/share-image";

export const alt = "Tanmaysaachi Mahila Empower Foundation";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Drawn on first request, then kept and refreshed with the project's own cache tag.
export const generateStaticParams = () => [];

export default async function Image({ params: { locale, slug } }: { params: { locale: string; slug: string } }) {
  return shareImage("project", (await getProjectBySlug(slug, locale as Locale))?.title);
}
