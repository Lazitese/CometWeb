import { useEffect, useState } from "react";

export function SplashScreen({ ready }: { ready: boolean }) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => setHidden(true), 180);
    return () => clearTimeout(timer);
  }, [ready]);

  if (hidden) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#F4F8FC] flex flex-col items-center justify-center gap-4 transition-opacity duration-200 ${
        ready ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="w-24 h-24 rounded-full bg-white border border-slate-200/90 p-1 flex items-center justify-center shadow-xs overflow-hidden">
        <img
          src="/images/govlogo.jpeg"
          alt="Prosperity Party"
          className="w-full h-full object-cover rounded-full"
        />
      </div>
      <div className="text-center space-y-1 px-4">
        <div className="text-base font-medium text-[#005894] font-heading">
          አቃቂ ቃሊቲ ክ/ከተማ የሴቶች ክንፍ
        </div>
        <div className="text-xs text-slate-500">
          Prosperity Party · Women&apos;s Wing Sector
        </div>
        <div className="w-24 mx-auto civic-rule rounded-full" />
      </div>
    </div>
  );
}
