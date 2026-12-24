"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from "react";
import { UNITS, formatCount, parseCount, parseHandle, sharePath, unitLabel, type Unit } from "@/lib/crowd";
import type { CrowdEngine, View } from "@/lib/engine";
import { factsFor, placeLine } from "@/lib/facts";
import { MILESTONES, MILESTONE_NOTES, countTitle } from "@/lib/seo";
import { AUTHOR, FOLLOW_URL, REPO_URL, SITE } from "@/lib/site";
import { BackRow } from "./BackRow";
import { Icon } from "./icons";
import { Tape } from "./Tape";

const VIEWS: { id: View; label: string }[] = [
  { id: "stage", label: "On stage" },
  { id: "back", label: "Back row" },
  { id: "drone", label: "From above" },
];

type Props = { count: number; by: string | null; unit: Unit; title: string };

export function Experience({ count: initial, by: initialBy, unit: initialUnit, title }: Props) {
  const [count, setCount] = useState(initial);
  const [live, setLive] = useState(initial);
  const [draft, setDraft] = useState<string | null>(null);
  const [handle, setHandle] = useState(initialBy ? `@${initialBy}` : "");
  const [unit, setUnit] = useState<Unit>(initialUnit);
  const [guest, setGuest] = useState(initialBy !== null); // looking at someone else's crowd
  const [view, setViewState] = useState<View>("stage");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [bad, setBad] = useState(false);
  const [filming, setFilming] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; follow: boolean } | null>(null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const you = useRef<HTMLDivElement>(null);
  const engine = useRef<CrowdEngine | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const tour = useRef<ReturnType<typeof setTimeout>>(undefined);

  const by = parseHandle(handle);
  const caption = { count, unit, by };
  const untouched = count === initial && unit === initialUnit && by === initialBy;
  const heading = untouched ? title : countTitle(count, by, unit);

  useEffect(() => {
    if (!untouched) document.title = heading;
  }, [untouched, heading]);

  const look = useCallback((next: View) => {
    clearTimeout(tour.current);
    if (engine.current) engine.current.onSettled = () => {};
    setViewState(next);
    engine.current?.setView(next);
  }, []);

  /** Everyone walks in while you watch from the stage, then the camera climbs to show how many that was. */
  const arrive = useCallback(
    (n: number) => {
      look("stage");
      const e = engine.current;
      if (!e) return;
      e.onSettled = () => {
        e.onSettled = () => {};
        tour.current = setTimeout(() => look("drone"), 1_800);
      };
      e.setCount(n, true);
    },
    [look],
  );

  useEffect(() => {
    const el = canvas.current!;
    let made: CrowdEngine | null = null;
    let gone = false;
    let watch: ResizeObserver | undefined;
    (async () => {
      try {
        const [{ CrowdEngine }] = await Promise.all([import("@/lib/engine"), document.fonts.ready]);
        if (gone) return;
        const small = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
        made = new CrowdEngine(el, { small, still: matchMedia("(prefers-reduced-motion: reduce)").matches });
      } catch {
        if (!gone) setFailed(true);
        return;
      }
      engine.current = made;
      made.onCount = setLive;
      made.onYou = (at) => {
        const tag = you.current;
        if (!tag) return;
        tag.style.opacity = at ? "1" : "0";
        if (at) tag.style.transform = `translate(${at.x}px, ${at.y}px)`;
      };
      const fit = () => made!.resize(el.clientWidth, el.clientHeight, Math.min(devicePixelRatio, 2));
      watch = new ResizeObserver(fit);
      watch.observe(el);
      fit();
      await made.start();
      if (gone) return;
      setReady(true);
      arrive(initial);
    })();
    return () => {
      gone = true;
      clearTimeout(tour.current);
      watch?.disconnect();
      made?.dispose();
      engine.current = null;
    };
  }, [arrive, initial]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 12_000);
    return () => clearTimeout(t);
  }, [note]);

  const remember = (n: number, u = unit, h = by) => history.replaceState(null, "", sharePath(n, h, u));

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = draft === null ? count : parseCount(draft);
    if (n === null) {
      setBad(true);
      field.current?.focus();
      return;
    }
    setDraft(null);
    setCount(n);
    setGuest(false);
    remember(n);
    field.current?.blur();
    arrive(n);
  }

  function scrub(n: number) {
    clearTimeout(tour.current);
    if (engine.current) engine.current.onSettled = () => {};
    setDraft(null);
    setBad(false);
    setCount(n);
    engine.current?.setCount(n);
    if (!engine.current) setLive(n);
    if (guest) {
      setGuest(false); // any other number is no longer their crowd
      setHandle("");
    }
    remember(n, unit, guest ? null : by);
  }

  function bringYours() {
    setGuest(false);
    setHandle("");
    setDraft("");
    field.current?.focus();
  }

  async function bow() {
    const seconds = 5;
    engine.current?.cheer(seconds);
    const { makeApplause } = await import("@/lib/applause");
    const ctx = (audio.current ??= new AudioContext());
    await ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = makeApplause(ctx, count, seconds);
    source.connect(ctx.destination);
    source.start();
  }

  async function saveImage() {
    if (!engine.current) return;
    const { makeImage, save } = await import("@/lib/export");
    save(await makeImage(engine.current, caption), `gometric-${count}.png`);
    setNote({ text: "Image saved. Attach it to your post.", follow: true });
  }

  async function saveVideo() {
    if (!engine.current || filming !== null) return;
    clearTimeout(tour.current);
    setFilming(0);
    try {
      const { makeVideo, save } = await import("@/lib/export");
      save(await makeVideo(engine.current, caption, setFilming), `gometric-${count}.mp4`);
      setNote({ text: "Video saved. Attach it to your post.", follow: true });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : "The video didn't save. Try again.", follow: false });
    } finally {
      setFilming(null);
    }
  }

  const people = unitLabel(unit, count);
  const post = `https://x.com/intent/post?${new URLSearchParams({
    text: `${formatCount(count)} ${people}. This is what that looks like if everyone actually shows up.`,
    url: SITE + sharePath(count, by, unit),
  })}`;

  const drag = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    clearTimeout(tour.current);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag.current) return;
    engine.current?.nudge((drag.current.x - e.clientX) * 0.005, (e.clientY - drag.current.y) * 0.003);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => (drag.current = null);

  const number = draft ?? formatCount(live);

  return (
    <main>
      <section className="scene" data-ready={ready || undefined}>
        {failed && <div className="fallback" style={{ backgroundImage: `url(/og?n=${count})` }} />}
        <canvas ref={canvas} aria-hidden onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
        <div ref={you} className="you" aria-hidden>
          <span>{by && !guest ? `@${by}` : guest ? `@${initialBy}` : "you"}</span>
        </div>

        <header>
          <a className="wordmark" href="/">gometric</a>
          <h1>{heading}</h1>
          <nav>
            <a href={REPO_URL}>Source</a>
            <a className="follow" href={FOLLOW_URL}>Follow @{AUTHOR}</a>
          </nav>
        </header>

        <form className="ask" onSubmit={submit}>
          <div className="bar">
          <input
            ref={field}
            className="number"
            style={{ "--chars": Math.max(3, number.length) } as CSSProperties}
            value={number}
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            aria-label="Your count, for example 738 or 12.5k"
            aria-invalid={bad}
            onFocus={(e) => {
              setDraft((d) => d ?? formatCount(count));
              const input = e.currentTarget;
              requestAnimationFrame(() => input.select());
            }}
            onBlur={() => !bad && setDraft((d) => (d !== null && parseCount(d) === count ? null : d))}
            onChange={(e) => {
              setBad(false);
              setDraft(e.target.value);
            }}
          />
            <select
              value={unit}
              aria-label="What are you counting?"
              onChange={(e) => {
                const u = e.target.value as Unit;
                setUnit(u);
                remember(count, u);
              }}
            >
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
            <input
              className="handle"
              value={handle}
              placeholder="@yourhandle"
              aria-label="Your handle (optional)"
              autoCapitalize="off"
              autoComplete="off"
              spellCheck={false}
              maxLength={16}
              onChange={(e) => {
                setHandle(e.target.value);
                setGuest(false);
              }}
              onBlur={() => remember(count)}
            />
            <button className="go">Bring them out</button>
          </div>
          <div className="under">
            <p className="line" role="status">
              {bad ? "That's not a number of people. Try 738, 12.5k or 1.2m." : placeLine(live)}
            </p>
            {guest && <button type="button" className="yours" onClick={bringYours}>See your own crowd</button>}
          </div>
        </form>

        <div className="deck">
          <Tape count={live} label={unitLabel(unit, live)} onScrub={scrub} />
          <div className="controls">
            <div className="views" role="group" aria-label="Where to stand">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => look(v.id)}>
                  <Icon name={v.id} /> {v.label}
                </button>
              ))}
            </div>
            <button type="button" className="bow" onClick={bow}>Take a bow</button>
            <div className="share">
              <button type="button" onClick={saveVideo} disabled={!ready || filming !== null}>
                <Icon name="video" /> {filming === null ? "Save video" : `Filming ${Math.round(filming * 100)}%`}
              </button>
              <button type="button" onClick={saveImage} disabled={!ready || filming !== null}>
                <Icon name="image" /> Save image
              </button>
              <a className="post" href={post} target="_blank" rel="noopener" onClick={() => setNote({ text: "Save the video too. Posts with it land better.", follow: true })}>
                <Icon name="x" /> Post
              </a>
            </div>
          </div>
        </div>

        {note && (
          <div className="note" role="status">
            <p>{note.text}</p>
            {note.follow && (
              <p>
                I&rsquo;m @{AUTHOR}, I made this. There&rsquo;s room in my back row. <a href={FOLLOW_URL} target="_blank" rel="noopener">Follow me on X</a>
              </p>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => setNote(null)}>×</button>
          </div>
        )}
      </section>

      <section className="facts" aria-label="The numbers">
        <h2>{formatCount(count)} {unitLabel(unit, count)}, measured</h2>
        {MILESTONE_NOTES[count] && <p className="lead">{MILESTONE_NOTES[count]}</p>}
        <dl>
          {factsFor(count).map((f) => (
            <div key={f.title}>
              <dt>{f.title}</dt>
              <dd>
                <strong>{f.value}</strong>
                <Rule ratio={f.ratio} />
                <span>{f.note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="join">
        <h2>There&rsquo;s room in my back row</h2>
        <p>
          I made this because 200 followers feels like nothing until you see 200 people standing in front of you. I&rsquo;m filling a crowd of my
          own, one person at a time.
        </p>
        <a className="big-follow" href={FOLLOW_URL}><Icon name="x" /> Follow @{AUTHOR}</a>
        <BackRow />
      </section>

      <footer>
        <div>
          <h2>How it&rsquo;s measured</h2>
          <p>
            Each person gets half a square metre of floor, about the spacing at a comfortable gig. Queues allow half a metre per person, and an
            average adult weighs 62 kg. Venue and country sizes are rounded.
          </p>
          <p>
            Your number never leaves your browser unless you share the link. No accounts, no tracking. The code is{" "}
            <a href={REPO_URL}>open source on GitHub</a>.
          </p>
        </div>
        <nav aria-label="Milestones">
          <h2>See another crowd</h2>
          <ul>
            {MILESTONES.map((n) => (
              <li key={n}><a href={`/${n}`}>{formatCount(n)} followers</a></li>
            ))}
          </ul>
          <p><a href="/crowd-sizes">Compare every crowd size in one table</a></p>
        </nav>
      </footer>
    </main>
  );
}

/** A strip of tape: each mark is one of the thing it's compared with. */
function Rule({ ratio }: { ratio: number }) {
  const whole = Math.max(1, ratio);
  return (
    <div className="rule" aria-hidden style={{ "--fill": `${Math.min(1, ratio) * 100}%`, "--unit": `${100 / whole}%` } as CSSProperties}>
      <i />
    </div>
  );
}
