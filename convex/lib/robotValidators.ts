import { v } from "convex/values";

export const gateValidator = v.union(
  v.literal("requirements"),
  v.literal("layout"),
  v.literal("detail"),
  v.literal("check"),
  v.literal("release"),
  v.literal("made"),
  v.literal("installed"),
);

export const taskStatusValidator = v.union(v.literal("todo"), v.literal("doing"), v.literal("blocked"), v.literal("done"));

export const taskAreaValidator = v.union(
  v.literal("design"),
  v.literal("manufacturing"),
  v.literal("build"),
  v.literal("electrical"),
  v.literal("programming"),
  v.literal("other"),
);

export const checkStatusValidator = v.union(
  v.literal("draft"),
  v.literal("waiting"),
  v.literal("inReview"),
  v.literal("changes"),
  v.literal("signOff"),
  v.literal("approved"),
  v.literal("canceled"),
);

export const itemResultValidator = v.union(v.literal("pending"), v.literal("pass"), v.literal("fail"), v.literal("na"));

export const checkItemValidator = v.object({
  key: v.string(),
  selfOk: v.boolean(),
  result: itemResultValidator,
  /** Everyone who looked at it and agrees with the result. */
  marks: v.array(v.object({ by: v.id("profiles"), at: v.number() })),
});

export const scanValidator = v.object({
  at: v.number(),
  partCount: v.number(),
  findings: v.array(v.object({ part: v.string(), problem: v.string() })),
});
