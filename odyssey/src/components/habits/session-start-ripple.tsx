"use client";

/**
 * D8: the radar burst when a focus session starts (2026-11-18).
 *
 * Mounted with a changing `key` so a second Start replays it. One shot: the
 * animation settles at opacity 0 and the element stays inert, so no timer, no
 * `animationend` listener and no unmount bookkeeping.
 *
 * It radiates from the clock and means nothing beyond "the session has begun".
 * The research line this came from bundled a "finding focus peers" reading with
 * it; Odyssey has no accounts and no peers, so no copy or artwork here may
 * imply anyone else is out there.
 */
export function SessionStartRipple() {
  return (
    <span aria-hidden="true" className="session-ripple">
      <span className="session-ripple-ring" />
      <span className="session-ripple-ring" />
      <span className="session-ripple-ring" />
    </span>
  );
}
