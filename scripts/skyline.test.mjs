import test from "node:test";
import assert from "node:assert/strict";
import { countWeeks, periodFor, refreshMarkdown, render, stillImage } from "./skyline.mjs";

const range = periodFor(new Date("2027-01-04T03:17:00Z"));
const repo = (visibility, nodes) => ({
  repository: { visibility },
  contributions: { nodes, pageInfo: { hasNextPage: false } },
});
const collection = (...rows) => ({
  totalRepositoriesWithContributedCommits: rows.length,
  commitContributionsByRepository: rows,
});

test("five complete UTC weeks across a year boundary", () => {
  assert.equal(range.start, Date.parse("2026-11-30T00:00:00Z"));
  assert.equal(range.end, Date.parse("2027-01-04T00:00:00Z"));
  assert.deepEqual(periodFor(new Date("2027-01-10T23:59:59Z")), range);
  assert.equal(periodFor(new Date("2027-02-08T00:00:00Z")).start, range.end);
});

test("sum public commits across repositories and leave gaps at zero", () => {
  const first = { occurredAt: "2026-11-30T00:00:00Z", commitCount: 3 };
  const last = { occurredAt: "2027-01-03T23:59:59Z", commitCount: 5 };
  const data = collection(
    repo("PUBLIC", [first, last]),
    repo("PUBLIC", [first]),
    repo("PRIVATE", [first]),
    repo("INTERNAL", [last]),
  );
  assert.deepEqual(countWeeks(data, range), [6, 0, 0, 0, 5]);
});

test("incomplete or invalid data must not replace the published snapshot", () => {
  const row = repo("PUBLIC", []);
  const data = collection(row);
  row.contributions.pageInfo.hasNextPage = true;
  assert.throws(() => countWeeks(data, range), /Incomplete commit/);
  row.contributions.pageInfo.hasNextPage = false;
  row.contributions.nodes.push({ occurredAt: "2027-01-04T00:00:00Z", commitCount: 1 });
  assert.throws(() => countWeeks(data, range), /Invalid commit/);
  data.totalRepositoriesWithContributedCommits = 101;
  assert.throws(() => countWeeks(data, range), /Incomplete repository/);
});

test("empty weeks and cross-year dates render without invalid SVG coordinates", () => {
  const empty = render(countWeeks(collection(), range), range);
  assert.match(empty.summary, /0 public commits.*Nov 30, 2026.*Jan 3, 2027/);
  assert.doesNotMatch(empty.svg, /NaN|Infinity|undefined/);
  assert.match(empty.svg, /prefers-reduced-motion/);
});

test("repeat runs are identical and only the marked block changes", () => {
  const values = [17, 19, 39, 4, 54];
  const output = render(values, range);
  assert.deepEqual(render(values, range), output);
  assert.match(output.summary, /133 public commits/);
  assert.match(output.alt, /17, 19, 39, 4, 54/);
  const block = "<!-- skyline:start -->old<!-- skyline:end -->";
  const result = refreshMarkdown("intro\r\n" + block + "\r\nend", output);
  assert.ok(result.startsWith("intro\r\n") && result.endsWith("\r\nend"));
  assert.equal(refreshMarkdown(result, output), result);
  assert.throws(() => refreshMarkdown("missing markers", output));
  assert.throws(() => refreshMarkdown(block + block, output));
});

test("the reduced-motion fallback preserves the data without animations", () => {
  const output = render([1, 1, 2, 3, 5], range);
  const still = stillImage(output.svg);
  assert.doesNotMatch(still, /@keyframes|<style>/);
  assert.ok(still.includes(output.alt));
  assert.match(refreshMarkdown("<!-- skyline:start --><!-- skyline:end -->",output), /prefers-reduced-motion: reduce/);
});
