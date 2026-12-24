import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Experience } from "@/components/Experience";
import { formatCount, parseCount, parseHandle, sharePath, toUnit, unitLabel } from "@/lib/crowd";
import { factsFor, placeLine } from "@/lib/facts";
import { MILESTONES, countTitle, pageMeta, schema } from "@/lib/seo";

type Props = {
  params: Promise<{ count: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function read({ params, searchParams }: Props) {
  const raw = decodeURIComponent((await params).count);
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { raw, n: parseCount(raw), by: parseHandle(one(q.by)), unit: toUnit(one(q.as)) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { n, by, unit } = await read(props);
  if (n === null) return {};
  const [floor, queue] = factsFor(n);
  const image = new URLSearchParams({ n: String(n), ...(by && { by }), ...(unit !== "followers" && { as: unit }) });
  return pageMeta({
    path: sharePath(n, by, unit),
    canonical: MILESTONES.includes(n) ? `/${n}` : "/",
    title: countTitle(n, by, unit),
    description: `What do ${formatCount(n)} people look like? Together they cover ${floor.value} and make a queue of ${queue.value}. ${placeLine(n)} See them in 3D, then try your own number.`,
    image: `/og?${image}`,
  });
}

export default async function CountPage(props: Props) {
  const { raw, n, by, unit } = await read(props);
  if (n === null) notFound();
  if (raw !== String(n)) permanentRedirect(sharePath(n, by, unit)); // /12.5k → /12500
  return (
    <>
      {MILESTONES.includes(n) && !by && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema({ path: `/${n}`, title: countTitle(n, null, "followers"), image: `/og?n=${n}` }) }} />
      )}
      <Experience count={n} by={by} unit={unit} title={countTitle(n, by, unit)} />
    </>
  );
}
