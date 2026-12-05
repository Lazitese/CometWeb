import type { ReactNode } from "react";

interface ProsperityHeaderCardProps {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * Shared Prosperity Blue page header card with subtle static sunrise arcs
 * and top-right Prosperity Party emblem across all app screens.
 */
export function ProsperityHeaderCard({
  title,
  subtitle,
  leading,
  actions,
  children,
  className = "",
}: ProsperityHeaderCardProps) {
  return (
    <section
      className={`relative rounded-2xl bg-[#005894] border border-[#05386B] shadow-sm text-white overflow-hidden animate-card-enter ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 320 320"
        fill="none"
        className="pointer-events-none absolute -right-14 -top-14 sm:-right-16 sm:-top-16 w-[210px] sm:w-[270px] h-[210px] sm:h-[270px] text-white/[0.12]"
      >
        <circle cx="160" cy="160" r="68" stroke="currentColor" strokeWidth="1" />
        <circle cx="160" cy="160" r="102" stroke="currentColor" strokeWidth="1" />
        <circle cx="160" cy="160" r="138" stroke="currentColor" strokeWidth="1" />
      </svg>

      <div className="relative z-10 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0 flex-1">
            {leading}
            <div className="min-w-0 space-y-1">
              <div className="text-xl sm:text-2xl font-medium text-white font-heading leading-snug">
                {title}
              </div>
              {subtitle && (
                <div className="text-xs sm:text-sm text-sky-50/85 leading-relaxed">
                  {subtitle}
                </div>
              )}
              {actions && (
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  {actions}
                </div>
              )}
            </div>
          </div>

          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-white shadow-md ring-2 ring-white/40 overflow-hidden shrink-0 -mt-1 -mr-1 sm:-mt-1.5 sm:-mr-1.5">
            <img
              src="/images/govlogo.jpeg"
              alt="Prosperity Party"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
        </div>

        {children}
      </div>
    </section>
  );
}
