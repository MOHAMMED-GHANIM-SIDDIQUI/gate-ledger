import test from "node:test";
import assert from "node:assert/strict";
import { createLedger } from "./ledger.js";
import { createOutbox } from "./outbox.js";

const at = (hhmm, date = "2026-01-05") => Date.parse(`${date}T${hhmm}:00Z`);
const guard = { id: "gate-1", role: "guard" };
const hr = { id: "hr-1", role: "hr" };
const workers = [
  { id: "W01", name: "Asha" },
  { id: "W02", name: "Imran" },
  { id: "W03", name: "Joseph" },
];
const fresh = () => createLedger({ workers, now: () => at("23:00") });
const entry = (requestId, workerId, direction, time) => ({ requestId, workerId, direction, at: at(time) });

test("sending the same entry twice saves it once and returns the first receipt", () => {
  const ledger = fresh();
  const [first] = ledger.record([entry("r1", "W01", "in", "08:30")], guard);
  const [second] = ledger.record([entry("r1", "W01", "in", "08:30")], guard);
  assert.equal(first.status, "saved");
  assert.equal(second.status, "already_saved");
  assert.equal(second.eventId, first.eventId);
  assert.equal(ledger.events().length, 1);
});

test("a request ID cannot be reused for a different entry", () => {
  const ledger = fresh();
  ledger.record([entry("r1", "W01", "in", "08:30")], guard);
  const [clash] = ledger.record([entry("r1", "W02", "in", "08:31")], guard);
  assert.equal(clash.code, "request_id_reused");
});

test("one bad row does not block the rest of the batch", () => {
  const ledger = fresh();
  const results = ledger.record([entry("a", "W01", "in", "08:30"), entry("b", "W99", "in", "08:31"), entry("c", "W02", "in", "08:32")], guard);
  assert.deepEqual(results.map((r) => r.status), ["saved", "rejected", "saved"]);
});

test("a missing exit is reported as still inside, not as zero hours", () => {
  const ledger = fresh();
  ledger.record([entry("a", "W01", "in", "08:30")], guard);
  const [row] = ledger.day("2026-01-05", hr);
  assert.equal(row.status, "inside");
  assert.equal(row.openSince, at("08:30"));
});

test("hours come from entry and exit pairs", () => {
  const ledger = fresh();
  ledger.record([
    entry("a", "W01", "in", "08:30"), entry("b", "W01", "out", "13:00"),
    entry("c", "W01", "in", "13:30"), entry("d", "W01", "out", "17:00"),
  ], guard);
  const [row] = ledger.day("2026-01-05", hr);
  assert.equal(row.minutes, 8 * 60);
  assert.equal(row.status, "left");
});

test("two entries in a row are flagged for a person to check", () => {
  const ledger = fresh();
  ledger.record([entry("a", "W01", "in", "08:30"), entry("b", "W01", "in", "09:10")], guard);
  assert.equal(ledger.day("2026-01-05", hr)[0].status, "check");
});

test("a correction changes the day but keeps the original entry", () => {
  const ledger = fresh();
  const [saved] = ledger.record([entry("a", "W01", "in", "09:30")], guard);
  ledger.correct({ requestId: "fix", eventId: saved.eventId, at: at("08:30"), reason: "Guard tapped late" }, hr);
  assert.equal(ledger.day("2026-01-05", hr)[0].openSince, at("08:30"));
  assert.equal(ledger.events()[0].at, at("09:30"));
  assert.equal(ledger.events().length, 2);
});

test("a correction needs a reason and the right role", () => {
  const ledger = fresh();
  const [saved] = ledger.record([entry("a", "W01", "in", "09:30")], guard);
  assert.throws(() => ledger.correct({ requestId: "x", eventId: saved.eventId, reason: " " }, hr), { code: "reason_needed" });
  assert.throws(() => ledger.correct({ requestId: "x", eventId: saved.eventId, reason: "late" }, guard), { code: "forbidden" });
  assert.throws(() => ledger.day("2026-01-05", guard), { code: "forbidden" });
});

test("a forgotten exit is added by HR, with a reason, and marked as added", () => {
  const ledger = fresh();
  ledger.record([entry("a", "W01", "in", "08:30")], guard);
  const missed = { requestId: "b", workerId: "W01", direction: "out", at: at("17:00") };
  assert.throws(() => ledger.add({ ...missed, reason: "" }, hr), { code: "reason_needed" });
  assert.throws(() => ledger.add({ ...missed, reason: "Forgot" }, guard), { code: "forbidden" });
  ledger.add({ ...missed, reason: "Forgot to tap out" }, hr);
  const [row] = ledger.day("2026-01-05", hr);
  assert.equal(row.status, "left");
  assert.equal(row.minutes, 510);
  assert.equal(ledger.events()[1].kind, "added");
});

test("saved events cannot be changed", () => {
  const ledger = fresh();
  ledger.record([entry("a", "W01", "in", "08:30")], guard);
  assert.throws(() => { ledger.events()[0].at = 0; }, TypeError);
});

test("a bad network never loses or doubles an entry", async () => {
  // Three things can go wrong: the request is lost, the answer is lost after the
  // ledger has saved, or everything works. 200 taps go through a random mix.
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ledger = fresh();
  let id = 0;
  const outbox = createOutbox({
    makeId: () => `req-${++id}`,
    send: async (batch) => {
      const luck = random();
      if (luck < 0.3) throw new Error("request lost");
      const results = ledger.record(batch, guard);
      if (luck < 0.6) throw new Error("answer lost");
      return results;
    },
  });
  for (let i = 0; i < 200; i++) {
    outbox.tap({ workerId: workers[i % 3].id, direction: i % 6 < 3 ? "in" : "out", at: at("08:00") + i * 60_000 });
  }
  const empty = await outbox.drain({ attempts: 200, wait: async () => {} });
  assert.equal(empty, true);
  assert.equal(ledger.events().length, 200);
  assert.equal(outbox.done().length, 200);
  assert.ok(outbox.done().some((d) => d.result.status === "already_saved"), "some answers were lost and resent");
});
