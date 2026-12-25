// Attendance ledger for a factory gate.
//
// Two rules keep it honest:
//   1. Nothing is edited or deleted. A mistake is fixed by adding a correction,
//      and a forgotten tap by adding an entry. Both name the person and the reason.
//   2. Every entry carries a request ID made on the phone. If the network drops
//      and the phone sends the same entry again, the ledger returns the first
//      receipt and saves nothing new.

export class LedgerError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const ROLES = {
  guard: ["record"],
  hr: ["record", "correct", "add", "read"],
  viewer: ["read"],
};

export function createLedger({ workers, now = () => Date.now() }) {
  const known = new Map(workers.map((w) => [w.id, w]));
  const events = [];
  const byRequest = new Map();

  const allow = (actor, action) => {
    if (!ROLES[actor?.role]?.includes(action)) {
      throw new LedgerError("forbidden", `${actor?.role ?? "Unknown role"} cannot ${action}.`);
    }
  };

  /** Saves a batch. Each entry gets its own result, so one bad row never blocks the rest. */
  function record(batch, actor) {
    allow(actor, "record");
    return batch.map((entry) => {
      try {
        return save({ kind: "gate", ...pick(entry) }, entry.requestId, actor);
      } catch (error) {
        if (!(error instanceof LedgerError)) throw error;
        return { requestId: entry.requestId, status: "rejected", code: error.code, reason: error.message };
      }
    });
  }

  /** Adds a correction that points at an earlier event. The earlier event stays. */
  function correct({ requestId, eventId, direction, at, reason }, actor) {
    allow(actor, "correct");
    const original = events.find((e) => e.id === eventId);
    if (!original) throw new LedgerError("unknown_event", "There is no such entry to correct.");
    if (!reason?.trim()) throw new LedgerError("reason_needed", "A correction needs a reason.");
    return save(
      {
        kind: "correction",
        corrects: original.kind === "correction" ? original.corrects : original.id,
        workerId: original.workerId,
        direction: direction ?? original.direction,
        at: at ?? original.at,
        reason: reason.trim(),
      },
      requestId,
      actor,
    );
  }

  /** Adds an entry nobody tapped, such as a forgotten exit. It is marked as added, with a reason. */
  function add({ requestId, workerId, direction, at, reason }, actor) {
    allow(actor, "add");
    if (!reason?.trim()) throw new LedgerError("reason_needed", "An added entry needs a reason.");
    return save({ kind: "added", workerId, direction, at, reason: reason.trim() }, requestId, actor);
  }

  function save(fields, requestId, actor) {
    if (!requestId) throw new LedgerError("request_id_needed", "Every entry needs a request ID.");
    const fingerprint = JSON.stringify(fields);
    const earlier = byRequest.get(requestId);
    if (earlier) {
      if (earlier.fingerprint !== fingerprint) {
        throw new LedgerError("request_id_reused", "This request ID was already used for a different entry.");
      }
      return { requestId, status: "already_saved", eventId: earlier.eventId };
    }
    if (!known.has(fields.workerId)) throw new LedgerError("unknown_worker", "This person is not on the list.");
    if (!["in", "out"].includes(fields.direction)) throw new LedgerError("bad_direction", "Direction must be in or out.");
    if (!Number.isFinite(fields.at) || fields.at > now() + 5 * 60_000) {
      throw new LedgerError("bad_time", "The time is missing or in the future.");
    }
    const event = Object.freeze({ id: events.length + 1, ...fields, savedAt: now(), savedBy: actor.id });
    events.push(event);
    byRequest.set(requestId, { eventId: event.id, fingerprint });
    return { requestId, status: "saved", eventId: event.id };
  }

  /** Works out the day from the log. A missing exit is reported as missing, never as zero hours. */
  function day(date, actor, dayOf = (ms) => new Date(ms).toISOString().slice(0, 10)) {
    allow(actor, "read");
    const latest = new Map();
    for (const e of events) latest.set(e.kind === "correction" ? e.corrects : e.id, e);

    const rows = new Map();
    const inOrder = [...latest.values()].filter((e) => dayOf(e.at) === date).sort((a, b) => a.at - b.at || a.id - b.id);
    for (const e of inOrder) {
      const row = rows.get(e.workerId) ?? { worker: known.get(e.workerId), minutes: 0, openSince: null, issues: [] };
      if (e.direction === "in") {
        if (row.openSince !== null) row.issues.push("Two entries with no exit between them");
        row.openSince = e.at;
      } else if (row.openSince === null) {
        row.issues.push("Exit with no entry");
      } else {
        row.minutes += Math.round((e.at - row.openSince) / 60_000);
        row.openSince = null;
      }
      rows.set(e.workerId, row);
    }
    return [...rows.values()].map((row) => ({
      ...row,
      status: row.issues.length ? "check" : row.openSince === null ? "left" : "inside",
    }));
  }

  return { record, correct, add, day, events: () => [...events] };
}

const pick = ({ workerId, direction, at }) => ({ workerId, direction, at });
