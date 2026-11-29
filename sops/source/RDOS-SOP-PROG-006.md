id: PROG-006
title: Autonomous Development and Validation
dept: Electrical & Software
style: Procedure
owner: Programming Lead
audience: Public
version: 0.3
date: Nov 28, 2026
summary: An auto is only competition-ready when it does the same thing ten runs in a row. Build it from reusable pieces, record every run, tune from logs, and cut scope before you cut reliability.

## At a glance
1. **Plan:** what it scores, in what order (see Plan the auto)
2. **Build:** paths plus reusable actions (see Build it)
3. **Test:** video and logs every run (see Test every run)
4. **Validate:** 10 in a row (see Competition-ready check)
5. **Speed up:** only after it's consistent (see Optimize)

## Plan the auto
1. With strategy, list the autos we need: starting spots, pieces scored, and backups if a partner needs our spot.
2. Score the surest points first. Leave time margin at the end.
3. Decide what happens if a sensor or camera fails: timeouts and a safe fallback for every wait. [Team rule]

## Build it
1. Draw paths in [EDIT: our path tool]. Split autos into short paths and compose them in code.
2. Build actions (intake, score, aim) as reusable commands so every auto uses the same tested pieces.
3. Mirror and alliance-flip paths instead of redrawing them. Keep field coordinates fixed to the blue origin.
4. Use vision to correct position only where the tags are clearly visible (see RDOS-SOP-PROG-007).

## Test every run
1. Record a video of every run. [Team rule]
2. Save the log for every run, named with the auto and the run number (see RDOS-SOP-PROG-002).
3. Note the time of each key action (each score) and compare to the plan.
4. Change one thing at a time. Tune from the data, not from how it looked.

## Competition-ready check
- [ ] Runs correctly **10 times in a row** on a practice field. [Team rule]
- [ ] Works from both alliances and mirrored starts.
- [ ] Finishes inside the auto period with margin.
- [ ] Fails safe: if a piece is missed or a camera drops, the robot stops or falls back instead of doing something dangerous.
- [ ] Auto chooser names are clear and the drive team knows each one's start position.

TIP: Consistently scoring 3 beats sometimes scoring 4. Downscope when it isn't reliable yet.

## Optimize
Only after the auto passes the check: raise path speeds and constraints, speed up mechanisms, and tighten paths. Re-run the 10-in-a-row check after every change.

## Sources
- [WPILib documentation](https://docs.wpilib.org)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Aligned to Robot Dolphin roles, terms and handbook; removed outside-team references | Claude |
| 0.3 | Nov 28, 2026 | Generalized to last across seasons: removed product names, pointed limits to the current Game Manual, updated for current FIRST changes | Claude |
