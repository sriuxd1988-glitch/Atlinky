// Measures redirect latency: node scripts/bench-redirect.mjs <url> [requests] [concurrency]
const url = process.argv[2] ?? "http://localhost:4000/r/phase3-demo";
const total = Number(process.argv[3] ?? 2000);
const concurrency = Number(process.argv[4] ?? 20);

// Warm up the cache so the benchmark measures the cached path.
await fetch(url, { redirect: "manual" });

const times = [];
let next = 0;
let failures = 0;

async function worker() {
  while (next < total) {
    next++;
    const started = performance.now();
    const res = await fetch(url, { redirect: "manual" });
    times.push(performance.now() - started);
    if (res.status !== 302) failures++;
    await res.arrayBuffer();
  }
}

const began = performance.now();
await Promise.all(Array.from({ length: concurrency }, worker));
const elapsed = (performance.now() - began) / 1000;

times.sort((a, b) => a - b);
const pct = (p) =>
  times[Math.min(times.length - 1, Math.floor((p / 100) * times.length))].toFixed(1);
console.log(
  JSON.stringify({
    url,
    requests: times.length,
    concurrency,
    failures,
    p50_ms: Number(pct(50)),
    p95_ms: Number(pct(95)),
    p99_ms: Number(pct(99)),
    requests_per_sec: Math.round(times.length / elapsed),
  }),
);
