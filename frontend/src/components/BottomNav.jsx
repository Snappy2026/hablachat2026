import React from 'react';
import { MessageCircle, CalendarCheck, Settings } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function BottomNav({ activeTab, setActiveTab, pendingReviewCount, onPrefetchTab }) {
  const { t } = useLanguage();

  const tabs = [
    {
      id: 'messages',
      label: t('nav.messages'),
      icon: MessageCircle,
    },
    {
      id: 'bookings',
      label: t('nav.bookings'),
      icon: CalendarCheck,
    },
    {
      id: 'settings',
      label: t('nav.settings'),
      icon: Settings,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 glass-panel border-t border-[#49303d] px-3 py-2 pb-safe">
      <div className="max-w-md md:max-w-7xl mx-auto grid grid-cols-3 gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              onPointerEnter={() => onPrefetchTab?.(tab.id)}
              onFocus={() => onPrefetchTab?.(tab.id)}
              className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors ${
                isActive
                  ? 'text-[#ed87a5] bg-[#351e2b] border border-[#a75b75]/50 font-semibold'
                  : 'text-[#bfb0b9] hover:text-[#fff5f7] hover:bg-[#241722]'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${isActive ? 'scale-110 text-[#ed87a5]' : ''} transition-transform`} />
                {tab.badge && (
                  <span className={`absolute -top-1.5 -right-2 px-1.5 py-0.2 min-w-[18px] text-center text-[10px] font-bold rounded-full animate-bounce shadow-md ${tab.badgeColor}`}>
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-1 tracking-tight leading-tight">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
