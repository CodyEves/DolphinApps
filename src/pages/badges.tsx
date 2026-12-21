import { useConvexAuth } from "@convex-dev/auth/react";
import { Authenticated, Unauthenticated, useMutation, useQuery } from "convex/react";
import { Award, Cpu, Pencil, Plus, ShieldCheck, Users, Wrench, type LucideIcon } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  BraunGrille,
  EncoderBadgeToken,
  HardwareFader,
  StatusLamp,
  StepLedStrip,
} from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ListSkeleton } from "@/components/ui/skeleton";
import { canManageBadges } from "@/lib/role-access";
import { cn } from "@/lib/utils";
import { useEffectiveRole } from "@/providers/role-preview-provider";
import { api } from "@convex/_generated/api";

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestamp));
}

function badgeTokenMeta(
  title?: string | null,
  description?: string | null,
): { code: string; icon: LucideIcon; accent: "blue" | "red" | "green" | "amber" } {
  const text = `${title ?? ""} ${description ?? ""}`.toLowerCase();

  if (
    text.includes("safe") ||
    text.includes("sop") ||
    text.includes("hazard") ||
    text.includes("ppe") ||
    text.includes("rookie") ||
    text.includes("onboard") ||
    text.includes("shop")
  ) {
    return { code: "SAFE", icon: ShieldCheck, accent: "green" };
  }

  if (
    text.includes("mech") ||
    text.includes("cad") ||
    text.includes("cnc") ||
    text.includes("mill") ||
    text.includes("lathe") ||
    text.includes("saw") ||
    text.includes("drill") ||
    text.includes("tool") ||
    text.includes("machin") ||
    text.includes("fab") ||
    text.includes("motor")
  ) {
    return { code: "MECH", icon: Wrench, accent: "red" };
  }

  if (
    text.includes("electr") ||
    text.includes("wire") ||
    text.includes("wiring") ||
    text.includes("code") ||
    text.includes("program") ||
    text.includes("control") ||
    text.includes("sensor") ||
    text.includes("battery") ||
    text.includes("can")
  ) {
    return { code: "ELEC", icon: Cpu, accent: "amber" };
  }

  return { code: "OPS", icon: Award, accent: "blue" };
}

export function BadgesPage() {
  const { isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const badges = useQuery(api.badges.listBadges, isAuthenticated ? {} : "skip");
  const awards = useQuery(api.badges.listMyBadgeAwards, isAuthenticated ? {} : "skip");
  const syncMyBadges = useMutation(api.badges.syncMyBadges);
  const effectiveRole = useEffectiveRole(viewer?.profile.role);
  const canManageBadgeRecords = canManageBadges(effectiveRole);
  const earnedAwards = new Map(awards?.map((award) => [award.badgeId, award]));
  const activeBadgeCount = badges?.filter((badge) => badge?.isActive).length ?? 0;
  const earnedBadgeCount =
    badges?.filter((badge) => badge && earnedAwards.has(badge._id)).length ?? 0;
  const earnedPercent =
    activeBadgeCount > 0 ? Math.round((earnedBadgeCount / activeBadgeCount) * 100) : 0;

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    void syncMyBadges({})
      .then((awardedBadgeIds) => {
        if (awardedBadgeIds.length > 0) {
          toast.success(
            awardedBadgeIds.length === 1
              ? "New badge awarded"
              : `${awardedBadgeIds.length} new badges awarded`,
          );
        }
      })
      .catch(() => undefined);
  }, [isAuthenticated, syncMyBadges]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeading
        title="Your badges"
        description="Machined qualification tokens awarded automatically when you finish training and tool sign-offs."
        actions={
          <Authenticated>
            {canManageBadgeRecords && (
              <>
                <Button asChild variant="outline">
                  <Link to="/badges/awards">
                    <Users className="size-4" />
                    View awards
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/badges/new">
                    <Plus className="size-4" />
                    Create badge
                  </Link>
                </Button>
              </>
            )}
          </Authenticated>
        }
      />

      <Unauthenticated>
        <Card className="chassis-panel overflow-hidden rounded-[18px] p-0">
          <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
            <span className="font-mono text-xs tracking-[0.08em] text-muted-foreground uppercase">
              Anodized Qualification Tokens
            </span>
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
          </div>
          <div className="milled-recess mx-6 mt-6 flex flex-wrap items-center justify-center gap-6 rounded-[14px] px-6 py-7">
            <EncoderBadgeToken icon={ShieldCheck} accent="green" earned />
            <EncoderBadgeToken icon={Wrench} accent="red" earned />
            <EncoderBadgeToken icon={Cpu} accent="amber" earned={false} />
            <EncoderBadgeToken icon={Award} accent="blue" earned={false} />
          </div>
          <CardHeader className="justify-items-center px-6 py-6 text-center">
            <CardTitle>Sign in to load badges</CardTitle>
            <CardDescription>
              Badge progress is tied to your training and equipment records.
            </CardDescription>
            <div className="pt-2">
              <Button asChild className="te-key-red border-0">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
          </CardHeader>
        </Card>
      </Unauthenticated>

      <Authenticated>
        <div className="space-y-6">
          {badges !== undefined && awards !== undefined && activeBadgeCount > 0 && (
            <section className="chassis-panel rounded-[18px] p-5 sm:p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusLamp state={earnedBadgeCount > 0 ? "green" : "off"} size="xs" />
                    <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                      Qualification Rack
                    </span>
                  </div>
                  <p className="font-heading text-2xl font-semibold tabular-nums">
                    {earnedBadgeCount} of {activeBadgeCount} tokens earned
                  </p>
                </div>
                <div className="w-full space-y-2 sm:max-w-xs">
                  <div className="flex justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
                    <span>PROGRESS</span>
                    <span>{earnedPercent}%</span>
                  </div>
                  <HardwareFader
                    percent={earnedPercent}
                    tone="green"
                    label={`${earnedBadgeCount} of ${activeBadgeCount} badges earned`}
                  />
                  <StepLedStrip percent={earnedPercent} steps={10} />
                </div>
              </div>
            </section>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {badges === undefined && (
              <ListSkeleton className="md:col-span-2 xl:col-span-3" label="Loading badges" />
            )}
            {badges?.length === 0 && (
              <Card className="md:col-span-2 xl:col-span-3">
                <CardHeader>
                  <CardTitle>No badges yet</CardTitle>
                  <CardDescription>
                    Admins and mentors can create the first badge to start awarding achievements.
                  </CardDescription>
                </CardHeader>
              </Card>
            )}
            {badges?.map((badge) => {
              if (!badge) {
                return null;
              }

              const award = earnedAwards.get(badge._id);
              const isEarned = Boolean(award);
              const token = badgeTokenMeta(badge.title, `${badge.description} ${badge.criteriaSummary}`);

              return (
                <Card
                  key={badge._id}
                  className={cn(
                    "chassis-panel flex flex-col overflow-hidden rounded-[16px] p-0",
                    isEarned && "ring-1 ring-primary/35",
                  )}
                >
                  <div className="chassis-seam flex items-center justify-between border-b px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <StatusLamp state={isEarned ? "green" : "off"} size="xs" />
                      <span className="font-mono text-[10.5px] font-medium tracking-[0.07em] text-muted-foreground uppercase">
                        {token.code}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {award ? (
                        <span className="font-mono text-[10.5px] font-semibold tracking-[0.05em] text-success uppercase">
                          EARNED · {formatDate(award.earnedAt)}
                        </span>
                      ) : (
                        <span className="font-mono text-[10.5px] tracking-[0.05em] text-muted-foreground uppercase">
                          OPEN
                        </span>
                      )}
                      {canManageBadgeRecords && (
                        <Button asChild variant="ghost" size="icon" className="size-7" aria-label="Edit badge">
                          <Link to={`/badges/${badge._id}/edit`}>
                            <Pencil className="size-3.5" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-4 px-5 pt-5 pb-4">
                    <EncoderBadgeToken
                      icon={token.icon}
                      accent={token.accent}
                      earned={isEarned}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CardTitle className="text-base leading-snug">{badge.title}</CardTitle>
                        {!badge.isActive && <Badge variant="secondary">Inactive</Badge>}
                      </div>
                      <CardDescription className="text-sm leading-5">
                        {badge.description}
                      </CardDescription>
                    </div>
                  </div>

                  <CardContent className="mt-auto space-y-3 border-t border-border/70 px-5 py-3.5">
                    {badge.criteriaSummary && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {badge.criteriaSummary}
                      </p>
                    )}
                    {(badge.requiredTracks.length > 0 || badge.requiredEquipment.length > 0) && (
                      <div className="flex flex-wrap gap-1.5">
                        {badge.requiredTracks.map((track) => (
                          <Badge key={track._id} variant="secondary" className="text-xs">
                            {track.title}
                          </Badge>
                        ))}
                        {badge.requiredEquipment.map((equipment) => (
                          <Badge key={equipment._id} variant="outline" className="text-xs">
                            {equipment.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </Authenticated>
    </div>
  );
}
