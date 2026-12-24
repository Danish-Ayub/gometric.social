# gometric

**Your followers, as a drone show.**

Type a number at [gometric.social](https://gometric.social) and that many lights take off over a lake at dusk. They spell your count, your @handle, your profile photo and whatever you want to say. One light is one follower, so the more you have, the sharper the picture.

[![738 lights spelling 738 above a lake](https://gometric.social/og?n=738&by=dan_at_x)](https://gometric.social/738?by=dan_at_x)

- **Any count from 1 to 8.3 billion.** `738`, `12.5k` and `1.2m` all work. Up to 20,000, it's exactly one light each. Above that, each light stands for an equal share.
- **Your photo in the sky**, looked up from your X handle or added from your device.
- **MP4 and PNG export**, made in your browser, with a score timed to the show.
- **Links that preview themselves.** `gometric.social/738?by=yourhandle` unfurls with your own number in lights.
- **Free, no account, no tracking.**

## How it works

| Piece | Where |
| --- | --- |
| A single-stroke alphabet, because drones fly lines | [`lib/glyphs.ts`](lib/glyphs.ts) |
| Turning any count into text, a photo or a 3D shape, using every light exactly once | [`lib/formation.ts`](lib/formation.ts) |
| The show: camera, flight between formations, touch and drag | [`lib/show.ts`](lib/show.ts) |
| Dusk sky, lake reflections and the lights | [`lib/shaders.ts`](lib/shaders.ts) |
| Music, synthesised to match the running order | [`lib/score.ts`](lib/score.ts) |
| Frame-by-frame video export with WebCodecs | [`lib/export.ts`](lib/export.ts) |
| Real drone shows, for comparison | [`lib/records.ts`](lib/records.ts) |

Built with Next.js, three.js and [mediabunny](https://mediabunny.dev).

## Run it

```bash
npm install
npm run dev
```

`npm test` checks the formations, including that no follower is ever lost or counted twice.

## Privacy

If you type a handle, your browser asks [unavatar.io](https://unavatar.io) for its public profile photo. Photos you add yourself never leave your device.

## Credits

Made by [@dan_at_x](https://x.com/dan_at_x). MIT licensed. The typeface is [Gabarito](https://github.com/naipefoundry/gabarito), under the SIL Open Font License.
