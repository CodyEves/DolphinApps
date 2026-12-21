// Orders: request → approve → vendor cart → mark placed → received.
// Workflow ideas borrowed from Gearbox's Orders app (FRC 1648 / G3), rebuilt
// for Dolphin Apps. Rules shared with the backend live in convex/lib/orderDomain.ts.

import { useAction, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  CheckIcon,
  ClipboardCopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  PackageCheckIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  ShoppingCartIcon,
  TruckIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import {
  type OrderPriority,
  formatMoney,
  isMcMaster,
  lineCost,
  lineEstimate,
  mcmasterPasteList,
  mustPlaceToday,
  comparePriority,
  orderPriorities,
  orderPriorityLabels,
  plainCartList,
  shippingLooksMissing,
  vendorFromUrl,
  vendorKey,
} from "@convex/lib/orderDomain";
import { OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { canAdvanceOrders, orderStatusLabel } from "@/lib/parts-domain";
import { resolveEffectiveRole } from "@/lib/parts-roles";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/use-ui-store";
import { EmptyState, PageHeader, RequireSeason, type OverviewData, type ReadyActiveContext } from "./parts-app";

type Board = FunctionReturnType<typeof api.orderRequests.board>;
type Order = Doc<"orderRequests">;
type OrderStatus = Order["status"];

const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

const statusGroups: { value: string; label: string; statuses: OrderStatus[] }[] = [
  { value: "all", label: "All", statuses: [] },
  { value: "pending", label: "Pending", statuses: ["requested"] },
  { value: "approved", label: "Approved", statuses: ["approved"] },
  { value: "ordered", label: "Ordered", statuses: ["ordered", "backordered"] },
  { value: "received", label: "Received", statuses: ["delivered"] },
  { value: "closed", label: "Denied or canceled", statuses: ["denied", "canceled"] },
];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Convex errors arrive as "[CONVEX M(...)] [Request ID: ...] Server Error Uncaught Error: <message> at ...". */
function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const uncaught = message.match(/Uncaught Error:\s*([^\n]+?)(?:\s+at\s|\n|$)/);
  return (uncaught?.[1] ?? message).trim();
}

function requesterName(board: Board, order: Order) {
  return (order.requestedByProfileId && board.names[order.requestedByProfileId]) || order.requesterName || "Team member";
}

function money(value: number) {
  return formatMoney(value);
}

function optionalNumber(value: FormDataEntryValue | null) {
  const text = String(value ?? "").trim();

  if (!text) {
    return null;
  }

  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

/** <input type="date"> value → local noon, so the date never shifts across time zones. */
function dateInputToTimestamp(value: FormDataEntryValue | null) {
  const text = String(value ?? "");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }

  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day, 12).getTime();
}

function timestampToDateInput(timestamp: number | undefined) {
  if (!timestamp) {
    return "";
  }

  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function shortDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it by hand.");
  }
}

function statusVariant(status: OrderStatus) {
  switch (status) {
    case "requested":
      return "warning" as const;
    case "approved":
      return "default" as const;
    case "ordered":
    case "backordered":
      return "outline" as const;
    case "delivered":
      return "success" as const;
    default:
      return "secondary" as const;
  }
}

function PriorityBadge({ order }: { order: Pick<Order, "priority" | "needBy" | "status"> }) {
  const open = order.status === "requested" || order.status === "approved";

  if (open && mustPlaceToday(order)) {
    return <Badge variant="destructive">Place today</Badge>;
  }

  if (order.priority && order.priority !== "normal") {
    return (
      <Badge variant={order.priority === "blocking" ? "destructive" : order.priority === "high" ? "warning" : "secondary"}>
        {orderPriorityLabels[order.priority]}
      </Badge>
    );
  }

  return null;
}

/** What the Slack form left out, so a mentor can check before approving. */
function OrderFlags({ order }: { order: Order }) {
  if (!order.flags?.length && order.source !== "slackWorkflow") {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      {order.source === "slackWorkflow" && (
        <Badge variant="secondary">Slack form{order.requestedTeam ? ` · ${order.requestedTeam}` : ""}</Badge>
      )}
      {order.flags?.map((flag) => (
        <Badge key={flag} variant="warning">{flag}</Badge>
      ))}
    </div>
  );
}

function sortForAction(a: Order, b: Order) {
  const today = Number(mustPlaceToday(b)) - Number(mustPlaceToday(a));

  if (today !== 0) {
    return today;
  }

  const priority = comparePriority(a.priority, b.priority);

  if (priority !== 0) {
    return priority;
  }

  return (a.needBy ?? Infinity) - (b.needBy ?? Infinity) || a.requestedAt - b.requestedAt;
}

function Section({ title, description, action, children }: { title: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="chassis-panel rounded-[16px] p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function OrdersPage() {
  return (
    <RequireSeason>
      {(overview, active) => <OrdersBoard overview={overview} active={active} />}
    </RequireSeason>
  );
}

function OrdersBoard({ overview, active }: { overview: OverviewData; active: ReadyActiveContext }) {
  const seasonId = active.season!._id;
  const board = useQuery(api.orderRequests.board, { seasonId });
  const { effectiveRoleView } = useUiStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const effectiveRole = resolveEffectiveRole(active.profile.role, effectiveRoleView);
  const canApprove = Boolean(board?.canApprove) && canAdvanceOrders(effectiveRole);
  const requestedTab = searchParams.get("tab") ?? "requests";
  const staffTabs = new Set(["approvals", "carts"]);
  const tab = !canApprove && staffTabs.has(requestedTab) ? "requests" : requestedTab;

  if (!board) {
    return <EmptyState>Loading orders…</EmptyState>;
  }

  const pending = board.orders.filter((order) => order.status === "requested");
  const approved = board.orders.filter((order) => order.status === "approved");
  const inTransit = board.orders.filter((order) => order.status === "ordered" || order.status === "backordered");

  function setTab(value: string) {
    const next = new URLSearchParams(searchParams);
    next.set("tab", value);
    setSearchParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Orders"
        description="Request parts, mentors approve them, carts group them by vendor, and whoever opens the box marks it received."
        action={
          <Button variant="cta" onClick={() => setTab("new")}>
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            New request
          </Button>
        }
      />
      <OledDisplay className="mb-5 p-4">
        <div className="grid grid-cols-3 gap-4 divide-x divide-white/10">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
              <StatusLamp state={pending.length > 0 ? "amber" : "off"} size="xs" />
              Pending Approval
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#fbbf24] tabular-nums">
              {String(pending.length).padStart(2, "0")}
            </p>
          </div>
          <div className="pl-4">
            <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
              <StatusLamp state={approved.length > 0 ? "blue" : "off"} size="xs" />
              Ready in Carts
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#60a5fa] tabular-nums">
              {String(approved.length).padStart(2, "0")}
            </p>
          </div>
          <div className="pl-4">
            <p className="flex items-center gap-1.5 font-mono text-[10.5px] text-white/45 uppercase">
              <StatusLamp state={inTransit.length > 0 ? "green" : "off"} size="xs" />
              In Transit
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#34d399] tabular-nums">
              {String(inTransit.length).padStart(2, "0")}
            </p>
          </div>
        </div>
      </OledDisplay>
      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="requests">Requests</TabsTrigger>
          <TabsTrigger value="new">New request</TabsTrigger>
          {canApprove && (
            <TabsTrigger value="approvals">
              Approvals{pending.length > 0 && <Badge variant="warning">{pending.length}</Badge>}
            </TabsTrigger>
          )}
          {canApprove && (
            <TabsTrigger value="carts">
              Carts{approved.length > 0 && <Badge>{approved.length}</Badge>}
            </TabsTrigger>
          )}
          <TabsTrigger value="deliveries">
            Deliveries{inTransit.length > 0 && <Badge variant="secondary">{inTransit.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="budget">Budget</TabsTrigger>
        </TabsList>
        <TabsContent value="requests">
          <RequestsTab board={board} canApprove={canApprove} />
        </TabsContent>
        <TabsContent value="new">
          <NewRequestTab
            seasonId={seasonId}
            board={board}
            subsystems={overview.subsystems}
            onDone={() => setTab("requests")}
          />
        </TabsContent>
        {canApprove && (
          <TabsContent value="approvals">
            <ApprovalsTab board={board} />
          </TabsContent>
        )}
        {canApprove && (
          <TabsContent value="carts">
            <CartsTab board={board} />
          </TabsContent>
        )}
        <TabsContent value="deliveries">
          <DeliveriesTab board={board} canApprove={canApprove} />
        </TabsContent>
        <TabsContent value="budget">
          <BudgetTab board={board} seasonId={seasonId} canApprove={canApprove} teamNumber={active.season?.teamNumber ?? "5199"} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

function RequestsTab({ board, canApprove }: { board: Board; canApprove: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const group = searchParams.get("group") ?? "all";
  const mine = searchParams.get("mine") === "1";
  const search = searchParams.get("q") ?? "";
  const [openId, setOpenId] = useState<Id<"orderRequests"> | null>(
    () => (searchParams.get("order") as Id<"orderRequests"> | null) ?? null,
  );

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(searchParams);

    if (value === null || value === "") {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    setSearchParams(next, { replace: true });
  }

  const statuses = statusGroups.find((item) => item.value === group)?.statuses ?? [];
  const term = search.trim().toLowerCase();
  const visible = board.orders
    .filter((order) => statuses.length === 0 || statuses.includes(order.status))
    .filter((order) => !mine || order.requestedByProfileId === board.viewerProfileId)
    .filter(
      (order) =>
        !term ||
        [order.itemName, order.vendor, order.sku ?? "", requesterName(board, order)]
          .join(" ")
          .toLowerCase()
          .includes(term),
    )
    .sort((a, b) => {
      // Your own first, then oldest first within a status.
      const ownA = a.requestedByProfileId === board.viewerProfileId ? 0 : 1;
      const ownB = b.requestedByProfileId === board.viewerProfileId ? 0 : 1;
      return ownA - ownB || b.requestedAt - a.requestedAt;
    });

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {statusGroups.map((item) => (
          <Button
            key={item.value}
            size="sm"
            variant={group === item.value ? "default" : "outline"}
            onClick={() => setParam("group", item.value === "all" ? null : item.value)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            className="pl-9"
            placeholder="Search part, SKU, vendor or person"
            value={search}
            onChange={(event) => setParam("q", event.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={mine} onCheckedChange={(checked) => setParam("mine", checked ? "1" : null)} />
          Only my requests
        </label>
      </div>
      {visible.map((order) => (
        <OrderCard
          key={order._id}
          order={order}
          board={board}
          canApprove={canApprove}
          open={openId === order._id}
          onToggle={() => setOpenId(openId === order._id ? null : order._id)}
        />
      ))}
      {visible.length === 0 && <EmptyState>No requests match.</EmptyState>}
    </div>
  );
}

function OrderCard({
  order,
  board,
  canApprove,
  open,
  onToggle,
}: {
  order: Order;
  board: Board;
  canApprove: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const category = board.categories.find((item) => item._id === order.budgetCategoryId);
  const estimate = lineEstimate(order);

  return (
    <div className="rounded-lg border bg-card">
      <button type="button" className="grid w-full gap-1 p-3 text-left" onClick={onToggle} aria-expanded={open}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold">
              {order.quantity} × {order.itemName}
            </p>
            <p className="text-sm text-muted-foreground">
              {[order.vendor || "No vendor", order.sku, category?.name, requesterName(board, order)]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Badge variant={statusVariant(order.status)}>{orderStatusLabel(order.status)}</Badge>
            <PriorityBadge order={order} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {order.actualCost !== undefined ? `Cost ${money(order.actualCost)}` : estimate > 0 ? `Est. ${money(estimate)}` : "No price yet"}
          {order.needBy ? ` · Need by ${shortDate(order.needBy)}` : ""}
          {` · Requested ${shortDate(order.requestedAt)}`}
        </p>
        {order.status === "denied" && order.denialReason && (
          <p className="text-sm text-destructive">Denied: {order.denialReason}</p>
        )}
        <OrderFlags order={order} />
      </button>
      {open && <OrderDetail order={order} board={board} canApprove={canApprove} />}
    </div>
  );
}

function OrderDetail({ order, board, canApprove }: { order: Order; board: Board; canApprove: boolean }) {
  const history = useQuery(api.orderRequests.history, { orderRequestId: order._id });
  const cancel = useMutation(api.orderRequests.cancel);
  const [editing, setEditing] = useState(false);
  const isOwner = order.requestedByProfileId === board.viewerProfileId;
  const canEdit = (isOwner && order.status === "requested") || (canApprove && (order.status === "requested" || order.status === "approved"));
  const canCancel = (isOwner || canApprove) && (order.status === "requested" || order.status === "approved");

  async function handleCancel() {
    try {
      await cancel({ orderRequestId: order._id });
      toast.success("Request canceled");
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="grid gap-3 border-t p-3">
      {order.reason && <p className="text-sm"><span className="font-medium">Why:</span> {order.reason}</p>}
      {order.notes && <p className="text-sm whitespace-pre-line"><span className="font-medium">Notes:</span> {order.notes}</p>}
      <div className="flex flex-wrap gap-2">
        {order.url && (
          <Button asChild size="sm" variant="outline">
            <a href={order.url} target="_blank" rel="noreferrer">
              <ExternalLinkIcon data-icon="inline-start" aria-hidden="true" />
              Product page
            </a>
          </Button>
        )}
        {canEdit && !editing && (
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Edit request</Button>
        )}
        {canCancel && (
          <Button size="sm" variant="outline" onClick={handleCancel}>
            <XIcon data-icon="inline-start" aria-hidden="true" />
            Cancel request
          </Button>
        )}
        {canApprove && order.status === "requested" && <DecisionButtons order={order} />}
      </div>
      {editing && <EditRequestForm order={order} board={board} onDone={() => setEditing(false)} />}
      <div>
        <p className="mb-1 text-sm font-medium">History</p>
        <ol className="grid gap-1 text-xs text-muted-foreground">
          {(history ?? []).map((event) => (
            <li key={event._id}>
              {new Date(event.occurredAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              {" · "}
              {event.who} {eventVerb(event.kind)}
              {event.note ? `: ${event.note}` : ""}
            </li>
          ))}
          {history?.length === 0 && <li>No history recorded (older request).</li>}
        </ol>
      </div>
    </div>
  );
}

function eventVerb(kind: Doc<"orderEvents">["kind"]) {
  const verbs: Record<Doc<"orderEvents">["kind"], string> = {
    requested: "requested it",
    edited: "edited it",
    approved: "approved it",
    denied: "denied it",
    canceled: "canceled it",
    placed: "marked it placed",
    backordered: "marked it backordered",
    sentBackToCart: "sent it back to the cart",
    received: "marked it received",
    statusChanged: "changed the status",
  };

  return verbs[kind];
}

function EditRequestForm({ order, board, onDone }: { order: Order; board: Board; onDone: () => void }) {
  const edit = useMutation(api.orderRequests.edit);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);

    try {
      await edit({
        orderRequestId: order._id,
        itemName: String(form.get("itemName") ?? ""),
        vendor: String(form.get("vendor") ?? ""),
        url: String(form.get("url") ?? ""),
        sku: String(form.get("sku") ?? ""),
        quantity: Number(form.get("quantity") ?? 1),
        unitPrice: optionalNumber(form.get("unitPrice")),
        priority: String(form.get("priority") ?? "normal") as OrderPriority,
        needBy: dateInputToTimestamp(form.get("needBy")),
        budgetCategoryId: (String(form.get("budgetCategoryId") ?? "") || null) as Id<"orderBudgetCategories"> | null,
        reason: String(form.get("reason") ?? ""),
      });
      toast.success("Request saved");
      onDone();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  const legacyUnit = order.unitPrice ?? (order.estimatedCost ? order.estimatedCost / order.quantity : undefined);

  return (
    <form className="grid gap-3 rounded-md border p-3 sm:grid-cols-2" onSubmit={handleSubmit}>
      <Field label="Item" className="sm:col-span-2">
        <Input name="itemName" defaultValue={order.itemName} required />
      </Field>
      <Field label="Link" className="sm:col-span-2">
        <Input name="url" type="url" defaultValue={order.url} />
      </Field>
      <Field label="Vendor">
        <Input name="vendor" defaultValue={order.vendor} />
      </Field>
      <Field label="Vendor part number (SKU)">
        <Input name="sku" defaultValue={order.sku ?? ""} />
      </Field>
      <Field label="Quantity">
        <Input name="quantity" type="number" min={1} step={1} defaultValue={order.quantity} required />
      </Field>
      <Field label="Price each">
        <Input name="unitPrice" type="number" min={0} step="0.01" defaultValue={legacyUnit !== undefined ? String(Number(legacyUnit.toFixed(2))) : ""} />
      </Field>
      <Field label="Priority">
        <select name="priority" className={selectClass} defaultValue={order.priority ?? "normal"}>
          {orderPriorities.map((priority) => (
            <option key={priority} value={priority}>{orderPriorityLabels[priority]}</option>
          ))}
        </select>
      </Field>
      <Field label="Need by">
        <Input name="needBy" type="date" defaultValue={timestampToDateInput(order.needBy)} />
      </Field>
      <Field label="Budget category" className="sm:col-span-2">
        <CategorySelect board={board} defaultValue={order.budgetCategoryId} />
      </Field>
      <Field label="Why" className="sm:col-span-2">
        <Textarea name="reason" defaultValue={order.reason} />
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={saving}>Save</Button>
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={cn("grid gap-1.5 text-sm", className)}>
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

function CategorySelect({ board, defaultValue }: { board: Board; defaultValue?: Id<"orderBudgetCategories"> }) {
  const categories = board.categories.filter((category) => category.isActive || category._id === defaultValue);

  return (
    <select name="budgetCategoryId" className={selectClass} defaultValue={defaultValue ?? ""}>
      <option value="">{categories.length === 0 ? "No categories yet (mentors add them on Budget)" : "Choose a category"}</option>
      {categories.map((category) => (
        <option key={category._id} value={category._id}>{category.name}</option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------
// New request
// ---------------------------------------------------------------------------

function NewRequestTab({
  seasonId,
  board,
  subsystems,
  onDone,
}: {
  seasonId: Id<"seasons">;
  board: Board;
  subsystems: Doc<"subsystems">[];
  onDone: () => void;
}) {
  const submit = useMutation(api.orderRequests.submit);
  const lookup = useAction(api.orderLookup.lookupProduct);
  const [url, setUrl] = useState("");
  const [itemName, setItemName] = useState("");
  const [vendor, setVendor] = useState("");
  const [sku, setSku] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [lookupNote, setLookupNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [lastLookedUp, setLastLookedUp] = useState("");
  const [saving, setSaving] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const total = (Number(unitPrice) || 0) * (Number(quantity) || 0);

  async function runLookup(link: string, force = false) {
    const trimmed = link.trim();

    if (!/^https?:\/\//i.test(trimmed) || (!force && trimmed === lastLookedUp)) {
      return;
    }

    setLastLookedUp(trimmed);

    if (!vendor) {
      setVendor(vendorFromUrl(trimmed));
    }

    setLookingUp(true);
    setLookupNote(null);

    try {
      const result = await lookup({ url: trimmed });

      if (result.vendor && !vendor) setVendor(result.vendor);
      if (result.sku && !sku) setSku(result.sku);
      if (result.found) {
        if (result.itemName) setItemName(result.itemName);
        if (result.unitPrice !== undefined) setUnitPrice(result.unitPrice.toFixed(2));
      }

      setLookupNote({ text: result.message, ok: result.found });
    } catch (error) {
      setLookupNote({ text: errorText(error), ok: false });
    } finally {
      setLookingUp(false);
    }
  }

  function reset() {
    setUrl("");
    setItemName("");
    setVendor("");
    setSku("");
    setUnitPrice("");
    setQuantity("1");
    setLookupNote(null);
    setLastLookedUp("");
    setFormKey((key) => key + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);

    try {
      await submit({
        seasonId,
        subsystemId: (String(form.get("subsystemId") ?? "") || null) as Id<"subsystems"> | null,
        partId: null,
        itemName,
        vendor,
        url: url.trim(),
        sku,
        quantity: Number(quantity),
        unitPrice: unitPrice.trim() ? Number(unitPrice) : null,
        estimatedCost: null,
        priority: String(form.get("priority") ?? "normal") as OrderPriority,
        needBy: dateInputToTimestamp(form.get("needBy")),
        budgetCategoryId: (String(form.get("budgetCategoryId") ?? "") || null) as Id<"orderBudgetCategories"> | null,
        reason: String(form.get("reason") ?? ""),
        notes: "",
      });
      toast.success("Request sent to the mentors");
      reset();
      onDone();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form key={formKey} className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2" onSubmit={handleSubmit}>
      <Field label="Product link" className="sm:col-span-2">
        <div className="flex gap-2">
          <Input
            type="url"
            inputMode="url"
            placeholder="Paste a link from REV, WCP, AndyMark, TTB, McMaster…"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text");
              window.setTimeout(() => void runLookup(pasted), 0);
            }}
            onBlur={() => void runLookup(url)}
          />
          <Button
            type="button"
            variant="outline"
            disabled={lookingUp || !url}
            onClick={() => void runLookup(url, true)}
          >
            {lookingUp ? "Looking…" : "Look up"}
          </Button>
        </div>
        {lookupNote && (
          <span className={cn("text-xs", lookupNote.ok ? "text-muted-foreground" : "text-warning")}>{lookupNote.text}</span>
        )}
      </Field>
      <Field label="Item" className="sm:col-span-2">
        <Input value={itemName} onChange={(event) => setItemName(event.target.value)} placeholder="1/2 in. hex bearing, flanged" required />
      </Field>
      <Field label="Vendor">
        <Input value={vendor} onChange={(event) => setVendor(event.target.value)} placeholder="WCP" />
      </Field>
      <Field label="Vendor part number (SKU)">
        <Input value={sku} onChange={(event) => setSku(event.target.value)} placeholder="Needed for McMaster" />
      </Field>
      <Field label="Quantity">
        <Input type="number" min={1} step={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
      </Field>
      <Field label="Price each">
        <Input type="number" min={0} step="0.01" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} placeholder="0.00" />
        {total > 0 && <span className="text-xs text-muted-foreground">Line total {money(total)}</span>}
      </Field>
      <Field label="Priority">
        <select name="priority" className={selectClass} defaultValue="normal">
          {orderPriorities.map((priority) => (
            <option key={priority} value={priority}>{orderPriorityLabels[priority]}</option>
          ))}
        </select>
      </Field>
      <Field label="Need by (optional)">
        <Input name="needBy" type="date" />
      </Field>
      <Field label="Budget category">
        <CategorySelect board={board} />
      </Field>
      <Field label="Subsystem (optional)">
        <select name="subsystemId" className={selectClass} defaultValue="">
          <option value="">None</option>
          {subsystems.filter((subsystem) => subsystem.isEnabled).map((subsystem) => (
            <option key={subsystem._id} value={subsystem._id}>{subsystem.letter} · {subsystem.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Why do we need it?" className="sm:col-span-2">
        <Textarea name="reason" placeholder="Intake prototype v2 needs 4 more; none in the bins." />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={saving || !itemName.trim()}>
          <SendIcon data-icon="inline-start" aria-hidden="true" />
          Send request
        </Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Approvals (mentors)
// ---------------------------------------------------------------------------

function DecisionButtons({ order }: { order: Order }) {
  const approve = useMutation(api.orderRequests.approve);
  const deny = useMutation(api.orderRequests.deny);
  const [denying, setDenying] = useState(false);
  const [reason, setReason] = useState("");

  async function handleApprove() {
    try {
      await approve({ orderRequestIds: [order._id] });
      toast.success("Approved");
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  async function handleDeny() {
    try {
      await deny({ orderRequestId: order._id, reason });
      toast.success("Denied");
      setDenying(false);
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  if (denying) {
    return (
      <div className="flex w-full flex-col gap-2 sm:flex-row">
        <Input
          autoFocus
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Why? The requester sees this."
        />
        <div className="flex gap-2">
          <Button size="sm" variant="destructive" onClick={handleDeny} disabled={reason.trim().length < 3}>Deny</Button>
          <Button size="sm" variant="outline" onClick={() => setDenying(false)}>Back</Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Button size="sm" onClick={handleApprove}>
        <CheckIcon data-icon="inline-start" aria-hidden="true" />
        Approve
      </Button>
      <Button size="sm" variant="outline" onClick={() => setDenying(true)}>
        <XIcon data-icon="inline-start" aria-hidden="true" />
        Deny
      </Button>
    </>
  );
}

function ApprovalsTab({ board }: { board: Board }) {
  const approve = useMutation(api.orderRequests.approve);
  const pending = board.orders.filter((order) => order.status === "requested").sort(sortForAction);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  async function approveSelected() {
    try {
      const result = await approve({ orderRequestIds: [...selected] as Id<"orderRequests">[] });
      toast.success(`Approved ${result.approved}`);
      setSelected(new Set());
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  function toggle(id: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  }

  if (pending.length === 0) {
    return <EmptyState>Nothing waiting for approval.</EmptyState>;
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setSelected(new Set(pending.map((order) => order._id)))}>Select all</Button>
        <Button size="sm" disabled={selected.size === 0} onClick={approveSelected}>
          <CheckIcon data-icon="inline-start" aria-hidden="true" />
          Approve {selected.size > 0 ? selected.size : ""} selected
        </Button>
      </div>
      {pending.map((order) => {
        const category = board.categories.find((item) => item._id === order.budgetCategoryId);
        const estimate = lineEstimate(order);

        return (
          <div key={order._id} className="grid gap-2 rounded-lg border bg-card p-3">
            <div className="flex items-start gap-3">
              <Checkbox
                className="mt-1"
                checked={selected.has(order._id)}
                onCheckedChange={(checked) => toggle(order._id, checked === true)}
                aria-label={`Select ${order.itemName}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{order.quantity} × {order.itemName}</p>
                  <PriorityBadge order={order} />
                </div>
                <p className="text-sm text-muted-foreground">
                  {[order.vendor || "No vendor", estimate > 0 ? money(estimate) : "no price", category?.name ?? "no category", requesterName(board, order)]
                    .join(" · ")}
                  {order.needBy ? ` · need by ${shortDate(order.needBy)}` : ""}
                </p>
                {order.reason && <p className="mt-1 text-sm">{order.reason}</p>}
                {order.notes && <p className="mt-1 text-sm text-muted-foreground whitespace-pre-line">{order.notes}</p>}
                <div className="mt-1">
                  <OrderFlags order={order} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-8">
              {order.url && (
                <Button asChild size="sm" variant="outline">
                  <a href={order.url} target="_blank" rel="noreferrer">
                    <ExternalLinkIcon data-icon="inline-start" aria-hidden="true" />
                    Link
                  </a>
                </Button>
              )}
              <DecisionButtons order={order} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Carts (mentors)
// ---------------------------------------------------------------------------

function CartsTab({ board }: { board: Board }) {
  const approved = board.orders.filter((order) => order.status === "approved");
  const carts = (() => {
    const groups = new Map<string, Order[]>();

    for (const order of approved) {
      const key = vendorKey(order.vendor);
      groups.set(key, [...(groups.get(key) ?? []), order]);
    }

    return [...groups.entries()]
      .map(([key, lines]) => ({ key, lines: lines.sort(sortForAction) }))
      .sort((a, b) => {
        const urgent = Number(b.lines.some((line) => mustPlaceToday(line))) - Number(a.lines.some((line) => mustPlaceToday(line)));
        return urgent || a.key.localeCompare(b.key);
      });
  })();

  if (carts.length === 0) {
    return <EmptyState>No approved parts waiting to be ordered.</EmptyState>;
  }

  return (
    <div className="grid gap-4">
      {carts.map((cart) => (
        <VendorCart key={cart.key} lines={cart.lines} vendor={board.vendors.find((item) => item.key === cart.key)} />
      ))}
    </div>
  );
}

function VendorCart({ lines, vendor }: { lines: Order[]; vendor?: Doc<"orderVendors"> }) {
  const markPlaced = useMutation(api.orderRequests.markPlaced);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(lines.map((line) => line._id)));
  const [placing, setPlacing] = useState(false);
  const [needsShippingConfirm, setNeedsShippingConfirm] = useState(false);
  const [editingVendor, setEditingVendor] = useState(false);
  const vendorName = lines[0]?.vendor || "No vendor";
  const chosen = lines.filter((line) => selected.has(line._id));
  const estimate = chosen.reduce((sum, line) => sum + lineEstimate(line), 0);
  const toFreeShipping = vendor?.freeShippingThreshold !== undefined ? vendor.freeShippingThreshold - estimate : undefined;
  const underMinimum = vendor?.minimumOrder !== undefined && estimate < vendor.minimumOrder;
  const placeToday = lines.filter((line) => mustPlaceToday(line)).length;
  const mcmaster = isMcMaster(vendorName, lines[0]?.url);
  const paste = mcmaster ? mcmasterPasteList(chosen) : null;

  function toggle(id: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  }

  async function handlePlace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const itemsTotal = optionalNumber(form.get("itemsTotal"));
    const shipping = optionalNumber(form.get("shipping")) ?? 0;
    const confirmShipping = form.get("confirmShipping") === "on";

    if (
      !confirmShipping &&
      shippingLooksMissing({ shipping, itemsTotal: itemsTotal ?? estimate, freeShippingThreshold: vendor?.freeShippingThreshold })
    ) {
      setNeedsShippingConfirm(true);
      toast.warning(`Shipping is $0 but this is under ${vendorName}'s free shipping. Check it, or tick "Shipping really was free".`);
      return;
    }

    try {
      await markPlaced({
        orderRequestIds: chosen.map((line) => line._id),
        itemsTotal,
        shipping,
        tax: optionalNumber(form.get("tax")) ?? 0,
        trackingNumber: String(form.get("trackingNumber") ?? ""),
        notes: String(form.get("notes") ?? ""),
        confirmShipping,
      });
      toast.success(`${vendorName} order marked placed`);
      setPlacing(false);
      setNeedsShippingConfirm(false);
    } catch (error) {
      const message = errorText(error);

      if (message.startsWith("SHIPPING_CHECK")) {
        setNeedsShippingConfirm(true);
      }

      toast.error(message.replace(/^SHIPPING_CHECK:\s*/, ""));
    }
  }

  return (
    <Section
      title={vendorName}
      description={`${lines.length} part${lines.length === 1 ? "" : "s"} · est. ${money(lines.reduce((sum, line) => sum + lineEstimate(line), 0))}`}
      action={
        <div className="flex flex-wrap gap-1">
          {placeToday > 0 && <Badge variant="destructive">{placeToday} place today</Badge>}
          {toFreeShipping !== undefined && (
            toFreeShipping > 0
              ? <Badge variant="secondary">{money(toFreeShipping)} to free shipping</Badge>
              : <Badge variant="success">Free shipping</Badge>
          )}
          {underMinimum && <Badge variant="warning">Under {money(vendor!.minimumOrder!)} minimum</Badge>}
        </div>
      }
    >
      {vendor?.notes && <p className="mb-2 rounded-md bg-muted p-2 text-sm">{vendor.notes}</p>}
      <ul className="grid gap-2">
        {lines.map((line) => (
          <li key={line._id} className="flex items-start gap-3 rounded-md border p-2">
            <Checkbox
              className="mt-0.5"
              checked={selected.has(line._id)}
              onCheckedChange={(checked) => toggle(line._id, checked === true)}
              aria-label={`Include ${line.itemName}`}
            />
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{line.quantity} × {line.itemName}</span>
                <PriorityBadge order={line} />
              </div>
              <span className="text-muted-foreground">
                {[line.sku, lineEstimate(line) > 0 ? money(lineEstimate(line)) : "no price", line.needBy ? `need by ${shortDate(line.needBy)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            {line.url && (
              <a className="text-muted-foreground hover:text-foreground" href={line.url} target="_blank" rel="noreferrer" aria-label="Open product page">
                <ExternalLinkIcon className="size-4" />
              </a>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {paste ? (
          <Button
            size="sm"
            variant="outline"
            disabled={!paste.text}
            onClick={() => void copyText(paste.text, "McMaster part numbers")}
          >
            <ClipboardCopyIcon data-icon="inline-start" aria-hidden="true" />
            Copy for McMaster
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => void copyText(plainCartList(chosen), "Cart list")}>
            <ClipboardCopyIcon data-icon="inline-start" aria-hidden="true" />
            Copy list
          </Button>
        )}
        <Button size="sm" disabled={chosen.length === 0} onClick={() => setPlacing(!placing)}>
          <ShoppingCartIcon data-icon="inline-start" aria-hidden="true" />
          Mark placed
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditingVendor(!editingVendor)}>Vendor details</Button>
      </div>
      {paste && paste.missing.length > 0 && (
        <p className="mt-2 text-xs text-warning">
          No McMaster part number, add by hand: {paste.missing.join(", ")}
        </p>
      )}
      {placing && (
        <form className="mt-3 grid gap-3 rounded-md border p-3 sm:grid-cols-4" onSubmit={handlePlace}>
          <p className="text-sm text-muted-foreground sm:col-span-4">
            Place the order on {vendorName}'s site first, then enter what it really cost. The total is split across the {chosen.length} selected part{chosen.length === 1 ? "" : "s"} for the budget.
          </p>
          <Field label="Items total">
            <Input name="itemsTotal" type="number" min={0} step="0.01" defaultValue={estimate > 0 ? estimate.toFixed(2) : ""} />
          </Field>
          <Field label="Shipping">
            <Input name="shipping" type="number" min={0} step="0.01" defaultValue="0" />
          </Field>
          <Field label="Tax">
            <Input name="tax" type="number" min={0} step="0.01" defaultValue="0" />
          </Field>
          <Field label="Tracking (optional)">
            <Input name="trackingNumber" />
          </Field>
          <Field label="Notes (optional)" className="sm:col-span-4">
            <Input name="notes" placeholder="Order #, card used, anything to remember" />
          </Field>
          {needsShippingConfirm && (
            <label className="flex items-center gap-2 text-sm sm:col-span-4">
              <input type="checkbox" name="confirmShipping" className="size-4" />
              Shipping really was free
            </label>
          )}
          <div className="flex gap-2 sm:col-span-4">
            <Button type="submit">Mark {chosen.length} placed</Button>
            <Button type="button" variant="outline" onClick={() => setPlacing(false)}>Cancel</Button>
          </div>
        </form>
      )}
      {editingVendor && <VendorForm name={vendorName} vendor={vendor} onDone={() => setEditingVendor(false)} />}
    </Section>
  );
}

function VendorForm({ name, vendor, onDone }: { name: string; vendor?: Doc<"orderVendors">; onDone: () => void }) {
  const saveVendor = useMutation(api.orderRequests.saveVendor);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    try {
      await saveVendor({
        name: String(form.get("name") ?? name),
        freeShippingThreshold: optionalNumber(form.get("freeShippingThreshold")),
        minimumOrder: optionalNumber(form.get("minimumOrder")),
        notes: String(form.get("notes") ?? ""),
      });
      toast.success("Vendor saved");
      onDone();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <form className="mt-3 grid gap-3 rounded-md border p-3 sm:grid-cols-3" onSubmit={handleSubmit}>
      <Field label="Vendor name">
        <Input name="name" defaultValue={vendor?.name ?? name} required />
      </Field>
      <Field label="Free shipping at">
        <Input name="freeShippingThreshold" type="number" min={0} step="0.01" defaultValue={vendor?.freeShippingThreshold ?? ""} />
      </Field>
      <Field label="Minimum order">
        <Input name="minimumOrder" type="number" min={0} step="0.01" defaultValue={vendor?.minimumOrder ?? ""} />
      </Field>
      <Field label="Tips for whoever orders" className="sm:col-span-3">
        <Textarea name="notes" defaultValue={vendor?.notes ?? ""} placeholder="Ships same day if ordered by 2 pm ET. Use the team account, not a personal one." />
      </Field>
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit">Save vendor</Button>
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

function DeliveriesTab({ board, canApprove }: { board: Board; canApprove: boolean }) {
  const inTransit = board.orders.filter((order) => order.status === "ordered" || order.status === "backordered");
  const [openedAt] = useState(() => Date.now());
  const twoWeeksAgo = openedAt - 14 * 24 * 60 * 60 * 1000;
  const recent = board.orders.filter((order) => order.status === "delivered" && (order.deliveredAt ?? 0) >= twoWeeksAgo);
  const byPurchaseOrder = new Map<string, Order[]>();

  for (const order of inTransit) {
    const key = order.purchaseOrderId ?? `vendor:${vendorKey(order.vendor)}`;
    byPurchaseOrder.set(key, [...(byPurchaseOrder.get(key) ?? []), order]);
  }

  return (
    <div className="grid gap-4">
      {[...byPurchaseOrder.entries()].map(([key, lines]) => (
        <ShipmentCard
          key={key}
          lines={lines}
          purchaseOrder={board.purchaseOrders.find((item) => item._id === key)}
          placedBy={board.names}
          canApprove={canApprove}
        />
      ))}
      {inTransit.length === 0 && <EmptyState>Nothing on its way.</EmptyState>}
      {recent.length > 0 && (
        <Section title="Arrived in the last two weeks">
          <ul className="grid gap-1 text-sm">
            {recent.map((order) => (
              <li key={order._id} className="flex justify-between gap-2">
                <span>{order.receivedQuantity ?? order.quantity} × {order.itemName}</span>
                <span className="text-muted-foreground">{order.vendor} · {order.deliveredAt ? shortDate(order.deliveredAt) : ""}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

function trackingUrl(tracking: string) {
  const value = tracking.replace(/\s+/g, "");

  if (/^1Z[0-9A-Z]{16}$/i.test(value)) return `https://www.ups.com/track?tracknum=${value}`;
  if (/^\d{12}$|^\d{15}$/.test(value)) return `https://www.fedex.com/fedextrack/?trknbr=${value}`;
  if (/^(94|93|92|95)\d{18,20}$/.test(value)) return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${value}`;
  return null;
}

function ShipmentCard({
  lines,
  purchaseOrder,
  placedBy,
  canApprove,
}: {
  lines: Order[];
  purchaseOrder?: Doc<"purchaseOrders">;
  placedBy: Record<string, string>;
  canApprove: boolean;
}) {
  const markReceived = useMutation(api.orderRequests.markReceived);
  const sendBack = useMutation(api.orderRequests.sendBackToCart);
  const backorder = useMutation(api.orderRequests.markBackordered);
  const setTracking = useMutation(api.orderRequests.setTracking);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [tracking, setTrackingText] = useState(purchaseOrder?.trackingNumber ?? "");
  const vendorName = purchaseOrder?.vendor ?? lines[0]?.vendor ?? "Vendor";
  const link = purchaseOrder?.trackingNumber ? trackingUrl(purchaseOrder.trackingNumber) : null;

  async function receive(targets: Order[]) {
    try {
      await markReceived({
        items: targets.map((line) => ({
          orderRequestId: line._id,
          quantity: quantities[line._id] !== undefined && quantities[line._id] !== "" ? Number(quantities[line._id]) : line.quantity,
        })),
      });
      toast.success(targets.length === 1 ? "Marked received" : `${targets.length} parts marked received`);
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Section
      title={vendorName}
      description={
        purchaseOrder
          ? `Placed ${shortDate(purchaseOrder.placedAt)} by ${placedBy[purchaseOrder.placedByProfileId] ?? "a mentor"} · ${money(purchaseOrder.total)}`
          : "Ordered (before order tracking)"
      }
      action={
        <Button size="sm" onClick={() => void receive(lines)}>
          <PackageCheckIcon data-icon="inline-start" aria-hidden="true" />
          All received
        </Button>
      }
    >
      {purchaseOrder && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <TruckIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          {link ? (
            <a className="underline" href={link} target="_blank" rel="noreferrer">{purchaseOrder.trackingNumber}</a>
          ) : (
            <span className="text-muted-foreground">{purchaseOrder.trackingNumber || "No tracking yet"}</span>
          )}
          {canApprove && (
            <div className="flex w-full gap-2 sm:w-auto">
              <Input className="h-8 sm:w-56" value={tracking} onChange={(event) => setTrackingText(event.target.value)} placeholder="Tracking number" />
              <Button
                size="sm"
                variant="outline"
                onClick={() => void run(() => setTracking({ purchaseOrderId: purchaseOrder._id, trackingNumber: tracking }), "Tracking saved")}
              >
                Save
              </Button>
            </div>
          )}
        </div>
      )}
      <ul className="grid gap-2">
        {lines.map((line) => (
          <li key={line._id} className="grid gap-2 rounded-md border p-2 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="text-sm">
              <span className="font-medium">{line.quantity} × {line.itemName}</span>
              {line.status === "backordered" && <Badge variant="warning" className="ml-2">Backordered</Badge>}
              {line.receivedQuantity !== undefined && line.receivedQuantity < line.quantity && (
                <span className="ml-2 text-xs text-muted-foreground">{line.receivedQuantity} arrived so far</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="h-8 w-20"
                type="number"
                min={0}
                max={line.quantity}
                step={1}
                aria-label="Quantity received"
                placeholder={String(line.quantity)}
                value={quantities[line._id] ?? ""}
                onChange={(event) => setQuantities({ ...quantities, [line._id]: event.target.value })}
              />
              <Button size="sm" variant="outline" onClick={() => void receive([line])}>Received</Button>
              {canApprove && line.status === "ordered" && (
                <Button size="sm" variant="ghost" onClick={() => void run(() => backorder({ orderRequestId: line._id, note: "" }), "Marked backordered")}>
                  Backordered
                </Button>
              )}
              {canApprove && (
                <Button size="sm" variant="ghost" onClick={() => void run(() => sendBack({ orderRequestId: line._id }), "Sent back to its cart")}>
                  <Undo2Icon data-icon="inline-start" aria-hidden="true" />
                  Not ordered
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Budget
// ---------------------------------------------------------------------------

type BudgetRow = { id: string; name: string; budget: number; spent: number; committed: number; pending: number };

function budgetRows(board: Board): BudgetRow[] {
  const rows = new Map<string, BudgetRow>();

  for (const category of board.categories) {
    rows.set(category._id, { id: category._id, name: category.name, budget: category.budget, spent: 0, committed: 0, pending: 0 });
  }

  const none: BudgetRow = { id: "none", name: "No category", budget: 0, spent: 0, committed: 0, pending: 0 };

  for (const order of board.orders) {
    const row = (order.budgetCategoryId && rows.get(order.budgetCategoryId)) || none;

    if (order.status === "ordered" || order.status === "backordered" || order.status === "delivered") {
      row.spent += lineCost(order);
    } else if (order.status === "approved") {
      row.committed += lineEstimate(order);
    } else if (order.status === "requested") {
      row.pending += lineEstimate(order);
    }
  }

  const result = [...rows.values()];

  if (none.spent + none.committed + none.pending > 0) {
    result.push(none);
  }

  return result;
}

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function exportCsv(board: Board, teamNumber: string) {
  const header = ["Requested", "Status", "Item", "Vendor", "SKU", "Qty", "Price each", "Estimate", "Actual cost", "Category", "Priority", "Need by", "Requested by", "Link", "Why"];
  const rows = board.orders.map((order) => [
    new Date(order.requestedAt).toISOString().slice(0, 10),
    orderStatusLabel(order.status),
    order.itemName,
    order.vendor,
    order.sku ?? "",
    order.quantity,
    order.unitPrice ?? "",
    lineEstimate(order).toFixed(2),
    order.actualCost !== undefined ? order.actualCost.toFixed(2) : "",
    board.categories.find((category) => category._id === order.budgetCategoryId)?.name ?? "",
    orderPriorityLabels[order.priority ?? "normal"],
    order.needBy ? new Date(order.needBy).toISOString().slice(0, 10) : "",
    requesterName(board, order),
    order.url,
    order.reason,
  ]);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${teamNumber}-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function BudgetTab({ board, seasonId, canApprove, teamNumber }: { board: Board; seasonId: Id<"seasons">; canApprove: boolean; teamNumber: string }) {
  const saveCategory = useMutation(api.orderRequests.saveBudgetCategory);
  const rows = budgetRows(board);
  const totals = rows.reduce(
    (acc, row) => ({
      budget: acc.budget + row.budget,
      spent: acc.spent + row.spent,
      committed: acc.committed + row.committed,
      pending: acc.pending + row.pending,
    }),
    { budget: 0, spent: 0, committed: 0, pending: 0 },
  );

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      await saveCategory({
        seasonId,
        budgetCategoryId: null,
        name: String(form.get("name") ?? ""),
        budget: optionalNumber(form.get("budget")) ?? 0,
        isActive: true,
      });
      formElement.reset();
      toast.success("Category added");
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  async function editBudget(category: Doc<"orderBudgetCategories">) {
    const value = window.prompt(`New budget for ${category.name}`, String(category.budget));

    if (value === null) {
      return;
    }

    try {
      await saveCategory({ seasonId, budgetCategoryId: category._id, name: category.name, budget: Number(value) || 0, isActive: category.isActive });
      toast.success("Budget saved");
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="grid gap-4">
      <Section
        title="This season's budget"
        description="Spent is what placed orders really cost, shipping and tax included. Committed is approved but not ordered yet. Pending is waiting for a mentor."
        action={
          <Button size="sm" variant="outline" onClick={() => exportCsv(board, teamNumber)}>
            <DownloadIcon data-icon="inline-start" aria-hidden="true" />
            Export CSV
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">Category</th>
                <th className="py-2 text-right font-medium">Budget</th>
                <th className="py-2 text-right font-medium">Spent</th>
                <th className="py-2 text-right font-medium">Committed</th>
                <th className="py-2 text-right font-medium">Pending</th>
                <th className="py-2 text-right font-medium">Left</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((row) => {
                const left = row.budget - row.spent - row.committed;
                const category = board.categories.find((item) => item._id === row.id);

                return (
                  <tr key={row.id} className="border-t">
                    <td className="py-2">
                      {row.name}
                      {category && !category.isActive && <span className="ml-1 text-xs text-muted-foreground">(hidden)</span>}
                    </td>
                    <td className="py-2 text-right">
                      {canApprove && category ? (
                        <button type="button" className="underline decoration-dotted" onClick={() => void editBudget(category)}>
                          {money(row.budget)}
                        </button>
                      ) : (
                        money(row.budget)
                      )}
                    </td>
                    <td className="py-2 text-right">{money(row.spent)}</td>
                    <td className="py-2 text-right">{money(row.committed)}</td>
                    <td className="py-2 text-right text-muted-foreground">{money(row.pending)}</td>
                    <td className={cn("py-2 text-right font-medium", row.budget > 0 && left < 0 && "text-destructive")}>
                      {row.budget > 0 ? money(left) : "—"}
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t font-semibold">
                <td className="py-2">Total</td>
                <td className="py-2 text-right">{money(totals.budget)}</td>
                <td className="py-2 text-right">{money(totals.spent)}</td>
                <td className="py-2 text-right">{money(totals.committed)}</td>
                <td className="py-2 text-right text-muted-foreground">{money(totals.pending)}</td>
                <td className="py-2 text-right">{money(totals.budget - totals.spent - totals.committed)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <EmptyState>No budget categories yet.</EmptyState>}
      </Section>
      {canApprove && (
        <Section title="Add a budget category" description="For example Drivetrain, Electrical, Tools, Spares.">
          <form className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end" onSubmit={addCategory}>
            <Field label="Name">
              <Input name="name" required />
            </Field>
            <Field label="Budget">
              <Input name="budget" type="number" min={0} step="1" placeholder="0" />
            </Field>
            <Button type="submit">
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              Add
            </Button>
          </form>
        </Section>
      )}
    </div>
  );
}

