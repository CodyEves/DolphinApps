import { useConvexAuth } from "@convex-dev/auth/react";
import { useAction, useConvex, useMutation, useQuery } from "convex/react";
import {
  BadgePlusIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  LockKeyholeIcon,
  PackageIcon,
  PlayIcon,
  PlusIcon,
  SaveIcon,
  SettingsIcon,
  ShoppingCartIcon,
} from "lucide-react";
import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import {
  BraunGrille,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
} from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { TeamSwitcher } from "@/components/team-plate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  canApproveParts,
  canManageAdmin,
  nextPartNumberPreview,
  orderStatusLabel,
  partStatusLabel,
  partStatuses,
  priorities,
  roles,
  type OrderStatus,
  type PartStatus,
  type Priority,
  type Role,
} from "@/lib/parts-domain";
import { resolveEffectiveRole } from "@/lib/parts-roles";
import {
  availablePartsPrograms,
  defaultPartsProgram,
  programMeta,
  teamNumberForProgram,
  type Program,
} from "@/lib/programs";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/use-ui-store";
import { ListSkeleton } from "@/components/ui/skeleton";

type ActiveContext = {
  profile: Doc<"profiles"> | null;
  season: Doc<"seasons"> | null;
};

export type ReadyActiveContext = ActiveContext & { profile: Doc<"profiles"> };

export type OverviewData = {
  profile: Doc<"profiles">;
  season: Doc<"seasons"> | null;
  subsystems: Doc<"subsystems">[];
  parts: Doc<"parts">[];
  manufacturing: Doc<"parts">[];
  orders: Doc<"orderRequests">[];
  transmissions: Doc<"transmissions">[];
  designers?: Doc<"profiles">[];
};

function usePartsProgram() {
  const { isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const { partsProgramView, programView, setPartsProgramView } = useUiStore();
  const profile = viewer?.profile ?? null;
  const availablePrograms = availablePartsPrograms(profile);
  const fallbackProgram = defaultPartsProgram(profile);
  const selectedProgram =
    partsProgramView && availablePrograms.includes(partsProgramView)
      ? partsProgramView
      : programView && availablePrograms.includes(programView)
        ? programView
      : fallbackProgram;

  return {
    viewer,
    profile,
    selectedProgram,
    selectedTeamNumber: teamNumberForProgram(selectedProgram),
    availablePrograms,
    setPartsProgramView,
  };
}

function useActiveContext(teamNumber: "5199" | "9271", canLoad: boolean) {
  const { isAuthenticated } = useConvexAuth();

  return useQuery(
    api.setup.activeSeason,
    isAuthenticated && canLoad ? { teamNumber } : "skip",
  ) as
    | ActiveContext
    | undefined;
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <PageHeading title={title} description={description} actions={action} />
  );
}

function LoadingState() {
  return (
    <ListSkeleton label="Loading live team data" />
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="milled-recess rounded-[12px] p-5 text-sm text-muted-foreground">
      {children}
    </div>
  );
}

function StatusPill({ status }: { status: PartStatus | OrderStatus }) {
  const isPartStatus = partStatuses.includes(status as PartStatus);
  const label = isPartStatus
    ? partStatusLabel(status as PartStatus)
    : orderStatusLabel(status as OrderStatus);

  return (
    <span className="inline-flex h-6 items-center rounded-[6px] border border-border bg-muted/80 px-2 font-mono text-[11px] font-medium">
      {label}
    </span>
  );
}

function useSeasonData() {
  const partsProgram = usePartsProgram();
  const active = useActiveContext(
    partsProgram.selectedTeamNumber,
    partsProgram.viewer !== undefined,
  );
  const seasonId = active?.season?._id;
  const overview = useQuery(
    api.dashboard.overview,
    seasonId ? { seasonId } : "skip",
  ) as OverviewData | undefined;
  const catalog = useQuery(api.catalog.list, active ? {} : "skip") as
    | Doc<"catalogOptions">[]
    | undefined;

  return { active, overview, catalog: catalog ?? [], partsProgram };
}

function PartsProgramSelector({
  availablePrograms,
  selectedProgram,
  onSelect,
}: {
  availablePrograms: Program[];
  selectedProgram: Program;
  onSelect: (program: Program) => void;
}) {
  if (availablePrograms.length <= 1) {
    return null;
  }

  return (
    <div className="mb-6 flex items-center gap-3">
      <span className="text-sm font-medium text-muted-foreground">Team</span>
      <TeamSwitcher
        options={availablePrograms.map((program) => ({ value: program, teamNumber: programMeta[program].teamNumber }))}
        value={selectedProgram}
        onChange={onSelect}
      />
    </div>
  );
}

function SetupSeasonCallout({
  profile,
  selectedProgram,
}: {
  profile: Doc<"profiles">;
  selectedProgram: Program;
}) {
  const seedDefaults = useMutation(api.setup.seedDefaults);
  const [isSeeding, setIsSeeding] = useState(false);
  const { effectiveRoleView } = useUiStore();
  const effectiveRole = resolveEffectiveRole(profile.role, effectiveRoleView);
  const teamNumber = programMeta[selectedProgram].teamNumber;

  if (!canManageAdmin(effectiveRole)) {
    return (
      <EmptyState>
        An admin needs to seed the Team {teamNumber} season before parts can be generated.
      </EmptyState>
    );
  }

  async function handleSeed() {
    setIsSeeding(true);
    try {
      await seedDefaults({ teamNumber });
      toast.success(`Team ${teamNumber} season, subsystems, and shop tags seeded`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Setup failed");
    } finally {
      setIsSeeding(false);
    }
  }

  return (
    <div className="rounded-lg border bg-card p-4">
      <h2 className="font-semibold">Start the robot season</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Seed editable subsystems and common material/tool tags for Team {teamNumber}.
      </p>
      <Button className="mt-4" onClick={handleSeed} disabled={isSeeding}>
        <SettingsIcon data-icon="inline-start" aria-hidden="true" />
        Seed defaults
      </Button>
    </div>
  );
}

export function RequireSeason({
  children,
}: {
  children: (
    data: OverviewData,
    active: ReadyActiveContext,
    catalog: Doc<"catalogOptions">[],
  ) => ReactNode;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { active, overview, catalog, partsProgram } = useSeasonData();

  if (!isLoading && !isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="chassis-panel overflow-hidden rounded-[18px]">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={PackageIcon} accent="neutral" size="sm" />
              <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                Parts &amp; Manufacturing
              </span>
            </div>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
          </div>
          <div className="space-y-2 p-6 text-center">
            <p className="font-heading text-lg font-semibold">Sign in to Dolphin Apps</p>
            <p className="text-sm text-muted-foreground">
              Use your team account to open Dolphin Parts, shop queue, and orders.
            </p>
            <div className="pt-3">
              <Button asChild variant="cta">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!active) {
    return <LoadingState />;
  }

  if (!active.profile) {
    return <LoadingState />;
  }

  if (!active.season) {
    return (
      <div className="mx-auto max-w-6xl">
        <PartsProgramSelector
          availablePrograms={partsProgram.availablePrograms}
          selectedProgram={partsProgram.selectedProgram}
          onSelect={partsProgram.setPartsProgramView}
        />
        <SetupSeasonCallout
          profile={active.profile}
          selectedProgram={partsProgram.selectedProgram}
        />
      </div>
    );
  }

  if (!overview) {
    return <LoadingState />;
  }

  const readyActive: ReadyActiveContext = { ...active, profile: active.profile };

  return (
    <div className="mx-auto max-w-6xl">
      <PartsProgramSelector
        availablePrograms={partsProgram.availablePrograms}
        selectedProgram={partsProgram.selectedProgram}
        onSelect={partsProgram.setPartsProgramView}
      />
      {children(overview, readyActive, catalog)}
    </div>
  );
}

function subsystemName(subsystems: Doc<"subsystems">[], subsystemId: Id<"subsystems">) {
  return subsystems.find((subsystem) => subsystem._id === subsystemId)?.name ?? "Unknown";
}

function catalogLabel(catalog: Doc<"catalogOptions">[], optionId: Id<"catalogOptions"> | null) {
  return optionId ? catalog.find((option) => option._id === optionId)?.label ?? "Unknown" : "None";
}

async function copyToClipboard(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

function designerLabel(designers: Doc<"profiles">[] | undefined, profileId: Id<"profiles"> | null) {
  if (!profileId) {
    return "Unassigned";
  }

  const designer = (designers ?? []).find((profile) => profile._id === profileId);
  return designer?.displayName ?? designer?.email ?? "Team member";
}

function PartCard({
  part,
  subsystems,
  catalog,
}: {
  part: Doc<"parts">;
  subsystems: Doc<"subsystems">[];
  catalog: Doc<"catalogOptions">[];
}) {
  return (
    <Link
      to={`/parts/${part._id}`}
      className="te-key grid gap-3 rounded-[12px] p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold">{part.partNumber ?? "Draft"}</p>
          <p className="truncate text-sm text-muted-foreground">{part.name}</p>
        </div>
        <StatusPill status={part.status} />
      </div>
      <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-muted-foreground sm:grid-cols-4">
        <span>{subsystemName(subsystems, part.subsystemId)}</span>
        <span>{part.kind}</span>
        <span>{catalogLabel(catalog, part.materialOptionId)}</span>
        <span>{part.sizeProfile || `Qty ${part.quantity}`}</span>
      </div>
    </Link>
  );
}

export function DashboardRoute() {
  return (
    <RequireSeason>
      {(overview) => {
        const activeParts = overview.parts.filter((part) => part.status !== "deprecated");
        const openOrders = overview.orders.filter(
          (order) => order.status !== "delivered" && order.status !== "canceled" && order.status !== "denied",
        );

        return (
          <>
            <PageHeader
              title="Robot build status"
              description="Parts in design and fab, open orders, and transmissions."
              action={
                <Button asChild variant="cta"><Link to="/parts"><BadgePlusIcon data-icon="inline-start" aria-hidden="true" />
                  Generate</Link></Button>
              }
            />
            <OledDisplay className="p-5">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:divide-x sm:divide-white/10">
                {([
                  ["Active parts", activeParts.length, "blue"],
                  ["Fab queue", overview.manufacturing.length, "amber"],
                  ["Open orders", openOrders.length, "red"],
                  ["Transmissions", overview.transmissions.length, "green"],
                ] as Array<[string, number, "blue" | "amber" | "red" | "green"]>).map(([label, value, led], idx) => (
                  <div key={label} className={idx > 0 ? "sm:pl-4" : undefined}>
                    <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
                      <StatusLamp state={value > 0 ? led : "off"} size="xs" />
                      {label}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-white tabular-nums">
                      {String(value).padStart(2, "0")}
                    </p>
                  </div>
                ))}
              </div>
            </OledDisplay>
            <section className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="chassis-panel rounded-[16px] p-5">
                <h2 className="mb-3 font-semibold">Manufacturing queue</h2>
                <div className="grid gap-2">
                  {overview.manufacturing.slice(0, 5).map((part) => (
                    <Link
                      key={part._id}
                      to={`/parts/${part._id}`}
                      className="te-key flex items-center justify-between rounded-[8px] px-3 py-2.5 text-sm"
                    >
                      <span className="truncate font-mono text-xs">{part.partNumber ?? "Draft"} · {part.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{partStatusLabel(part.status)}</span>
                    </Link>
                  ))}
                  {overview.manufacturing.length === 0 && <EmptyState>No parts are ready for fab.</EmptyState>}
                </div>
              </div>
              <div className="chassis-panel rounded-[16px] p-5">
                <h2 className="mb-3 font-semibold">Subsystem BOM coverage</h2>
                <div className="grid gap-2">
                  {overview.subsystems.map((subsystem) => {
                    const count = overview.parts.filter((part) => part.subsystemId === subsystem._id).length;
                    return (
                      <div key={subsystem._id} className="milled-recess flex items-center justify-between rounded-[8px] px-3 py-2.5 text-sm">
                        <span><span className="mr-1.5 font-mono text-xs text-primary">{subsystem.letter}</span> {subsystem.name}</span>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">{count} parts</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </>
        );
      }}
    </RequireSeason>
  );
}

export function PartsRoute() {
  const { effectiveRoleView, partsSubsystemFilter, setPartsSubsystemFilter } = useUiStore();
  const generateNumber = useMutation(api.parts.generateNumber);
  const updatePart = useMutation(api.parts.update);
  const updateStatus = useMutation(api.parts.updateStatus);
  const [newSubsystemId, setNewSubsystemId] = useState<Id<"subsystems"> | null>(null);
  const [expandedPartId, setExpandedPartId] = useState<Id<"parts"> | null>(null);

  return (
    <RequireSeason>
      {(overview, active, catalog) => {
        const activeParts = overview.parts.filter((part) => part.status !== "deprecated");
        const inDesignParts = overview.parts.filter((part) => part.status === "inDesign");
        const submittedParts = overview.parts.filter((part) => part.status === "submittedForReview");
        const readyParts = overview.parts.filter((part) => part.status === "readyForFab");
        const manufacturingParts = overview.parts.filter((part) => part.status === "inManufacturing");
        const effectiveRole = resolveEffectiveRole(active.profile.role, effectiveRoleView);
        const canApprove = canApproveParts(effectiveRole);
        const filteredParts =
          partsSubsystemFilter === "all"
            ? overview.parts
            : overview.parts.filter((part) => part.subsystemId === partsSubsystemFilter);
        const enabledSubsystems = overview.subsystems.filter((subsystem) => subsystem.isEnabled);
        const selectedNewSubsystem =
          enabledSubsystems.find((subsystem) => subsystem._id === newSubsystemId) ??
          enabledSubsystems[0];
        const activeNewSubsystemId = newSubsystemId ?? selectedNewSubsystem?._id ?? null;
        const catalogOptionsFor = (kind: Doc<"catalogOptions">["kind"]) =>
          catalog.filter((option) => option.kind === kind && option.isEnabled);
        const optionValue = (value: FormDataEntryValue | null) => {
          const optionId = String(value ?? "");
          return optionId ? optionId as Id<"catalogOptions"> : null;
        };

        async function createPartNumber(event: FormEvent<HTMLFormElement>) {
          event.preventDefault();

          if (!activeNewSubsystemId) {
            toast.error("Create a subsystem before generating part numbers.");
            return;
          }

          const form = event.currentTarget;
          const formData = new FormData(form);

          try {
            const result = await generateNumber({
              seasonId: active.season!._id,
              subsystemId: activeNewSubsystemId,
              name: String(formData.get("name") ?? ""),
            });
            const copied = await copyToClipboard(result.partNumber);
            form.reset();
            setPartsSubsystemFilter(activeNewSubsystemId);
            toast.success(
              copied
                ? `Generated and copied ${result.partNumber}`
                : `Generated ${result.partNumber}`,
            );
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not generate part number");
          }
        }

        async function saveInlinePart(event: FormEvent<HTMLFormElement>, part: Doc<"parts">) {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);

          try {
            await updatePart({
              partId: part._id,
              name: String(formData.get("name") ?? ""),
              kind: String(formData.get("kind") ?? "part") as "part" | "assembly",
              quantity: Number(formData.get("quantity") ?? 1),
              priority: String(formData.get("priority") ?? "normal") as Priority,
              materialOptionId: optionValue(formData.get("materialOptionId")),
              toolOptionId: optionValue(formData.get("toolOptionId")),
              bitSizeOptionId: optionValue(formData.get("bitSizeOptionId")),
              sizeProfile: String(formData.get("sizeProfile") ?? ""),
              storageLocationOptionId: optionValue(formData.get("storageLocationOptionId")),
              onshapeDocumentUrl: String(formData.get("onshapeDocumentUrl") ?? ""),
              onshapePartStudioUrl: String(formData.get("onshapePartStudioUrl") ?? ""),
              onshapeDrawingUrl: String(formData.get("onshapeDrawingUrl") ?? ""),
              notes: String(formData.get("notes") ?? ""),
            });
            toast.success("Part details saved");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not save part");
          }
        }

        async function move(partId: Id<"parts">, status: PartStatus) {
          try {
            await updateStatus({ partId, status, note: "", storageLocationOptionId: null });
            toast.success("Status updated");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Status update failed");
          }
        }

        return (
          <>
            <PageHeader
              title="Number and track robot parts"
              description="Generate a part number, then track it from design through manufacturing."
            />
            <section className="mb-8 max-w-xl">
              <div className="rounded-lg border bg-card p-4">
                <h2 className="font-semibold">Generate a part number</h2>
                <form className="mt-3 grid gap-3" onSubmit={createPartNumber}>
                  <div className="grid gap-2">
                    <Label htmlFor="quick-subsystem">Subsystem</Label>
                    <select
                      id="quick-subsystem"
                      className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                      value={activeNewSubsystemId ?? ""}
                      onChange={(event) => setNewSubsystemId(event.currentTarget.value as Id<"subsystems">)}
                      required
                    >
                      {enabledSubsystems.map((subsystem) => (
                        <option key={subsystem._id} value={subsystem._id}>
                          {subsystem.name} ({subsystem.letter})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="quick-name">Working part name</Label>
                    <Input id="quick-name" name="name" placeholder="Left gearbox plate" required />
                  </div>
                  {selectedNewSubsystem && (
                    <div className="rounded-md bg-muted p-2 text-sm">
                      <p className="font-medium">
                        Next: {nextPartNumberPreview(selectedNewSubsystem.letter, selectedNewSubsystem.nextPartNumber)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        More details can be added from the table after CAD starts.
                      </p>
                    </div>
                  )}
                  <Button type="submit" variant="cta">
                    <BadgePlusIcon data-icon="inline-start" aria-hidden="true" />
                    Generate part number
                  </Button>
                </form>
              </div>
            </section>
            <section aria-label="Parts by stage" className="mb-6">
              <p className="mb-2 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground tabular-nums">{activeParts.length}</span> active parts
              </p>
              <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
                {([
                  ["In design", inDesignParts.length],
                  ["Submitted", submittedParts.length],
                  ["Ready for fab", readyParts.length],
                  ["Manufacturing", manufacturingParts.length],
                ] as Array<[string, number]>).map(([label, value]) => (
                  <li key={label} className="bg-card p-4">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-1 font-heading text-2xl font-semibold tabular-nums [font-stretch:87.5%]">{value}</p>
                  </li>
                ))}
              </ol>
            </section>
            <Tabs defaultValue="parts" className="grid gap-4">
              <TabsList className="max-w-full overflow-x-auto">
                <TabsTrigger value="parts">Parts</TabsTrigger>
                <TabsTrigger value="systems">Systems</TabsTrigger>
                <TabsTrigger value="fab">Fab</TabsTrigger>
                <TabsTrigger value="orders">Orders</TabsTrigger>
              </TabsList>
              <TabsContent value="parts" className="grid gap-4">
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              <Button
                size="sm"
                variant={partsSubsystemFilter === "all" ? "default" : "outline"}
                onClick={() => setPartsSubsystemFilter("all")}
              >
                All
              </Button>
              {overview.subsystems.map((subsystem) => (
                <Button
                  key={subsystem._id}
                  size="sm"
                  variant={partsSubsystemFilter === subsystem._id ? "default" : "outline"}
                  onClick={() => setPartsSubsystemFilter(subsystem._id)}
                >
                  {subsystem.letter}
                </Button>
              ))}
            </div>
            <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b bg-muted/70 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Part number</th>
                    <th className="px-3 py-2 font-medium">Part name</th>
                    <th className="px-3 py-2 font-medium">Obsolete</th>
                    <th className="px-3 py-2 font-medium">System-Sub</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Drawn by</th>
                    <th className="px-3 py-2 font-medium">Qty</th>
                    <th className="px-3 py-2 font-medium">Material</th>
                    <th className="px-3 py-2 font-medium">Size/Profile</th>
                    <th className="px-3 py-2 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredParts.map((part) => (
                    <Fragment key={part._id}>
                      <tr className="border-b last:border-0 hover:bg-muted/50">
                        <td className="px-3 py-2 font-medium">
                          <Link to={`/parts/${part._id}`} className="hover:underline">
                            {part.partNumber ?? "Draft"}
                          </Link>
                        </td>
                        <td className="max-w-[260px] px-3 py-2">
                          <span className="line-clamp-2">{part.name}</span>
                        </td>
                        <td className="px-3 py-2">{part.status === "deprecated" ? "Y" : "N"}</td>
                        <td className="px-3 py-2">{subsystemName(overview.subsystems, part.subsystemId)}</td>
                        <td className="px-3 py-2"><StatusPill status={part.status} /></td>
                        <td className="px-3 py-2">{designerLabel(overview.designers, part.designedByProfileId)}</td>
                        <td className="px-3 py-2">{part.quantity}</td>
                        <td className="px-3 py-2">{catalogLabel(catalog, part.materialOptionId)}</td>
                        <td className="px-3 py-2">{part.sizeProfile || "None"}</td>
                        <td className="px-3 py-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setExpandedPartId(expandedPartId === part._id ? null : part._id)}
                          >
                            {expandedPartId === part._id ? "Close" : "Edit"}
                          </Button>
                        </td>
                      </tr>
                      {expandedPartId === part._id && (
                        <tr className="border-b bg-muted/30">
                          <td colSpan={10} className="px-3 py-4">
                            <form className="grid gap-3" onSubmit={(event) => saveInlinePart(event, part)}>
                              <div className="grid gap-3 lg:grid-cols-4">
                                <div className="grid gap-2 lg:col-span-2">
                                  <Label htmlFor={`part-name-${part._id}`}>Part name</Label>
                                  <Input id={`part-name-${part._id}`} name="name" defaultValue={part.name} required />
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-qty-${part._id}`}>Qty</Label>
                                  <Input id={`part-qty-${part._id}`} name="quantity" type="number" min={1} defaultValue={part.quantity} required />
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-kind-${part._id}`}>Kind</Label>
                                  <select id={`part-kind-${part._id}`} name="kind" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.kind}>
                                    <option value="part">Part</option>
                                    <option value="assembly">Assembly</option>
                                  </select>
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-priority-${part._id}`}>Priority</Label>
                                  <select id={`part-priority-${part._id}`} name="priority" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.priority}>
                                    {priorities.map((priority) => (
                                      <option key={priority} value={priority}>{priority}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-material-${part._id}`}>Material</Label>
                                  <select id={`part-material-${part._id}`} name="materialOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.materialOptionId ?? ""}>
                                    <option value="">None</option>
                                    {catalogOptionsFor("material").map((option) => (
                                      <option key={option._id} value={option._id}>{option.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-size-${part._id}`}>Size/Profile</Label>
                                  <Input id={`part-size-${part._id}`} name="sizeProfile" defaultValue={part.sizeProfile ?? ""} />
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-tool-${part._id}`}>Tool</Label>
                                  <select id={`part-tool-${part._id}`} name="toolOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.toolOptionId ?? ""}>
                                    <option value="">None</option>
                                    {catalogOptionsFor("tool").map((option) => (
                                      <option key={option._id} value={option._id}>{option.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-bit-${part._id}`}>Bit</Label>
                                  <select id={`part-bit-${part._id}`} name="bitSizeOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.bitSizeOptionId ?? ""}>
                                    <option value="">None</option>
                                    {catalogOptionsFor("bitSize").map((option) => (
                                      <option key={option._id} value={option._id}>{option.label}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid gap-2">
                                  <Label htmlFor={`part-storage-${part._id}`}>Storage</Label>
                                  <select id={`part-storage-${part._id}`} name="storageLocationOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.storageLocationOptionId ?? ""}>
                                    <option value="">None</option>
                                    {catalogOptionsFor("storageLocation").map((option) => (
                                      <option key={option._id} value={option._id}>{option.label}</option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div className="grid gap-3 lg:grid-cols-3">
                                <Input name="onshapeDocumentUrl" type="url" placeholder="Onshape doc URL" defaultValue={part.onshapeDocumentUrl} />
                                <Input name="onshapePartStudioUrl" type="url" placeholder="Part studio URL" defaultValue={part.onshapePartStudioUrl} />
                                <Input name="onshapeDrawingUrl" type="url" placeholder="Drawing URL" defaultValue={part.onshapeDrawingUrl} />
                              </div>
                              <Textarea name="notes" placeholder="Notes" defaultValue={part.notes} />
                              <Button type="submit" className="w-full sm:w-fit">
                                <SaveIcon data-icon="inline-start" aria-hidden="true" />
                                Save details
                              </Button>
                            </form>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-3 md:hidden">
              {filteredParts.map((part) => (
                <PartCard key={part._id} part={part} subsystems={overview.subsystems} catalog={catalog} />
              ))}
            </div>
            {filteredParts.length === 0 && <EmptyState>No parts match this filter.</EmptyState>}
              </TabsContent>
              <TabsContent value="systems">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {overview.subsystems.map((subsystem) => {
                    const parts = overview.parts.filter((part) => part.subsystemId === subsystem._id);
                    const fabParts = parts.filter(
                      (part) => part.status === "readyForFab" || part.status === "inManufacturing",
                    );
                    const transmissions = overview.transmissions.filter(
                      (transmission) => transmission.subsystemId === subsystem._id,
                    );

                    return (
                      <section key={subsystem._id} className="rounded-lg border bg-card p-4">
                        <div className="mb-3 flex items-start justify-between gap-3">
                          <div>
                            <h2 className="font-semibold">{subsystem.letter} - {subsystem.name}</h2>
                            <p className="text-sm text-muted-foreground">
                              Next {nextPartNumberPreview(subsystem.letter, subsystem.nextPartNumber)}
                            </p>
                          </div>
                          <span className="rounded-md border px-2 py-1 text-xs text-muted-foreground">
                            {parts.length}
                          </span>
                        </div>
                        <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
                          <div className="rounded-md bg-muted p-2">
                            <p className="text-lg font-semibold">{parts.filter((part) => part.status !== "deprecated").length}</p>
                            <p className="text-muted-foreground">active</p>
                          </div>
                          <div className="rounded-md bg-muted p-2">
                            <p className="text-lg font-semibold">{fabParts.length}</p>
                            <p className="text-muted-foreground">fab</p>
                          </div>
                          <div className="rounded-md bg-muted p-2">
                            <p className="text-lg font-semibold">{transmissions.length}</p>
                            <p className="text-muted-foreground">trans</p>
                          </div>
                        </div>
                        <div className="grid gap-2">
                          {parts.slice(0, 5).map((part) => (
                            <Link
                              key={part._id}
                              to={`/parts/${part._id}`}
                              className="rounded-md border p-2 text-sm transition-colors hover:bg-muted/50"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-medium">{part.partNumber ?? "Draft"}</span>
                                <span className="text-xs text-muted-foreground">Qty {part.quantity}</span>
                              </div>
                              <p className="mt-1 line-clamp-1 text-muted-foreground">{part.name}</p>
                            </Link>
                          ))}
                          {parts.length === 0 && <EmptyState>No parts in this subsystem.</EmptyState>}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </TabsContent>
              <TabsContent value="fab">
                <div className="grid gap-3">
                  {overview.manufacturing.map((part) => (
                    <div key={part._id} className="rounded-lg border bg-card p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <Link to={`/parts/${part._id}`} className="font-semibold hover:underline">
                            {part.partNumber ?? "Draft"} - {part.name}
                          </Link>
                          <p className="text-sm text-muted-foreground">
                            {subsystemName(overview.subsystems, part.subsystemId)} / {catalogLabel(catalog, part.materialOptionId)} / {part.sizeProfile || "No profile"}
                          </p>
                        </div>
                        <StatusPill status={part.status} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {part.status === "inDesign" && (
                          <Button size="sm" variant="outline" onClick={() => move(part._id, "submittedForReview")}>
                            Submit for review
                          </Button>
                        )}
                        {part.status === "submittedForReview" && canApprove && (
                          <Button size="sm" variant="outline" onClick={() => move(part._id, "readyForFab")}>
                            <CheckCircle2Icon data-icon="inline-start" aria-hidden="true" />
                            Approve
                          </Button>
                        )}
                        {part.status === "readyForFab" && canApprove && (
                          <Button size="sm" variant="outline" onClick={() => move(part._id, "inManufacturing")}>
                            <PlayIcon data-icon="inline-start" aria-hidden="true" />
                            Start
                          </Button>
                        )}
                        {part.status === "inManufacturing" && (
                          <Button size="sm" variant="outline" onClick={() => move(part._id, "manufactured")}>Manufactured</Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {overview.manufacturing.length === 0 && <EmptyState>No parts are ready for fab.</EmptyState>}
                </div>
              </TabsContent>
              <TabsContent value="orders">
                <div className="grid gap-3">
                  {overview.orders.map((order) => (
                    <div key={order._id} className="rounded-lg border bg-card p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2 className="font-semibold">{order.itemName}</h2>
                          <p className="text-sm text-muted-foreground">
                            {order.vendor || "No vendor"} / Qty {order.quantity}
                          </p>
                        </div>
                        <StatusPill status={order.status} />
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{order.reason}</p>
                    </div>
                  ))}
                  {overview.orders.length === 0 && <EmptyState>No order requests yet.</EmptyState>}
                  <Button asChild className="w-full sm:w-fit">
                    <Link to="/parts/orders">
                      <ShoppingCartIcon data-icon="inline-start" aria-hidden="true" />
                      New order
                    </Link>
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </>
        );
      }}
    </RequireSeason>
  );
}

function OptionButtons({
  options,
  value,
  onChange,
}: {
  options: Doc<"catalogOptions">[];
  value: Id<"catalogOptions"> | null;
  onChange: (value: Id<"catalogOptions"> | null) => void;
}) {
  return (
    <div className="grid gap-2 sm:flex sm:flex-wrap">
      <Button
        type="button"
        size="sm"
        className="w-full sm:w-auto"
        variant={value === null ? "default" : "outline"}
        onClick={() => onChange(null)}
      >
        None
      </Button>
      {options.filter((option) => option.isEnabled).map((option) => (
        <Button
          key={option._id}
          type="button"
          size="sm"
          className="w-full sm:w-auto"
          variant={value === option._id ? "default" : "outline"}
          onClick={() => onChange(option._id)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

export function GeneratePartRoute() {
  const navigate = useNavigate();
  const generateNumber = useMutation(api.parts.generateNumber);
  const saveDraft = useMutation(api.parts.saveDraft);
  const [subsystemId, setSubsystemId] = useState<Id<"subsystems"> | null>(null);
  const [kind, setKind] = useState<"part" | "assembly">("part");
  const [priority, setPriority] = useState<Priority>("normal");
  const [materialOptionId, setMaterialOptionId] = useState<Id<"catalogOptions"> | null>(null);
  const [toolOptionId, setToolOptionId] = useState<Id<"catalogOptions"> | null>(null);
  const [bitSizeOptionId, setBitSizeOptionId] = useState<Id<"catalogOptions"> | null>(null);
  const [storageLocationOptionId, setStorageLocationOptionId] = useState<Id<"catalogOptions"> | null>(null);
  const [submitMode, setSubmitMode] = useState<"draft" | "generate">("generate");

  return (
    <RequireSeason>
      {(overview, active, catalog) => {
        const enabledSubsystems = overview.subsystems.filter((subsystem) => subsystem.isEnabled);
        const selectedSubsystem = enabledSubsystems.find((subsystem) => subsystem._id === subsystemId) ?? enabledSubsystems[0];
        const activeSubsystemId = subsystemId ?? selectedSubsystem?._id ?? null;

        async function handleSubmit(event: FormEvent<HTMLFormElement>, mode: "draft" | "generate") {
          event.preventDefault();

          if (!activeSubsystemId) {
            toast.error("Create a subsystem before adding parts.");
            return;
          }

          const formData = new FormData(event.currentTarget);
          const payload = {
            seasonId: active.season!._id,
            subsystemId: activeSubsystemId,
            name: String(formData.get("name") ?? ""),
            kind,
            quantity: Number(formData.get("quantity") ?? 1),
            priority,
            materialOptionId,
            toolOptionId,
            bitSizeOptionId,
            sizeProfile: String(formData.get("sizeProfile") ?? ""),
            storageLocationOptionId,
            onshapeDocumentUrl: String(formData.get("onshapeDocumentUrl") ?? ""),
            onshapePartStudioUrl: String(formData.get("onshapePartStudioUrl") ?? ""),
            onshapeDrawingUrl: String(formData.get("onshapeDrawingUrl") ?? ""),
            notes: String(formData.get("notes") ?? ""),
            supersedesPartId: null,
          };

          try {
            const partId = mode === "generate"
              ? (await generateNumber({
                  seasonId: active.season!._id,
                  subsystemId: activeSubsystemId,
                  name: payload.name,
                })).partId
              : await saveDraft(payload);
            toast.success(mode === "generate" ? "Part number generated" : "Draft saved");
            navigate(`/parts/${partId}`);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not save part");
          }
        }

        return (
          <>
            <PageHeader
              title="Generate part"
              description="Create a canonical part number and add the part to the fab queue."
            />
            <form className="grid gap-5 lg:grid-cols-[1fr_320px]" onSubmit={(event) => handleSubmit(event, submitMode)}>
              <div className="grid gap-4 rounded-lg border bg-card p-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Part name</Label>
                  <Input id="name" name="name" required placeholder="Drive rail left" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="subsystemId">Subsystem</Label>
                  <select
                    id="subsystemId"
                    className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={activeSubsystemId ?? ""}
                    onChange={(event) => setSubsystemId(event.currentTarget.value as Id<"subsystems">)}
                    required
                  >
                    {enabledSubsystems.map((subsystem) => (
                      <option key={subsystem._id} value={subsystem._id}>
                        {subsystem.name} ({subsystem.letter})
                      </option>
                    ))}
                  </select>
                  {selectedSubsystem && (
                    <div className="rounded-md border bg-muted p-3 text-sm">
                      <p className="font-medium">
                        Next part number: {nextPartNumberPreview(selectedSubsystem.letter, selectedSubsystem.nextPartNumber)}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        {selectedSubsystem.letter} is the subsystem code for {selectedSubsystem.name}. The next number is reserved only when you generate the part.
                      </p>
                    </div>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label>Kind</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["part", "assembly"] as const).map((item) => (
                        <Button key={item} type="button" variant={kind === item ? "default" : "outline"} onClick={() => setKind(item)}>
                          {item}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="quantity">Quantity</Label>
                    <Input id="quantity" name="quantity" type="number" min={1} defaultValue={1} required />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="sizeProfile">Size/Profile</Label>
                  <Input id="sizeProfile" name="sizeProfile" placeholder='1/8" sheet, 2x1 tube, 5mm plate' />
                </div>
                <div className="grid gap-2">
                  <Label>Priority</Label>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    {priorities.map((item) => (
                      <Button
                        key={item}
                        type="button"
                        size="sm"
                        className="w-full sm:w-auto"
                        variant={priority === item ? "default" : "outline"}
                        onClick={() => setPriority(item)}
                      >
                        {item}
                      </Button>
                    ))}
                  </div>
                </div>
                {(["material", "tool", "bitSize", "storageLocation"] as const).map((kindName) => (
                  <div key={kindName} className="grid gap-2">
                    <Label>{kindName}</Label>
                    <OptionButtons
                      options={catalog.filter((option) => option.kind === kindName)}
                      value={
                        kindName === "material"
                          ? materialOptionId
                          : kindName === "tool"
                            ? toolOptionId
                            : kindName === "bitSize"
                              ? bitSizeOptionId
                              : storageLocationOptionId
                      }
                      onChange={
                        kindName === "material"
                          ? setMaterialOptionId
                          : kindName === "tool"
                            ? setToolOptionId
                            : kindName === "bitSize"
                              ? setBitSizeOptionId
                              : setStorageLocationOptionId
                      }
                    />
                  </div>
                ))}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="grid gap-2">
                    <Label htmlFor="onshapeDocumentUrl">Onshape doc</Label>
                    <Input id="onshapeDocumentUrl" name="onshapeDocumentUrl" type="url" placeholder="https://cad.onshape.com/..." />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="onshapePartStudioUrl">Part studio</Label>
                    <Input id="onshapePartStudioUrl" name="onshapePartStudioUrl" type="url" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="onshapeDrawingUrl">Drawing</Label>
                    <Input id="onshapeDrawingUrl" name="onshapeDrawingUrl" type="url" />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea id="notes" name="notes" placeholder="Setup, tolerances, or fabrication notes" />
                </div>
              </div>
              <aside className="h-fit rounded-lg border bg-card p-4">
                <h2 className="font-semibold">Design to fab</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Generate consumes the next subsystem number and marks the part ready for fab.
                </p>
                <div className="mt-4 grid gap-2">
                  <Button type="submit" variant="cta" onClick={() => setSubmitMode("generate")}>
                    <BadgePlusIcon data-icon="inline-start" aria-hidden="true" />
                    Generate part
                  </Button>
                  <Button type="submit" variant="outline" onClick={() => setSubmitMode("draft")}>
                    <SaveIcon data-icon="inline-start" aria-hidden="true" />
                    Save draft
                  </Button>
                </div>
              </aside>
            </form>
          </>
        );
      }}
    </RequireSeason>
  );
}

export function BomRoute() {
  return (
    <RequireSeason>
      {(overview, _active, catalog) => (
        <>
          <PageHeader title="BOM" description="Robot bill of materials separated by subsystem." />
          <div className="grid gap-4">
            {overview.subsystems.map((subsystem) => {
              const parts = overview.parts.filter((part) => part.subsystemId === subsystem._id);
              return (
                <section key={subsystem._id} className="rounded-lg border bg-card p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold">{subsystem.letter} - {subsystem.name}</h2>
                    <span className="text-sm text-muted-foreground">{parts.length} parts</span>
                  </div>
                  <div className="grid gap-2">
                    {parts.map((part) => (
                      <PartCard key={part._id} part={part} subsystems={overview.subsystems} catalog={catalog} />
                    ))}
                    {parts.length === 0 && <EmptyState>No BOM items in this subsystem.</EmptyState>}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </RequireSeason>
  );
}

export function SystemListRoute() {
  return (
    <RequireSeason>
      {(overview, _active, catalog) => (
        <>
          <PageHeader
            title="System list"
            description="Subsystem reference for every part, fab item, and transmission."
            action={
              <Button asChild variant="outline">
                <Link to="/parts">
                  <PlusIcon data-icon="inline-start" aria-hidden="true" />
                  New part
                </Link>
              </Button>
            }
          />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {overview.subsystems.map((subsystem) => {
              const parts = overview.parts.filter((part) => part.subsystemId === subsystem._id);
              const fabParts = parts.filter(
                (part) => part.status === "readyForFab" || part.status === "inManufacturing",
              );
              const transmissions = overview.transmissions.filter(
                (transmission) => transmission.subsystemId === subsystem._id,
              );

              return (
                <section key={subsystem._id} className="rounded-lg border bg-card p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{subsystem.letter} - {subsystem.name}</h2>
                      <p className="text-sm text-muted-foreground">
                        Next part {nextPartNumberPreview(subsystem.letter, subsystem.nextPartNumber)}
                      </p>
                    </div>
                    <span className="rounded-md border px-2 py-1 text-xs text-muted-foreground">
                      {parts.length} parts
                    </span>
                  </div>
                  <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-md bg-muted p-2">
                      <p className="text-lg font-semibold">{parts.filter((part) => part.status !== "deprecated").length}</p>
                      <p className="text-muted-foreground">active</p>
                    </div>
                    <div className="rounded-md bg-muted p-2">
                      <p className="text-lg font-semibold">{fabParts.length}</p>
                      <p className="text-muted-foreground">fab</p>
                    </div>
                    <div className="rounded-md bg-muted p-2">
                      <p className="text-lg font-semibold">{transmissions.length}</p>
                      <p className="text-muted-foreground">trans</p>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    {parts.slice(0, 8).map((part) => (
                      <Link
                        key={part._id}
                        to={`/parts/${part._id}`}
                        className="rounded-md border p-2 text-sm transition-colors hover:bg-muted/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium">{part.partNumber ?? "Draft"}</span>
                          <span className="text-xs text-muted-foreground">Qty {part.quantity}</span>
                        </div>
                        <p className="mt-1 line-clamp-1 text-muted-foreground">{part.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {catalogLabel(catalog, part.materialOptionId)}
                          {part.sizeProfile ? ` / ${part.sizeProfile}` : ""}
                        </p>
                      </Link>
                    ))}
                    {parts.length === 0 && <EmptyState>No parts in this subsystem.</EmptyState>}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </RequireSeason>
  );
}

/** Onshape tabs that released parts but don't have a subsystem yet. */
function OnshapeTabsCallout() {
  const pending = useQuery(api.onshape.pendingTabs, {});
  const assignTab = useMutation(api.onshape.assignTab);
  const [saving, setSaving] = useState<string | null>(null);

  if (!pending || pending.tabs.length === 0) {
    return null;
  }

  async function assign(documentId: string, elementId: string, subsystemId: string) {
    if (!subsystemId) return;
    setSaving(`${documentId}:${elementId}`);

    try {
      const result = await assignTab({ documentId, elementId, subsystemId: subsystemId as Id<"subsystems"> });
      toast.success(`Added ${result.linked} released part${result.linked === 1 ? "" : "s"} to the board`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save that subsystem");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40">
      <p className="font-semibold">Released in Onshape, waiting for a subsystem</p>
      <p className="mt-0.5 text-muted-foreground">
        Pick a subsystem once per Onshape tab. Future releases from that tab land on the board automatically.
      </p>
      <div className="mt-3 grid gap-2">
        {pending.tabs.map((tab) => {
          const key = `${tab.documentId}:${tab.elementId}`;

          return (
            <div key={key} className="flex flex-col gap-2 rounded-md border bg-card p-2 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {tab.team ? `${tab.team}: ` : ""}
                  {tab.names.join(", ")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {tab.count} released item{tab.count === 1 ? "" : "s"} ·{" "}
                  <a className="underline" href={tab.url} target="_blank" rel="noreferrer">
                    Open tab in Onshape
                  </a>
                </p>
              </div>
              <select
                aria-label="Subsystem for this Onshape tab"
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                defaultValue=""
                disabled={saving === key || pending.subsystems.length === 0}
                title={tab.team ? `${tab.team} Onshape classroom` : undefined}
                onChange={(event) => void assign(tab.documentId, tab.elementId, event.currentTarget.value)}
              >
                <option value="" disabled>
                  {pending.subsystems.length ? "Pick subsystem…" : "No active season"}
                </option>
                {pending.subsystems
                  .filter((choice) => !tab.team || choice.team === tab.team)
                  .map((choice) => (
                    <option key={choice.subsystemId} value={choice.subsystemId}>
                      {choice.label}
                    </option>
                  ))}
              </select>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ManufacturingRoute() {
  const { effectiveRoleView } = useUiStore();
  const updateStatus = useMutation(api.parts.updateStatus);
  const [groupBy, setGroupBy] = useState<"none" | "subsystem" | "machine">("none");
  const [sortBy, setSortBy] = useState<"priority" | "subsystem" | "machine" | "newest">("priority");
  const [draggedPartId, setDraggedPartId] = useState<Id<"parts"> | null>(null);
  const [dragTarget, setDragTarget] = useState<PartStatus | null>(null);

  return (
    <RequireSeason>
      {(overview, active, catalog) => {
        const effectiveRole = resolveEffectiveRole(active.profile.role, effectiveRoleView);
        const canApprove = canApproveParts(effectiveRole);
        const boardStatuses = [
          "inDesign",
          "submittedForReview",
          "readyForFab",
          "inManufacturing",
          "manufactured",
        ] as const;
        const priorityRank: Record<Priority, number> = {
          critical: 0,
          high: 1,
          normal: 2,
          low: 3,
        };
        const boardParts = overview.parts.filter((part) =>
          boardStatuses.includes(part.status as (typeof boardStatuses)[number]),
        );
        const groupLabel = (part: Doc<"parts">) => {
          if (groupBy === "subsystem") {
            return subsystemName(overview.subsystems, part.subsystemId);
          }

          if (groupBy === "machine") {
            return catalogLabel(catalog, part.toolOptionId) === "None"
              ? "Unassigned machine"
              : catalogLabel(catalog, part.toolOptionId);
          }

          return "All manufacturing work";
        };
        const sortedParts = [...boardParts].sort((a, b) => {
          if (sortBy === "priority") {
            return priorityRank[a.priority] - priorityRank[b.priority];
          }

          if (sortBy === "subsystem") {
            return subsystemName(overview.subsystems, a.subsystemId).localeCompare(
              subsystemName(overview.subsystems, b.subsystemId),
            );
          }

          if (sortBy === "machine") {
            return catalogLabel(catalog, a.toolOptionId).localeCompare(catalogLabel(catalog, b.toolOptionId));
          }

          return b._creationTime - a._creationTime;
        });
        const groupNames = [...new Set(sortedParts.map(groupLabel))];
        const draggedPart = draggedPartId
          ? boardParts.find((part) => part._id === draggedPartId) ?? null
          : null;
        const statusTone = (status: PartStatus) => {
          const tones: Partial<Record<PartStatus, { bar: string; column: string; count: string }>> = {
            inDesign: {
              bar: "bg-sky-500",
              column: "bg-sky-50/70 dark:bg-sky-950/20",
              count: "border-sky-200 bg-sky-100 text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200",
            },
            submittedForReview: {
              bar: "bg-amber-500",
              column: "bg-amber-50/70 dark:bg-amber-950/20",
              count: "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
            },
            readyForFab: {
              bar: "bg-emerald-500",
              column: "bg-emerald-50/70 dark:bg-emerald-950/20",
              count: "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
            },
            inManufacturing: {
              bar: "bg-blue-600",
              column: "bg-blue-50/70 dark:bg-blue-950/20",
              count: "border-blue-200 bg-blue-100 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
            },
            manufactured: {
              bar: "bg-violet-500",
              column: "bg-violet-50/70 dark:bg-violet-950/20",
              count: "border-violet-200 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200",
            },
          };

          return tones[status] ?? {
            bar: "bg-muted-foreground",
            column: "bg-muted/40",
            count: "border-border bg-muted text-muted-foreground",
          };
        };
        const priorityTone = (priority: Priority) => {
          const tones: Record<Priority, string> = {
            critical: "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200",
            high: "border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-200",
            normal: "border-border bg-muted text-muted-foreground",
            low: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200",
          };

          return tones[priority];
        };
        const canDropOnStatus = (targetStatus: PartStatus) => {
          if (!draggedPart || draggedPart.status === targetStatus) {
            return false;
          }

          if (draggedPart.status === "readyForFab" && targetStatus === "inManufacturing") {
            return true;
          }

          if (targetStatus === "readyForFab" || draggedPart.status === "readyForFab") {
            return canApprove;
          }

          if (targetStatus === "deprecated") {
            return canApprove;
          }

          if (["inManufacturing", "manufactured"].includes(targetStatus)) {
            return ["readyForFab", "inManufacturing", "manufactured"].includes(draggedPart.status);
          }

          return targetStatus === "inDesign" || targetStatus === "submittedForReview";
        };

        async function move(partId: Id<"parts">, status: PartStatus) {
          try {
            await updateStatus({ partId, status, note: "", storageLocationOptionId: null });
            toast.success("Status updated");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Status update failed");
          }
        }

        async function dropOnStatus(status: PartStatus) {
          if (!draggedPartId || !canDropOnStatus(status)) {
            setDragTarget(null);
            return;
          }

          await move(draggedPartId, status);
          setDraggedPartId(null);
          setDragTarget(null);
        }

        function PartKanbanCard({ part }: { part: Doc<"parts"> }) {
          return (
            <div
              draggable
              onDragStart={(event) => {
                setDraggedPartId(part._id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", part._id);
              }}
              onDragEnd={() => {
                setDraggedPartId(null);
                setDragTarget(null);
              }}
              className={cn(
                "relative overflow-hidden rounded-lg border bg-card p-3 pl-4 text-sm transition-all",
                "cursor-grab active:cursor-grabbing hover:-translate-y-0.5 hover:border-brand-aqua/60 hover:shadow-md",
                draggedPartId === part._id && "opacity-60",
              )}
            >
              <div className={cn("absolute inset-y-0 left-0 w-1", statusTone(part.status).bar)} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link to={`/parts/${part._id}`} className="font-semibold leading-tight hover:underline">
                    {part.partNumber ?? "Draft"}
                  </Link>
                  <p className="mt-0.5 line-clamp-2 leading-snug text-muted-foreground">
                    {part.name}
                    {part.onshapeRevision ? <span className="ml-1 text-xs">· Rev {part.onshapeRevision}</span> : null}
                  </p>
                </div>
                <span className={cn("shrink-0 rounded-md border px-2 py-0.5 text-xs", priorityTone(part.priority))}>
                  {part.priority}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
                <span className="rounded-md bg-muted px-2 py-1">{subsystemName(overview.subsystems, part.subsystemId)}</span>
                <span className="rounded-md bg-muted px-2 py-1">
                  {catalogLabel(catalog, part.toolOptionId) === "None" ? "No machine" : catalogLabel(catalog, part.toolOptionId)}
                </span>
                <span className="rounded-md bg-muted px-2 py-1">
                  {catalogLabel(catalog, part.materialOptionId)}{part.sizeProfile ? ` / ${part.sizeProfile}` : ""}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-2">
                {part.status === "inDesign" && (
                  <Button size="sm" className="h-8 text-xs" variant="outline" onClick={() => move(part._id, "submittedForReview")}>
                    Submit for review
                  </Button>
                )}
                {part.status === "submittedForReview" && (
                  <>
                    <Button size="sm" className="h-8 text-xs" variant="outline" onClick={() => move(part._id, "inDesign")}>
                      Pull back to design
                    </Button>
                    {canApprove && (
                      <Button size="sm" className="h-8 text-xs" variant="outline" onClick={() => move(part._id, "readyForFab")}>
                        <CheckCircle2Icon data-icon="inline-start" aria-hidden="true" />
                        Approve
                      </Button>
                    )}
                  </>
                )}
                {part.status === "readyForFab" && (
                  <Button size="sm" className="h-8 text-xs" variant="outline" onClick={() => move(part._id, "inManufacturing")}>
                    <PlayIcon data-icon="inline-start" aria-hidden="true" />
                    Claim
                  </Button>
                )}
                {part.status === "inManufacturing" && (
                  <Button size="sm" className="h-8 text-xs" variant="outline" onClick={() => move(part._id, "manufactured")}>
                    Manufactured
                  </Button>
                )}
              </div>
            </div>
          );
        }

        return (
          <>
            <PageHeader
              title="Manufacturing"
              description="Review, approval, and manufacturing status by subsystem or machine."
            />
            <OnshapeTabsCallout />
            <div className="mb-4 grid gap-3 rounded-lg border bg-card p-3 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="manufacturing-group">View</Label>
                <select
                  id="manufacturing-group"
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={groupBy}
                  onChange={(event) => setGroupBy(event.currentTarget.value as typeof groupBy)}
                >
                  <option value="none">All work</option>
                  <option value="subsystem">By subsystem</option>
                  <option value="machine">By machine</option>
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="manufacturing-sort">Sort cards</Label>
                <select
                  id="manufacturing-sort"
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.currentTarget.value as typeof sortBy)}
                >
                  <option value="priority">Priority</option>
                  <option value="subsystem">Subsystem</option>
                  <option value="machine">Machine</option>
                  <option value="newest">Newest</option>
                </select>
              </div>
            </div>
            <div className="grid gap-4">
              {groupNames.map((groupName) => {
                const groupParts = sortedParts.filter((part) => groupLabel(part) === groupName);

                return (
                  <section key={groupName} className="overflow-hidden rounded-lg border bg-card">
                    <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                      <h2 className="font-semibold">{groupName}</h2>
                      <span className="rounded-md border px-2 py-1 text-sm text-muted-foreground">{groupParts.length} parts</span>
                    </div>
                    <div className="flex gap-3 overflow-x-auto p-3">
                      {boardStatuses.map((status) => {
                        const columnParts = groupParts.filter((part) => part.status === status);
                        const isActiveDrop = dragTarget === status && canDropOnStatus(status);
                        const tone = statusTone(status);
                        const isLockedReadyColumn = status === "readyForFab" && !canApprove;

                        return (
                          <div
                            key={status}
                            onDragOver={(event) => {
                              if (!canDropOnStatus(status)) {
                                return;
                              }

                              event.preventDefault();
                              event.dataTransfer.dropEffect = "move";
                              setDragTarget(status);
                            }}
                            onDragLeave={() => {
                              if (dragTarget === status) {
                                setDragTarget(null);
                              }
                            }}
                            onDrop={(event) => {
                              event.preventDefault();
                              void dropOnStatus(status);
                            }}
                            className={cn(
                              "flex min-h-[31rem] w-[19rem] shrink-0 flex-col overflow-hidden rounded-md border bg-background transition-all",
                              tone.column,
                              isActiveDrop && "border-brand-aqua ring-2 ring-brand-aqua/40",
                            )}
                          >
                            <div className={cn("h-1.5", tone.bar)} />
                            <div className="flex items-center justify-between gap-2 border-b bg-background/80 px-3 py-2 backdrop-blur">
                              <h3 className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
                                {isLockedReadyColumn && <LockKeyholeIcon className="size-3.5 text-muted-foreground" aria-hidden="true" />}
                                {partStatusLabel(status)}
                              </h3>
                              <span className={cn("rounded-md border px-2 py-0.5 text-xs font-medium", tone.count)}>
                                {columnParts.length}
                              </span>
                            </div>
                            <div className="grid content-start gap-2 p-2.5">
                              {columnParts.map((part) => (
                                <PartKanbanCard key={part._id} part={part} />
                              ))}
                              {columnParts.length === 0 && (
                                <div
                                  className={cn(
                                    "rounded-lg border border-dashed bg-background/60 p-4 text-center text-xs text-muted-foreground",
                                    draggedPart && canDropOnStatus(status) && "border-brand-aqua text-foreground",
                                  )}
                                >
                                  {draggedPart && canDropOnStatus(status) ? "Drop to move" : "No parts"}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              {boardParts.length === 0 && <EmptyState>No manufacturing work is active.</EmptyState>}
            </div>
          </>
        );
      }}
    </RequireSeason>
  );
}

type TransmissionImport = {
  mechanism?: string;
  name?: string;
  ratio?: string;
  driverTeeth?: string;
  drivenTeeth?: string;
  beltTeeth?: string;
  centerDistance?: string;
};

function parseTransmissionUrl(value: string): TransmissionImport {
  if (!value.trim()) {
    return {};
  }

  try {
    const url = new URL(value);
    const params = new URLSearchParams(url.search);
    const hashQuery = url.hash.includes("?") ? url.hash.slice(url.hash.indexOf("?")) : url.hash.replace(/^#/, "");
    const hashParams = new URLSearchParams(hashQuery);
    const allParams = [params, hashParams];
    const first = (...keys: string[]) => {
      for (const source of allParams) {
        for (const key of keys) {
          const found = source.get(key);
          if (found) {
            return found;
          }
        }
      }
      return undefined;
    };

    const driverTeeth = first("driverTeeth", "driver", "smallPulleyTeeth", "smallTeeth", "inputTeeth", "motorTeeth");
    const drivenTeeth = first("drivenTeeth", "driven", "largePulleyTeeth", "largeTeeth", "outputTeeth");
    const ratio = first("ratio");
    const mechanism = first("mechanism", "title");

    return {
      mechanism,
      name: first("name", "label", "title"),
      ratio: ratio ?? calculatedRatio(driverTeeth, drivenTeeth),
      driverTeeth,
      drivenTeeth,
      beltTeeth: first("beltTeeth", "belt", "beltLength", "beltToothCount"),
      centerDistance: first("centerDistance", "center", "cc", "targetCenterDistance"),
    };
  } catch {
    return {};
  }
}

function calculatedRatio(driverTeeth?: string | number | null, drivenTeeth?: string | number | null) {
  const driver = Number(driverTeeth);
  const driven = Number(drivenTeeth);

  if (!driver || !driven) {
    return "";
  }

  return `${Number((driven / driver).toFixed(3))}:1`;
}

function setFormValue(form: HTMLFormElement | null, name: string, value: string | undefined) {
  if (!form || !value) {
    return;
  }

  const field = form.elements.namedItem(name);
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    field.value = value;
  }
}

export function TransmissionsRoute() {
  const upsert = useMutation(api.transmissions.upsert);
  const [subsystemId, setSubsystemId] = useState<Id<"subsystems"> | null>(null);

  return (
    <RequireSeason>
      {(overview, active) => {
        const selectedSubsystem =
          overview.subsystems.find((subsystem) => subsystem._id === subsystemId) ??
          overview.subsystems[0];
        const transmissionsBySubsystem = overview.subsystems
          .map((subsystem) => ({
            subsystem,
            transmissions: overview.transmissions
              .filter((transmission) => transmission.subsystemId === subsystem._id)
              .sort((a, b) =>
                `${a.mechanism ?? ""} ${a.name}`.localeCompare(`${b.mechanism ?? ""} ${b.name}`),
              ),
          }))
          .filter((group) => group.transmissions.length > 0);

        async function handleSubmit(event: FormEvent<HTMLFormElement>) {
          event.preventDefault();
          const form = event.currentTarget;
          const formData = new FormData(form);
          const subsystem = selectedSubsystem;

          if (!subsystem) {
            toast.error("Create a subsystem first.");
            return;
          }

          const driverTeeth = Number(formData.get("driverTeeth") || 0) || null;
          const drivenTeeth = Number(formData.get("drivenTeeth") || 0) || null;
          const ratio = String(formData.get("ratio") ?? "") || calculatedRatio(driverTeeth, drivenTeeth);

          try {
            await upsert({
              seasonId: active.season!._id,
              subsystemId: subsystem._id,
              mechanism: String(formData.get("mechanism") ?? ""),
              name: String(formData.get("name") ?? ""),
              ratio,
              driverTeeth,
              drivenTeeth,
              beltTeeth: Number(formData.get("beltTeeth") || 0) || null,
              centerDistance: String(formData.get("centerDistance") ?? ""),
              calculatorUrl: String(formData.get("calculatorUrl") ?? ""),
              notes: String(formData.get("notes") ?? ""),
            });
            form.reset();
            toast.success("Transmission saved");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not save transmission");
          }
        }

        return (
          <>
            <PageHeader title="Transmissions" description="Subsystem and mechanism reference for belts, chains, gears, and pivots." />
            <form className="mb-4 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={handleSubmit}>
              <div className="grid gap-2 sm:col-span-2 lg:col-span-4">
                <Label>Subsystem</Label>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {overview.subsystems.map((subsystem) => (
                    <Button
                      key={subsystem._id}
                      type="button"
                      size="sm"
                      variant={selectedSubsystem?._id === subsystem._id ? "default" : "outline"}
                      onClick={() => setSubsystemId(subsystem._id)}
                    >
                      {subsystem.letter}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="transmission-mechanism">Mechanism</Label>
                <Input id="transmission-mechanism" name="mechanism" placeholder="Intake pivot" required />
              </div>
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="transmission-name">Transmission</Label>
                <Input id="transmission-name" name="name" placeholder="15T motor pulley to 42T arm pulley" required />
              </div>
              <Input name="ratio" placeholder="1.5:1" />
              <Input name="driverTeeth" type="number" placeholder="Driver teeth" />
              <Input name="drivenTeeth" type="number" placeholder="Driven teeth" />
              <Input name="beltTeeth" type="number" placeholder="Belt teeth" />
              <Input name="centerDistance" placeholder="5 in" />
              <Input
                name="calculatorUrl"
                type="url"
                placeholder="https://www.reca.lc/..."
                className="lg:col-span-2"
                onBlur={(event) => {
                  const imported = parseTransmissionUrl(event.currentTarget.value);
                  setFormValue(event.currentTarget.form, "mechanism", imported.mechanism);
                  setFormValue(event.currentTarget.form, "name", imported.name);
                  setFormValue(event.currentTarget.form, "ratio", imported.ratio);
                  setFormValue(event.currentTarget.form, "driverTeeth", imported.driverTeeth);
                  setFormValue(event.currentTarget.form, "drivenTeeth", imported.drivenTeeth);
                  setFormValue(event.currentTarget.form, "beltTeeth", imported.beltTeeth);
                  setFormValue(event.currentTarget.form, "centerDistance", imported.centerDistance);
                }}
              />
              <Textarea name="notes" placeholder="Notes" className="sm:col-span-2 lg:col-span-3" />
              <Button type="submit">
                <SaveIcon data-icon="inline-start" aria-hidden="true" />
                Save
              </Button>
            </form>
            <div className="grid gap-3">
              {transmissionsBySubsystem.map(({ subsystem, transmissions }) => (
                <section key={subsystem._id} className="rounded-lg border bg-card p-3">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{subsystem.letter} - {subsystem.name}</h2>
                      <p className="text-sm text-muted-foreground">{transmissions.length} transmission references</p>
                    </div>
                  </div>
                  <div className="grid gap-2 lg:grid-cols-2">
                    {transmissions.map((transmission) => (
                      <div key={transmission._id} className="rounded-md border p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">{transmission.mechanism || "Unassigned mechanism"}</p>
                            <h3 className="mt-1 text-sm text-muted-foreground">{transmission.name}</h3>
                            <p className="mt-1 text-sm">
                              {transmission.ratio || calculatedRatio(transmission.driverTeeth, transmission.drivenTeeth) || "ratio TBD"}
                            </p>
                          </div>
                          {transmission.calculatorUrl && (
                            <Button size="icon" variant="outline" asChild>
                              <a href={transmission.calculatorUrl} target="_blank" rel="noreferrer">
                                <ExternalLinkIcon aria-hidden="true" />
                              </a>
                            </Button>
                          )}
                        </div>
                        <div className="mt-3 grid gap-2 text-sm text-muted-foreground sm:grid-cols-4">
                          <span>Driver {transmission.driverTeeth ?? "TBD"}</span>
                          <span>Driven {transmission.drivenTeeth ?? "TBD"}</span>
                          <span>Belt {transmission.beltTeeth ?? "TBD"}</span>
                          <span>Center {transmission.centerDistance || "TBD"}</span>
                        </div>
                        <p className="mt-2 text-sm text-muted-foreground">{transmission.notes || "No notes yet."}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {overview.transmissions.length === 0 && <EmptyState>No transmissions have been added.</EmptyState>}
            </div>
          </>
        );
      }}
    </RequireSeason>
  );
}

export function PartDetailRoute() {
  const { partId } = useParams();
  const detail = useQuery(api.parts.detail, partId ? { partId: partId as Id<"parts"> } : "skip");
  const { active, overview, catalog } = useSeasonData();
  const { effectiveRoleView } = useUiStore();
  const updatePart = useMutation(api.parts.update);
  const updateStatus = useMutation(api.parts.updateStatus);
  const addBomLink = useMutation(api.parts.addBomLink);

  if (!partId || !detail || !overview || !active?.profile) {
    return <LoadingState />;
  }

  if (!detail.part) {
    return <EmptyState>Part not found.</EmptyState>;
  }

  const part = detail.part;
  const effectiveRole = resolveEffectiveRole(active.profile.role, effectiveRoleView);
  const canApprove = canApproveParts(effectiveRole);
  const candidateChildren = overview.parts.filter((candidate) => candidate._id !== part._id);
  const catalogOptionsFor = (kind: Doc<"catalogOptions">["kind"]) =>
    catalog.filter((option) => option.kind === kind && option.isEnabled);
  const optionValue = (value: FormDataEntryValue | null) => {
    const optionId = String(value ?? "");
    return optionId ? optionId as Id<"catalogOptions"> : null;
  };

  async function move(status: PartStatus) {
    try {
      await updateStatus({ partId: part._id, status, note: "", storageLocationOptionId: null });
      toast.success("Status updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Status update failed");
    }
  }

  async function addChild(childPartId: Id<"parts">) {
    try {
      await addBomLink({ parentPartId: part._id, childPartId, quantity: 1, notes: "" });
      toast.success("BOM link added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add BOM link");
    }
  }

  async function savePart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    try {
      await updatePart({
        partId: part._id,
        name: String(formData.get("name") ?? ""),
        kind: String(formData.get("kind") ?? "part") as "part" | "assembly",
        quantity: Number(formData.get("quantity") ?? 1),
        priority: String(formData.get("priority") ?? "normal") as Priority,
        materialOptionId: optionValue(formData.get("materialOptionId")),
        toolOptionId: optionValue(formData.get("toolOptionId")),
        bitSizeOptionId: optionValue(formData.get("bitSizeOptionId")),
        sizeProfile: String(formData.get("sizeProfile") ?? ""),
        storageLocationOptionId: optionValue(formData.get("storageLocationOptionId")),
        onshapeDocumentUrl: String(formData.get("onshapeDocumentUrl") ?? ""),
        onshapePartStudioUrl: String(formData.get("onshapePartStudioUrl") ?? ""),
        onshapeDrawingUrl: String(formData.get("onshapeDrawingUrl") ?? ""),
        notes: String(formData.get("notes") ?? ""),
      });
      toast.success("Part details saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save part");
    }
  }

  return (
    <>
      <PageHeader
        title={`${part.partNumber ?? "Draft"} ${part.name}`}
        description={`${subsystemName(overview.subsystems, part.subsystemId)} lifecycle and BOM details.`}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <section className="grid gap-4">
          <div className="rounded-lg border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <StatusPill status={part.status} />
              <span className="text-sm text-muted-foreground">Qty {part.quantity}</span>
            </div>
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              <p>Material: {catalogLabel(catalog, part.materialOptionId)}</p>
              <p>Tool: {catalogLabel(catalog, part.toolOptionId)}</p>
              <p>Bit: {catalogLabel(catalog, part.bitSizeOptionId)}</p>
              <p>Size/Profile: {part.sizeProfile || "None"}</p>
              <p>Storage: {catalogLabel(catalog, part.storageLocationOptionId)}</p>
            </div>
            <Separator className="my-4" />
            <p className="text-sm text-muted-foreground">{part.notes || "No notes yet."}</p>
            <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
              {part.onshapeDocumentUrl && <Button size="sm" className="w-full sm:w-auto" variant="outline" asChild><a href={part.onshapeDocumentUrl} target="_blank" rel="noreferrer">Onshape doc</a></Button>}
              {part.onshapePartStudioUrl && <Button size="sm" className="w-full sm:w-auto" variant="outline" asChild><a href={part.onshapePartStudioUrl} target="_blank" rel="noreferrer">{part.onshapeRevision ? `Onshape Rev ${part.onshapeRevision}` : "Part studio"}</a></Button>}
              {part.onshapeDrawingUrl && <Button size="sm" className="w-full sm:w-auto" variant="outline" asChild><a href={part.onshapeDrawingUrl} target="_blank" rel="noreferrer">Drawing</a></Button>}
            </div>
          </div>
          <PartStepsPanel partId={part._id} />
          <form className="grid gap-4 rounded-lg border bg-card p-4" onSubmit={savePart}>
            <div>
              <h2 className="font-semibold">Edit part details</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Designers can update part metadata after a number has been generated.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="edit-name">Part name</Label>
                <Input id="edit-name" name="name" defaultValue={part.name} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-quantity">Quantity</Label>
                <Input id="edit-quantity" name="quantity" type="number" min={1} defaultValue={part.quantity} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-kind">Kind</Label>
                <select id="edit-kind" name="kind" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.kind}>
                  <option value="part">Part</option>
                  <option value="assembly">Assembly</option>
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-priority">Priority</Label>
                <select id="edit-priority" name="priority" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.priority}>
                  {priorities.map((priority) => (
                    <option key={priority} value={priority}>{priority}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-material">Material</Label>
                <select id="edit-material" name="materialOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.materialOptionId ?? ""}>
                  <option value="">None</option>
                  {catalogOptionsFor("material").map((option) => (
                    <option key={option._id} value={option._id}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-size-profile">Size/Profile</Label>
                <Input id="edit-size-profile" name="sizeProfile" defaultValue={part.sizeProfile ?? ""} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-tool">Tool</Label>
                <select id="edit-tool" name="toolOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.toolOptionId ?? ""}>
                  <option value="">None</option>
                  {catalogOptionsFor("tool").map((option) => (
                    <option key={option._id} value={option._id}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-bit">Bit size</Label>
                <select id="edit-bit" name="bitSizeOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.bitSizeOptionId ?? ""}>
                  <option value="">None</option>
                  {catalogOptionsFor("bitSize").map((option) => (
                    <option key={option._id} value={option._id}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-storage">Storage</Label>
                <select id="edit-storage" name="storageLocationOptionId" className="h-10 rounded-md border border-input bg-background px-3 text-sm" defaultValue={part.storageLocationOptionId ?? ""}>
                  <option value="">None</option>
                  {catalogOptionsFor("storageLocation").map((option) => (
                    <option key={option._id} value={option._id}>{option.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label htmlFor="edit-onshape-doc">Onshape doc</Label>
                <Input id="edit-onshape-doc" name="onshapeDocumentUrl" type="url" defaultValue={part.onshapeDocumentUrl} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-part-studio">Part studio</Label>
                <Input id="edit-part-studio" name="onshapePartStudioUrl" type="url" defaultValue={part.onshapePartStudioUrl} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-drawing">Drawing</Label>
                <Input id="edit-drawing" name="onshapeDrawingUrl" type="url" defaultValue={part.onshapeDrawingUrl} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-notes">Notes</Label>
              <Textarea id="edit-notes" name="notes" defaultValue={part.notes} />
            </div>
            <Button type="submit" className="w-full sm:w-fit">
              <SaveIcon data-icon="inline-start" aria-hidden="true" />
              Save changes
            </Button>
          </form>
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-semibold">Lifecycle</h2>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {partStatuses.map((status) => {
                const isManufacturingProgress = ["inManufacturing", "manufactured"].includes(status);
                const isApprovedForStudentControl = ["readyForFab", "inManufacturing", "manufactured"].includes(part.status);

                if (!canApprove && (status === "readyForFab" || status === "deprecated")) {
                  return null;
                }

                if (!canApprove && (status === "stored" || status === "onRobot")) {
                  return null;
                }

                if (!canApprove && isManufacturingProgress && !isApprovedForStudentControl) {
                  return null;
                }

                return (
                <Button
                  key={status}
                  size="sm"
                  className="w-full sm:w-auto"
                  variant={part.status === status ? "default" : "outline"}
                  onClick={() => move(status)}
                >
                  {status === "submittedForReview"
                    ? "Submit for review"
                    : status === "readyForFab"
                      ? "Approve for fab"
                      : partStatusLabel(status)}
                </Button>
                );
              })}
            </div>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-semibold">Events</h2>
            <div className="grid gap-2">
              {detail.events.map((event) => (
                <div key={event._id} className="rounded-md border p-2 text-sm">
                  <p className="font-medium">{event.eventType}</p>
                  <p className="text-muted-foreground">{event.note || `${event.fromStatus ?? ""} -> ${event.toStatus ?? ""}`}</p>
                </div>
              ))}
              {detail.events.length === 0 && <EmptyState>No events recorded.</EmptyState>}
            </div>
          </div>
        </section>
        <aside className="grid h-fit gap-4">
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-semibold">BOM children</h2>
            <div className="grid gap-2">
              {detail.children.map((link) => {
                const child = overview.parts.find((candidate) => candidate._id === link.childPartId);
                return (
                  <div key={link._id} className="rounded-md border p-2 text-sm">
                    {child?.partNumber ?? "Unknown"} - {child?.name ?? "Missing part"} x{link.quantity}
                  </div>
                );
              })}
              {detail.children.length === 0 && <EmptyState>No child parts linked.</EmptyState>}
            </div>
          </div>
          <div className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 font-semibold">Add child</h2>
            <div className="grid max-h-80 gap-2 overflow-auto">
              {candidateChildren.slice(0, 30).map((candidate) => (
                <Button
                  key={candidate._id}
                  size="sm"
                  variant="outline"
                  className="h-auto min-h-9 w-full justify-start whitespace-normal text-left"
                  onClick={() => addChild(candidate._id)}
                >
                  {candidate.partNumber ?? "Draft"} - {candidate.name}
                </Button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

/** Process steps for one part (Router -> Tap -> ...), with Set steps. */
function PartStepsPanel({ partId }: { partId: Id<"parts"> }) {
  const job = useQuery(api.shop.jobForPart, { partId });
  const setSteps = useMutation(api.shop.setSteps);
  const startJob = useMutation(api.shop.startJobForPart);
  const [editing, setEditing] = useState(false);

  if (job === undefined) return null;

  const remaining = job ? job.steps.filter((step) => step.status !== "done").map((step) => step.process).join(" -> ") : "";
  const canEdit = !job || job.status === "open";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const process = String(new FormData(event.currentTarget).get("process") ?? "");
    try {
      if (job && job.status === "open") await setSteps({ jobId: job.jobId, process });
      else await startJob({ partId, process });
      toast.success("Steps saved");
      setEditing(false);
    } catch (error) {
      toast.error(error instanceof Error ? (error.message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? error.message) : "Couldn't save");
    }
  }

  const icon = { waiting: "⬜", ready: "🟢", inProgress: "🔵", done: "✅" } as const;

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-semibold">Shop steps</h2>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={() => setEditing((value) => !value)}>
            {editing ? "Cancel" : job?.steps.length ? "Set steps" : "Add steps"}
          </Button>
        )}
      </div>
      {!job || job.steps.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {job ? "No process yet." : "Not in the shop queue."} Add steps like "Router -&gt; Deburr -&gt; Tap" to put it in the queue.
        </p>
      ) : (
        <ol className="grid gap-1 text-sm">
          {job.steps.map((step, index) => (
            <li key={step.stepId} className="flex flex-wrap items-center gap-2">
              <span className="w-5 text-muted-foreground">{index + 1}.</span>
              <span>{icon[step.status]}</span>
              <span className="font-medium">{step.process}</span>
              <span className="text-muted-foreground">
                {step.status === "done"
                  ? `Done${step.doneBy ? ` by ${step.doneBy}` : ""}`
                  : step.status === "inProgress"
                    ? `${step.claimedBy ?? "Someone"} is on it`
                    : step.statusLabel}
              </span>
            </li>
          ))}
        </ol>
      )}
      {job?.status === "canceled" && <p className="mt-2 text-xs text-muted-foreground">This job was replaced (new revision) or the part was moved by hand.</p>}
      {editing && (
        <form className="mt-3 flex gap-2" onSubmit={save}>
          <Input name="process" defaultValue={remaining} placeholder="Router -> Deburr -> Tap" aria-label="Steps in order" required />
          <Button type="submit" size="sm">Save</Button>
        </form>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        <Link className="underline" to="/parts/shop">Open the shop queue</Link>
      </p>
    </div>
  );
}

/** Admin: the machine/process list, material defaults, and the Slack List. */
function ProcessSettingsSection() {
  const settings = useQuery(api.shop.processSettings, {});
  const listStatus = useQuery(api.shop.listStatus, {});
  const upsertCatalog = useMutation(api.catalog.upsert);
  const setDefault = useMutation(api.shop.setProcessDefault);
  const createList = useAction(api.shopQueueSlack.createShopQueueList);
  const [creating, setCreating] = useState(false);

  if (!settings) return null;

  async function addProcess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await upsertCatalog({ kind: "tool", label: String(new FormData(form).get("label") ?? ""), isEnabled: true });
      form.reset();
      toast.success("Process added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't add it");
    }
  }

  async function removeProcess(label: string) {
    if (!window.confirm(`Remove ${label} from the process list? Steps already using it keep their name.`)) return;
    try {
      await upsertCatalog({ kind: "tool", label, isEnabled: false });
      toast.success(`${label} removed`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove it");
    }
  }

  async function removeMaterial(label: string) {
    if (!window.confirm(`Remove the material ${label}? Parts already using it keep it.`)) return;
    try {
      await upsertCatalog({ kind: "material", label, isEnabled: false });
      toast.success(`${label} removed`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't remove it");
    }
  }

  async function saveDefault(materialOptionId: string, process: string) {
    try {
      await setDefault({ materialOptionId: materialOptionId as Id<"catalogOptions">, process });
      toast.success("Default saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save");
    }
  }

  async function makeList() {
    if (listStatus && !window.confirm("Make a new Shop Queue list in Slack? The old list stops updating.")) return;
    setCreating(true);
    try {
      await createList({});
      toast.success("Shop Queue list created in Slack");
    } catch (error) {
      toast.error(error instanceof Error ? (error.message.match(/Uncaught Error:\s*([^\n]+)/)?.[1] ?? error.message) : "Couldn't create it");
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="rounded-lg border bg-card p-4 lg:col-span-2">
      <h2 className="font-semibold">Shop processes</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Designers type the steps in Onshape's <span className="font-medium">Process</span> property (e.g. "Router -&gt; Tap"). Parts
        released without one use their material's default below. Names match this list.
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {settings.processes.map((process) => (
          <span key={process.id} className="inline-flex items-center gap-1 rounded-md border bg-muted py-1 pl-2 pr-1 text-xs">
            {process.label}
            <button
              type="button"
              className="rounded px-1 text-muted-foreground hover:bg-background hover:text-foreground"
              aria-label={`Remove ${process.label}`}
              onClick={() => void removeProcess(process.label)}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <form className="mb-4 grid max-w-md grid-cols-[1fr_auto] gap-2" onSubmit={addProcess}>
        <Input name="label" placeholder="Add a machine or process (e.g. Tap, Powder coat)" required />
        <Button type="submit" size="icon" aria-label="Add process"><PlusIcon aria-hidden="true" /></Button>
      </form>

      <h3 className="mb-2 text-sm font-semibold">Default steps by material</h3>
      <div className="grid gap-2 md:grid-cols-2">
        {settings.materials.map((material) => (
          <form
            key={material.id}
            className="grid grid-cols-[120px_1fr_auto] items-center gap-2 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              void saveDefault(material.id, String(new FormData(event.currentTarget).get("process") ?? ""));
            }}
          >
            <span className="truncate">{material.label}</span>
            <Input name="process" defaultValue={material.steps.join(" -> ")} placeholder="Router -> Deburr" aria-label={`Default steps for ${material.label}`} />
            <div className="flex gap-1">
              <Button type="submit" size="sm" variant="outline">Save</Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove material ${material.label}`}
                onClick={() => void removeMaterial(material.label)}
              >
                ×
              </Button>
            </div>
          </form>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
        <span className="text-muted-foreground">
          Slack Shop Queue list: {listStatus ? "connected" : "not created yet"}
        </span>
        <Button size="sm" variant="outline" disabled={creating} onClick={() => void makeList()}>
          {creating ? "Creating…" : listStatus ? "Re-create list" : "Create list in Slack"}
        </Button>
      </div>
    </section>
  );
}

/** Quotes CSV cells and defuses spreadsheet formulas in names students typed. */
function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (typeof value !== "number" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(fileName: string, rows: Record<string, unknown>[]) {
  const header = rows.length ? Object.keys(rows[0]) : ["empty"];
  const csv = [header, ...rows.map((row) => header.map((key) => row[key]))]
    .map((row) => row.map(csvCell).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Admin: archive this team's season and start the next robot. */
function SeasonRolloverSection({ teamNumber }: { teamNumber: "5199" | "9271" }) {
  const data = useQuery(api.seasons.overview, { teamNumber });
  const startNewSeason = useMutation(api.seasons.startNewSeason);
  const convex = useConvex();
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  if (!data) {
    return null;
  }

  const current = data.current;
  const nextYear = (current?.year ?? new Date().getFullYear()) + 1;

  async function exportSeason(seasonId: Id<"seasons">) {
    try {
      const rows = await convex.query(api.seasons.exportSeason, { seasonId });
      const slug = `${rows.season.team}-${rows.season.name}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      downloadCsv(`${slug}-parts.csv`, rows.parts);
      downloadCsv(`${slug}-orders.csv`, rows.orders);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Export failed");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);

    try {
      const result = await startNewSeason({
        teamNumber,
        name: String(form.get("name") ?? ""),
        year: Number(form.get("year")),
        moveOrders: String(form.get("moveOrders") ?? "allOpen") as "allOpen" | "unplaced" | "none",
        copyBudgetCategories: form.get("copyBudgets") === "on",
        confirmTeamNumber: String(form.get("confirm") ?? ""),
      });
      setFormOpen(false);
      setDone(
        `Archived ${result.archived}. Copied ${result.subsystems} subsystems and ${result.budgetCategories} budget categories, moved ${result.movedOrders} orders.`,
      );
      toast.success("New season started");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't start the new season");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border bg-card p-4 lg:col-span-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Season ({teamNumber})</h2>
          {current ? (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{current.name}</span> · {current.parts} parts (
              {current.unfinishedParts} unfinished) · {current.subsystems} subsystems · {current.budgetCategories} budget
              categories · {current.unplacedOrders} requests not ordered yet · {current.inTransitOrders} orders on the way
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No active season.</p>
          )}
        </div>
        {current && !formOpen && (
          <Button variant="outline" onClick={() => setFormOpen(true)}>
            Start new season…
          </Button>
        )}
      </div>

      {done && (
        <div className="mb-3 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/40">
          <p>{done}</p>
          <p className="mt-1 text-muted-foreground">
            In Onshape, update this classroom's part number prefixes for the new year and set Next back to 1 (Classroom
            settings → Release management).
          </p>
        </div>
      )}

      {current && formOpen && (
        <form className="grid gap-3 rounded-md border p-3 text-sm" onSubmit={submit}>
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
            <div className="grid gap-1.5">
              <Label htmlFor="season-name">New season name</Label>
              <Input id="season-name" name="name" defaultValue={`${nextYear} Robot`} required maxLength={60} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="season-year">Year</Label>
              <Input id="season-year" name="year" type="number" defaultValue={nextYear} min={current.year} required />
            </div>
          </div>

          <fieldset className="grid gap-1.5">
            <legend className="mb-1 font-medium">Unfinished orders</legend>
            <label className="flex gap-2">
              <input type="radio" name="moveOrders" value="allOpen" defaultChecked />
              <span>
                Move requests and orders still on the way ({current.unplacedOrders + current.inTransitOrders}). Their cost
                counts toward the new season.
              </span>
            </label>
            <label className="flex gap-2">
              <input type="radio" name="moveOrders" value="unplaced" />
              <span>
                Move only requests not ordered yet ({current.unplacedOrders}). Orders on the way stay with {current.name} and
                won't show in Deliveries.
              </span>
            </label>
            <label className="flex gap-2">
              <input type="radio" name="moveOrders" value="none" />
              <span>Leave all orders with {current.name}.</span>
            </label>
          </fieldset>

          <label className="flex gap-2">
            <input type="checkbox" name="copyBudgets" defaultChecked />
            <span>Copy the {current.budgetCategories} budget categories (same names and amounts, spending starts at $0)</span>
          </label>

          <div className="rounded-md bg-muted p-2 text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Carries over:</span> subsystem letters and names (numbers start
              at 001), machines, materials, storage, vendor notes, people, training.
            </p>
            <p className="mt-1">
              <span className="font-medium text-foreground">Stays with {current.name}:</span> its {current.parts} parts
              {current.unfinishedParts ? ` (including ${current.unfinishedParts} unfinished)` : ""}, transmissions and
              Onshape subsystem picks. Download a CSV of it below any time.
            </p>
          </div>

          <div className="grid gap-1.5 sm:max-w-xs">
            <Label htmlFor="season-confirm">Type {teamNumber} to confirm</Label>
            <Input id="season-confirm" name="confirm" autoComplete="off" required />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Starting…" : `Archive ${current.name} and start the new season`}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="mt-3 grid gap-2">
        <p className="text-sm font-medium">Seasons</p>
        {[...(current ? [{ _id: current._id, name: current.name, year: current.year, active: true }] : []),
          ...data.archived.map((season) => ({ ...season, active: false }))].map((season) => (
          <div key={season._id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
            <span>
              {season.name} {season.active ? <span className="text-xs text-emerald-700 dark:text-emerald-400">· active</span> : <span className="text-xs text-muted-foreground">· archived</span>}
            </span>
            <Button size="sm" variant="outline" onClick={() => void exportSeason(season._id)}>
              Download CSV
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function AdminRoute() {
  const seedDefaults = useMutation(api.setup.seedDefaults);
  const upsertSubsystem = useMutation(api.subsystems.upsert);
  const upsertCatalog = useMutation(api.catalog.upsert);
  const updateRole = useMutation(api.profiles.updateRole);
  const profiles = useQuery(api.profiles.list, {});
  const { effectiveRoleView } = useUiStore();

  return (
    <RequireSeason>
      {(overview, active) => {
        const effectiveRole = resolveEffectiveRole(
          active.profile.role,
          effectiveRoleView,
        );

        if (!canManageAdmin(effectiveRole)) {
          return <EmptyState>Admin access required.</EmptyState>;
        }

        async function seed() {
          try {
            await seedDefaults({ teamNumber: active.season!.teamNumber ?? "5199" });
            toast.success("Defaults refreshed");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Seed failed");
          }
        }

        async function addSubsystem(event: FormEvent<HTMLFormElement>) {
          event.preventDefault();
          const form = event.currentTarget;
          const formData = new FormData(form);
          try {
            await upsertSubsystem({
              seasonId: active.season!._id,
              letter: String(formData.get("letter") ?? ""),
              name: String(formData.get("name") ?? ""),
              isEnabled: true,
            });
            form.reset();
            toast.success("Subsystem saved");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Subsystem failed");
          }
        }

        async function addCatalog(event: FormEvent<HTMLFormElement>) {
          event.preventDefault();
          const form = event.currentTarget;
          const formData = new FormData(form);
          try {
            await upsertCatalog({
              kind: "material",
              label: String(formData.get("label") ?? ""),
              isEnabled: true,
            });
            form.reset();
            toast.success("Catalog option saved");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Catalog failed");
          }
        }

        async function setRole(profileId: Id<"profiles">, role: Role, isActive: boolean) {
          try {
            await updateRole({ profileId, role, isActive });
            toast.success("Profile updated");
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Profile update failed");
          }
        }

        return (
          <>
            <PageHeader
              title="Admin"
              description="Manage team setup, subsystem letters, shop tags, and roles."
              action={<Button onClick={seed}><SettingsIcon data-icon="inline-start" aria-hidden="true" />Seed defaults</Button>}
            />
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-lg border bg-card p-4">
                <h2 className="mb-3 font-semibold">Subsystems</h2>
                <form className="mb-3 grid grid-cols-[80px_1fr_auto] gap-2" onSubmit={addSubsystem}>
                  <Input name="letter" placeholder="D" required />
                  <Input name="name" placeholder="Drivetrain" required />
                  <Button type="submit" size="icon"><PlusIcon aria-hidden="true" /></Button>
                </form>
                <div className="grid gap-2">
                  {overview.subsystems.map((subsystem) => (
                    <div key={subsystem._id} className="flex items-center justify-between rounded-md border p-2 text-sm">
                      <span>{subsystem.letter} - {subsystem.name}</span>
                      <span className={cn("text-xs", subsystem.isEnabled ? "text-muted-foreground" : "text-destructive")}>{subsystem.isEnabled ? "enabled" : "disabled"}</span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="rounded-lg border bg-card p-4">
                <h2 className="mb-3 font-semibold">Material tags</h2>
                <form className="mb-3 grid grid-cols-[1fr_auto] gap-2" onSubmit={addCatalog}>
                  <Input name="label" placeholder="Carbon fiber plate" required />
                  <Button type="submit" size="icon"><PlusIcon aria-hidden="true" /></Button>
                </form>
                <p className="text-sm text-muted-foreground">Additional tools, bits, and storage locations can use the same catalog mutation in a later UI pass.</p>
              </section>
              <ProcessSettingsSection />
              <SeasonRolloverSection teamNumber={active.season!.teamNumber ?? "5199"} />
              <section className="rounded-lg border bg-card p-4 lg:col-span-2">
                <h2 className="mb-3 font-semibold">Profiles</h2>
                <div className="grid gap-2">
                  {(profiles ?? []).map((profile) => (
                    <div key={profile._id} className="rounded-md border p-3">
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium">{profile.name}</p>
                          <p className="text-xs text-muted-foreground">{profile.email}</p>
                        </div>
                        <span className="text-sm">{profile.role}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {roles.map((role) => (
                          <Button key={role} size="sm" variant={profile.role === role ? "default" : "outline"} onClick={() => setRole(profile._id, role, profile.isActive)}>
                            {role}
                          </Button>
                        ))}
                        <Button size="sm" variant="outline" onClick={() => setRole(profile._id, profile.role, !profile.isActive)}>
                          {profile.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        );
      }}
    </RequireSeason>
  );
}
