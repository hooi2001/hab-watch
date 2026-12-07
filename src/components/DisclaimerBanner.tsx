import React from 'react';
import { AlertTriangle, Info, ShieldCheck } from 'lucide-react';
import { Language } from '../types/hab';
import { getTranslation } from '../translations/i18n';

interface DisclaimerBannerProps {
  lang: Language;
}

export const DisclaimerBanner: React.FC<DisclaimerBannerProps> = ({ lang }) => {
  const t = getTranslation(lang);

  return (
    <div className="w-full bg-gradient-to-r from-amber-950/70 via-slate-900/90 to-amber-950/70 border-b border-amber-500/30 text-amber-200 px-3 sm:px-6 py-1.5 text-xs shadow-sm backdrop-blur-sm z-30">
      <div className="w-full max-w-[1920px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-4">
        <div className="flex items-center gap-2 text-center sm:text-left min-w-0">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 animate-pulse" />
          <span className="leading-tight text-[11px] sm:text-xs">
            <strong className="text-amber-300 font-bold tracking-wide uppercase mr-1">Advisory Only:</strong>
            {t.disclaimer}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-amber-300/70 text-[11px] shrink-0 font-medium">
          <Info className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
          <span>{t.calibrationNotice}</span>
        </div>
      </div>
    </div>
  );
};
