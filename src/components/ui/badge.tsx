import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {}

export function Badge({ className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-amber-300/70 bg-amber-100/85 px-2 py-1 text-xs font-medium text-amber-950 shadow-sm transition-colors dark:border-amber-700/70 dark:bg-amber-950/70 dark:text-amber-100",
        className
      )}
      {...props}
    />
  );
}
