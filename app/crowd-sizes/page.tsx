import type { Metadata } from "next";
import { formatCount } from "@/lib/crowd";
import { factsFor, placeLine } from "@/lib/facts";
import { MILESTONES, pageMeta, schema } from "@/lib/seo";
import { AUTHOR, FOLLOW_URL } from "@/lib/site";

const TITLE = "Crowd size chart: what 100 to 100 million people look like";
const PATH = "/crowd-sizes";

export const metadata: Metadata = pageMeta({
  path: PATH,
  canonical: PATH,
  title: TITLE,
  description: "How much space 100, 1,000, 10,000 or a million people take up, how long they queue, and which venue they fill. Open any size as a 3D crowd.",
  image: "/og?n=10000&as=people",
});

export default function CrowdSizes() {
  return (
    <main className="sheet">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema({ path: PATH, title: TITLE, image: "/og?n=10000&as=people" }) }} />
      <header>
        <a className="wordmark" href="/">gometric</a>
        <a className="follow" href={FOLLOW_URL}>Follow @{AUTHOR}</a>
      </header>
      <article>
        <h1>What crowd sizes look like</h1>
        <p>
          How big is a crowd of 1,000 people, or 100,000? Pick a number to see that many people standing in front of you in 3D, at real size.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">People</th>
                <th scope="col">Space they take up</th>
                <th scope="col">Length of the queue</th>
                <th scope="col">What they&rsquo;d fill</th>
              </tr>
            </thead>
            <tbody>
              {MILESTONES.map((n) => {
                const [floor, queue] = factsFor(n);
                return (
                  <tr key={n}>
                    <th scope="row"><a href={`/${n}`}>{formatCount(n)}</a></th>
                    <td>{floor.value}</td>
                    <td>{queue.value}</td>
                    <td>{placeLine(n).split(". ")[0].replace(/\.$/, "")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <h2>How to work out the size of a crowd</h2>
        <p>
          Multiply the floor area by how tightly people are standing. This page allows half a square metre each, or two people per square metre,
          which is a comfortable gig. A loose crowd is nearer one per square metre. Four or more is shoulder to shoulder, where it gets hard to move.
        </p>
        <p>
          So 10,000 people at a comfortable gig need about 5,000 m², a bit less than a football pitch. In a queue, allow half a metre per person.
        </p>
        <a className="big-follow" href="/">See your own number</a>
      </article>
    </main>
  );
}
