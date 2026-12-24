"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import {
  DEFAULT_MESSAGE, MAX_MESSAGE, UNITS, formatCount, parseCount, parseHandle, sharePath, unitLabel, type Unit,
} from "@/lib/count";
import { SHAPES, lightsFor, pictureFormation, shapeFormation, textFormation, type Box, type Picture, type Shape } from "@/lib/formation";
import { spellable } from "@/lib/glyphs";
import { LIGHTS, type LightName } from "@/lib/palette";
import { recordLine } from "@/lib/records";
import { MILESTONES, MILESTONE_NOTES, countTitle } from "@/lib/seo";
import type { Show } from "@/lib/show";
import { AUTHOR, FOLLOW_URL, REPO_URL, SITE } from "@/lib/site";
import { Icon } from "./icons";
import { Missing } from "./Missing";
import { Records } from "./Records";
import { Sample } from "./Sample";

export interface StageProps { count: number; by: string | null; unit: Unit; say: string; lights: LightName; title: string }
interface Plan { count: number; by: string | null; say: string }
type Act = { id: "count" | "handle" | "photo" | "message" | "shape"; label: string };

export function Stage({ count, by, unit: unit0, say, lights: lights0, title }: StageProps) {
  const [plan, setPlan] = useState<Plan>({ count, by, say });
  const [number, setNumber] = useState(formatCount(count));
  const [handle, setHandle] = useState(by ? `@${by}` : "");
  const [message, setMessage] = useState(say);
  const [unit, setUnit] = useState<Unit>(unit0);
  const [lights, setLights] = useState<LightName>(lights0);
  const [shape, setShape] = useState<Shape>("heart");
  const [photo, setPhoto] = useState<{ picture: Picture; of: string } | null>(null);
  const [act, setAct] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bad, setBad] = useState(false);
  const [filming, setFilming] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; follow: boolean } | null>(null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const bars = useRef<HTMLOListElement>(null);
  const show = useRef<Show | null>(null);
  const flown = useRef<number | null>(null); // bumped to relaunch from the water
  const [launches, setLaunches] = useState(0);

  const words = spellable(plan.say);
  const picture = photo?.picture ?? null;
  const acts = useMemo<Act[]>(
    () => [
      { id: "count", label: formatCount(plan.count) },
      ...(plan.by ? [{ id: "handle", label: `@${plan.by}` } as Act] : []),
      ...(picture ? [{ id: "photo", label: "Photo" } as Act] : []),
      ...(words ? [{ id: "message", label: plan.say } as Act] : []),
      { id: "shape", label: shape[0].toUpperCase() + shape.slice(1) },
    ],
    [plan, picture, words, shape],
  );
  const untouched = plan.count === count && plan.by === by && unit === unit0;
  const heading = untouched ? title : countTitle(plan.count, plan.by, unit);
  const link = sharePath(plan.count, { by: plan.by, unit, say: plan.say, lights });

  useEffect(() => {
    if (!untouched) document.title = heading;
  }, [untouched, heading]);

  // ---- the show ----------------------------------------------------------

  useEffect(() => {
    const el = canvas.current!;
    let made: Show | null = null;
    let gone = false;
    let watch: ResizeObserver | undefined;
    (async () => {
      try {
        const { Show } = await import("@/lib/show");
        if (gone) return;
        made = new Show(el, { still: matchMedia("(prefers-reduced-motion: reduce)").matches });
      } catch {
        if (gone) return;
        setFailed(true);
        setNote({ text: "This browser has 3D graphics turned off, so here's a still. Try another browser for the full show.", follow: false });
        return;
      }
      made.onScene = setAct;
      made.onProgress = (i, t) => {
        const list = bars.current?.children;
        for (let k = 0; list && k < list.length; k++) (list[k] as HTMLElement).style.setProperty("--done", k < i ? "1" : k === i ? t.toFixed(3) : "0");
      };
      const fit = () => {
        const box = el.getBoundingClientRect();
        const from = (top.current!.getBoundingClientRect().bottom - box.top) / box.height;
        const to = (desk.current!.getBoundingClientRect().top - box.top) / box.height;
        made!.resize(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio, 2), [from, to]);
      };
      watch = new ResizeObserver(fit);
      for (const part of [el, desk.current!]) watch.observe(part);
      fit();
      show.current = made;
      setPlaying(made.playing);
      setReady(true);
      made.start();
    })();
    return () => {
      gone = true;
      watch?.disconnect();
      made?.dispose();
      show.current = null;
      flown.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    if (ready) show.current?.setColours(LIGHTS[lights].from, LIGHTS[lights].to);
  }, [ready, lights]);

  useEffect(() => {
    if (!ready) return;
    const n = lightsFor(plan.count);
    const relaunch = flown.current !== launches;
    flown.current = launches;
    show.current?.perform(
      (box: Box) =>
        acts.map((a) =>
          a.id === "photo" ? pictureFormation(picture!, n, box)
          : a.id === "shape" ? shapeFormation(shape, n, box)
          : textFormation(a.id === "message" ? words : a.label, n, box)),
      relaunch,
    );
  }, [ready, acts, launches, plan.count, picture, shape, words]);

  // Look up the photo behind the handle. No photo is fine: the act just isn't in the show.
  useEffect(() => {
    if (!plan.by || photo?.of === plan.by || photo?.of === "file") return;
    let stale = false;
    const of = plan.by;
    import("@/lib/picture")
      .then(({ profilePhoto }) => profilePhoto(of))
      .then((found) => !stale && setPhoto({ picture: found, of }), () => !stale && setPhoto(null));
    return () => { stale = true; };
  }, [plan.by, photo?.of]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 12_000);
    return () => clearTimeout(t);
  }, [note]);

  const shown = useRef(link); // the address only changes once the show does
  useEffect(() => {
    if (shown.current !== link) history.replaceState(null, "", link);
    shown.current = link;
  }, [link]);

  // ---- what people do ------------------------------------------------------

  function apply(launch: boolean) {
    const n = parseCount(number);
    if (n === null) {
      setBad(true);
      if (launch) field.current?.focus();
      return;
    }
    setNumber(formatCount(n));
    const next = { count: n, by: parseHandle(handle), say: message.trim() };
    if (next.by !== plan.by && photo && photo.of !== "file") setPhoto(null);
    if (next.count !== plan.count || next.by !== plan.by || next.say !== plan.say) setPlan(next);
    if (launch) setLaunches((k) => k + 1);
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    apply(true);
  }
  function goTo(i: number) {
    if (acts[i].id === "shape" && act === i) setShape(SHAPES[(SHAPES.indexOf(shape) + 1) % SHAPES.length]);
    else show.current?.go(i);
  }
  function toggle() {
    if (!show.current) return;
    show.current.playing = !playing;
    setPlaying(!playing);
  }
  async function usePhoto(chosen: File | undefined) {
    if (!chosen) return;
    try {
      const { fromFile } = await import("@/lib/picture");
      setPhoto({ picture: await fromFile(chosen), of: "file" });
      const at = 1 + (plan.by ? 1 : 0);
      setTimeout(() => show.current?.go(at), 60);
    } catch {
      setNote({ text: "That file isn't a picture this browser can open. Try a JPG or PNG.", follow: false });
    }
  }

  const caption = { count: plan.count, unit, by: plan.by };
  async function saveImage() {
    if (!show.current) return;
    const { makeImage, save } = await import("@/lib/export");
    save(await makeImage(show.current, caption, act), `gometric-${plan.count}.png`);
    setNote({ text: "Image saved. Attach it to your post.", follow: true });
  }
  async function saveVideo() {
    if (!show.current || filming !== null) return;
    setFilming(0);
    try {
      const { makeVideo, save } = await import("@/lib/export");
      save(await makeVideo(show.current, caption, setFilming), `gometric-${plan.count}.mp4`);
      setNote({ text: "Video saved. Attach it to your post.", follow: true });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : "The video didn't save. Try again.", follow: false });
    } finally {
      setFilming(null);
    }
  }
  const post = `https://x.com/intent/post?${new URLSearchParams({
    text: `${formatCount(plan.count)} ${unitLabel(unit, plan.count)}. I gave each one a light.`,
    url: SITE + link,
  })}`;

  // ---- hands in the sky ----------------------------------------------------

  const drag = useRef<{ x: number; far: number } | null>(null);
  const spot = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const onDown = (e: PointerEvent) => {
    drag.current = { x: e.clientX, far: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (drag.current) {
      const by_ = e.clientX - drag.current.x;
      drag.current = { x: e.clientX, far: drag.current.far + Math.abs(by_) };
      show.current?.turn(by_ * 0.007);
    } else if (e.pointerType === "mouse") show.current?.hover(spot(e));
  };
  const onUp = (e: PointerEvent) => {
    if (drag.current && drag.current.far < 6) show.current?.tap(spot(e).x, spot(e).y);
    drag.current = null;
  };

  const yours = plan.by ? `@${plan.by}` : "This show";
  return (
    <main>
      <section className="stage" data-ready={ready || undefined}>
        {failed && <div className="fallback" style={{ backgroundImage: `url(/og?n=${plan.count}&lights=${lights}&bare)` }} />}
        <canvas
          ref={canvas} aria-hidden onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={() => (drag.current = null)} onPointerLeave={() => show.current?.hover(null)}
        />

        <header ref={top}>
          <a className="wordmark" href="/">gometric</a>
          <nav>
            <a href={REPO_URL}>Source</a>
            <a className="follow" href={FOLLOW_URL}>Follow @{AUTHOR}</a>
          </nav>
        </header>

        <div ref={desk} className="desk">
          <div className="title">
            <h1>{heading}</h1>
            <p role="status">{bad ? "That's not a number of people. Try 738, 12.5k or 1.2m." : recordLine(plan.count)}</p>
          </div>

          <form className="bar" onSubmit={submit}>
            <label className="number">
              <span>How many</span>
              <input
                ref={field} value={number} inputMode="text" autoComplete="off" spellCheck={false} aria-invalid={bad}
                onFocus={(e) => { const input = e.currentTarget; requestAnimationFrame(() => input.select()); }}
                onBlur={() => apply(false)}
                onChange={(e) => { setBad(false); setNumber(e.target.value); }}
              />
            </label>
            <label className="unit">
              <span>Of what</span>
              <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                {UNITS.map((u) => <option key={u}>{u}</option>)}
              </select>
            </label>
            <label className="handle">
              <span>Your X handle</span>
              <input
                value={handle} placeholder="@you" autoCapitalize="off" autoComplete="off" spellCheck={false} maxLength={16}
                onChange={(e) => setHandle(e.target.value)} onBlur={() => apply(false)}
              />
            </label>
            <label className="message">
              <span>Say something</span>
              <input
                value={message} placeholder={DEFAULT_MESSAGE} autoComplete="off" maxLength={MAX_MESSAGE}
                onChange={(e) => setMessage(e.target.value)} onBlur={() => apply(false)}
              />
            </label>
            <button>Launch</button>
          </form>

          <div className="run">
            <button type="button" className="play" onClick={toggle} aria-label={playing ? "Pause the show" : "Play the show"}>
              <Icon name={playing ? "pause" : "play"} />
            </button>
            <ol ref={bars} className="acts" aria-label="Running order">
              {acts.map((a, i) => (
                <li key={a.id}>
                  <button type="button" aria-current={act === i || undefined} onClick={() => goTo(i)} title={a.id === "shape" ? "Press again for another shape" : undefined}>
                    {a.label}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className="add" onClick={() => file.current?.click()}>
              <Icon name="plus" /> {picture ? "Change photo" : "Add a photo"}
            </button>
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { usePhoto(e.target.files?.[0]); e.target.value = ""; }} />
            <div className="colours" role="group" aria-label="Colour of the lights">
              {(Object.keys(LIGHTS) as LightName[]).map((k) => (
                <button
                  key={k} type="button" aria-label={LIGHTS[k].name} aria-pressed={lights === k} onClick={() => setLights(k)}
                  style={{ background: `linear-gradient(${LIGHTS[k].from}, ${LIGHTS[k].to})` }}
                />
              ))}
            </div>
            <div className="share">
              <button type="button" onClick={saveVideo} disabled={!ready || filming !== null}>
                <Icon name="video" /> {filming === null ? "Save video" : `Filming ${Math.round(filming * 100)}%`}
              </button>
              <button type="button" onClick={saveImage} disabled={!ready || filming !== null}><Icon name="image" /> Save image</button>
              <a href={post} target="_blank" rel="noopener" onClick={() => setNote({ text: "Save the video too. Posts with it land better.", follow: true })}>
                <Icon name="x" /> Post
              </a>
            </div>
          </div>
        </div>

        {note && (
          <div className="note" role="status">
            <p>{note.text}</p>
            {note.follow && <p>I&rsquo;m @{AUTHOR}, I made this. <a href={FOLLOW_URL} target="_blank" rel="noopener">Follow me on X</a> and you&rsquo;re a light in my show.</p>}
            <button type="button" aria-label="Dismiss" onClick={() => setNote(null)}>×</button>
          </div>
        )}
      </section>

      <section className="sharper">
        <div>
          <h2>More followers, sharper show</h2>
          <p>
            Nothing here is decoration. Every light is a follower, so a small account gets a rough sketch and a big one gets a portrait. Each new
            follower brings your sky into focus.
          </p>
        </div>
        <ul>
          {[100, 1_000, 10_000].map((n) => (
            <li key={n}>
              <a href={sharePath(n, { by: plan.by })}>
                <Sample n={n} text={plan.by ? `@${plan.by}` : "@you"} picture={picture} lights={lights} />
                {formatCount(n)} followers
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="rank">
        <div>
          <h2>Next to the real ones</h2>
          <p>{MILESTONE_NOTES[plan.count] ?? recordLine(plan.count)}</p>
          <p><a href="/drone-shows">The biggest drone shows, explained</a></p>
        </div>
        <Records mine={{ n: plan.count, name: yours, unit }} />
      </section>

      <section className="join">
        <Missing />
        <h2>There&rsquo;s a light missing from mine</h2>
        <p>I&rsquo;m building things like this in public. Follow along and that gap is yours.</p>
        <a className="big-follow" href={FOLLOW_URL}><Icon name="x" /> Follow @{AUTHOR}</a>
      </section>

      <footer>
        <div>
          <h2>How it works</h2>
          <p>
            Up to 20,000, one light is one follower, exactly. Above that, each light stands for an equal share. The letters are a single-stroke
            alphabet made for drones, because drones fly lines.
          </p>
          <p>
            Everything is drawn in your browser: no account, no tracking. If you type a handle, your browser asks{" "}
            <a href="https://unavatar.io">unavatar.io</a> for its public profile photo. Photos you add yourself never leave your device. The code is{" "}
            <a href={REPO_URL}>open source on GitHub</a>.
          </p>
        </div>
        <nav aria-label="Milestones">
          <h2>Milestones</h2>
          <ul>{MILESTONES.map((n) => <li key={n}><a href={`/${n}`}>{formatCount(n)} followers</a></li>)}</ul>
        </nav>
      </footer>
    </main>
  );
}
