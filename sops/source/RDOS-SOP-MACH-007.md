id: MACH-007
title: xTool MetalFab CNC Laser Cutter (1200W)
dept: Machines
style: Procedure
owner: Cody Eves
audience: Public
version: 1.0
date: Nov 28, 2026
status: Draft
link: xTool MetalFab support | https://support.xtool.com/article/1913
summary: Standard operating procedure for cutting sheet metal on the MetalFab CNC Cutter with the 1200W laser source. This is a Class 4 laser: only signed-off operators run it, inside a marked laser area, with the lid closed, watching until the job finishes. Laser welding has its own SOP.

## At a glance
1. **Gear up:** OD 6+ laser glasses, natural-fiber clothing, closed toes (see Safety essentials)
2. **Set the laser area:** sign up, light on, key from a mentor (see Set up the laser area)
3. **Pre-use check:** lid, lens, nozzle, drawer, exhaust (see Pre-use check)
4. **Gas & nozzle:** matched to the metal and thickness (see Pick the gas and nozzle)
5. **Load & clamp:** sheet flat on the slats, in the fixtures (see Cut a part)
6. **Set up the job:** DXF, material preset, lead-ins (see Cut a part)
7. **Frame & cut:** frame, focus, lid closed, stay with it (see Cut a part)
8. **Shut down:** key out, power off, gas off (see Shutdown and cleanup)

Tags used in this SOP: [Source: xTool] comes straight from xTool's user guide, safety pages or support articles. [Team rule] is a Robot Dolphin Family rule. [Operator] [Lead] [Mentor] mark who is allowed to do a task.

## Safety essentials
The MetalFab CNC Cutter has no laser of its own. It carries the head of the MetalFab Laser Welder, and once the two are connected xTool classifies the system as a Class 4 laser product, for trained users only. The working beam is invisible infrared (1080 nm) and can blind or burn you from a direct, reflected or scattered hit. The red dot you see is only the low-power aiming laser. [Source: xTool]

CARD: Wear
- Laser safety glasses rated **OD 6+ at 1080 nm**, for everyone inside the laser area while the key is in
- Z87+ safety glasses or a face shield when chipping slag or cleaning the bed
- Long sleeves and long pants in cotton or wool; closed-toe leather shoes
- Heat-resistant gloves to unload parts. They stay hot long after the cut
- Hair tied back and secured

CARD: Remove before running
- Lighters, aerosol cans, rags and paper from on, under and around the machine
- Fleece, nylon and other synthetics that melt if a spark lands on them
- Hoodie strings, lanyards and loose sleeves near the open bed
- Headphones (you need to hear the buzzer)

CARD NO: Never cut
- **Plastics of any kind:** polycarbonate, ABS, Delrin, HDPE, SRPP. Those go on the router (RDOS-SOP-MACH-003)
- PVC, vinyl or anything containing chlorine
- **Pure copper**, gold, silver or other highly reflective metals. They can reflect the beam back into the laser
- Wood, G10, carbon fiber, foam or any other non-metal
- Metal you can't identify, and galvanized or painted stock without mentor approval (zinc and paint fumes)

WARNING: **Invisible beam.** You can't see the 1080 nm working beam, and it can cause permanent eye damage before you feel anything. Never look into the nozzle, never open the lid or reach in while a job is running, and never run with any part removed. Diffuse light can leak from the side openings and the riser base, and from the head cable slot if the cable fixing block is missing. [Source: xTool]

WARNING: **Fire and sparks.** Cutting throws sparks and molten slag out of the bottom of the machine, and farther when you cut near the edges of the bed. Keep flammables away from the machine and its base, keep everyone at least 50 cm (20 in.) from the spark zone, and keep a fire extinguisher within reach. [Source: xTool]

WARNING: **Fumes.** Cutting metal makes metal fume and fine dust, and thick plate makes a lot more. The exhaust fan must run to the fume purifier or outdoors for every cut, with its outlet pointed away from the operator. Never cut in a closed room with no extraction. [Source: xTool]

CAUTION: **Compressed gas.** Use only nitrogen, argon, oxygen or compressed air. Cylinders must be in date, chained upright, capped when not connected, and kept away from heat, sparks, sunlight and the beam path. Check for leaks and damage before use. [Source: xTool] Oxygen makes any fire burn hotter: never put oil or grease on an oxygen fitting. [Team rule]

TIP: xTool's FAQ says the lid window blocks 1080 nm light, while its safety pages require OD 6+ goggles for anyone in the laser area. We follow the stricter rule: laser glasses on whenever the key is in.

### Stop the job and wait for the head to park before you…
- open the lid
- adjust, flip or remove the sheet or a part
- change or clean the nozzle or lens protector
- reach into the bed or pull the drawer
- move the slats or fixtures

### Shop rules for this machine [Team rule]
1. **Never leave it running.** Watch every cut through the lid window until the indicator turns green. xTool says the machine must never run unattended. If you must step away, pause the job first.
2. **One operator, one laser area.** Only the operator and a trainer stand inside the floor tape, both in laser glasses. No visitors or outreach demos with the key in.
3. **The key lives with a mentor.** It goes in only when a signed-off Operator is ready to cut, and comes back out at shutdown.
4. **Never bypass the lid interlock or the key.** No magnets, tape or jumpers on any switch.
5. **Know the metal.** If you can't name the alloy and thickness, it doesn't go on the bed. Read the SDS for anything new.
6. **Oxygen cuts need a mentor in the room.**
7. **Not tired, not rushed.** Don't run it when you're exhausted at the end of a build night.

## Who may use it
The handbook says students may not use any tool or machine until they have completed the required training and been approved for that activity. xTool also requires a designated Laser Safety Officer (LSO) and limits Class 4 operation to people trained in laser safety. [Source: xTool] On this machine, approval comes in three levels. [Team rule]

| Level | May do | How to get there |
|---|---|---|
| [Operator] | Set up the laser area, pre-use check, load and clamp sheet, run approved files with xTool presets, frame and cut, clean the nozzle, empty the drawer, shutdown | Shop safety certification, xTool's Laser Safety Awareness Training, read this SOP, then every skill in Training and sign-off signed off by a Lead or mentor in the training tool |
| [Lead] | Everything an Operator does, plus nozzle swaps, lens protector changes, focus, red-dot and camera calibration, compressor or nitrogen setup, 20-hour maintenance | Signed-off Operator with [EDIT: number] logged jobs; appointed by a mentor |
| [Mentor] | LSO duties, key custody, oxygen cylinder setup and oxygen cuts, moving the head between the welder and the cutter, firmware updates, electrical, anything not covered here | Adult mentor or teacher. Our LSO is [EDIT: LSO name] |

## Know the machine
The system is two machines working as one: the Laser Welder supplies the beam and gas, and the CNC Cutter moves the head. xTool's diagrams don't number the parts, so these callout numbers are ours. Put matching number labels on the machine so a printed copy lines up. [Team rule]

| # | Part | Where | What it does |
|---|---|---|---|
| (#1) | **Laser Welder (main unit)** | Beside the cutter | The 1200W fiber laser source, power switch and gas inlet. The cutter can't run without it |
| (#2) | **Access-control key** | USB port on the Laser Welder | No key, no laser. Pull it and processing is disabled. Doubles as the remote interlock connector. With power on and the key in, the laser may fire at any time |
| (#3) | **Emergency stop, welder** | Laser Welder | Shuts off the laser source. Twist to release |
| (#4) | **Emergency stop, cutter** | CNC Cutter | Shuts off the cutter; the indicator goes solid red. Twist to release |
| (#5) | **Protective lid** | Top of the cutter | Laser-blocking window. Interlocked: opening it disables the laser |
| (#6) | **Annular indicator and buzzer** | Cutter | Shows machine status (see Indicator and buzzer) |
| (#7) | **Cutting head** | On the gantry carriage, held by a toggle latch | The welder's head with a cutting tip fitted. Its cable must never touch the X-axis rail |
| (#8) | **Cutting nozzle** | Tip of the head | Ordinary, SaveGas (telescopic, with a ceramic ring) or double-layer for oxygen |
| (#9) | **Focus knob** | On the head | Sets the focus position to the value xTool Studio recommends |
| (#10) | **Lens protectors** | Inside the head | Two thin windows that keep spatter off the optics. Consumable |
| (#11) | **Slats** | Bed | Toothed supports the sheet sits on, one empty slot between each |
| (#12) | **Fixtures, knobs and linkage lever** | Left and right of the bed | Clamp the sheet edges. The left fixture slides on a rail |
| (#13) | **Pass-through slots** | Sides | Feed long stock through the machine, 610 mm wide and any length |
| (#14) | **Baseplate (drawer)** | Under the bed | Catches slag and drops. Lined with sand or water |
| (#15) | **Exhaust fan and smoke pipe** | Riser base | Pulls fumes out to the purifier or outdoors |
| (#16) | **Cable fixing block** | Head cable slot | Must be installed or laser light can leak |

### Other things you'll use
- **Gas supply:** xTool air compressor with air dryer, a nitrogen cylinder, or an oxygen cylinder, connected to the Laser Welder's gas inlet. Ours: [EDIT: our gas supply]
- **xTool Studio:** the control software, on [EDIT: shop computer]. XCS is xTool's older software and is no longer maintained.
- **Fume extraction:** [EDIT: purifier model or outdoor vent]
- **Fire extinguisher:** [EDIT: location and type]
- **Calipers:** to confirm sheet thickness before every job.

### Capacity
| Spec | MetalFab CNC Cutter with 1200W source |
|---|---|
| Bed (internal working area) | 610 × 610 mm (24 × 24 in.) |
| Pass-through | 610 mm wide, any length |
| Max processing speed | 400 mm/s |
| Working laser | Class 4 fiber, 1080 ± 10 nm, invisible |
| Aiming laser | Red dot, 660 nm |
| Cutter power | 100–240 V single phase, 2.5 A |
| Laser Welder power | Not a household circuit. Dedicated circuit with a 32 A breaker, wired by an electrician |
| Size with riser base | 1175 × 1157 × 1230 mm (46 × 46 × 48 in.) |
| Clearance | At least 50 cm (20 in.) on all sides |
| Operating temperature | 0–40 °C (32–104 °F) |

### Max thickness, with FRC sizes
xTool's limits come from optimized test conditions. Extra passes won't cut deeper: residue from a failed pass blocks the next one. [Source: xTool]

| Metal | Max thickness | Common FRC stock | OK here? |
|---|---|---|---|
| Aluminum | 4 mm (0.157 in.) | 1/16, 0.090 and 1/8 in. plate | Yes. 3/16 in. and thicker: no, use the router |
| Stainless steel | 5 mm (0.197 in.) | 1/16 and 1/8 in. | Yes. 3/16 in. (4.8 mm) is at the limit |
| Brass | 3 mm (0.118 in.) | 1/16 in. | Yes. 1/8 in. (3.2 mm) is over the limit |
| Carbon steel | 10 mm (0.39 in.) | 1/16 to 1/4 in. | Yes. Over 1 mm needs oxygen |
| Galvanized steel | 10 mm (0.39 in.) | Rare | Mentor approval only |
| Copper, gold, silver | Not allowed | | No |
| Any non-metal | Not allowed | | No |

## Set up the laser area
xTool requires every Class 4 system to run inside a laser controlled area, with entry controls, eyewear, a written SOP and trained operators. This is how we set ours up. [Source: xTool] [Operator]

1. Post the laser warning sign at [EDIT: entry doors] and switch on the "Laser in use" light outside the door.
2. Floor tape marks the laser area, at least 50 cm out from every side of the machine. Only the operator and a trainer go inside it.
3. Clear the area: nothing flammable, no reflective sheet or tools leaning on the machine, nothing under the riser base.
4. Turn on the fume purifier or exhaust.
5. KEY: Get the access-control key from [EDIT: mentor or key location]. Everyone inside the tape puts on OD 6+ laser glasses before the key goes in.

## Pre-use check
Do this at the start of every session. If any item fails, don't cut; tell a Lead. xTool says to inspect the machine before each use and not to run it if anything is damaged. [Operator]

- [ ] I'm wearing OD 6+ 1080 nm laser glasses, natural-fiber long sleeves and pants, closed-toe shoes; hair secured.
- [ ] Laser sign posted, light on, floor tape clear, only trained people inside.
- [ ] Fire extinguisher in place. Nothing flammable on, under or around the machine.
- [ ] Both E-stops reachable and released. Nothing blocking them.
- [ ] Lid closes fully. Window not cracked, scratched or spattered. Riser plates and cable fixing block in place.
- [ ] Head cable routed through its clamps and not touching the X-axis rail.
- [ ] Nozzle is the right type for today's job (see Pick the gas and nozzle), clean, and its ceramic ring isn't cracked.
- [ ] Lens protector clean: no spatter, scratches or chips.
- [ ] Slats straight and clean. Drawer emptied, with at least 3 mm of sand or 10 mm of water in it.
- [ ] Exhaust fan and purifier running; smoke pipe attached.
- [ ] Gas connected: cylinder chained and in date, or compressor and dryer ready.
- [ ] Previous user's parts, skeleton and scrap removed.

## Pick the gas and nozzle
The gas blows molten metal out of the cut, so the right gas, pressure and nozzle matter as much as power and speed. xTool Studio's material presets assume the combination in this table. [Source: xTool]

| Metal and thickness | Gas | Pressure | Nozzle |
|---|---|---|---|
| Any supported metal, 0.2–1 mm | Compressed air, or 99.99% nitrogen or argon | Over 0.6 MPa (87 psi) | Ordinary nozzle |
| Stainless 2–5 mm, aluminum 2–4 mm, brass 2–3 mm | Compressed air, nitrogen or argon | Over 1.2 MPa (174 psi) | Ordinary nozzle |
| Stainless 2–5 mm, aluminum 2–4 mm, brass 2–3 mm | Compressed air, nitrogen or argon | Over 0.6 MPa (87 psi) | SaveGas nozzle |
| Carbon or galvanized steel 2–10 mm | 99.99% oxygen | 0.06–0.07 MPa (8.7–10.2 psi) | Double-layer nozzle with focus extension tube |

- **Between 1 and 2 mm:** use the gas and nozzle that the xTool Studio preset for that material asks for.
- **Air or nitrogen:** nitrogen leaves a brighter, cleaner edge. Shop air costs less and is fine for robot parts. [Source: xTool]
- **SaveGas nozzle:** runs at 0.6 MPa and uses less gas, but it touches the sheet. It can scratch, and sheet under 2 mm can deform under it. [Source: xTool]
- **Small features:** for holes or squares under 2 mm, or parts closer together than 4 mm, use the 2 mm ordinary nozzle instead of SaveGas. [Source: xTool]
- Swapping nozzles is a [Lead] job. The pressure the machine actually sees shows in the lower-right corner of xTool Studio.

## Cut a part
Steps follow xTool's cutting workflow in xTool Studio. [Operator]

### Before you start
1. The part comes in through a manufacturing request (RDOS-SOP-MACH-010). A mentor reviews a new file and its preset before the first cut, as RDOS-SOP-MACH-011 requires. [Team rule]
2. Export a flat DXF from Onshape at 1:1. After it imports into xTool Studio, check one known dimension. Unit mix-ups are the most common bad cut. [Team rule]
3. Check the design: every feature bigger than the material is thick, and parts at least 2 mm apart (4 mm for oxygen-cut steel). [Source: xTool]
4. Measure the sheet with calipers and confirm it's inside the limits (see Max thickness, with FRC sizes).
### Power up
5. Gas first. Compressor: turn on the air dryer, then the compressor, set 1.0 MPa (145 psi) and let it build pressure. Cylinder: open the valve and set the regulator from the gas table.
6. Confirm the right nozzle is on the head.
7. KEY: Twist both E-stops out. Turn on the **CNC Cutter first, then the Laser Welder.**
8. Insert the key only once everyone inside the tape has laser glasses on.
### Load and clamp the sheet
9. Set the slats teeth-up with their ends in the slots, one empty slot between slats, inside the slide rails' travel. Keep them close under small parts so drops don't rebound.
10. Lay the sheet flat on the slats. Raise a fixture with its knob, slide the sheet edge in and clamp it. Lift the linkage lever, slide the left fixture to the other edge, clamp it, and lower the lever.
11. Long stock: hang the head cable on the hook at the back, feed the stock through the side slots, then lower the lever and retighten both knobs. Support the overhang.
12. The sheet must be flat and free of oil, rust and heavy scale. A warped sheet throws off focus and can hit the nozzle.
### Set up the job in xTool Studio
13. Connect to the cutter and choose the processing mode **Cutting with fixture**.
14. Click **Unknown material** and pick the exact material and thickness on the bed, then click Apply. Use xTool's recommended parameters; don't invent your own. [Source: xTool]
15. Insert the DXF, **refresh the background** so the camera shows the real sheet, and place the parts on clean material clear of the fixtures.
16. Add **lead-in lines** for anything 2 mm or thicker. Studio turns on Soft start by itself for stainless 4 mm and up, and aluminum or brass 3 mm and up.
17. Calibrate the capacitive sensor when Studio asks.
### Frame, focus and cut
18. **Frame** the job and watch the red dot trace the outline. It must stay on the sheet and clear of the fixtures.
19. Click **Process**, then turn the focus knob (#9) to the value Studio recommends.
20. KEY: Close the lid (#5). Laser glasses on for everyone inside the tape.
21. GO: Start the job. The indicator (#6) turns solid blue.
22. Watch the first part all the way through. Pause if the head drags, a part tips up, or sparks blow back up at the nozzle. [Team rule]
23. KEY: **Stay at the machine until the indicator turns solid green.**
24. Open the lid and lift parts out with heat-resistant gloves. Knock off dross with a deburring tool, never your fingers. Measure the first part against the drawing before cutting more. [Team rule]

## Shutdown and cleanup
Leave the machine ready for the next person. [Operator]

1. KEY: Pull the key and return it to [EDIT: mentor or key location].
2. Turn off the Laser Welder, then the CNC Cutter. xTool gives only the power-on order; we power off in reverse. [Team rule]
3. Close the cylinder valve, or switch off the compressor and dryer and bleed the line.
4. Once it's cool, remove scrap and the skeleton. Wear work gloves: laser-cut edges are sharp.
5. Brush slag off the slats. If the machine has cut about 4 hours since the last clean, clean the nozzle and empty the drawer (see Maintenance schedule).
6. Leave the exhaust running a few minutes to clear the fumes, then switch it off. [Team rule]
7. Turn off the "Laser in use" light, take down the sign, and log the job and any problems in [EDIT: machine log].

## Maintenance schedule
Power off and pull the key before any maintenance. Only the manufacturer opens the laser power supply. [Source: xTool]

| When | Task | Who |
|---|---|---|
| **Every session** | Pre-use check and shutdown above | [Operator] |
| **Every 4 hours of cutting** | Clean the nozzle with anhydrous alcohol and brush the ceramic sleeve; replace it if heavily contaminated. Empty cut waste from the drawer | [Operator] |
| **Every 4 hours of cutting** | Inspect the lens protector; clean or replace it if it's dirty or damaged | [Lead] |
| **Every 20 hours** | Wipe the exhaust fan with a damp cloth. Wipe the lid and surfaces, lens protector, camera fill lights, dust sheet, drawer rail, X/Y axes and fixtures with an alcohol-dampened cloth. Clean metal particles and oil off the slats | [Lead] |
| **As needed** | Replace nozzles, ceramic rings, lens protectors and slats. Top up drawer sand or water. Recalibrate focus, red-dot position and cameras after a crash or a head swap | [Lead] |
| **Every [EDIT: interval]** | LSO audit: inspect for damage, reread the user manual, power on and run the self-check, review this SOP, then sign and date the record | [Mentor] |

### Change the lens protector [Lead]
1. KEY: Power off, key out, head cool.
2. Remove the top cover of the head, then take out the lens protector nearest the nozzle. Put the cover back while it's out to keep dust off the optics.
3. Lift out the gasket and the old protector with tweezers.
4. Peel the film off both sides of the new protector, fit it, then refit the gasket and cover. Never touch the glass. If it gets dirty, clean it with a cotton swab.

## Troubleshooting
Operators may pause a job, re-frame, and run the cut checks below that aren't marked Lead. For anything else, press an E-stop and get a Lead.

### Indicator and buzzer
| Indicator | Meaning |
|---|---|
| Solid white | Standing by, initializing, calibrating, or job cancelled |
| Blinking blue | Ready to process, or paused |
| Solid blue | Processing or framing. The laser may fire |
| Solid green | Processing done |
| Blinking yellow | Configuring network |
| Solid purple | Updating firmware. Don't power off |
| Blinking red | Fault. Get a Lead |
| Solid red | E-stop pressed |
| Off | Sleeping |
| 1 beep / 3 beeps | Reminder to act / fault |

### Cut didn't go through
Check in this order. If everything checks out, raise the power slightly or slow down from the preset, and test on a 10 × 10 mm square before cutting the real part. [Source: xTool]

| Check | Look for |
|---|---|
| **Material** | Calipers say it's within the limits, and the right material is picked in Studio |
| **Gas** | Right gas and purity. Pressure in Studio's lower-right corner meets the table |
| **Nozzle** | Right type for the job. No slag, oxide or oil inside. An enlarged or deformed tip means replace it |
| **Clamping** | Sheet flat and held by both fixtures |
| **Lens protectors** | Spatter or smudges on either one [Lead] |
| **Focus** | Defocus value on the head matches Studio. Recalibrate focus [Lead] |
| **Red dot** | Large or blurry: make sure a cleaning lens isn't installed, then run the light-position calibration [Lead] |

### Common cut problems, most likely cause first
| Problem | Check, in this order |
|---|---|
| **Hard dross on the bottom** | Lower the focus · if focus is already low, slow down · gas pressure · beam off-center in the nozzle |
| **Soft slag or layered edges** | Raise the focus · gas pressure |
| **Blowout or burn at the start** | Add a lead-in · Perforate before cutting · Soft start |
| **Ceramic ring spattered when piercing** | Soft start on shapes with lead-ins · Perforate before cutting on open paths |
| **Small holes close up or parts fuse** | Feature smaller than the thickness · switch to the 2 mm ordinary nozzle · more spacing |
| **Thin sheet warps or scratches** | SaveGas nozzle on sheet under 2 mm: swap to the ordinary nozzle |
| **Parts tip up and hit the nozzle** | Slats too far apart · sheet not flat · fixtures loose |

## Emergencies and incidents
DANGER: **Anyone at risk: hit an E-stop.** The welder E-stop shuts off the laser source and the cutter E-stop stops the machine. Press both. Never open the lid or reach in to grab a part during a job. [Team rule]

1. KEY: E-stop both machines. Close the gas valve if you can reach it safely, especially oxygen.
2. **Fire inside the machine:** keep the lid closed, E-stops in, gas off. If it keeps burning, use the extinguisher and get a mentor. If it spreads, pull the alarm and evacuate.
3. **Possible eye exposure** (lid open during a job, or glasses off with the key in): stop and report it. That person gets an eye exam the same day even if nothing hurts, because the beam is invisible. [Team rule]
4. **Burns:** follow the school's first-aid procedure. xTool says to see a doctor right away for a severe laser burn. For any serious injury, call 911 and follow the school's emergency procedure.
5. Don't restart. A Lead or mentor checks the head, nozzle, lens and setup first.
6. Report every injury, near miss, fire or crash to the supervising mentor, the Safety Captain and the LSO the same day. xTool's laser safety program sends every incident to the LSO.
7. If the machine is damaged, hang a "Do not use" tag on the E-stop. The key stays with the LSO.
8. xTool support: open a help ticket at support.xtool.com. Mentor contacts only. Have the nozzle, material, gas and pressure, the Studio file and photos of the cut ready. [Team rule]

## Training and sign-off
Sign-offs and safety tests for this machine are tracked in the team's training tool, not on paper. A student becomes an Operator once a Lead or mentor has signed off every skill below there. [Team rule]

1. General shop safety certification complete
2. xTool's Laser Safety Awareness Training video watched; xTool's LSO training for the CNC Cutter read
3. Read this SOP; pass the laser cutter safety test
4. Names all 16 callouts and what each indicator color means
5. Sets up the laser area and does the pre-use check unprompted
6. Picks the gas, pressure and nozzle for a given metal and thickness
7. Exports a DXF from Onshape and checks its scale and spacing in xTool Studio
8. Supervised cut in 1/8 in. aluminum: load, clamp, preset, lead-ins, frame, focus, first part measured
9. E-stop, fire and eye-exposure drill; shutdown and cleanup

## Sources
- [xTool MetalFab CNC Cutter User Guide](https://support.xtool.com/article/1913)
- [xTool MetalFab CNC Cutter Safety First](https://support.xtool.com/article/2025)
- [LSO Training for xTool MetalFab CNC Cutter](https://support.xtool.com/article/2028)
- [Cut Metals with xTool MetalFab CNC Cutter in xTool Studio](https://support.xtool.com/article/3166)
- [MetalFab CNC Cutter FAQs](https://support.xtool.com/article/2062)
- [Troubleshoot Incomplete Cutting](https://support.xtool.com/article/2219)
- [Guidelines for Thick Metal Cutting](https://support.xtool.com/article/2867)
- [Robot Dolphin Family Program Handbook](https://robotdolphins.org/index.php/program-handbook/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 1.0 | Nov 28, 2026 | First draft | Claude for Cody Eves |
