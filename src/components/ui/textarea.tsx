import type * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "border-input placeholder:text-muted-foreground/75 hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive flex min-h-20 w-full rounded-[8px] border bg-[#ecebe5] px-3 py-2 text-base shadow-[inset_0_1.5px_3px_rgb(16_18_24/0.09)] transition-[color,box-shadow,border-color] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:border-white/10 dark:bg-[#0e1015] dark:shadow-[inset_0_2px_4px_rgb(0_0_0/0.6)]",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
