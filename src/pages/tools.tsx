import { useConvexAuth } from "@convex-dev/auth/react";
import { Authenticated, Unauthenticated, useMutation, useQuery } from "convex/react";
import { CheckCircle2, ChevronRight, Lock, Plus, Search, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";

import { ModuleIconLens } from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  if (isLoading) {
    return <PageSkeleton />;
  }

  const summaryParts =
    visibleEquipment === undefined || search.trim() !== "" || totalCount === 0
      ? []
      : [
          readyCount === totalCount
            ? `Your badge works on all ${totalCount} tools.`
            : `Your badge works on ${readyCount} of ${totalCount} tools.`,
          needsAckCount > 0
            ? `${needsAckCount} ${needsAckCount === 1 ? "SOP" : "SOPs"} left to read.`
            : "",
          lockedCount > 0
            ? `${lockedCount} ${lockedCount === 1 ? "tool is" : "tools are"} locked out right now.`
            : "",
        ].filter(Boolean);
  const summary =
    summaryParts.length > 0
      ? summaryParts.join(" ")
      : "Read the SOP, pass the safety test, then get a hands-on check. After that your badge powers the tool.";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeading
        title="Shop tools"
        description={summary}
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
        <div className="flex flex-col items-center py-10 text-center">
          <ModuleIconLens icon={Wrench} accent="red" />
          <h2 className="mt-5 text-xl font-semibold">Sign in to see the shop tools</h2>
          <p className="mt-1.5 max-w-[44ch] text-[15px] leading-6 text-muted-foreground">
            Read SOPs, pass safety tests, and see which tools your badge can power.
          </p>
          <Button asChild variant="cta" className="mt-5">
            <Link to="/auth">Sign in</Link>
          </Button>
        </div>
      </Unauthenticated>

      <Authenticated>
        <div className="space-y-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-12 rounded-full pl-11"
              placeholder="Find a tool"
              aria-label="Find a tool by name, category or location"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          {visibleEquipment === undefined && <ListSkeleton label="Loading tools" />}

          {visibleEquipment?.length === 0 && (
            <div className="py-10 text-center">
              <h2 className="text-xl font-semibold">No tools found</h2>
              <p className="mt-1.5 text-[15px] text-muted-foreground">
                {search
                  ? `Nothing matches “${search}”.`
                  : isAdmin
                    ? "Add the first tool from the top of this page."
                    : "A mentor will add the shop tools soon."}
              </p>
            </div>
          )}

          {visibleEquipment !== undefined && visibleEquipment.length > 0 && (
            <ul className="chassis-panel divide-y divide-border/60 overflow-hidden rounded-[20px]">
              {visibleEquipment.map((item) => {
                const mySignOff = item.signOffs.find(
                  (signOff) => signOff.userId === viewer?.user._id,
                );
                const hasPassedSafetyTest = item.latestQuizAttempt?.status === "passed";
                const hasCompletedVideo = item.videoProgress?.status === "completed";
                const isSignedOff = mySignOff?.isCurrent ?? false;
                const isExpired = mySignOff?.isExpired ?? false;

                const nextStep = [
                  {
                    show: item.sopStatus.isPublished,
                    done: item.sopStatus.hasAcknowledged,
                    label: "Read the SOP",
                  },
                  { show: !!item.videoUrl, done: hasCompletedVideo, label: "Watch the training video" },
                  { show: !!item.quiz, done: hasPassedSafetyTest, label: "Pass the safety test" },
                  {
                    show: item.instructorApprovalRequired,
                    done: isSignedOff,
                    label: "Ask a mentor for a hands-on check",
                  },
                ].find((step) => step.show && !step.done);

                const status: { text: string; tone: "locked" | "ready" | "warn" | "next" } =
                  item.isLockedOut
                    ? { text: "Locked out", tone: "locked" }
                    : isSignedOff
                      ? {
                          text: mySignOff?.expiresAt
                            ? `Badge works until ${formatDate(mySignOff.expiresAt)}`
                            : "Badge works",
                          tone: "ready",
                        }
                      : isExpired
                        ? { text: "Sign-off expired, see a mentor", tone: "warn" }
                        : {
                            text: nextStep
                              ? `Next: ${nextStep.label.charAt(0).toLowerCase()}${nextStep.label.slice(1)}`
                              : item.sopStatus.isPublished
                                ? "Not signed off yet"
                                : "SOP not written yet",
                            tone: "next",
                          };

                return (
                  <li key={item._id}>
                    <Link
                      to={`/tools/${item._id}`}
                      className="group flex items-center gap-4 px-4 py-4 outline-none transition-colors hover:bg-primary/[0.04] focus-visible:bg-primary/[0.06] sm:px-5"
                    >
                      <ModuleIconLens
                        icon={item.isLockedOut ? Lock : isSignedOff ? CheckCircle2 : Wrench}
                        accent={item.isLockedOut ? "red" : isSignedOff ? "green" : "neutral"}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="flex flex-wrap items-center gap-2 text-base leading-snug font-semibold text-foreground">
                          {item.name}
                          {!item.isActive && <Badge variant="secondary">Inactive</Badge>}
                        </h2>
                        <p
                          className={cn(
                            "mt-0.5 text-sm",
                            status.tone === "locked"
                              ? "font-medium text-destructive"
                              : status.tone === "ready"
                                ? "font-medium text-success"
                                : status.tone === "warn"
                                  ? "font-medium text-warning"
                                  : "text-muted-foreground",
                          )}
                        >
                          {status.text}
                        </p>
                      </div>
                      {item.location && (
                        <span className="hidden shrink-0 text-sm text-muted-foreground sm:block">
                          {item.location}
                        </span>
                      )}
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Authenticated>
    </div>
  );
}
