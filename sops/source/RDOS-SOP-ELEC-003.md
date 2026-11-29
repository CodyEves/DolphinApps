id: ELEC-003
title: Wiring Standards, Crimping and Robot Network
dept: Electrical & Software
style: Standard
owner: Electrical Lead
audience: Public
version: 0.1
date: Nov 28, 2026
summary: How we wire a robot so it never browns out or drops a connection: wire sizes, crimping and pull tests, color and polarity, routing, CAN bus checks, and the robot's network addresses.

## At a glance
1. **Plan first:** diagram before wire (see Standards)
2. **Right gauge:** wire matches the breaker (see Wire size)
3. **Crimp and pull test:** every connector (see Crimping)
4. **Route and secure:** away from motion (see Routing)
5. **Check CAN:** 60 ohms, all devices (see CAN bus)
6. **Network:** our team's addresses (see Robot network)

## Standards [Team rule]
- Plan first. Update the wiring diagram before you wire (see RDOS-SOP-ELEC-002).
- Every connection gets a pull test. No exceptions.
- Red (or white) is positive, black is negative. Never reverse them on a connector. Some motor controllers use white and green leads: green pairs with black.
- Neat is reliable: if it looks messy, it will fail at an event.
- Double-check your work, then have someone else check it.

## Wire size
Wire must be at least as thick as its breaker needs. These are the FRC minimums; always check the current Game Manual. [Source: FIRST]

| Breaker | Minimum wire |
|---|---|
| 31–40 A | 12 AWG |
| 21–30 A | 14 AWG |
| 6–20 A | 18 AWG |
| Main battery path | [EDIT: our gauge, e.g. 6 AWG] |

Lower AWG number means thicker wire. Keep high-current runs short: voltage drop counts the wire length both ways.

## Crimping
### Anderson Powerpole
1. Cut the wire to length and strip it to the length the contact needs: past the first metal section, not past the small one.
2. Put the contact in the crimper's matching slot. Insert the wire so the insulation is flush with the contact barrel.
3. Hold the wire steady and squeeze the crimper fully until it releases.
4. KEY: **Pull test** the crimp hard. If it moves, cut it off and redo it.
5. Slide the contact into the housing until it clicks, then pull test again.
6. Join housings in the team orientation: [EDIT: e.g. red on the left, viewed from the top with the contacts facing you]. Use the same orientation on every Powerpole so any two mate correctly.

### Other connectors
| Connector | Used for | Note |
|---|---|---|
| SB50 / SB120 | Battery and main power | Use the right size contact for the wire; a loose crimp adds resistance a wire chart won't show |
| Ferrules | Wago and lever terminals | Crimp a ferrule on stranded wire, never bare strands |
| JST / Molex | Sensors and signal | Smaller crimper; pull test gently |

## Routing
1. Keep wires away from moving parts, pinch points, sharp edges and the bumper zone.
2. Secure every 4–6 in. with zip ties or cable clips; trim zip tie tails flush.
3. Leave a service loop at every connector and anything that pivots.
4. Use grommets or edge guard where wire passes through metal.
5. Label both ends of every wire run: [EDIT: label format, e.g. device and CAN ID].

## CAN bus
1. CAN is two twisted wires. Keep the yellow/green pairs twisted and the run short.
2. Terminate both ends with 120 ohms. With power off, measure across the bus: about **60 ohms** means correct.
3. Every device has a unique CAN ID, recorded in the CAN table (see RDOS-SOP-ELEC-002).
4. Check bus utilization in Tuner X or the driver station; keep it under 90%.
5. If the robot uses a CANivore, plug nothing else into the robot controller's USB ports.

## Robot network
Each robot uses the team's network: 10.TE.AM.x. [Source: FIRST]

| Device | Team 5199 | Team 9271 |
|---|---|---|
| Radio | 10.51.99.1 | 10.92.71.1 |
| Robot controller | 10.51.99.2 | 10.92.71.2 |
| Cameras and coprocessors (static) | 10.51.99.11 to 19 | 10.92.71.11 to 19 |
| Driver station laptop | DHCP | DHCP |

[EDIT: confirm addresses for each camera in the CAN/network table]

1. Program the radio with the current FRC radio configuration tool before every event, for the right team number. [EDIT: our radio model]
2. Plug the radio into the robot controller port; keep its power on the dedicated radio power output.
3. Mount the radio high and away from motors and metal.

## Sources
- [Team 581 Electrical: FMC Shop Tour (Anderson training and standards)](https://www.team581.com/resources)
- [Spectrum 3847 Control Systems tutorial](https://spectrum3847.org/training/control-systems/)
- [Spectrum 3847 C1.2 Intro to FRC Control System](https://spectrum3847.org/resources/training/)
- [Spectrum 3847 C1.2 Intro to FRC Control System (slides)](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
