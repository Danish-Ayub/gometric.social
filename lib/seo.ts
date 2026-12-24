import type { Metadata } from "next";
import { formatCount, unitLabel, type Unit } from "./crowd.ts";
import { AUTHOR, SITE } from "./site.ts";

/** Counts people actually celebrate (and search for). Only these are indexed; every other count points home. */
export const MILESTONES = [100, 500, 1_000, 5_000, 10_000, 50_000, 100_000, 500_000, 1_000_000, 10_000_000];

export const HOME_TITLE = "How big is your following, really? See it as a real crowd";
export const HOME_DESCRIPTION =
  "Type your follower count and that many people show up in front of you, in 3D and at true metric scale. Free, no sign-up. Save the video for your next milestone post.";

export function pageMeta(opts: { path: string; title: string; description: string; image: string; canonical: string }): Metadata {
  const image = { url: opts.image, width: 1200, height: 630, alt: opts.title };
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: opts.canonical },
    openGraph: { type: "website", siteName: "gometric", url: opts.path, title: opts.title, description: opts.description, images: [image] },
    twitter: { card: "summary_large_image", creator: `@${AUTHOR}`, title: opts.title, description: opts.description, images: [image] },
  };
}

export function countTitle(n: number, by: string | null, unit: Unit): string {
  return by
    ? `@${by}'s ${formatCount(n)} ${unitLabel(unit, n)}, as a real crowd`
    : `What ${formatCount(n)} ${unitLabel(unit, n)} really ${n === 1 ? "looks" : "look"} like`;
}

export const APP_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "gometric",
  url: SITE,
  description: HOME_DESCRIPTION,
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires WebGL",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: { "@type": "Person", name: `@${AUTHOR}`, url: `https://x.com/${AUTHOR}` },
};
