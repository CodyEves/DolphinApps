id: PROG-004
title: Robot Software Workflow
dept: Electrical & Software
style: Standard
owner: Software Lead
audience: Public
version: 0.1
date: Nov 28, 2026
summary: How the software subteam works day to day: setting up a laptop, picking a task from the board, keeping main working, testing on the robot, logging, simulation, and writing down the driver controls.

## At a glance
1. **Set up:** tools installed, repo cloned (see Laptop setup)
2. **Pick a task:** from the project board (see Tasks)
3. **Code:** small changes, team style (see Code practices)
4. **Test:** sim, then robot (see Testing)
5. **Merge:** main always works (see Version control)
6. **Controls:** keep the map current (see Driver controls map)

## Laptop setup
1. Install the current season's WPILib, vendor libraries and tools at the versions in RDOS-SOP-PROG-001. [EDIT: list, e.g. Phoenix Tuner X, REV Hardware Client, AdvantageScope, PathPlanner]
2. Clone the robot repository: [EDIT: GitHub org and repo].
3. Build once and run the simulator to confirm the setup works.
4. Sign in to GitHub with your own account; never share accounts or tokens (see RDOS-SOP-ORG-008).

## Tasks
1. Work is tracked on [EDIT: GitHub Projects board]. Each task has a description of how to start, an owner and a due date.
2. At the start of each meeting, pick or continue a task and move it to In progress.
3. Leads and mentors write and scope tasks; anyone can suggest one.
4. When it's done, move it to Done with a note on how it was tested.

## Code practices
- Organize code by mechanism (for example `intake/`, `elevator/`, `autos/`), not by type. [EDIT: confirm our layout]
- Keep it as simple as the schedule allows. Reuse libraries instead of writing your own.
- Name things clearly. Constants with units in the name (`ARM_MAX_DEGREES`).
- Log every mechanism's inputs, outputs, state and errors (see RDOS-SOP-PROG-002).
- Every motor gets a current limit and, where it can hit something, soft limits (see RDOS-SOP-PROG-005).
- A state machine or clear command structure, so you can see what the robot thinks it's doing in the logs.
- Every subsystem's default command puts it in its safest state (motors stopped or holding, cylinders retracted).
- CAN IDs and ports live in one constants file; each subsystem has its own file for tunable values.

### Style
| Item | Rule |
|---|---|
| Formatting | 4-space indents; run Format Document before committing |
| File header | `// Team 5199` [EDIT: or our header]; add `// Based on team #### code` when you adapt another team's code |
| Packages | all lowercase (`frc.robot.intake`) |
| Classes | `UpperCamelCase` nouns |
| Methods | `lowerCamelCase` verbs (`runIntake`) |
| Constants | `UPPER_SNAKE_CASE`, with units (`ARM_MAX_DEGREES`) |
| Booleans | start with `is` or `has`; never negative names (`isReady`, not `isNotReady`) |
| Imports | name each class; no wildcard imports |

## Version control
1. `main` is always in a known working state. [Team rule]
2. Work on your own branch. Merge `main` into it often, and commit with clear messages several times a meeting.
3. Open a pull request to `main` only after the code runs in simulation. The Software Lead reviews and merges it. [EDIT: or allow small, robot-tested fixes straight to main]
4. Announce what you merged in [EDIT: channel] so others pull.
5. Create a GitHub release (tag) before and after every event, and before any big change, so we can always redeploy a known version (see RDOS-SOP-PROG-001).

## Testing
1. **Simulation** first for logic, autos and state machines. Not for real PID tuning.
2. **Unit tests** for math- and logic-heavy code. Fix failing tests right away; delete tests that no longer mean anything.
3. **On the robot**: robot on blocks first, then on the floor. Take turns, and announce "enabling" before every enable. [Team rule]
4. Tune from data, not feel: record video and logs for each change (see RDOS-SOP-PROG-002).

## Driver controls map
The drive team and software agree on one controls map, kept in [EDIT: location]. [Team rule]

| Column | What it says |
|---|---|
| Controller | Driver or operator |
| Input | Button, trigger, stick, D-pad |
| Action | What it does, per mode if the robot has modes |
| Status | Implemented, in progress, or to-do |

Change the map only with the Drive Coach's agreement, and update it in the same change as the code.

## Training path
1. New programmers learn Java basics with [EDIT: course or CodingBat] and get a mechanism moving early, like one button running an intake.
2. Then a full subsystem on a practice or new-member robot, end to end, including an auto.
3. Warm-up problems at the start of meetings keep skills fresh.

## Sources
- [Team 581 Building A Strong Software Team](https://www.team581.com/resources)
- [Team 581 Software: FMC Shop Tour and 2025 Alpha/Beta Controls](https://www.team581.com/resources)
- [Spectrum 3847 C-series programming lessons and Telemetry tutorial](https://spectrum3847.org/resources/training/)
- [Spectrum 3847 C2.6 Programming Practices, C2.0 Install FRC Software Tools and C1.3 Overview of FRC Programming](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
