// The phone side of the gate ledger.
//
// The guard should never wait for the network. A tap goes into the outbox and the
// screen moves on; the outbox sends in the background and keeps an entry until the
// ledger says it has it. The request ID is made once, at the tap, so sending the
// same entry five times is harmless.

export function createOutbox({ send, makeId = () => crypto.randomUUID(), batchSize = 20, onChange = () => {} }) {
  let waiting = [];
  const done = [];
  let sending = false;

  function tap(entry) {
    const item = { requestId: makeId(), tries: 0, ...entry };
    waiting.push(item);
    onChange();
    return item.requestId;
  }

  /** Tries to send one batch. Returns true when there is nothing left to send. */
  async function flush() {
    if (sending) return false;
    if (!waiting.length) return true;
    sending = true;
    const batch = waiting.slice(0, batchSize);
    batch.forEach((item) => (item.tries += 1));
    try {
      const results = await send(batch.map(({ tries, ...entry }) => entry));
      const settled = new Map(results.map((r) => [r.requestId, r]));
      waiting = waiting.filter((item) => {
        const result = settled.get(item.requestId);
        if (result) done.push({ ...item, result });
        return !result;
      });
    } catch {
      // No answer. The ledger may or may not have saved the batch, and it does not
      // matter which: the same request IDs go out again on the next flush.
    } finally {
      sending = false;
      onChange();
    }
    return waiting.length === 0;
  }

  /** Keeps trying with a growing pause between attempts. */
  async function drain({ attempts = 8, firstWait = 500, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
    for (let i = 0; i < attempts; i++) {
      const before = waiting.length;
      if (await flush()) return true;
      if (waiting.length === before) await wait(Math.min(firstWait * 2 ** i, 30_000));
    }
    return waiting.length === 0;
  }

  return { tap, flush, drain, waiting: () => [...waiting], done: () => [...done] };
}
