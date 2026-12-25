import { createLedger } from "../src/ledger.js";
import { createOutbox } from "../src/outbox.js";
import { WORKERS, plannedTaps, badNetwork, makeRandom } from "../src/day.js";

const $ = (id) => document.getElementById(id);
const DATE = "2026-01-05";
const START = Date.parse(`${DATE}T00:00:00Z`);
const OPEN = 7 * 60 + 45;
const CLOSE = 18 * 60;
const guard = { id: "gate-1", role: "guard" };
const hr = { id: "hr-1", role: "hr" };
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
const minuteOf = (ms) => (ms - START) / 60_000;

/* ---------- the scene ---------- */
$("scene").innerHTML = `<svg viewBox="0 0 1200 270">
<rect width="1200" height="270" fill="var(--blue)"/>
<circle id="sun" cx="120" cy="150" r="30" fill="var(--amber)"/>
<path d="M610 232V96l70-34 70 34V62l70-34 70 34V34l70-20 70 20v198z" fill="var(--ink)" opacity=".16"/>
<path d="M0 232h1200v38H0z" fill="var(--ink)" opacity=".22"/>
<g id="people"></g>
<g fill="none" stroke="var(--ink)" stroke-width="7" stroke-linecap="round"><path d="M520 232V104h118v128"/><path id="arm" d="M526 176h92" stroke="var(--amber)" stroke-width="9"/></g>
<text x="579" y="92" text-anchor="middle" style="font:700 26px Archivo,sans-serif" fill="var(--ink)">Gate 1</text>
<g transform="translate(402 74)"><rect width="78" height="136" rx="13" fill="var(--paper)" stroke="var(--ink)" stroke-width="5"/><g id="queue" fill="var(--amber)"></g><text id="qtext" x="39" y="122" text-anchor="middle" style="font:700 19px Archivo,sans-serif" fill="var(--ink)"></text></g>
<g id="signal" transform="translate(414 24)" fill="var(--ink)"><rect x="0" y="24" width="9" height="14"/><rect x="14" y="16" width="9" height="22"/><rect x="28" y="8" width="9" height="30"/><rect x="42" y="0" width="9" height="38"/></g>
<g transform="translate(1000 64)"><rect width="138" height="126" rx="4" fill="var(--deep)"/><g id="pages" stroke="var(--on-deep)" stroke-width="5" stroke-linecap="round"></g><text x="69" y="112" text-anchor="middle" style="font:700 21px Archivo,sans-serif" fill="var(--on-deep)">Ledger</text></g>
<g id="packets"></g>
<text id="time" x="1138" y="44" text-anchor="end" style="font:760 34px Archivo,sans-serif;font-stretch:112%" fill="var(--ink)">08:00</text></svg>`;
const NS = "http://www.w3.org/2000/svg";
const node = (parent, html, life) => {
  const g = document.createElementNS(NS, "g");
  g.innerHTML = html;
  parent.append(g);
  setTimeout(() => g.remove(), life);
  return g;
};
function walker(direction, tint) {
  if (still || $("people").childElementCount > 14) return;
  const [from, to] = direction === "in" ? [330, 960] : [960, 250];
  node($("people"), `<g class="walk" style="--from:${from}px;--to:${to}px"><g transform="translate(0 232) scale(${direction === "in" ? 1 : -1} 1)"><g stroke="var(--ink)" stroke-width="9" stroke-linecap="round"><path class="leg1" d="M0-38V0"/><path class="leg2" d="M0-38V0"/></g><rect x="-13" y="-80" width="26" height="46" rx="8" fill="var(--${tint})" stroke="var(--ink)" stroke-width="4"/><circle cy="-97" r="13" fill="var(--ink)"/><path d="M-15-100a15 15 0 0 1 30 0z" fill="var(--amber)"/></g></g>`, 1950);
}
function packet(kind) {
  if (still) return;
  if (kind === "lost") node($("packets"), `<rect class="packet" x="470" y="120" width="22" height="16" rx="2" fill="var(--amber)" style="--dx:210px;--dy:-90px;--end:0"/>`, 600);
  else node($("packets"), `<rect class="packet" x="470" y="120" width="22" height="16" rx="2" fill="var(--amber)" style="--dx:545px;--dy:-14px"/>`, 560);
  if (kind === "silent") setTimeout(() => node($("packets"), `<circle class="packet" cx="1000" cy="150" r="8" fill="var(--ink)" style="--dx:-250px;--dy:70px;--end:0"/>`, 600), 480);
}

/* ---------- the day ---------- */
let state;
function reset() {
  clearInterval(state?.timer);
  const ledger = createLedger({ workers: WORKERS, now: () => START + 24 * 3600_000 });
  const net = badNetwork((batch) => ledger.record(batch, guard), {
    random: makeRandom(Math.floor(Math.random() * 1e6) + 1),
    rates: () => ({ lost: +$("lost").value / 100, silent: +$("silent").value / 100 }),
  });
  let id = 0;
  const outbox = createOutbox({
    makeId: () => `tap-${++id}`,
    send: async (batch) => {
      const before = { ...net.stats };
      try {
        const results = await net.send(batch);
        packet("ok");
        return results;
      } catch (error) {
        packet(net.stats.lost > before.lost ? "lost" : "silent");
        throw error;
      }
    },
  });
  state = { ledger, net, outbox, taps: plannedTaps(4), next: 0, minute: OPEN, timer: null, done: false };
  $("run").textContent = "Run the day";
  $("run").disabled = false;
  $("fixbox").innerHTML = "<p>Run the day to its end, then come back here.</p>";
  $("verdict").textContent = "The day starts at eight.";
  draw();
}

const TINTS = ["paper", "green", "bronze", "clear"];
function tick() {
  const s = state;
  const quiet = !s.outbox.waiting().length && (s.taps[s.next]?.minute ?? CLOSE) - s.minute > 15;
  s.minute += quiet ? 5 : 1.5; // nobody at the gate, so skip ahead
  while (s.next < s.taps.length && s.taps[s.next].minute <= s.minute) {
    const t = s.taps[s.next++];
    s.outbox.tap({ workerId: t.workerId, direction: t.direction, at: START + t.minute * 60_000 });
    walker(t.direction, TINTS[s.next % TINTS.length]);
  }
  s.beat = (s.beat ?? 0) + 1;
  if (s.beat % 5 === 0 && s.outbox.waiting().length) s.outbox.flush().then(draw);
  if (s.minute >= CLOSE && s.next >= s.taps.length && !s.outbox.waiting().length) finish();
  if (s.minute > CLOSE) s.minute = CLOSE;
  draw();
}
function toggle() {
  if (state.done) reset();
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
    $("run").textContent = "Carry on";
    return;
  }
  $("run").textContent = "Pause";
  state.timer = setInterval(tick, 55);
}
function finish() {
  const s = state;
  clearInterval(s.timer);
  s.timer = null;
  s.done = true;
  $("run").textContent = "Run another day";
  const taps = s.taps.length;
  const extra = s.net.stats.arrived - taps;
  $("verdict").innerHTML = `<strong>${taps} taps, ${s.ledger.events().length} entries.</strong> The phone sent ${s.net.stats.sends} times to get them through. ${extra > 0 ? `Without request IDs the ledger would hold ${extra} entries that never happened.` : "Turn up the lost answers to see why request IDs matter."}`;
  showFix();
}

/* ---------- drawing ---------- */
const ROW = 23, LEFT = 96, TOP = 34, WIDTH = 1180;
const xOf = (m) => LEFT + ((m - 7 * 60 - 30) / (18.25 * 60 - 7 * 60 - 30)) * (WIDTH - LEFT - 14);
function draw() {
  const s = state;
  const waiting = s.outbox.waiting();
  $("c-taps").textContent = s.next;
  $("c-saved").textContent = s.ledger.events().filter((e) => e.kind === "gate").length;
  $("c-wait").textContent = waiting.length;
  $("c-naive").textContent = s.net.stats.arrived;
  $("time").textContent = clock(s.minute);
  if (s.next && !s.done) $("verdict").textContent = waiting.length ? `No answer yet for ${waiting.length}. The phone keeps them and tries again.` : "Everything tapped so far is in the ledger, once.";
  $("arm").setAttribute("transform", $("people").childElementCount ? "rotate(-72 526 176)" : "");
  $("queue").innerHTML = waiting.slice(0, 12).map((_, i) => `<rect x="${13 + (i % 3) * 19}" y="${16 + Math.floor(i / 3) * 20}" width="14" height="14" rx="2"/>`).join("");
  $("qtext").textContent = waiting.length ? `${waiting.length}` : s.next ? "OK" : "";
  const bad = (+$("lost").value + +$("silent").value) / 120;
  [...$("signal").children].forEach((bar, i) => bar.setAttribute("opacity", i < 4 - Math.round(bad * 3.4) ? 1 : 0.22));
  const pages = Math.min(5, Math.ceil(s.ledger.events().length / 12));
  $("pages").innerHTML = Array.from({ length: pages }, (_, i) => `<path d="M24 ${26 + i * 13}h${[90, 74, 84, 62, 78][i]}"/>`).join("");
  const day = (+s.minute - OPEN) / (CLOSE - OPEN);
  $("sun").setAttribute("cx", 90 + day * 1020);
  $("sun").setAttribute("cy", 190 - Math.sin(day * Math.PI) * 150);

  // Bars come from ledger entries only. Amber dots are taps the phone is still holding.
  const latest = new Map();
  for (const e of s.ledger.events()) latest.set(e.kind === "correction" ? e.corrects : e.id, e);
  const perWorker = new Map(WORKERS.map((w) => [w.id, []]));
  for (const e of [...latest.values()].sort((a, b) => a.at - b.at)) perWorker.get(e.workerId).push(e);
  const height = TOP + WORKERS.length * ROW + 8;
  $("chart").setAttribute("viewBox", `0 0 ${WIDTH} ${height}`);
  const hours = Array.from({ length: 11 }, (_, i) => 8 + i).map((h) => `<text class="hour" x="${xOf(h * 60)}" y="18" text-anchor="middle">${h}:00</text><path d="M${xOf(h * 60)} 26V${height}" stroke="var(--rule)"/>`);
  const rows = WORKERS.map((w, i) => {
    const y = TOP + i * ROW;
    let bars = "";
    let open = null;
    for (const e of perWorker.get(w.id)) {
      const x = xOf(minuteOf(e.at));
      if (e.direction === "in") open = x;
      else if (open !== null) {
        bars += `<rect class="${e.kind === "added" ? "fixed" : "bar"}" x="${open}" y="${y + 5}" width="${Math.max(2, x - open)}" height="12"/>`;
        open = null;
      }
    }
    if (open !== null) {
      const end = xOf(s.minute);
      bars += s.done ? `<path class="openbar" d="M${open} ${y + 11}H${xOf(CLOSE)}"/>` : `<rect class="bar" x="${open}" y="${y + 5}" width="${Math.max(2, end - open)}" height="12"/>`;
    }
    const dots = waiting.filter((t) => t.workerId === w.id).map((t) => `<circle class="pend" cx="${xOf(minuteOf(t.at))}" cy="${y + 11}" r="7"/>`).join("");
    return `<text x="0" y="${y + 16}">${w.name}</text>${bars}${dots}`;
  });
  $("chart").innerHTML = `${hours.join("")}${rows.join("")}${s.done ? "" : `<path class="now" d="M${xOf(s.minute)} 24V${height}"/>`}`;
}

/* ---------- the forgotten exit ---------- */
function showFix() {
  const row = state.ledger.day(DATE, hr).find((r) => r.status === "inside");
  if (!row) return;
  const entry = state.ledger.events().filter((e) => e.workerId === row.worker.id).at(-1);
  $("fixbox").innerHTML = `<form id="fixform"><p style="margin:0"><strong>${row.worker.name}</strong> came in at ${clock(minuteOf(row.openSince))} and never tapped out. Entry ${entry.id} is the last one on record.</p>
<label>Left at<input type="time" id="fixtime" value="17:10" required></label><label>Reason<input id="fixwhy" value="Forgot to tap out. Supervisor confirmed." maxlength="80"></label><button class="go">Add the missing exit</button><p id="fixmsg" style="margin:0" aria-live="polite"></p></form>`;
  $("fixform").onsubmit = (event) => {
    event.preventDefault();
    const [h, m] = $("fixtime").value.split(":").map(Number);
    const at = START + (h * 60 + m) * 60_000;
    if (at <= row.openSince) return ($("fixmsg").textContent = "The exit has to be after the entry.");
    if (!$("fixwhy").value.trim()) return ($("fixmsg").textContent = "Add a reason first. The ledger will not take an added entry without one.");
    state.ledger.add({ requestId: "hr-exit", workerId: row.worker.id, direction: "out", at, reason: $("fixwhy").value }, hr);
    const now = state.ledger.day(DATE, hr).find((r) => r.worker.id === row.worker.id);
    const trail = state.ledger.events().filter((e) => e.workerId === row.worker.id);
    $("fixbox").innerHTML = `<p style="margin:0"><strong>${row.worker.name} now shows ${Math.floor(now.minutes / 60)} h ${now.minutes % 60} min.</strong> Both steps are on record:</p><ul class="trail">${trail.map((e) => `<li>Entry ${e.id}: ${e.kind === "added" ? "exit added at" : e.direction === "in" ? "in at" : "out at"} ${clock(minuteOf(e.at))}. <span style="color:var(--soft)">By ${e.savedBy}${e.reason ? `, "${e.reason.replace(/[<&]/g, "")}"` : ""}</span></li>`).join("")}</ul>`;
    draw();
  };
}

for (const id of ["lost", "silent"]) $(id).oninput = () => { $(`${id}v`).textContent = $(id).value; draw(); };
$("run").onclick = toggle;
$("again").onclick = () => { reset(); toggle(); };
reset();
if (!still) new IntersectionObserver((seen, o) => { if (seen[0].isIntersecting) { o.disconnect(); setTimeout(() => state.timer || state.done || toggle(), 600); } }, { threshold: 0.35 }).observe($("gate"));
