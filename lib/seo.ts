import type { Metadata } from "next";
import { formatCount, unitLabel, type Unit } from "./count.ts";
import { AUTHOR, AUTHOR_URL, REPO_URL, SITE } from "./site.ts";

/** Counts people actually celebrate (and search for). Only these are indexed; every other count points home. */
export const MILESTONE_NOTES: Record<number, string> = {
  100: "The first record-breaking drone show, Intel's in 2015, flew exactly this many.",
  200: "Enough to spell your name in one clean line of light.",
  500: "Intel broke its own record with this many over Krailling, Germany, in 2016.",
  1_000: "Kevin Kelly argued that 1,000 true fans are enough to make a living from what you create. Here they all are.",
  2_000: "More lights than the opening ceremony of the Tokyo Olympics, which flew 1,824.",
  5_000: "Enough for a portrait. At this size a profile photo starts to look like its owner.",
  10_000: "The world record in 2024 was 10,197 drones over Shenzhen. This is 197 short of it.",
  20_000: "Every follower still gets a light of their own. Past this, lights are shared.",
  50_000: "More than any drone show ever flown. The record is 33,615.",
  100_000: "About three times the biggest drone show in history.",
  250_000: "About the crowd Martin Luther King Jr. spoke to at the March on Washington in 1963.",
  500_000: "More people than went to Woodstock, which drew over 400,000 in 1969.",
  1_000_000: "Launch one drone for each of them, one every second, and you'd be at it for eleven and a half days.",
  5_000_000: "Nearly everyone in New Zealand, all looking up.",
  10_000_000: "More people than live in Greater London.",
  100_000_000: "About one in every 83 people alive.",
};
export const MILESTONES = Object.keys(MILESTONE_NOTES).map(Number);

export const HOME_TITLE = "Follower drone show: turn your follower count into a light show";
export const HOME_DESCRIPTION =
  "Every follower becomes a drone in the night sky. Watch them spell your number, your handle and your profile photo, then save the milestone video. Free, no sign-up.";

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
  return by ? `@${by}'s ${formatCount(n)} ${unitLabel(unit, n)}, as a drone show` : `${formatCount(n)} ${unitLabel(unit, n)}, as a drone show`;
}

const ID = { site: `${SITE}/#site`, app: `${SITE}/#app`, author: `${SITE}/#author` };

/** Structured data. The home page describes the app; other pages say where they sit under it. */
export function schema(page?: { path: string; title: string; image: string }) {
  const author = { "@type": "Person", "@id": ID.author, name: `@${AUTHOR}`, url: AUTHOR_URL, sameAs: [AUTHOR_URL, REPO_URL] };
  const site = { "@type": "WebSite", "@id": ID.site, name: "gometric", alternateName: "gometric.social", url: `${SITE}/`, inLanguage: "en", publisher: { "@id": ID.author } };
  const app = {
    "@type": "WebApplication",
    "@id": ID.app,
    name: "gometric",
    alternateName: "Follower drone show",
    url: `${SITE}/`,
    description: HOME_DESCRIPTION,
    image: `${SITE}/og`,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires WebGL 2",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: ["One light per follower, up to 20,000 lights", "Draws your number, handle, message and profile photo", "Milestone video and image export", "Shareable link with its own preview card"],
    author: { "@id": ID.author },
  };
  const here = page && [
    { "@type": "WebPage", "@id": `${SITE}${page.path}`, url: `${SITE}${page.path}`, name: page.title, isPartOf: { "@id": ID.site }, about: { "@id": ID.app }, primaryImageOfPage: { "@type": "ImageObject", url: `${SITE}${page.image}`, width: 1200, height: 630 } },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "gometric", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: page.title },
      ],
    },
  ];
  return JSON.stringify({ "@context": "https://schema.org", "@graph": [site, author, app, ...(here ?? [])] }).replace(/</g, "\\u003c");
}
