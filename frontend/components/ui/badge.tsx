import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const variantStyles: Record<string, string> = {
  default: "border-transparent bg-primary text-primary-foreground",
  secondary: "border-transparent bg-secondary text-secondary-foreground",
  outline: "text-foreground",
  telegram: "border-transparent bg-telegram/10 text-telegram",
  twitter: "border-transparent bg-twitter/10 text-twitter",
  instagram: "border-transparent bg-instagram/10 text-instagram",
  linkedin: "border-transparent bg-linkedin/10 text-linkedin",
};

export interface BadgeProps extends HTMLAttributes<HTMLDivElement> {
  variant?: keyof typeof variantStyles;
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
        variantStyles[variant] || variantStyles.default,
        className
      )}
      {...props}
    />
  );
}

export { Badge };
