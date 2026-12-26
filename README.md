# Dolphin Apps

Dolphin Apps is the shared operations suite for robotics teams. It combines student learning, equipment readiness, shop attendance, robot parts tracking, badges, and mentor/admin management in one React + Convex application.

## What It Does

- Student dashboard for assigned training, badge progress, equipment status, and next steps
- Shop Tools app with per-tool SOPs, safety tests, sign-off tracking, and card-reader tool interlocks
- Skills-based Learning paths: each skill links to existing resources (Spectrum 3847, LYNK, WPILib, CTRE) and is checked by a self-check, a quiz, or a mentor sign-off
- Equipment catalog with safety tests, SOP uploads, and hands-on sign-off requests
- Card readers that power a shop tool only for students with a current sign-off
- Badge catalog and admin-managed badge awards
- Shop attendance with live sessions, check-in codes, event attendance, corrections, reports, and Slack linking
- Shop plans: students say about when they'll arrive each shop day (Slack for the next two weeks, Shop > My plan for the season) and pick their subsystem; a picture of who's coming posts in #shop-today before shop opens; each subsystem posts a nightly wrap-up, with reminder DMs when one is missing
- Slack app: Sign in with Slack, a Home tab with shop sign-in/out, hours, leaderboard, and sign-offs (setup: `slack/README.md`)
- Battery tracking: which battery ran which match, Battery Beak readings, analyzer runs, and lifetime full cycles (web + `/battery` in Slack)
- Robot parts workspace with part numbers, BOMs, manufacturing status, and transmissions
- Robot tracker: where every subsystem is from requirements to on the robot, CAD checks that record who checked each item, and tasks (web + Slack)
- Orders: paste-a-link part requests, mentor approvals (web or Slack), one cart per vendor with free-shipping hints, "Mark placed" with real costs, deliveries, and season budgets
- Mentor dashboard for team learning progress, missing work, pending reviews, and student next actions
- Admin tools for users, learning content, badge definitions, reviews, and progress resets
- Admin-provisioned username/password accounts with one-time setup and reset links

## Tech Stack

- Bun for package management and scripts
- Vite, React, and strict TypeScript
- React Router 7 for routing
- Tailwind CSS v4 with shadcn/ui-style components
- Lucide icons
- Convex for backend data, live queries, mutations, auth, storage, and persistence
- Convex Auth with admin-provisioned username/password credentials
- Zustand for temporary UI-only state
- next-themes for light/dark/system mode
- Sonner for toast notifications

## First-Time Setup

Install dependencies:

```bash
bun install
```

Create your local environment file:

```bash
cp .env.example .env.local
```

Start Convex:

```bash
bun run convex:dev
```

Convex will create local project metadata in `.convex/` and print the values needed for `.env.local`.

Keep the Convex terminal running. In a second terminal, start the Vite app:

```bash
bun run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## Environment Variables

Public template values live in `.env.example`. Real values belong in `.env.local`, which is ignored by git.

```bash
CONVEX_DEPLOYMENT=
SITE_URL=
VITE_CONVEX_URL=
```

`SITE_URL` is used by Convex Auth and should be your public web app URL in production, such as `https://your-site.vercel.app`. `CONVEX_SITE_URL` is a Convex-provided system variable used by `convex/auth.config.ts`; do not add or override it yourself. `VITE_` variables are visible to browser code, so do not put private API keys, tokens, or service secrets in a `VITE_` variable. Use Convex environment variables or another backend-only secret store for private values.

## Useful Commands

```bash
bun run dev
bun run convex:dev
bun run lint
bun run typecheck
bun run build
bun run check
bun run preview
```

## App Routes

| Route | Purpose |
| --- | --- |
| `/` | Home overview |
| `/dashboard` | Student and reviewer dashboard |
| `/training` | Learning home: paths, skills, and the student's progress |
| `/training/skills/:skillId` | One skill: resources, practice task, and its check (self-check, quiz, or mentor sign-off) |
| `/training/sign-offs` | Mentor sign-off queue and in-class group sign-off |
| `/training/team` | Students x skills progress grid for each path |
| `/training/manage` | Edit paths, skills, resource links, and quizzes; load starter skills |
| `/tools` | Shop Tools catalog with SOP and sign-off status |
| `/tools/:equipmentId` | Tool detail: SOP, training video, safety test, sign-off |
| `/tools/:equipmentId/sop` | SOP editor (admin/mentor/instructor) |
| `/tools/sign-offs` | Roster-by-tool sign-off tracker |
| `/tools/readers` | Card reader devices and badge card enrollment |
| `/equipment`, `/equipment/:id` | Redirect to the matching `/tools` route |
| `/reviews` | Instructor/admin review queue |
| `/badges` | Badge catalog and earned badges |
| `/badges/awards` | Admin badge award records |
| `/parts` | Robot parts workspace |
| `/parts/dashboard` | Parts, fab, order, and transmission overview |
| `/parts/orders` | Orders: requests, new request, approvals, vendor carts, deliveries, budget (`?tab=` picks one) |
| `/robot` | Robot tracker: every subsystem's steps, what needs attention, your turn |
| `/robot/systems/:subsystemId` | One subsystem: tasks, CAD checks, target dates, last wrap-up |
| `/robot/checks`, `/robot/checks/:checkId` | CAD checks: self-check, teammate check, sign-off |
| `/robot/tasks` | Robot tasks by status, filtered by person, subsystem or kind of work |
| `/batteries` | Battery fleet status, logging, CSV export (no sign-in to view) |
| `/batteries/:batteryId` | One battery: last analyzer run, IR trend, full history |
| `/interviews` | Interview scheduling board for mentors (no sign-in: mentor link `#key=` from `INTERVIEW_KEY`, or a mentor account) |
| `/interviews/schedule` | Published interview schedule for students (public, no sign-in) |
| `/shop` | Shop attendance overview and student check-in |
| `/shop/my-plan` | Plan your shop days (arrival times) for the season |
| `/shop/display` | Kiosk/display code view |
| `/shop/review` | Attendance correction review |
| `/shop/reports` | Hours reporting |
| `/management` | Management landing page |
| `/management/team` | Redirects to `/training/team` |
| `/management/lms` | Training and progress management |
| `/management/badges` | Badge management |
| `/management/people` | User and role management |
| `/auth` | Username/password sign in |
| `/auth/setup` | One-time password setup link |
| `/auth/reset` | One-time password reset link |

Editor routes also exist for training tracks, lessons, badges, equipment, and parts records. They require the appropriate authenticated role.

## Shop Tool Card Readers

A reader is a device wired to a tool's contactor. It holds a device key and asks the
deployment whether the tapped badge card may power that tool. **No access decision is made
on the device** — revoking a sign-off on the website takes effect on the very next tap.

### Setup

1. Go to `/tools/readers` (admin only) and create a reader, assigning it to a tool.
2. Copy the device key shown once at creation. It is stored hashed and cannot be recovered;
   a lost key means rotating it from the same page.
3. Enroll each student's badge card: pick the student, press **Wait for tap**, and have them
   tap on any active reader within two minutes. A card number can also be typed in manually.

### Endpoints

Both endpoints live on the Convex HTTP domain (`https://<deployment>.convex.site`) and take
JSON. The device key travels either as `Authorization: Bearer <key>` or as a `deviceKey`
field in the body.

`POST /reader/check` — may this card run this tool right now?

```bash
curl -X POST https://<deployment>.convex.site/reader/check   -H "Authorization: Bearer <device-key>"   -H "Content-Type: application/json"   -d '{"cardUid":"04A3B2C1"}'
```

```json
{
  "allowed": true,
  "reason": "approved",
  "message": "Signed off",
  "studentName": "Jane Doe",
  "toolName": "Horizontal bandsaw"
}
```

`reason` is one of `approved`, `unknown_card`, `inactive_account`, `no_sign_off`,
`sign_off_expired`, `equipment_inactive`, or `equipment_locked_out`. An unknown or disabled
device key returns HTTP 401; a missing key or card returns HTTP 400. Every tap is logged to
`toolAccessEvents` and shown under "Recent taps" on `/tools/readers`.

`POST /reader/enroll` — bind the tapped card to the student in the open enrollment window.
Same auth and body shape; returns `{ "enrolled": true, "message": "..." }`.

Card UIDs are normalized to uppercase hex with separators stripped, so `04:a3:b2:c1` and
`04A3B2C1` are the same card.

### What gates access

A tap is allowed only when the tool is active and not locked out, the account is active, and
the student has an `approved` sign-off that has not expired. Tools with a
`certificationValidDays` value stamp an expiry at approval time; leave it blank for
sign-offs that never lapse. Reading the SOP is tracked and surfaced but is **not** itself an
interlock — an instructor granting the hands-on sign-off is the gate.

## Battery Tracking

Viewing `/batteries` needs no sign-in. Logging needs one of:

- a signed-in Dolphin Apps account,
- the shared **pit PIN** plus a name (set `BATTERY_PIN` in Convex; phones remember it), or
- Slack: anyone in the workspace can use `/battery`.

**What counts as a cycle:** each robot use (logged in, then logged out) is one full
charge/discharge cycle, and so is each analyzer run unless you uncheck it. Manual
adjustments are kept with a reason and who made them. Deleting a mistaken use or
analyzer run takes its cycle back off.

**Into robot** asks for Practice or Match. A match also takes Practice / Qual / Playoff, the
match number, and the event code (prefilled from the last match), and requires a Beak charge %
and IR. These are saved with timestamps so robot logs can be matched to batteries later;
**Download use log (CSV)** on `/batteries` exports them.

Setup:

```bash
bunx convex env set BATTERY_PIN "1234"            # add --prod for production
bunx convex run batteries:seedFleet '{}'          # Comp 1–8 + Practice 1–4 for 5199
# optional running log in a channel (invite the app to it first):
bunx convex env set SLACK_BATTERY_CHANNEL_ID "C0123456789"
```

Then set nicknames from each battery's **Edit battery** button, and use **Adjust cycles**
to enter each battery's history from before the app. Health thresholds (IR watch 15 mΩ,
high 20 mΩ, charged ≥ 95%) live in `convex/lib/batteryDomain.ts`.

## Pit Display

`/pit` is a full-screen display for the pit TV or laptop. It needs no sign-in to view.

- **Next match:** big countdown to queue (or to the field), our alliance and bumper color, every team's
  EPA, rank and pit, and one line on who's favored. "Field is running X min behind" compares the
  latest on-field estimate with the published schedule.
- **Event stream** beside the match board: the event's webcast from TBA, or paste a YouTube/Twitch
  link in Settings. Always on, only around our matches, or hidden.
- **Tap any team** (partner, opponent, anyone in the rankings or schedule) for their record, EPA/OPR,
  upcoming matches and scores so far. **Find their pit** opens the Nexus pit map with their pit and ours.
- **Pit checklist** (red button, or press `C`) slides in from the right. It's per match, starts with a
  starter list you can edit, and logs which battery went in for that match straight into Batteries
  (same PIN or sign-in rules as `/batteries`).
- **Tools** (press `T`): show or hide Batteries, Match timer, Pit to-do, Field messages, Rankings and
  Full schedule. The display remembers what's shown, the team, and the checklist on that device.

Data: the server keeps one cached copy per team + event and pushes it to every open display over
the Convex connection, so displays don't each hit the APIs. FIRST is the primary schedule, results and
rankings feed; The Blue Alliance backs it up and adds OPRs; FRC Nexus adds queue times, pit addresses
and field messages; Statbotics adds EPA (no key). With no keys set, Settings has a demo event.

```bash
bunx convex env set FRC_API_USERNAME "your-username"   # frc-events.firstinspires.org/services/API
bunx convex env set FRC_API_TOKEN "your-token"
bunx convex env set TBA_API_KEY "..."                 # thebluealliance.com/account
bunx convex env set NEXUS_API_KEY "..."               # frc.nexus/api
```

## Orders

`/parts/orders` replaces the order spreadsheet. A request goes
**requested → approved → ordered → delivered**, or denied (with a reason the requester sees), or canceled.

- **New request:** paste a product link. Shopify stores (WCP, AndyMark, The Thrifty Bot, SDS and most FRC
  vendors) fill in the name, price and SKU; other pages are read from their JSON-LD/Open Graph tags. Amazon,
  McMaster and DigiKey block lookups, so students type those in. McMaster part numbers are pulled from the link.
  Each request has a priority (Blocking / High / Normal / Nice to have), an optional need-by date and a budget category.
- **Approvals** (mentors): approve one or many, or deny with a reason. Also works from Slack (below).
- **Carts** (mentors): approved parts grouped by vendor, "Place today" first (Blocking, or needed within 2 days),
  with the gap to the vendor's free shipping. **Copy list** copies the cart; on McMaster it copies
  `partnumber,quantity` lines for McMaster's paste box. **Mark placed** records the real items total, shipping
  and tax and splits it across the lines by their estimates, so budgets show what was really spent. If shipping
  is $0 but the cart is under the vendor's free shipping, it asks you to confirm first.
  **Vendor details** stores free shipping, minimum order and tips per vendor (shared by both teams).
- **Deliveries:** anyone marks parts received (a smaller number records a partial delivery). Mentors add tracking,
  mark backordered, or send a line back to its cart if it wasn't really ordered.
- **Budget:** categories per season with spent / committed / pending / left, and a CSV export.

Every change is in the request's **History**. The data lives in `orderRequests`, `orderEvents`,
`orderBudgetCategories`, `orderVendors` and `purchaseOrders`; shared rules are in `convex/lib/orderDomain.ts`.

Students can also keep using the #purchase-requests Slack form: its **Send to Dolphin Apps** workflow step saves
each submission here and posts a read-only status card in the channel (setup in `slack/README.md`).

Slack (optional): set `SLACK_ORDERS_CHANNEL_ID` to the private mentor channel (#purchase-approvals). New requests
post there with **Approve** / **Deny** buttons (only mentors with a trusted Slack link can decide). Set
`SLACK_PURCHASE_REQUESTS_CHANNEL_ID` to #purchase-requests so every request, including website ones, gets a
read-only status card there. Students get no DMs about purchases.

```bash
bunx convex env set SLACK_ORDERS_CHANNEL_ID "C0123456789"            # #purchase-approvals; add --prod for production
bunx convex env set SLACK_PURCHASE_REQUESTS_CHANNEL_ID "C0730Q4BMU1" # #purchase-requests
```

## Onshape Releases

Releasing a part in Onshape puts it on the shop board and posts it to Slack. Nothing has to be typed twice.

- **Release in Onshape** (right-click a part → Release). Onshape assigns the part number and revision; approvers
  in Classroom settings → Release management are the design review. Pending, rejected and discarded releases never
  reach the shop.
- **Dolphin Apps** gets Onshape's webhook (`POST /onshape/webhook?token=...`), reads the release package once, and
  creates or updates a part per released part or assembly: Onshape part number, revision, link to the released
  version, and material when it matches a material in the catalog. The part goes straight to **Ready for fab**.
  A new revision of a part that was already made goes back to Ready for fab with a "needs a remake or rework" note.
  An obsoletion release marks the part Deprecated. A drawing released with exactly one part is linked to it.
- **Subsystems:** Onshape doesn't know subsystems, so the first release from each Part Studio or Assembly tab asks
  once (a picker on the Slack card, or the yellow box on `/parts/manufacturing`). After that, releases from that tab
  land automatically. If a released part number already exists in exactly one active season, the tab is learned
  from it with no question.
- **Assemblies are headings, not work.** A released assembly groups its parts on the card and its bill of materials
  sets each part's quantity (one extra API call per assembly). If an assembly is released without its parts, the card
  says so.
- **Every released part gets a shop job** with ordered steps (see Shop Queue below), taken from the part's
  **Process** property in Onshape or its material's default steps.
- **#releases card** (one per release): a progress summary, parts listed under their assembly with their steps
  (Router ✅ → Tap 🔵 → Powder coat ⬜). Claiming happens in the shop queue, not on the card.

## Shop Queue

What needs to be made, one process step at a time. A job is a released part revision or a Manufacturing Request
form submission; its steps are claimed and finished in order, and the part counts as made when the last step is done.

- **Steps** come from the Onshape **Process** custom property (designers type `Router -> Tap -> Powder coat`), else
  the material's default (Parts → Admin → Shop processes), else the job shows under "Needs a process". Anyone on the
  team can change the steps; finished steps are kept. Names are matched to the machine/process list (Router → CNC
  Router, Omio, 3D print → 3D Printer...).
- **Claim / Done** with buttons in the Dolphin Apps **Home tab** in Slack, on **Manufacturing Request** cards in
  #manufacturing, or on **Parts → Shop queue** (`/parts/shop`, grouped by machine). Guests and the kiosk can't.
- **Slack List "Shop Queue"**: a read-only mirror, one row per open job showing its current step, machine, maker,
  quantity, steps, team, due date and Onshape link. Group it by **Machine** for per-machine queues. Rows appear when
  a part is released and disappear when it's made. Create it once from Parts → Admin → Shop processes.
- **Manufacturing Request form**: add the **Add to shop queue** step to the existing workflow (see `slack/README.md`).
  Each request becomes a job with a card in #manufacturing (**I'll make this**, **Done**, **Set steps**).
- Moving a part by hand on the Manufacturing board (made, stored, back to design) cancels its open job. A new
  revision released in Onshape replaces the old job.

Code: `convex/shop.ts` (jobs and steps), `convex/shopQueueSlack.ts` (List, Home tab, cards, workflow step),
`convex/lib/shopDomain.ts` (parsing). Convex variables: `SLACK_MANUFACTURING_CHANNEL_ID` (#manufacturing, gets read
access to the List and form cards by default) and `SLACK_SHOP_QUEUE_EDITOR_IDS` (comma-separated Slack user ids who
can add views to the List).

**Teams and API budget:** 5199 and 9271 are separate Onshape classrooms, each with its own API key, its own webhook
and its own allowance (the Educator plan gives each classroom 2,500 API calls a year). Create each key in that
classroom's settings, not under a personal account, so calls count against the classroom. Webhooks are free;
Dolphin Apps spends one call per release (submit/approve/reject steps are skipped) and stops each team at
`ONSHAPE_ANNUAL_CALL_BUDGET` (default 2000). A release can only be filed under its own team's subsystems. Check usage
and recent webhooks with `bunx convex run --prod onshape:status '{}'` (no API call).

The data lives in `onshapeReleases`, `onshapeReleaseItems`, `onshapeTabs`, `onshapeWebhookEvents` and
`onshapeApiUsage`; parsing and filtering rules are in `convex/lib/onshapeDomain.ts`, Slack cards in
`convex/onshapeSlack.ts`.

### Setup (per team; 5199 shown)

1. Onshape → **5199 classroom settings** → **Release management**: Enable managed workflows, turn on automatic part
   numbers, and pick the approvers. Make sure robot documents are owned by the classroom.
2. Same classroom settings → **Developer → API keys** → Create new API key with **Read your profile**, **Read your
   documents** and **Write to your documents**. Copy the access key and secret key (the secret is shown once).
3. Set the Convex variables (the company id comes from `registerWebhook` below if you don't know it):

   ```bash
   bunx convex env set --prod ONSHAPE_5199_ACCESS_KEY "..."
   bunx convex env set --prod ONSHAPE_5199_SECRET_KEY "..."
   bunx convex env set --prod ONSHAPE_5199_COMPANY_ID "6584b564775f80057660bfe4"
   bunx convex env set --prod SLACK_RELEASES_CHANNEL_ID "C0CPA41LNUF"   # #releases (invite the Dolphin Apps bot)
   ```

4. Deploy, then register the webhook (one API call per team, from that team's allowance):

   ```bash
   bunx convex run --prod onshape:registerWebhook '{}'
   ```

5. 9271 later: same steps in the 9271 classroom with `ONSHAPE_9271_*` (company id `659d6b893b6d4a127b4a6d8c`), then
   run `registerWebhook` again with `'{"team":"9271"}'`. Optional: `SLACK_RELEASES_CHANNEL_ID_9271` gives 9271 its own
   channel. The webhook URL's secret is derived from each team's secret key, so replacing a key means registering again.
6. Optional: classroom settings → Webhooks → **Webhook signatures** → set the key as `ONSHAPE_5199_WEBHOOK_SIGNING_KEY`.
7. Release a test part. It should show up in #releases within a few seconds.

## Robot Tracker and CAD Checks

One place to see where the robot is. Each subsystem moves through seven steps: Requirements, Layout, Detailed CAD,
CAD check, Released, Made, On robot. Leads and mentors tick the first three and set target dates. The rest fill
themselves in from CAD checks and the parts list, so nobody keeps a second list up to date.

**CAD checks** cover a subsystem, or a piece of one, not every part:

1. The designer starts one with an Onshape link and ticks the 16-item self-check.
2. A teammate presses **I'll check it** and marks each item **I checked it**, **Needs fixing** or **N/A**.
3. A lead or mentor signs it off. They can also mark items at any time after it's submitted, without claiming it.

Every item shows who checked it and when. Nobody can check their own CAD, whatever their role. Sending it back lists
what to fix; only failed items are checked again. A release from Onshape isn't blocked without a check, but the
overview shows "released without a CAD check".

**Scan the parts** looks for missing names and materials, repeated names and acrylic. It works on Part Studio links,
costs one Onshape API call, and is limited to 3 per check.

**In Slack** (setup: `slack/README.md`): a card per check with **I'll check it** and **Mark what I checked**, a
**Robot** view on the Home tab, and a morning summary about 9:30 AM. All of it writes to the same records.

Code: `convex/robot.ts` (board, steps, tasks), `convex/cadChecks.ts`, `convex/robotSlack.ts`, and
`convex/lib/robotDomain.ts` (checklist and rules; edit the checklist here, and never reuse an item's key).

## Starting a New Season

Every January each team starts a new robot. **Parts → Admin → Season → Start new season…** (admins only, one team
at a time):

- Archives the current season. Its parts, orders and transmissions stay in the database; **Download CSV** on any
  season (active or archived) exports its parts and orders.
- Creates the new season with the same subsystem letters and names; part numbers start again at 001.
- Optionally copies budget categories (same names and amounts, spending starts at $0).
- Moves unfinished orders: requests and orders still on the way (default), only requests not yet ordered, or none.
  Moved orders lose their link to last year's parts and get a history note.
- Shared things stay: machines, materials, storage locations, vendor notes, people, training, attendance.
- Onshape: tabs mapped to the archived season are ignored, so each Part Studio's first release in the new season
  asks for a subsystem again. In Onshape, change the classroom's part number prefixes to the new year (`27P-` →
  `28P-`) and set **Next** back to 1.

The tool asks you to type the team number to confirm. Code: `convex/seasons.ts`.

## Authentication and Roles

Accounts are provisioned by admins instead of open public sign-up. Admins create
a student, mentor, guest, or admin account in `/admin/people`, then copy a
one-time setup link for that person to create their password. Password recovery
also uses admin-generated one-time reset links, so student email addresses are
not required for access.

Supported profile roles:

- `student`
- `instructor`
- `mentor`
- `guest`
- `kiosk`
- `admin`

For first-admin bootstrap, use the Convex dashboard or CLI to run this mutation
before any admin profile exists:

```ts
access:createProvisionedAccount
```

Example arguments:

```json
{
  "displayName": "Lead Mentor",
  "accountLabel": "admin",
  "setupTokenHash": "sha256-hex-of-a-random-token",
  "setupExpiresAt": 1798761600000
}
```

Then open `/auth/setup?token=<the-random-token>` to set the first admin
password. After an admin exists, account creation and reset links require an
authenticated active admin.

## Project Structure

```text
convex/
  auth.ts        Convex Auth username credential setup
  access.ts      Provisioned usernames, setup links, and reset links
  http.ts        Convex Auth HTTP routes
  schema.ts      App data model and indexes
  profiles.ts    Profile, role, and account label functions
  training.ts    Training, lesson, quiz, and editor functions
  equipment.ts   Equipment, SOP, safety test, and sign-off functions
  badges.ts      Badge catalog and award functions
  adminLms.ts    Admin progress and review functions
  shopAttendance.ts Shop sessions, attendance, reports, and events
  parts.ts       Robot part records and lifecycle events
  orderRequests.ts  Order requests, approvals, carts, deliveries, budgets
  orderSlack.ts  Purchase approval buttons, #purchase-requests cards, workflow step
  robot.ts       Robot tracker: subsystem steps, tasks, overview
  cadChecks.ts   CAD checks and who checked what
  robotSlack.ts  CAD check cards, Home tab Robot view, morning summary
  orderLookup.ts Product link lookup (name, price, SKU)

src/
  components/    App shell and shared UI components
  pages/         Route-level screens
  providers/     Convex, theme, role preview, and toaster providers
  routes/        Root layout
  stores/        Temporary UI state
  lib/           Shared client utilities
```

## Data Rules

Convex is the source of truth for persisted Dolphin Apps data: users, profiles, training tracks, units, lessons, progress, quizzes, submissions, badges, equipment, SOP files, sign-offs, shop attendance, robot parts, order requests, and approvals.

Zustand is only for temporary interface state such as sidebar state, selected local UI tabs, and selected training items. Do not copy Convex query results into Zustand.

## Sharing Checklist

Before pushing publicly or deploying:

```bash
git status --short
git check-ignore -v .env.local .convex dist node_modules
rg -n --hidden -g '!node_modules' -g '!dist' -g '!.git' "api[_-]?key|secret|token|password|private[_-]?key|client[_-]?secret|bearer|authorization"
bun run lint
bun run typecheck
bun run build
```

Also confirm that the Convex deployment you point production at does not contain test accounts, private student data, or uploaded files that should not be public.

## Security Notes

See [SECURITY.md](./SECURITY.md) for the short version of what should never be committed.

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the public hosting checklist and Vercel + Convex setup.

