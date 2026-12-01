#!/usr/bin/env node

const { spawnSync } = require("node:child_process");

function checkEnvironment() {
  let failed = false;
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  console.log(`Node.js ${process.versions.node}${nodeMajor < 22 ? " (WARNING: use a supported LTS, such as Node.js 24)" : ""}`);
  try {
    require("@napi-rs/canvas");
    console.log("Canvas dependency: OK");
  } catch {
    console.error("Canvas dependency: MISSING. Run npm ci in the automation directory.");
    failed = true;
  }
  const ffmpeg = spawnSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8", timeout: 30000 });
  if (ffmpeg.error || ffmpeg.status !== 0) {
    console.error("FFmpeg: MISSING or unable to start. Install FFmpeg and add it to PATH.");
    failed = true;
  } else {
    for (const encoder of ["libx264", "aac"]) {
      if (new RegExp(`\\b${encoder}\\b`).test(ffmpeg.stdout)) console.log(`${encoder} encoder: OK`);
      else {
        console.error(`${encoder} encoder: MISSING from this FFmpeg build.`);
        failed = true;
      }
    }
  }
  const ffprobe = spawnSync("ffprobe", ["-version"], { encoding: "utf8", timeout: 30000 });
  if (ffprobe.error || ffprobe.status !== 0) {
    console.error("ffprobe: MISSING or unable to start. Install an FFmpeg package including ffprobe.");
    failed = true;
  } else console.log("ffprobe: OK");
  if (failed) process.exitCode = 1;
  else console.log("Environment ready for local video generation.");
}

if (require.main === module) checkEnvironment();
module.exports = { checkEnvironment };
