import { useAuthActions, useConvexAuth } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { Copy, Hash, KeyRound, Loader2, LogIn, LogOut } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";

import { BraunGrille, OledDisplay, StatusLamp } from "@/components/hardware-ui";
import { PageHeading } from "@/components/page-heading";
import { TeamPlate } from "@/components/team-plate";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@convex/_generated/api";

type AuthMode = "signIn" | "setup" | "reset";

async function sha256Hex(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function AuthPage() {
  const { signIn, signOut } = useAuthActions();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const viewer = useQuery(api.profiles.viewer, isAuthenticated ? {} : "skip");
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode: AuthMode = location.pathname.endsWith("/setup")
    ? "setup"
    : location.pathname.endsWith("/reset")
      ? "reset"
      : "signIn";
  const requestedReturnTo = searchParams.get("returnTo");
  const returnTo =
    mode === "signIn" && requestedReturnTo?.startsWith("/") && !requestedReturnTo.startsWith("//")
      ? requestedReturnTo
      : "/dashboard";
  const token = searchParams.get("token") ?? "";
  const [tokenHash, setTokenHash] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSlackRedirecting, setIsSlackRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const purpose = mode === "setup" ? "initial_setup" : "password_reset";
  const preview = useQuery(
    api.access.getCredentialLinkPreview,
    mode === "signIn" || !token || !tokenHash ? "skip" : { tokenHash, purpose },
  );
  const invalidCredentialLink =
    mode !== "signIn" && (!token || preview === null);
  const pageCopy = useMemo(() => {
    if (mode === "setup") {
      return {
        eyebrow: "Account setup",
        title: "Create your password",
        description: "Use your one-time setup link to finish your team account.",
        button: "Set password",
      };
    }

    if (mode === "reset") {
      return {
        eyebrow: "Password reset",
        title: "Choose a new password",
        description: "Use your one-time reset link to replace your password.",
        button: "Update password",
      };
    }

    return {
      eyebrow: "Authentication",
      title: "Sign in to Dolphin Apps",
      description: "Use the username provided by an admin and your password.",
      button: "Sign in",
    };
  }, [mode]);
  const displayedPageCopy = invalidCredentialLink
    ? {
        eyebrow: "Account link",
        title: "Invalid or missing link",
        description: "Ask an admin for a current setup or password reset link.",
        button: pageCopy.button,
      }
    : pageCopy;

  useEffect(() => {
    let isMounted = true;

    if (mode === "signIn" || !token) {
      return;
    }

    void sha256Hex(token).then((hash) => {
      if (isMounted) {
        setTokenHash(hash);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [mode, token]);

  // Convex Auth sends people back to /auth?via=slack. If they arrive here
  // without a sign-in code and without a session, Slack sign-in was rejected
  // (usually: that Slack account isn't linked to a Dolphin account yet).
  const slackSignInFailed =
    mode === "signIn" &&
    searchParams.get("via") === "slack" &&
    !searchParams.get("code") &&
    !isLoading &&
    !isAuthenticated;

  async function handleSlackSignIn() {
    setError(null);
    setIsSlackRedirecting(true);

    try {
      await signIn("slack", {
        redirectTo: `/auth?via=slack&returnTo=${encodeURIComponent(returnTo)}`,
      });
    } catch (caughtError) {
      setIsSlackRedirecting(false);
      toast.error(
        caughtError instanceof Error ? caughtError.message : "Could not start Slack sign-in.",
      );
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    formData.set("flow", mode);

    if (mode !== "signIn") {
      formData.set("token", token);
    }

    try {
      await signIn("password", formData);
      toast.success(mode === "signIn" ? "Signed in." : "Password saved.");
      navigate(mode === "signIn" ? returnTo : "/dashboard", { replace: true });
    } catch (caughtError) {
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : "Something went wrong signing in.";
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isLoading && isAuthenticated && viewer) {
    return <Navigate to={viewer.profile.role === "kiosk" ? "/shop/display" : returnTo} replace />;
  }

  if (isLoading || (isAuthenticated && viewer === undefined)) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeading
          title="Checking your session"
          description="Hang tight while Dolphin Apps confirms your account."
        />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Loader2 className="size-5 animate-spin text-primary" />
              Loading account
            </CardTitle>
            <CardDescription>
              If this keeps spinning, reset the local session and sign in again.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => void signOut()}>
              <LogOut className="size-4" />
              Sign out and reset
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  async function handleCopyUsername(username: string) {
    await navigator.clipboard.writeText(username);
    toast.success("Copied username.");
  }

  const hasStaleSession = !isLoading && isAuthenticated && viewer === null;

  return (
    <div className="mx-auto grid max-w-6xl items-center gap-8 lg:min-h-[calc(100vh-11rem)] lg:grid-cols-[minmax(0,1.1fr)_26rem] lg:gap-12">
      {/* OP-XY Obsidian / Braun Atelier Hardware Access Faceplate */}
      <div className="chassis-panel hidden overflow-hidden rounded-[20px] lg:flex lg:flex-col">
        <div className="chassis-seam flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2.5">
            <StatusLamp state="green" size="xs" />
            <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
              Access Terminal // Dolphin Apps
            </span>
          </div>
          <div className="flex items-center gap-3">
            <BraunGrille className="h-5 w-20 rounded-[3px]" />
            <div className="flex items-center gap-1.5">
              <TeamPlate number="5199" size="sm" />
              <TeamPlate number="9271" size="sm" muted />
            </div>
          </div>
        </div>

        <div className="space-y-6 p-7">
          <div className="flex items-center gap-5">
            <img
              src="/robot-dolphins-error.png"
              alt="Robot Dolphins from Outer Space logo"
              width={88}
              height={88}
              className="size-22 shrink-0 rounded-[16px] border border-white/15 shadow-pop"
            />
            <div className="min-w-0 space-y-1">
              <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
                FRC Teams 5199 &amp; 9271
              </p>
              <h2 className="text-[1.75rem] leading-[1.15] font-semibold">
                The Robot Dolphins team apps
              </h2>
            </div>
          </div>

          <OledDisplay className="p-4">
            <div className="grid grid-cols-3 gap-3 divide-x divide-white/10">
              <div className="pr-2">
                <p className="font-mono text-[10px] tracking-[0.08em] text-white/45 uppercase">
                  Status
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-sm font-semibold text-[#34d399]">
                  <StatusLamp state="green" size="xs" />
                  READY
                </p>
              </div>
              <div className="px-3">
                <p className="font-mono text-[10px] tracking-[0.08em] text-white/45 uppercase">
                  Teams
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  5199 / 9271
                </p>
              </div>
              <div className="pl-3">
                <p className="font-mono text-[10px] tracking-[0.08em] text-white/45 uppercase">
                  Auth
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#60a5fa]">
                  SLACK · ID
                </p>
              </div>
            </div>
          </OledDisplay>

          <ol className="divide-y border-t text-sm">
            <li className="flex items-baseline gap-3.5 py-3">
              <span className="font-mono text-xs font-semibold text-primary">01</span>
              <span className="text-muted-foreground">
                Work through engineering skills, earn anodized badges, and get signed off on shop tools.
              </span>
            </li>
            <li className="flex items-baseline gap-3.5 py-3">
              <span className="font-mono text-xs font-semibold text-primary">02</span>
              <span className="text-muted-foreground">
                Sign in to the shop, log event attendance, and track season hours.
              </span>
            </li>
            <li className="flex items-baseline gap-3.5 pt-3">
              <span className="font-mono text-xs font-semibold text-primary">03</span>
              <span className="text-muted-foreground">
                Manage robot parts, Onshape releases, vendor carts, and 12V battery health.
              </span>
            </li>
          </ol>
        </div>
      </div>

      <div className="w-full">
      {/* Compact brand strip on smaller screens */}
      <div className="chassis-panel mb-6 flex items-center gap-3.5 rounded-[14px] p-4 lg:hidden">
        <img
          src="/robot-dolphins-error.png"
          alt="Robot Dolphins from Outer Space logo"
          width={48}
          height={48}
          className="size-12 shrink-0 rounded-[10px] border border-white/15 shadow-xs"
        />
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] tracking-[0.08em] text-muted-foreground uppercase">
            FRC 5199 · 9271
          </p>
          <p className="truncate font-heading text-base font-semibold">
            Robot Dolphins team apps
          </p>
        </div>
      </div>

      <PageHeading
        title={displayedPageCopy.title}
        description={displayedPageCopy.description}
      />

      {viewer && (
        <Card className="chassis-panel rounded-[16px]">
          <CardHeader>
            <CardTitle>You are already signed in</CardTitle>
            <CardDescription>
              Continue to your dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="te-key-blue border-0">
              <Link to="/dashboard">Open dashboard</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {!viewer && (
        <Card className="chassis-panel rounded-[16px]">
          <CardHeader>
            <CardTitle>{hasStaleSession ? "Refresh your session" : "Team account"}</CardTitle>
            <CardDescription>
              {hasStaleSession
                ? "Your browser has an incomplete sign-in session. Sign out here, then sign in again."
                : mode === "signIn"
                  ? "Only admin-provisioned accounts can sign in."
                  : "This one-time link can only be used once."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {hasStaleSession ? (
              <Button onClick={() => void signOut()}>
                <LogOut className="size-4" />
                Sign out and reset
              </Button>
            ) : (
              <>
              {mode === "signIn" && (
                <div className="mb-4 space-y-3">
                  {slackSignInFailed && (
                    <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                      That Slack account isn't connected to a Dolphin Apps account yet. Sign in
                      with your username below, then open the Dolphin Apps app in Slack and
                      click <span className="font-medium">Connect my account</span>. After that,
                      Slack sign-in works every time. (Mentors and admins also need an admin to
                      approve their Slack link.)
                    </p>
                  )}
                  <Button
                    type="button"
                    variant="cta"
                    size="lg"
                    className="w-full"
                    onClick={() => void handleSlackSignIn()}
                    disabled={isSlackRedirecting}
                  >
                    {isSlackRedirecting ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Hash className="size-4" />
                    )}
                    Sign in with Slack
                  </Button>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    or use your username
                    <span className="h-px flex-1 bg-border" />
                  </div>
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode !== "signIn" && (
                  <div className="rounded-md border bg-muted/40 p-3 text-sm">
                    {!token && "This page requires a one-time setup or reset link."}
                    {token && preview === undefined && "Checking link…"}
                    {preview === null && "This link is invalid, expired, or already used."}
                    {preview && (
                      <div className="space-y-3">
                        <div>
                          <p className="font-medium">{preview.displayName}</p>
                          {preview.accountNumber && (
                            <p className="text-muted-foreground">Account ID: {preview.accountNumber}</p>
                          )}
                          <p className="text-muted-foreground">
                            Save this username. You will use it every time you sign in.
                          </p>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="generatedUsername">Your username</Label>
                          <div className="flex gap-2">
                            <Input
                              id="generatedUsername"
                              value={preview.username}
                              readOnly
                              className="font-mono text-base font-semibold"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => void handleCopyUsername(preview.username)}
                              aria-label="Copy username"
                            >
                              <Copy className="size-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {invalidCredentialLink ? (
                  <Button asChild className="w-full" variant="outline">
                    <Link to="/auth">Return to sign in</Link>
                  </Button>
                ) : mode === "signIn" ? (
                  <div className="space-y-2">
                    <Label htmlFor="username">Username</Label>
                    <Input
                      id="username"
                      name="username"
                      autoComplete="username"
                      placeholder="avery.s042"
                      required
                    />
                  </div>
                ) : null}
                {!invalidCredentialLink && (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="password">Password</Label>
                      <Input
                        id="password"
                        name="password"
                        type="password"
                        autoComplete={mode === "signIn" ? "current-password" : "new-password"}
                        minLength={8}
                        required
                      />
                    </div>
                    {error && (
                      <p key={error} role="alert" className="animate-shake rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                        {error}
                      </p>
                    )}
                    <Button
                      type="submit"
                      className="w-full"
                      size="lg"
                      variant={mode === "signIn" ? "default" : "cta"}
                      disabled={isSubmitting || (mode !== "signIn" && !preview)}
                    >
                      {isSubmitting ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : mode === "signIn" ? (
                        <LogIn className="size-4" />
                      ) : (
                        <KeyRound className="size-4" />
                      )}
                      {pageCopy.button}
                    </Button>
                  </>
                )}
                {mode === "signIn" && (
                  <p className="text-sm text-muted-foreground">
                    Need access? Ask an admin or mentor to provision your account.
                  </p>
                )}
              </form>
              </>
            )}
          </CardContent>
        </Card>
      )}
      </div>
    </div>
  );
}
