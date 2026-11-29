id: MACH-006
title: 3D Printers
dept: Machines
style: Procedure
owner: Cody Eves
audience: Public
version: 0.2
date: Nov 28, 2026
summary: Print robot parts in the right material, check the first layer, and never leave a print without someone checking on it.

## At a glance
1. **Request:** printed parts go through manufacturing requests (see Starting a print)
2. **Slice:** material, infill, orientation (see Starting a print)
3. **First layer:** watch it go down (see Starting a print)
4. **Check in:** someone checks the print (see During the print)
5. **Remove:** cool bed, clean plate (see Finishing)

## Know the printers
| Printer | Location | Materials | Notes |
|---|---|---|---|
| [EDIT: printer model] | [EDIT: room] | [EDIT: e.g. PLA, PETG, TPU, nylon] | [EDIT: notes] |

## Choosing a material
| Material | Use it for | Notes |
|---|---|---|
| PLA / PLA+ | Prototypes, jigs, organizers | Easy; brittle and softens with heat |
| PETG | General robot parts | Tougher than PLA; prints slower |
| Nylon | Strong robot parts | Warps; must be dry |
| Carbon- or glass-filled nylon | Stiff, high-strength parts | **Hardened nozzle only** |
| TPU | Flexible parts, roller covers, bumpers for sensors | Slow and fiddly to print |
| Polycarbonate | Very strong parts | Very hot; check the printer can handle it |

[EDIT: mark which materials our printers can run]

- Avoid ABS unless nothing else works. It warps and gives off fumes. [Team rule]
- Keep nylon and other moisture-sensitive filament sealed with desiccant and dry it before printing. Wet filament bubbles and prints weak parts.
- Don't exceed the hotend's limit: hotends with a plastic (PTFE) liner stay at or below about 230–240 °C.
- Printed shaft collars and other printed parts in high-load spots are for prototypes only.

## Starting a print
1. Printed robot parts start as a manufacturing request (RDOS-SOP-MACH-010).
2. Slice with the team profile for the material: [EDIT: slicer and profile names].
3. Choose strength settings for structural parts: [EDIT: walls, infill, orientation rules].
4. Clean the build plate and confirm the right filament is loaded.
5. GO: Start the print and watch the first layer go down.

## During the print
1. KEY: A printer may run while you are in the building, but someone checks it at least every [EDIT: minutes]. Long overnight prints need mentor approval. [Team rule]
2. Stop a print that is spaghetti-ing or lifting off the bed.
3. Listen to it: clicking from the extruder means a jam; grinding or loud axes need a Lead; a failing fan sounds rough.
4. Poor bed adhesion: clean the plate, then use glue stick. [Lead]

WARNING: Hot ends and beds can burn you. Never touch the nozzle, and let the bed cool before removing parts.

## Finishing
1. Let the bed cool; remove the part and clean the plate.
2. Post the finished part in the manufacturing request thread.
3. Log failed prints and why in [EDIT: print log].

## Sources
- [Spectrum 3847 B2.4 3D Printing Training and B2.5 FRC 3D Printed Parts](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 21, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Added Choosing a material and printer checks, from Spectrum 3847's B2.4 and B2.5 | Claude |
