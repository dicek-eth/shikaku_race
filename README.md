# Shikaku Race Studio

Create and record watchable race videos for YouTube Shorts and square social posts.

[日本語マニュアル: Mac・Windowsでの起動と動画制作](docs/LOCAL_WORKFLOW.ja.md)

## Usage

1. Select a video size and the number of racers.
2. In `Racers`, choose colors, countries, Japanese prefectures, municipalities, or sports. Each racer can have a custom name.
3. In `Course Generator`, choose a preset or adjust the route, width, branches, and obstacles.
4. In `Course Design`, choose a palette and wall style. To edit a course, select a drawing mode and click or drag on the preview. All starts must be connected to the finish.
5. Start a race and optionally record it. Course JSON preserves the course, design, and racer selections.

The browser selects a supported recording format: MP4 when available, otherwise WebM. Choose continuous recording or a separate file per race.

## Map and flag credits

- Prefecture characters use simplified outlines of each prefecture's largest landmass, derived from [MLIT National Land Numerical Information: Administrative Areas (2025)](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2025.html), via [Kyodo News' japan-choropleth](https://github.com/kyodo-official/japan-choropleth). The original data is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Shapes were simplified and normalized for this app; smaller islands were omitted.
- Flag graphics are from [Circle Flags by HatScripts](https://github.com/HatScripts/circle-flags), distributed under the MIT License. See `assets/flags/LICENSE.md`.

To regenerate the prefecture shapes from the upstream GeoJSON:

```bash
node scripts/generate-prefecture-shapes.mjs /path/to/prefectures.geojson
```

## Run locally

Serve the static site with any local HTTP server:

```bash
python3 -m http.server 4173
```

Run the finish collision regression tests with Node.js:

```bash
node --test tests/finish-collision.test.cjs
```

## Deploy

The linked Vercel project automatically deploys pushes to `main`.
