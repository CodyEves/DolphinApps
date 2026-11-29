id: PROG-007
title: Vision Camera Setup and Calibration
dept: Electrical & Software
style: Procedure
owner: Software Lead
audience: Public
version: 0.1
date: Nov 28, 2026
summary: Cameras only help if they're mounted rigidly, measured exactly, calibrated at the resolution you run, and checked before every match. This is how we set up an AprilTag camera and keep it trustworthy.

## At a glance
1. **Mount:** rigid, measured (see Mounting)
2. **Focus and settings:** short exposure (see Camera settings)
3. **Calibrate:** 50+ snapshots, under 1 px (see Calibration)
4. **Enter the pose:** offsets in code (see Robot-to-camera pose)
5. **Filter:** reject bad readings (see Using the data)
6. **Pit check:** before every match (see Pit checklist)

## Our cameras
| Camera | Location on robot | IP | Pipeline |
|---|---|---|---|
| [EDIT: e.g. Limelight front] | [EDIT: mount spot] | [EDIT: IP] (see RDOS-SOP-ELEC-003) | [EDIT: pipeline] |

## Mounting
1. Mount rigidly. A camera that gets knocked even slightly makes every reading wrong.
2. Place it to see tags well, angled slightly so it doesn't look straight on at a tag.
3. Protect the lens from game pieces and other robots.
4. Camera LEDs: keep them off unless a pipeline needs them, and never bright enough to shine into people's eyes.

## Camera settings
1. Focus the lens at the working distance (about 2–4 m) and lock it.
2. Short exposure (about 5 ms) to avoid motion blur; tune while the robot is turning.
3. Raise gain only as needed. Avoid flicker by matching exposure to the room lights where possible.

## Calibration
1. Calibrate at the resolution the pipeline runs. [Team rule]
2. Use a calibration board (chessboard or ChArUco) and take at least 50 snapshots: near, far, tilted, and filling the edges and corners.
3. Check the reprojection error: under 1 pixel is the goal. Check the edges, not just the center.
4. Recalibrate after refocusing, swapping a camera or changing resolution.

## Robot-to-camera pose
1. Measure each camera from the robot's center on the floor: forward, sideways, height, pitch and yaw. Use CAD values where possible.
2. Enter them in [EDIT: config file or Limelight settings].
3. Test: place the robot at a known spot on the field and compare the reported pose.

## Using the data
- Use the official field layout file for the season, in both code and the camera.
- Reject readings that are ambiguous, old, taken while spinning fast, or off the field.
- Trust readings less with distance and more with multiple tags.
- Don't let the robot depend only on vision. Plan what happens when a camera is offline (see RDOS-SOP-PROG-006).

## Pit checklist
- [ ] Lens clean (microfiber cloth).
- [ ] Camera stream running at full frame rate; every camera reachable at its IP.
- [ ] Field layout file matches the event.
- [ ] Mount tight; nothing bumped.
- [ ] Pose looks right on the dashboard with the robot at a known spot.

## Sources
- [Spectrum 3847 Vision & AprilTags tutorial](https://spectrum3847.org/training/vision/)
- [Team 581 Building Robust Autonomous Systems (pose estimation practices)](https://www.team581.com/resources)
- [Spectrum 3847 C1.6 Intro to FRC Vision Systems](https://spectrum3847.org/resources/training/)
- [Spectrum 3847 C1.6 Intro to FRC Vision Systems (slides)](https://spectrum3847.org/resources/training/)

## Revision history
| Version | Date | Change | By |
|---|---|---|---|
| 0.1 | Nov 28, 2026 | First draft | Claude |
