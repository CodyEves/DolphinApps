import { useConvexAuth } from "@convex-dev/auth/react";
import { Authenticated, Unauthenticated, useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Plus,
  Search,
  Wrench,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import {
  BraunGrille,
  HardwareFader,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
} from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ListSkeleton, PageSkeleton } from "@/components/ui/skeleton";
import { isAdminRole } from "@/lib/role-access";
import { cn } from "@/lib/utils";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { api } from "@convex/_generated/api";

function formatDate(timestamp: number | undefined) {
  if (!timestamp) {
    return "";
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function ToolsPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const navigate = useNavigate();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const equipment = useQuery(api.equipment.listEquipment, isAuthenticated ? {} : "skip");
  const createEquipment = useMutation(api.equipment.createEquipment);
  const effectiveRole = useEffectiveRole(viewer?.profile.role);
  const isAdmin = isAdminRole(effectiveRole);

  const [search, setSearch] = useState("");

  const visibleEquipment = useMemo(() => {
    if (!equipment) {
      return undefined;
    }

    const term = search.trim().toLowerCase();

    return equipment
      .filter((item) => isAdmin || item.isActive)
      .filter(
        (item) =>
          !term ||
          item.name.toLowerCase().includes(term) ||
          item.category.toLowerCase().includes(term) ||
          (item.location ?? "").toLowerCase().includes(term),
      );
  }, [equipment, isAdmin, search]);

  async function handleCreateEquipment() {
    try {
      const equipmentId = await createEquipment({});
      toast.success("Tool added");
      navigate(`/tools/${equipmentId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to add tool");
    }
  }

  const readyCount =
    visibleEquipment?.filter((item) => {
      const mySignOff = item.signOffs.find(
        (signOff) => signOff.userId === viewer?.user._id,
      );

      return mySignOff?.isCurrent ?? false;
    }).length ?? 0;
  const needsAckCount =
    visibleEquipment?.filter(
      (item) => item.sopStatus.isPublished && !item.sopStatus.hasAcknowledged,
    ).length ?? 0;
  const lockedCount = visibleEquipment?.filter((item) => item.isLockedOut).length ?? 0;
  const totalCount = visibleEquipment?.length ?? 0;
  const readyPercent = totalCount > 0 ? Math.round((readyCount / totalCount) * 100) : 0;

  if (isLoading) {
    return <PageSkeleton />;
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeading
        title="Shop tools & interlocks"
        description="Read the SOP, pass the safety test, then get your hands-on sign-off. Your badge only powers a tool once you are signed off."
        actions={
          <Authenticated>
            {isAdmin && (
              <Button onClick={() => void handleCreateEquipment()}>
                <Plus className="size-4" />
                Add tool
              </Button>
            )}
          </Authenticated>
        }
      />

      <Unauthenticated>
        <Card className="overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <div className="flex items-center gap-2.5">
              <ModuleIconLens icon={Wrench} accent="red" size="sm" />
              <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
                Tool Interlock System
              </span>
            </div>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
          </div>
          <CardHeader className="justify-items-center px-6 py-7 text-center">
            <CardTitle>Sign in to load shop tools</CardTitle>
            <CardDescription>
              Sign in to read SOPs, pass safety tests, and see which tools your badge can power.
            </CardDescription>
            <div className="pt-2">
              <Button asChild variant="cta">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          </CardHeader>
        </Card>
      </Unauthenticated>

      <Authenticated>
        <div className="space-y-6">
          {/* OLED Tool Readiness Console */}
          {visibleEquipment !== undefined && (
            <section className="chassis-panel overflow-hidden rounded-[18px] p-5 sm:p-6">
              <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr] lg:items-center">
                <OledDisplay className="p-4 sm:p-5">
                  <div className="grid grid-cols-3 gap-3 divide-x divide-white/10">
                    <div className="space-y-1 pr-2">
                      <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
                        <StatusLamp state={readyCount > 0 ? "green" : "off"} size="xs" />
                        <span>Badge Ready</span>
                      </div>
                      <p className="font-mono text-2xl font-semibold text-[#34d399] tabular-nums">
                        {readyCount}
                        <span className="text-sm text-white/40">/{totalCount}</span>
                      </p>
                    </div>
                    <div className="space-y-1 pl-3 pr-2">
                      <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
                        <StatusLamp state={needsAckCount > 0 ? "amber" : "green"} size="xs" />
                        <span>SOPs Unread</span>
                      </div>
                      <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                        {String(needsAckCount).padStart(2, "0")}
                      </p>
                    </div>
                    <div className="space-y-1 pl-3">
                      <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
                        <StatusLamp state={lockedCount > 0 ? "red" : "off"} size="xs" />
                        <span>Locked Out</span>
                      </div>
                      <p
                        className={cn(
                          "font-mono text-2xl font-semibold tabular-nums",
                          lockedCount > 0 ? "text-[#f87171]" : "text-white/75",
                        )}
                      >
                        {String(lockedCount).padStart(2, "0")}
                      </p>
                    </div>
                  </div>
                </OledDisplay>

                <div className="space-y-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      className="pl-10"
                      placeholder="Search tools, category, or location..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  {totalCount > 0 && (
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
                        <span>SHOP FLOOR CLEARANCE</span>
                        <span>{readyPercent}%</span>
                      </div>
                      <HardwareFader
                        percent={readyPercent}
                        tone={readyPercent === 100 ? "green" : "blue"}
                        label={`${readyCount} of ${totalCount} tools signed off`}
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visibleEquipment === undefined && (
              <ListSkeleton className="md:col-span-2 xl:col-span-3" label="Loading tools" />
            )}

            {visibleEquipment?.length === 0 && (
              <Card className="md:col-span-2 xl:col-span-3">
                <CardHeader>
                  <CardTitle>No tools found</CardTitle>
                  <CardDescription>
                    {search
                      ? `No tool matches “${search}”.`
                      : "Admins can add the first tool from the top of this page."}
                  </CardDescription>
                </CardHeader>
              </Card>
            )}

            {visibleEquipment?.map((item) => {
              const mySignOff = item.signOffs.find(
                (signOff) => signOff.userId === viewer?.user._id,
              );
              const hasPassedSafetyTest = item.latestQuizAttempt?.status === "passed";
              const hasCompletedVideo = item.videoProgress?.status === "completed";
              const isSignedOff = mySignOff?.isCurrent ?? false;
              const isExpired = mySignOff?.isExpired ?? false;

              const lampState = item.isLockedOut
                ? "red"
                : isSignedOff
                  ? "green"
                  : isExpired
                    ? "amber"
                    : "off";

              return (
                <Link
                  key={item._id}
                  to={`/tools/${item._id}`}
                  className="te-key group flex h-full flex-col overflow-hidden rounded-[16px] text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {/* Top Interlock Status Strip */}
                  <div className="chassis-seam flex items-center justify-between gap-2 border-b px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <StatusLamp state={lampState} size="xs" />
                      <span className="font-mono text-[10.5px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
                        {item.isLockedOut
                          ? "LOCKED OUT"
                          : isSignedOff
                            ? "BADGE ACTIVE"
                            : isExpired
                              ? "EXPIRED"
                              : item.category || "SHOP TOOL"}
                      </span>
                    </div>
                    {item.isLockedOut ? (
                      <Badge variant="destructive">
                        <Lock className="size-3" />
                        Locked
                      </Badge>
                    ) : isSignedOff ? (
                      <Badge variant="success">
                        <CreditCard className="size-3" />
                        Badge works
                      </Badge>
                    ) : isExpired ? (
                      <Badge variant="warning">
                        <AlertTriangle className="size-3" />
                        Expired
                      </Badge>
                    ) : null}
                  </div>

                  {/* Tool Body */}
                  <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <ModuleIconLens
                        icon={Wrench}
                        accent={item.isLockedOut ? "red" : isSignedOff ? "green" : "neutral"}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <h2 className="font-heading text-base leading-snug font-semibold text-foreground">
                          {item.name}
                        </h2>
                        <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {item.description || item.category}
                        </p>
                      </div>
                    </div>

                    {item.location && (
                      <p className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                        <MapPin className="size-3.5 shrink-0" />
                        {item.location}
                      </p>
                    )}

                    <ul className="milled-recess grid gap-1.5 rounded-[10px] p-3 text-xs">
                      {[
                        {
                          show: true,
                          done: item.sopStatus.hasAcknowledged,
                          label: !item.sopStatus.isPublished ? "SOP not written yet" : "Read the SOP",
                        },
                        { show: !!item.videoUrl, done: hasCompletedVideo, label: "Watch the training video" },
                        { show: !!item.quiz, done: hasPassedSafetyTest, label: "Pass the safety test" },
                        { show: item.instructorApprovalRequired, done: isSignedOff, label: "Hands-on check with a mentor" },
                      ]
                        .filter((step) => step.show)
                        .map((step) => (
                          <li
                            key={step.label}
                            className={cn(
                              "flex items-center gap-2",
                              step.done ? "text-muted-foreground" : "text-foreground",
                            )}
                          >
                            {step.done ? (
                              <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-label="Done" />
                            ) : (
                              <StatusLamp state="off" size="xs" />
                            )}
                            <span>{step.label}</span>
                          </li>
                        ))}
                    </ul>

                    {!item.isActive && <Badge variant="secondary">Inactive</Badge>}

                    <p className="mt-auto border-t border-border/70 pt-3 font-mono text-[11px] text-muted-foreground">
                      {isSignedOff
                        ? mySignOff?.expiresAt
                          ? `SIGNED OFF · EXP ${formatDate(mySignOff.expiresAt)}`
                          : `SIGNED OFF · ${formatDate(mySignOff?.approvedAt)}`
                        : isExpired
                          ? "SIGN-OFF EXPIRED · SEE MENTOR"
                          : "NOT SIGNED OFF YET"}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </Authenticated>
    </div>
  );
}
