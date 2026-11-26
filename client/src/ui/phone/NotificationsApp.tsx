import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellOff,
  Briefcase,
  Car,
  CheckCheck,
  Home,
  MessageSquare,
  Receipt,
  Scale,
  UserPlus,
} from 'lucide-react';
import type { PhoneNotificationCategory, PhoneNotificationItem } from '../../types/game';
import { NOTIFICATION_CATEGORY_LABELS } from './notificationsHelper';

interface NotificationsAppProps {
  items: PhoneNotificationItem[];
  mutedCategories: PhoneNotificationCategory[];
  seenIds: string[];
  onToggleMuteCategory: (cat: PhoneNotificationCategory) => void;
  onMarkAllSeen: () => void;
  onActivateNotification: (item: PhoneNotificationItem) => void;
}

const CATEGORY_ORDER: PhoneNotificationCategory[] = [
  'friend_requests',
  'messages',
  'p2p',
  'bills',
  'property',
  'vehicles',
  'quests',
  'law',
];

function CategoryIcon({ cat }: { cat: PhoneNotificationCategory }) {
  switch (cat) {
    case 'friend_requests':
      return <UserPlus className="h-4 w-4 text-[#7BC4EB]" />;
    case 'messages':
      return <MessageSquare className="h-4 w-4 text-[#7ECBA1]" />;
    case 'p2p':
      return <ArrowLeftRight className="h-4 w-4 text-[#F2B84B]" />;
    case 'bills':
      return <Receipt className="h-4 w-4 text-[#F7D166]" />;
    case 'property':
      return <Home className="h-4 w-4 text-[#9E88F5]" />;
    case 'vehicles':
      return <Car className="h-4 w-4 text-[#7BC4EB]" />;
    case 'quests':
      return <Briefcase className="h-4 w-4 text-emerald-300" />;
    case 'law':
      return <Scale className="h-4 w-4 text-[#EC7C70]" />;
  }
}

export const NotificationsApp: React.FC<NotificationsAppProps> = ({
  items,
  mutedCategories,
  seenIds,
  onToggleMuteCategory,
  onMarkAllSeen,
  onActivateNotification,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | PhoneNotificationCategory>('all');
  const [showFiltersBar, setShowFiltersBar] = useState(false);

  const mutedSet = useMemo(() => new Set(mutedCategories), [mutedCategories]);
  const seenSet = useMemo(() => new Set(seenIds), [seenIds]);

  const visibleItems = useMemo(() => {
    if (filterCat === 'all') return items;
    return items.filter((item) => item.category === filterCat);
  }, [items, filterCat]);

  const unreadCount = useMemo(
    () => items.filter((i) => !mutedSet.has(i.category) && !seenSet.has(i.id)).length,
    [items, mutedSet, seenSet]
  );

  return (
    <div className="flex h-full flex-col bg-[#121931] text-[#FFFDF8]">
      {/* Toolbar Atas */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#182140] px-3 py-2 shrink-0">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
          <Bell className="h-3.5 w-3.5 text-[#F08A5D]" />
          <span>{unreadCount > 0 ? `${unreadCount} Belum Dibaca` : 'Semua Terpantau'}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowFiltersBar((v) => !v)}
            className={`min-h-[34px] rounded-lg border px-2 text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
              showFiltersBar
                ? 'border-[#3BA9A4] bg-[#3BA9A4]/25 text-[#7ECBA1]'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <BellOff className="h-3 w-3" />
            Bisukan ({mutedCategories.length})
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={onMarkAllSeen}
            className="min-h-[34px] rounded-lg bg-[#3BA9A4] px-2.5 text-[10px] font-bold text-[#10172C] hover:bg-[#4ec0ba] disabled:opacity-40 flex items-center gap-1 cursor-pointer"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Tandai Baca
          </button>
        </div>
      </div>

      {/* Panel Toggle Kategori Dibisukan */}
      {showFiltersBar && (
        <div className="border-b border-white/10 bg-[#151E3A] px-3 py-2.5 space-y-2 shrink-0">
          <div className="text-[10px] font-semibold text-slate-300">
            Atur Kategori Notifikasi (kategori nonaktif tidak menambah lencana HP):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_ORDER.map((cat) => {
              const isMuted = mutedSet.has(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onToggleMuteCategory(cat)}
                  className={`min-h-[32px] rounded-lg border px-2 text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                    isMuted
                      ? 'border-rose-400/35 bg-rose-500/15 text-rose-200 line-through'
                      : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                  }`}
                >
                  {NOTIFICATION_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Tab Horizontal */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-[#141C36] px-3 py-2 shrink-0">
        <button
          type="button"
          onClick={() => setFilterCat('all')}
          className={`min-h-[32px] rounded-lg px-2.5 text-[10px] font-bold shrink-0 cursor-pointer ${
            filterCat === 'all'
              ? 'bg-[#F7D166] text-[#10172C]'
              : 'bg-white/5 text-slate-300 hover:bg-white/10'
          }`}
        >
          Semua ({items.length})
        </button>
        {CATEGORY_ORDER.map((cat) => {
          const count = items.filter((i) => i.category === cat).length;
          if (count === 0) return null;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`min-h-[32px] rounded-lg px-2.5 text-[10px] font-bold shrink-0 cursor-pointer ${
                filterCat === cat
                  ? 'bg-[#3BA9A4] text-[#10172C]'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {NOTIFICATION_CATEGORY_LABELS[cat]} ({count})
            </button>
          );
        })}
      </div>

      {/* Daftar Notifikasi */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {visibleItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 py-10 px-4 text-center space-y-1.5">
            <div className="text-xs font-semibold text-slate-300">Tidak ada notifikasi aktif</div>
            <p className="text-[11px] text-slate-400">
              Peringatan pesan baru, permintaan teman, tagihan, kendaraan, dan penawaran properti akan muncul di sini.
            </p>
          </div>
        ) : (
          visibleItems.map((item) => {
            const isSeen = seenSet.has(item.id);
            const isMuted = mutedSet.has(item.category);
            const borderClass =
              item.severity === 'critical'
                ? 'border-[#EC7C70]/55 bg-[#2A192A]'
                : item.severity === 'warning'
                  ? 'border-[#F7D166]/45 bg-[#23243B]'
                  : 'border-white/10 bg-[#19223E]';

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 transition-opacity ${borderClass} ${
                  isSeen || isMuted ? 'opacity-70' : 'opacity-100'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    {item.severity === 'critical' ? (
                      <AlertTriangle className="h-4 w-4 text-[#EC7C70]" />
                    ) : (
                      <CategoryIcon cat={item.category} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {NOTIFICATION_CATEGORY_LABELS[item.category]}
                        {isMuted ? ' · Dibisukan' : ''}
                      </span>
                      {!isSeen && !isMuted && (
                        <span className="h-2 w-2 rounded-full bg-[#EC7C70] shrink-0" />
                      )}
                    </div>
                    <div className="text-xs font-bold text-[#FFFDF8] mt-0.5">{item.title}</div>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{item.detail}</p>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onActivateNotification(item)}
                        className="min-h-[34px] rounded-xl bg-[#3BA9A4]/25 border border-[#3BA9A4]/50 px-3 text-[11px] font-bold text-[#7ECBA1] hover:bg-[#3BA9A4]/40 cursor-pointer"
                      >
                        {item.actionLabel}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default NotificationsApp;
