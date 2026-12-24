import type { Metadata } from "next";
import { formatCount, unitLabel, type Unit } from "./crowd.ts";
import { AUTHOR, AUTHOR_URL, REPO_URL, SITE } from "./site.ts";

/** Counts people actually celebrate (and search for). Only these are indexed; every other count points home. */
export const MILESTONE_NOTES: Record<number, string> = {
  100: "A bit more than one full London double-decker. Few enough that you could learn every name.",
  200: "More people than come to most weddings, and all of them came to hear from you.",
  500: "A full school assembly. Try to picture speaking to it without a microphone.",
  1_000: "Kevin Kelly argued that 1,000 true fans are enough to make a living from what you create. This is how many people that is.",
  2_000: "A big theatre, close to sold out. The London Palladium seats about 2,300.",
  5_000: "Nearly a full Royal Albert Hall. If they each clapped once, one after another, it would take well over an hour.",
  10_000: "A small arena. Meeting them all for three seconds each is a full working day with no lunch.",
  20_000: "A sold-out concert at Madison Square Garden, with a few hundred people left outside.",
  50_000: "About as many people as run the New York City Marathon, all on the start line at once.",
  100_000: "Wembley Stadium holds 90,000. The other 10,000 are still outside looking for tickets.",
  250_000: "About the crowd Martin Luther King Jr. spoke to at the March on Washington in 1963.",
  500_000: "More people than went to Woodstock, which drew over 400,000 in 1969.",
  1_000_000: "Standing together they cover about 70 football pitches. Greeting each one for three seconds takes 35 days without sleep.",
  5_000_000: "Nearly everyone in New Zealand, standing in one place.",
  10_000_000: "More people than live in Greater London.",
  100_000_000: "About one in every 83 people alive.",
};
export const MILESTONES = Object.keys(MILESTONE_NOTES).map(Number);

export const HOME_TITLE = "Follower count visualizer: see your followers as a real crowd";
export const HOME_DESCRIPTION =
  "What do your followers look like in real life? Type any number and that many people show up in 3D, at true scale. Free, no sign-up, with a video to share.";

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

const ID = { site: `${SITE}/#site`, app: `${SITE}/#app`, author: `${SITE}/#author` };

/** Structured data. The home page describes the app; other pages say where they sit under it. */
export function schema(page?: { path: string; title: string; image: string }) {
  const author = { "@type": "Person", "@id": ID.author, name: `@${AUTHOR}`, url: AUTHOR_URL, sameAs: [AUTHOR_URL, REPO_URL] };
  const site = { "@type": "WebSite", "@id": ID.site, name: "gometric", alternateName: "gometric.social", url: `${SITE}/`, inLanguage: "en", publisher: { "@id": ID.author } };
  const app = {
    "@type": "WebApplication",
    "@id": ID.app,
    name: "gometric",
    alternateName: "Follower count visualizer",
    url: `${SITE}/`,
    description: HOME_DESCRIPTION,
    image: `${SITE}/og`,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires WebGL 2",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: ["3D crowd at true scale for any number up to 8.3 billion", "MP4 video and PNG image export", "Shareable link with its own preview card"],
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
