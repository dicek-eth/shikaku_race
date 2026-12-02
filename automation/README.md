# PuyoRaceLab Local Video Production

This is a local renderer for the existing race simulation. It can
make fixed-length previews, or plan and render a 5-8 minute landscape episode
from complete races plus one complete vertical race under three minutes. It
does not access accounts, schedule jobs, or publish anything. A fixed-length
preview may end before the race has a winner.

## Requirements

- Node.js 24 LTS and npm.
- FFmpeg with the `libx264` and AAC encoders, and `ffprobe`, available on the command line.
- Run commands from this directory.

```bash
npm ci
npm run check
node render-preview.cjs --output /absolute/path/preview.mp4 --seconds 10 --seed 42 --category countries
node episodes.cjs --date 2026-12-01 --category countries --racers 4 --plan-only
node episodes.cjs --date 2026-12-01 --category countries --racers 4 --output-dir output/episode-01
npm test
```

Supported categories are `colors`, `countries`, `prefectures`, `municipalities`,
and `sports`. The output is 720 x 1280 at 30 fps with H.264 video and AAC audio.
Output files are never intentionally overwritten. The offline audio is a
software approximation of the game's sounds rather than a browser recording.
Both the browser and local renderer default to `softChime` and `harmony`, giving
each racer a different note in the same chord. Previous audio options remain
available, for example:

```bash
node episodes.cjs --sound synth --music pentatonic --output-dir output/synth-01
```

Sound choices are `softChime`, `classic`, `glass`, `arcade`, `rubber`, `synth`,
`marimba`, `dream`, `musicBox`, and `harp`. Music choices are `harmony`, `off`,
`pentatonic`, `major`, and `chord`. Browser selections do not change local
renderer settings. Existing videos are not modified.

The episode generator first simulates candidate races, rejecting races without a
winner within the Shorts limit. It uses a deterministic date-based seed and
rotates entrants; an identical plan must reproduce the same winners. It then
renders the races, retains a five-second result screen, and produces a local
manifest with the intended 18:00 Japan time and per-platform draft metadata.
The generator checks dimensions, codecs, duration, collision sounds, and winner
reproducibility before writing the episode. It also writes suggested titles and
descriptions as text files. The manifest does not schedule or publish anything.
One full episode has been verified on a Mac. Full episodes are computationally
expensive; Windows and Linux have not yet been verified.

This proof of concept uses the game's current internal functions and source
layout. Its regression tests must be run whenever the game is updated; it is not
yet a supported unattended production renderer. For detailed instructions,
see the [Japanese local workflow guide](../docs/LOCAL_WORKFLOW.ja.md).
