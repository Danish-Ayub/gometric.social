# gometric

**Your follower count, as a real crowd, at true metric scale.**

Type a number at [gometric.social](https://gometric.social) and that many people show up in front of you in 3D. Stand on the stage, take a bow, then fly up and see how much ground they cover.

[![738 followers standing in front of a stage](https://gometric.social/og?n=738&by=dan_at_x)](https://gometric.social/738?by=dan_at_x)

- **Any count from 1 to 8.3 billion.** `738`, `12.5k` and `1.2m` all work.
- **Something you know, for scale.** A real-size London bus, A380, Eiffel Tower, Golden Gate Bridge or Everest stands next to your crowd.
- **MP4 and PNG export**, made in your browser. The video comes with applause sized to your crowd.
- **Links that preview themselves.** `gometric.social/738?by=yourhandle` unfurls with your own crowd.
- **Free, no account, no tracking.**

## How it works

| Piece | Where |
| --- | --- |
| Who stands where: half a square metre each, placed by golden-ratio angles, so person *n + 1* always joins at the back | [`lib/crowd.ts`](lib/crowd.ts) |
| Camera, crowd and painted tape measure | [`lib/engine.ts`](lib/engine.ts) |
| Three levels of detail: 3D people, then cut-outs, then a ground shader that draws the rest | [`lib/shaders.ts`](lib/shaders.ts) |
| The stage, and the landmarks that stand beside the crowd | [`lib/models.ts`](lib/models.ts) |
| Applause, synthesised one clap at a time | [`lib/applause.ts`](lib/applause.ts) |
| Frame-by-frame video export with WebCodecs | [`lib/export.ts`](lib/export.ts) |
| Share cards, drawn from the same crowd maths | [`lib/card.ts`](lib/card.ts) |

Built with Next.js, three.js and [mediabunny](https://mediabunny.dev).

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the crowd maths, including that nobody is standing on anybody.

## Credits

Made by [@dan_at_x](https://x.com/dan_at_x). MIT licensed. The typeface is [Archivo](https://github.com/Omnibus-Type/Archivo), under the SIL Open Font License.
