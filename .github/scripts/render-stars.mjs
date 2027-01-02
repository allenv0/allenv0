#!/usr/bin/env node
// Renders one star button per repo for the profile README.
// Run by .github/workflows/stars.yml, or locally with: node .github/scripts/render-stars.mjs

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const METRICS = JSON.parse(
  await readFile(path.join(ROOT, "assets/inter-metrics.json"), "utf8"),
);
const FONTS = {
  Medium: (await readFile(path.join(ROOT, "assets/Inter-Medium.woff2"))).toString("base64"),
  SemiBold: (await readFile(path.join(ROOT, "assets/Inter-SemiBold.woff2"))).toString("base64"),
};

const REPOS = [
  {
    repo: "allenv0/AirPosture",
    label: "AirPosture",
    description: "AirPods as posture coach",
    output: "assets/stars-airposture.svg",
  },
  {
    repo: "allenv0/SCM",
    label: "SCM",
    description: "Multimodal visual memory search on macOS",
    output: "assets/stars-scm.svg",
  },
];

// Palette sampled from the bridge graphic: warm paper, near-black ink,
// coral, sky blue, deep water, and muted slate text.
const COLORS = {
  ink: "#201b20",
  face: "#f8ede1",
  faceEdge: "#201b20",
  lip: "#201b20",
  skyTop: "#6f95bd",
  sky: "#8eacc9",
  haze: "#d9c0bb",
  sunset: "#efb79f",
  sun: "#f8c9aa",
  sunCore: "#fbe2d0",
  cloud: "#efe2d6",
  coral: "#e66a3f",
  coralLight: "#f28a55",
  coralDark: "#c4532f",
  water: "#315f88",
  waterMid: "#3d6f9a",
  waterLight: "#7392ac",
  title: "#203246",
  description: "#4b6478",
  count: "#203246",
  star: "#e66a3f",
};

// Button geometry. The face sits 1px inside the canvas; a 3px ink lip
// below it makes the card read as a pressable key.
const HEIGHT = 58;
const FACE_X = 1;
const FACE_Y = 1;
const FACE_BOTTOM = 54;
const FACE_RADIUS = 11;
const LIP_Y = 3;
const LIP_BOTTOM = 57;
const TILE = 36;
const TILE_X = 11;
const TILE_Y = 10;
const TILE_RADIUS = 8;
const CONTENT_X = TILE_X + TILE + 11;
const CONTENT_RIGHT_INSET = 16;
const MIN_WIDTH = 300;
const STAR = 8;
const GAP_STAR_COUNT = 6;
const GAP_TITLE_GROUP = 24;
const TITLE_SIZE = 13;
const DESC_SIZE = 10.5;
const COUNT_SIZE = 12.5;
const TITLE_BASELINE = 24;
const DESC_BASELINE = 41;

const token = process.env.GITHUB_TOKEN;
const headers = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "allenv0-profile-stars",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function getStars(repo) {
  const res = await fetch(`https://api.github.com/repos/${repo}`, { headers });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${repo}: ${await res.text()}`);
  }
  const { stargazers_count: stars } = await res.json();
  if (typeof stars !== "number") {
    throw new Error(`No stargazers_count in response for ${repo}`);
  }
  return stars;
}

const escapeXml = (value) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function widthOf(text, weight, size) {
  return [...text].reduce((sum, char) => {
    const advance = METRICS[weight]?.[char];
    if (advance === undefined) {
      throw new Error(`Inter ${weight} has no metrics for ${JSON.stringify(char)}`);
    }
    return sum + advance * size;
  }, 0);
}

function pixelStar(x, y) {
  const rows = [
    "...##...",
    "...##...",
    "..####..",
    "########",
    ".######.",
    "..####..",
    ".##..##.",
    "##....##",
  ];
  const pixels = rows
    .map((row, rowIndex) =>
      [...row]
        .map((pixel, columnIndex) =>
          pixel === "#"
            ? '<rect x="' + (x + columnIndex) + '" y="' + (y + rowIndex) + '" width="1" height="1"/>'
            : "",
        )
        .join(""),
    )
    .join("");
  return '<g fill="' + COLORS.star + '" shape-rendering="crispEdges">' + pixels + "</g>";
}

// A 36×36 miniature of the bridge: flat sky bands, a low sun, two towers,
// a sagging cable, and short reflections. Drawn on a 1px grid.
function bridgeTile(clipId, variant) {
  const p = [];
  const rect = (x, y, w, h, fill, opacity) =>
    p.push(
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
        '" fill="' + fill + '"' +
        (opacity === undefined ? "" : ' opacity="' + opacity + '"') + "/>",
    );

  // Sky bands.
  rect(0, 0, TILE, 11, COLORS.skyTop);
  for (let x = 0; x < TILE; x += 1) {
    rect(x, 11, 1, 1, x % 2 ? COLORS.skyTop : COLORS.sky);
  }
  rect(0, 12, TILE, 5, COLORS.sky);
  rect(0, 17, TILE, 4, COLORS.haze);
  rect(0, 21, TILE, 4, COLORS.sunset);

  // Low sun: one soft disc with a small bright core.
  rect(17, 19, 2, 1, COLORS.sun);
  rect(15, 20, 6, 1, COLORS.sun);
  rect(14, 21, 8, 2, COLORS.sun);
  rect(15, 23, 6, 1, COLORS.sun);
  rect(17, 24, 2, 1, COLORS.sun);
  rect(16, 21, 4, 1, COLORS.sunCore);

  // Main cable sagging between the tower tops.
  let previousY = 5;
  for (let x = 10; x <= 25; x += 1) {
    const t = (x - 17.5) / 7.5;
    const y = Math.round(5 + 6 * (1 - t * t));
    const from = Math.min(previousY, y);
    const to = Math.max(previousY, y);
    for (let yy = from; yy <= to; yy += 1) {
      rect(x, yy, 1, 1, COLORS.ink);
    }
    previousY = y;
  }

  // Tower variant detail sits above the cable.
  if (variant === "airposture") {
    rect(17, 2, 2, 1, COLORS.coralLight);
    rect(17, 3, 2, 2, COLORS.ink, 0.7);
  } else {
    rect(3, 3, 4, 1, COLORS.cloud);
    rect(3, 3, 1, 4, COLORS.cloud);
    rect(29, 32, 4, 1, COLORS.cloud);
    rect(32, 29, 1, 4, COLORS.cloud);
  }

  // Towers: three-pixel shafts, two-pixel caps, two crossbeams.
  for (const [shaftX, capX] of [[7, 6], [26, 25]]) {
    rect(capX, 4, 5, 2, COLORS.coral);
    rect(shaftX, 4, 3, 21, COLORS.coral);
    rect(shaftX, 4, 1, 21, COLORS.coralLight);
    rect(capX, 10, 5, 1, COLORS.coralDark);
    rect(capX, 16, 5, 1, COLORS.coralDark);
  }

  // Deck.
  rect(0, 25, TILE, 1, COLORS.ink);
  rect(0, 26, TILE, 1, COLORS.coral);

  // Water and reflections.
  rect(0, 27, TILE, 9, COLORS.water);
  rect(3, 29, 9, 1, COLORS.waterMid);
  rect(22, 30, 10, 1, COLORS.waterMid);
  rect(0, 34, TILE, 2, COLORS.water, 0.55);
  rect(13, 33, 8, 1, COLORS.waterLight, 0.8);
  rect(8, 27, 2, 3, COLORS.coral);
  rect(8, 31, 1, 1, COLORS.coral, 0.8);
  rect(26, 27, 2, 3, COLORS.coral);
  rect(27, 31, 1, 1, COLORS.coral, 0.8);

  const content = p.join("");
  return [
    '<g transform="translate(' + TILE_X + " " + TILE_Y + ')">',
    '  <g clip-path="url(#' + clipId + '-clip)" shape-rendering="crispEdges">' + content + "</g>",
    '  <rect x="0.75" y="0.75" width="' + (TILE - 1.5) + '" height="' + (TILE - 1.5) +
      '" rx="' + TILE_RADIUS + '" fill="none" stroke="' + COLORS.ink + '" stroke-width="1.5"/>',
    "</g>",
  ].join("\n");
}

const counts = await Promise.all(REPOS.map(({ repo }) => getStars(repo)));
const cards = REPOS.map((repo, index) => {
  const count = new Intl.NumberFormat("en-US").format(counts[index]);
  const titleWidth = widthOf(repo.label, "SemiBold", TITLE_SIZE);
  const descWidth = widthOf(repo.description, "Medium", DESC_SIZE);
  const countWidth = widthOf(count, "SemiBold", COUNT_SIZE);
  const groupWidth = STAR + GAP_STAR_COUNT + countWidth;
  const titleRowWidth = titleWidth + GAP_TITLE_GROUP + groupWidth;
  return {
    ...repo,
    count,
    groupWidth,
    contentWidth: Math.max(titleRowWidth, descWidth),
  };
});

// Equal-width buttons read as a deliberate pair beside one another.
const width = Math.ceil(
  Math.max(
    MIN_WIDTH,
    ...cards.map(
      ({ contentWidth }) => CONTENT_X + contentWidth + CONTENT_RIGHT_INSET + FACE_X,
    ),
  ),
);

for (const { label, description, count, groupWidth, output } of cards) {
  const countX = width - FACE_X - CONTENT_RIGHT_INSET - (groupWidth - STAR - GAP_STAR_COUNT);
  const starX = countX - GAP_STAR_COUNT - STAR;
  const titleX = CONTENT_X;
  const sceneId = output.replace(/[^a-z0-9-]/gi, "-");
  const variant = label === "SCM" ? "scm" : "airposture";
  const title = `${label} — ${description} — ${count} GitHub stars`;
  const faceWidth = width - FACE_X * 2;

  const svg = [
    '<!-- Generated by .github/scripts/render-stars.mjs. Typeface: Inter by Rasmus Andersson, SIL OFL 1.1 (see assets/Inter-OFL.txt). -->',
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + HEIGHT + '" viewBox="0 0 ' + width + ' ' + HEIGHT + '" role="img" aria-label="' + escapeXml(title) + '" shape-rendering="crispEdges">',
    "  <title>" + escapeXml(title) + "</title>",
    "  <defs>",
    "    <style>",
    "      @font-face {",
    '        font-family: "InterMedium";',
    '        src: url(data:font/woff2;base64,' + FONTS.Medium + ') format("woff2");',
    "        font-weight: 500;",
    "        font-style: normal;",
    "      }",
    "      @font-face {",
    '        font-family: "InterSemiBold";',
    '        src: url(data:font/woff2;base64,' + FONTS.SemiBold + ') format("woff2");',
    "        font-weight: 600;",
    "        font-style: normal;",
    "      }",
    "      text { font-kerning: none; font-variant-ligatures: none; }",
    "    </style>",
    '    <clipPath id="' + sceneId + '-clip">',
    '      <rect width="' + TILE + '" height="' + TILE + '" rx="' + TILE_RADIUS + '"/>',
    "    </clipPath>",
    "  </defs>",
    '  <rect x="' + FACE_X + '" y="' + LIP_Y + '" width="' + faceWidth + '" height="' + (LIP_BOTTOM - LIP_Y) + '" rx="' + FACE_RADIUS + '" fill="' + COLORS.lip + '"/>',
    '  <rect x="' + FACE_X + '" y="' + FACE_Y + '" width="' + faceWidth + '" height="' + (FACE_BOTTOM - FACE_Y) + '" rx="' + FACE_RADIUS + '" fill="' + COLORS.face + '" stroke="' + COLORS.faceEdge + '" stroke-width="1"/>',
    "  " + bridgeTile(sceneId, variant),
    "  " + pixelStar(Math.round(starX), 15),
    '  <text x="' + titleX + '" y="' + TITLE_BASELINE + '" font-family="InterSemiBold" font-size="' + TITLE_SIZE + '" fill="' + COLORS.title + '">' + escapeXml(label) + "</text>",
    '  <text x="' + Math.round(countX * 100) / 100 + '" y="' + TITLE_BASELINE + '" font-family="InterSemiBold" font-size="' + COUNT_SIZE + '" fill="' + COLORS.count + '">' + escapeXml(count) + "</text>",
    '  <text x="' + CONTENT_X + '" y="' + DESC_BASELINE + '" font-family="InterMedium" font-size="' + DESC_SIZE + '" fill="' + COLORS.description + '">' + escapeXml(description) + "</text>",
    "</svg>",
    "",
  ].join("\n");

  await writeFile(path.join(ROOT, output), svg);
  console.log("Wrote " + output + " (" + width + "×" + HEIGHT + ")");
  console.log("  " + label + ": " + count + " stars — " + description);
}
