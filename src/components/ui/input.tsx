import { forwardRef, useId } from "react";
import { cn } from "@/lib/utils";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, className, id: givenId, ...props }, ref) => {
    const fallbackId = useId();
    const id = givenId ?? fallbackId;
    return (
      <div className="flex flex-col gap-2">
        {label && (
          <label
            htmlFor={id}
            className="text-[11px] font-sans font-medium tracking-[0.16em] uppercase text-brand-ink"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            // 16px on touch, 14px from `sm` up: iOS Safari auto-zooms the page
            // when a focused input's font-size is under 16px, and that zoom is
            // never undone — it strands the customer mid-form.
            "w-full border border-brand-ivory-deep bg-white px-4 py-3 text-base sm:text-sm font-sans text-brand-ink placeholder:text-[#a89f92] transition-[border-color,box-shadow] duration-300 focus:border-brand-gold focus:outline-none focus:ring-1 focus:ring-brand-gold/30",
            { "border-brand-wine focus:border-brand-wine focus:ring-brand-wine/25": !!error },
            className
          )}
          {...props}
        />
        {error && (
          <p id={`${id}-error`} className="text-xs font-sans text-brand-wine">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";

export { Input };
