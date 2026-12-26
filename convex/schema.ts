import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  accountLabelValidator,
  activeStatusValidator,
  approvalActionValidator,
  attemptStatusValidator,
  attendanceSourceValidator,
  attendanceEventStatusValidator,
  attendanceStatusValidator,
  cardEnrollmentStatusValidator,
  correctionKindValidator,
  correctionStatusValidator,
  catalogKindValidator,
  credentialLinkPurposeValidator,
  lessonResourceTypeValidator,
  lessonTypeValidator,
  orderEventKindValidator,
  orderPriorityValidator,
  orderStatusValidator,
  partEventTypeValidator,
  partKindValidator,
  partStatusValidator,
  priorityValidator,
  programValidator,
  progressStatusValidator,
  provisionedAccountStatusValidator,
  questionTypeValidator,
  roleValidator,
  shopSessionStatusValidator,
  signOffStatusValidator,
  submissionStatusValidator,
  teamNumberValidator,
  toolAccessDecisionValidator,
  toolAccessReasonValidator,
  trainingLevelValidator,
  websiteEditKindValidator,
} from "./lib/validators";
import {
  batteryLogSourceValidator,
  batteryMatchLevelValidator,
  batteryPoolValidator,
  batteryReadingContextValidator,
  batteryUseKindValidator,
} from "./lib/batteryDomain";
import {
  learningCheckTypeValidator,
  learningPathColorValidator,
  learningProgressStatusValidator,
  learningQuizQuestionValidator,
  learningResourceValidator,
} from "./lib/learningDomain";
import {
  checkItemValidator,
  checkStatusValidator,
  gateValidator,
  scanValidator,
  taskAreaValidator,
  taskStatusValidator,
} from "./lib/robotValidators";
const shopScheduleEntry = v.object({
  dayOfWeek: v.number(),
  isActive: v.boolean(),
  startMinutes: v.number(),
});

export default defineSchema({
  ...authTables,

  profiles: defineTable({
    userId: v.id("users"),
    role: roleValidator,
    displayName: v.optional(v.string()),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    accountNumber: v.optional(v.string()),
    email: v.optional(v.string()),
    bio: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    primaryProgram: v.optional(programValidator),
    graduationYear: v.optional(v.number()),
    studentGroup: v.optional(v.string()),
    cardUid: v.optional(v.string()),
    cardEnrolledAt: v.optional(v.number()),
    cardEnrolledBy: v.optional(v.id("users")),
    status: activeStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_card_uid", ["cardUid"])
    .index("by_role", ["role"])
    .index("by_role_status", ["role", "status"])
    .index("by_status", ["status"])
    .index("by_email", ["email"]),

  provisionedAccounts: defineTable({
    username: v.string(),
    displayName: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    accountNumber: v.optional(v.string()),
    accountLabel: accountLabelValidator,
    userId: v.optional(v.id("users")),
    profileId: v.optional(v.id("profiles")),
    graduationYear: v.optional(v.number()),
    status: provisionedAccountStatusValidator,
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_username", ["username"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_account_label", ["accountLabel"])
    .index("by_account_number", ["accountNumber"])
    .index("by_graduation_year", ["graduationYear"]),

  credentialLinks: defineTable({
    provisionedAccountId: v.id("provisionedAccounts"),
    tokenHash: v.string(),
    purpose: credentialLinkPurposeValidator,
    expiresAt: v.number(),
    consumedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
  })
    .index("by_token_hash", ["tokenHash"])
    .index("by_account", ["provisionedAccountId"])
    .index("by_account_created", ["provisionedAccountId", "createdAt"])
    .index("by_account_purpose", ["provisionedAccountId", "purpose"]),

  trainingTracks: defineTable({
    title: v.string(),
    description: v.string(),
    category: v.string(),
    level: trainingLevelValidator,
    order: v.number(),
    isPublished: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_order", ["order"])
    .index("by_category", ["category"]),

  units: defineTable({
    trackId: v.id("trainingTracks"),
    title: v.string(),
    description: v.string(),
    order: v.number(),
    isRequired: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_track", ["trackId"])
    .index("by_track_order", ["trackId", "order"]),

  lessons: defineTable({
    unitId: v.id("units"),
    title: v.string(),
    description: v.string(),
    lessonType: lessonTypeValidator,
    youtubeUrl: v.optional(v.string()),
    estimatedMinutes: v.number(),
    required: v.boolean(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_unit", ["unitId"])
    .index("by_unit_order", ["unitId", "order"]),

  lessonResources: defineTable({
    lessonId: v.id("lessons"),
    resourceType: lessonResourceTypeValidator,
    title: v.string(),
    url: v.optional(v.string()),
    notes: v.optional(v.string()),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_lesson", ["lessonId"])
    .index("by_lesson_order", ["lessonId", "order"]),

  lessonProgress: defineTable({
    userId: v.id("users"),
    lessonId: v.id("lessons"),
    status: progressStatusValidator,
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    videoSecondsWatched: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_lesson", ["lessonId"])
    .index("by_user_lesson", ["userId", "lessonId"]),

  quizzes: defineTable({
    title: v.string(),
    description: v.string(),
    linkedLessonId: v.optional(v.id("lessons")),
    linkedUnitId: v.optional(v.id("units")),
    linkedEquipmentId: v.optional(v.id("equipment")),
    passingScorePercent: v.number(),
    maxAttempts: v.optional(v.number()),
    isPublished: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_lesson", ["linkedLessonId"])
    .index("by_unit", ["linkedUnitId"])
    .index("by_equipment", ["linkedEquipmentId"]),

  questions: defineTable({
    quizId: v.id("quizzes"),
    type: questionTypeValidator,
    prompt: v.string(),
    choices: v.optional(v.array(v.string())),
    correctAnswer: v.optional(v.string()),
    allowMultipleCorrect: v.optional(v.boolean()),
    matchingPairs: v.optional(
      v.array(v.object({ prompt: v.string(), answer: v.string() })),
    ),
    scaleMin: v.optional(v.number()),
    scaleMax: v.optional(v.number()),
    scaleMinLabel: v.optional(v.string()),
    scaleMaxLabel: v.optional(v.string()),
    answerPlaceholder: v.optional(v.string()),
    order: v.number(),
    points: v.number(),
  })
    .index("by_quiz", ["quizId"])
    .index("by_quiz_order", ["quizId", "order"]),

  quizAttempts: defineTable({
    quizId: v.id("quizzes"),
    userId: v.id("users"),
    status: attemptStatusValidator,
    scorePercent: v.optional(v.number()),
    answers: v.optional(v.array(v.object({ questionId: v.id("questions"), answer: v.string() }))),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_quiz", ["quizId"])
    .index("by_user_quiz", ["userId", "quizId"]),

  exerciseSubmissions: defineTable({
    userId: v.id("users"),
    lessonId: v.optional(v.id("lessons")),
    unitId: v.optional(v.id("units")),
    prompt: v.string(),
    response: v.string(),
    status: submissionStatusValidator,
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_lesson", ["lessonId"]),

  badges: defineTable({
    title: v.string(),
    description: v.string(),
    criteriaSummary: v.string(),
    linkedTrackId: v.optional(v.id("trainingTracks")),
    linkedUnitId: v.optional(v.id("units")),
    linkedEquipmentId: v.optional(v.id("equipment")),
    requiredTrackIds: v.optional(v.array(v.id("trainingTracks"))),
    requiredEquipmentIds: v.optional(v.array(v.id("equipment"))),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_active", ["isActive"]),

  userBadges: defineTable({
    userId: v.id("users"),
    badgeId: v.id("badges"),
    earnedAt: v.number(),
    awardedBy: v.optional(v.id("users")),
  })
    .index("by_user", ["userId"])
    .index("by_badge", ["badgeId"])
    .index("by_user_badge", ["userId", "badgeId"]),

  equipment: defineTable({
    name: v.string(),
    category: v.string(),
    description: v.string(),
    videoUrl: v.optional(v.string()),
    requiredTrainingTrackId: v.optional(v.id("trainingTracks")),
    requiredQuizId: v.optional(v.id("quizzes")),
    instructorApprovalRequired: v.boolean(),
    isActive: v.boolean(),
    location: v.optional(v.string()),
    certificationValidDays: v.optional(v.number()),
    isLockedOut: v.optional(v.boolean()),
    lockoutReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_category", ["category"])
    .index("by_active", ["isActive"]),

  equipmentSopDocuments: defineTable({
    equipmentId: v.id("equipment"),
    storageId: v.id("_storage"),
    fileName: v.string(),
    contentType: v.optional(v.string()),
    size: v.optional(v.number()),
    uploadedBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_equipment", ["equipmentId"])
    .index("by_storage", ["storageId"]),


  equipmentVideoProgress: defineTable({
    equipmentId: v.id("equipment"),
    userId: v.id("users"),
    status: progressStatusValidator,
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_equipment", ["equipmentId"])
    .index("by_user_equipment", ["userId", "equipmentId"]),
  equipmentSignOffs: defineTable({
    equipmentId: v.id("equipment"),
    userId: v.id("users"),
    status: signOffStatusValidator,
    requestedAt: v.optional(v.number()),
    approvedAt: v.optional(v.number()),
    approvedBy: v.optional(v.id("users")),
    expiresAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_equipment", ["equipmentId"])
    .index("by_user_equipment", ["userId", "equipmentId"])
    .index("by_status", ["status"]),

  approvalEvents: defineTable({
    signOffId: v.id("equipmentSignOffs"),
    actorUserId: v.id("users"),
    action: approvalActionValidator,
    note: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_signoff", ["signOffId"])
    .index("by_actor", ["actorUserId"]),

  equipmentSops: defineTable({
    equipmentId: v.id("equipment"),
    version: v.number(),
    summary: v.optional(v.string()),
    ppe: v.array(v.string()),
    hazards: v.array(v.string()),
    steps: v.array(
      v.object({
        title: v.string(),
        detail: v.optional(v.string()),
        imageStorageId: v.optional(v.id("_storage")),
      }),
    ),
    beforeUse: v.array(v.string()),
    afterUse: v.array(v.string()),
    isPublished: v.boolean(),
    publishedAt: v.optional(v.number()),
    updatedBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_equipment", ["equipmentId"]),

  /**
   * Comments on the public SOP book (/SOP). Each one is pinned to a block of a
   * generated SOP page by anchor (section/position) and the quoted words.
   * Mentors review them; accepted ones are exported for Claude to apply.
   */
  sopSuggestions: defineTable({
    sopId: v.string(),
    sopTitle: v.string(),
    sopVersion: v.string(),
    anchorId: v.string(),
    anchorLabel: v.string(),
    quote: v.string(),
    kind: v.union(v.literal("fix"), v.literal("add"), v.literal("remove"), v.literal("question")),
    comment: v.string(),
    status: v.union(v.literal("open"), v.literal("accepted"), v.literal("rejected"), v.literal("done")),
    authorUserId: v.id("users"),
    authorName: v.string(),
    createdAt: v.number(),
    reviewedAt: v.optional(v.number()),
    reviewedBy: v.optional(v.id("users")),
    reviewerName: v.optional(v.string()),
    reviewNote: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_sop", ["sopId"])
    .index("by_status", ["status"])
    .index("by_author", ["authorUserId"]),

  equipmentSopAcknowledgements: defineTable({
    equipmentId: v.id("equipment"),
    userId: v.id("users"),
    sopVersion: v.number(),
    acknowledgedAt: v.number(),
  })
    .index("by_equipment", ["equipmentId"])
    .index("by_user", ["userId"])
    .index("by_user_equipment", ["userId", "equipmentId"]),

  toolReaders: defineTable({
    name: v.string(),
    equipmentId: v.optional(v.id("equipment")),
    deviceKeyHash: v.string(),
    deviceKeyPreview: v.string(),
    isActive: v.boolean(),
    lastSeenAt: v.optional(v.number()),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_device_key_hash", ["deviceKeyHash"])
    .index("by_equipment", ["equipmentId"])
    .index("by_active", ["isActive"]),

  cardEnrollmentSessions: defineTable({
    targetUserId: v.id("users"),
    requestedBy: v.id("users"),
    status: cardEnrollmentStatusValidator,
    expiresAt: v.number(),
    cardUid: v.optional(v.string()),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_target", ["targetUserId"]),

  toolAccessEvents: defineTable({
    equipmentId: v.optional(v.id("equipment")),
    readerId: v.optional(v.id("toolReaders")),
    cardUid: v.string(),
    userId: v.optional(v.id("users")),
    decision: toolAccessDecisionValidator,
    reason: toolAccessReasonValidator,
    createdAt: v.number(),
  })
    .index("by_equipment", ["equipmentId"])
    .index("by_user", ["userId"])
    .index("by_created", ["createdAt"]),

  seasons: defineTable({
    name: v.string(),
    year: v.number(),
    teamNumber: v.optional(teamNumberValidator),
    isActive: v.boolean(),
    createdByProfileId: v.id("profiles"),
  })
    .index("by_isActive", ["isActive"])
    .index("by_teamNumber_and_isActive", ["teamNumber", "isActive"])
    .index("by_year", ["year"]),

  subsystems: defineTable({
    seasonId: v.id("seasons"),
    letter: v.string(),
    name: v.string(),
    nextPartNumber: v.number(),
    isEnabled: v.boolean(),
    sortOrder: v.number(),
  })
    .index("by_seasonId", ["seasonId"])
    .index("by_seasonId_and_letter", ["seasonId", "letter"])
    .index("by_seasonId_and_sortOrder", ["seasonId", "sortOrder"]),

  catalogOptions: defineTable({
    kind: catalogKindValidator,
    label: v.string(),
    isEnabled: v.boolean(),
    sortOrder: v.number(),
  })
    .index("by_kind", ["kind"])
    .index("by_kind_sort_order", ["kind", "sortOrder"])
    .index("by_kind_and_label", ["kind", "label"]),

  parts: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    partNumber: v.union(v.string(), v.null()),
    sequenceNumber: v.union(v.number(), v.null()),
    name: v.string(),
    kind: partKindValidator,
    status: partStatusValidator,
    quantity: v.number(),
    priority: priorityValidator,
    materialOptionId: v.union(v.id("catalogOptions"), v.null()),
    toolOptionId: v.union(v.id("catalogOptions"), v.null()),
    bitSizeOptionId: v.union(v.id("catalogOptions"), v.null()),
    sizeProfile: v.optional(v.string()),
    storageLocationOptionId: v.union(v.id("catalogOptions"), v.null()),
    onshapeDocumentUrl: v.string(),
    onshapePartStudioUrl: v.string(),
    onshapeDrawingUrl: v.string(),
    notes: v.string(),
    designedByProfileId: v.union(v.id("profiles"), v.null()),
    manufacturedByProfileId: v.union(v.id("profiles"), v.null()),
    supersedesPartId: v.union(v.id("parts"), v.null()),
    designedAt: v.union(v.number(), v.null()),
    manufacturedAt: v.union(v.number(), v.null()),
    installedAt: v.union(v.number(), v.null()),
    deprecatedAt: v.union(v.number(), v.null()),
    // Filled in when the part comes from an Onshape release.
    onshapeDocumentId: v.optional(v.string()),
    onshapeElementId: v.optional(v.string()),
    onshapePartId: v.optional(v.string()),
    onshapeRevision: v.optional(v.string()),
    onshapeReleasedAt: v.optional(v.number()),
    claimedByProfileId: v.optional(v.union(v.id("profiles"), v.null())),
  })
    .index("by_seasonId", ["seasonId"])
    .index("by_onshape_part", ["onshapeDocumentId", "onshapeElementId", "onshapePartId"])
    .index("by_seasonId_and_partNumber", ["seasonId", "partNumber"])
    .index("by_seasonId_and_subsystemId", ["seasonId", "subsystemId"])
    .index("by_seasonId_and_status", ["seasonId", "status"])
    .index("by_subsystemId_and_status", ["subsystemId", "status"]),

  partLinks: defineTable({
    parentPartId: v.id("parts"),
    childPartId: v.id("parts"),
    quantity: v.number(),
    notes: v.string(),
  })
    .index("by_parentPartId", ["parentPartId"])
    .index("by_childPartId", ["childPartId"])
    .index("by_parentPartId_and_childPartId", ["parentPartId", "childPartId"]),

  partEvents: defineTable({
    partId: v.id("parts"),
    eventType: partEventTypeValidator,
    profileId: v.union(v.id("profiles"), v.null()),
    occurredAt: v.number(),
    fromStatus: v.union(partStatusValidator, v.null()),
    toStatus: v.union(partStatusValidator, v.null()),
    note: v.string(),
  })
    .index("by_partId", ["partId"])
    .index("by_partId_and_occurredAt", ["partId", "occurredAt"]),

  transmissions: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    mechanism: v.optional(v.string()),
    name: v.string(),
    ratio: v.string(),
    driverTeeth: v.union(v.number(), v.null()),
    drivenTeeth: v.union(v.number(), v.null()),
    beltTeeth: v.union(v.number(), v.null()),
    centerDistance: v.string(),
    calculatorUrl: v.string(),
    notes: v.string(),
    updatedByProfileId: v.id("profiles"),
    updatedAt: v.number(),
  })
    .index("by_seasonId", ["seasonId"])
    .index("by_seasonId_and_subsystemId", ["seasonId", "subsystemId"]),

  orderRequests: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.union(v.id("subsystems"), v.null()),
    partId: v.union(v.id("parts"), v.null()),
    itemName: v.string(),
    vendor: v.string(),
    url: v.string(),
    quantity: v.number(),
    estimatedCost: v.union(v.number(), v.null()),
    reason: v.string(),
    status: orderStatusValidator,
    /** Null when the request came from the Slack workflow and the student hasn't linked Slack yet. */
    requestedByProfileId: v.union(v.id("profiles"), v.null()),
    approvedByProfileId: v.union(v.id("profiles"), v.null()),
    orderedByProfileId: v.union(v.id("profiles"), v.null()),
    requestedAt: v.number(),
    approvedAt: v.union(v.number(), v.null()),
    orderedAt: v.union(v.number(), v.null()),
    deliveredAt: v.union(v.number(), v.null()),
    notes: v.string(),
    // Added for the Orders rebuild. All optional so older requests still load.
    priority: v.optional(orderPriorityValidator),
    needBy: v.optional(v.number()),
    /** Vendor part number (McMaster's goes into its paste-an-order box). */
    sku: v.optional(v.string()),
    /** Estimated price for one. Older requests used estimatedCost as a total. */
    unitPrice: v.optional(v.number()),
    budgetCategoryId: v.optional(v.id("orderBudgetCategories")),
    denialReason: v.optional(v.string()),
    deniedByProfileId: v.optional(v.id("profiles")),
    purchaseOrderId: v.optional(v.id("purchaseOrders")),
    /** This line's share of the placed order's real total (items + shipping + tax). */
    actualCost: v.optional(v.number()),
    receivedQuantity: v.optional(v.number()),
    receivedByProfileId: v.optional(v.id("profiles")),
    slackChannelId: v.optional(v.string()),
    slackMessageTs: v.optional(v.string()),
    updatedAt: v.optional(v.number()),
    // From the #purchase-requests Slack workflow ("Send to Dolphin Apps" step).
    source: v.optional(v.union(v.literal("web"), v.literal("slackWorkflow"))),
    requesterSlackUserId: v.optional(v.string()),
    requesterName: v.optional(v.string()),
    /** Team the student picked on the form (5199, 9271, 9199...). */
    requestedTeam: v.optional(v.string()),
    /** Things the form left out, shown to mentors ("No quantity given; assumed 1"). */
    flags: v.optional(v.array(v.string())),
    workflowExecutionId: v.optional(v.string()),
    /** The read-only card in #purchase-requests that shows this request's status. */
    publicChannelId: v.optional(v.string()),
    publicMessageTs: v.optional(v.string()),
  })
    .index("by_seasonId", ["seasonId"])
    .index("by_seasonId_and_status", ["seasonId", "status"])
    .index("by_requestedByProfileId", ["requestedByProfileId"])
    .index("by_purchaseOrderId", ["purchaseOrderId"])
    .index("by_requesterSlackUserId", ["requesterSlackUserId"])
    .index("by_workflowExecutionId", ["workflowExecutionId"]),

  /** Every change to an order request, newest last. Shown as its History. */
  orderEvents: defineTable({
    orderRequestId: v.id("orderRequests"),
    kind: orderEventKindValidator,
    profileId: v.union(v.id("profiles"), v.null()),
    note: v.string(),
    occurredAt: v.number(),
  }).index("by_orderRequestId_and_occurredAt", ["orderRequestId", "occurredAt"]),

  /** Budget buckets for one robot season ("Drivetrain", "Electrical", "Tools"). */
  orderBudgetCategories: defineTable({
    seasonId: v.id("seasons"),
    name: v.string(),
    budget: v.number(),
    sortOrder: v.number(),
    isActive: v.boolean(),
  }).index("by_seasonId_and_sortOrder", ["seasonId", "sortOrder"]),

  /** What mentors know about each vendor: free shipping, minimums, cutoffs. Shared by both teams. */
  orderVendors: defineTable({
    name: v.string(),
    /** vendorKey(name), for matching carts to vendors. */
    key: v.string(),
    freeShippingThreshold: v.optional(v.number()),
    minimumOrder: v.optional(v.number()),
    notes: v.string(),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  /** One placed order on a vendor's site: the requests in it and what it really cost. */
  purchaseOrders: defineTable({
    seasonId: v.id("seasons"),
    vendor: v.string(),
    itemsTotal: v.number(),
    shipping: v.number(),
    tax: v.number(),
    total: v.number(),
    trackingNumber: v.string(),
    notes: v.string(),
    placedByProfileId: v.id("profiles"),
    placedAt: v.number(),
  }).index("by_seasonId_and_placedAt", ["seasonId", "placedAt"]),
  // ---- Onshape releases -> Parts -> #releases --------------------------
  // One row per Onshape release package that reached Released (or obsoleted).
  onshapeReleases: defineTable({
    team: v.optional(v.string()),
    rpid: v.string(),
    name: v.string(),
    state: v.string(),
    isObsoletion: v.boolean(),
    releasedAt: v.number(),
    itemCount: v.number(),
    slackChannelId: v.optional(v.string()),
    slackMessageTs: v.optional(v.string()),
    /** Problems shown on the card, e.g. an assembly released without its parts. */
    warnings: v.optional(v.array(v.string())),
  }).index("by_rpid", ["rpid"]),

  // Every released part/assembly/drawing, linked to a Dolphin part once its
  // Onshape tab has a subsystem.
  onshapeReleaseItems: defineTable({
    releaseId: v.id("onshapeReleases"),
    kind: v.union(v.literal("part"), v.literal("assembly"), v.literal("drawing")),
    documentId: v.string(),
    elementId: v.string(),
    partId: v.string(),
    versionId: v.string(),
    workspaceId: v.string(),
    partNumber: v.string(),
    revision: v.string(),
    name: v.string(),
    material: v.string(),
    status: v.union(v.literal("linked"), v.literal("needsSubsystem"), v.literal("skipped")),
    partDbId: v.union(v.id("parts"), v.null()),
    note: v.string(),
    /** "Process" custom property from Onshape, e.g. "Router -> Tap". */
    process: v.optional(v.string()),
    /** Quantity from the released assembly's BOM (0 = unknown). */
    quantity: v.optional(v.number()),
    /** Name of the released assembly this part belongs to (card heading). */
    assembly: v.optional(v.string()),
  })
    .index("by_releaseId", ["releaseId"])
    .index("by_partDbId", ["partDbId"])
    .index("by_tab_and_status", ["documentId", "elementId", "status"])
    .index("by_status", ["status"]),

  // Which season + subsystem an Onshape Part Studio / Assembly tab belongs to.
  onshapeTabs: defineTable({
    documentId: v.string(),
    elementId: v.string(),
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    setByProfileId: v.union(v.id("profiles"), v.null()),
    updatedAt: v.number(),
  }).index("by_tab", ["documentId", "elementId"]),

  // Webhook log, used to skip duplicates and to debug transition names.
  onshapeWebhookEvents: defineTable({
    key: v.string(),
    team: v.optional(v.string()),
    event: v.string(),
    objectId: v.string(),
    objectType: v.string(),
    transitionName: v.string(),
    decision: v.string(),
    receivedAt: v.number(),
  }).index("by_key", ["key"]),

  // Our own Onshape API calls per team per calendar year (each classroom: 2,500/yr).
  onshapeApiUsage: defineTable({
    team: v.optional(v.string()),
    year: v.number(),
    calls: v.number(),
    updatedAt: v.number(),
  })
    .index("by_year", ["year"])
    .index("by_team_and_year", ["team", "year"]),

  // ---- Shop queue: process steps for released parts and form requests ------
  // One job per thing to make (a released part revision, or a Manufacturing
  // Request form submission). Its steps (Router -> Tap -> ...) are claimed and
  // finished one at a time.
  shopJobs: defineTable({
    team: v.string(),
    seasonId: v.union(v.id("seasons"), v.null()),
    source: v.union(v.literal("release"), v.literal("request")),
    partId: v.union(v.id("parts"), v.null()),
    releaseId: v.optional(v.id("onshapeReleases")),
    title: v.string(),
    partNumber: v.string(),
    revision: v.string(),
    quantity: v.number(),
    material: v.string(),
    subsystem: v.string(),
    onshapeUrl: v.string(),
    notes: v.string(),
    dueDate: v.optional(v.string()),
    requestedByProfileId: v.union(v.id("profiles"), v.null()),
    requesterSlackUserId: v.optional(v.string()),
    requesterName: v.optional(v.string()),
    workflowExecutionId: v.optional(v.string()),
    status: v.union(v.literal("open"), v.literal("done"), v.literal("canceled")),
    slackChannelId: v.optional(v.string()),
    slackMessageTs: v.optional(v.string()),
    /** Row in the Shop Queue Slack List (one row per open job, showing its current step). */
    listRowId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    doneAt: v.optional(v.number()),
  })
    .index("by_partId_and_status", ["partId", "status"])
    .index("by_status", ["status"])
    .index("by_releaseId", ["releaseId"])
    .index("by_workflowExecutionId", ["workflowExecutionId"]),

  shopSteps: defineTable({
    jobId: v.id("shopJobs"),
    order: v.number(),
    process: v.string(),
    processOptionId: v.union(v.id("catalogOptions"), v.null()),
    status: v.union(v.literal("waiting"), v.literal("ready"), v.literal("inProgress"), v.literal("done")),
    claimedByProfileId: v.union(v.id("profiles"), v.null()),
    doneByProfileId: v.union(v.id("profiles"), v.null()),
    startedAt: v.union(v.number(), v.null()),
    doneAt: v.union(v.number(), v.null()),
    updatedAt: v.number(),
  })
    .index("by_jobId_and_order", ["jobId", "order"])
    .index("by_status", ["status"])
    .index("by_claimedByProfileId_and_status", ["claimedByProfileId", "status"]),

  /** Default steps for parts released without a "Process" property. */
  processDefaults: defineTable({
    materialOptionId: v.id("catalogOptions"),
    steps: v.array(v.string()),
    updatedAt: v.number(),
  }).index("by_materialOptionId", ["materialOptionId"]),

  /** Ids of the Shop Queue Slack List the bot created (one row). */
  slackListState: defineTable({
    name: v.string(),
    listId: v.string(),
    columns: v.record(v.string(), v.string()),
    /** Machine select options: process label -> option value. */
    choices: v.record(v.string(), v.string()),
    createdAt: v.number(),
  }).index("by_name", ["name"]),

  // ---- Robot tracker (convex/robot.ts, convex/cadChecks.ts) ---------------
  /** A subsystem's target date for a design gate, and who marked it done (manual gates only). */
  subsystemGates: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    gate: gateValidator,
    /** Shop-local YYYY-MM-DD. */
    dueDate: v.optional(v.string()),
    doneAt: v.optional(v.number()),
    doneByProfileId: v.optional(v.id("profiles")),
    updatedAt: v.number(),
  })
    .index("by_seasonId", ["seasonId"])
    .index("by_subsystemId_and_gate", ["subsystemId", "gate"]),

  robotTasks: defineTable({
    seasonId: v.id("seasons"),
    /** Null for whole-robot work. */
    subsystemId: v.union(v.id("subsystems"), v.null()),
    title: v.string(),
    details: v.string(),
    area: taskAreaValidator,
    status: taskStatusValidator,
    urgent: v.boolean(),
    /** Only while status is "blocked". */
    blockedReason: v.string(),
    assigneeProfileIds: v.array(v.id("profiles")),
    /** Shop-local YYYY-MM-DD. */
    dueDate: v.optional(v.string()),
    createdByProfileId: v.id("profiles"),
    createdAt: v.number(),
    updatedAt: v.number(),
    doneAt: v.optional(v.number()),
  }).index("by_seasonId_and_status", ["seasonId", "status"]),

  /** One CAD check: a subsystem (or a piece of one) looked over before its parts are released. */
  cadChecks: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    title: v.string(),
    onshapeUrl: v.string(),
    notes: v.string(),
    status: checkStatusValidator,
    items: v.array(checkItemValidator),
    /** Goes up each time it's sent back and submitted again. */
    round: v.number(),
    designerProfileId: v.id("profiles"),
    checkerProfileId: v.union(v.id("profiles"), v.null()),
    approvedByProfileId: v.union(v.id("profiles"), v.null()),
    /** Last automatic part scan (costs one Onshape API call each). */
    scan: v.optional(scanValidator),
    scanCount: v.optional(v.number()),
    slackChannelId: v.optional(v.string()),
    slackMessageTs: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    submittedAt: v.optional(v.number()),
    approvedAt: v.optional(v.number()),
  })
    .index("by_seasonId", ["seasonId"])
    .index("by_subsystemId", ["subsystemId"]),

  cadCheckIssues: defineTable({
    checkId: v.id("cadChecks"),
    /** The checklist item it came from, if any. */
    itemKey: v.optional(v.string()),
    text: v.string(),
    mustFix: v.boolean(),
    fixed: v.boolean(),
    createdByProfileId: v.id("profiles"),
    createdAt: v.number(),
    fixedByProfileId: v.optional(v.id("profiles")),
    fixedAt: v.optional(v.number()),
  }).index("by_checkId", ["checkId"]),

  cadCheckEvents: defineTable({
    checkId: v.id("cadChecks"),
    profileId: v.id("profiles"),
    text: v.string(),
    occurredAt: v.number(),
  }).index("by_checkId", ["checkId"]),

  /** Last day the morning robot summary went out, per team. */
  robotSummaryState: defineTable({
    team: v.string(),
    lastDayKey: v.string(),
  }).index("by_team", ["team"]),

  websiteEdits: defineTable({
    pagePath: v.string(),
    targetKey: v.string(),
    kind: websiteEditKindValidator,
    value: v.string(),
    updatedBy: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_page", ["pagePath"])
    .index("by_page_target_kind", ["pagePath", "targetKey", "kind"]),

  shopSessions: defineTable({
    title: v.optional(v.string()),
    status: shopSessionStatusValidator,
    openedBy: v.optional(v.id("users")),
    openedAt: v.number(),
    closedBy: v.optional(v.id("users")),
    closedAt: v.optional(v.number()),
    closingNote: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_opened_at", ["openedAt"]),

  shopScheduleSettings: defineTable({
    key: v.string(),
    isEnabled: v.boolean(),
    /** Which weekdays shop runs and when it opens. Used for plans, #shop-today and reminders. */
    schedule: v.array(shopScheduleEntry),
    /** Days shop is closed even though the weekday is on (holidays, breaks). YYYY-MM-DD. */
    closedDays: v.optional(v.array(v.object({ dayKey: v.string(), label: v.optional(v.string()) }))),
    /** Build season (YYYY-MM-DD). Plans, #shop-today and DMs only run inside it. */
    seasonStartDayKey: v.optional(v.string()),
    seasonEndDayKey: v.optional(v.string()),
    lastAutoStartKey: v.optional(v.string()),
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
    createdAt: v.number(),
  }).index("by_key", ["key"]),

  shopCodes: defineTable({
    shopSessionId: v.id("shopSessions"),
    codeHash: v.string(),
    expiresAt: v.number(),
    createdBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_code_hash", ["codeHash"])
    .index("by_session", ["shopSessionId"])
    .index("by_expires_at", ["expiresAt"]),

  attendanceSessions: defineTable({
    shopSessionId: v.id("shopSessions"),
    userId: v.id("users"),
    profileId: v.optional(v.id("profiles")),
    source: attendanceSourceValidator,
    status: attendanceStatusValidator,
    signInAt: v.number(),
    signOutAt: v.optional(v.number()),
    signInCodeHash: v.optional(v.string()),
    signOutCodeHash: v.optional(v.string()),
    slackUserId: v.optional(v.string()),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_session", ["shopSessionId"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_user_status", ["userId", "status"])
    .index("by_session_status", ["shopSessionId", "status"])
    .index("by_sign_in_at", ["signInAt"]),

  attendanceEvents: defineTable({
    title: v.string(),
    location: v.optional(v.string()),
    description: v.optional(v.string()),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    status: attendanceEventStatusValidator,
    code: v.optional(v.string()),
    codeHash: v.optional(v.string()),
    codeUpdatedAt: v.optional(v.number()),
    createdBy: v.id("users"),
    closedBy: v.optional(v.id("users")),
    closedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_starts_at", ["startsAt"])
    .index("by_code_hash", ["codeHash"]),

  eventAttendanceRecords: defineTable({
    eventId: v.id("attendanceEvents"),
    userId: v.id("users"),
    profileId: v.optional(v.id("profiles")),
    source: attendanceSourceValidator,
    codeHash: v.optional(v.string()),
    checkedInAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_event", ["eventId"])
    .index("by_user", ["userId"])
    .index("by_event_user", ["eventId", "userId"])
    .index("by_checked_in_at", ["checkedInAt"]),

  slackAccountLinks: defineTable({
    slackUserId: v.string(),
    slackTeamId: v.optional(v.string()),
    slackUserName: v.optional(v.string()),
    userId: v.id("users"),
    profileId: v.id("profiles"),
    // Set only by an admin (slackAdmin:trustStaffLink). Required for staff to
    // use Sign in with Slack.
    trustedForStaffSignIn: v.optional(v.boolean()),
    trustedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slack_user", ["slackUserId"])
    .index("by_user", ["userId"]),

  // Student-requested time sheet fixes, approved by staff in Slack.
  attendanceCorrections: defineTable({
    userId: v.id("users"),
    profileId: v.id("profiles"),
    kind: correctionKindValidator,
    // fix_sign_out: the auto-closed session being fixed.
    // missed_session: filled in when approved (the new session).
    attendanceSessionId: v.optional(v.id("attendanceSessions")),
    // missed_session: the shop session that day.
    shopSessionId: v.optional(v.id("shopSessions")),
    requestedSignInAt: v.number(),
    requestedSignOutAt: v.number(),
    originalSignOutAt: v.optional(v.number()),
    reason: v.string(),
    status: correctionStatusValidator,
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    slackChannelId: v.optional(v.string()),
    slackMessageTs: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_status", ["userId", "status"])
    .index("by_status", ["status"])
    .index("by_attendance_session", ["attendanceSessionId"]),

  // Days a person says they're coming to shop (weekly check-in in Slack).
  // One row per person per day. See convex/shopComms.ts.
  shopCheckIns: defineTable({
    userId: v.id("users"),
    profileId: v.id("profiles"),
    /** Shop-local date, YYYY-MM-DD. */
    dayKey: v.string(),
    /** Roughly when they'll get there (shop-local minutes after midnight). Missing on older rows. */
    arrivalMinutes: v.optional(v.number()),
    /** They answered "not coming" for this day (so they don't get nagged to plan it). */
    notComing: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_dayKey", ["dayKey"])
    .index("by_userId_and_dayKey", ["userId", "dayKey"]),

  // Which subsystem a person is on this season (used for wrap-up reminders).
  subsystemMembers: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    userId: v.id("users"),
    profileId: v.id("profiles"),
    updatedAt: v.number(),
  })
    .index("by_userId_and_seasonId", ["userId", "seasonId"])
    .index("by_subsystemId", ["subsystemId"]),

  // One nightly wrap-up per subsystem per shop day (more than one is allowed;
  // later ones post as thread replies).
  subsystemWrapups: defineTable({
    seasonId: v.id("seasons"),
    subsystemId: v.id("subsystems"),
    /** Shop-local date of the shop session, YYYY-MM-DD. */
    dayKey: v.string(),
    postedByUserId: v.id("users"),
    postedBySlackUserId: v.string(),
    presentSlackUserIds: v.array(v.string()),
    progress: v.string(),
    nextSteps: v.string(),
    needs: v.optional(v.string()),
    slackChannelId: v.optional(v.string()),
    slackTs: v.optional(v.string()),
    slackPermalink: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_dayKey", ["dayKey"])
    .index("by_subsystemId_and_dayKey", ["subsystemId", "dayKey"]),

  // Settings for shop plans and wrap-up reminders (single row, key "main").
  shopCommsSettings: defineTable({
    key: v.string(),
    channel5199: v.optional(v.string()),
    channel9271: v.optional(v.string()),
    remindersEnabled: v.boolean(),
    /** Shop-local minutes after midnight for the evening wrap-up reminder. */
    reminderMinutes: v.number(),
    checkInPromptEnabled: v.boolean(),
    /** 0 = Sunday. */
    checkInPromptDay: v.number(),
    checkInPromptMinutes: v.number(),
    lastReminderKey: v.optional(v.string()),
    lastPromptKey: v.optional(v.string()),
    /** Last day people can plan on the website (season end). YYYY-MM-DD. */
    planThroughDayKey: v.optional(v.string()),
    /** #shop-today: the "who's coming" picture posts here before shop opens. */
    shopTodayChannel: v.optional(v.string()),
    shopTodayEnabled: v.optional(v.boolean()),
    /** Minutes before the scheduled opening to post. */
    shopTodayLeadMinutes: v.optional(v.number()),
    lastShopTodayKey: v.optional(v.string()),
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),

  // The "who's coming" pictures posted to #shop-today (kept so old ones can be cleaned up).
  shopTodayPosts: defineTable({
    dayKey: v.string(),
    storageId: v.id("_storage"),
    channelId: v.string(),
    slackTs: v.optional(v.string()),
    headcount: v.number(),
    /** What the picture showed last (who's coming / here / late), so live updates only redraw on a change. */
    signature: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_dayKey", ["dayKey"])
    .index("by_createdAt", ["createdAt"]),

  // Which Home tab view (Home, Hours, Shop queue...) each Slack user last picked.
  slackHomeTabs: defineTable({
    slackUserId: v.string(),
    tab: v.string(),
    updatedAt: v.number(),
  }).index("by_slack_user", ["slackUserId"]),

  slackLinkTokens: defineTable({
    tokenHash: v.string(),
    slackUserId: v.string(),
    slackTeamId: v.optional(v.string()),
    slackUserName: v.optional(v.string()),
    expiresAt: v.number(),
    consumedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_token_hash", ["tokenHash"])
    .index("by_slack_user", ["slackUserId"]),
  // ---- Battery tracking (convex/batteries.ts) -------------------------
  batteries: defineTable({
    program: programValidator,
    /** Short label printed on the battery, e.g. "Comp 3" or "Practice 2". */
    name: v.string(),
    nickname: v.optional(v.string()),
    pool: batteryPoolValidator,
    retired: v.boolean(),
    manufacturer: v.optional(v.string()),
    purchasedOn: v.optional(v.string()),
    notes: v.optional(v.string()),
    sortOrder: v.number(),
    /** Full charge/discharge cycles (robot uses + analyzer runs + manual adjustments). */
    cycleCount: v.number(),
    /** Completed robot uses, split out for quick stats. */
    matchCount: v.number(),
    practiceCount: v.number(),
    analyzerCount: v.number(),
    /** Set while the battery is in the robot. */
    openUseId: v.optional(v.id("batteryUses")),
    /** Set when a battery comes off the robot; cleared by a charged Beak reading. */
    needsChargeSince: v.optional(v.number()),
    lastChargePercent: v.optional(v.number()),
    lastResistanceOhms: v.optional(v.number()),
    lastReadingAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_program", ["program"]),

  batteryUses: defineTable({
    batteryId: v.id("batteries"),
    program: programValidator,
    kind: batteryUseKindValidator,
    /** Only for kind = "match". */
    matchLevel: v.optional(batteryMatchLevelValidator),
    matchNumber: v.optional(v.number()),
    eventCode: v.optional(v.string()),
    notes: v.optional(v.string()),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    startChargePercent: v.optional(v.number()),
    startResistanceOhms: v.optional(v.number()),
    endChargePercent: v.optional(v.number()),
    endResistanceOhms: v.optional(v.number()),
    loggedBy: v.string(),
    endedBy: v.optional(v.string()),
    source: batteryLogSourceValidator,
    createdAt: v.number(),
  })
    .index("by_battery_started", ["batteryId", "startedAt"])
    .index("by_program_started", ["program", "startedAt"]),

  batteryAnalyzerRuns: defineTable({
    batteryId: v.id("batteries"),
    program: programValidator,
    ranAt: v.number(),
    capacityAh: v.optional(v.number()),
    resistanceOhms: v.optional(v.number()),
    dischargeAmps: v.optional(v.number()),
    notes: v.optional(v.string()),
    fileStorageId: v.optional(v.id("_storage")),
    fileName: v.optional(v.string()),
    countsAsCycle: v.boolean(),
    loggedBy: v.string(),
    source: batteryLogSourceValidator,
    createdAt: v.number(),
  }).index("by_battery_ran", ["batteryId", "ranAt"]),

  /** Every Beak (or analyzer) reading, for the IR and charge history. */
  batteryReadings: defineTable({
    batteryId: v.id("batteries"),
    context: batteryReadingContextValidator,
    takenAt: v.number(),
    chargePercent: v.optional(v.number()),
    resistanceOhms: v.optional(v.number()),
    useId: v.optional(v.id("batteryUses")),
    loggedBy: v.string(),
  }).index("by_battery_taken", ["batteryId", "takenAt"]),

  batteryAdjustments: defineTable({
    batteryId: v.id("batteries"),
    cycleDelta: v.number(),
    reason: v.string(),
    loggedBy: v.string(),
    source: batteryLogSourceValidator,
    createdAt: v.number(),
  }).index("by_battery", ["batteryId"]),

  // ---- Learning: skills-based training (convex/learning.ts) ------------
  learningPaths: defineTable({
    slug: v.string(),
    title: v.string(),
    summary: v.string(),
    color: learningPathColorValidator,
    order: v.number(),
    isPublished: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_order", ["order"]),

  learningSkills: defineTable({
    pathId: v.id("learningPaths"),
    /** Stable key for starter content, so re-seeding never duplicates a skill. */
    seedKey: v.optional(v.string()),
    stage: v.string(),
    title: v.string(),
    successCriteria: v.string(),
    practice: v.optional(v.string()),
    checkType: learningCheckTypeValidator,
    estimatedMinutes: v.number(),
    resources: v.array(learningResourceValidator),
    quiz: v.optional(v.array(learningQuizQuestionValidator)),
    passPercent: v.optional(v.number()),
    order: v.number(),
    isPublished: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_path_order", ["pathId", "order"])
    .index("by_seed_key", ["seedKey"]),

  learningProgress: defineTable({
    userId: v.id("users"),
    skillId: v.id("learningSkills"),
    pathId: v.id("learningPaths"),
    status: learningProgressStatusValidator,
    completedAt: v.optional(v.number()),
    quizBestPercent: v.optional(v.number()),
    quizAttempts: v.optional(v.number()),
    evidenceNote: v.optional(v.string()),
    evidenceUrl: v.optional(v.string()),
    requestedAt: v.optional(v.number()),
    reviewedBy: v.optional(v.id("users")),
    reviewedAt: v.optional(v.number()),
    mentorNote: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_skill", ["userId", "skillId"])
    .index("by_skill", ["skillId"])
    .index("by_path", ["pathId"])
    .index("by_status", ["status"]),

  learnerSettings: defineTable({
    userId: v.id("users"),
    focusPathId: v.optional(v.id("learningPaths")),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  // ---- Interview scheduling (convex/interviews.ts) ---------------------
  interviewRounds: defineTable({
    /** URL-safe id, e.g. "5199-2026". */
    slug: v.string(),
    program: programValidator,
    title: v.string(),
    /** ISO dates (YYYY-MM-DD) students could pick on the availability form. */
    dates: v.array(v.string()),
    /** Shown on the public schedule, e.g. "Room 1101, after school". */
    location: v.optional(v.string()),
    publicMessage: v.optional(v.string()),
    publicNameStyle: v.union(v.literal("full"), v.literal("initial")),
    /** Interviewer names per day and panel. */
    panels: v.array(
      v.object({ date: v.string(), room: v.string(), interviewers: v.string() }),
    ),
    /** Snapshot students see. Mentors keep editing the draft until they publish again. */
    published: v.optional(
      v.object({
        at: v.number(),
        by: v.string(),
        location: v.optional(v.string()),
        message: v.optional(v.string()),
        slots: v.array(
          v.object({
            date: v.string(),
            startMinutes: v.number(),
            durationMinutes: v.number(),
            room: v.string(),
            name: v.string(),
            note: v.optional(v.string()),
          }),
        ),
      }),
    ),
    lastEditedBy: v.optional(v.string()),
    lastEditedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index("by_slug", ["slug"]),

  interviewCandidates: defineTable({
    roundId: v.id("interviewRounds"),
    name: v.string(),
    email: v.optional(v.string()),
    /** ISO dates from the round's date list. */
    availableDates: v.array(v.string()),
    /** Anything on the form that wasn't one of the listed dates. */
    availabilityNote: v.optional(v.string()),
    mentorNote: v.optional(v.string()),
    withdrawn: v.boolean(),
    source: v.union(v.literal("form"), v.literal("manual")),
    submittedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_round", ["roundId"])
    .index("by_round_email", ["roundId", "email"]),

  interviewSlots: defineTable({
    roundId: v.id("interviewRounds"),
    date: v.string(),
    startMinutes: v.number(),
    durationMinutes: v.number(),
    room: v.string(),
    candidateId: v.optional(v.id("interviewCandidates")),
    note: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_round", ["roundId"])
    .index("by_round_date", ["roundId", "date"])
    .index("by_candidate", ["candidateId"]),

  // ---- Pit display cache (convex/pit.ts) ------------------------------
  // One row per team + event. The display reads it live; a refresh is
  // scheduled when a display asks and the row is older than a few seconds.
  pitSnapshots: defineTable({
    cacheKey: v.string(),
    teamNumber: v.string(),
    eventKey: v.optional(v.string()),
    /** The PitSnapshot from convex/lib/pitDomain.ts. */
    snapshot: v.optional(v.any()),
    fetchedAt: v.optional(v.number()),
    refreshingSince: v.optional(v.number()),
    lastRequestedAt: v.number(),
  }).index("by_cache_key", ["cacheKey"]),
});
