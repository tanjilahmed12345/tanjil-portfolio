// Placeholder so `npm run prebuild` resolves. The real snapshot fetcher (spec 8.5) arrives in T2.
// Default builds are offline: exit 0 immediately unless CF_REFRESH=1 is set with --if-env.
if (process.argv.includes("--if-env=CF_REFRESH") && process.env.CF_REFRESH !== "1") {
  process.exit(0);
}
console.warn(
  "fetch-codeforces: not implemented yet (T2); leaving the committed snapshot untouched.",
);
