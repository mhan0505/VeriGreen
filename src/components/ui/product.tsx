import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { cva } from "class-variance-authority";
import { Info, X } from "lucide-react";
import { twMerge } from "tailwind-merge";

const buttonVariants = cva(
  "inline-flex min-h-11 max-w-full shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-accent-fg enabled:hover:bg-accent/90",
        secondary: "bg-surface-2 text-accent enabled:hover:bg-accent/15",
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
      className={twMerge("bg-surface p-5", className)}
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
    neutral: accent ? "text-accent bg-surface-2" : "bg-bg text-muted",
    warning: "bg-amber-400/15 text-amber-300",
    danger: "bg-rose-400/10 text-rose-300",
    muted: "text-muted",
  }[tone];
  return (
    <span
      title={title}
      {...props}
      className={`inline-flex px-2 py-1 text-xs font-medium ${toneClass}`}
    >
      {children}
    </span>
  );
}

/**
 * Secondary explanation that stays out of the way until someone hovers or
 * focuses the info icon. The tooltip stays in the DOM (opacity only) so
 * screen readers and text checks keep the full wording; Escape/blur closes it.
 */
export function InfoTip({
  label,
  children,
  align = "start",
  className,
  ...props
}: {
  label: string;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
} & Omit<HTMLAttributes<HTMLSpanElement>, "children" | "className">) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
  }>({ left: 0, width: 256 });
  function position() {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(256, window.innerWidth - 16);
    const desired = align === "end" ? rect.right - width : rect.left;
    const left = Math.max(8, Math.min(desired, window.innerWidth - width - 8));
    // Open below the trigger when there is not enough room above it.
    if (rect.top < 132) setPlace({ left, width, top: rect.bottom + 8 });
    else setPlace({ left, width, bottom: window.innerHeight - rect.top + 8 });
  }
  function show() {
    position();
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    const update = () => position();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open]);
  return (
    <span
      {...props}
      className={twMerge("inline-flex shrink-0 align-middle", className)}
      onMouseEnter={show}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}
        className="inline-flex size-6 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Info aria-hidden size={13} />
      </button>
      <span
        id={id}
        role="tooltip"
        style={place}
        className={twMerge(
          "pointer-events-none fixed z-50 rounded-lg border border-line bg-surface p-3 text-left text-xs font-normal leading-relaxed text-fg shadow-lg transition-opacity",
          open ? "opacity-100" : "opacity-0",
        )}
      >
        {children}
      </span>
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
        <Dialog.Content className="modal-shell fixed left-1/2 top-1/2 z-50 max-h-dvh w-full max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg bg-surface p-6 text-fg shadow-xl">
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
