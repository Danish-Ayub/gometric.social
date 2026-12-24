import type { MetadataRoute } from "next";
import { MILESTONES } from "@/lib/seo";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE}/`, priority: 1 }, ...MILESTONES.map((n) => ({ url: `${SITE}/${n}`, priority: 0.7 }))];
}
