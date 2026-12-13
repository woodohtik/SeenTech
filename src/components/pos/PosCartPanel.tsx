import React from 'react';
import { b2bDataFromCustomer, type B2BData } from './b2bBuyer';
import { ShoppingCart, Trash2, CreditCard, User, Scissors, Package, X, Image as ImageIcon, Camera, UserPlus } from 'lucide-react';
import { Combobox, Transition } from '@headlessui/react';
import { Customer } from '../../types';
import { cn } from '../../lib/utils';
import { PriceDisplay } from '../PriceDisplay';
import { PieceQuantityInput } from './PieceQuantityInput';
import { type LengthUnit } from '../../utils/lengthSale';
import LengthQuantityControl from './LengthQuantityControl';
import type { TFunction, i18n } from 'i18next';
import type { OrderItem } from '../../types';
import { PhoneText } from '../ui/PhoneText';
import OffersSummary from '../offers/OffersSummary';
import type { CartOffers } from '../../lib/offers/offersCart';
import { useReportPosCartOnScreen } from '../../lib/posCartOnScreen';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface PosCartPanelProps {
  isMobilePanel: boolean;
  t: TFunction<"translation", undefined>;
  cart: OrderItem[];
  setShowCartOnMobile: React.Dispatch<React.SetStateAction<boolean>>;
  selectedCustomer: Customer | null;
  setSelectedCustomer: React.Dispatch<React.SetStateAction<Customer | null>>;
  setIsB2B: React.Dispatch<React.SetStateAction<boolean>>;
  setB2bData: React.Dispatch<React.SetStateAction<B2BData>>;
  setCustomerQuery: React.Dispatch<React.SetStateAction<string>>;
  customers: Customer[];
  customerQuery: string;
  setIsAddCustomerModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  customerUnpaidBalance: number;
  setIsDebtModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  focusedItemId: string | null;
  setFocusedItemId: React.Dispatch<React.SetStateAction<string | null>>;
  handleItemImageUpload: (itemId: string, e: React.ChangeEvent<HTMLInputElement, Element>) => void;
  tv: (key: string, defaultValue?: string | undefined) => string;
  i18n: i18n;
  updateQuantity: (id: string, delta: number) => void;
  setLengthQuantity: (id: string, value: number, unit: LengthUnit) => void;
  removeFromCart: (id: string) => void;
  subTotalAmount: number;
  calculatedDiscountAmount: number;
  /** seen-promotional-offers-task.md: the offers on this cart, and «بدون عرض». */
  offers?: CartOffers;
  onToggleOffer?: (offerId: string) => void;
  isTaxEnabled: boolean;
  vatRate: number;
  taxAmount: number;
  totalAmount: number;
  setIsPaymentModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPaidAmount: React.Dispatch<React.SetStateAction<number>>;
}

export default function PosCartPanel({ isMobilePanel, t, cart, setShowCartOnMobile, selectedCustomer, setSelectedCustomer, setIsB2B, setB2bData, setCustomerQuery, customers, customerQuery, setIsAddCustomerModalOpen, customerUnpaidBalance, setIsDebtModalOpen, focusedItemId, setFocusedItemId, handleItemImageUpload, tv, i18n, updateQuantity, setLengthQuantity, removeFromCart, subTotalAmount, calculatedDiscountAmount, offers, onToggleOffer, isTaxEnabled, vatRate, taxAmount, totalAmount, setIsPaymentModalOpen, setPaidAmount }: PosCartPanelProps) {
  // The side cart (not the phone's drawer) tells the shell it is on screen, so the
  // assistant's floating button gives way (seen-assistant-button-sales-side-task.md).
  useReportPosCartOnScreen(!isMobilePanel);
  return (
    <div data-pos-cart={isMobilePanel ? 'drawer' : 'side'} className="flex flex-col h-full bg-surface">
      {/* Cart Header */}
      <div className="p-4 main-640:px-6 main-640:py-5 border-b border-border flex items-center justify-between shrink-0 relative">
        <div className="flex items-center gap-2">
          {isMobilePanel && <div className="main-720:hidden w-10 h-1 bg-border rounded-full absolute top-2 left-1/2 -translate-x-1/2" />}
          <ShoppingCart size={22} className="text-brand" />
          <h2 className="text-base main-900:text-lg font-black text-content">
            {t('pos.cart_title')}
          </h2>
          <span className="bg-brand/10 text-brand text-sm px-2.5 py-0.5 rounded-full font-black">{cart.length}</span>
        </div>
        {isMobilePanel && (
          <button
            onClick={() => setShowCartOnMobile(false)}
            aria-label={t('common.close')}
            className="p-2 text-content-muted hover:bg-surface-muted rounded-full transition-all cursor-pointer"
          >
            <X size={20} />
          </button>
        )}
      </div>
    
      {/* Customer Selector */}
      <div className="p-4 main-640:px-6 main-640:py-5 border-b border-border space-y-3 z-30 shrink-0">
        <div className="flex gap-2 relative">
          <Combobox value={selectedCustomer} onChange={(customer: Customer | null) => {
            setSelectedCustomer(customer);
            if (customer) {
               setIsB2B(customer.isB2B || !!customer.companyName || !!customer.trn || !!(customer as { vat_number?: string }).vat_number);
               // The business buyer with its CR and national address (seen-b2b-tax-invoice-official-task.md).
               setB2bData(b2bDataFromCustomer(customer));
            } else {
               setIsB2B(false);
               setB2bData({ companyName: '', trn: '' });
            }
          }}>
            <div className="relative flex-1">
              <Combobox.Input
                className="w-full p-2.5 bg-surface text-content border border-border rounded-xl focus:ring-2 focus:ring-brand focus:border-brand shadow-sm font-bold text-sm rtl:pr-9 ltr:pl-9"
                placeholder={t('pos.search_customer')} aria-label={t('pos.search_customer')}
                displayValue={(person: Customer) => person?.name || ''}
                onChange={(event) => setCustomerQuery(event.target.value)}
              />
              <Combobox.Button className="absolute inset-y-0 ltr:right-0 rtl:left-0 flex items-center px-3">
                <User className="w-4 h-4 text-content-muted" aria-hidden="true" />
              </Combobox.Button>
              <Transition
                as={React.Fragment}
                leave="transition ease-in duration-100"
                leaveFrom="opacity-100"
                leaveTo="opacity-0"
                afterLeave={() => setCustomerQuery('')}
              >
                <Combobox.Options className="absolute mt-1 max-h-60 w-full overflow-auto rounded-xl bg-surface border border-border text-content py-1 shadow-xl ring-1 ring-black ring-opacity-5 focus:outline-none z-50">
                  <Combobox.Option
                    className={({ active }) =>
                      `relative cursor-pointer select-none py-2 px-4 ${
                        active ? 'bg-brand text-white' : 'text-content'
                      }`
                    }
                    value={null}
                  >
                    <span className="block truncate font-bold text-sm">{t('pos.walk_in_customer')}</span>
                  </Combobox.Option>
                  {customers
                    .filter((person) =>
                      person.name.toLowerCase().includes(customerQuery.toLowerCase()) ||
                      person.phone.includes(customerQuery)
                    )
                    .map((person) => (
                    <Combobox.Option
                      key={person.id}
                      className={({ active }) =>
                        `relative cursor-pointer select-none py-2 px-4 ${
                          active ? 'bg-brand text-white' : 'text-content'
                        }`
                      }
                      value={person}
                    >
                      <span className="block truncate font-bold text-sm">{person.name}</span>
                      <span className="block text-sm opacity-80"><PhoneText value={person.phone} /></span>
                    </Combobox.Option>
                  ))}
                </Combobox.Options>
              </Transition>
            </div>
          </Combobox>
          <button 
            onClick={() => setIsAddCustomerModalOpen(true)}
            className="p-2.5 bg-surface-muted border border-border rounded-xl text-content-muted hover:text-brand hover:border-brand/50 transition-all flex items-center justify-center shrink-0 cursor-pointer"
            title={t('pos.add_new_customer')}
          >
            <UserPlus size={18} />
          </button>
        </div>
        {selectedCustomer && (
          <div className="p-3 bg-surface-muted border border-border rounded-xl space-y-1.5 text-sm">
            <div className="flex justify-between items-center text-content-muted">
              <span className="font-medium">{t('pos.customer_name')}</span>
              <span className="font-black text-content">{selectedCustomer.name}</span>
            </div>
            <div className="flex justify-between items-center text-content-muted">
              <span className="font-medium">{t('pos.customer_phone')}</span>
              <span className="font-mono font-bold text-content"><PhoneText value={selectedCustomer.phone} /></span>
            </div>
            {customerUnpaidBalance > 0 ? (
              <div className="mt-2 p-2 bg-[var(--seen-danger-bg)] border border-danger/20 text-danger rounded-lg flex flex-col gap-2">
                <div className="flex justify-between items-center font-bold">
                  <span>{t('pos.previous_due_balance')}</span>
                  <span className="font-mono font-black text-sm text-danger">
                    <PriceDisplay amount={customerUnpaidBalance} />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDebtModalOpen(true)}
                  className="w-full py-1.5 bg-danger text-white rounded-md text-sm font-black hover:bg-danger/90 transition-colors cursor-pointer"
                >
                  {t('pos.settle_debt')}
                </button>
              </div>
            ) : (
              <div className="mt-2 p-1.5 px-2 bg-[var(--seen-success-bg)] border border-success/20 text-success rounded-lg text-center font-bold text-sm">
                {t('pos.no_previous_due')}
              </div>
            )}
          </div>
        )}
      </div>
    
      {/* Cart Items List */}
      <div className="flex-1 overflow-auto p-4 main-640:px-6 main-640:py-5 space-y-3">
        {focusedItemId && (
          <div 
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 transition-opacity"
            onClick={() => setFocusedItemId(null)}
          />
        )}
        {cart.map(item => (
            <div 
              key={item.id} 
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input')) return;
                setFocusedItemId(focusedItemId === item.id ? null : item.id!);
              }}
              className={cn(
                "p-3 rounded-xl border transition-all cursor-pointer bg-surface",
                focusedItemId === item.id 
                  ? "border-brand ring-2 ring-brand shadow-2xl z-50 relative bg-surface scale-[1.02]"
                  : "bg-surface border-border hover:border-brand/50",
                focusedItemId && focusedItemId !== item.id ? "opacity-30" : ""
              )}
            >
              {/* Wraps on a narrow sheet: name and price above, quantity and delete below (audit finding 05). */}
              <div className="flex flex-wrap items-center gap-3">
                {/* Item Image */}
                <div className="relative group w-12 h-12 shrink-0">
                  {item.image ? (
                    <img 
                      src={item.image} 
                      alt={item.name} 
                      className="w-full h-full object-cover rounded-lg border border-border"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full bg-surface-muted border border-border rounded-lg flex items-center justify-center text-content-muted">
                      <ImageIcon size={18} />
                    </div>
                  )}
                  {item.type === 'ready_made' && (
                    <label className="absolute -bottom-1 -end-1 w-5 h-5 flex items-center justify-center bg-brand text-white rounded-full cursor-pointer shadow-sm border-2 border-surface transition-transform hover:scale-110">
                      <Camera size={11} />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleItemImageUpload(item.id!, e)}
                      />
                    </label>
                  )}
                </div>
    
                <div className="flex-1 min-w-[8rem]">
                  <div className="flex items-center gap-2 mb-1 min-w-0">
                    {item.type === 'custom' ? (
                      <span className="px-2 py-0.5 bg-brand/10 text-brand text-sm font-bold rounded-md flex items-center gap-1">
                        <Scissors size={12} />
                        {tv('pos.type_custom')}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 bg-content-muted/10 text-content-muted text-sm font-bold rounded-md flex items-center gap-1">
                        <Package size={12} />
                        {t('pos.type_ready_made')}
                      </span>
                    )}
                    {/* Two lines, not one ("أزرار.."), and the whole name on hover (phase 4). */}
                    <span className="font-medium text-content line-clamp-2 min-w-0 break-words" title={item.type === 'custom' ? item.garmentType : item.name}>
                      {item.type === 'custom' ? item.garmentType : (i18n.language === 'en' && item.nameEn ? item.nameEn : item.name)}
                    </span>
                  </div>
                  <div className="text-brand font-bold">
                    <PriceDisplay amount={item.price} />
                    {(item as any).isLength && <span className="text-sm text-content-muted font-bold"> / {t('pos.per_meter', 'للمتر')}</span>}
                  </div>
                </div>
                
                <div className="flex items-center gap-3 ms-auto shrink-0">
                  {(item as any).isLength ? (
                    <LengthQuantityControl
                      meters={item.quantity}
                      unit={((item as any).lengthUnit as LengthUnit) || 'meter'}
                      metersPerRoll={Number((item as any).conversionRate) || 0}
                      onStep={(dir) => updateQuantity(item.id!, dir)}
                      onCommit={(value, unit) => setLengthQuantity(item.id!, value, unit)}
                    />
                  ) : (
                  <div className="flex items-center gap-2 bg-surface-muted border border-border rounded-lg p-1">
                    <button onClick={() => updateQuantity(item.id!, -1)} aria-label={t('pos.decrease_quantity')} className="w-11 h-11 flex items-center justify-center hover:bg-surface-muted rounded transition-colors">-</button>
                    <PieceQuantityInput value={item.quantity} label={t('pos.quantity_label')} onCommit={(n) => updateQuantity(item.id!, n - item.quantity)} />
                    <button onClick={() => updateQuantity(item.id!, 1)} aria-label={t('pos.increase_quantity')} className="w-11 h-11 flex items-center justify-center hover:bg-surface-muted rounded transition-colors">+</button>
                  </div>
                  )}
                  <button onClick={() => removeFromCart(item.id!)} aria-label={t('pos.remove_item')} className="p-3 text-danger hover:bg-danger/10 rounded-lg transition-colors cursor-pointer">
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
    
              {/* Expanded Details when focused */}
              {focusedItemId === item.id && item.type === 'ready_made' && (
                <div className="mt-3 pt-3 border-t border-border flex flex-wrap gap-2 animate-in fade-in slide-in-from-top-1">
                  <button 
                    className="text-sm font-black text-brand bg-brand/5 px-2 py-1 rounded-md uppercase cursor-pointer"
                    onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = 'image/*';
                      input.onchange = (e: any) => handleItemImageUpload(item.id!, e);
                      input.click();
                    }}
                  >
                    {t('pos.change_image')}
                  </button>
                </div>
              )}
            </div>
        ))}
        {cart.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-content-muted space-y-2 py-12">
            <ShoppingCart size={48} className="opacity-20" />
            <p>{t('pos.empty_cart')}</p>
          </div>
        )}
      </div>
    
      {/* Order Summary Block */}
      <div className="p-4 main-640:px-6 main-640:py-5 border-t border-border bg-surface shrink-0">
        <div className="space-y-2 mb-4">
          {offers && onToggleOffer && <OffersSummary offers={offers} onToggle={onToggleOffer} />}
          <div className="flex justify-between items-center text-sm">
            <span className="text-content-muted font-bold">{t('pos.subtotal')}</span>
            <span className="text-content font-black"><PriceDisplay amount={subTotalAmount} /></span>
          </div>
          
          {calculatedDiscountAmount > 0 && (
            <div className="flex justify-between items-center text-sm text-brand font-bold">
              <span>{t('pos.discount_applied')}</span>
              <span className="font-black relative flex items-center">
                -<PriceDisplay amount={calculatedDiscountAmount} className="inline-flex ms-1" />
              </span>
            </div>
          )}
    
          {isTaxEnabled && (
            <div className="flex justify-between items-center text-sm">
              <span className="text-content-muted font-bold">{t('pos.vat')} ({vatRate}%)</span>
              <span className="text-content font-black"><PriceDisplay amount={taxAmount} /></span>
            </div>
          )}
        </div>
        
        <div className="flex justify-between items-center mb-4 pt-3 border-t border-border">
          <span className="text-content-muted font-black uppercase text-sm">
            {t('pos.grand_total')} {isTaxEnabled && t('pos.inclusive_vat')}
          </span>
          <span className="text-xl main-640:text-2xl font-black text-brand"><PriceDisplay amount={totalAmount} /></span>
        </div>
    
        <button
          onClick={() => {
             setIsPaymentModalOpen(true);
             setPaidAmount(totalAmount);
          }}
          disabled={cart.length === 0}
          className="w-full py-3.5 main-640:py-4 bg-success hover:bg-success/90 text-white rounded-2xl font-black text-base main-640:text-lg transition-all active:scale-[0.98] disabled:opacity-50 disabled:grayscale disabled:scale-100 flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <CreditCard size={22} />
          <span>{t('pos.checkout_and_pay')}</span>
        </button>
      </div>
    </div>
  );
}
