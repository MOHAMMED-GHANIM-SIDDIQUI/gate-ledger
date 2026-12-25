import test from "node:test";
import assert from "node:assert/strict";
import { createLedger } from "./ledger.js";
import { createOutbox } from "./outbox.js";
import { WORKERS, plannedTaps, badNetwork, makeRandom } from "./day.js";

const guard = { id: "gate-1", role: "guard" };
const hr = { id: "hr-1", role: "hr" };
const START = Date.parse("2026-01-05T00:00:00Z");

for (const [lost, silent] of [[0, 0], [0.5, 0], [0, 0.5], [0.4, 0.4]]) {
  test(`a full day with ${lost * 100}% lost requests and ${silent * 100}% lost answers`, async () => {
    const ledger = createLedger({ workers: WORKERS, now: () => START + 24 * 3600_000 });
    const { send, stats } = badNetwork((batch) => ledger.record(batch, guard), { random: makeRandom(9), rates: () => ({ lost, silent }) });
    let id = 0;
    const outbox = createOutbox({ makeId: () => `t${++id}`, send });
    const taps = plannedTaps();
    for (const t of taps) {
      outbox.tap({ workerId: t.workerId, direction: t.direction, at: START + t.minute * 60_000 });
      await outbox.flush();
    }
    assert.equal(await outbox.drain({ attempts: 200, wait: async () => {} }), true);

    assert.equal(ledger.events().length, taps.length, "one entry for every tap");
    if (silent) assert.ok(stats.arrived > taps.length, "the network really did deliver some entries twice");
    const day = ledger.day("2026-01-05", hr);
    assert.equal(day.length, WORKERS.length);
    assert.equal(day.filter((r) => r.status === "inside").length, 1, "the person who forgot to tap out still shows as inside");
    assert.equal(day.filter((r) => r.status === "check").length, 0);
  });
}

test("the same seed always gives the same day", () => {
  assert.deepEqual(plannedTaps(4), plannedTaps(4));
});
