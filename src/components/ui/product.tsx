import {
  forwardRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { cva } from "class-variance-authority";
import { X } from "lucide-react";
import { twMerge } from "tailwind-merge";

const buttonVariants = cva(
  "inline-flex min-h-11 max-w-full shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg enabled:hover:bg-accent/90",
        secondary: "border border-line bg-surface text-fg hover:bg-surface-2",
        ghost: "text-muted hover:bg-surface-2 hover:text-fg",
      },
    },
    defaultVariants: { variant: "secondary" },
  },
);

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }
>(function Button({ variant, className, type = "button", ...props }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={twMerge(buttonVariants({ variant }), className)}
      {...props}
    />
  );
});

export function Panel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={twMerge("rounded-xl border border-line bg-surface p-5", className)}
      {...props}
    />
  );
}

export function Badge({
  children,
  accent = false,
  title,
  tone = "neutral",
  ...props
}: {
  children: ReactNode;
  accent?: boolean;
  title?: string;
  tone?: "neutral" | "warning" | "danger" | "muted";
} & Omit<HTMLAttributes<HTMLSpanElement>, "children" | "title" | "className">) {
  const toneClass = {
    neutral: accent ? "border-accent text-accent" : "border-line text-muted",
    warning: "border-amber-500/40 bg-amber-400/10 text-amber-300",
    danger: "border-rose-600/40 bg-rose-400/10 text-rose-300",
    muted: "border-line text-muted",
  }[tone];
  return (
    <span
      title={title}
      {...props}
      className={`inline-flex rounded-md border px-2 py-1 text-xs ${toneClass}`}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "min-h-11 w-full min-w-0 rounded-lg border border-control bg-surface px-3 py-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent";
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={twMerge(inputClass, props.className)} />;
}
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={twMerge(inputClass, "min-h-24", props.className)} />;
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  closeLabel = "Close dialog",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  closeLabel?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay" />
        <Dialog.Content className="modal-shell fixed left-1/2 top-1/2 z-50 max-h-dvh w-full max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-line bg-surface p-6 text-fg shadow-xl">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="text-xl font-medium">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" className="px-3" aria-label={closeLabel}>
                <X size={18} />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-6 mt-1 text-sm text-muted">
            {description}
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
