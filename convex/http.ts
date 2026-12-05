import { httpRouter } from "convex/server";

import { auth } from "./auth";
import { readerCheck, readerEnroll } from "./readerApi";
import { slackEvents, slackInteractions } from "./slackEvents";
import { slackCommands } from "./shopSlack";
import { batteryCommand } from "./batterySlack";
import { onshapeWebhook } from "./onshape";

const http = httpRouter();

auth.addHttpRoutes(http);

http.route({
  path: "/slack/commands",
  method: "POST",
  handler: slackCommands,
});

http.route({
  path: "/slack/battery",
  method: "POST",
  handler: batteryCommand,
});

http.route({
  path: "/slack/events",
  method: "POST",
  handler: slackEvents,
});

http.route({
  path: "/slack/interactions",
  method: "POST",
  handler: slackInteractions,
});

http.route({
  path: "/onshape/webhook",
  method: "POST",
  handler: onshapeWebhook,
});

http.route({
  path: "/reader/check",
  method: "POST",
  handler: readerCheck,
});

http.route({
  path: "/reader/enroll",
  method: "POST",
  handler: readerEnroll,
});

export default http;
