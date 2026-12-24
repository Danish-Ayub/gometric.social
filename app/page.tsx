import type { Metadata } from "next";
import { Stage } from "@/components/Stage";
import { DEFAULT_MESSAGE } from "@/lib/count";
import { HOME_DESCRIPTION, HOME_TITLE, pageMeta, schema } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ path: "/", canonical: "/", title: HOME_TITLE, description: HOME_DESCRIPTION, image: "/og" });

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema() }} />
      <Stage count={1_000} by={null} unit="followers" say={DEFAULT_MESSAGE} lights="ember" title="Your followers, as a drone show" />
    </>
  );
}
