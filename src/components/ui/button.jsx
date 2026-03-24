import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 outline-none focus-visible:ring-4 focus-visible:ring-ring/20",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_16px_32px_rgba(48,85,214,0.22)] hover:-translate-y-0.5 hover:shadow-[0_18px_36px_rgba(48,85,214,0.28)]",
        outline:
          "border border-border bg-white/90 text-foreground hover:-translate-y-0.5 hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:-translate-y-0.5",
        ghost: "text-foreground hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        warm:
          "bg-[linear-gradient(135deg,#ff8f4f,#ffb85f)] text-white shadow-[0_16px_32px_rgba(255,143,79,0.24)] hover:-translate-y-0.5 hover:shadow-[0_18px_36px_rgba(255,143,79,0.3)]",
        soft:
          "bg-white/[0.88] text-foreground shadow-[0_14px_28px_rgba(33,31,82,0.08)] hover:-translate-y-0.5"
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-9 px-4 text-xs",
        lg: "h-12 px-6 text-base",
        icon: "size-10 rounded-full"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

function Button({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />
  );
}

export { Button, buttonVariants };
