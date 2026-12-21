import { useConvexAuth } from "@convex-dev/auth/react";
import { Authenticated, Unauthenticated, useMutation, useQuery } from "convex/react";
import { Award, Cpu, Pencil, Plus, ShieldCheck, Users, Wrench, type LucideIcon } from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import { EncoderBadgeToken } from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import { canManageBadges } from "@/lib/role-access";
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
    return { code: "Safety", icon: ShieldCheck, accent: "green" };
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
    return { code: "Mechanical", icon: Wrench, accent: "red" };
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
    return { code: "Electrical", icon: Cpu, accent: "amber" };
  }

  return { code: "Team", icon: Award, accent: "blue" };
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

  const loaded = badges !== undefined && awards !== undefined;
  const visibleBadges = (badges ?? []).filter((badge) => badge !== null);
  const earnedBadges = visibleBadges.filter((badge) => earnedAwards.has(badge._id));
  const lockedBadges = visibleBadges.filter((badge) => !earnedAwards.has(badge._id));
  const summary =
    !loaded || activeBadgeCount === 0
      ? "You earn these automatically as you finish training and tool sign-offs."
      : earnedBadgeCount === 0
        ? "None yet. Your first one arrives when you finish a training path or a tool sign-off."
        : earnedBadgeCount >= activeBadgeCount
          ? `All ${activeBadgeCount} earned. Nicely done.`
          : `${earnedBadgeCount} of ${activeBadgeCount} earned. The rest arrive as you finish training and tool sign-offs.`;

  const shelf = "grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4";

  function renderBadge(badge: (typeof visibleBadges)[number]) {
    const award = earnedAwards.get(badge._id);
    const token = badgeTokenMeta(badge.title, `${badge.description} ${badge.criteriaSummary}`);
    const requirements = [
      ...badge.requiredTracks.map((track) => track.title),
      ...badge.requiredEquipment.map((equipment) => equipment.name),
    ];

    return (
      <li key={badge._id} className="flex flex-col items-center text-center">
        <EncoderBadgeToken
          icon={token.icon}
          accent={token.accent}
          earned={Boolean(award)}
          size="lg"
        />
        <div className="mt-4 flex items-center gap-1">
          <h3 className="text-base leading-snug font-semibold">{badge.title}</h3>
          {canManageBadgeRecords && (
            <Button asChild variant="ghost" size="icon" className="size-7" aria-label={`Edit ${badge.title}`}>
              <Link to={`/badges/${badge._id}/edit`}>
                <Pencil className="size-3.5" />
              </Link>
            </Button>
          )}
        </div>
        {award ? (
          <p className="mt-1 text-sm text-muted-foreground">Earned {formatDate(award.earnedAt)}</p>
        ) : (
          <p className="mt-1 max-w-[26ch] text-sm leading-5 text-muted-foreground">
            {badge.criteriaSummary ||
              (requirements.length > 0 ? `Finish ${requirements.join(", ")}` : badge.description)}
          </p>
        )}
        {!badge.isActive && (
          <Badge variant="secondary" className="mt-2">
            Inactive
          </Badge>
        )}
      </li>
    );
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeading
        title="Your badges"
        description={summary}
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
        <div className="flex flex-col items-center py-10 text-center">
          <div className="flex flex-wrap items-center justify-center gap-5">
            <EncoderBadgeToken icon={ShieldCheck} accent="green" earned size="lg" />
            <EncoderBadgeToken icon={Wrench} accent="red" earned size="lg" />
            <EncoderBadgeToken icon={Cpu} accent="amber" earned={false} size="lg" />
          </div>
          <h2 className="mt-8 text-xl font-semibold">Sign in to see your badges</h2>
          <p className="mt-1.5 max-w-[44ch] text-[15px] leading-6 text-muted-foreground">
            Badges come from your own training and tool sign-offs.
          </p>
          <Button asChild variant="cta" className="mt-5">
            <Link to="/auth">Sign in</Link>
          </Button>
        </div>
      </Unauthenticated>

      <Authenticated>
        {!loaded && <ListSkeleton label="Loading badges" />}
        {loaded && visibleBadges.length === 0 && (
          <div className="py-10 text-center">
            <h2 className="text-xl font-semibold">No badges yet</h2>
            <p className="mt-1.5 text-[15px] text-muted-foreground">
              {canManageBadgeRecords
                ? "Create the first badge to start awarding achievements."
                : "A mentor will add the first badges soon."}
            </p>
          </div>
        )}
        {loaded && visibleBadges.length > 0 && (
          <div className="space-y-14 pt-2">
            {earnedBadges.length > 0 && <ul className={shelf}>{earnedBadges.map(renderBadge)}</ul>}
            {lockedBadges.length > 0 && (
              <section>
                {earnedBadges.length > 0 && (
                  <h2 className="mb-8 text-lg font-semibold">Still to earn</h2>
                )}
                <ul className={shelf}>{lockedBadges.map(renderBadge)}</ul>
              </section>
            )}
          </div>
        )}
      </Authenticated>
    </div>
  );
}
