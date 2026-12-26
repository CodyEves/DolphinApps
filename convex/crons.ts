import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "shop attendance automation",
  { minutes: 5 },
  internal.shopAttendance.runShopAutomation,
);

crons.interval(
  "shop plans and wrap-up reminders",
  { minutes: 5 },
  internal.shopComms.runCommsAutomation,
);

crons.interval(
  "morning robot summary",
  { minutes: 5 },
  internal.robot.runMorningSummary,
);

export default crons;
