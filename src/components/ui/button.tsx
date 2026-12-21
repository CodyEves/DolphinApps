import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.3,1.5,0.5,1)] active:scale-[0.96] active:duration-75 disabled:pointer-events-none disabled:opacity-50 disabled:active:scale-100 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 outline-none focus-visible:ring-ring/45 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        /** The one main action on a page. Flame red. */
        cta: "bg-cta text-cta-foreground shadow-[0_8px_18px_-8px_rgb(212_42_54/0.7)] hover:-translate-y-0.5 hover:bg-cta-hover hover:shadow-[0_12px_22px_-8px_rgb(212_42_54/0.75)]",
        default:
          "bg-[#16478e] text-white shadow-[0_8px_18px_-9px_rgb(22_71_142/0.75)] hover:-translate-y-0.5 hover:bg-[#1b54a6] hover:shadow-[0_12px_22px_-9px_rgb(22_71_142/0.8)] dark:bg-[#2460b8] dark:hover:bg-[#2c6dcc]",
        /** Removes or undoes something. Quiet until you mean it. */
        destructive:
          "border-[1.5px] border-destructive/35 bg-card text-destructive hover:border-destructive hover:bg-destructive hover:text-white dark:hover:text-white",
        outline:
          "border-[1.5px] border-input bg-card text-foreground hover:border-primary/55 hover:bg-accent hover:text-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-[#d5e3f8] dark:hover:bg-[#1e3d74]",
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
        link: "h-auto rounded-none px-0 text-primary underline-offset-4 hover:underline active:scale-100",
      },
      size: {
        default: "h-10 px-[18px]",
        sm: "h-8 gap-1.5 px-3.5 text-[13px]",
        lg: "h-12 px-7 text-base",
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
