#!/usr/bin/env node
// Renders one star badge per repo for the profile README.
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

// A compact palette sampled from the bridge reference: cobalt sky, coral,
// faded cloud, deck cream, deep water, and near-black outlines.
const COLORS = {
  ink: "#201b20",
  sky: "#668fba",
  skyLight: "#8eacc9",
  water: "#315f88",
  waterLight: "#7392ac",
  cloud: "#d4b9b6",
  sunset: "#efb79f",
  coral: "#e66a3f",
  coralLight: "#f28a55",
  deck: "#e8e8e3",
  paper: "#f0d1b9",
  title: "#203246",
  description: "#405d74",
  count: "#203246",
};

const HEIGHT = 58;
const MARGIN = 6;
const ART_X = 11;
const ART_Y = 7;
const ART_WIDTH = 42;
const ART_HEIGHT = 44;
const CONTENT_X = 64;
const CONTENT_RIGHT_PAD = 14;
const CONTENT_MIN_WIDTH = 304;
const STAR = 8;
const GAP_STAR_COUNT = 5;
const GAP_TITLE_GROUP = 10;
const DESC_SIZE = 10.5;
const COUNT_SIZE = 12;
const TITLE_BASELINE = 23;
const DESC_BASELINE = 43;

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

const PIXEL_GLYPHS = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
};

function pixelTextWidth(text, scale = 2) {
  return (text.length * 6 - 1) * scale;
}

function pixelText(text, x, y, scale = 2) {
  let cursor = x;
  const blocks = [];
  for (const character of text.toUpperCase()) {
    const glyph = PIXEL_GLYPHS[character];
    if (!glyph) throw new Error("No pixel glyph for " + JSON.stringify(character));
    glyph.forEach((row, rowIndex) => {
      let columnIndex = 0;
      while (columnIndex < row.length) {
        if (row[columnIndex] !== "#") {
          columnIndex += 1;
          continue;
        }
        const start = columnIndex;
        while (row[columnIndex] === "#") columnIndex += 1;
        blocks.push(
          '<rect x="' + (cursor + start * scale) + '" y="' + (y + rowIndex * scale) +
            '" width="' + ((columnIndex - start) * scale) + '" height="' + scale + '"/>',
        );
      }
    });
    cursor += 6 * scale;
  }
  return '<g fill="' + COLORS.title + '" shape-rendering="crispEdges">' + blocks.join("") + "</g>";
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
  return '<g fill="' + COLORS.coral + '" shape-rendering="crispEdges">' + pixels + "</g>";
}

function bridgeScene(patternId, variant) {
  const parts = [
    '<rect x="' + ART_X + '" y="' + ART_Y + '" width="' + ART_WIDTH + '" height="' + ART_HEIGHT + '" fill="' + COLORS.sky + '"/>',
    '<rect x="' + ART_X + '" y="' + ART_Y + '" width="' + ART_WIDTH + '" height="20" fill="url(#' + patternId + ')"/>',
    '<rect x="11" y="19" width="13" height="4" fill="' + COLORS.cloud + '"/>',
    '<rect x="34" y="20" width="13" height="4" fill="' + COLORS.cloud + '"/>',
    '<rect x="11" y="25" width="42" height="7" fill="' + COLORS.sunset + '"/>',
    '<rect x="11" y="27" width="9" height="2" fill="' + COLORS.coralLight + '"/>',
    '<rect x="44" y="29" width="9" height="2" fill="' + COLORS.cloud + '"/>',
    '<path d="M11 32h2v-2h2v-2h2v-3h2v-2h2v-3h2v14 M53 32h-2v-2h-2v-2h-2v-3h-2v-2h-2v-3h-2v14" fill="none" stroke="' + COLORS.ink + '" stroke-width="1" shape-rendering="crispEdges"/>',
    '<rect x="17" y="25" width="1" height="7" fill="' + COLORS.ink + '"/>',
    '<rect x="27" y="24" width="1" height="8" fill="' + COLORS.ink + '"/>',
    '<rect x="36" y="24" width="1" height="8" fill="' + COLORS.ink + '"/>',
    '<rect x="49" y="28" width="1" height="4" fill="' + COLORS.ink + '"/>',
    '<rect x="19" y="11" width="8" height="25" fill="' + COLORS.ink + '"/>',
    '<rect x="20" y="12" width="6" height="22" fill="' + COLORS.coral + '"/>',
    '<rect x="20" y="12" width="6" height="3" fill="' + COLORS.coralLight + '"/>',
    '<rect x="21" y="18" width="4" height="3" fill="' + COLORS.sky + '"/>',
    '<rect x="21" y="25" width="4" height="4" fill="' + COLORS.sky + '"/>',
    '<rect x="38" y="11" width="8" height="25" fill="' + COLORS.ink + '"/>',
    '<rect x="39" y="12" width="6" height="22" fill="' + COLORS.coral + '"/>',
    '<rect x="39" y="12" width="6" height="3" fill="' + COLORS.coralLight + '"/>',
    '<rect x="40" y="18" width="4" height="3" fill="' + COLORS.sky + '"/>',
    '<rect x="40" y="25" width="4" height="4" fill="' + COLORS.sky + '"/>',
    '<rect x="18" y="11" width="10" height="2" fill="' + COLORS.ink + '"/>',
    '<rect x="37" y="11" width="10" height="2" fill="' + COLORS.ink + '"/>',
    '<rect x="11" y="32" width="42" height="2" fill="' + COLORS.ink + '"/>',
    '<rect x="11" y="34" width="42" height="3" fill="' + COLORS.deck + '"/>',
    '<rect x="11" y="37" width="42" height="1" fill="' + COLORS.coral + '"/>',
    '<rect x="11" y="38" width="42" height="13" fill="' + COLORS.water + '"/>',
    '<rect x="11" y="38" width="42" height="13" fill="url(#' + patternId + ')" opacity="0.48"/>',
    '<rect x="21" y="39" width="2" height="9" fill="' + COLORS.coral + '"/>',
    '<rect x="41" y="39" width="2" height="9" fill="' + COLORS.coral + '"/>',
    '<rect x="25" y="45" width="10" height="2" fill="' + COLORS.waterLight + '"/>',
  ];

  if (variant === "scm") {
    parts.push(
      '<path d="M13 10h6v1h-5v4h-1z M51 10h-6v1h5v4h1z M13 49h6v-1h-5v-4h-1z M51 49h-6v-1h5v-4h1z" fill="' + COLORS.deck + '" shape-rendering="crispEdges"/>',
    );
  } else {
    parts.push(
      '<rect x="31" y="13" width="2" height="16" fill="' + COLORS.ink + '" opacity="0.8"/>',
      '<rect x="32" y="14" width="1" height="14" fill="' + COLORS.deck + '"/>',
      '<rect x="30" y="18" width="4" height="2" fill="' + COLORS.coralLight + '"/>',
      '<rect x="31" y="30" width="3" height="2" fill="' + COLORS.deck + '"/>',
    );
  }

  return '<g shape-rendering="crispEdges">' + parts.join("") + "</g>";
}

const counts = await Promise.all(REPOS.map(({ repo }) => getStars(repo)));
const cards = REPOS.map((repo, index) => {
  const count = new Intl.NumberFormat("en-US").format(counts[index]);
  const titleWidth = pixelTextWidth(repo.label);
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

// Equal-width scene cards read as a deliberate pair beside one another.
const width = Math.ceil(
  Math.max(
    CONTENT_MIN_WIDTH,
    ...cards.map(
      ({ contentWidth }) => CONTENT_X + contentWidth + CONTENT_RIGHT_PAD + MARGIN,
    ),
  ),
);

for (const { label, description, count, groupWidth, output } of cards) {
  const titleX = CONTENT_X;
  const contentRightX = width - MARGIN - CONTENT_RIGHT_PAD;
  const starX = contentRightX - groupWidth;
  const countX = starX + STAR + GAP_STAR_COUNT;
  const sceneId = output.replace(/[^a-z0-9-]/gi, "-");
  const variant = label === "SCM" ? "scm" : "airposture";
  const title = `${label} — ${description} — ${count} GitHub stars`;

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
    '    <pattern id="' + sceneId + '-dots" width="4" height="4" patternUnits="userSpaceOnUse">',
    '      <rect x="1" y="1" width="1" height="1" fill="' + COLORS.ink + '" opacity="0.34"/>',
    "    </pattern>",
    "  </defs>",
    '  <path d="M10 1H' + (width - 10) + 'V3h4v52h-4v2H10v-2H6V3h4z" fill="' + COLORS.ink + '"/>',
    '  <path d="M11 4H' + (width - 11) + 'V6h3v46h-3v2H11v-2H8V6h3z" fill="' + COLORS.paper + '"/>',
    '  <rect x="57" y="9" width="' + (width - 71) + '" height="21" fill="' + COLORS.skyLight + '"/>',
    '  <rect x="57" y="30" width="' + (width - 71) + '" height="2" fill="' + COLORS.coral + '"/>',
    '  <rect x="57" y="32" width="' + (width - 71) + '" height="19" fill="' + COLORS.deck + '"/>',
    '  <rect x="10" y="6" width="44" height="46" fill="' + COLORS.ink + '"/>',
    "  " + bridgeScene(sceneId + "-dots", variant),
    "  " + pixelStar(starX, 15),
    '  <text x="' + countX + '" y="' + TITLE_BASELINE + '" font-family="InterSemiBold" font-size="' + COUNT_SIZE + '" fill="' + COLORS.count + '">' + escapeXml(count) + "</text>",
    "  " + pixelText(label, titleX, 12),
    '  <text x="' + CONTENT_X + '" y="' + DESC_BASELINE + '" font-family="InterMedium" font-size="' + DESC_SIZE + '" fill="' + COLORS.description + '">' + escapeXml(description) + "</text>",
    "</svg>",
    "",
  ].join("\n");

  await writeFile(path.join(ROOT, output), svg);
  console.log("Wrote " + output + " (" + width + "×" + HEIGHT + ")");
  console.log("  " + label + ": " + count + " stars — " + description);
}
