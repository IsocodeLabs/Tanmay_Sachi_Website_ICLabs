import { routing } from "@/i18n/routing";
import { shareImage } from "@/lib/share-image";

export const alt = "Tanmaysaachi Mahila Empower Foundation";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));

/** The site's share image, for every page without its own. */
export default function Image() {
  return shareImage();
}
