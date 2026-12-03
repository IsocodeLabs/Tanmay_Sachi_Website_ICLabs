import type { MetadataRoute } from "next";
import { robotsFor, siteUrl } from "@/lib/seo";

// Read ROBOTS_MODE per request, not at build time: one image serves every environment.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return robotsFor(process.env.ROBOTS_MODE, siteUrl());
}
