import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const day = 86400000;
const week = 7 * day;
const readmeFile = new URL("../README.md", import.meta.url);
const heroFile = new URL("../assets/pixel-desk.svg", import.meta.url);
const skylineFile = new URL("../assets/commit-skyline.svg", import.meta.url);

const query = `query Skyline($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      totalRepositoriesWithContributedCommits
      commitContributionsByRepository(maxRepositories: 100) {
        repository { visibility }
        contributions(first: 100) {
          pageInfo { hasNextPage }
          nodes { occurredAt commitCount }
        }
      }
    }
  }
}`;

// Use the previous five Monday–Sunday weeks in UTC, even on manual runs.
export function periodFor(now) {
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const end = midnight - ((now.getUTCDay() + 6) % 7) * day;
  return { start: end - 5 * week, end };
}

function fetchCollection({ start, end }) {
  const iso = (n) => new Date(n).toISOString().split(".")[0] + "Z";
  const login = process.env.GITHUB_REPOSITORY_OWNER || "Saikushal185";
  const result = JSON.parse(
    execFileSync(
      "gh",
      [
        "api",
        "graphql",
        "-f",
        "query=" + query,
        "-f",
        "login=" + login,
        "-f",
        "from=" + iso(start),
        "-f",
        "to=" + iso(end - 1),
      ],
      { encoding: "utf8" },
    ),
  );
  if (result.errors?.length || !result.data?.user?.contributionsCollection)
    throw Error("Incomplete GitHub response");
  return result.data.user.contributionsCollection;
}

export function countWeeks(collection, { start }) {
  const buckets = [0, 0, 0, 0, 0];
  const rows = collection.commitContributionsByRepository;
  if (
    !Number.isInteger(collection.totalRepositoriesWithContributedCommits) ||
    collection.totalRepositoriesWithContributedCommits > rows.length ||
    rows.length > 100
  )
    throw Error("Incomplete repository list");
  for (const { repository, contributions } of rows) {
    if (repository.visibility !== "PUBLIC") continue;
    if (contributions.pageInfo.hasNextPage !== false)
      throw Error("Incomplete commit list");
    for (const { occurredAt, commitCount } of contributions.nodes) {
      const i = Math.floor((Date.parse(occurredAt) - start) / week);
      if (
        !Number.isInteger(i) ||
        i < 0 ||
        i >= buckets.length ||
        !Number.isSafeInteger(commitCount) ||
        commitCount < 0
      )
        throw Error("Invalid commit data");
      buckets[i] += commitCount;
    }
  }
  return buckets;
}

export function render(counts, { start, end }) {
  const label = (n) =>
    new Date(n).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const total = counts.reduce((sum, n) => sum + n, 0);
  const peak = Math.max(1, ...counts);
  const year = (n) => new Date(n).getUTCFullYear();
  const period =
    label(start) +
    (year(start) === year(end - 1) ? "" : ", " + year(start)) +
    " – " +
    label(end - 1) +
    ", " +
    year(end - 1);
  // Keep the artwork deterministic, including the position of each window.
  let scene = "",
    seed = 989,
    rnd = (n) =>
      Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  let rect = (x, y, w, h, col, cls = "") =>
    (scene += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col}" ${cls}/>\n`);
  let txt = (x, y, msg, size, color, anchor = "start") =>
    (scene += `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${msg}</text>\n`);
  rect(0, 0, 1000, 244, "url(#sky)");
  for (let i = 0; i < 85; i++) {
    let x = 8 + rnd(984),
      y = 6 + rnd(176);
    if (x < 350 && y < 120) continue;
    rect(x, y, 2, 2, "#a490c9");
  }
  for (let [x, y] of [
    [384, 127],
    [304, 20],
    [218, 147],
    [592, 35],
    [817, 61],
    [722, 16],
    [121, 132],
    [969, 104],
    [835, 125],
  ]) {
    rect(x, y - 4, 2, 10, "#ffe4b6");
    rect(x - 4, y, 10, 2, "#ffe4b6");
  }
  for (let [i, h] of [
    9, 9, 9, 9, 12, 12, 12, 15, 18, 24, 36, 39, 36, 30, 18,
  ].entries())
    rect(
      342 + [15, 12, 9, 6, 0, 0, 0, 0, 0, 0, 0, 3, 6, 9, 15][i],
      28 + i * 3,
      h,
      3,
      "#fff0bd",
    );
  for (let j = 0; j < 2; j++)
    for (let x = 0; x < 1000; ) {
      let w = 13 + rnd(23),
        h = 10 + rnd(51) - j * 6,
        y = 200 - h;
      let color = j ? "#3a3566" : "#554779";
      rect(x, y, w, h, color);
      if (rnd(4) == 0) rect(x + 6, y - 12, 3, 12, color);
      for (let k = x + 5; k < x + w - 3; k += 7)
        for (let l = y + 6; l < 198; l += 9)
          if (rnd(4) == 1)
            rect(k, l, 3, 4, ["#98659d", "#c5809a", "#b4789b"][rnd(3)]);
      x += w + 2 + rnd(5);
    }
  rect(0, 200, 1000, 44, "#17142e");
  rect(0, 197, 1000, 3, "#9979b8");
  txt(32, 55, total, "48", "#fff0bd");
  txt(34, 90, "PUBLIC COMMITS", 24, "#91e1d0");
  txt(34, 117, period, period.length > 24 ? 17 : 20, "#efe4ff");
  txt(34, 228, "WEEK STARTING", 18, "#d0c5eb");
  for (let i = 0; i < 5; i++) {
    let v = counts[i],
      x = 448 + i * 112,
      h = Math.round((154 * v) / peak),
      y = 200 - h;
    rect(x - 34, y, 68, h, "#161733");
    if (h > 0) rect(x - 34, y, 68, Math.min(h, 5), "#87e4d0");
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < Math.floor((h - 10) / 15); k++) {
        let on = rnd(3) > 0;
        rect(
          x - 26 + j * 14,
          184 - k * 15,
          8,
          8,
          on ? ["#ffe0a5", "#f4a28e", "#8ee2d2"][rnd(3)] : "#393659",
          on
            ? `class="lamp" style="animation-delay:${(i * 0.45 + k * 0.1 + j * 0.04).toFixed(2)}s"`
            : "",
        );
      }
    rect(x - 37, y - 32, 74, 28, "#221e43");
    txt(x, y - 10, v, v > 9999 ? 18 : 24, "#fff5d2", "middle");
    txt(x, 228, label(start + i * 7 * day), 20, "#f4ecff", "middle");
  }
  const cat = readFileSync(heroFile, "utf8")
    .replaceAll("\r\n", "\n")
    .match(/<g id="desk-cat">[\s\S]*?<\/g>/)?.[0];
  if (!cat) throw Error("Missing cat artwork in the hero");
  scene +=
    '<g transform="translate(-432 17) scale(3)" shape-rendering="crispEdges">' +
    cat +
    "</g>";
  const alt =
    "Weekly public commits, oldest to newest, shown as building heights. " +
    counts.join(", ") +
    ".";
  const summary =
    "**" +
    total +
    " public " +
    (total === 1 ? "commit" : "commits") +
    "** · " +
    period +
    " · One building per week";
  const result = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 244" font-family="Consolas,monospace" font-weight="bold" role="img" aria-label="${alt}">
<title>${total} public commits, ${period}. ${alt}</title>
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#211e42"/><stop offset=".39" stop-color="#373260"/><stop offset=".69" stop-color="#96598b"/><stop offset=".85" stop-color="#ffb389"/></linearGradient>
<clipPath id="edge"><rect width="1000" height="244" rx="8"/></clipPath></defs>
<style>@media(prefers-reduced-motion:no-preference){.lamp{animation:illuminate 8s ease-in-out infinite}@keyframes illuminate{0%,42%,100%{opacity:1}20%{opacity:.35}}}</style>
<g clip-path="url(#edge)">${scene}</g></svg>\n`;
  return { svg: result, alt, summary };
}

// Some browsers do not pass the page's motion preference into an SVG image.
export function stillImage(svg) {
  return svg.replace(/<style>[\s\S]*?<\/style>/g, "");
}

export function refreshMarkdown(markdown, { alt, summary }) {
  const block = /<!-- skyline:start -->[\s\S]*?<!-- skyline:end -->/g;
  if (markdown.match(block)?.length !== 1)
    throw Error("Expected one skyline block in README.md");
  return markdown.replace(
    block,
    `<!-- skyline:start -->
${summary}

<p>
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/commit-skyline-still.svg">
  <img src="./assets/commit-skyline.svg" width="100%" alt="${alt}">
</picture>
</p>
<!-- skyline:end -->`.replaceAll(
      "\n",
      markdown.includes("\r\n") ? "\r\n" : "\n",
    ),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const range = periodFor(new Date());
  const counts = countWeeks(fetchCollection(range), range);
  const output = render(counts, range);
  const readme = refreshMarkdown(readFileSync(readmeFile, "utf8"), output);
  writeFileSync(skylineFile, output.svg);
  for (const file of [heroFile, skylineFile]) {
    const still = new URL(file.href.replace(/\.svg$/, "-still.svg"));
    writeFileSync(still, stillImage(readFileSync(file, "utf8")));
  }
  writeFileSync(readmeFile, readme);
  console.log(output.summary, counts);
}
