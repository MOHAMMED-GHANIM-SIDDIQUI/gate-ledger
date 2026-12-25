// A made-up working day for the demo and the tests: who taps, when, and in which
// direction. The same seed always gives the same day.

const NAMES = "Asha Imran Joseph Meena Ravi Sunil Farah Dinesh Kavita Harpreet Salma Vikram Neha Arjun Pooja Yusuf Leela Manoj Rekha Tariq Anita Gopal Zoya Naveen".split(" ");

export const WORKERS = NAMES.map((name, i) => ({ id: `W${String(i + 1).padStart(2, "0")}`, name }));

export function makeRandom(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** @returns {{workerId:string,direction:"in"|"out",minute:number}[]} in time order, minutes after midnight */
export function plannedTaps(seed = 4) {
  const random = makeRandom(seed);
  const around = (minute, spread) => Math.round(minute + (random() + random() - 1) * spread);
  const taps = [];
  WORKERS.forEach((w, i) => {
    taps.push({ workerId: w.id, direction: "in", minute: around(8 * 60 + 30, 24) });
    if (random() < 0.55) {
      const out = around(13 * 60, 18);
      taps.push({ workerId: w.id, direction: "out", minute: out }, { workerId: w.id, direction: "in", minute: out + around(34, 10) });
    }
    // One person always forgets to tap out, because someone always does.
    if (i !== 7) taps.push({ workerId: w.id, direction: "out", minute: around(17 * 60 + 5, 20) });
  });
  return taps.sort((a, b) => a.minute - b.minute);
}

/**
 * A network that loses things. `lost` is the share of requests that never arrive,
 * `silent` the share that arrive and are saved but whose answer never comes back.
 */
export function badNetwork(ledgerRecord, { random, rates }) {
  const stats = { sends: 0, lost: 0, silent: 0, arrived: 0 };
  const send = async (batch) => {
    stats.sends += 1;
    const luck = random();
    const { lost, silent } = rates();
    if (luck < lost) {
      stats.lost += 1;
      throw new Error("The request never arrived.");
    }
    stats.arrived += batch.length; // what a ledger without request IDs would have saved
    const results = ledgerRecord(batch);
    if (luck < lost + silent) {
      stats.silent += 1;
      throw new Error("Saved, but the answer never came back.");
    }
    return results;
  };
  return { send, stats };
}
