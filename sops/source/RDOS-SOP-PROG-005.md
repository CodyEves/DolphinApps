id: PROG-005
title: Mechanism Bring-Up and Tuning
dept: Electrical & Software
style: Procedure
owner: Programming Lead
audience: Public
version: 0.3
date: Nov 28, 2026
summary: The safe order for bringing a new mechanism to life: check the wiring, set limits, confirm directions at low power, zero it, then tune feedforward before feedback, using logs instead of guesses.

## At a glance
1. **Check:** wiring, IDs, nothing in the way (see Before first power)
2. **Limit:** current and soft limits first (see Set limits)
3. **Direction:** low power, one at a time (see First motion)
4. **Zero:** home and offsets (see Zeroing)
5. **Tune:** kG, kS, kV, then kP and kD (see Tuning)
6. **Record:** gains and logs saved (see Records)

## Before first power
1. Mechanism built, reviewed, and free to move by hand through its full range.
2. Motor controllers on CAN with the right IDs and firmware (see RDOS-SOP-ELEC-002).
3. Gear ratio and sensor setup in code match the real mechanism.
4. Clear area. Everyone knows who is enabling, and someone has the disable key.

## Set limits
Set these before the mechanism ever moves under code. [Team rule]

1. Current limits on every motor. Start from RDOS-SOP-ELEC-001's table. A stalled motor without a limit gets hot fast.
2. Soft limits (forward and reverse) on anything that can hit a hard stop.
3. Neutral mode: brake for arms, elevators and climbers; coast for flywheels.

## First motion
1. Robot on blocks. Run one motor at a time at low output (10–20%).
2. Confirm direction: positive output moves the mechanism the "positive" way you defined. Invert in code, never by swapping wires.
3. Confirm the sensor counts the same direction and the right amount for a known move.

## Zeroing
1. Set the mechanism's zero: a homing routine, a hard stop, or an absolute encoder offset.
2. Write the zero procedure in the code comments and the subsystem's notes.
3. After any repair that removes a sensor or gear, redo the zero (and offsets for swerve, see RDOS-SOP-BUILD-008).

## Tuning
Tune in this order. Plot target, position or velocity, and error from the logs for each step (see RDOS-SOP-PROG-002).

1. **kG** (arms and elevators): the output that just holds the mechanism still against gravity.
2. **kS**: the output where the mechanism just starts to move.
3. **kV**: estimate from the motor's free speed and gear ratio, then check against logged data. A system identification (characterization) routine can measure kS, kV and kA.
4. **kP**: raise until it responds quickly and starts to ring, then back off.
5. **kD**: add to damp overshoot.
6. Avoid kI; it winds up.
7. Use a motion profile for arms and elevators so they don't slam.

| Symptom | Likely cause |
|---|---|
| Sags or holds low | kG missing or low |
| Slow under load | Open-loop control, or current limit reached |
| Overshoots or slams | kP too high, no kD, or no motion profile |
| Brownouts when it moves | Supply current limit too high |

## Records
1. Save final gains in code with a comment and the date.
2. Keep the tuning logs in [EDIT: folder] (see RDOS-SOP-PROG-002).

## Sources
- [WPILib documentation](https://docs.wpilib.org)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
| 0.2 | Nov 28, 2026 | Aligned to Robot Dolphin roles, terms and handbook; removed outside-team references | Claude |
| 0.3 | Nov 28, 2026 | Generalized to last across seasons: removed product names, pointed limits to the current Game Manual, updated for current FIRST changes | Claude |
