import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Utensils } from 'lucide-react';
import balanceJson from '../../../functions/src/config/balance.json';
import { callBuyFood } from '../firebase/api';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { formatRupiah } from '../firebase/gameTime';
import { localSimulation, PREVIEW_SHOP_MENU } from '../firebase/localSimulation';
import type { ShopMenuItem } from '../types/game';
import { FoodIcon } from './GameIcons';
import { ModalShell } from './ModalShell';

const FOOD_MOOD_GAIN = Number(balanceJson.vitalsPolicy.dailyMoodCaps.food.perActionGain);

interface WarungModalProps {
  open: boolean;
  money: number;
  venueName?: string;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const WarungModal: React.FC<WarungModalProps> = ({
  open,
  money,
  venueName = 'Warung Teh Neng',
  onClose,
  onNotify,
}) => {
  const [items, setItems] = useState<ShopMenuItem[]>(PREVIEW_SHOP_MENU);
  const [buyingId, setBuyingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (localSimulation.isActive()) {
      setItems(PREVIEW_SHOP_MENU);
      return;
    }

    const path = 'shop_menu';
    const q = query(collection(db, path), where('available', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ShopMenuItem);
        if (list.length > 0) {
          list.sort((a, b) => a.price - b.price);
          setItems(list);
        } else {
          setItems(PREVIEW_SHOP_MENU);
        }
      },
      (err) => {
        setItems(PREVIEW_SHOP_MENU);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch (wrapped) {
          onNotify((wrapped as Error).message.slice(0, 140));
        }
      }
    );
    return () => unsub();
  }, [open, onNotify]);

  if (!open) return null;

  const handleBuy = async (item: ShopMenuItem) => {
    if (buyingId) return;
    setBuyingId(item.id);
    try {
      const res = await callBuyFood(item.id);
      onNotify(
        `Nuhun! ${res.itemName} dinikmati. Mood +${FOOD_MOOD_GAIN} (maks +${balanceJson.vitalsPolicy.dailyMoodCaps.food.dailyMaxGain}/hari)! Saldo: ${formatRupiah(res.money)}`
      );
    } catch (err) {
      onNotify((err as Error)?.message || 'Gagal membeli makanan.');
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={venueName}
      subtitle={
        <>
          Saldo:{' '}
          <span className="text-emerald-300 font-semibold font-mono tabular-nums">
            {formatRupiah(money)}
          </span>
        </>
      }
      icon={<Utensils className="h-4 w-4 sm:h-5 sm:w-5" />}
      iconBgClass="bg-amber-500/15 border-amber-400/35 text-amber-300"
      accentBorderClass="border-amber-500/35"
      maxWidthClass="sm:max-w-md"
    >
      <div className="p-3.5 sm:p-4 space-y-2.5">
        {items.map((item) => {
          const affordable = money >= item.price;
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1326]/85 p-3 hover:border-amber-400/30 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <FoodIcon itemId={item.id} className="h-10 w-10" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{item.name}</div>
                  <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
                    {item.description}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                    {item.hungerRestore > 0 && (
                      <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-300 font-medium tabular-nums">
                        +{item.hungerRestore} Lapar
                      </span>
                    )}
                    {item.thirstRestore > 0 && (
                      <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-sky-300 font-medium tabular-nums">
                        +{item.thirstRestore} Haus
                      </span>
                    )}
                    {item.energyRestore > 0 && (
                      <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300 font-medium tabular-nums">
                        +{item.energyRestore} Energi
                      </span>
                    )}
                    <span className="rounded-md bg-fuchsia-500/15 px-1.5 py-0.5 text-fuchsia-300 font-medium tabular-nums">
                      +{FOOD_MOOD_GAIN} Mood
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!affordable || buyingId !== null}
                onClick={() => void handleBuy(item)}
                className="min-h-[42px] shrink-0 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 active:scale-95 disabled:bg-slate-800 disabled:text-slate-500 font-mono tabular-nums cursor-pointer"
              >
                {buyingId === item.id ? '...' : formatRupiah(item.price)}
              </button>
            </div>
          );
        })}
      </div>
    </ModalShell>
  );
};
