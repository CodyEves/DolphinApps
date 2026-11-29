id: BUILD-009
title: Robot Inspection, Maintenance and Triage
dept: Build Season
style: Checklist
owner: Pit Lead
audience: Public
version: 0.1
date: Nov 28, 2026
summary: Most robot failures come from assembly and wiring, not design. This is the full-robot check we run after every practice and between matches, plus how to triage a problem fast.

## At a glance
1. **Power off:** battery out (see Before you inspect)
2. **Nut and bolt check:** every fastener (see Mechanical check)
3. **Wiring check:** tug test (see Electrical check)
4. **Software check:** right code, autos (see Software check)
5. **Triage:** most likely cause first (see Triage a problem)

## Before you inspect
1. Robot disabled, battery unplugged, pneumatics vented.
2. Support any raised mechanism.
3. Two people: one checks, one records.

## Preventive care
1. **Cover the robot** with a towel before drilling or cutting on it, run a vacuum while you work, and tip it so chips fall away. Metal chips kill electronics. [Team rule]
2. **Clean wheels and rollers** with [EDIT: e.g. Simple Green or isopropyl alcohol] and a microfiber cloth. Wipe drive wheels before every match.
3. **Lubricate** gearboxes and chain on the schedule below (see RDOS-SOP-BUILD-007).

## Mechanical check
- [ ] Every bolt you can reach is tight and retained (nyloc or threadlocker). Mark checked bolts with a paint pen. [Team rule]
- [ ] No cracked plates, bent tube or loose rivets.
- [ ] Belts and chains tensioned; no frayed belts or stretched chain.
- [ ] Shaft collars tight; no shaft walking out.
- [ ] Wheels and tread OK (see RDOS-SOP-BUILD-008).
- [ ] Bumpers: tight fit, no fabric gaps or loose overhang, mounts secure, no tears, numbers intact (see RDOS-SOP-DES-002).
- [ ] Rivets tight; replace any that look loose. Critical bolts re-threadlocked when removed.
- [ ] No game piece or debris stuck in the robot.

## Electrical check
- [ ] Battery connector and main breaker secure; nothing wiggles.
- [ ] Tug test every connector you can reach. No exposed copper.
- [ ] Wires clear of moving parts, sharp edges and pinch points.
- [ ] Main power crimps and battery leads tight; Powerpole pairs zip-tied together; exposed connectors taped.
- [ ] No chips or dust around the robot controller and motor controllers. Vacuum, don't blow.
- [ ] Radio, controller and coprocessor status lights normal.
- [ ] CAN chain: all devices show in Tuner X or REV Hardware Client.

## Software check
- [ ] Correct code version deployed (see RDOS-SOP-PROG-001).
- [ ] Auto selected and robot placed facing the right way for it.
- [ ] Every mechanism moves in the right direction when enabled on blocks.

## Triage a problem
Triage means keeping the robot playing when there isn't time for a full fix.

1. Find the problem. Ask what changed: last match, last fix, last deploy.
2. Tell the Pit Lead and the mechanism's lead or mentor. Don't fix it alone. [Team rule]
3. Check how long until the robot has to queue.
2. Look at the logs and driver station messages before taking anything apart (see RDOS-SOP-PROG-002).
4. Check the simple things first: battery, breaker, connectors, CAN.
5. Pick the best fix that fits the time: a full repair if there's time, a triage fix if not. Fix one thing at a time and test after each change.
6. If the fix won't be done before queue, tell the Drive Coach right away so strategy can plan around it.
7. Write what failed and the fix in the pit log, and add a permanent fix to the task list.

TIP: "Any issue that can happen, will happen." Check the boring things every single time.

### Triage fixes that work
| Problem | Quick fix |
|---|---|
| Something came loose | Several zip ties, even through the same holes |
| Electronics or a guard fell off | VHB tape on clean surfaces, pressed hard |
| Cracked plate | Rivet a gusset over the crack, or splint it with tape and a stiff bar |
| Broken mount | Drill and rivet spare brackets |
| Need a quick guard or patch | 1/16 in. polycarbonate, cut with snips, drilled and riveted |
| Wheel or hub slipping on its shaft | Pin it with a bolt through hub and shaft; tape as a temporary collar |
| Broken wire or hard-to-reach crimp | Run a new wire and disconnect only the old one; tape cut wires |
| Dead motor controller | Mount a spare next to it and rewire |

Every triage fix gets a permanent repair before the next event.

## Schedule
| When | What | Who |
|---|---|---|
| After every practice session | Full checklist above | Pit crew |
| Between matches at events | Mechanical and electrical checklists, battery swap | Pit crew |
| Before each event | Full check, tread swap, spare parts inventory | Pit Lead |
| After each event | Teardown inspection of worn parts | Pit Lead and mentor |
| [EDIT: e.g. weekly in season] | Lubricate gearboxes and chain | Pit crew |

## Sources
- [Spectrum 3847 B3.1 Maintenance and Triage](https://spectrum3847.org/resources/training/)
- [Team 581 Pitbulls: common robot issues](https://www.team581.com/resources)
- [Team 581 2025 Summer Assembly Pathways](https://www.team581.com/resources)
- [Spectrum 3847 B3.1 Maintenance and Triage (full deck)](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
