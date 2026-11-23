/**
 * Build Wilhelm's AutoSprite GLB (50 credits) and download it locally.
 * Key from games .env — never printed.
 *
 *   node scripts/folge-02-wilhelm-3d.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "folge-02/assets/models");
const IDS = path.join(ROOT, "drafts/folge-02/sprites/ids.json");
const GAMES_ENV = "/home/gizmo/Data/web/funity-games/schakal-amulett/.env";
const BASE = "https://www.autosprite.io/api/v1";

function loadKey() {
  const raw = fs.readFileSync(GAMES_ENV, "utf8");
  for (const line of raw.split(/\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#") || !t.startsWith("AUTOSPRITE_API_KEY=")) continue;
    let v = t.slice(t.indexOf("=") + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    process.env.AUTOSPRITE_API_KEY = v;
  }
  if (!process.env.AUTOSPRITE_API_KEY) throw new Error("AUTOSPRITE_API_KEY missing");
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function api(method, apiPath, body) {
  const headers = {
    "x-api-key": process.env.AUTOSPRITE_API_KEY,
    Accept: "application/json",
  };
  if (body != null) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${apiPath}`, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`${method} ${apiPath} bad JSON (${res.status}): ${text.slice(0, 240)}`);
  }
  if (!res.ok) {
    const detail = data?.message || data?.error || data?.detail || JSON.stringify(data);
    throw new Error(`${method} ${apiPath} failed (${res.status}): ${detail}`);
  }
  return data;
}

async function waitForJob(jobId, label) {
  const started = Date.now();
  while (Date.now() - started < 900_000) {
    const job = await api("GET", `/jobs/${jobId}`);
    const status = job.status || job.state;
    if (status === "completed" || status === "succeeded" || status === "done") {
      console.log(`\n  ${label} ${status}`);
      return job;
    }
    if (status === "failed" || status === "error") {
      throw new Error(`${label} failed: ${job.error || job.message || status}`);
    }
    process.stdout.write(".");
    await sleep(5000);
  }
  throw new Error(`${label} timed out`);
}

async function main() {
  loadKey();
  fs.mkdirSync(OUT, { recursive: true });
  const { wilhelmId } = JSON.parse(fs.readFileSync(IDS, "utf8"));
  const before = await api("GET", "/account");
  console.log(`credits before: ${before.credits}`);
  console.log(`wilhelm ${wilhelmId}`);

  let state = await api("GET", `/characters/${wilhelmId}/3d-model`);
  console.log(`3d status: ${state.status} hasModel=${state.hasModel}`);

  if (state.status === "not_started" || (!state.hasModel && state.status !== "generating")) {
    console.log("POST 3d-model (50 credits)…");
    const created = await api("POST", `/characters/${wilhelmId}/3d-model`, {
      prompt:
        "Teal weasel in a grey suit and red tie, standing, no monocle, Pixar-quality fur and fabric.",
    });
    console.log(`  job ${created.jobId} creditsUsed ${created.creditsUsed}`);
    await waitForJob(created.jobId, "wilhelm-3d-build");
  } else if (state.status === "generating" && state.activeJobId) {
    console.log(`resume job ${state.activeJobId}`);
    await waitForJob(state.activeJobId, "wilhelm-3d-build");
  } else {
    console.log("model already ready");
  }

  state = await api("GET", `/characters/${wilhelmId}/3d-model`);
  const url = state.riggedModelUrl || state.modelUrl;
  if (!url) throw new Error(`no model url: ${JSON.stringify(state).slice(0, 500)}`);
  console.log(`unlocked: ${(state.unlockedAnimations || []).join(",") || "(none)"}`);

  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  const outPath = path.join(OUT, "wilhelm.glb");
  fs.writeFileSync(outPath, buf);
  fs.writeFileSync(
    path.join(OUT, "wilhelm-3d-meta.json"),
    JSON.stringify(
      {
        characterId: wilhelmId,
        unlockedAnimations: state.unlockedAnimations || [],
        bytes: buf.length,
      },
      null,
      2,
    ),
  );
  console.log(`saved ${outPath} (${buf.length} bytes)`);
  const after = await api("GET", "/account");
  console.log(`credits after: ${after.credits}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
