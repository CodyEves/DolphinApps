import type {
  LearningCheckType,
  LearningPathColor,
  LearningQuizQuestion,
  LearningResource,
} from "./learningDomain";
import { KICKOFF_2013_PATH, KICKOFF_2013_QUIZ, KICKOFF_2013_SKILL_KEY } from "./kickoff2013";

/**
 * Starter content for the Learning app, matching the 2026 pre-season
 * learning objectives doc and updated for the 2027 season (Systemcore,
 * the 18-motor limit, the refreshed Impact Award). Loaded from
 * Learning > Manage; every skill has a stable seedKey, so loading again only
 * adds what is missing and "Update starter skills" refreshes the text.
 *
 * Resources point at material other teams already maintain (Spectrum 3847,
 * 581, FRCDesign.org, LYNK, WPILib, CTRE, FIRST). Nothing here re-creates
 * their lessons.
 */

export type SeedSkill = {
  key: string;
  stage: string;
  title: string;
  successCriteria: string;
  practice?: string;
  checkType: LearningCheckType;
  estimatedMinutes: number;
  resources: LearningResource[];
  quiz?: LearningQuizQuestion[];
};

export type SeedPath = {
  slug: string;
  title: string;
  summary: string;
  color: LearningPathColor;
  skills: SeedSkill[];
};

// ---- Shared resources --------------------------------------------------

const lynkStrategy: LearningResource = {
  title: "LYNK: Strategy",
  url: "https://docs.lynkrobotics.org/strategy/index.html",
  kind: "reading",
  source: "LYNK",
};
const lynkDesign: LearningResource = {
  title: "LYNK: Design",
  url: "https://docs.lynkrobotics.org/design/index.html",
  kind: "reading",
  source: "LYNK",
};
const lynkBuild: LearningResource = {
  title: "LYNK: Build",
  url: "https://docs.lynkrobotics.org/build/index.html",
  kind: "reading",
  source: "LYNK",
};
const lynkElectrical: LearningResource = {
  title: "LYNK: Electrical",
  url: "https://docs.lynkrobotics.org/electrical/index.html",
  kind: "reading",
  source: "LYNK",
};
const lynkBusiness: LearningResource = {
  title: "LYNK: Business",
  url: "https://docs.lynkrobotics.org/business/index.html",
  kind: "reading",
  source: "LYNK",
};
const spectrumTraining: LearningResource = {
  title: "Spectrum 3847 training library",
  url: "https://spectrum3847.org/resources/training/",
  kind: "course",
  source: "Spectrum 3847",
};
const spectrumMotors: LearningResource = {
  title: "Motors and Power",
  url: "https://spectrum3847.org/training/motors/",
  kind: "interactive",
  source: "Spectrum 3847",
  minutes: 30,
};
const spectrumControlSystems: LearningResource = {
  title: "Control Systems",
  url: "https://spectrum3847.org/training/control-systems/",
  kind: "interactive",
  source: "Spectrum 3847",
  minutes: 32,
};
const spectrumCtreModes: LearningResource = {
  title: "CTRE Control Modes",
  url: "https://spectrum3847.org/training/ctre-control-modes/",
  kind: "interactive",
  source: "Spectrum 3847",
  minutes: 38,
};
const spectrumSwerve: LearningResource = {
  title: "Swerve Drive",
  url: "https://spectrum3847.org/training/swerve/",
  kind: "interactive",
  source: "Spectrum 3847",
  minutes: 29,
};
const spectrumTelemetry: LearningResource = {
  title: "Telemetry, Logs and Replay",
  url: "https://spectrum3847.org/training/telemetry/",
  kind: "interactive",
  source: "Spectrum 3847",
  minutes: 47,
};
const team581Resources: LearningResource = {
  title: "581 resource library",
  url: "https://www.team581.com/resources",
  kind: "course",
  source: "Team 581",
};
const team581Assembly: LearningResource = {
  title: "Assembly training and standards (incl. swerve and bumpers)",
  url: "https://docs.google.com/presentation/d/11T_Gu-lvBKlufIS6oEmsNn4FPV90z_XsuckCF6ZMMn4/edit?usp=sharing",
  kind: "reading",
  source: "Team 581",
};
const team581ShopBasics: LearningResource = {
  title: "Basic shop training",
  url: "https://docs.google.com/presentation/d/1P1q3GXMDvyvYrw9K-NjDRcTY3J7L3MSn5L9uELFj4S4/edit?usp=sharing",
  kind: "reading",
  source: "Team 581",
};
const team581StrategicDesign: LearningResource = {
  title: "Basics of Strategic Design (Dec 2025)",
  url: "https://docs.google.com/presentation/d/1SX4u0gr0wuIZDZ4cdJJi1YRfPuoKRMkiZSju14nSZNQ/edit?usp=sharing",
  kind: "reading",
  source: "Team 581",
};
const team581Scouting: LearningResource = {
  title: "2025 Scouting whitepaper",
  url: "https://docs.google.com/document/u/0/d/1tca370aShN5FbVKH-V_MTsAkVPm1Q93MutfLUQA1C3E/edit",
  kind: "reading",
  source: "Team 581",
};
const team581Router: LearningResource = {
  title: "Router training: fully finishing parts",
  url: "https://docs.google.com/presentation/d/1Ipo0LVOiBDL82X5aqrIgfGdsIR8xCJfnxnl8Be242lk/edit",
  kind: "reading",
  source: "Team 581",
};
const team581Cam: LearningResource = {
  title: "CAM manual",
  url: "https://docs.google.com/presentation/d/1On1zDlla2akZmgPFCNHvL928jUBZDztLM13wzUVrJMw/edit",
  kind: "reading",
  source: "Team 581",
};
const rulePreview2027Part1: LearningResource = {
  title: "2027 Event & Robot Rule Preview, Part 1",
  url: "https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-1",
  kind: "reading",
  source: "FIRST",
};
const rulePreview2027Part2: LearningResource = {
  title: "2027 Event & Robot Rule Preview, Part 2",
  url: "https://www.firstinspires.org/community-blog/2026-event-robot-rule-preview-for-2027-season-part-2",
  kind: "reading",
  source: "FIRST",
};
const systemcoreIntro: LearningResource = {
  title: "Systemcore introduction",
  url: "https://docs.wpilib.org/en/latest/docs/software/systemcore-info/systemcore-introduction.html",
  kind: "reading",
  source: "WPILib",
};
const newFor2027: LearningResource = {
  title: "New for 2027 (WPILib changelog)",
  url: "https://docs.wpilib.org/en/latest/docs/yearly-overview/yearly-changelog.html",
  kind: "reading",
  source: "WPILib",
};
const impactRefresh: LearningResource = {
  title: "FIRST Impact Award refresh (what changed)",
  url: "https://www.firstinspires.org/community-blog/2026-first-impact-award-refresh",
  kind: "reading",
  source: "FIRST",
};
const impactJudging: LearningResource = {
  title: "Impact Award judging guidelines",
  url: "https://www.firstinspires.org/hubfs/web/program/frc/awards/fia-judging-guidelines.pdf",
  kind: "reading",
  source: "FIRST",
};
const impactWinners: LearningResource = {
  title: "Past Impact Award winners",
  url: "https://www.firstinspires.org/resources/library/frc/fia-winners",
  kind: "reading",
  source: "FIRST",
};
const firstGuidedExperience: LearningResource = {
  title: "FRC Guided Experience (official FIRST course)",
  url: "https://training.firstinspires.org/learning-paths/frc-guided-experience-pre-season",
  kind: "course",
  source: "FIRST",
};
const recalc: LearningResource = {
  title: "ReCalc mechanism calculators",
  url: "https://www.reca.lc/",
  kind: "tool",
  source: "ReCalc",
};
const frcDesign: LearningResource = {
  title: "FRCDesign.org learning course",
  url: "https://www.frcdesign.org/learning-course/",
  kind: "course",
  source: "FRCDesign.org",
};
const statbotics: LearningResource = {
  title: "Statbotics",
  url: "https://www.statbotics.io/",
  kind: "tool",
  source: "Statbotics",
};
const blueAlliance: LearningResource = {
  title: "The Blue Alliance (match video and results)",
  url: "https://www.thebluealliance.com/",
  kind: "tool",
  source: "The Blue Alliance",
};
const statusLights: LearningResource = {
  title: "Status Light Quick Reference (roboRIO era; PDH and Talon codes still apply)",
  url: "https://docs.wpilib.org/en/latest/docs/hardware/hardware-basics/status-lights-ref.html",
  kind: "reading",
  source: "WPILib",
};
const talonFxReference: LearningResource = {
  title: "Talon FX hardware reference",
  url: "https://v6.docs.ctr-electronics.com/en/stable/docs/hardware-reference/talonfx/",
  kind: "reading",
  source: "CTRE",
};
const tunerX: LearningResource = {
  title: "Phoenix Tuner X documentation",
  url: "https://v6.docs.ctr-electronics.com/en/stable/docs/tuner/index.html",
  kind: "reading",
  source: "CTRE",
};
const wiringBestPractices: LearningResource = {
  title: "Wiring best practices",
  url: "https://docs.wpilib.org/en/latest/docs/hardware/hardware-basics/wiring-best-practices.html",
  kind: "reading",
  source: "WPILib",
};
const impactResources: LearningResource = {
  title: "FIRST Impact Award resources",
  url: "https://www.firstinspires.org/resource-library/FRC/first-impact-award-resources",
  kind: "reading",
  source: "FIRST",
};

/** In-app interactive lesson (opens inside DolphinApps). */
const motorRatioLesson: LearningResource = {
  title: "Interactive lesson: Pick a motor and gear ratio",
  url: "/training/labs/motor-ratio",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 30,
};

const readLightsLesson: LearningResource = {
  title: "Interactive lesson: Read the lights",
  url: "/training/labs/read-the-lights",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 30,
};

const prototypingLesson: LearningResource = {
  title: "Interactive lesson: Prototype like a scientist",
  url: "/training/labs/prototyping",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 35,
};

const fastenersLesson: LearningResource = {
  title: "Interactive lesson: Nuts, bolts and retention",
  url: "/training/labs/fasteners",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 27,
};

const powerPathLesson: LearningResource = {
  title: "Interactive lesson: From battery to motor",
  url: "/training/labs/power-path",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 29,
};

const shopSafetyLesson: LearningResource = {
  title: "Interactive lesson: Shop safety walk",
  url: "/training/labs/shop-safety",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 25,
};

const gameBreakdownLesson: LearningResource = {
  title: "Interactive lesson: Break down a game",
  url: "/training/labs/game-breakdown",
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 30,
};

const kickoff2013Page: LearningResource = {
  title: "Interactive lesson: Mock kickoff, ULTIMATE ASCENT (2013)",
  url: KICKOFF_2013_PATH,
  kind: "interactive",
  source: "Robot Dolphins",
  minutes: 45,
};

/** A page in the team SOP book (opens inside DolphinApps). */
function sop(id: string, dept: string, title: string): LearningResource {
  return { title: `SOP ${id}: ${title}`, url: `/SOP/${dept}/${id}`, kind: "reading", source: "Robot Dolphins SOP" };
}

const sopKickoff = sop("BUILD-001", "build-season", "Kickoff and Game Analysis");
const sopAssembly = sop("BUILD-007", "build-season", "Assembly Standards");
const sopSwerve = sop("BUILD-008", "build-season", "Swerve Module Service and Calibration");
const sopTriage = sop("BUILD-009", "build-season", "Robot Inspection, Maintenance and Triage");
const sopPrototyping = sop("BUILD-010", "build-season", "Prototyping");
const sopScouting = sop("COMP-004", "competition", "Scouting, Strategy Meetings and Pick Lists");
const sopOnshape = sop("DES-001", "design", "Onshape Organization and CAD Standards");
const sopBumpers = sop("DES-002", "design", "Bumper Build");
const sopDesignReview = sop("DES-003", "design", "Design Process and Design Reviews");
const sopBatteries = sop("ELEC-001", "electrical-software", "Battery Management");
const sopCanDocs = sop("ELEC-002", "electrical-software", "Wiring Diagrams and CAN Documentation");
const sopWiring = sop("ELEC-003", "electrical-software", "Wiring Standards, Crimping and Robot Network");
const sopPneumatics = sop("ELEC-004", "electrical-software", "Pneumatics");
const sopLogs = sop("PROG-002", "electrical-software", "Log Pull and Post-Event Analysis");
const sopBringUp = sop("PROG-005", "electrical-software", "Mechanism Bring-Up and Tuning");
const sopRouter = sop("MACH-003", "machines", "Omio CNC Router");
const sopHandTools = sop("MACH-008", "machines", "Hand Tools and Benchtop Machines");
const sopMfgRequest = sop("MACH-010", "machines", "Manufacturing Request Workflow");
const sopCamReview = sop("MACH-011", "machines", "CAM Review and Sign-Off");
const sopSafetyInfractions = sop("SAFE-001", "shop-safety", "Safety Infraction Process");
const sopCertification = sop("SAFE-002", "shop-safety", "Tool and Machine Certification");
const sopShopSafety = sop("SAFE-003", "shop-safety", "General Shop Safety and Injury Response");
const sopCleanup = sop("SHOP-001", "shop-safety", "End-of-Night Cleanup and Shop Close");
const sopSponsors = sop("BUS-001", "business", "Sponsorship and Grant Pipeline");
const sopImpact = sop("BUS-006", "business", "Impact Award Submission");
const sopAwards = sop("BUS-007", "business", "Awards and Judge Interviews");
const sopMedia = sop("MEDIA-001", "media-outreach", "Capturing and Publishing Media");
const sopBrand = sop("MEDIA-003", "media-outreach", "Brand Standards");
const sopOutreach = sop("OUT-001", "media-outreach", "Outreach Event Lifecycle");

function youtube(query: string): LearningResource {
  return {
    title: `Find videos: ${query}`,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
    kind: "video",
    source: "YouTube",
  };
}

// ---- Paths -----------------------------------------------------------

const mechanical: SeedPath = {
  slug: "mechanical-design",
  title: "Mechanical & Design",
  summary:
    "Take a game from manual to working prototype: analyze it, pick a strategy, sketch on paper, test the unknowns, and build fast.",
  color: "blue",
  skills: [
    {
      key: "mech-game-summary",
      stage: "Game analysis",
      title: "I can break a game manual into scoring, match timeline, and key rules",
      successCriteria:
        "A one-page summary with every scoring action and its point value, done in under 2 hours.",
      practice:
        "Pick a past game none of you built for. Read the manual and write the one-page summary without looking at anyone else's.",
      checkType: "self",
      estimatedMinutes: 120,
      resources: [gameBreakdownLesson, sopKickoff, kickoff2013Page, lynkStrategy, blueAlliance, youtube("FRC game reveal animation")],
    },
    {
      key: KICKOFF_2013_SKILL_KEY,
      stage: "Game analysis",
      title: "I can answer rules questions about our mock kickoff game (2013 ULTIMATE ASCENT)",
      successCriteria: "80% or better on the ULTIMATE ASCENT rules quiz, with each answer backed by a rule number.",
      practice:
        "Read the cheat sheet tabs, look up three rules in the real manual, then take the quiz. You can take it signed out; sign in at the end to save your score.",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [kickoff2013Page],
      quiz: KICKOFF_2013_QUIZ.map(({ prompt, options, correctIndex, explanation }) => ({ prompt, options, correctIndex, explanation })),
    },
    {
      key: "mech-score-estimate",
      stage: "Game analysis",
      title: "I can estimate what a strong robot scores per match",
      successCriteria:
        "A points-per-match estimate for auto, teleop, and endgame, with the assumptions written down.",
      practice:
        "Estimate cycle time for one scoring action, then multiply out for a full teleop period. Compare your number to real results on Statbotics.",
      checkType: "self",
      estimatedMinutes: 45,
      resources: [gameBreakdownLesson, statbotics, blueAlliance],
    },
    {
      key: "mech-design-rules",
      stage: "Game analysis",
      title: "I can find the rules that limit robot design",
      successCriteria:
        "A list of size, height, extension, and interaction rules with their rule numbers.",
      practice: "Go through the robot rules section and list every rule that would change what you build.",
      checkType: "self",
      estimatedMinutes: 45,
      resources: [sopKickoff, kickoff2013Page, rulePreview2027Part1, rulePreview2027Part2, lynkStrategy],
    },
    {
      key: "mech-meta-archetypes",
      stage: "Game analysis",
      title: "I can predict how a game will play from Week 1 to Einstein",
      successCriteria: "For one past game: what wins at week 1, week 6, district championship, championship and Einstein, the archetypes and likely meta, and which archetype fits our team (kickoff Gate 5).",
      practice:
        "Pick a past game. Watch a Week 1 final and an Einstein final on The Blue Alliance. Write what changed between them, name 3 robot archetypes, and say which one our team could build well in six weeks.",
      checkType: "self",
      estimatedMinutes: 60,
      resources: [sopKickoff, team581StrategicDesign, blueAlliance, statbotics, youtube("FRC Einstein finals")],
    },
    {
      key: "mech-rank-actions",
      stage: "Strategy",
      title: "I can rank robot actions by value and difficulty",
      successCriteria:
        "A ranked list the group agrees on, with points per second for each action.",
      practice: "For each scoring action, divide points by the seconds it takes. Rank them, then argue about the top three.",
      checkType: "quiz",
      estimatedMinutes: 40,
      resources: [gameBreakdownLesson, sopKickoff, team581StrategicDesign, lynkStrategy, youtube("Effective FIRST Strategies Karthik")],
      quiz: [
        {
          prompt:
            "Action A scores 6 points and takes 12 seconds. Action B scores 2 points and takes 3 seconds. Which earns more points per second?",
          options: ["Action A", "Action B", "They are the same"],
          correctIndex: 1,
          explanation: "A earns 0.5 points per second. B earns about 0.67 points per second.",
        },
        {
          prompt: "When ranking actions, why look at difficulty as well as points?",
          options: [
            "Difficult actions are always worth more",
            "An action the team can't build reliably in time scores nothing",
            "Judges award points for difficulty",
          ],
          correctIndex: 1,
          explanation: "A mechanism that never works in matches is worth zero, however many points it could score.",
        },
        {
          prompt: "What should drive robot design?",
          options: ["The strategy", "The coolest mechanism idea", "Whatever won last year"],
          correctIndex: 0,
          explanation: "Strategy decides what the robot must do. Design follows from that.",
        },
      ],
    },
    {
      key: "mech-requirements",
      stage: "Strategy",
      title: "I can turn a strategy into a Will Do list and requirements",
      successCriteria: "A Will Do list, a Might Do list (needs testing first), and subsystem requirements such as \"scores 3 game pieces in auto,\" never a mechanism name.",
      practice: "For a past game, write the Will Do and Might Do lists, then 5 requirements for one subsystem: what it does, how fast, its envelope and weight budget. If one names a mechanism, rewrite it as what the robot must do.",
      checkType: "mentor",
      estimatedMinutes: 40,
      resources: [gameBreakdownLesson, sopKickoff, sopDesignReview, team581StrategicDesign, lynkStrategy],
    },
    {
      key: "mech-scouting",
      stage: "Strategy",
      title: "I can scout a match and say what the data means",
      successCriteria: "Scout recorded matches with the team's scouting app until your totals match the official results, using the standard comment choices, then make one claim the data supports and one it doesn't.",
      practice: "Scout three recorded matches of one robot. Compare your totals with The Blue Alliance or FRC Events, fix any gaps, then write one sentence a drive coach could use.",
      checkType: "self",
      estimatedMinutes: 60,
      resources: [sopScouting, team581Scouting, statbotics, blueAlliance],
    },
    {
      key: "mech-brainstorm",
      stage: "Sketching",
      title: "I can brainstorm many ideas before picking one",
      successCriteria:
        "At least 10 rough sketches for one function in 15 minutes, with no judging during the brainstorm.",
      practice: "Set a 15-minute timer. Sketch 10 different ways to pick up the game piece. Quantity over quality.",
      checkType: "self",
      estimatedMinutes: 20,
      resources: [lynkDesign, youtube("FRC intake design ideas")],
    },
    {
      key: "mech-buildable-sketch",
      stage: "Sketching",
      title: "I can draw a mechanism clearly enough for someone else to build",
      successCriteria:
        "A sketch with a side view, key dimensions, motor location, and range of motion.",
      practice: "Take your best brainstorm idea and redraw it with a side view, dimensions, and where the motor goes. Hand it to a teammate and ask them to explain it back.",
      checkType: "mentor",
      estimatedMinutes: 45,
      resources: [sopDesignReview, lynkDesign, spectrumTraining],
    },
    {
      key: "mech-decision-matrix",
      stage: "Sketching",
      title: "I can compare ideas with a decision matrix",
      successCriteria:
        "A weighted matrix with criteria from the requirements, and a choice the group can defend.",
      practice: "Score your top 3 ideas on 4 weighted criteria taken from your requirements.",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [lynkDesign, youtube("weighted decision matrix engineering")],
      quiz: [
        {
          prompt: "Where should the criteria in a decision matrix come from?",
          options: ["The robot requirements", "Whatever is easiest to score", "The mentor's favorite idea"],
          correctIndex: 0,
          explanation: "Criteria should measure how well each idea meets the requirements.",
        },
        {
          prompt:
            "Reliability has weight 3 and cost has weight 1. Idea X scores 4 on reliability and 2 on cost. What is its weighted total?",
          options: ["6", "8", "14"],
          correctIndex: 2,
          explanation: "4 × 3 + 2 × 1 = 14.",
        },
        {
          prompt: "Two ideas tie in the matrix. What is the best next step?",
          options: ["Flip a coin", "Prototype to test the unknown that separates them", "Pick the one that looks cooler"],
          correctIndex: 1,
          explanation: "A tie usually means you are missing information. A prototype can get it.",
        },
      ],
    },
    {
      key: "mech-prototype-question",
      stage: "Prototyping",
      title: "I can name the unknown a prototype must answer",
      successCriteria: "One question per prototype, written on the prototype card with a numeric pass mark, such as \"8 of 10 pickups at 3 ft/s.\"",
      practice: "For your chosen design, list everything you don't know yet and circle the one that could sink it. Check whether our past robots, other teams' build blogs or vendor designs already answer it.",
      checkType: "quiz",
      estimatedMinutes: 20,
      resources: [prototypingLesson, sopPrototyping, spectrumTraining, lynkDesign],
      quiz: [
        {
          prompt: "Which is the best question for a prototype to answer?",
          options: [
            "Can we build an intake?",
            "How much compression on the wheels grips the game piece without stalling the motor?",
            "Will the robot be good?",
          ],
          correctIndex: 1,
          explanation: "A good prototype question is specific and can be measured.",
        },
        {
          prompt: "Why build a prototype at all?",
          options: [
            "To learn something you can't figure out on paper",
            "To have something to show visitors",
            "Because every subteam should build something",
          ],
          correctIndex: 0,
          explanation: "A prototype is an experiment. If you already know the answer, don't build it.",
        },
        { prompt: "Which pass mark belongs on a prototype card?", options: ["8 of 10 pickups at 3 ft/s", "It picks up the game piece well", "The mentor likes it"], correctIndex: 0, explanation: "Our prototyping SOP asks for a pass mark with a number, so everyone agrees on what success means." },
      ],
    },
    {
      key: "mech-test-card",
      stage: "Prototyping",
      title: "I can plan a prototype as an experiment",
      successCriteria: "A filled-in prototype card (question, numeric pass mark, setup, results, photos or video, decision), approved by a Lead before any material is cut.",
      practice: "Fill in a prototype card before cutting anything: question, pass mark, the variable you will make adjustable, setup dimensions, results table and decision. Get a Lead to approve it.",
      checkType: "mentor",
      estimatedMinutes: 25,
      resources: [prototypingLesson, sopPrototyping, spectrumTraining],
    },
    {
      key: "mech-run-trials",
      stage: "Prototyping",
      title: "I can run trials and record results honestly",
      successCriteria: "At least 10 trials per setting with real game pieces, including the bad cases (off-center, damaged pieces, a hit), every result in the table and the test on video.",
      practice: "Run your prototype at 3 settings, 10 trials each, with real game pieces. Include off-center and damaged pieces. Video from the side and the front, in slow motion if you can, and record every result.",
      checkType: "quiz",
      estimatedMinutes: 60,
      resources: [prototypingLesson, sopPrototyping, youtube("FRC prototype testing")],
      quiz: [
        { prompt: "Our prototyping SOP asks for at least how many trials before you trust a pattern?", options: ["10", "3", "1"], correctIndex: 0, explanation: "At least 10, including the bad cases. One or a few good results can be luck." },
        { prompt: "You're testing wheel compression. What should stay the same between trials?", options: ["Everything except the compression", "Nothing, change as much as possible", "Only the motor"], correctIndex: 0, explanation: "Change one variable at a time so you know what caused the difference." },
        { prompt: "A trial fails in a strange way. What do you do with that result?", options: ["Record it and note what happened", "Leave it out", "Redo it until it works"], correctIndex: 0, explanation: "Failures are data. They often show the problem you need to solve." },
        { prompt: "Which trials belong in the test?", options: ["Off-center and damaged pieces too, not just perfect feeds", "Only the perfect feeds", "Only the trials that work"], correctIndex: 0, explanation: "Matches are messy. The SOP asks you to include the bad cases." },
        { prompt: "How should prototype tests be filmed?", options: ["From the side and the front, in slow motion if possible", "Only from the front", "Filming isn't needed"], correctIndex: 0, explanation: "Slow-motion video from two angles shows flex and slip you can't see live." },
      ],
    },
    {
      key: "mech-conclusion",
      stage: "Prototyping",
      title: "I can draw a conclusion and decide what to test next",
      successCriteria: "A 3–5 sentence summary posted in the channel, a decision made with the CAD Lead (keep, change and retest, or kill), and the learned numbers added to CAD.",
      practice: "Write 3–5 sentences: what the data shows, how sure you are, and the decision. Post it, file the prototype card, and put the numbers you learned into CAD.",
      checkType: "mentor",
      estimatedMinutes: 20,
      resources: [prototypingLesson, sopPrototyping, sopDesignReview, lynkDesign],
    },
    {
      key: "mech-fast-rig",
      stage: "Fast build",
      title: "I can build a test rig quickly from scrap and COTS parts",
      successCriteria: "A working rig in one session from prototyping stock: accurate where it matters for the question, adjustable for the variable you test, real motors when speed matters.",
      practice: "Build the simplest rig that answers your prototype question in one class session. Make the tested variable adjustable (slots, standoffs, swappable wheels).",
      checkType: "mentor",
      estimatedMinutes: 90,
      resources: [sopPrototyping, lynkBuild, spectrumTraining, youtube("FRC prototyping wood polycarbonate")],
    },
    {
      key: "mech-tool-signoff",
      stage: "Fast build",
      title: "I can get signed off on the machines my work needs",
      successCriteria: "Gate 2 operator sign-off on each machine you use: read its SOP, pass its safety test in Tools, and finish the supervised runs.",
      practice: "Finish the Shop Safety path first. Then check Tools for the machines your prototype needs, read each machine's SOP, and book supervised runs with a Lead or mentor.",
      checkType: "mentor",
      estimatedMinutes: 60,
      resources: [sopCertification, sopHandTools, team581ShopBasics, lynkBuild],
    },
    {
      key: "mech-assembly-standards",
      stage: "Build quality",
      title: "I can assemble parts to team standards",
      successCriteria: "A mentor checks one assembly against BUILD-007: #10-32 standard bolts, every bolt retained (nyloc, threadlocker or rivet nut), washers and crush blocks where needed, rivets sized to the grip, bearings pressed on the outer race, shafts retained.",
      practice: "Read BUILD-007, then assemble a bearing block, a tube joint with a crush block, a riveted gusset, and a retained hex shaft. Ask a mentor to try to find a problem.",
      checkType: "mentor",
      estimatedMinutes: 60,
      resources: [fastenersLesson, sopAssembly, sopHandTools, team581Assembly, lynkBuild],
    },
    {
      key: "mech-swerve-service",
      stage: "Build quality",
      title: "I can inspect and service a swerve module",
      successCriteria: "Swap tread and a wheel following BUILD-008 (dated tread, threadlocker, bevel gear and shim kept together, greased), then a programmer recalibrates and the service is logged.",
      practice: "With the robot disabled and on the cart, do a tread swap and a wheel swap on one module with a bin for its parts. Then get a programmer to recalibrate offsets and wheel radius, and log the service.",
      checkType: "mentor",
      estimatedMinutes: 60,
      resources: [sopSwerve, team581Assembly, spectrumSwerve, youtube("swerve module maintenance FRC")],
    },
    {
      key: "mech-bumpers",
      stage: "Build quality",
      title: "I can build bumpers that pass inspection",
      successCriteria: "A bumper section built to this season's manual and FIRST's Bumper Guide, with 1/4-20 T-nuts, that passes the DES-002 inspection check.",
      practice: "List every bumper rule from the current manual with its number, then build one bumper corner with 1/4-20 T-nuts. Check it against DES-002 before a mentor does.",
      checkType: "mentor",
      estimatedMinutes: 90,
      resources: [sopBumpers, team581Assembly, spectrumTraining],
    },
    {
      key: "mech-pit-check",
      stage: "Build quality",
      title: "I can run a between-match robot check",
      successCriteria: "Run the BUILD-009 mechanical and electrical checklists with a partner (one checks, one records), and know the triage order when time is short.",
      practice: "With the robot disabled and the battery out, run BUILD-009 on the practice robot with a partner. Then have a teammate loosen one thing and see if you catch it.",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [sopTriage, team581Resources, spectrumTraining],
      quiz: [
        { prompt: "You have 6 minutes before the next match. What do you check first?", options: ["Anything that could disable the robot: battery, main breaker, loose power or CAN, bumpers", "Paint and cable ties that look messy", "Software tuning"], correctIndex: 0, explanation: "A robot that can't move scores nothing. Check what can end the match before anything cosmetic." },
        { prompt: "What do you do before inspecting the robot?", options: ["Disable it, unplug the battery, vent pneumatics and support raised mechanisms", "Nothing, inspect it while it's on", "Only turn off the Driver Station"], correctIndex: 0, explanation: "BUILD-009 starts every inspection with the robot safe to touch." },
        { prompt: "Something broke and the robot queues in 10 minutes. What is your first step?", options: ["Tell the Pit Lead and the mechanism's lead, and ask what changed", "Start taking it apart alone", "Tell no one and hope it holds"], correctIndex: 0, explanation: "Don't fix it alone. The leads decide the fix, and the Drive Coach needs to know if it won't be done." },
        { prompt: "You find a bolt that backed out. What else do you do?", options: ["Fix it and check the matching bolts on the same mechanism", "Just tighten it", "Leave it until the end of the day"], correctIndex: 0, explanation: "If one bolt backed out, the same vibration is working on its neighbors." },
        { prompt: "Why write every fix in the pit log?", options: ["So the team spots repeat failures and makes a permanent fix", "Judges require a log", "It isn't useful"], correctIndex: 0, explanation: "Every triage fix needs a permanent repair before the next event." },
      ],
    },
    {
      key: "mech-ratios",
      stage: "Design",
      title: "I can pick a gear or belt ratio for a target speed or force",
      successCriteria: "A ratio with the math shown, checked against a motor's speed and torque.",
      practice:
        "Work through the interactive lesson, then pick a ratio for an arm or elevator from one of your prototypes and check it in ReCalc.",
      checkType: "quiz",
      estimatedMinutes: 45,
      resources: [motorRatioLesson, recalc, spectrumMotors, frcDesign],
      quiz: [
        {
          prompt: "A 4:1 reduction (4 motor turns for 1 output turn) does what to output speed and torque?",
          options: ["Speed ÷ 4, torque × 4", "Speed × 4, torque ÷ 4", "Both stay the same"],
          correctIndex: 0,
          explanation: "A reduction trades speed for torque. Ignoring losses, speed drops by 4 and torque rises by 4.",
        },
        {
          prompt: "A motor spins at 6,000 RPM with no load. Through a 10:1 reduction, what is the output free speed?",
          options: ["60 RPM", "600 RPM", "60,000 RPM"],
          correctIndex: 1,
          explanation: "6,000 ÷ 10 = 600 RPM.",
        },
        {
          prompt: "An arm holds still at horizontal. If you double the gear reduction, the current each motor draws to hold it…",
          options: ["Roughly halves", "Doubles", "Stays the same"],
          correctIndex: 0,
          explanation: "Twice the reduction means each motor needs half the torque, and current follows torque.",
        },
        {
          prompt: "Your elevator gets slower when you raise the ratio from 8:1 to 20:1. Why?",
          options: [
            "Its top speed drops, and it now spends most of the trip at that lower top speed",
            "The motor runs out of current",
            "Higher ratios always stall",
          ],
          correctIndex: 0,
          explanation: "Past the sweet spot, extra reduction only lowers top speed. Below it, the mechanism accelerates too slowly.",
        },
        {
          prompt: "A mechanism holds a load near the motor's stall torque for several seconds. What happens?",
          options: [
            "The motor heats up fast and can trip its breaker",
            "Nothing, holding still uses no power",
            "The motor speeds up",
          ],
          correctIndex: 0,
          explanation: "Near stall, current is huge and all of it turns into heat.",
        },
        {
          prompt: "Under a motor limit you want one motor to do the job of two on an elevator. What is the usual trade?",
          options: [
            "Use more reduction, so it is slower but still lifts and holds",
            "Use less reduction so it is faster",
            "Raise the current limit until it works",
          ],
          correctIndex: 0,
          explanation: "One motor has half the torque, so you need more reduction to lift the same load, which costs speed.",
        },
      ],
    },
    {
      key: "mech-power-transmission",
      stage: "Design",
      title: "I can choose belts, chain, or gears and get the spacing right",
      successCriteria:
        "Pick a belt, chain, or gear stage for a mechanism, explain why, and get its center distance from a calculator.",
      practice:
        "For a past robot's intake and elevator, say which power transmission each used and why. Then size one belt run in ReCalc or the FRCDesign belt and chain section.",
      checkType: "quiz",
      estimatedMinutes: 45,
      resources: [sopAssembly, sopOnshape, frcDesign, recalc, spectrumTraining],
      quiz: [
        { prompt: "Why do teams use a calculator or the belt FeatureScript for center distance?", options: ["Belts and chain only fit at specific spacings, so a guessed distance is too tight or too loose", "To find the gear ratio", "The rules require it"], correctIndex: 0, explanation: "Belts come in stock sizes and chain in full links, so the shafts must sit at the distance those lengths allow." },
        { prompt: "In a planetary gearbox, where does our assembly standard put the biggest reduction stage?", options: ["Next to the motor", "At the output", "It doesn't matter"], correctIndex: 0, explanation: "BUILD-007: biggest reduction next to the motor, and avoid three stages when you can." },
        { prompt: "An arm takes shock loads. What does our assembly standard add after the planetary gearbox?", options: ["A belt or chain stage", "Nothing", "A second motor"], correctIndex: 0, explanation: "A belt or chain stage after the gearbox protects the planetary gears from shock." },
        { prompt: "A belt keeps skipping teeth under load. What is a good fix?", options: ["Add tension or use a wider belt", "Make the motor faster", "Loosen the belt"], correctIndex: 0, explanation: "Skipping means the belt can't hold the torque: tension it properly or give it more width." },
      ],
    },
    {
      key: "mech-onshape",
      stage: "Design",
      title: "I can move a proven sketch into Onshape",
      successCriteria: "A part studio or assembly in your named Classwork folder, named per DES-001, using MKCad COTS parts, with every part's name and material set.",
      practice: "Ask in #cad to join the team Onshape and install the standard FeatureScripts. Finish FRCDesign Stage 0 and 1A, then model your tested prototype in your Classwork folder.",
      checkType: "self",
      estimatedMinutes: 120,
      resources: [sopOnshape, frcDesign, lynkDesign],
    },
    {
      key: "mech-cad-mechanism",
      stage: "Design",
      title: "I can CAD a common FRC mechanism with a layout sketch",
      successCriteria: "One FRCDesign Stage 2 mechanism built from a layout sketch, following DES-001 structure and DES-003 rules (fully defined sketches, real COTS models, interference checked), reviewed by the CAD Lead.",
      practice:
        "Pick one Stage 2 mechanism. Start from a layout sketch, then build the parts from it so changing the sketch updates the design.",
      checkType: "mentor",
      estimatedMinutes: 300,
      resources: [sopOnshape, sopDesignReview, frcDesign, spectrumTraining],
    },
    {
      key: "mech-router-part",
      stage: "Design",
      title: "I can turn a CAD part into a finished router part",
      successCriteria: "A router part designed for the router (filleted corners, features wider than the cutter), CAM in Fusion signed off by a mentor, cut as a signed-off operator, and finished: tabs broken, sanded, deburred, labeled.",
      practice: "Take one plate from your CAD through a manufacturing request: run the CAM checklist in Fusion, get mentor sign-off, cut it with a Lead, finish it, and compare it to the CAD. PenguinCAM isn't approved for real parts.",
      checkType: "mentor",
      estimatedMinutes: 120,
      resources: [sopRouter, sopCamReview, sopMfgRequest, sopDesignReview, team581Cam, team581Router],
    },
    {
      key: "mech-design-review",
      stage: "Design",
      title: "I can present a design and take feedback",
      successCriteria: "A design review run against the DES-003 Gate 4 checklist with the CAD Lead or a mentor plus manufacturing, electrical and software reviewers, with action items recorded.",
      practice: "Prepare the requirement, the prototype data and the design. Walk the reviewers through the Gate 4 checklist: requirements, envelope and weight, manufacturability, wiring, software control, fasteners, pit repair.",
      checkType: "mentor",
      estimatedMinutes: 30,
      resources: [sopDesignReview, lynkDesign],
    },
  ],
};

const electrical: SeedPath = {
  slug: "electrical-controls",
  title: "Electrical & Control Systems",
  summary:
    "Choose motors under the 18-motor limit, make reliable connections, wire a clean Systemcore robot, read status lights, configure CTRE devices in Phoenix Tuner X, and read match logs.",
  color: "amber",
  skills: [
    {
      key: "elec-motor-basics",
      stage: "Motors",
      title: "I can explain free speed, stall torque, and stall current",
      successCriteria:
        "Read a motor curve and explain why a motor near stall gets hot and trips breakers.",
      practice: "Work through Spectrum's Motors and Power tutorial, then explain a motor curve to a teammate.",
      checkType: "quiz",
      estimatedMinutes: 40,
      resources: [spectrumMotors, spectrumTraining],
      quiz: [
        {
          prompt: "What is a motor's free speed?",
          options: [
            "How fast it spins with no load",
            "How fast it spins at maximum torque",
            "The speed limit set in code",
          ],
          correctIndex: 0,
          explanation: "Free speed is the speed with nothing attached and no load.",
        },
        {
          prompt: "When a motor is stalled (powered but not turning), current is…",
          options: ["At its lowest", "At its highest", "Zero"],
          correctIndex: 1,
          explanation: "Stall current is the most current the motor draws, which is why stalls heat motors and trip breakers.",
        },
        {
          prompt: "As load on a motor increases, its speed…",
          options: ["Goes up", "Goes down", "Stays the same"],
          correctIndex: 1,
          explanation: "More load means less speed and more current, until it stalls.",
        },
      ],
    },
    {
      key: "elec-motor-compare",
      stage: "Motors",
      title: "I can compare the motors the team uses",
      successCriteria:
        "Name each motor's strengths and the controller it needs: Kraken X60 and X44 (built-in Talon FX), Minion (Talon FXS), NEO Vortex (SPARK Flex), NEO and NEO 550 (SPARK MAX).",
      practice:
        "Make a table of the motors in our inventory: free speed, stall torque, stall current, controller, and where we use each. Use the vendor's current numbers, not last year's.",
      checkType: "self",
      estimatedMinutes: 30,
      resources: [spectrumMotors, recalc],
    },
    {
      key: "elec-motor-select",
      stage: "Motor selection",
      title: "I can pick a motor and ratio for a mechanism",
      successCriteria:
        "For a given load and speed, pick a motor and gear ratio and show the math or a calculator result.",
      practice: "Choose a motor and ratio for an elevator from a past robot. Check it in ReCalc and explain your choice.",
      checkType: "mentor",
      estimatedMinutes: 60,
      resources: [motorRatioLesson, recalc, spectrumMotors],
    },
    {
      key: "elec-motor-limit",
      stage: "Motor selection",
      title: "I can plan a robot under the 18-motor limit",
      successCriteria:
        "A motor budget for a past robot that fits 18 motors, saying which mechanisms share or lose a motor and what that costs.",
      practice:
        "Count every motor on a past robot (swerve uses 8). Fit it under 18, then explain which mechanisms changed and what you gave up.",
      checkType: "self",
      estimatedMinutes: 30,
      resources: [motorRatioLesson, rulePreview2027Part1],
    },
    {
      key: "elec-crimp",
      stage: "Crimping",
      title: "I can crimp Powerpole and ferrule connections correctly",
      successCriteria: "5 crimps in a row that pass a pull test after crimping and again after seating in the housing, housings in the team orientation, and ferrules on any stranded wire going into a terminal.",
      practice: "Crimp 5 Powerpoles and 5 ferrules. Pull test each one before showing a mentor.",
      checkType: "mentor",
      estimatedMinutes: 45,
      resources: [powerPathLesson, sopWiring, lynkElectrical, youtube("FRC Powerpole crimping"), youtube("wire ferrule crimping")],
    },
    {
      key: "elec-bad-crimp",
      stage: "Crimping",
      title: "I can spot a bad crimp",
      successCriteria: "Pick out the failures from a set of good and bad crimps and say why each failed.",
      practice: "Ask a mentor for the bad-crimp sample board and find every failure.",
      checkType: "quiz",
      estimatedMinutes: 20,
      resources: [powerPathLesson, sopWiring, lynkElectrical],
      quiz: [
        {
          prompt: "Which is a sign of a bad crimp?",
          options: [
            "Insulation caught inside the crimp barrel",
            "Bare wire fully inside the barrel with no stray strands",
            "The wire holds when you pull on it",
          ],
          correctIndex: 0,
          explanation: "Insulation in the barrel means the metal isn't making good contact.",
        },
        {
          prompt: "What does a pull test check?",
          options: ["That the crimp holds the wire mechanically", "The wire's color", "The battery voltage"],
          correctIndex: 0,
          explanation: "A firm tug should never pull the wire out of a good crimp.",
        },
        {
          prompt: "A few wire strands stick out of the barrel. What do you do?",
          options: ["Leave it", "Cut it off and redo the crimp", "Cover it with tape"],
          correctIndex: 1,
          explanation: "Stray strands can short to nearby parts. Redo it.",
        },
        { prompt: "A connector is warm to the touch after a match. What does that tell you?", options: ["The crimp is probably loose and adding resistance, so redo it", "It's normal, ignore it", "The wire is too thick"], correctIndex: 0, explanation: "ELEC-003: a loose crimp adds resistance a wire chart won't show. Redo it." },
      ],
    },
    {
      key: "elec-wire-gauge",
      stage: "Wiring",
      title: "I can match wire gauge to breaker size",
      successCriteria: "State the right gauge for each common breaker, from the current game manual.",
      practice: "Find the wire gauge table in the robot rules and make a cheat sheet for the practice board.",
      checkType: "quiz",
      estimatedMinutes: 20,
      resources: [powerPathLesson, sopWiring, spectrumControlSystems, wiringBestPractices, rulePreview2027Part2],
      quiz: [
        {
          prompt: "As the AWG number gets smaller (for example 18 → 12), the wire gets…",
          options: ["Thinner", "Thicker", "Longer"],
          correctIndex: 1,
          explanation: "Smaller AWG numbers mean thicker wire that carries more current.",
        },
        {
          prompt: "A circuit gets a bigger breaker. What happens to the wire gauge it needs?",
          options: ["It needs thicker wire", "It needs thinner wire", "No change"],
          correctIndex: 0,
          explanation: "More current needs thicker wire so it doesn't overheat before the breaker trips.",
        },
        {
          prompt: "Where do you find the official wire gauge rules each season?",
          options: ["The robot rules in the game manual", "A forum post", "Last year's robot"],
          correctIndex: 0,
          explanation: "Rules can change, so always check the current manual.",
        },
        {
          prompt: "What did the 2027 rule preview change about motor circuit connectors?",
          options: [
            "Motor circuits must use COTS connectors, not custom PCB connections",
            "Motor wires can be soldered straight to the PDH",
            "Nothing changed",
          ],
          correctIndex: 0,
          explanation: "The rewritten R623 requires COTS connectors for circuits other than signal-level or custom circuits.",
        },
        { prompt: "What is the minimum wire for a 40 A breaker in the team wiring standard?", options: ["12 AWG", "18 AWG", "22 AWG"], correctIndex: 0, explanation: "ELEC-003: 31–40 A needs at least 12 AWG. Always confirm in the current manual." },
        { prompt: "What gauge does the team use from the battery to the main breaker and power distribution?", options: ["6 AWG", "12 AWG", "18 AWG"], correctIndex: 0, explanation: "ELEC-003 lists 6 AWG for the main power path." },
      ],
    },
    {
      key: "elec-can-chain",
      stage: "Wiring",
      title: "I can wire a CAN chain correctly",
      successCriteria: "A working chain with every device seen in Tuner, correct termination, no loose connectors, and the wiring diagram and CAN table updated the same day.",
      practice: "Wire 4 devices into a CAN chain on the practice board and confirm all of them show up in Tuner.",
      checkType: "mentor",
      estimatedMinutes: 60,
      resources: [sopCanDocs, sopWiring, spectrumControlSystems, wiringBestPractices],
    },
    {
      key: "elec-can-bus",
      stage: "Wiring",
      title: "I can explain how a CAN bus works and check one with a multimeter",
      successCriteria: "Explain termination, measure a powered-off bus, and say what a wrong reading means.",
      practice:
        "Do the CAN bus chapter of Spectrum's Control Systems tutorial. Then, with the robot off, measure across CAN-H and CAN-L on the practice board.",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [powerPathLesson, sopWiring, spectrumControlSystems, wiringBestPractices],
      quiz: [
        {
          prompt: "With the robot off, a healthy CAN bus measures about how much across CAN-H and CAN-L?",
          options: ["About 60 Ω", "About 120 Ω", "0 Ω"],
          correctIndex: 0,
          explanation: "Two 120 Ω terminators at the ends act in parallel, so a good bus reads about 60 Ω.",
        },
        {
          prompt: "You measure about 120 Ω instead. What is the likely problem?",
          options: [
            "One terminator is missing or the chain is broken before the end",
            "The battery is low",
            "Everything is fine",
          ],
          correctIndex: 0,
          explanation: "120 Ω means only one terminator is on the bus you're measuring.",
        },
        {
          prompt: "Why are the two CAN wires twisted together?",
          options: [
            "CAN reads the difference between them, and twisting makes noise hit both wires equally",
            "It looks neater",
            "To make them stiffer",
          ],
          correctIndex: 0,
          explanation: "Noise that hits both wires cancels out when the receiver looks at the difference.",
        },
        {
          prompt: "Systemcore has several CAN buses. Why spread devices across them?",
          options: [
            "Each bus has limited bandwidth, and a fault on one bus doesn't take out the others",
            "Each device needs its own bus",
            "It is required by the rules",
          ],
          correctIndex: 0,
          explanation: "Splitting devices keeps utilization low and limits what one broken wire can disable.",
        },
        {
          prompt: "You want a bus to run CAN FD. What must be true?",
          options: ["Every device on that bus supports CAN FD", "At least one device supports it", "Nothing"],
          correctIndex: 0,
          explanation: "A bus runs CAN FD only if every device on it can.",
        },
      ],
    },
    {
      key: "elec-network",
      stage: "Wiring",
      title: "I can connect to the robot and explain its network",
      successCriteria: "Explain the radio's ports, the team's IP addresses, and how to tell a network problem from a code problem.",
      practice:
        "Do the IP and switch chapters of Spectrum's Control Systems tutorial. Then connect a laptop to the practice robot and find each device's address.",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [sopWiring, spectrumControlSystems, statusLights],
      quiz: [
        {
          prompt: "Team 5199's robot devices use IP addresses that start with…",
          options: ["10.51.99", "192.168.1", "10.5.199"],
          correctIndex: 0,
          explanation: "FRC robots use 10.TE.AM.x, so team 5199 is 10.51.99.x.",
        },
        {
          prompt: "What does an Ethernet switch do that a hub doesn't?",
          options: [
            "Sends each message only to the port it belongs on",
            "Makes the radio stronger",
            "Gives devices their MAC addresses",
          ],
          correctIndex: 0,
          explanation: "A switch learns which device is on which port. A hub repeats everything everywhere.",
        },
        {
          prompt: "The Driver Station shows communications but no robot code. Where do you look first?",
          options: ["The robot code (deploy, crashes, logs)", "The radio", "The battery cable"],
          correctIndex: 0,
          explanation: "Communications working means the network is fine. The problem is the code.",
        },
        { prompt: "In the team's network plan, what address does 5199's robot controller use?", options: ["10.51.99.2", "10.51.99.1", "10.51.99.11"], correctIndex: 0, explanation: "ELEC-003: radio .1, robot controller .2, cameras and coprocessors .11 to .19." },
      ],
    },
    {
      key: "elec-brownout",
      stage: "Wiring",
      title: "I can explain voltage drop and brownouts",
      successCriteria: "Explain why voltage sags under load and name three ways to prevent a brownout.",
      practice: "Do the power and wire gauge chapter of Spectrum's Control Systems tutorial, then look at a match log's battery voltage.",
      checkType: "quiz",
      estimatedMinutes: 25,
      resources: [powerPathLesson, spectrumControlSystems, spectrumMotors, wiringBestPractices],
      quiz: [
        {
          prompt: "Battery voltage drops sharply during a match. What usually causes it?",
          options: ["Many motors drawing high current at once", "Too many LEDs", "The radio"],
          correctIndex: 0,
          explanation: "Current through the battery's internal resistance and the wiring drops voltage.",
        },
        {
          prompt: "Which change helps prevent brownouts?",
          options: [
            "Supply current limits on motors, a fresh battery, and short, thick main power wiring",
            "Removing all breakers",
            "Using thinner wire to save weight",
          ],
          correctIndex: 0,
          explanation: "Less current, lower resistance, and a healthy battery all keep voltage up.",
        },
        {
          prompt: "Why does the main power path use the thickest wire on the robot?",
          options: [
            "All the robot's current flows through it, so its voltage drop affects everything",
            "It is the longest wire",
            "Thick wire is easier to crimp",
          ],
          correctIndex: 0,
          explanation: "Every amp passes through the main path. Thin wire there wastes voltage for every mechanism.",
        },
      ],
    },
    {
      key: "elec-service-layout",
      stage: "Wiring",
      title: "I can lay out wiring so it can be serviced",
      successCriteria: "A practice board wired to ELEC-003: secured every 4–6 in., service loops at connectors and pivots, grommets through metal, both ends of every run labeled, and a motor controller swap in under 5 minutes.",
      practice: "Lay out a practice board as if it were on the robot, then swap a motor controller in under 5 minutes.",
      checkType: "mentor",
      estimatedMinutes: 90,
      resources: [sopWiring, sopCanDocs, wiringBestPractices, lynkElectrical],
    },
    {
      key: "elec-multimeter",
      stage: "Wiring",
      title: "I can use a multimeter to find a fault",
      successCriteria: "Find an open, a short, or low voltage on a test board.",
      practice: "Measure battery voltage, check continuity on a cable, and find the planted fault on the test board.",
      checkType: "mentor",
      estimatedMinutes: 30,
      resources: [lynkElectrical, youtube("how to use a multimeter continuity voltage")],
    },
    {
      key: "elec-read-lights",
      stage: "Status lights",
      title: "I can read status lights on our motor controllers, PDH, and controller",
      successCriteria: "Explain what each light pattern means using the vendor docs, and what to do next.",
      practice: "Power up the practice board, look at each device's lights, and look up what each one means.",
      checkType: "self",
      estimatedMinutes: 30,
      resources: [readLightsLesson, statusLights, talonFxReference],
    },
    {
      key: "elec-diagnose-lights",
      stage: "Status lights",
      title: "I can diagnose a robot from its lights",
      successCriteria: "Given a robot with a planted fault, find it from the lights before using a laptop.",
      practice: "Have a teammate plant a fault (loose CAN wire, duplicate ID, tripped breaker). Find it from the lights alone.",
      checkType: "mentor",
      estimatedMinutes: 30,
      resources: [readLightsLesson, statusLights, talonFxReference],
    },
    {
      key: "elec-tuner-firmware",
      stage: "Phoenix Tuner X",
      title: "I can find devices and update firmware in Phoenix Tuner X",
      successCriteria: "Connect, see every CAN device, and bring firmware up to date.",
      practice: "Connect to the practice board, list every device, and update anything that's out of date.",
      checkType: "self",
      estimatedMinutes: 30,
      resources: [tunerX, spectrumCtreModes],
    },
    {
      key: "elec-tuner-ids",
      stage: "Phoenix Tuner X",
      title: "I can set CAN IDs and names without conflicts",
      successCriteria: "Set IDs from the team's CAN table with no duplicates, give each device a clear name, and update the printed wiring diagram the same day.",
      practice: "Renumber the practice board devices to the team's ID plan and give each a clear name.",
      checkType: "mentor",
      estimatedMinutes: 20,
      resources: [sopCanDocs, tunerX],
    },
    {
      key: "elec-tuner-run",
      stage: "Phoenix Tuner X",
      title: "I can run a motor and read live data in Phoenix Tuner X",
      successCriteria:
        "Spin a motor safely from Tuner, then read velocity, current, and temperature in a plot.",
      practice: "With a mentor present, run a motor from Tuner and plot velocity and current as you load it by hand.",
      checkType: "mentor",
      estimatedMinutes: 30,
      resources: [sopBringUp, tunerX, spectrumCtreModes],
    },
    {
      key: "elec-current-limits",
      stage: "Phoenix Tuner X",
      title: "I can explain stator and supply current limits",
      successCriteria: "Explain what each limit protects and read a motor's limits in Phoenix Tuner X.",
      practice: "Do Spectrum's CTRE Control Modes tutorial. Then open a motor's configs in Tuner X, find its stator and supply limits, and compare them with the team's starting points in ELEC-001 (40 A per motor, 120 A drivetrain total).",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [sopBatteries, sopBringUp, spectrumCtreModes, tunerX, spectrumMotors],
      quiz: [
        {
          prompt: "A stator current limit mainly controls…",
          options: [
            "Current in the motor windings, which sets torque and heat",
            "Current drawn from the battery",
            "The motor's top speed",
          ],
          correctIndex: 0,
          explanation: "Stator current is the current in the motor itself, so it caps torque and protects the motor from heat.",
        },
        {
          prompt: "A supply current limit mainly protects…",
          options: ["The battery, breakers, and robot voltage", "The motor's magnets", "The CAN bus"],
          correctIndex: 0,
          explanation: "Supply current is what the controller pulls from the battery, so limiting it prevents brownouts and tripped breakers.",
        },
        {
          prompt: "An intake roller stalls on a game piece for seconds at a time. Which limit matters most?",
          options: ["A stator limit, so the stalled motor doesn't overheat", "No limit", "A higher breaker"],
          correctIndex: 0,
          explanation: "At stall, stator current is huge even when supply current is modest. The stator limit protects the motor.",
        },
      ],
    },
    {
      key: "elec-tuner-snapshot",
      stage: "Phoenix Tuner X",
      title: "I can save and restore device configs",
      successCriteria: "Take a snapshot and explain how to swap a failed motor in the pits.",
      practice: "Write the steps for replacing a dead motor at competition, from unplugging it to verifying the new one.",
      checkType: "self",
      estimatedMinutes: 20,
      resources: [tunerX],
    },
    {
      key: "elec-batteries",
      stage: "Batteries",
      title: "I can handle, charge, and test batteries safely",
      successCriteria: "Follow ELEC-001: test before use (internal resistance under 0.02 Ω), charge only on the battery cart, rotate batteries, and log the reading in the Batteries tool.",
      practice: "Test a battery with the battery tester, decide whether it can go on the robot, put it on the cart to charge, and log the reading in Batteries.",
      checkType: "mentor",
      estimatedMinutes: 20,
      resources: [sopBatteries, lynkElectrical],
    },
    {
      key: "elec-pneumatics",
      stage: "Pneumatics",
      title: "I can work safely on a pneumatic system",
      successCriteria: "State the pressure limits, vent a robot before working on it, and run the ELEC-004 pre-event checks.",
      practice:
        "Read ELEC-004. On the practice robot, charge the system and watch where the compressor stops, then vent it until both gauges read zero.",
      checkType: "quiz",
      estimatedMinutes: 25,
      resources: [sopPneumatics, spectrumTraining],
      quiz: [
        { prompt: "What is the most pressure the stored side may hold?", options: ["120 psi", "60 psi", "150 psi"], correctIndex: 0, explanation: "Stored pressure is 120 psi max, and the compressor must stop at or below it. Check the current manual each season." },
        { prompt: "What is the most working pressure after the regulator?", options: ["60 psi", "120 psi", "30 psi"], correctIndex: 0, explanation: "The regulator sets working pressure to 60 psi or less." },
        { prompt: "What must you do before reaching into a pneumatic mechanism?", options: ["Disable, unplug the battery, open the vent and wait until both gauges read zero", "Just disable the robot", "Nothing, cylinders only move when enabled"], correctIndex: 0, explanation: "Cylinders can fire without warning while there's air in the system." },
        { prompt: "What pressure is the relief valve set to?", options: ["125 psi", "60 psi", "100 psi"], correctIndex: 0, explanation: "ELEC-004: relief valve at 125 psi at the compressor outlet." },
        { prompt: "Why did relays leave the 2027 approved devices list for pneumatics?", options: ["Systemcore can't trigger relays, so compressors and valves run from a pneumatics controller", "Relays are too heavy", "They never worked"], correctIndex: 0, explanation: "The 2027 rule preview moves pneumatics to dedicated pneumatics control devices." },
      ],
    },
    {
      key: "elec-logs",
      stage: "Logs",
      title: "I can find a brownout or current spike in a match log",
      successCriteria: "Pull logs into the event-year/match folder, plot battery voltage and motor currents against their limits, find the moment a problem started, and post a short summary.",
      practice:
        "Do Spectrum's Telemetry, Logs and Replay tutorial. Then open one of our match logs in AdvantageScope and find the lowest battery voltage and what was running at that moment.",
      checkType: "mentor",
      estimatedMinutes: 60,
      resources: [sopLogs, spectrumTelemetry, newFor2027],
    },
    {
      key: "elec-systemcore",
      stage: "Systemcore",
      title: "I can explain what changes from the roboRIO in 2027",
      successCriteria:
        "List the changes that affect our wiring: Molex-SL power and CAN cables, five CAN buses, no relays or direct servo power, and the 18-motor limit.",
      practice:
        "Read the Systemcore introduction and both 2027 rule previews, then list five things that change on our practice board.",
      checkType: "quiz",
      estimatedMinutes: 40,
      resources: [
        systemcoreIntro,
        spectrumControlSystems,
        rulePreview2027Part1,
        rulePreview2027Part2,
        newFor2027,
        {
          title: "Systemcore pricing and availability",
          url: "https://www.firstinspires.org/community-blog/2026-systemcore-pricing-and-availability",
          kind: "reading",
          source: "FIRST",
        },
      ],
      quiz: [
        {
          prompt: "What does Systemcore replace in 2027?",
          options: ["The roboRIO", "The PDH", "The radio"],
          correctIndex: 0,
          explanation: "Systemcore replaces the roboRIO as the robot controller and is required for 2027.",
        },
        {
          prompt: "Which is new with Systemcore?",
          options: ["Five CAN buses and an onboard IMU", "Only one CAN bus allowed", "No CAN support"],
          correctIndex: 0,
          explanation: "Systemcore has five CAN buses (spec still marked alpha), an onboard IMU, USB, and configurable I/O.",
        },
        {
          prompt: "How do teams get their first Systemcore?",
          options: [
            "It comes in the 2027 Kickoff Kit",
            "Teams must buy it from a vendor",
            "It is optional in 2027",
          ],
          correctIndex: 0,
          explanation: "Every team receives one in the Kickoff Kit and must use it in 2027.",
        },
        {
          prompt: "How many motors can a 2027 robot have?",
          options: ["18 at most", "No limit", "12 at most"],
          correctIndex: 0,
          explanation: "The 2027 rule preview limits robots to 18 motors.",
        },
        {
          prompt: "How does a 2027 robot drive a pneumatic solenoid?",
          options: [
            "From a pneumatics controller, because relays are no longer allowed",
            "From a Spike relay on Systemcore",
            "Straight from a Systemcore port",
          ],
          correctIndex: 0,
          explanation: "Systemcore can't trigger relays, so relays were removed from the approved devices.",
        },
        {
          prompt: "How are servos powered in 2027?",
          options: [
            "Through a servo power device such as the REV Servo Hub or a servo power injector",
            "Straight from Systemcore",
            "From a 40 A breaker",
          ],
          correctIndex: 0,
          explanation: "Systemcore isn't designed to power servos directly.",
        },
        {
          prompt: "What connectors do Systemcore's power and CAN use?",
          options: ["Molex-SL cables, included in the Kickoff Kit", "Wago lever nuts", "Anderson Powerpoles only"],
          correctIndex: 0,
          explanation: "Systemcore dropped wire-to-board connectors. The Kickoff Kit includes complete Molex-SL cables and parts.",
        },
      ],
    },
  ],
};

const business: SeedPath = {
  slug: "business-media",
  title: "Business, Media & Outreach",
  summary:
    "Document the team's impact, help raise money, make media that follows team rules, and speak for the team.",
  color: "violet",
  skills: [
    {
      key: "biz-impact-judging",
      stage: "Impact Award",
      title: "I can explain what Impact Award judges look for",
      successCriteria:
        "Summarize the judging guidelines, explain this season's refreshed format, and use the official definitions correctly, including the new term \"sustained.\"",
      practice:
        "Read the Impact Award refresh post, the judging guidelines, and the definitions. Then explain the award and its new format to a teammate in 2 minutes.",
      checkType: "quiz",
      estimatedMinutes: 40,
      resources: [impactRefresh, impactJudging, sopImpact, impactResources, lynkBusiness],
      quiz: [
        {
          prompt: "What is the Impact Award?",
          options: [
            "FIRST's most prestigious award, for a team that is a model for others",
            "An award for the highest-scoring robot",
            "An award for the best team video",
          ],
          correctIndex: 0,
          explanation: "It honors the team that best represents a model for other teams and best embodies FIRST's mission.",
        },
        {
          prompt: "What makes an Impact claim strong?",
          options: ["A number or a documented event behind it", "Big adjectives", "Mentioning many programs briefly"],
          correctIndex: 0,
          explanation: "Judges look for measurable impact you can back up.",
        },
        {
          prompt: "Why does FIRST publish award definitions?",
          options: [
            "So teams use common terms the same way",
            "To limit the essay length",
            "They are only for judges",
          ],
          correctIndex: 0,
          explanation: "Teams are responsible for using defined terms correctly.",
        },
        {
          prompt: "What changed in the refreshed Impact Award submission?",
          options: [
            "The executive summary is gone and the essay is three equally weighted questions",
            "The essay was removed",
            "Teams must now submit a video",
          ],
          correctIndex: 0,
          explanation: "The refresh removed the executive summary questions and split the essay into 3 questions with new character counts. The video and documentation form didn't change.",
        },
        {
          prompt: "Which new term was added to the Impact Award definitions?",
          options: ["Sustained", "Innovative", "Global"],
          correctIndex: 0,
          explanation: "The refresh added \"sustained\" as a defined term, so use it the way FIRST defines it.",
        },
      ],
    },
    {
      key: "biz-past-winners",
      stage: "Impact Award",
      title: "I can learn from past winning submissions",
      successCriteria: "Read two winning submissions and list how each backs claims with numbers.",
      practice:
        "Read two past winners and highlight every claim backed by a number. Then note how you'd fit one of them into this season's three-question format.",
      checkType: "self",
      estimatedMinutes: 45,
      resources: [impactWinners, impactResources],
    },
    {
      key: "biz-impact-draft",
      stage: "Impact Award",
      title: "I can draft a submission section backed by evidence",
      successCriteria:
        "An answer to one of this season's three essay questions, within its character count, where every claim cites a logged event or number.",
      practice:
        "Draft an answer to one essay question from the outreach log. Have a teammate mark any claim without evidence, then cut it to the character limit.",
      checkType: "mentor",
      estimatedMinutes: 90,
      resources: [sopImpact, impactRefresh, impactJudging, impactResources],
    },
    {
      key: "biz-outreach-log",
      stage: "Outreach records",
      title: "I can keep the outreach log complete",
      successCriteria: "Every outreach event this school year recorded per OUT-001 Gate 5: hours in the outreach hours log, photos sent to media, and notes (date, people reached, students involved) sent to the Impact Lead.",
      practice: "Add every outreach event from this school year, starting with Beach Blitz: log the hours, send photos to the media team, and send notes to the Impact Lead.",
      checkType: "self",
      estimatedMinutes: 45,
      resources: [sopOutreach, sopImpact, impactResources],
    },
    {
      key: "biz-sponsor-research",
      stage: "Sponsors",
      title: "I can research potential sponsors",
      successCriteria: "5 funding sources (vendors, local businesses, city grants, foundations, family employers) added to the sponsorship tracker with deadline, link, owner and status before anyone starts work on them.",
      practice: "Find 5 funding sources with a STEM link. Add each to the tracker first, with its deadline, link, owner and status, so nobody duplicates it.",
      checkType: "self",
      estimatedMinutes: 60,
      resources: [sopSponsors, lynkBusiness],
    },
    {
      key: "biz-sponsor-email",
      stage: "Sponsors",
      title: "I can write a sponsor email a mentor would send",
      successCriteria: "A draft with one specific ask, reviewed by a mentor before sending, plus a follow-up plan (email, then a call when you said you would) logged in the tracker.",
      practice: "Draft an email to one company from your research with one specific ask.",
      checkType: "mentor",
      estimatedMinutes: 40,
      resources: [sopSponsors, lynkBusiness],
    },
    {
      key: "biz-sponsor-rules",
      stage: "Sponsors",
      title: "I can follow the rules for working with sponsors",
      successCriteria: "Explain why students never promise anything to a sponsor without adult approval.",
      checkType: "quiz",
      estimatedMinutes: 10,
      resources: [sopSponsors, lynkBusiness],
      quiz: [
        {
          prompt: "A sponsor asks if their logo can go on the robot. What do you say?",
          options: [
            "Yes, of course",
            "That a mentor will follow up, then tell a mentor",
            "No, never",
          ],
          correctIndex: 1,
          explanation: "Students don't make promises to sponsors without adult approval.",
        },
        {
          prompt: "Why track every sponsor contact?",
          options: [
            "So no company gets contacted twice or forgotten",
            "To count how many emails you sent",
            "It isn't needed",
          ],
          correctIndex: 0,
          explanation: "Tracking keeps outreach organized and professional.",
        },
        { prompt: "You find a grant you want to apply for. What is the first step?", options: ["Add it to the sponsorship tracker", "Start writing the application", "Email the company"], correctIndex: 0, explanation: "BUS-001: add every opportunity to the tracker before starting work so nobody duplicates it." },
        { prompt: "A company sponsors the team. When should they be thanked?", options: ["Within days, plus a thank-you post from the media team", "At the end of the season", "Only if they ask"], correctIndex: 0, explanation: "BUS-001 Gate 4: thank every sponsor promptly and ask media for a thank-you post." },
      ],
    },
    {
      key: "biz-media-rules",
      stage: "Media",
      title: "I can follow the media approval and privacy rules",
      successCriteria: "Check the do-not-photograph list, keep kids' faces out of outreach photos, and never post directly: drafts go to the scheduling tool or the Media Lead, and a mentor approves.",
      checkType: "quiz",
      estimatedMinutes: 10,
      resources: [sopMedia, sopBrand, lynkBusiness],
      quiz: [
        { prompt: "You have a great photo for Instagram. How does it get posted?", options: ["As a draft in the scheduling tool or sent to the Media Lead, then a mentor approves it", "Post it straight to the team account", "Post it on your own account and tag the team"], correctIndex: 0, explanation: "MEDIA-001: never post directly to team accounts. Drafts go through the scheduling tool and mentor approval." },
        { prompt: "Before posting a photo of a teammate, what must you check?", options: ["The do-not-photograph list", "Only that the photo looks good", "Nothing"], correctIndex: 0, explanation: "Everyone signed a photo release, but some members opted out. Check the list." },
        { prompt: "At an outreach event, how do you photograph the kids?", options: ["Avoid their faces, for example shoot from behind", "Close-ups of each child", "Get their names for the caption"], correctIndex: 0, explanation: "MEDIA-001: avoid kids' faces at outreach events." },
        { prompt: "Which is never okay to post?", options: ["A student's phone number or home address", "A photo of the robot at an event", "A thank-you to a sponsor"], correctIndex: 0, explanation: "Never post personal information like phone numbers, addresses, grades, or schedules." },
      ],
    },
    {
      key: "biz-video",
      stage: "Media",
      title: "I can shoot and edit a short team video",
      successCriteria: "A 30–60 second video about one subteam, approved for posting.",
      practice: "Shoot and edit a 30–60 second video about one subteam, then submit it for approval.",
      checkType: "mentor",
      estimatedMinutes: 120,
      resources: [sopMedia, sopBrand, spectrumTraining, team581Resources, youtube("short video editing basics phone")],
    },
    {
      key: "biz-photos",
      stage: "Media",
      title: "I can take usable event photos",
      successCriteria: "10 usable photos from one session, culled before upload (no blurry or duplicate shots), unedited, uploaded to the season and event folder on the shared media drive, each showing a member, our team number or merch, or a robot.",
      practice: "Take 20 photos during one class, delete the bad ones, and upload your best 10 to the right event folder without editing them.",
      checkType: "self",
      estimatedMinutes: 45,
      resources: [sopMedia, youtube("event photography tips phone")],
    },
    {
      key: "biz-pitch",
      stage: "Speaking",
      title: "I can give a 2-minute team pitch and robot tour",
      successCriteria: "Without notes, explain the team, its outreach, and the robot in a two-minute pit tour, with one specific number or example.",
      practice: "Practice your pitch with a teammate three times, then time yourself.",
      checkType: "mentor",
      estimatedMinutes: 30,
      resources: [sopAwards, lynkBusiness],
    },
    {
      key: "biz-judge-qa",
      stage: "Speaking",
      title: "I can answer judge-style questions",
      successCriteria: "Answer 5 judge-style questions with short, specific answers backed by a number, say what failed and what you learned, and bring in the right teammate instead of guessing.",
      practice: "Have a teammate ask you 5 judge-style questions. Answer each with one example and one number.",
      checkType: "mentor",
      estimatedMinutes: 30,
      resources: [sopAwards, impactJudging, impactResources, lynkBusiness],
    },
  ],
};

/**
 * Most questions above are written with the right answer first. Move it to a
 * spot chosen from the prompt text so the answer isn't always "A", while
 * keeping the result the same every time the seed loads.
 */
export function arrangeOptions(question: LearningQuizQuestion): LearningQuizQuestion {
  const { options, correctIndex } = question;
  // Leave number ladders (6 / 8 / 14, 60 / 600 / 6,000 RPM) in reading order.
  if (options.length < 2 || options.every((option) => /^[\d~≈]/.test(option))) return question;
  let hash = 0;
  for (const char of question.prompt) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const target = hash % options.length;
  if (target === correctIndex) return question;
  const reordered = options.filter((_, index) => index !== correctIndex);
  reordered.splice(target, 0, options[correctIndex]);
  return { ...question, options: reordered, correctIndex: target };
}

function arrangePath(path: SeedPath): SeedPath {
  return {
    ...path,
    skills: path.skills.map((skill) =>
      skill.quiz && skill.key !== KICKOFF_2013_SKILL_KEY ? { ...skill, quiz: skill.quiz.map(arrangeOptions) } : skill,
    ),
  };
}

const shopSafety: SeedPath = {
  slug: "shop-safety",
  title: "Shop Safety",
  summary:
    "Everyone starts here. Pass the shop safety test and the hand and power tool sign-off before using any tool, as the certification SOP requires.",
  color: "rose",
  skills: [
    {
      key: "safe-shop-test",
      stage: "Gate 0: Shop safety",
      title: "I passed the shop safety test",
      successCriteria:
        "80% or better on the shop safety test, with the handbook acknowledgment and safety waiver signed. Due before using any tool, and by September 30.",
      practice:
        "Read SAFE-003 and SAFE-001. Then walk the shop and find the exits, fire extinguisher, first aid kit and eye wash before taking the test.",
      checkType: "quiz",
      estimatedMinutes: 30,
      resources: [shopSafetyLesson, sopShopSafety, sopCertification, sopSafetyInfractions, sopCleanup, firstGuidedExperience],
      quiz: [
        { prompt: "What do you wear in any shop work area?", options: ["Safety glasses and closed-toe shoes, with long hair tied back", "Gloves at every machine", "Headphones so you can focus"], correctIndex: 0, explanation: "SAFE-003 dress code. Leave gloves off at spinning machines, and no headphones: you need to hear warnings." },
        { prompt: "When may you use a tool or machine?", options: ["Only after you're signed off on it in the training tool, with a mentor on site", "Whenever you've used one at home", "When a friend shows you how"], correctIndex: 0, explanation: "Trained tools only, and never alone." },
        { prompt: "Which should you NOT wear at the drill press or belt sander?", options: ["Gloves", "Safety glasses", "Closed-toe shoes"], correctIndex: 0, explanation: "Gloves can catch in spinning machines and pull your hand in." },
        { prompt: "A teammate gets a small cut. What do you do first?", options: ["Stop work and tell an instructor or mentor right away", "Keep working and mention it later", "Ignore it if it's small"], correctIndex: 0, explanation: "Report every injury however small. The mentor decides on care and contacts family." },
        { prompt: "Someone is seriously hurt. Who do you call first?", options: ["911, then a mentor", "The team captain", "Their friend"], correctIndex: 0, explanation: "Serious injury: call 911 first, then a mentor, and follow the school's emergency procedure." },
        { prompt: "Something splashes in your eye. What do you do?", options: ["Flush at the eye wash station for 15 minutes while someone gets a mentor", "Rub it out", "Wait for it to clear"], correctIndex: 0, explanation: "Don't rub. Flush for 15 minutes." },
        { prompt: "Before reaching into a robot mechanism, what do you do?", options: ["Disable the robot, release pressure and support raised mechanisms", "Just stand clear of the wheels", "Ask the driver to go slowly"], correctIndex: 0, explanation: "Stored energy in springs, air, raised arms and batteries can move without warning." },
        { prompt: "How do you clean chips off a bench?", options: ["Vacuum or sweep them", "Blow them off with compressed air", "Brush them onto the floor"], correctIndex: 0, explanation: "Never blow chips toward people, and don't leave them on the floor." },
        { prompt: "You feel unsure about how to do a cut safely. What do you do?", options: ["Stop and ask a mentor or Lead", "Try it carefully", "Watch a video and go ahead"], correctIndex: 0, explanation: "Stop when unsure. A stop for safety is never a failure." },
        { prompt: "What happens in the last 15 minutes of every meeting?", options: ["Everyone stops work and cleans, even if the mess wasn't theirs", "Only the last person cleans", "Mentors clean up"], correctIndex: 0, explanation: "SHOP-001: cleaning is everyone's job, and nobody leaves until they've cleaned something." },
      ],
    },
    {
      key: "safe-hand-tools",
      stage: "Gate 1: Hand and power tools",
      title: "I can use hand tools, power tools and benchtop machines safely",
      successCriteria:
        "Signed off by a Lead or mentor on the MACH-008 checks: picks the right driver and hex size, drills a clamped and punched hole, presses a bearing, and finishes a router part.",
      practice:
        "Read MACH-008. With a Lead, practice each check: name the drivers and when to use each, drill a clamped hole on the drill press, press a bearing on the arbor press, and finish a router part.",
      checkType: "mentor",
      estimatedMinutes: 90,
      resources: [fastenersLesson, sopHandTools, sopCertification, sopAssembly, team581ShopBasics],
    },
  ],
};

export const learningSeedPaths: SeedPath[] = [shopSafety, mechanical, electrical, business].map(arrangePath);
