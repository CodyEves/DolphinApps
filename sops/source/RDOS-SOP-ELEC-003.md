id: ELEC-003
title: Wiring Standards, Crimping and Robot Network
dept: Electrical & Software
style: Standard
owner: Electrical Lead
audience: Public
version: 0.3
date: Nov 28, 2026
summary: How we wire a robot so it never browns out or drops a connection: wire sizes, crimping and pull tests, color and polarity, routing, CAN bus checks, and the robot's network addresses.

## At a glance
1. **Plan first:** diagram before wire (see Standards)
2. **Right gauge:** wire matches the breaker (see Wire size)
3. **Crimp and pull test:** every connector (see Crimping)
4. **Route and secure:** away from motion (see Routing)
5. **Check CAN:** terminated, every device found (see CAN bus)
6. **Network:** our team's addresses (see Robot network)

## What changes every season
The robot controller, radio, legal motors and controllers, and some wiring rules change from year to year. For example, FIRST moved every team to a new robot controller for 2027, and announced new connector and device rules alongside it. This SOP covers the habits that don't change. For exact parts and limits, always check: [Team rule]

1. The current Game Manual (robot rules section) and every Team Update.
2. The current Inspection Checklist from FIRST's season materials page.
3. The WPILib documentation and each vendor's manual for the devices on our robot.

## Standards [Team rule]
- Plan first. Update the wiring diagram before you wire (see RDOS-SOP-ELEC-002).
- Every connection gets a pull test. No exceptions.
- Use the polarity colors the Game Manual allows. Our standard: red for positive, black for negative, and never reversed on a connector. Some devices ship with other colors; follow their manual.
- Use commercial (COTS) connectors on power circuits. Rules have moved toward requiring them.
- Neat is reliable: if it looks messy, it will fail at an event.
- Double-check your work, then have someone else check it.

## Wire size
Wire must be at least as thick as its breaker needs. The Game Manual has the full table; these have been the minimums for many seasons. [Source: FIRST]

| Breaker | Minimum wire |
|---|---|
| 31–40 A | 12 AWG |
| 21–30 A | 14 AWG |
| 6–20 A | 18 AWG |
| Battery to main breaker to power distribution | 6 AWG |

Lower AWG number means thicker wire. Keep high-current runs short: voltage drop counts the wire length both ways. When in doubt, go one size thicker.

## Crimping
### Power connectors
1. Our standard connectors: [EDIT: battery connector, motor and device power connector, and lever or screw terminals we use].
2. Cut the wire to length and strip it to the length the contact needs. No stray strands.
3. Use the crimper and die made for that contact. Insert the wire fully, then squeeze until the crimper releases.
4. KEY: **Pull test** the crimp hard. If it moves, cut it off and redo it.
5. Seat the contact in its housing until it clicks, then pull test again.
6. Assemble every housing in the same team orientation so any two mate correctly: [EDIT: our orientation].
7. Crimp a ferrule on stranded wire that goes into a lever or screw terminal. Never put bare strands in a terminal.

TIP: A loose crimp adds resistance that a wire chart won't show. If a connector gets warm after a match, redo it.

### Signal connectors
Sensor and signal connectors use smaller contacts and a smaller crimper. Pull test gently, and use the latch or a retention clip so they can't shake loose.

## Routing
1. Keep wires away from moving parts, pinch points, sharp edges and the bumper zone.
2. Secure every 4–6 in. with zip ties or cable clips; trim zip tie tails flush.
3. Leave a service loop at every connector and anything that pivots.
4. Use grommets or edge guard where wire passes through metal.
5. Label both ends of every wire run: [EDIT: label format, e.g. device and CAN ID].

## CAN bus
1. CAN is a twisted pair. Keep the pairs twisted and the runs short.
2. Terminate both ends of each bus with 120 ohms. With power off, measure across the bus: about **60 ohms** means it's correct.
3. Every device has a unique ID, recorded in the CAN table (see RDOS-SOP-ELEC-002).
4. Check that every device shows up in the vendor tools, and watch bus utilization in the driver station; a busy bus drops messages.
5. If the robot uses more than one CAN bus, note which bus every device is on.

## Robot network
Every robot uses its team's network, 10.TE.AM.x: the team number split into two parts. This scheme has stayed the same for years even as the radios and controllers changed. [Source: FIRST]

| Device | Team 5199 | Team 9271 |
|---|---|---|
| Radio | 10.51.99.1 | 10.92.71.1 |
| Robot controller | 10.51.99.2 | 10.92.71.2 |
| Cameras and coprocessors (static) | 10.51.99.11 to 19 | 10.92.71.11 to 19 |
| Driver station laptop | DHCP | DHCP |

[EDIT: confirm addresses for each camera in the CAN/network table, and check the WPILib networking page each season]

1. Program the radio with FIRST's current radio tool for the right team number before every event and whenever its firmware changes. [EDIT: our radio model]
2. Power the radio from the output its manual and the Game Manual specify.
3. Mount the radio high and away from motors and metal.

## Sources
- [FRC Season Materials: Game Manual, Team Updates and Inspection Checklist](https://www.firstinspires.org/resources/library/frc/season-materials)
- [WPILib documentation: IP configurations](https://docs.wpilib.org/en/latest/docs/networking/networking-introduction/ip-configurations.html)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Aligned to Robot Dolphin roles, terms and handbook; removed outside-team references | Claude |
| 0.3 | Nov 28, 2026 | Generalized to last across seasons: removed product names, pointed limits to the current Game Manual, updated for current FIRST changes | Claude |
