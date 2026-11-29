id: BUILD-007
title: Assembly Standards: Fasteners, Rivets, Bearings and Tapping
dept: Build Season
style: Standard
owner: Assembly Lead
audience: Public
version: 0.1
date: Nov 28, 2026
summary: The team's rules for putting a robot together so it doesn't shake apart: standard bolts, how they're retained, washers and crush blocks, rivets, bearings, tapping, motor mounting and cutting tube.

## At a glance
1. **Standard bolt:** #10-32, retained every time (see Bolts and retention)
2. **Spread the load:** washers and crush blocks (see Washers and crush blocks)
3. **Rivets:** right size, right grip (see Rivets)
4. **Bearings:** press the outer race (see Bearings and shafts)
5. **Tap straight:** back out, don't rush (see Tapping)
6. **Mount motors:** star pattern, threadlocker (see Mounting motors)
7. **Cut tube:** measure from a whole hole (see Cutting tube)

## Bolts and retention
- **Standard size: #10-32.** Also common: 1/4-20 and #8-32. Ask before introducing another size. [Team rule]
- **Button head:** low profile, clean look, tight spaces. **Socket head:** stronger and harder to strip; use for high loads.
- Every bolt is retained one of three ways, never "just tight": [Team rule]
  1. **Nyloc nut.** At least one full thread showing past the nylon.
  2. **Tapped hole plus threadlocker.**
  3. **Rivet nut** for blind spots.
- Threadlocker: medium strength (blue) on most bolts; [EDIT: product and strength] for motor and gearbox bolts. **Never use threadlocker on polycarbonate**; it cracks it. [Team rule]
- Start every bolt in a pattern by hand before tightening any of them, then tighten in a star pattern.
- Nyloc nuts go on with the nylon side away from the bolt head. Hold the nut with a wrench while you turn the bolt.

## Washers and crush blocks
- **Washers** spread the clamping load. Use them under bolts through polycarbonate, HDPE, 3D prints and thin aluminum, or the plate bends and cracks.
- **Crush blocks** (a spacer inside the tube) stop thin-wall tube from collapsing. Use them for any bolt through tube, especially dead axles.

## Rivets
1. Common size: 3/16 in. blind rivets (fits close to a #10 hole). [EDIT: list the rivets we stock and their grip ranges]
2. Pick the rivet whose **grip range** matches the total thickness of what you're joining.
3. Hole must be clean and deburred. Set the rivet square to the surface.
4. To remove: drill out the head with a bit the size of the rivet body, then punch out the rest.
5. Recycle mandrels in [EDIT: bin].

## Bearings and shafts
- Press bearings with the arbor press, pushing on the **outer race only**, with the press tool for that size (see RDOS-SOP-MACH-008).
- Hex shaft is standard: 1/2 in. hex (thunderhex for bearings that need it). Retain every shaft with collars, a bolt and washer in a tapped end, or a clip.
- Take the shortest shaft that works, and cut to length; don't leave long stubs.
- Handle bearings gently and keep them out of chips.

## Chain, belts and gearboxes
1. **Chain:** break and rejoin with a chain breaker; tension with a tensioner or turnbuckle so it can't jump a sprocket.
2. **Belts:** use the belt size from CAD; never stretch a belt over a flange.
3. **Planetary gearboxes:** read the vendor guide first. Put the biggest reduction stage next to the motor, threadlocker on set screws, and add a belt or chain stage after the gearbox for arms that take shock loads. Avoid three stages when you can.
4. **Lubricate:** a few drops of light oil (for example Tri-Flow) on planetary gears and chain; dry PTFE spray on gearbox teeth while turning the gearbox. [EDIT: our lubricants]

## Tapping
1. Drill the correct tap drill size (check the chart). [EDIT: chart location]
2. Keep the tap perpendicular. Use the tapping guide or hand tapping machine when possible.
3. Cutting fluid for aluminum; water to cool on 3D prints.
4. Turn in, and when you feel resistance back out 2–4 turns to break the chip. Never force it. Taps snap.
5. Don't tap deeper than the threads need. Blow out or vacuum chips after.

## Mounting motors
1. Fit the pinion or pulley made for that motor, with spacers so it lines up with the end of the shaft. Retain it with a washer and bolt.
2. Bolt length = plate thickness + about 1/4 in. into the motor face. Too long hits the windings. [EDIT: check against the motor's datasheet]
3. Use every mounting hole, tightened in a star pattern, with threadlocker.

## Cutting tube
1. Find the tube's offset: the distance from the end to the first whole hole. Pre-drilled holes are usually on 1/2 in. centers.
2. Measure from a whole hole that will stay in the finished part, not from the ragged end.
3. Mark the cut line all the way around, and circle the hole you measured from.
4. Cut on the bandsaw (see RDOS-SOP-MACH-001), deburr, then label the part.

## Saving material
- Use old pre-drilled tube, bearings and spare shaft first.
- When taking something apart, save all COTS parts in labeled bins. Ask before throwing anything away. [Team rule]

## Sources
- [Team 581 Assembly Training & Standards](https://www.team581.com/resources)
- [Team 581 2025 Summer Assembly Pathways](https://www.team581.com/resources)
- [Spectrum 3847 Build training (B-series)](https://spectrum3847.org/resources/training/)
- [Spectrum 3847 D2.1 Kit Drivetrain, D2.2 Greyt Elevator and D2.10 Versaplanetary Gearboxes](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
