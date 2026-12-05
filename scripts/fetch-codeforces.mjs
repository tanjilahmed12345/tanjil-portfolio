// Codeforces rating snapshot fetcher (spec 8.5). Node >= 22, global fetch, no dependencies.
//
//   node scripts/fetch-codeforces.mjs                    fetch, validate, write the snapshot
//   node scripts/fetch-codeforces.mjs --strict           exit 1 on any failure (default: warn, exit 0)
//   node scripts/fetch-codeforces.mjs --if-env=CF_REFRESH  exit 0 immediately unless that env var is "1"
//
// On ANY failure the committed snapshot is left untouched. The file is written atomically
// (temp file + rename).
import { readFileSync, renameSync, writeFileSync, existsSync, rmSync } from "node:fs";
import http from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HANDLE = "tanjil-ahmed";
const OUT_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "src",
  "content",
  "codeforces-rating.json",
);
const TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const ifEnv = args.find((a) => a.startsWith("--if-env="))?.slice("--if-env=".length);

if (ifEnv && process.env[ifEnv] !== "1") {
  process.exit(0);
}

// Node's fetch ignores HTTP(S)_PROXY unless asked; honour it when the runtime supports it so a
// dead proxy really does mean "offline" (used by the offline check in T2 acceptance criterion 7).
if (
  (process.env.HTTPS_PROXY || process.env.https_proxy) &&
  typeof http.setGlobalProxyFromEnv === "function"
) {
  http.setGlobalProxyFromEnv();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchApi(path) {
  const url = `https://codeforces.com/api/${path}`;
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (body?.status !== "OK") throw new Error(`API status ${String(body?.status)}`);
      return body.result;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) await sleep(attempt * 1000);
    }
  }
  const cause = lastError?.cause?.code ?? lastError?.cause?.message;
  throw new Error(
    `${path}: ${lastError instanceof Error ? lastError.message : String(lastError)}${cause ? ` (${cause})` : ""}`,
  );
}

const isFiniteNumber = (v) => typeof v === "number" && Number.isFinite(v);

function buildSnapshot(ratingResult, infoResult) {
  if (!Array.isArray(ratingResult) || ratingResult.length === 0) {
    throw new Error("user.rating returned an empty or non-array result");
  }
  if (!Array.isArray(infoResult) || infoResult.length === 0) {
    throw new Error("user.info returned an empty or non-array result");
  }
  const info = infoResult[0];

  const contests = ratingResult.map((c, index) => {
    const change = {
      contestId: c.contestId,
      contestName: c.contestName,
      rank: c.rank,
      t: c.ratingUpdateTimeSeconds,
      oldRating: c.oldRating,
      newRating: c.newRating,
    };
    if (typeof change.contestName !== "string" || change.contestName === "") {
      throw new Error(`contest #${index + 1} has no name`);
    }
    for (const key of ["contestId", "rank", "t", "oldRating", "newRating"]) {
      if (!isFiniteNumber(change[key])) {
        throw new Error(`contest #${index + 1} has a non-finite ${key}`);
      }
    }
    return change;
  });

  for (let i = 1; i < contests.length; i++) {
    if (contests[i].t < contests[i - 1].t) {
      throw new Error(`contest times decrease at index ${i}`);
    }
  }
  for (const key of ["rating", "maxRating"]) {
    if (!isFiniteNumber(info[key])) throw new Error(`user.info ${key} is not a finite number`);
  }
  for (const key of ["rank", "maxRank"]) {
    if (typeof info[key] !== "string" || info[key] === "") {
      throw new Error(`user.info ${key} is missing`);
    }
  }

  return {
    handle: HANDLE,
    fetchedAt: new Date().toISOString(),
    rank: info.rank,
    maxRank: info.maxRank,
    rating: info.rating,
    maxRating: info.maxRating,
    contests,
  };
}

function summarise(snapshot) {
  if (!snapshot?.contests?.length) return "none";
  const { contests } = snapshot;
  return `${contests.length} contests, ${contests[0].newRating} -> ${contests.at(-1).newRating}, max ${snapshot.maxRating}, rank ${snapshot.rank}`;
}

function readExisting() {
  try {
    return JSON.parse(readFileSync(OUT_FILE, "utf8"));
  } catch {
    return null;
  }
}

async function main() {
  const [ratingResult, infoResult] = await Promise.all([
    fetchApi(`user.rating?handle=${HANDLE}`),
    fetchApi(`user.info?handles=${HANDLE}`),
  ]);
  const snapshot = buildSnapshot(ratingResult, infoResult);
  const existing = readExisting();
  const previousCount = Array.isArray(existing?.contests) ? existing.contests.length : 0;
  if (snapshot.contests.length < previousCount) {
    // Rating history is append-only, so fewer contests than before means a truncated response.
    throw new Error(
      `fetched ${snapshot.contests.length} contests but the existing snapshot has ${previousCount} (history is append-only; refusing to overwrite)`,
    );
  }
  const before = summarise(existing);

  const tmp = `${OUT_FILE}.tmp`;
  try {
    writeFileSync(tmp, `${JSON.stringify(snapshot, null, 2)}\n`);
    renameSync(tmp, OUT_FILE);
  } finally {
    if (existsSync(tmp)) rmSync(tmp, { force: true });
  }
  console.log(`fetch-codeforces: before: ${before}`);
  console.log(`fetch-codeforces: after:  ${summarise(snapshot)}`);
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.warn(`fetch-codeforces: warning: ${message}. The committed snapshot was left untouched.`);
  process.exit(strict ? 1 : 0);
}
