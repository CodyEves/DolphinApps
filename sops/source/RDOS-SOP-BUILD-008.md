id: BUILD-008
title: Swerve Module Service and Calibration
dept: Build Season
style: Procedure
owner: Manufacturing Lead
audience: Public
version: 0.3
date: Nov 28, 2026
summary: Keep the swerve modules healthy: when to swap tread and wheels, how to do it without losing parts, how to regear, and how to recalibrate encoder offsets and wheel size after any service.

## At a glance
1. **Inspect:** tread, spin, play (see When to service)
2. **Set up:** robot on the cart, parts in bins (see Before you start)
3. **Tread swap:** dated, threadlocked (see Tread swap)
4. **Wheel swap:** gear and shim kept together (see Wheel swap)
5. **Recalibrate:** offsets and wheel size (see Calibration after service)
6. **Log it:** module, date, what changed (see Records)

## Our modules
| Item | Ours |
|---|---|
| Module | [EDIT: vendor and model] |
| Drive / steer motors | [EDIT: models] |
| Gear ratio | [EDIT: ratio] |
| Vendor manual | [EDIT: link] |
| Spare parts tote | [EDIT: location] |

Follow the vendor's manual for anything not on this page. [Team rule]

## When to service
| Sign | Action |
|---|---|
| Tread smooth, flat or torn | Tread swap. Always before an event [Team rule] |
| Wheel won't spin or steer freely | Wheel swap and clean |
| Clicking, grinding or play in a module | Pull it from the robot; Lead inspects |
| Robot drives crooked after service | Recalibrate offsets |

## Before you start
1. Robot disabled and the battery unplugged.
2. Put the robot on the cart with the module you're working on hanging off the edge, so you can reach it from above and below.
3. Lay out bins: one per module. Losing one shim or gear can disable a module.
4. Clean work area; grease stays in the bins, not on the bench.

## Tread swap
1. Write today's date on the underside of the new tread.
2. Remove the old tread's bolts with a power driver on a low clutch. Throw away any bolt with a rounded drive.
3. Put threadlocker in the wheel's threaded holes.
4. Start every bolt by hand with the manual driver before tightening any. Don't cross-thread.
5. Tighten all bolts by hand. Write the removal date on the old tread and discard it.

## Wheel swap
1. Remove the wheel bolts (top and bottom) and set the bevel gear and shim from that wheel in its bin.
2. Clean carpet fibers and gunk out of the module.
3. Fit the new wheel with the same bevel gear and shim. Threadlocker on every bolt; start all before tightening any.
4. Grease the gears generously with [EDIT: grease type].
5. Spin the wheel and steer it by hand. It must move freely with no clicking.

## Regearing [Lead]
Changing the drive pinion changes top speed and acceleration. Do it only when the Drive Coach and Programming Lead agree, and update the gear ratio in code the same day. [Team rule]

## Calibration after service
Any time a module, wheel or steering encoder is removed, a programmer recalibrates before anyone drives. [Team rule]

1. Point all four wheels straight forward with the bevel gears on the same side.
2. Read each module's absolute encoder and save it as that module's offset (in [EDIT: the vendor tool or our code's config file]).
3. Drive slowly forward on blocks, then on the floor. A wrong offset drives crooked; 180° off drives backward.
4. After a tread change, measure the effective wheel radius (drive a measured distance and compare odometry) and update it in code. Worn tread is smaller than the nominal size.
5. Power on and leave the robot still for a few seconds so the gyro can calibrate.

## Records
Log every service in [EDIT: swerve log or training tool]: module, date, tread or wheel changed, offsets updated, who did it.

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Aligned to Robot Dolphin roles, terms and handbook; removed outside-team references | Claude |
| 0.3 | Nov 28, 2026 | Generalized to last across seasons: removed product names, pointed limits to the current Game Manual, updated for current FIRST changes | Claude |
