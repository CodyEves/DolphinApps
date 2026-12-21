import { Home, RefreshCw } from "lucide-react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";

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
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="chassis-panel w-full max-w-xl rounded-[28px] p-7 text-center sm:p-10">
        <img
          src="/robot-dolphins-error.png"
          alt="Robot Dolphins From Outer Space logo"
          width={112}
          height={112}
          className="mx-auto size-28 rounded-[24px]"
        />
        <h1 className="mt-4 text-2xl sm:text-[1.75rem]">
          {notFound ? "That page drifted off course" : "This page didn't load"}
        </h1>
        <p className="mx-auto mt-3 max-w-[42ch] text-[15px] leading-relaxed text-muted-foreground">
          {notFound
            ? "The link may be old, or the page may have moved. Head home and try from there."
            : "Refresh to try again. If it keeps happening, send the message below to an admin."}
        </p>

        {!notFound && (
          <p className="milled-recess mt-5 rounded-[14px] px-4 py-3 text-left font-mono text-xs break-words text-muted-foreground">
            {message}
          </p>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!notFound && (
            <Button type="button" variant="cta" onClick={() => window.location.reload()}>
              <RefreshCw className="size-4" />
              Refresh
            </Button>
          )}
          <Button asChild variant={notFound ? "cta" : "outline"}>
            <Link to="/">
              <Home className="size-4" />
              Go home
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
