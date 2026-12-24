import type { Metadata } from "next";
import { Experience } from "@/components/Experience";
import { HOME_DESCRIPTION, HOME_TITLE, pageMeta, schema } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  path: "/",
  canonical: "/",
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  image: "/og",
});

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema() }} />
      <Experience count={1_000} by={null} unit="followers" title="How big is your following, really?" />
    </>
  );
}
