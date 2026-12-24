import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Experience } from "@/components/Experience";
import { formatCount, parseCount, parseHandle, sharePath, toUnit, unitLabel } from "@/lib/crowd";
import { factsFor, placeLine } from "@/lib/facts";
import { MILESTONES, countTitle, pageMeta } from "@/lib/seo";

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
    description: `${formatCount(n)} ${unitLabel(unit, n)} standing together cover ${floor.value} and make a ${queue.value} queue. ${placeLine(n)} Type your own number and see your crowd in 3D.`,
    image: `/og?${image}`,
  });
}

export default async function CountPage(props: Props) {
  const { raw, n, by, unit } = await read(props);
  if (n === null) notFound();
  if (raw !== String(n)) permanentRedirect(sharePath(n, by, unit)); // /12.5k → /12500
  return <Experience count={n} by={by} unit={unit} title={countTitle(n, by, unit)} />;
}
