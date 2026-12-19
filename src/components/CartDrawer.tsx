import { X, Plus, Minus, Trash2, Users, AlertCircle } from 'lucide-react';
import type { CartItem, Restaurant } from '../types';
import { formatINR } from '../lib/api';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  restaurant: Restaurant | null;
  items: CartItem[];
  onUpdateQty: (foodItemId: string, delta: number) => void;
  onClear: () => void;
  onCheckoutSolo: () => void;
  onStartGroupInstead: () => void;
}

export function CartDrawer({
  open,
  onClose,
  restaurant,
  items,
  onUpdateQty,
  onClear,
  onCheckoutSolo,
  onStartGroupInstead,
}: CartDrawerProps) {
  if (!open) return null;

  const soloTotal = items.reduce((s, i) => s + i.individualPrice * i.quantity, 0);
  const groupPotential = items.reduce((s, i) => s + i.groupPrice * i.quantity, 0);
  const missedSavings = Math.max(0, soloTotal - groupPotential);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/40 cursor-pointer" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="px-6 py-4 border-b border-[#E8E3DC] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#1C1917]">Solo Cart</h2>
            {restaurant && (
              <p className="text-xs text-[#665F57]">{restaurant.name} · Individual pricing</p>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close cart"
            className="p-2 rounded-lg hover:bg-[#FAF9F7] text-[#665F57]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-base font-semibold text-[#1C1917]">Your solo cart is empty</p>
              <p className="text-xs text-[#665F57]">
                Join a hostel group order to unlock campus discounts, or add dishes from Explore Food.
              </p>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-xl bg-[#FFF4EB] border border-[#FFE3CC] text-xs text-[#9A3412] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Individual orders do <strong>not</strong> receive group discounts. Start a group
                  with these items to save up to <strong>{formatINR(missedSavings + 26)}</strong>.
                </span>
              </div>

              <div className="divide-y divide-[#F0EBE4]">
                {items.map((item) => (
                  <div key={item.foodItemId} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1C1917] truncate">{item.name}</p>
                      <p className="text-xs font-mono tabular-nums text-[#665F57]">
                        {formatINR(item.individualPrice)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => onUpdateQty(item.foodItemId, -1)}
                        className="w-7 h-7 rounded border border-[#E8E3DC] flex items-center justify-center"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center font-mono text-xs font-semibold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => onUpdateQty(item.foodItemId, 1)}
                        className="w-7 h-7 rounded border border-[#E8E3DC] flex items-center justify-center"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={onClear}
                className="inline-flex items-center gap-1 text-xs text-[#665F57] hover:text-[#B91C1C]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear cart
              </button>
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 border-t border-[#E8E3DC] space-y-3 bg-[#FAF9F7]">
            <div className="flex justify-between text-sm tabular-nums">
              <span className="text-[#665F57]">Food subtotal (solo price)</span>
              <span className="font-mono font-bold text-[#1C1917]">{formatINR(soloTotal)}</span>
            </div>
            <button
              onClick={onStartGroupInstead}
              className="w-full py-3 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              <Users className="w-4 h-4" />
              Start Group & Save {formatINR(missedSavings + 26)}
            </button>
            <button
              onClick={onCheckoutSolo}
              className="w-full py-2.5 rounded-xl bg-white border border-[#E8E3DC] text-[#1C1917] text-sm font-semibold hover:bg-[#F3EFEA]"
            >
              Checkout Solo at Full Price
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
