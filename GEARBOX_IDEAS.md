# Ideas borrowed from Gearbox

A backlog of workflows worth rebuilding in Dolphin Apps, taken from
[Gearbox](https://github.com/midtownrobotics/Gearbox) (FRC 1648 / G3 Robotics) in Nov 2026.

**How to use this file:** tell Claude "do the next Gearbox idea" or name one by number. When one
is finished, check it off (`[x]`) and add a one-line note of what changed instead of deleting it.

**License note:** Gearbox is AGPL-3.0. Rebuild the ideas in our own code; don't paste theirs in,
or Dolphin Apps would have to be published under the AGPL too.

---

## Before kickoff (build season payoff)

- [x] **1. Orders rebuilt for same-night rush ordering.** `/parts/orders` now has Requests,
  New request (paste a link → name/price/SKU filled in from Shopify stores or the page's tags),
  Approvals (bulk approve, deny with a reason), Carts (one per vendor, "Place today" first,
  free-shipping gap, Copy list / McMaster paste format, Mark placed with real cost split across
  lines and a $0-shipping check), Deliveries (partial receive, tracking, backordered, send back to
  cart), and Budget (categories per season, spent/committed/pending, CSV). Slack: Approve/Deny in
  #purchase-approvals (mentors only); the #purchase-requests form feeds Orders through a "Send to Dolphin
  Apps" workflow step, with a read-only status card per request (no student DMs). Every change logged to `orderEvents`.
  Follow-ups: import last season's order sheet (CSV), a wishlist, named lists ("Swerve rebuild").

- [x] **2. Onshape releases flow into Parts automatically.** `/onshape/webhook` reads each Released
  package once (Educator plan: 2,500 API calls/yr, budget capped at 2,000) and creates/updates parts
  with Onshape's part numbers and revisions, straight to Ready for fab. New revisions of made parts go
  back to the queue; obsoletions deprecate. Subsystem is asked once per Onshape tab (Slack picker or
  Manufacturing page). #releases card per release with Claim / Done / Set process for any linked team
  member. Each team has its own classroom key, webhook and 2,000-call budget.
  Follow-ups: quantities from the main assembly BOM (costs API calls), daily summary.

- [ ] **3. Shop Floor queues per machine, gated by tool sign-offs.** Per-copy tracking
  ("3 of 4 side plates done"), batches for one CAM file or print plate, a mentor-only quality
  check step, drawing barcode scan, kiosk mode on the shop computer, daily Slack summary.
  Only students signed off on a tool see **Start** on its queue.
  *Mostly done:* ordered process steps per part (Onshape Process property or material defaults), Claim /
  Done per step in the Slack Home tab, form cards and `/parts/shop`, read-only Shop Queue Slack List grouped by
  machine, Manufacturing Request form feeds the queue. Still to do: per-copy counts, batches, mentor QC
  step, sign-off gating, daily summary.

## Before the first event

- [ ] **4. Pit checklists with "Archive and reset" per match.** Issues carry over until resolved;
  checklists keep working offline.
- [ ] **5. Pit Monitor screen.** Next match, open issues, checklist progress, battery Next Up /
  In Robot, who's on pit duty.
- [ ] **6. Battery rotation queue.** Charging → Next Up → In Robot, time in state, "longest
  charging" pick. Small addition to `convex/batteries.ts`.
- [ ] **7. Event role schedule with Slack reminders.** 15-minute grid (drive, scout, pit, break),
  DM a few minutes before each role change, grouped by subteam.

## Smaller wins

- [ ] **8. Received → storage location.** Marking an order received asks where it goes; pack
  size counts parts, not packs. Uses the existing storage locations in `catalogOptions`.
- [ ] **9. Skill prerequisites.** Lock a skill until the ones before it are done (Safety first).
- [ ] **10. "Report a problem" button.** Posts to a Slack channel or adds to this backlog.

## Skipped on purpose

Multi-team hosting, operator console, app library, public demo, switching to Cloudflare, the Edge
box, Scouting, Discord, 3-digit kiosk PINs (card taps already do that job).
