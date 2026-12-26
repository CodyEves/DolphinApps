# Dolphin Apps Slack app

This folder sets up the Slack side of Dolphin Apps:

- **Sign in with Slack** on apps.robotdolphins.org. It only works for existing Dolphin accounts and never creates new ones.
- A **Home tab** in Slack. Students see shop status, sign in/out buttons, their hours, the weekly leaderboard, and their tool sign-offs and badges.
- The existing **`/shop in CODE` / `/shop out CODE`** command, which works the same as before.
- **`/battery`** for battery tracking (see "Battery tracking" below).

All Slack traffic goes to Convex HTTP actions. There is no extra server.

| Slack feature | Convex route | Code |
| --- | --- | --- |
| Slash command `/shop` | `/slack/commands` | `convex/shopSlack.ts` |
| Slash command `/battery` | `/slack/battery` | `convex/batterySlack.ts` |
| Events (`app_home_opened`) | `/slack/events` | `convex/slackEvents.ts` |
| Buttons + modals | `/slack/interactions` | `convex/slackEvents.ts` |
| Sign in with Slack (OIDC) | `/api/auth/callback/slack` | `convex/auth.ts`, `convex/lib/slackIdentity.ts` |
| Home tab content | (none) | `convex/slackHome.ts` |
| Order Approve / Deny buttons | `/slack/interactions` | `convex/orderSlack.ts` |
| "Send to Dolphin Apps" workflow step | `/slack/events` (`function_executed`) | `convex/orderSlack.ts` |
| Link backfill | (CLI / dashboard) | `convex/slackAdmin.ts` |
| Shop plans + wrap-ups (Home section, modals, DMs) | `/slack/interactions` | `convex/shopComms.ts`, `convex/shopCommsSlack.ts`, `convex/shopPlans.ts` |
| #shop-today picture | (posted by a cron) | `convex/shopTodayImage.ts`, `convex/lib/shopTodaySvg.ts` |

## Your existing links carry over

Slack user IDs (`U…`) belong to the workspace, not to the app. So every row already in `slackAccountLinks` (from `/shop` linking) keeps working, whether you update your current Slack app or create a new one. **Updating the current app is recommended**: it keeps the same bot token, signing secret, and channel memberships.

## Setup (about 20 minutes)

### 1. Set Convex environment variables

Use the Slack app you already have at <https://api.slack.com/apps>.

- From **Basic Information**, copy the Client ID, Client Secret, and Signing Secret.
- From **OAuth & Permissions**, copy the Bot User OAuth Token.
- For your workspace (team) ID, open Slack in a browser. The URL looks like `app.slack.com/client/T01234567/...`, and the `T…` part is the ID.

```bash
bunx convex env set AUTH_SLACK_ID        "1234567890.1234567890"   # Client ID
bunx convex env set AUTH_SLACK_SECRET    "xxxxxxxxxxxxxxxx"        # Client Secret
bunx convex env set SLACK_TEAM_ID        "T01234567"               # only this workspace can sign in
# Already set from /shop. Re-set only if they changed:
# bunx convex env set SLACK_SIGNING_SECRET "..."
# bunx convex env set SLACK_BOT_TOKEN      "xoxb-..."
```

Add `--prod` to each command to target your production deployment. `SITE_URL`, `JWT_PRIVATE_KEY`, and `JWKS` should already be set from your Convex Auth setup.

### 2. Deploy the code

Deploy before step 4, because Slack checks each URL when you save the manifest.

```bash
bun install
bun run deploy:convex      # or: bunx convex deploy
```

Push to GitHub as usual so Vercel deploys the new sign-in button.

### 3. Find your Convex HTTP Actions URL

In the Convex dashboard, go to **Settings → URL & Deploy Key** and copy the **HTTP Actions URL**. It ends in `.convex.site`, not `.convex.cloud`.

In `slack/manifest.json`, replace each `https://YOUR-DEPLOYMENT.convex.site` with it (there are 4).

### 4. Apply the manifest

1. Go to <https://api.slack.com/apps> and open your current attendance app.
2. In the left sidebar, open **App Manifest**, switch to **JSON**, and paste in `slack/manifest.json`.
   - If your current `/shop` command or app name differs, either edit the manifest to match or accept the new names.
3. Click **Save**. If Slack says a request URL isn't verified, open **Event Subscriptions** and click **Retry**.
4. Slack will ask you to **reinstall to workspace** because of the new scopes. Approve it. If the Bot User OAuth Token changes, update `SLACK_BOT_TOKEN`.

### 5. Link students automatically (by exact name)

Dolphin accounts don't have emails, so the backfill matches on **exact full name**. It compares each Slack user's full name or display name with the student or lead profile's first + last name or display name. Do a dry run first; it changes nothing:

```bash
bunx convex run slackAdmin:backfillLinks '{"dryRun": true}'
```

Read the report:

- `linked`: links it would create.
- `conflicts`: things it skipped on purpose, such as two profiles with the same name, two Slack users with the same name, or a Dolphin account already linked.
- `studentsStillUnlinked`: students who will need to click **Connect my account** themselves (or fix their Slack name to match and rerun).

Then apply it:

```bash
bunx convex run slackAdmin:backfillLinks '{"dryRun": false}'
```

It only ever touches **student and lead** profiles, because anyone can change their Slack name. Slack guests are skipped. Running it again is safe.

### 6. Turn on Slack sign-in for mentors and admins

Staff accounts never link by name, and a plain link isn't enough for them to sign in. An admin has to confirm each one:

1. The mentor opens the Dolphin Apps Home tab in Slack, clicks **Connect my account**, and signs in to the website with their password once.
2. You check the Slack name next to their account:
   ```bash
   bunx convex run slackAdmin:listStaffLinks
   ```
3. If it's really their Slack account, trust it:
   ```bash
   bunx convex run slackAdmin:trustStaffLink '{"username": "their.username"}'
   ```

`untrustStaffLink` reverses it. A link that gets moved to a different account loses its trust automatically.

### 7. Test it

- [ ] In Slack, click **Dolphin Apps** under *Apps* in the sidebar. The **Home** tab shows your name and hours.
- [ ] While the shop is open, click **Sign in to shop**, enter the code from a shop screen, and check that Home updates.
- [ ] Enter a wrong code. The modal should show "That shop code is expired or invalid."
- [ ] On apps.robotdolphins.org, sign out, then click **Sign in with Slack**. You land on your dashboard.
- [ ] Sign in with Slack using an account that isn't linked. You should see the "isn't connected yet" message.
- [ ] `/shop in CODE` still works.

## Time sheet fixes (forgot to sign in or out)

Students fix their own time sheets from the Home tab, and a mentor approves with one click.

**Students** see a **Time sheet** section on the Home tab:

- **Fix time** next to each session that was auto-closed in the last 14 days. They pick when they actually left and add a reason.
- **I forgot to sign in** to add a session they never signed in for. They pick arrival and departure times and add a reason. This only works if the shop was actually open then, and the session can't overlap one they already have.
- Pending requests show as "Waiting for a mentor." When a mentor decides, the student gets a DM from Dolphin Apps and their Home tab updates.

**Limits:** last 14 days only, no future times, and at most 5 pending requests per student. There's no cap on session length, but a fixed sign-out can't be later than when the shop closed, and a missed sign-in has to fit inside a time the shop was open.

**Mentors** get each request posted in a channel with **Approve** and **Deny** buttons. The message updates to show who decided.

- Approving a **fix** marks the session complete with the new sign-out time.
- Approving a **missed sign-in** creates a completed session.
- The reason is saved in the record's review note.
- Only staff with a **trusted** Slack link (step 6) can approve, and nobody can approve their own request.

### Setup

1. Create a private channel (for example `#mentor-queue`) and invite the app: type `/invite @Dolphin Apps` in it.
2. Copy the channel ID: open the channel → click its name → the ID is at the bottom (starts with `C`).
3. Set it in Convex (Production → Environment Variables): `SLACK_APPROVALS_CHANNEL_ID`. If it isn't set, requests go to `SLACK_ATTENDANCE_CHANNEL_ID`.
4. Deploy (`bun run deploy:convex`).

The existing review page on the website still works for anything older than 14 days or for special cases.

## Battery tracking

`/battery` works for **anyone in the workspace**, linked or not (Slack's request signature is the gate). Linked students are logged under their Dolphin name; others under their Slack name.

| Command | Does |
| --- | --- |
| `/battery` | 5199 fleet status with Into robot / Out of robot / Beak check / Analyzer run buttons |
| `/battery in` · `out` · `check` · `analyzer` | Opens that form directly |
| `/battery comp 3` · `/battery p2` · `/battery sparky` | One battery: cycles, last Beak reading, last analyzer run, buttons |
| add `9271` | Same thing for the 9271 fleet |

### Setup

1. Re-apply `slack/manifest.json` (it adds the `/battery` command; no new scopes, so no reinstall should be needed).
2. Deploy Convex (`bun run deploy:convex`).
3. Optional: post every into/out/analyzer log to a channel. Invite the app to it, then set `SLACK_BATTERY_CHANNEL_ID`.

## Purchase approvals (mentors only)

New purchase requests post to a private mentor channel, **#purchase-approvals**, with **Approve** and **Deny**
buttons. Students never see these buttons.

1. Create a private channel (for example `#purchase-approvals`) and invite the app: `/invite @Dolphin Apps`.
2. Set its ID: `bunx convex env set SLACK_ORDERS_CHANNEL_ID "C0123456789"` (add `--prod` for production).
3. Set the student-facing channel too: `bunx convex env set SLACK_PURCHASE_REQUESTS_CHANNEL_ID "C0730Q4BMU1"`
   so requests made on the website also get a card in #purchase-requests.

- **Approve** approves it right away. **Deny** opens a short form for the reason.
- The message updates to show who decided. Only staff with a **trusted** Slack link (step 6 above) can decide.
- Students get **no DMs**. Everything they see is the card in #purchase-requests (below).

If `SLACK_ORDERS_CHANNEL_ID` isn't set, nothing posts; approvals still work on the website.

## #purchase-requests workflow ("Send to Dolphin Apps" step)

Students keep using the bookmarked purchase request form in #purchase-requests. A custom workflow step,
**Send to Dolphin Apps**, saves each submission as an Orders request and posts a **read-only** card in the channel:
the request, its status, a link, and "Questions? Reply in this thread". There are no approve buttons on it.
Mentors approve in #purchase-approvals (`SLACK_ORDERS_CHANNEL_ID`) or on the website.

What happens to each submission:

- The team on the form picks the season: `9271` goes to 9271; `5199` and `9199` (B-team) go to 5199's budget.
- A blank or non-numeric quantity becomes 1, and a missing or non-link "link" is flagged for the mentor.
  A description typed into Part Number ("2 pack") is moved to the notes. McMaster part numbers come from the link.
- The link is looked up for vendor, price and SKU (skipped when the page sells several options and the link
  doesn't say which one).
- The card updates as the request is approved, denied (with the reason), ordered and delivered. A denial or
  an arrival also gets a thread reply that tags the requester. Students get no DMs about purchases.
- Students don't need a Dolphin Apps account to request. When they sign in with Slack later, their earlier
  requests become theirs.

### Setup (once)

1. **App settings → App Manifest:** paste `slack/manifest.json` and save. It adds the `send_purchase_request`
   step, the `function_executed` event, `function_runtime: remote`, `org_deploy_enabled: true` (Slack requires
   apps with workflow steps to be org-ready) and the `chat:write.public` scope (to post in #purchase-requests
   without being invited). Reinstall the app when Slack asks.
2. **Deploy Convex** so `/slack/events` knows the new step.
3. **Workflow Builder → the purchase request workflow → Edit:**
   - Keep the form step.
   - Add a step: search **Dolphin Apps → Send to Dolphin Apps**. Fill each input with the form's answer
     (insert variable): Requested by = *Person who used this workflow*, Team, Item, Part number, Quantity,
     Link, Notes. Set **Post in channel** to #purchase-requests.
   - Delete the old "Send a message to #purchase-requests" step (otherwise each request is posted twice).
   - Publish.
4. Submit a test request. You should see the card in #purchase-requests, and an Approve/Deny card in
   #purchase-approvals.

If the step fails, Workflow Builder shows the step's error (for example "There's no active 9271 season in Dolphin
Apps"). Convex logs show the details.

## Shop queue (Slack List, Home tab, Manufacturing Request form)

The Slack app needs `lists:read` and `lists:write` (in `manifest.json`); after updating the manifest, reinstall the app.

### Setup (once)

1. Set the channel and who can add List views:

   ```bash
   bunx convex env set --prod SLACK_MANUFACTURING_CHANNEL_ID "CLGBRRL6N"     # #manufacturing
   bunx convex env set --prod SLACK_SHOP_QUEUE_EDITOR_IDS "U05BWGKUDMZ"      # comma-separated
   ```

2. Dolphin Apps → Parts → Admin → Shop processes → **Create list in Slack**. Open the List in Slack, group by
   **Machine**, and add it to #manufacturing as a tab.
3. Workflow Builder → the **Manufacturing Request** workflow → add step **Dolphin Apps → Add to shop queue** after
   the form. Map: Requested by = Person who used this workflow, Part, Team, Quantity, Due date (and Process / Notes
   if the form has them), Post card in = #manufacturing. Then delete the old message step with the
   **I'll Make This!** button; the new card has **I'll make this**, **Done** and **Set steps**.
4. Publish the workflow.

## Robot tracker (CAD checks and the morning summary)

- **CAD check cards**: one per check, posted when the designer submits it. **I'll check it** claims it. **Mark what I
  checked** opens a form with the checklist; ticked items get your name, and you can list something to fix, send it
  back, or sign it off.
- **Home tab > Robot**: your tasks with **Done**, checks that need you, and where each subsystem is.
- **Morning summary**, about 9:30 AM: where each subsystem is, what's late or blocked, and what's due today. It
  mentions the people on those tasks. It stays quiet when there are no tasks, checks or problems.

### Setup (once)

Nothing shows in Slack until these are set. Use either one or both. No new Slack permissions are needed; for a private
channel, invite the Dolphin Apps bot first.

```bash
bunx convex env set --prod SLACK_CAD_CHECK_CHANNEL_ID "C..."   # CAD check cards
bunx convex env set --prod SLACK_ROBOT_CHANNEL_ID "C..."       # morning summary
```

Add `_9271` (or `_5199`) to either name to give one team its own channel. Mentors need a trusted Slack link to mark
checks from Slack, the same as opening the shop.

## Shop plans and nightly wrap-ups

Students tell us about when they'll get to shop each day (or that they're not coming), and each subsystem posts one wrap-up per shop night. If a subsystem hasn't posted by the reminder time, the people from that subsystem who are in shop get a DM.

- **Home tab → Shop plans.** Shows your subsystem, the days you're coming, and whether tonight's wrap-up is posted. **Plan my shop days** opens a form with the scheduled shop days for the rest of this week and next week (Mon–Sun), each with an arrival-time pick (opening, then every 30 minutes until 9:00 PM) or **Not coming**, plus "My subsystem". At the bottom, **Plan the season** links to the website. There's no "same every week" option on purpose: each day is its own answer.
- **Shop → My plan** (website, everyone): every scheduled shop day through the season end, same picks, saves as you go.
- **Shop → Schedule** (mentors) is the one schedule: shop days and opening times, season start/end, and closed days (competitions, holidays). Plans, the #shop-today picture and DMs only run on scheduled, in-season, not-closed days. "Open shop automatically" is a separate switch that only controls auto-starting the session.
- **Shop → Tonight** (mentors): open/close shop, the code, a live board of who planned, who's here and who's late by subsystem (with wrap-up status), and the signed-in list. **Students** merges the old Records, Review and Reports pages; old links redirect.
- **#shop-today picture (optional).** On scheduled shop days, a set time before opening (default 30 minutes), the bot posts a picture of who's coming, grouped by subsystem (then "No subsystem yet" and Mentors), with arrival times. It has **Plan my days** and **Plan the season** buttons. If nobody has planned, nothing posts (Post now still says so). Once shop opens, the same post is redrawn every 5 minutes when something changes: a check mark for people signed in, "late" for people 20+ minutes past their time, "left", and "no plan" for walk-ins. Pictures are stored in Convex file storage and deleted after 45 days.
- **Plan button to pin.** Shop → Plans → Settings → **Post plan button** posts a message with **Plan my days** in #shop-today. Pin it in Slack (the bot can't pin), so the button is always there. **Post tonight's wrap-up** shows on shop nights.
- **Wrap-up form.** Subsystem, who was here, what got done, what's next and who's doing it, and anything blocked. It posts to the team's nightly updates channel (a second post for the same subsystem that night goes in the first one's thread).
- **Evening reminder DM (optional).** At the set time on a day with a shop session, each subsystem with no wrap-up gets a DM to its members who signed in that day. If nobody from that subsystem signed in, the members who planned to come get it instead. The DM has a **Post the wrap-up** button.
- **Weekly check-in DM (optional).** At the set day and time (default Sunday 6:00 PM), students and leads who haven't answered any day of next week get a DM with a **Plan my shop days** button. Answering "Not coming" counts.
- **Shop → Plans tab** (mentors, instructors, admins, leads): tonight's wrap-up status per subsystem, who's coming each day, planned vs. signed in for the last two weeks, and a roster to fix anyone's subsystem. Mentors change the settings there.

Subsystems are the ones in Parts for the team's active season, so add or rename them in Parts > Admin.

### Setup (once)

1. Deploy (`bun run deploy:convex`). No new Slack scopes or manifest changes are needed: posting uses `chat:write` and `chat:write.public`.
2. On apps.robotdolphins.org go to **Shop → Plans → Settings** and paste the channel IDs for #5199-nightly-updates and #9271-nightly-updates.
3. Ask students to open the Dolphin Apps Home tab and click **Plan my shop days** once to pick their subsystem.
4. When you're ready, turn on **Wrap-up reminders** (default 9:15 PM) and **Weekly check-in DM**, and save. Both are off until you do.
5. For the picture: create #shop-today, invite the bot (`/invite @Dolphin Apps`), paste its channel ID under **#shop-today picture**, set **Season ends**, turn it on, and save. **Preview today** draws it without posting; **Post today now** posts it. It only runs on days in the shop schedule (Shop → Display → schedule).

The picture is drawn as SVG and turned into a PNG with `@resvg/resvg-wasm`. The `.wasm` file and fonts are loaded from the website (`public/slack/resvg.wasm`, `public/slack/fonts/`), so the npm package version and that file have to match (both 2.6.2). If you upgrade the package, copy `node_modules/@resvg/resvg-wasm/index_bg.wasm` to `public/slack/resvg.wasm`.

To see who would get tonight's reminder without sending anything:

```bash
bunx convex run shopComms:previewReminders
```

## How Sign in with Slack decides who you are

`convex/lib/slackIdentity.ts`:

1. Rejects anyone outside `SLACK_TEAM_ID`. If `SLACK_TEAM_ID` isn't set, Slack sign-in is turned off completely.
2. Looks up the `slackAccountLinks` row for that Slack user. With no link there's no sign-in, and it never guesses.
3. Refuses inactive profiles and kiosk accounts.
4. **Staff (admin, mentor, instructor) also need a trusted link** (step 6). A student can't get admin access by tricking a mentor into clicking the student's "Connect" link.

It never creates a new Dolphin account. Accounts are still provisioned by admins, and the password login still works for everyone.

## Troubleshooting

- **Home tab says "This app's Home tab is under construction" or stays blank.** `app_home_opened` isn't reaching Convex. Check the Event Subscriptions URL, and look at Convex **Logs** for `views.publish failed`.
- **Sign in with Slack bounces back to the sign-in page.** In Convex Logs, `SLACK_SIGNIN_NO_MATCH` means the person isn't linked yet, and `SLACK_SIGNIN_WRONG_WORKSPACE` means `SLACK_TEAM_ID` is wrong, `SLACK_SIGNIN_NOT_CONFIGURED` means it isn't set, and `SLACK_SIGNIN_STAFF_NOT_TRUSTED` means a staff link hasn't been trusted yet (step 6). Also check that the redirect URL in the Slack app exactly matches `…convex.site/api/auth/callback/slack`.
- **`users.list failed: missing_scope`.** Reinstall the app after adding `users:read`.
