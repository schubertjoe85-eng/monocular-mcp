#!/usr/bin/env node
// Monocular MCP plug-in: lets Claude Code (or any MCP agent) work in Monocular Desktop on this Mac.
// It speaks MCP over stdio to the agent, and holds a small queue on 127.0.0.1:49821 that Monocular Desktop polls when
// Settings > "Connect AI agent" is on. Monocular only runs its own fixed commands; drawings and projects come back
// as data and are saved here, to MONOCULAR_OUT (default ~/Desktop/Monocular agent).
// Set up:  claude mcp add monocular -- npx -y github:schubertjoe85-eng/monocular-mcp
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import readline from "node:readline";

const PORT = 49821;
const OUT = process.env.MONOCULAR_OUT || path.join(os.homedir(), "Desktop", "Monocular agent");
const log = (...a) => process.stderr.write("[monocular-mcp] " + a.join(" ") + "\n");

// ---- the queue Monocular polls -------------------------------------------------------------------------------------
const queue = [], waiting = [], pending = new Map();
let lastPoll = 0, nextId = 1, portError = null;
function hand(job){ const w = waiting.shift(); if (w) w(job); else queue.push(job); }
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, body) => { res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }); res.end(JSON.stringify(body)); };
  if (req.method === "OPTIONS") return send(204, {});
  if (req.method === "GET" && u.pathname === "/next") {
    lastPoll = Date.now();
    if (queue.length) return send(200, queue.shift());
    let done = false;
    const w = job => { if (!done) { done = true; clearTimeout(timer); send(200, job); } };
    const timer = setTimeout(() => { if (!done) { done = true; const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); send(200, {}); } }, 25000);
    waiting.push(w); req.on("close", () => { if (!done) { done = true; clearTimeout(timer); const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); } });
    return;
  }
  if (req.method === "POST" && u.pathname === "/result") {
    let body = ""; req.on("data", c => body += c); req.on("end", () => {
      lastPoll = Date.now();
      const p = pending.get(u.searchParams.get("id")); if (p) { pending.delete(u.searchParams.get("id")); try { p(JSON.parse(body)); } catch (e) { p({ ok: false, error: "bad reply from Monocular" }); } }
      send(200, {});
    });
    return;
  }
  send(404, {});
});
server.on("error", e => { portError = e.code === "EADDRINUSE" ? `Port ${PORT} is already in use (another Monocular MCP session?). Close it and try again.` : String(e.message || e); log(portError); });
server.listen(PORT, "127.0.0.1");

function monocular(cmd, args = {}, timeoutMs = 180000){
  if (portError) return Promise.resolve({ ok: false, error: portError });
  if (Date.now() - lastPoll > 35000) return Promise.resolve({ ok: false, error: "Monocular Desktop isn't connected. Open Monocular Desktop, then Settings (gear) > tick \"Connect AI agent\". It connects within a few seconds." });
  const id = String(nextId++);
  return new Promise(resolve => {
    const t = setTimeout(() => { pending.delete(id); resolve({ ok: false, error: `Monocular didn't answer "${cmd}" within ${Math.round(timeoutMs / 1000)} s.` }); }, timeoutMs);
    pending.set(id, r => { clearTimeout(t); resolve(r); });
    hand({ id, cmd, args });
  });
}

// ---- saving what comes back ----------------------------------------------------------------------------------------
function savePath(name, ext){
  fs.mkdirSync(OUT, { recursive: true });
  const safe = String(name || "monocular").replace(/[^A-Za-z0-9 ._-]+/g, "").trim() || "monocular";
  let p = path.join(OUT, safe.endsWith(ext) ? safe : safe + ext), n = 2;
  while (fs.existsSync(p)) p = path.join(OUT, `${safe.replace(new RegExp(ext.replace(".", "\\.") + "$"), "")} ${n++}${ext}`);
  return p;
}
function resolveTarget(given, name, ext){
  if (!given) return savePath(name, ext);
  const p = path.resolve(given.replace(/^~(?=$|\/)/, os.homedir()));
  fs.mkdirSync(path.dirname(p), { recursive: true }); return p;
}
const dataUrlParts = u => { const m = /^data:([^;]+);base64,(.*)$/s.exec(u || ""); return m ? { mime: m[1], b64: m[2] } : null; };
function saveDataUrl(u, target){ const d = dataUrlParts(u); if (!d) throw new Error("no file data came back"); fs.writeFileSync(target, Buffer.from(d.b64, "base64")); return d; }

// ---- the tools -----------------------------------------------------------------------------------------------------
const SKETCH_HELP = `A Monocular sketch is { items: [...] }, the same items the sketch pad's tools make. Metres. Plan coordinates [x, y]
with y DOWN the page (negative y is up the page). f = floor (0 ground, 1 first...; floors are 2.7 m apart). Items:
- wall:   { t:"wall", f, pts:[[x1,y1],[x2,y2]], th:0.27 }   (closed rooms = walls meeting end to end; th = thickness)
- window: { t:"window", f, pts:[a,b] on a wall line, style:"sliding|awning|casement|fixed|dhung|louvre", h, sill, side:1 }
- door:   { t:"door", f, pts:[a,b] on a wall line, style:"hinged|double|glass|french|entry|sliding|cavity|bifold|barn|garage|roller", side:1|-1 (swing), h:2.04 }
- slab:   { t:"slab", f, pts:[a,b], style:"suspended|deck|paving|roof" , bal?:true, balStyle?:"glass|solid" } one edge per item; a closed loop of edges makes a slab/terrace
- stair:  { t:"stair", f, c:[x,y], pts:[c,c], rot:0|90|180|270 (rot 0 climbs toward +x), type:"straight|dogleg|L|spiral", w:0.95, to:1 } (cuts the floor above on BUILD)
- col:    { t:"col", f, c:[x,y], pts:[c,c], s:size, round:false, mat:"masonry|concrete|steel|timber", h }
- text:   { t:"text", f, c:[x,y], pts:[c,c], text:"BED 1", area:true } (room name; area:true adds its m²)
- obj:    { t:"obj", f, key, c:[x,y], pts:[c,c], rot, w, d, h } furniture etc. Keys: queen king single bedside robe sofa3 sofa2 armchair coffee dining6 dining4 chair desk tvunit island wc basin vanity shower bath tub ksink hwu fridge washer dryer dw cooktop oven tv ac car tank bbq outdoor bins gum shade frangipani palm pine
Optional sketch.finishes: { slab, roof, wall, iwall, col, stair, frame, door, glass } as "#RRGGBB" colours for the built model.`;
const obj = (props = {}, required = []) => ({ type: "object", properties: props, required, additionalProperties: false });
const TOOLS = [
  { name: "monocular_status", description: "What is open in Monocular Desktop: model, site, units, sketch summary, number of paper sheets.", inputSchema: obj(), run: () => monocular("status") },
  { name: "monocular_get_sketch", description: "Read the current plan sketch (all floors). " + SKETCH_HELP, inputSchema: obj(), run: () => monocular("get_sketch") },
  { name: "monocular_set_sketch", description: "Replace the whole plan sketch. Then call monocular_build to make the 3D model. " + SKETCH_HELP, inputSchema: obj({ sketch: { type: "object", description: "{ items: [...], finishes?: {...} }" } }, ["sketch"]), run: a => monocular("set_sketch", a) },
  { name: "monocular_add_items", description: "Add items (walls, doors, windows, furniture...) to the current sketch. Then monocular_build. " + SKETCH_HELP, inputSchema: obj({ items: { type: "array", items: { type: "object" } } }, ["items"]), run: a => monocular("add_items", a) },
  { name: "monocular_remove_items", description: "Remove sketch items by id, or every item on a floor and/or of given types (e.g. floor 1, types [\"obj\"]).", inputSchema: obj({ ids: { type: "array", items: { type: "string" } }, floor: { type: "integer" }, types: { type: "array", items: { type: "string" } } }), run: a => monocular("remove_items", a) },
  { name: "monocular_build", description: "BUILD: make (or update) the 3D model from the sketch, exactly as the sketch pad's BUILD button does.", inputSchema: obj(), run: () => monocular("build") },
  { name: "monocular_set_site", description: "Place the model on a real site: an address or \"lat, lng\". Loads satellite ground, terrain, neighbours and trees.", inputSchema: obj({ address: { type: "string" } }, ["address"]), run: a => monocular("set_site", a, 240000) },
  { name: "monocular_set_north", description: "Turn the model on its site (degrees).", inputSchema: obj({ degrees: { type: "number" } }, ["degrees"]), run: a => monocular("set_north", a) },
  { name: "monocular_set_units", description: "Units on drawings: metric (mm, 1:N) or imperial (feet-inches, US scales).", inputSchema: obj({ units: { type: "string", enum: ["metric", "imperial"] } }, ["units"]), run: a => monocular("set_units", a) },
  { name: "monocular_plan_image", description: "Draw a floor plan from the model (cut walls black, furniture, stairs) and save it as PNG. Returns the image.", inputSchema: obj({ floor: { type: "integer", description: "0 ground, 1 first..." }, show_site: { type: "boolean" }, save_as: { type: "string", description: "file path; default ~/Desktop/Monocular agent/plan floor N.png" } }),
    run: async a => fileResult(await monocular("plan_image", a), a.save_as, `plan floor ${a.floor || 0}`, ".png") },
  { name: "monocular_elevation_image", description: "Draw an elevation (N, E, S or W side) and save it as PNG. Returns the image.", inputSchema: obj({ side: { type: "string", enum: ["N", "E", "S", "W"] }, save_as: { type: "string" } }, ["side"]),
    run: async a => fileResult(await monocular("elevation_image", a), a.save_as, `elevation ${a.side}`, ".png") },
  { name: "monocular_view_image", description: "Capture the 3D view (optionally from camera [x,y,z] looking at target [x,y,z], metres, y up) and save it as JPEG.", inputSchema: obj({ camera: { type: "array", items: { type: "number" } }, target: { type: "array", items: { type: "number" } }, save_as: { type: "string" } }),
    run: async a => fileResult(await monocular("view_image", a), a.save_as, "3D view", ".jpg") },
  { name: "monocular_update_sheets", description: "Redraw every drawing on the paper sheets from the current model, and every title block.", inputSchema: obj(), run: () => monocular("update_sheets", {}, 300000) },
  { name: "monocular_export_sheets_pdf", description: "Export all paper sheets (the drawing set) as one PDF.", inputSchema: obj({ save_as: { type: "string" } }),
    run: async a => fileResult(await monocular("sheets_pdf", a, 600000), a.save_as, "Monocular sheets", ".pdf", "pdf") },
  { name: "monocular_save_project", description: "Save the whole project (model, sketch, site, sheets) as a .monocular file.", inputSchema: obj({ save_as: { type: "string" } }),
    run: async a => { const r = await monocular("get_project"); if (!r.ok) return r; const p = resolveTarget(a.save_as, r.result.project.name || "project", ".monocular"); fs.writeFileSync(p, JSON.stringify(r.result.project)); return { ok: true, result: { saved: p } }; } },
  { name: "monocular_open_project", description: "Open a .monocular project file in Monocular Desktop.", inputSchema: obj({ path: { type: "string" } }, ["path"]),
    run: async a => { const p = path.resolve(a.path.replace(/^~(?=$|\/)/, os.homedir())); return monocular("open_project", { project: JSON.parse(fs.readFileSync(p, "utf8")) }, 300000); } },
];
function fileResult(r, saveAs, name, ext, key = "image"){
  if (!r.ok) return r;
  const target = resolveTarget(saveAs, name, ext), d = saveDataUrl(r.result[key], target);
  const { [key]: _drop, ...rest } = r.result;
  return { ok: true, result: { saved: target, ...rest }, image: key === "image" ? d : null };
}

// ---- MCP over stdio ------------------------------------------------------------------------------------------------
const write = m => process.stdout.write(JSON.stringify(m) + "\n");
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", async line => {
  let m; try { m = JSON.parse(line); } catch { return; }
  const reply = result => write({ jsonrpc: "2.0", id: m.id, result }), fail = (code, message) => write({ jsonrpc: "2.0", id: m.id, error: { code, message } });
  if (m.method === "initialize") return reply({ protocolVersion: (m.params && m.params.protocolVersion) || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "monocular", version: "0.2.0" },
    instructions: "Drives Monocular Desktop on this Mac (sketch a plan, build the 3D model, place it on its site, draw plans and elevations, export the sheet set). Monocular must be open with Settings > Connect AI agent ticked. Start with monocular_status." });
  if (m.method === "ping") return reply({});
  if (m.method === "tools/list") return reply({ tools: TOOLS.map(({ run, ...t }) => t) });
  if (m.method === "tools/call") {
    const t = TOOLS.find(x => x.name === (m.params && m.params.name));
    if (!t) return fail(-32602, "Unknown tool");
    let r; try { r = await t.run((m.params && m.params.arguments) || {}); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    const content = [{ type: "text", text: r.ok ? JSON.stringify(r.result ?? null, null, 1) : "Error: " + r.error }];
    if (r.ok && r.image && r.image.b64.length < 6e6) content.push({ type: "image", data: r.image.b64, mimeType: r.image.mime });
    return reply({ content, isError: !r.ok });
  }
  if (m.id !== undefined) fail(-32601, "Method not found");
});
rl.on("close", () => process.exit(0));
