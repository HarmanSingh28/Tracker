---
description: Batch-verify the 5 queued shipped features and report anything wrong
---

# Batch verification (/verify)

Queue state at invocation:

```
!`node odyssey/scripts/plan.js queue list`
```

Run this verification in the CURRENT session. Work through it EXACTLY as follows.

## Step 1 - gate on the queue size

The queue lives in `odyssey/plans/verify-queue.json`. From the listing above:

- If the queue has FEWER than 5 items: report the count and which items are
  waiting ("2/5 queued: ..."), remind the owner that items are added with
  `node odyssey/scripts/plan.js queue add <ID> "<brief>"` as each feature ships,
  and STOP. Do not verify a partial batch and do not clear anything.
- If the queue is FULL (5 items): proceed to Step 2.

## Step 2 - run the gates once, for all 5 features together

From `odyssey/`, run `npm run verify` (typecheck, lint, tests, build -- cheapest
that can fail, first; stop at the first red gate and report it verbatim).

## Step 3 - audit each of the 5 queued features

For EACH queued item, check:

1. **Status is honest.** The feature's line in its `odyssey/plans/phase-*.md`
   file says `SHIPPED` and the checkbox is ticked. If the gates above went red,
   the status is a lie -- say so.
2. **Cross-references were swept.** Run `node odyssey/scripts/plan.js refs <ID>`
   and confirm no sibling line citing this ID is now stale.
3. **The session log recorded it.** `Market Research/context.md` section 9 (or
   `context-log.md` for older work) has an entry naming this ID with what
   shipped and what was skipped.
4. **If it touched UI, the primitive source is traceable** (`ADR 0008`,
   `AGENTS.md` 27-28). A UI feature must not have introduced a second
   implementation of a control that already exists (`Button`, `Switch`,
   `Dialog`, a toggle), and any Astryx import must be a subpath
   (`@astryxdesign/core/<Component>`) - the barrel is an ESLint error, so a
   green lint gate covers this mechanically, but say which source each new
   control came from. If the feature adopted an Astryx component, its
   `measure-bundle` before/after figures must be in the session-log entry.

## Step 4 - report to the owner, in app terms

One short section per feature: what it is, what the gates said, what the audit
found. Then a single verdict line: either "all 5 verified" or exactly which
items are wrong and why. Do not soften a failed item.

## Step 5 - close the batch

- All 5 clean: run `node odyssey/scripts/plan.js queue clear` and say the queue
  is empty and ready for the next batch.
- Any item failed: still clear the queue (the failure is now reported to the
  owner), but ALSO state plainly that the failed feature's status line needs
  correcting (back to `PARTIAL` via
  `node odyssey/scripts/plan.js status <ID> PARTIAL "<what failed>"`) before it
  can count as shipped.

$ARGUMENTS
