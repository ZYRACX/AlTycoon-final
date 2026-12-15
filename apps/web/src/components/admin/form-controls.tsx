import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const CONTROL =
  "w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

export const SelectField = forwardRef<
  HTMLSelectElement,
  { id: string; label: string; error?: string; children: React.ReactNode } & SelectHTMLAttributes<HTMLSelectElement>
>(function SelectField({ id, label, error, children, className, ...props }, ref) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        ref={ref}
        id={id}
        aria-invalid={error ? true : undefined}
        className={cn(CONTROL, "h-9", className)}
        {...props}
      >
        {children}
      </select>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
});

export const TextAreaField = forwardRef<
  HTMLTextAreaElement,
  { id: string; label: string; error?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>
>(function TextAreaField({ id, label, error, className, ...props }, ref) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={3}
        aria-invalid={error ? true : undefined}
        className={cn(CONTROL, "py-2", className)}
        {...props}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
});

export function ToggleField({
  id,
  label,
  hint,
  ...props
}: { id: string; label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label htmlFor={id} className="flex items-start gap-2.5 text-sm">
      <input id={id} type="checkbox" className="mt-0.5 size-4 rounded border-input accent-emerald-500" {...props} />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}
