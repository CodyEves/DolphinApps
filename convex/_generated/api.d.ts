/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as adminLms from "../adminLms.js";
import type * as attendanceCorrections from "../attendanceCorrections.js";
import type * as auth from "../auth.js";
import type * as badges from "../badges.js";
import type * as batteries from "../batteries.js";
import type * as batterySlack from "../batterySlack.js";
import type * as cadChecks from "../cadChecks.js";
import type * as catalog from "../catalog.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as demo from "../demo.js";
import type * as equipment from "../equipment.js";
import type * as equipmentSop from "../equipmentSop.js";
import type * as http from "../http.js";
import type * as interviews from "../interviews.js";
import type * as learning from "../learning.js";
import type * as lib_authz from "../lib/authz.js";
import type * as lib_batteryDomain from "../lib/batteryDomain.js";
import type * as lib_kickoff2013 from "../lib/kickoff2013.js";
import type * as lib_learningDomain from "../lib/learningDomain.js";
import type * as lib_learningSeed from "../lib/learningSeed.js";
import type * as lib_onshapeDomain from "../lib/onshapeDomain.js";
import type * as lib_onshapeRefresh from "../lib/onshapeRefresh.js";
import type * as lib_orderDomain from "../lib/orderDomain.js";
import type * as lib_parts from "../lib/parts.js";
import type * as lib_pitDomain from "../lib/pitDomain.js";
import type * as lib_profanity from "../lib/profanity.js";
import type * as lib_programs from "../lib/programs.js";
import type * as lib_robotDomain from "../lib/robotDomain.js";
import type * as lib_robotValidators from "../lib/robotValidators.js";
import type * as lib_shopDomain from "../lib/shopDomain.js";
import type * as lib_shopPlanTimes from "../lib/shopPlanTimes.js";
import type * as lib_shopTodaySvg from "../lib/shopTodaySvg.js";
import type * as lib_slack from "../lib/slack.js";
import type * as lib_slackIdentity from "../lib/slackIdentity.js";
import type * as lib_toolAccess from "../lib/toolAccess.js";
import type * as lib_validators from "../lib/validators.js";
import type * as notifications from "../notifications.js";
import type * as onshape from "../onshape.js";
import type * as onshapeSlack from "../onshapeSlack.js";
import type * as orderLookup from "../orderLookup.js";
import type * as orderRequests from "../orderRequests.js";
import type * as orderSlack from "../orderSlack.js";
import type * as parts from "../parts.js";
import type * as pit from "../pit.js";
import type * as profiles from "../profiles.js";
import type * as readerApi from "../readerApi.js";
import type * as robot from "../robot.js";
import type * as robotSlack from "../robotSlack.js";
import type * as seasons from "../seasons.js";
import type * as setup from "../setup.js";
import type * as shop from "../shop.js";
import type * as shopAttendance from "../shopAttendance.js";
import type * as shopComms from "../shopComms.js";
import type * as shopCommsSlack from "../shopCommsSlack.js";
import type * as shopPlans from "../shopPlans.js";
import type * as shopQueueSlack from "../shopQueueSlack.js";
import type * as shopSlack from "../shopSlack.js";
import type * as shopTodayImage from "../shopTodayImage.js";
import type * as slackAdmin from "../slackAdmin.js";
import type * as slackEvents from "../slackEvents.js";
import type * as slackHome from "../slackHome.js";
import type * as sopSuggestions from "../sopSuggestions.js";
import type * as subsystems from "../subsystems.js";
import type * as toolReaders from "../toolReaders.js";
import type * as training from "../training.js";
import type * as transmissions from "../transmissions.js";
import type * as websiteBuilder from "../websiteBuilder.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  adminLms: typeof adminLms;
  attendanceCorrections: typeof attendanceCorrections;
  auth: typeof auth;
  badges: typeof badges;
  batteries: typeof batteries;
  batterySlack: typeof batterySlack;
  cadChecks: typeof cadChecks;
  catalog: typeof catalog;
  crons: typeof crons;
  dashboard: typeof dashboard;
  demo: typeof demo;
  equipment: typeof equipment;
  equipmentSop: typeof equipmentSop;
  http: typeof http;
  interviews: typeof interviews;
  learning: typeof learning;
  "lib/authz": typeof lib_authz;
  "lib/batteryDomain": typeof lib_batteryDomain;
  "lib/kickoff2013": typeof lib_kickoff2013;
  "lib/learningDomain": typeof lib_learningDomain;
  "lib/learningSeed": typeof lib_learningSeed;
  "lib/onshapeDomain": typeof lib_onshapeDomain;
  "lib/onshapeRefresh": typeof lib_onshapeRefresh;
  "lib/orderDomain": typeof lib_orderDomain;
  "lib/parts": typeof lib_parts;
  "lib/pitDomain": typeof lib_pitDomain;
  "lib/profanity": typeof lib_profanity;
  "lib/programs": typeof lib_programs;
  "lib/robotDomain": typeof lib_robotDomain;
  "lib/robotValidators": typeof lib_robotValidators;
  "lib/shopDomain": typeof lib_shopDomain;
  "lib/shopPlanTimes": typeof lib_shopPlanTimes;
  "lib/shopTodaySvg": typeof lib_shopTodaySvg;
  "lib/slack": typeof lib_slack;
  "lib/slackIdentity": typeof lib_slackIdentity;
  "lib/toolAccess": typeof lib_toolAccess;
  "lib/validators": typeof lib_validators;
  notifications: typeof notifications;
  onshape: typeof onshape;
  onshapeSlack: typeof onshapeSlack;
  orderLookup: typeof orderLookup;
  orderRequests: typeof orderRequests;
  orderSlack: typeof orderSlack;
  parts: typeof parts;
  pit: typeof pit;
  profiles: typeof profiles;
  readerApi: typeof readerApi;
  robot: typeof robot;
  robotSlack: typeof robotSlack;
  seasons: typeof seasons;
  setup: typeof setup;
  shop: typeof shop;
  shopAttendance: typeof shopAttendance;
  shopComms: typeof shopComms;
  shopCommsSlack: typeof shopCommsSlack;
  shopPlans: typeof shopPlans;
  shopQueueSlack: typeof shopQueueSlack;
  shopSlack: typeof shopSlack;
  shopTodayImage: typeof shopTodayImage;
  slackAdmin: typeof slackAdmin;
  slackEvents: typeof slackEvents;
  slackHome: typeof slackHome;
  sopSuggestions: typeof sopSuggestions;
  subsystems: typeof subsystems;
  toolReaders: typeof toolReaders;
  training: typeof training;
  transmissions: typeof transmissions;
  websiteBuilder: typeof websiteBuilder;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
