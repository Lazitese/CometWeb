import { useEffect, useState } from "react";

export function SplashScreen({ ready }: { ready: boolean }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setHidden(true), 450);
    return () => clearTimeout(timer);
  }, [ready]);

  if (hidden) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#F5F6F8] flex flex-col items-center justify-center gap-4 transition-opacity duration-300 ${
        ready ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="w-24 h-24 rounded-2xl bg-white border border-slate-200/90 p-3 flex items-center justify-center shadow-xs">
        <img
          src="/images/logo.png"
          alt="COMET"
          className="w-full h-full object-contain"
        />
      </div>
      <div className="text-center space-y-1">
        <div className="text-base font-semibold tracking-tight text-[#0B1D33] font-heading">
          COMET Portal
        </div>
        <div className="w-24 mx-auto civic-rule rounded-full" />
      </div>
    </div>
  );
}
