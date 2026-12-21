import { Home, RefreshCw } from "lucide-react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";

import { BraunGrille, OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { Button } from "@/components/ui/button";

function errorMessage(error: unknown) {
  if (isRouteErrorResponse(error)) {
    return `${error.status} ${error.statusText}`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something unexpected happened.";
}

export function RouteErrorPage() {
  const error = useRouteError();
  const message = errorMessage(error);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="chassis-panel w-full max-w-2xl overflow-hidden rounded-[20px]">
        <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2.5">
            <StatusLamp state="red" size="xs" />
            <span className="font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
              System Fault // Dolphin Apps
            </span>
          </div>
          <BraunGrille className="h-5 w-20 rounded-[3px]" />
        </div>

        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            <img
              src="/robot-dolphins-error.png"
              alt="Robot Dolphins"
              className="size-20 shrink-0 rounded-[14px] border border-white/15 shadow-pop"
            />
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold sm:text-3xl">
                This page could not load cleanly.
              </h1>
              <p className="text-sm text-muted-foreground">
                Try refreshing the page. If it keeps happening, share the diagnostic message below with an admin.
              </p>
            </div>
          </div>

          <OledDisplay className="p-4">
            <p className="font-mono text-[10.5px] tracking-[0.08em] text-[#f87171] uppercase">
              Diagnostic Output
            </p>
            <p className="mt-2 break-words font-mono text-sm text-white/90">{message}</p>
          </OledDisplay>

          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="cta" onClick={() => window.location.reload()}>
              <RefreshCw className="size-4" />
              Refresh
            </Button>
            <Button asChild variant="outline">
              <Link to="/">
                <Home className="size-4" />
                Go home
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
