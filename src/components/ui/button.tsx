import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 outline-none focus-visible:ring-ring/45 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        /** The one main action on a page. Signal red tactile keycap. */
        cta: "border border-[#a11a24] bg-cta text-cta-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_2px_0_#84141c,0_4px_10px_-3px_rgb(212_42_54/0.4)] hover:bg-cta-hover active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)]",
        default: "border border-[#0f3266] bg-[#16478e] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.24),0_2px_0_#0c2752,0_4px_10px_-3px_rgb(22_71_142/0.35)] hover:bg-[#1b54a6] active:translate-y-[1px] active:shadow-[inset_0_1px_2px_rgb(0_0_0/0.25)] dark:border-[#2457a8] dark:bg-[#1a4f9e] dark:hover:bg-[#215db6]",
        /** Removes or undoes something. Quiet until you mean it. */
        destructive:
          "border border-destructive/35 bg-card text-destructive shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1.5px_0_rgb(0_0_0/0.2)] hover:border-destructive hover:bg-destructive hover:text-white dark:hover:text-white",
        outline:
          "border border-input bg-card text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_1.5px_0_rgb(0_0_0/0.14)] hover:border-foreground/25 hover:bg-accent active:translate-y-[1px] dark:border-white/12 dark:bg-[#20242e] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_0_#090b0f] dark:hover:border-white/20 dark:hover:bg-[#262b36]",
        secondary: "border border-border/80 bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
        link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-8 gap-1.5 rounded-[8px] px-3 text-[13px]",
        lg: "h-12 rounded-[12px] px-6 text-base",
        icon: "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  pending = false,
  children,
  disabled,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Shows a spinner and blocks clicks while an action is running. */
    pending?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={asChild ? undefined : disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}

export { Button, buttonVariants };
