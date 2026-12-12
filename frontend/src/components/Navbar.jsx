import React from 'react';
import { LogOut } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import BrandLogo from './BrandLogo';

const HEADER_LANGUAGES = [
  { code: 'en', label: '🇬🇧 EN' },
  { code: 'es', label: '🇪🇸 ES' },
  { code: 'pt', label: '🇧🇷 PT' },
];

export default function Navbar({ isConnected, onViewLanding, onOpenSimulator, onOpenInstallPrompt, onLogout }) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <header className="sticky top-0 z-40 glass-panel border-b border-[#49303d] px-4 py-3">
      <div className="max-w-md md:max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand Logo & Name */}
        <button
          onClick={onViewLanding}
          className="flex items-center gap-2 text-left"
          title="HablaChat"
        >
          <BrandLogo className="h-11" />
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-[#ed87a5]'}`}
            title={isConnected ? 'Live' : 'Connecting'}
          />
        </button>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {HEADER_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                aria-label={lang.label}
                className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition ${
                  language === lang.code
                    ? 'bg-[#351e2b] border-[#ed87a5] text-[#fff5f7]'
                    : 'bg-[#241722] border-[#49303d] text-[#bfb0b9] hover:text-[#fff5f7]'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>

          {/* Log Out Button */}
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 bg-[#351e2b] hover:border-[#ed87a5] active:scale-95 text-[#f5a9bf] hover:text-[#fff5f7] text-xs font-semibold px-3 py-1.5 rounded-full border border-[#a75b75] transition"
            title={t('nav.logout')}
          >
            <LogOut className="w-3.5 h-3.5 text-[#ed87a5]" />
            <span className="hidden sm:inline">{t('nav.logout')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
