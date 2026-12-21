import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Badges carry status or a count, never decoration. If a badge repeats a
 * heading or label next to it, delete it.
 */
const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border px-2.5 py-0.5 text-[12px] font-semibold w-fit whitespace-nowrap shrink-0 gap-1 [&>svg]:size-3 pointer-events-none transition-colors overflow-hidden tabular-nums",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary/12 text-primary dark:bg-primary/20 dark:text-[#9cc4ff]",
        secondary: "border-transparent bg-muted text-muted-foreground",
        destructive: "border-transparent bg-destructive/12 text-destructive dark:bg-destructive/20",
        outline: "border-border bg-card/80 text-foreground",
        success: "border-transparent bg-success/14 text-success dark:bg-success/18",
        warning: "border-transparent bg-warning/16 text-warning dark:bg-warning/20",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
