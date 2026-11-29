id: DES-003
title: Design Process and Design Reviews
dept: Design
style: Phase-gate
owner: Design Lead
audience: Public
version: 0.1
date: Nov 28, 2026
summary: How a mechanism goes from a line on the requirements list to released parts: concept, layout, detailed design and review, each with a deadline set at the start and a review before anything gets made.

## At a glance
1. **Gate 1:** requirements and deadline (see Gate 1: Requirements)
2. **Gate 2:** concept and layout sketch (see Gate 2: Concept and layout)
3. **Gate 3:** detailed CAD and calculations (see Gate 3: Detailed design)
4. **Gate 4:** design review (see Gate 4: Design review)
5. **Gate 5:** release and drawings (see Gate 5: Release)

## Roles
| Role | Does |
|---|---|
| Designer | Owns one subsystem from concept to release |
| Design Lead | Sets deadlines, runs reviews, keeps the master assembly integrated |
| Reviewers | Design Lead or a mentor, plus someone from manufacturing, electrical and software |

## Design gates
### Gate 1: Requirements
1. Start from the Must / Could / Won't list from kickoff (see RDOS-SOP-BUILD-001). Every mechanism traces back to a Must or Could. [Team rule]
2. Write the subsystem's requirements: what it does, how fast, envelope, weight budget.
3. Set the deadline for each gate with the Design Lead **at the start**, and coordinate with the subsystems next to yours.

### Gate 2: Concept and layout
1. Sketch 2–3 concepts. Prefer fewer degrees of freedom, multi-purpose mechanisms and easy driver pickup.
2. Use prototype results (see RDOS-SOP-BUILD-010).
3. Draw a layout sketch in the master assembly: envelope, pivot points, key dimensions.
4. Check with the Design Lead before detailing.

### Gate 3: Detailed design
1. Model in the team Onshape following RDOS-SOP-DES-001.
2. Use real COTS models. Do the power transmission math in [EDIT: design calculations sheet]: ratios, speeds, center distances.
3. Design for manufacturing (machines we have), wiring paths, and pit access for repairs. Measure the real thickness of the stock before you model it.
4. Plan sensor and wire routing with Electrical now, not after the build.
5. Check the loads before building: torque needed vs. torque available at the joint. Keep heavy parts close to pivots.
6. Fully define every sketch (no blue lines), use variables for thickness and clearances, and plan spare mounting and zip-tie holes.

**Design for the machine**
| Process | Rules |
|---|---|
| Router (RDOS-SOP-MACH-003) | Fillet all 2D corners; every slot and feature wider than the cutter ([EDIT: e.g. 4 mm]); dogbone inside corners that must be sharp |
| Laser (RDOS-SOP-MACH-007) | Fillet 2D corners; model the real sheet thickness; metal only |
| 3D printer (RDOS-SOP-MACH-006) | Chamfer edges on the build plate (about 0.6 mm); keep overhangs near 45° or less; avoid supports |
| Lathe and mill | Make a drawing (see Gate 5: Release) |

**Choosing material**
| Use | For |
|---|---|
| Aluminum | Default structure: plates, tube, brackets |
| Polycarbonate | Parts that take impacts, guards, intakes |
| Steel | Small high-wear parts like gears and sprockets |
| Acetal (Delrin) | Parts needing stiffness and low friction |
| Wood | Prototypes and parts meant to be replaced |

Never use acrylic on the robot. It shatters. [Team rule]

### Gate 4: Design review
Hold a review before any part is made. [Team rule]

- [ ] Meets every requirement from Gate 1.
- [ ] Fits the envelope and the weight budget; center of gravity stays low.
- [ ] Every part can be made on our machines (manufacturing reviewer agrees).
- [ ] Wiring, sensors and motor controllers have a place (electrical reviewer agrees).
- [ ] Software can control it: sensors, limits, homing (software reviewer agrees).
- [ ] Fasteners follow RDOS-SOP-BUILD-007; no blind fasteners you can't reach.
- [ ] Can be repaired in the pit in under [EDIT: minutes].
- [ ] Climbers and lifts: hold position when power is cut at the end of a match, and can be lowered without power. Tested on a field-like setup.
- [ ] Bill of materials checked against inventory; orders placed (see RDOS-SOP-BUILD-003).

Record the action items in the review notes. Big changes go back to Gate 3.

### Gate 5: Release
1. Give each part a part number per DES-001 and mark it released.
2. Make a drawing for any part someone else will make by hand or on the lathe or mill. Third-angle views plus an isometric, every dimension shown once, inches unless noted, material, quantity and notes on how it's made. The maker checks the finished part against it.
3. Submit manufacturing requests (see RDOS-SOP-MACH-010).

## Design meetings
1. Weekly design meeting [EDIT: day and time]: each designer shows progress, blockers and next steps.
2. In season, design work happens at the design meeting or at home, so shop time is for building. [EDIT: confirm this rule fits our schedule]
3. Post questions in [EDIT: channel] between meetings.

## Sources
- [Team 581 Design: FMC Shop Tour](https://www.team581.com/resources)
- [Team 581 Basics of Strategic Design](https://www.team581.com/resources)
- [Spectrum 3847 D3.5 Part Design Process and D2.7 Engineering Drawings](https://spectrum3847.org/resources/training/)
- [Spectrum 3847 D3.5 Part Design Process, D2.6 Mechanical Advantage, D2.8 Beginner Materials and D3.7 Climbers](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
