import type { Metadata } from "next";
import { Records } from "@/components/Records";
import { formatCount } from "@/lib/count";
import { MILESTONES, MILESTONE_NOTES, pageMeta, schema } from "@/lib/seo";
import { AUTHOR, FOLLOW_URL } from "@/lib/site";

const TITLE = "The biggest drone shows, by number of drones";
const PATH = "/drone-shows";

export const metadata: Metadata = pageMeta({
  path: PATH,
  canonical: PATH,
  title: TITLE,
  description: "From 100 drones in 2015 to 33,615 in 2026: the record drone shows side by side, and what each number of drones can draw in the sky.",
  image: "/og?n=33615&as=drones",
});

export default function DroneShows() {
  return (
    <main className="sheet">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema({ path: PATH, title: TITLE, image: "/og?n=33615&as=drones" }) }} />
      <header>
        <a className="wordmark" href="/">gometric</a>
        <nav><a className="follow" href={FOLLOW_URL}>Follow @{AUTHOR}</a></nav>
      </header>
      <article>
        <h1>The biggest drone shows</h1>
        <p>
          In 2015 Intel flew 100 drones at once and it was a world record. In May 2026 a show in Dujiangyan, China, flew 33,615. Each drone is one
          point of light, so more drones means finer pictures.
        </p>
        <Records />
        <h2>What a number of drones looks like</h2>
        <p>Open any of these to see that many lights take off and draw.</p>
        <dl>
          {MILESTONES.map((n) => (
            <div key={n}>
              <dt><a href={`/${n}`}>{formatCount(n)}</a></dt>
              <dd>{MILESTONE_NOTES[n]}</dd>
            </div>
          ))}
        </dl>
        <a className="big-follow" href="/">Fly your own number</a>
      </article>
    </main>
  );
}
