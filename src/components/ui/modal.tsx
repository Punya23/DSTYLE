"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useDialog } from "@/hooks/use-dialog";
import { cn } from "@/lib/utils";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
  size?: "sm" | "md" | "lg";
}

export function Modal({
  open,
  onClose,
  children,
  className,
  title,
  size = "md",
}: ModalProps) {
  const panelRef = useDialog<HTMLDivElement>(open, onClose);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-brand-ink/55"
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "relative bg-brand-ivory z-10 overflow-auto w-full max-h-[88vh] sm:max-h-[90vh] outline-none",
              {
                "sm:max-w-sm": size === "sm",
                "sm:max-w-lg": size === "md",
                "sm:max-w-3xl": size === "lg",
              },
              className
            )}
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 z-10 p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-brand-grey-dark hover:text-brand-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
              aria-label="Close"
            >
              <X size={20} strokeWidth={1.5} />
            </button>
            {title && (
              <div className="px-5 pt-7 sm:px-9 sm:pt-9">
                <h2 className="pr-10 font-display text-[1.9rem] leading-[1.08] text-brand-ink text-balance">{title}</h2>
              </div>
            )}
            <div className={title ? "px-5 pt-6 pb-8 sm:px-9 sm:pb-9" : "p-7 pt-12"}>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
