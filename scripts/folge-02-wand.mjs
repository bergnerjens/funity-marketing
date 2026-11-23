/**
 * Folge 2 Wand — one AutoSprite test.
 * Wilhelm: generated standing suit (pro, 3 credits).
 * Finn: uploaded crop of the existing otter sheet (free).
 * Animations: Wilhelm point + Finn idle, turbo, 5 credits each.
 *
 * Key is read from the games repo .env and never printed.
 *
 *   node scripts/folge-02-wand.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "drafts/folge-02/sprites");
const GAMES_ENV = "/home/gizmo/Data/web/funity-games/schakal-amulett/.env";
const BASE = "https://www.autosprite.io/api/v1";

const WILHELM_NAME = "Funity Wilhelm Suit";
const FINN_NAME = "Funity Finn Otter";
const WILHELM_PROMPT =
  "Single full-body 3D animated-film weasel standing upright on two legs, three-quarter view facing right. " +
  "Teal fur, white muzzle and chest, dark grey suit jacket, white shirt, red tie, white pocket square. " +
  "No glasses, no monocle. Stern brows, closed mouth. Plain flat warm beige background, one character only, " +
  "feet fully in frame, no text, no props.";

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
  if (!process.env.AUTOSPRITE_API_KEY) {
    throw new Error("AUTOSPRITE_API_KEY missing in games .env");
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function api(method, apiPath, body, { form } = {}) {
  const headers = {
    "x-api-key": process.env.AUTOSPRITE_API_KEY,
    Accept: "application/json",
  };
  let payload = undefined;
  if (form) {
    payload = form;
  } else if (body != null) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${apiPath}`, { method, headers, body: payload });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`${method} ${apiPath} invalid JSON (${res.status}): ${text.slice(0, 240)}`);
  }
  if (!res.ok) {
    const raw = data?.message || data?.error || data?.detail || data;
    const detail = typeof raw === "string" ? raw : JSON.stringify(raw)?.slice(0, 600);
    const err = new Error(`${method} ${apiPath} failed (${res.status}): ${detail}`);
    err.status = res.status;
    err.data = data;
    throw err;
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
    await sleep(4000);
  }
  throw new Error(`${label} timed out`);
}

async function listCharacters() {
  const listed = await api("GET", "/characters?limit=50");
  return listed.characters || listed.data || listed.items || [];
}

async function ensureWilhelm() {
  const items = await listCharacters();
  const existing = items.find((c) => c.name === WILHELM_NAME);
  if (existing) {
    console.log(`reuse ${WILHELM_NAME} ${existing.id}`);
    return existing.id;
  }
  console.log(`create ${WILHELM_NAME} (pro, 3 credits)`);
  const created = await api("POST", "/characters", {
    name: WILHELM_NAME,
    prompt: WILHELM_PROMPT,
    isHumanoid: true,
    quality: "pro",
    usePromptTemplate: true,
    characterDescription:
      "Teal weasel in a grey suit and red tie, no monocle, standing, Funity marketing.",
  });
  console.log(`  id ${created.id}`);
  const url = created.baseImageUrl || created.thumbnailUrl;
  if (url) {
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    fs.writeFileSync(path.join(OUT, "wilhelm-base.png"), buf);
    console.log(`  base saved (${buf.length} bytes)`);
  }
  return created.id;
}

async function ensureFinn() {
  const items = await listCharacters();
  const existing = items.find((c) => c.name === FINN_NAME);
  if (existing) {
    console.log(`reuse ${FINN_NAME} ${existing.id}`);
    return existing.id;
  }
  const imgPath = path.join(ROOT, "drafts/folge-02/crops/finn_left.png");
  console.log(`upload ${FINN_NAME} (free)`);
  const blob = new Blob([fs.readFileSync(imgPath)], { type: "image/png" });
  const form = new FormData();
  form.append("name", FINN_NAME);
  form.append("image", blob, "finn.png");
  form.append("isHumanoid", "true");
  form.append(
    "characterDescription",
    "Brown otter in a teal sweater and jeans, holding a tablet. Funity marketing.",
  );
  const created = await api("POST", "/characters", null, { form });
  console.log(`  id ${created.id}`);
  return created.id;
}

async function generateCustom(characterId, name, prompt, label) {
  console.log(`animate ${label} custom/${name} (turbo reference, rawPrompt, 5 credits)`);
  const res = await api("POST", `/characters/${characterId}/spritesheets`, {
    animations: [{ kind: "custom", name, prompt, rawPrompt: true }],
    videoTier: "turbo",
    turboMode: "reference",
    frameCount: 25,
    frameSize: 512,
    removeBg: "default",
    withSound: false,
  });
  console.log(`  creditsUsed ${res.creditsUsed ?? "?"}`);
  if (Array.isArray(res.failed) && res.failed.length) {
    throw new Error(`${label} rejected: ${JSON.stringify(res.failed).slice(0, 400)}`);
  }
  const wf = (res.workflows || [])[0];
  const jobId = wf?.jobId || res.jobId;
  if (!jobId) throw new Error(`${label}: no job id ${JSON.stringify(res).slice(0, 400)}`);
  await waitForJob(jobId, label);
  return jobId;
}

async function generateOne(characterId, kind, label) {
  console.log(`animate ${label} ${kind} (turbo, 5 credits)`);
  const res = await api("POST", `/characters/${characterId}/spritesheets`, {
    animations: [{ kind }],
    videoTier: "turbo",
    turboMode: "reference",
    frameCount: 25,
    frameSize: 512,
    removeBg: "default",
    withSound: false,
  });
  console.log(`  creditsUsed ${res.creditsUsed ?? "?"}`);
  if (Array.isArray(res.failed) && res.failed.length) {
    throw new Error(`${label} rejected: ${JSON.stringify(res.failed).slice(0, 400)}`);
  }
  const wf = (res.workflows || [])[0];
  const jobId = wf?.jobId || res.jobId;
  if (!jobId) throw new Error(`${label}: no job id ${JSON.stringify(res).slice(0, 400)}`);
  await waitForJob(jobId, label);
  return jobId;
}

function pickUrl(payload) {
  if (!payload || typeof payload !== "object") return null;
  for (const k of ["sheetUrl", "sheet_url", "spritesheetUrl", "pngUrl", "imageUrl", "url"]) {
    if (typeof payload[k] === "string" && payload[k].startsWith("http")) return payload[k];
  }
  return null;
}

async function downloadSheet(characterId, kind, stem) {
  const listed = await api("GET", `/characters/${characterId}/spritesheets`);
  const sheets = listed.spritesheets || listed.data || listed.items || [];
  const ok = sheets.filter((s) => s.status !== "failed");
  const sheet =
    [...ok].reverse().find((s) => s.kind === kind) ||
    [...ok].reverse().find((s) => s.name && String(s.name).toLowerCase().includes(kind)) ||
    ok[ok.length - 1];
  if (!sheet) {
    throw new Error(`no ${kind} sheet. have: ${sheets.map((s) => `${s.kind}:${s.name || ""}`).join(",")}`);
  }
  console.log(`  using sheet ${sheet.id} kind=${sheet.kind} name=${sheet.name || ""}`);
  const full = await api("GET", `/spritesheets/${sheet.id}`);
  const url = pickUrl(full);
  if (!url) throw new Error(`no sheet url for ${sheet.id}`);
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  fs.writeFileSync(path.join(OUT, `${stem}.png`), buf);
  const meta = { ...full };
  delete meta.sheetUrl;
  delete meta.atlasUrl;
  delete meta.audioUrl;
  fs.writeFileSync(path.join(OUT, `${stem}.json`), JSON.stringify(meta, null, 2));
  if (full.atlasUrl) {
    const atlas = Buffer.from(await (await fetch(full.atlasUrl)).arrayBuffer());
    fs.writeFileSync(path.join(OUT, `${stem}.atlas.json`), atlas);
  }
  console.log(`saved ${stem}.png ${buf.length} bytes frames=${full.frameCount} ${full.frameWidth}x${full.frameHeight}`);
}

async function downloadByName(characterId, name, stem) {
  const listed = await api("GET", `/characters/${characterId}/spritesheets`);
  const sheets = listed.spritesheets || listed.data || listed.items || [];
  const sheet = [...sheets].reverse().find((s) => s.name === name && s.status !== "failed");
  if (!sheet) {
    throw new Error(`no sheet named ${name}. have: ${sheets.map((s) => s.name).join(",")}`);
  }
  console.log(`  using sheet ${sheet.id} name=${sheet.name}`);
  const full = await api("GET", `/spritesheets/${sheet.id}`);
  const url = pickUrl(full);
  if (!url) throw new Error(`no sheet url for ${sheet.id}`);
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  fs.writeFileSync(path.join(OUT, `${stem}.png`), buf);
  const meta = { ...full };
  delete meta.sheetUrl;
  delete meta.atlasUrl;
  delete meta.audioUrl;
  fs.writeFileSync(path.join(OUT, `${stem}.json`), JSON.stringify(meta, null, 2));
  if (full.atlasUrl) {
    const atlas = Buffer.from(await (await fetch(full.atlasUrl)).arrayBuffer());
    fs.writeFileSync(path.join(OUT, `${stem}.atlas.json`), atlas);
  }
  console.log(`saved ${stem}.png ${buf.length} bytes frames=${full.frameCount}`);
}

async function main3d() {
  loadKey();
  fs.mkdirSync(OUT, { recursive: true });
  const account = await api("GET", "/account");
  console.log(`credits before: ${account.credits}`);
  const ids = JSON.parse(fs.readFileSync(path.join(OUT, "ids.json"), "utf8"));
  const wilhelmPrompt =
    "The same 3D animated-film weasel from the reference image. Keep the teal fur, grey suit, white shirt, red tie, and the same 3D lighting and materials. " +
    "He raises one arm and points to the right, then holds the point. No flat illustration, no ink outline, no second character, no text, empty background.";
  const finnPrompt =
    "The same 3D animated-film otter from the reference image. Keep the brown fur, teal sweater, jeans, tablet, and the same 3D lighting. " +
    "Gentle idle sway, mouth closed. No flat illustration, no ink outline, no second character, no text, empty background.";
  await generateCustom(ids.wilhelmId, "Point 3D", wilhelmPrompt, "wilhelm-3d");
  await generateCustom(ids.finnId, "Idle 3D", finnPrompt, "finn-3d");
  await downloadByName(ids.wilhelmId, "Point 3D", "wilhelm-3d");
  await downloadByName(ids.finnId, "Idle 3D", "finn-3d");
  const after = await api("GET", "/account");
  console.log(`credits after: ${after.credits}`);
}

async function main() {
  loadKey();
  fs.mkdirSync(OUT, { recursive: true });
  const account = await api("GET", "/account");
  console.log(`credits before: ${account.credits}`);
  if ((account.credits ?? 0) < 13) {
    throw new Error(`need about 13 credits, have ${account.credits}`);
  }
  const wilhelmId = await ensureWilhelm();
  const finnId = await ensureFinn();
  fs.writeFileSync(
    path.join(OUT, "ids.json"),
    JSON.stringify({ wilhelmId, finnId }, null, 2),
  );

  const have = async (id, kind) => {
    const listed = await api("GET", `/characters/${id}/spritesheets`);
    const sheets = listed.spritesheets || [];
    return sheets.some(
      (s) =>
        (s.kind === kind || s.kind === "custom" || (s.name && String(s.name).toLowerCase().includes(kind))) &&
        s.status !== "failed" &&
        (s.status === "succeeded" || s.frameCount || s.sheetUrl),
    );
  };

  if (!(await have(wilhelmId, "point"))) {
    await generateOne(wilhelmId, "point", "wilhelm-point");
  } else {
    console.log("reuse wilhelm point sheet");
  }
  if (!(await have(finnId, "idle"))) {
    await generateOne(finnId, "idle", "finn-idle");
  } else {
    console.log("reuse finn idle sheet");
  }

  await downloadSheet(wilhelmId, "point", "wilhelm-point");
  await downloadSheet(finnId, "idle", "finn-idle");
  const after = await api("GET", "/account");
  console.log(`credits after: ${after.credits}`);
}

const run = process.argv.includes("--3d") ? main3d : main;
run().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
