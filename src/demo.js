// npm run demo
import { createLedger } from "./ledger.js";
import { createOutbox } from "./outbox.js";

const workers = [{ id: "W01", name: "Asha" }, { id: "W02", name: "Imran" }];
const guard = { id: "gate-1", role: "guard" };
const hr = { id: "hr-1", role: "hr" };
const today = new Date().toISOString().slice(0, 10);
const time = (hhmm) => Date.parse(`${today}T${hhmm}:00Z`);
const ledger = createLedger({ workers, now: () => time("20:00") });

let call = 0;
const outbox = createOutbox({
  send: async (batch) => {
    call += 1;
    if (call === 1) { console.log("Try 1: the request never arrives"); throw new Error("lost"); }
    const results = ledger.record(batch, guard);
    if (call === 2) { console.log("Try 2: saved, but the answer is lost on the way back"); throw new Error("lost"); }
    console.log(`Try ${call}: ${results.map((r) => r.status).join(", ")}`);
    return results;
  },
});

outbox.tap({ workerId: "W01", direction: "in", at: time("08:30") });
outbox.tap({ workerId: "W02", direction: "in", at: time("08:31") });
outbox.tap({ workerId: "W01", direction: "out", at: time("17:00") });
await outbox.drain({ firstWait: 1 });

console.log(`\n3 taps, ${call} tries, ${ledger.events().length} entries in the ledger`);
for (const row of ledger.day(today, hr)) console.log(`${row.worker.name}: ${row.status}, ${row.minutes / 60} hours`);
