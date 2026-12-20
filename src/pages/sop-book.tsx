import {
  ArrowRight,
  BookOpenCheck,
  Briefcase,
  ChevronRight,
  Cog,
  Compass,
  Hammer,
  HandHeart,
  HardHat,
  Megaphone,
  PenTool,
  Search,
  TriangleAlert,
  Trophy,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";

import {
  BraunGrille,
  ModuleIconLens,
  OledDisplay,
  StatusLamp,
} from "@/components/hardware-ui";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  deptHref,
  findDepartment,
  findSop,
  searchSops,
  sopCatalog,
  sopDepartments,
  sopHref,
  sopsInDepartment,
  sopStyles,
  SOP_HOME,
  type SopEntry,
} from "@/lib/sop-book";
import { cn } from "@/lib/utils";

const deptIcons: Record<string, LucideIcon> = {
  "start-here": Compass,
  "shop-safety": HardHat,
  machines: Cog,
  design: PenTool,
  "electrical-software": Zap,
  "build-season": Hammer,
  competition: Trophy,
  "events-volunteering": HandHeart,
  business: Briefcase,
  "media-outreach": Megaphone,
  "people-program": Users,
};

function deptAccent(slug: string): "neutral" | "blue" | "red" | "green" | "amber" {
  if (slug === "shop-safety" || slug === "machines") return "red";
  if (slug === "start-here" || slug === "design") return "blue";
  if (slug === "electrical-software") return "amber";
  if (slug === "competition" || slug === "build-season") return "green";
  return "neutral";
}

export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
      {items.map((item, index) => (
        <span key={item.label} className="flex items-center gap-1">
          {index > 0 && <ChevronRight className="size-3.5 opacity-60" aria-hidden />}
          {item.href ? (
            <Link
              to={item.href}
              className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              {item.label}
            </Link>
          ) : (
            <span aria-current="page" className="font-medium text-foreground">
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}

function StatusBadges({ sop }: { sop: SopEntry }) {
  const approved = sop.status.toLowerCase() === "approved";

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {sop.hazards > 0 && (
        <Badge variant="destructive" title="Danger, warning and caution messages on this SOP">
          <TriangleAlert className="size-3" aria-hidden />
          {sop.hazards} hazard{sop.hazards === 1 ? "" : "s"}
        </Badge>
      )}
      <Badge variant={approved ? "success" : "warning"}>{sop.status}</Badge>
      <Badge variant="secondary" title={sopStyles[sop.style]}>
        {sop.style}
      </Badge>
      {sop.blanks > 0 && (
        <Badge variant="outline" title="Items on this page that still need team facts">
          {sop.blanks} to fill
        </Badge>
      )}
    </span>
  );
}

function SopCard({ sop, showDept = false }: { sop: SopEntry; showDept?: boolean }) {
  const approved = sop.status.toLowerCase() === "approved";

  return (
    <Link
      to={sopHref(sop)}
      className="te-key group flex h-full flex-col overflow-hidden rounded-[14px] text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45"
    >
      <span className="chassis-seam flex items-center justify-between gap-2 border-b px-4 py-2.5">
        <span className="flex items-center gap-2">
          <StatusLamp state={sop.hazards > 0 ? "red" : approved ? "green" : "amber"} size="xs" />
          <span className="font-mono text-xs tracking-wide text-muted-foreground">
            {sop.id}
            {showDept && <span className="font-sans"> · {sop.dept}</span>}
          </span>
        </span>
        <ArrowRight
          className="size-3.5 text-muted-foreground opacity-50 transition-all group-hover:translate-x-0.5 group-hover:text-foreground group-hover:opacity-100"
          aria-hidden
        />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-4 sm:p-5">
        <span className="font-heading text-[16.5px] leading-snug font-semibold text-foreground">
          {sop.title}
        </span>
        <span className="line-clamp-3 text-sm leading-6 text-muted-foreground">{sop.summary}</span>
      </span>
      <span className="border-t border-border/70 px-4 py-3 sm:px-5">
        <StatusBadges sop={sop} />
      </span>
    </Link>
  );
}

export function SopCatalogPage() {
  const [query, setQuery] = useState("");
  const results = searchSops(query);
  const searching = query.trim().length > 0;
  const approved = sopCatalog.filter((sop) => sop.status.toLowerCase() === "approved").length;
  const blanks = sopCatalog.reduce((sum, sop) => sum + sop.blanks, 0);
  const start = findSop("ORG-000");

  return (
    <div className="mx-auto max-w-[75rem] space-y-8">
      {/* OP-XY Obsidian Manual Header Console */}
      <section className="chassis-panel overflow-hidden rounded-[20px]">
        <div className="chassis-seam flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 sm:px-7">
          <div className="flex items-center gap-2.5">
            <StatusLamp state="green" size="xs" />
            <span className="font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Operations Manual // Teams 5199 · 9271
            </span>
          </div>
          <BraunGrille className="hidden h-5 w-24 rounded-[3px] sm:block" />
        </div>

        <div className="space-y-5 p-5 sm:p-7">
          <OledDisplay className="p-5 sm:p-6">
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-end">
              <div className="space-y-2.5">
                <p className="font-mono text-[11px] tracking-[0.08em] text-[#60a5fa] uppercase">
                  Standard Operating Procedures
                </p>
                <h1 className="max-w-[20ch] text-[1.875rem] leading-[1.1] font-semibold text-white sm:text-[2.5rem]">
                  How the Robot Dolphins run
                </h1>
                <p className="max-w-[60ch] text-sm leading-6 text-white/65 sm:text-[15px]">
                  Every process our team runs, written down so any member, or any team, can run it the same way. Anyone can
                  read these. Team members can sign in to suggest an edit.
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-4 lg:grid-cols-2 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                <div>
                  <dt className="font-mono text-[10.5px] text-white/45 uppercase">SOPs</dt>
                  <dd className="mt-0.5 font-mono text-2xl font-semibold text-white tabular-nums">
                    {sopCatalog.length}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10.5px] text-white/45 uppercase">Sections</dt>
                  <dd className="mt-0.5 font-mono text-2xl font-semibold text-white tabular-nums">
                    {sopDepartments.length}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10.5px] text-white/45 uppercase">Approved</dt>
                  <dd className="mt-0.5 font-mono text-2xl font-semibold text-[#34d399] tabular-nums">
                    {approved}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10.5px] text-white/45 uppercase">Blanks</dt>
                  <dd className="mt-0.5 font-mono text-2xl font-semibold text-[#fbbf24] tabular-nums">
                    {blanks}
                  </dd>
                </div>
              </dl>
            </div>
          </OledDisplay>

          <label className="block w-full">
            <span className="sr-only">Search the SOP book</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search SOPs: battery, scouting, sponsor, CNC..."
                className="h-12 rounded-[10px] pl-11 text-base"
                autoComplete="off"
              />
            </span>
          </label>
        </div>
      </section>

      <div>
        {searching ? (
          <section aria-live="polite">
            <h2 className="mb-4 text-lg">
              {results.length === 0
                ? "No SOPs match that search"
                : `${results.length} SOP${results.length === 1 ? "" : "s"} match`}
            </h2>
            {results.length === 0 ? (
              <p className="text-sm text-muted-foreground">Try a shorter word, or browse the sections below.</p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((sop) => (
                  <li key={sop.id}>
                    <SopCard sop={sop} showDept />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <>
            {start && (
              <Link
                to={sopHref(start)}
                className="te-key mb-7 flex items-center gap-4 rounded-[14px] p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45 sm:p-5"
              >
                <ModuleIconLens icon={Compass} accent="red" />
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-[15.5px] font-semibold">
                    New here? Start with {start.shortId}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    How this manual works, and how to suggest a change.
                  </span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            )}

            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                Manual Sections
              </h2>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {String(sopDepartments.length).padStart(2, "0")} DEPARTMENTS
              </span>
            </div>

            <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {sopDepartments.map((dept) => {
                const items = sopsInDepartment(dept.slug);
                const Icon = deptIcons[dept.slug] ?? BookOpenCheck;

                return (
                  <li key={dept.slug}>
                    <Link
                      to={deptHref(dept)}
                      className="te-key group flex h-full gap-4 rounded-[14px] p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45 sm:p-5"
                    >
                      <ModuleIconLens
                        icon={Icon}
                        accent={deptAccent(dept.slug)}
                        className="transition-transform duration-150 group-hover:scale-[1.04]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-heading text-[15.5px] leading-5 font-semibold">{dept.name}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {String(dept.number).padStart(2, "0")}
                          </span>
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{dept.blurb}</span>
                        <span className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] font-medium text-primary dark:text-[#60a5fa]">
                          {items.length} SOP{items.length === 1 ? "" : "s"}
                          <ArrowRight className="size-3" aria-hidden />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            <section className="chassis-panel mt-10 rounded-[16px] p-5 sm:p-6">
              <h2 className="mb-1 text-lg">SOP styles</h2>
              <p className="mb-4 text-sm text-muted-foreground">Each SOP uses the style that fits the work.</p>
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(sopStyles).map(([style, description]) => (
                  <div key={style} className="milled-recess rounded-[10px] p-3">
                    <dt className="font-mono text-xs font-semibold uppercase tracking-wide">{style}</dt>
                    <dd className="mt-1 text-xs leading-5 text-muted-foreground">{description}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <p className="mt-6 text-center text-xs text-muted-foreground">
              Other teams are welcome to copy and adapt any SOP in this book.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function SopDepartmentPage() {
  const { dept: deptParam } = useParams();
  const dept = findDepartment(deptParam);
  const sop = dept ? undefined : findSop(deptParam);

  if (!dept) {
    return sop ? <Navigate to={sopHref(sop)} replace /> : <SopNotFound />;
  }

  const items = sopsInDepartment(dept.slug);
  const Icon = deptIcons[dept.slug] ?? BookOpenCheck;

  return (
    <div className="mx-auto max-w-[75rem]">
      <Crumbs items={[{ label: "SOP Book", href: SOP_HOME }, { label: dept.name }]} />
      <header className="chassis-panel mb-7 flex items-center gap-4 rounded-[16px] p-5 sm:p-6">
        <ModuleIconLens icon={Icon} accent={deptAccent(dept.slug)} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
            Section {String(dept.number).padStart(2, "0")} · {items.length} SOP{items.length === 1 ? "" : "s"}
          </p>
          <h1 className="text-[1.625rem] leading-tight font-semibold sm:text-[1.875rem]">{dept.name}</h1>
          <p className="max-w-[65ch] text-sm leading-6 text-muted-foreground">{dept.blurb}.</p>
        </div>
        <BraunGrille className="hidden h-6 w-20 rounded-[3px] sm:block" />
      </header>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id}>
            <SopCard sop={item} />
          </li>
        ))}
      </ul>
      <DeptPager current={dept.slug} />
    </div>
  );
}

function DeptPager({ current }: { current: string }) {
  const index = sopDepartments.findIndex((dept) => dept.slug === current);
  const prev = sopDepartments[index - 1];
  const next = sopDepartments[index + 1];
  const linkClass =
    "te-key flex min-w-0 flex-1 flex-col gap-0.5 rounded-[12px] p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45";

  return (
    <nav aria-label="Other sections" className="mt-10 flex gap-3">
      {prev ? (
        <Link to={deptHref(prev)} className={linkClass}>
          <span className="font-mono text-[11px] text-muted-foreground uppercase">Previous section</span>
          <span className="truncate font-heading text-sm font-semibold">{prev.name}</span>
        </Link>
      ) : (
        <span className="flex-1" />
      )}
      {next ? (
        <Link to={deptHref(next)} className={cn(linkClass, "items-end text-right")}>
          <span className="font-mono text-[11px] text-muted-foreground uppercase">Next section</span>
          <span className="truncate font-heading text-sm font-semibold">{next.name}</span>
        </Link>
      ) : (
        <span className="flex-1" />
      )}
    </nav>
  );
}

export function SopNotFound() {
  return (
    <div className="mx-auto max-w-xl py-10 text-center">
      <h1 className="mb-2 text-2xl font-semibold">That SOP isn't in the book</h1>
      <p className="mb-6 text-muted-foreground">It may have moved to another section or been renumbered.</p>
      <Link to={SOP_HOME} className="font-semibold text-primary underline-offset-4 hover:underline dark:text-foreground">
        Browse the SOP book
      </Link>
    </div>
  );
}
