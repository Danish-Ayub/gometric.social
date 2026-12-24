import type { MetadataRoute } from "next";
import { MILESTONES } from "@/lib/seo";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, images: [`${SITE}/og`] },
    { url: `${SITE}/crowd-sizes` },
    ...MILESTONES.map((n) => ({ url: `${SITE}/${n}`, images: [`${SITE}/og?n=${n}`] })),
  ];
}
