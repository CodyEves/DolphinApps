id: DES-001
title: Onshape Organization and CAD Standards
dept: Design
style: Standard
owner: CAD Lead
audience: Public
version: 0.2
date: Nov 28, 2026
summary: One team Onshape, one folder structure, one naming scheme. Anyone should be able to open any document and know what it is, who owns it, and whether it's ready to make.

## At a glance
1. **Access:** get added to the team Onshape (see Getting access)
2. **Set up:** install the standard FeatureScripts (see Standard tools)
3. **File it:** right folder, right name (see Folders and naming)
4. **Design:** follow the design rules (see Design rules)
5. **Release:** mark it ready for manufacturing (see Releasing a part)

## Getting access
1. Post in #cad with the email you use for Onshape and ask the CAD Lead to add you. Use one email for everything.
2. The CAD Lead adds you to the "5199 Robot Dolphins from Outer Space" team and the right folders. [Lead]

## Folders and naming
| Folder | What goes in it |
|---|---|
| Season robot (for example Robot 2027) | Competition robot master assembly and subsystems |
| Prototypes | Kickoff and season prototypes, named by mechanism |
| Classwork | Training work; each student has a named folder |
| Field elements | Practice field and game piece models |
| Library | Reusable parts and team standards |

- Documents: Season-Subsystem-Description, for example 2027-Intake-Roller Assembly.
- Training documents: your initials and the week, for example "TA - Week 2". Keep a week's work in one document with separate part studios.
- Parts that get made carry their material and thickness in the name, for example "Intake Side Plate 1/8 Al".

## Standard tools
Install these FeatureScripts before you start. Most are linked from FRCDesign.org and Chief Delphi. [Team rule]
- **MKCad:** standard COTS parts (bearings, hex shaft, motors)
- **Auto Layout:** lays out plate parts for manufacturing
- **Robot Belt:** belt and pulley center distances
- **Assembly Mirror:** mirrored subassemblies
- **Tube Converter:** box tube with hole patterns

TIP: Check a FeatureScript's source and reviews before installing it. Some are worse or more complicated than others.

## Design rules
1. Strategy drives design: every mechanism traces back to a line on the Will Do list (RDOS-SOP-BUILD-001).
2. Use real COTS models from MKCad or vendor CAD, not look-alikes. The swerve modules in CAD must match the ones on the robot.
3. Hole patterns in tube are not fixed. Follow the team's general pattern unless the design needs otherwise, and size bearing holes for a press fit on one face.
4. Chain lengths must work with full links; belt lengths must be stock sizes.
5. Design for manufacturing, repair, wiring and pit access.

## Robot document structure
Every robot follows the same layout so the whole team can find things and Onshape stays fast. [Team rule]

| Document | Holds |
|---|---|
| **0. Robot** | Only the main robot assembly |
| **0.1 Primary Elements** | Primary sketches (at least one per system), space allocation blocks, and the variable studio (field dimensions, frame size, start and extension limits) |
| **1. Drivetrain, 2. Intake, ...** | One document per system, named "#. System", with its own top assembly of the same name |

1. **One origin for everything:** the robot's center at carpet level. Every document derives the reference cube from 0.1 and mates it to the origin.
2. **Start a system:** create the document, rename the part studio "System main" and the assembly "#. System", derive the reference cube and the primary sketches you need, mate the cube to the origin, save Version 1, then insert the system assembly into 0. Robot.
3. **Split sensibly:** about 3–5 part studios per system, split at natural sections (arm, roller, gearbox). Not one studio per part, and not dozens of parts in one studio.
4. **Dimensions live in one place:** the variable studio, primary sketches or space allocation. Use in-context edits mainly to copy hole and mount locations.
5. **Version on purpose.** Other documents only see your changes after you create a version, and a version lets you roll one system back.
6. **Run Check Interference** on assemblies before review. Gear teeth and shaft fits may overlap; anything else is a mistake.

### Part standards
- Set every part's **name, material and appearance** before you call it done. Correct materials give a real weight estimate.
- Put each part's sketches and features in a folder named for the part; rename key sketches so search finds them.
- COTS parts come from MKCad (use the official, "Official"-tagged documents), a vendor's Onshape document or our library. **Never import a vendor STEP file straight into a robot document.** [Team rule]
- Make shafts, spacers, tube and belts with FeatureScripts so their lengths stay editable.

## Releasing a part
1. Run a design review with the CAD Lead or a mentor. [Lead]
2. Mark the part studio "Released" in [EDIT: how release is marked, e.g. Onshape release or version name].
3. Submit a manufacturing request (RDOS-SOP-MACH-010).

## Sources
- [Spectrum 3847 D3.1 OnShape FRC Robot Organization and D2.4 Part Studios and Assemblies](https://spectrum3847.org/resources/training/)
- [Spectrum 3847 D1.3 MKCad and D3.6 FeatureScripts](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 21, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Added Robot document structure and Part standards, from Spectrum 3847's D3.1 and D2.4 | Claude |
