import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Stage } from "@/components/Stage";
import { DEFAULT_MESSAGE, MAX_MESSAGE, formatCount, parseCount, parseHandle, sharePath, toUnit, unitLabel } from "@/lib/count";
import { LIGHTS, type LightName } from "@/lib/palette";
import { recordLine } from "@/lib/records";
import { MILESTONES, countTitle, pageMeta, schema } from "@/lib/seo";

type Props = {
  params: Promise<{ count: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function read({ params, searchParams }: Props) {
  const raw = decodeURIComponent((await params).count);
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const lights = one(q.lights) ?? "";
  return {
    raw, n: parseCount(raw), by: parseHandle(one(q.by)), unit: toUnit(one(q.as)),
    say: (one(q.say) ?? DEFAULT_MESSAGE).slice(0, MAX_MESSAGE),
    lights: (Object.hasOwn(LIGHTS, lights) ? lights : "ember") as LightName,
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { n, by, unit, say, lights } = await read(props);
  if (n === null) return {};
  const image = new URLSearchParams({ n: String(n), ...(by && { by }), ...(unit !== "followers" && { as: unit }), ...(lights !== "ember" && { lights }) });
  return pageMeta({
    path: sharePath(n, { by, unit, say, lights }),
    canonical: MILESTONES.includes(n) ? `/${n}` : "/",
    title: countTitle(n, by, unit),
    description: `${formatCount(n)} ${unitLabel(unit, n)} as drones in the night sky, spelling out ${by ? `@${by}` : "a name"} in light. ${recordLine(n)} Make your own, free.`,
    image: `/og?${image}`,
  });
}

export default async function CountPage(props: Props) {
  const { raw, n, by, unit, say, lights } = await read(props);
  if (n === null) notFound();
  if (raw !== String(n)) permanentRedirect(sharePath(n, { by, unit, say, lights })); // /12.5k → /12500
  return (
    <>
      {MILESTONES.includes(n) && !by && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema({ path: `/${n}`, title: countTitle(n, null, "followers"), image: `/og?n=${n}` }) }} />
      )}
      <Stage count={n} by={by} unit={unit} say={say} lights={lights} title={countTitle(n, by, unit)} />
    </>
  );
}
