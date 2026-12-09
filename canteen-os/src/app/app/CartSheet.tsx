'use client'

import { ChevronLeft, Minus, NotebookPen, Plus, Store, Wallet } from 'lucide-react'
import { useT } from '@/components/Lang'
import { FoodMark } from '@/components/Logo'
import type { MenuDish } from '@/components/types'
import { rupees } from '@/lib/client'

export type Pay = 'wallet' | 'counter'
export type Line = { dish: MenuDish; qty: number; problem: string | null }

type Props = {
  canteen: string
  site: string
  lines: Line[]
  total: number
  wallet: number
  pay: Pay
  note: string
  busy: boolean
  message: string | null
  onPay: (p: Pay) => void
  onNote: (n: string) => void
  onAdd: (id: number, delta: number) => void
  onRemove: (id: number) => void
  onPlace: () => void
  onClose: () => void
}

export function CartSheet(p: Props) {
  const { t } = useT()
  const readyIn = Math.max(...p.lines.map((l) => l.dish.prep_min), 1) + 2
  const walletOk = p.wallet >= p.total
  const problems = p.lines.filter((l) => l.problem)
  const canPlace = p.lines.length > 0 && problems.length === 0 && (p.pay === 'counter' || walletOk)
  return (
    <div className="fixed inset-0 z-40 mx-auto flex max-w-md flex-col bg-paper">
      <header className="flex items-center gap-3 border-b border-line bg-paper px-4 py-3">
        <button onClick={p.onClose} className="rounded-full p-2 hover:bg-line-2" aria-label={t('Back to menu')}>
          <ChevronLeft size={22} />
        </button>
        <div className="min-w-0">
          <div className="font-display truncate text-lg font-semibold leading-tight">{t('Your order')}</div>
          <div className="truncate text-xs text-mute">
            {t('Pickup at {place}', { place: `${p.canteen} · ${p.site}` })}
          </div>
        </div>
      </header>

      <div className="flex-1 space-y-3 overflow-auto p-4 pb-44">
        {p.lines.length === 0 && (
          <div className="py-20 text-center">
            <div className="font-display text-2xl">{t('Your order is empty')}</div>
            <button onClick={p.onClose} className="btn btn-primary mt-6">
              {t('Browse the menu')}
            </button>
          </div>
        )}

        {p.lines.length > 0 && (
          <>
            <section className="card p-4">
              <div className="eyebrow text-brass-ink">{t('Ready in about {n} min · self pickup', { n: readyIn })}</div>
              <ul className="mt-3 divide-y divide-line-2">
                {p.lines.map((l) => (
                  <li key={l.dish.id} className="py-3 text-sm">
                    <div className="flex items-center gap-3">
                      <FoodMark veg={l.dish.veg} />
                      <span className="min-w-0 flex-1">
                        <span className="font-display block text-[15px] font-semibold">{l.dish.name}</span>
                        <span className="num text-xs text-mute">{rupees(l.dish.price)}</span>
                      </span>
                      {l.problem ? (
                        <button onClick={() => p.onRemove(l.dish.id)} className="rounded-lg border border-chili/30 px-3 py-1.5 text-xs font-bold text-chili">
                          {t('Remove')}
                        </button>
                      ) : (
                        <span className="flex items-center rounded-xl border border-leaf/25 bg-leaf-soft text-leaf">
                          <button onClick={() => p.onAdd(l.dish.id, -1)} className="p-2" aria-label={`One less ${l.dish.name}`}>
                            <Minus size={13} />
                          </button>
                          <span className="num w-5 text-center font-extrabold">{l.qty}</span>
                          <button
                            onClick={() => p.onAdd(l.dish.id, 1)}
                            disabled={l.dish.stock !== null && l.qty >= l.dish.stock}
                            className="p-2 disabled:opacity-40"
                            aria-label={`One more ${l.dish.name}`}
                          >
                            <Plus size={13} />
                          </button>
                        </span>
                      )}
                      <span className="num w-14 text-right font-semibold">{rupees(l.dish.price * l.qty)}</span>
                    </div>
                    {l.problem && <p className="mt-1.5 pl-6 text-xs font-semibold text-chili">{l.problem}</p>}
                  </li>
                ))}
              </ul>
              <label className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-line px-3 py-2.5">
                <NotebookPen size={16} className="text-mute" />
                <input
                  value={p.note}
                  onChange={(e) => p.onNote(e.target.value)}
                  maxLength={140}
                  placeholder={t('Note for the chef, e.g. less spicy')}
                  className="w-full bg-transparent text-sm outline-none placeholder:text-mute"
                />
              </label>
            </section>

            <section className="card p-4">
              <h3 className="text-base font-semibold">{t('Payment')}</h3>
              <div className="mt-3 space-y-2">
                <PayOption
                  active={p.pay === 'wallet'}
                  disabled={!walletOk}
                  icon={<Wallet size={20} />}
                  title={t('Canteen wallet')}
                  hint={walletOk ? t('Balance {amount} · nothing to pay at pickup', { amount: rupees(p.wallet) }) : t('Balance {amount} · top up at the counter', { amount: rupees(p.wallet) })}
                  onClick={() => p.onPay('wallet')}
                />
                <PayOption active={p.pay === 'counter'} icon={<Store size={20} />} title={t('Pay at pickup')} hint={t('UPI, cash or card when you collect')} onClick={() => p.onPay('counter')} />
              </div>
            </section>

            <section className="card p-4">
              <h3 className="text-base font-semibold">{t('Bill')}</h3>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between text-ink-2">
                  <span>{t('Item total')}</span>
                  <span className="num">{rupees(p.total)}</span>
                </div>
                <div className="flex justify-between text-ink-2">
                  <span>{t('Pickup & packing')}</span>
                  <span className="font-semibold text-leaf">{t('Free')}</span>
                </div>
                <div className="flex justify-between border-t border-line pt-2.5 text-base font-bold">
                  <span>{t('To pay')}</span>
                  <span className="num">{rupees(p.total)}</span>
                </div>
                <p className="text-[11px] text-mute">{t('All prices include GST. A GST bill is available at the counter.')}</p>
              </div>
            </section>
          </>
        )}
      </div>

      {p.lines.length > 0 && (
        <footer className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t border-line bg-paper/95 p-4 backdrop-blur">
          {problems.length > 0 && <p className="mb-3 rounded-xl bg-chili-soft px-3 py-2 text-sm text-chili">{t('Remove the marked items to continue.')}</p>}
          {p.message && <p className="mb-3 rounded-xl bg-chili-soft px-3 py-2 text-sm text-chili">{p.message}</p>}
          <button onClick={p.onPlace} disabled={p.busy || !canPlace} className="btn btn-primary flex w-full justify-between rounded-2xl px-5 py-4 text-base">
            <span className="num">{rupees(p.total)}</span>
            <span>{p.busy ? t('Placing your order…') : p.pay === 'wallet' ? t('Pay & place order') : t('Place order')}</span>
          </button>
        </footer>
      )}
    </div>
  )
}

type OptionProps = { active: boolean; disabled?: boolean; icon: React.ReactNode; title: string; hint: string; onClick: () => void }

function PayOption({ active, disabled, icon, title, hint, onClick }: OptionProps) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition disabled:opacity-45 ${active ? 'border-leaf bg-leaf-soft' : 'border-line bg-card'}`}
    >
      <span className={active ? 'text-leaf' : 'text-mute'}>{icon}</span>
      <span className="flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="text-xs text-mute">{hint}</span>
      </span>
      <span className={`grid h-5 w-5 place-items-center rounded-full border-2 ${active ? 'border-leaf' : 'border-line'}`}>{active && <span className="h-2.5 w-2.5 rounded-full bg-leaf" />}</span>
    </button>
  )
}
