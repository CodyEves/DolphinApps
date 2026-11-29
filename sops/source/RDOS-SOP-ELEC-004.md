id: ELEC-004
title: Pneumatics
dept: Electrical & Software
style: Procedure
owner: Electrical Lead
audience: Public
version: 0.3
date: Nov 28, 2026
summary: Compressed air stores a lot of energy. How to build a legal pneumatic system, charge it, vent it, and work on a robot that has air in it.

## At a glance
1. **Legal parts:** rated and FRC-legal (see Building the system)
2. **Two pressures:** 120 stored, 60 working (see Pressure limits)
3. **Vent before work:** gauges at zero (see Working on a pressurized robot)
4. **Check relief valve:** 125 psi (see Before each event)

## Pressure limits
These numbers have stayed the same for many seasons, but they are FRC rules: check the current Game Manual every season, because the rule numbers, the legal parts and how the compressor is controlled do change. [Source: FIRST]

| Side | Limit |
|---|---|
| Stored pressure | 120 psi maximum; the compressor must stop automatically at or below 120 psi |
| Working pressure | 60 psi maximum, set by the regulator |
| Relief valve | Set to 125 psi, attached at the compressor outlet |
| Parts on the stored side | Rated for at least 125 psi |
| Parts on the working side | Rated for at least 70 psi |
| Tubing | No larger than 1/4 in. outside diameter |
| Compressor | Only one on the robot |

## Building the system
1. Order: compressor, relief valve, tanks and pressure switch or sensor (stored side), regulator, then valves and cylinders (working side).
2. Install a **gauge on both sides** of the regulator, where they're easy to read.
3. Install an easy-to-reach **manual vent plug valve** that releases all pressure. [Source: FIRST]
4. Use only FRC-legal pneumatic parts. Note the flow arrow on the regulator and valves.
5. Cut tubing square, push it fully into fittings, and tug test each one.
6. Route tubing away from sharp edges and moving parts, like wiring.

## Charging
1. Glasses on for everyone near the robot.
2. Close the vent valve and enable the robot so the compressor runs.
3. Watch the stored gauge. The compressor should stop around 115–120 psi and restart around 95 psi. It must stop at 120 psi or less. If it doesn't, disable at once and open the vent.
4. Check the working gauge reads 60 psi or less.
5. Listen for leaks. Spray soapy water on suspect fittings.

## Working on a pressurized robot
DANGER: **Cylinders can fire without warning while there's air in the system.** Vent all pressure before you reach into any pneumatic mechanism or loosen any fitting. [Team rule]

1. Disable the robot and unplug the battery.
2. Open the vent plug valve and wait until **both gauges read zero**.
3. Leave the vent open while you work, and tell the people around you.
4. Never point a cylinder or open tube at anyone.

## Before each event
- [ ] Relief valve opens at 125 psi (test it with the compressor and watch the stored gauge). [Lead]
- [ ] Compressor stops at or below 120 psi.
- [ ] Working pressure 60 psi or less.
- [ ] Vent valve reachable with bumpers on.
- [ ] No leaks: robot holds pressure for [EDIT: e.g. 10 minutes] with the compressor off.

## Sources
- [FIRST FRC Pneumatics Manual](https://www.firstinspires.org/hubfs/web/program/frc/resources/pneumatics-manual.pdf)
- [FRC Season Materials: Game Manual, Team Updates and Inspection Checklist](https://www.firstinspires.org/resources/library/frc/season-materials)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Aligned to Robot Dolphin roles, terms and handbook; removed outside-team references | Claude |
| 0.3 | Nov 28, 2026 | Generalized to last across seasons: removed product names, pointed limits to the current Game Manual, updated for current FIRST changes | Claude |
