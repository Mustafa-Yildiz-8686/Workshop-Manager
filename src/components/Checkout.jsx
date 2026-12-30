import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, ChevronLeft, RotateCcw, MapPin, ArrowRight } from 'lucide-react';
import { Badge, Btn, Input, EmptyState, ConfirmDialog } from './UI';
import { CategoryIllustration } from './Illustrations';
import {
  genId, today, addDays, daysDiff, fmtDate, FIELD_LIMITS, MAX_CHECKOUT_DAYS,
  matchesAssetSearch, extractLocation, getAvailableQty
} from '../helpers';

const GIVE_ART = `${import.meta.env.BASE_URL}illustrations/checkout-give.webp`;
const RETURN_ART = `${import.meta.env.BASE_URL}illustrations/checkout-return.webp`;

const DURATIONS = [1, 2, 3, 5, 7, 14];

const CheckoutScreen = ({
  assets, teams, checkouts, setCheckouts, onCreateCheckout, categories,
  initialAsset, onClearInitialAsset, onLogActivity, showToast, t, lang, activeWorkshopId, canWrite, readOnlyReason
}) => {
  const [mode, setMode] = useState('menu');
  const [step, setStep] = useState(1);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);
  const [qty, setQty] = useState(1);
  const [durationDays, setDurationDays] = useState(3);
  const [customDays, setCustomDays] = useState('3');
  const [useCustom, setUseCustom] = useState(false);
  const [notes, setNotes] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [confirmReturn, setConfirmReturn] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const prevWorkshopRef = useRef(activeWorkshopId);

  const categoryById = useMemo(() => {
    const map = new Map();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const checkedOutByAssetId = useMemo(() => {
    const map = new Map();
    for (const c of checkouts) {
      if (!c.returnedDate) {
        map.set(c.assetId, (map.get(c.assetId) || 0) + (Number(c.quantity) || 0));
      }
    }
    return map;
  }, [checkouts]);

  useEffect(() => {
    if (prevWorkshopRef.current !== activeWorkshopId) {
      prevWorkshopRef.current = activeWorkshopId;
      setStep(1);
      setSelectedAsset(null);
      setSelectedTeam(null);
      setSelectedMember(null);
      setQty(1);
      setMode('menu');
    }
  }, [activeWorkshopId]);

  useEffect(() => {
    if (initialAsset && canWrite && getAvailableQty(initialAsset, checkouts) > 0) {
      setSelectedAsset(initialAsset);
      setQty(1);
      setMode('new');
      setStep(2);
      onClearInitialAsset?.();
    }
  }, [initialAsset, canWrite, checkouts, onClearInitialAsset]);

  const activeCheckouts = checkouts.filter((c) => !c.returnedDate);
  const filteredAssets = useMemo(
    () =>
      assets.filter((a) => {
        const out = checkedOutByAssetId.get(a.id) || 0;
        return Math.max(0, (a.totalQuantity || 0) - out) > 0 && matchesAssetSearch(a, assetSearch, categories);
      }),
    [assets, checkedOutByAssetId, assetSearch, categories]
  );

  const effectiveDuration = useCustom ? parseInt(customDays, 10) || 0 : durationDays;

  const reset = () => {
    setStep(1);
    setSelectedAsset(null);
    setSelectedTeam(null);
    setSelectedMember(null);
    setQty(1);
    setDurationDays(3);
    setCustomDays('3');
    setUseCustom(false);
    setNotes('');
    setAssetSearch('');
    setMode('menu');
  };

  const handleAdvanceToConfirm = () => {
    if (effectiveDuration < 1 || effectiveDuration > MAX_CHECKOUT_DAYS) {
      showToast(t('invalidDuration'), 'error');
      return;
    }
    const liveAsset = assets.find((x) => x.id === selectedAsset?.id);
    const maxAvail = liveAsset ? getAvailableQty(liveAsset, checkouts) : 0;
    const parsedQty = parseInt(qty, 10) || 0;
    if (!liveAsset || parsedQty < 1 || parsedQty > maxAvail) {
      showToast(t('insufficientQty'), 'error');
      return;
    }
    setQty(parsedQty);
    setStep(4);
  };

  const submitCheckout = async () => {
    if (submitting) return;
    if (!canWrite) {
      showToast(readOnlyReason || t('offlineReadOnly'), 'error');
      return;
    }
    const liveAsset = assets.find((x) => x.id === selectedAsset?.id);
    const liveAvail = liveAsset ? getAvailableQty(liveAsset, checkouts) : 0;
    const parsedQty = parseInt(qty, 10) || 0;
    if (!liveAsset || parsedQty < 1 || liveAvail < parsedQty) {
      showToast(t('insufficientQty'), 'error');
      return;
    }
    const dur = Math.min(MAX_CHECKOUT_DAYS, Math.max(1, effectiveDuration));
    const now = new Date();
    const co = {
      id: genId(),
      assetId: liveAsset.id,
      assetName: liveAsset.name,
      teamId: selectedTeam.id,
      teamName: selectedTeam.name,
      memberId: selectedMember.id,
      memberName: selectedMember.name,
      quantity: parsedQty,
      checkoutDate: now.toISOString(),
      dueDateDays: dur,
      dueDate: addDays(now, dur).toISOString(),
      returnedDate: null,
      status: 'active',
      notes: notes.trim().slice(0, FIELD_LIMITS.notes),
      workshopId: activeWorkshopId,
    };
    if (onCreateCheckout) {
      setSubmitting(true);
      const res = await onCreateCheckout(co, Number(liveAsset.totalQuantity) || 0);
      setSubmitting(false);
      if (!res.success) {
        showToast(t(res.error === 'taken' ? 'checkoutTaken' : 'syncWriteFailed'), 'error');
        return;
      }
    } else {
      setCheckouts((p) => [...p, co]);
    }
    onLogActivity?.('checkout_created', liveAsset.name, `${selectedMember.name} (${selectedTeam.name}) · ×${co.quantity}`);
    showToast(t('checkoutSuccess'));
    reset();
  };

  const doReturn = (co) => {
    if (!canWrite) {
      showToast(t('offlineReadOnly'), 'error');
      return;
    }
    setCheckouts((p) =>
      p.map((c) => (c.id === co.id ? { ...c, returnedDate: new Date().toISOString(), status: 'returned' } : c))
    );
    onLogActivity?.('checkout_returned', co.assetName, `${co.memberName} · ×${co.quantity}`);
    showToast(t('returnSuccess'));
    setConfirmReturn(null);
    setMode('menu');
  };

  if (mode === 'menu') {
    return (
      <div className="space-y-4 max-w-3xl">
        <h1 className="text-2xl font-extrabold text-heading tracking-tight">{t('checkout')}</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Illustrated New Checkout Card */}
          <button
            type="button"
            onClick={() => {
              if (!canWrite) {
                showToast(readOnlyReason || t('offlineReadOnly'), 'error');
                return;
              }
              setMode('new');
            }}
            className={`group relative overflow-hidden rounded-3xl border text-left transition-all ${
              canWrite ? 'bg-card card-interactive' : 'bg-card opacity-60 cursor-not-allowed'
            }`}
            style={{ borderTop: '4px solid #f59e0b' }}
          >
            <div className="h-44 w-full overflow-hidden bg-[#101829] border-b border-themed">
              <img
                src={GIVE_ART}
                alt=""
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="font-extrabold text-lg text-heading group-hover:text-amber-500 transition-colors">
                  {t('newCheckout')}
                </p>
                <p className="text-xs text-muted mt-1">{canWrite ? t('selectAsset') : t('offlineReadOnly')}</p>
              </div>
              <div className="w-10 h-10 rounded-xl btn-workshop-primary flex items-center justify-center shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </button>

          {/* Illustrated Return Asset Card */}
          <button
            type="button"
            onClick={() => {
              if (!canWrite) {
                showToast(readOnlyReason || t('offlineReadOnly'), 'error');
                return;
              }
              setMode('return');
            }}
            className={`group relative overflow-hidden rounded-3xl border text-left transition-all ${
              canWrite ? 'bg-card card-interactive' : 'bg-card opacity-60 cursor-not-allowed'
            }`}
            style={{ borderTop: '4px solid #10b981' }}
          >
            <div className="h-44 w-full overflow-hidden bg-[#101829] border-b border-themed">
              <img
                src={RETURN_ART}
                alt=""
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="font-extrabold text-lg text-heading group-hover:text-emerald-500 transition-colors">
                  {t('returnAsset')}
                </p>
                <p className="text-xs text-muted mt-1">
                  {canWrite ? (
                    <span>
                      <span className="font-mono-tech font-bold text-emerald-500">{activeCheckouts.length}</span>{' '}
                      {t('active').toLowerCase()}
                    </span>
                  ) : (
                    t('offlineReadOnly')
                  )}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-600/25 flex items-center justify-center shrink-0">
                <RotateCcw size={17} />
              </div>
            </div>
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'return') {
    return (
      <div className="space-y-4 max-w-2xl">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1 text-amber-500 text-sm font-bold hover:underline"
        >
          <ChevronLeft size={18} />
          {t('back')}
        </button>
        <h2 className="text-xl font-extrabold text-heading">{t('returnAsset')}</h2>
        {activeCheckouts.length === 0 ? (
          <EmptyState message={t('noCheckouts')} />
        ) : (
          <div className="space-y-2">
            {activeCheckouts.map((c) => {
              const dl = daysDiff(c.dueDate, today());
              const team = teams.find((tm) => tm.id === c.teamId);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setConfirmReturn(c)}
                  className="w-full text-left bg-card-alt rounded-2xl p-3.5 border card-interactive transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-heading truncate">
                        {c.assetName} <span className="text-muted font-mono-tech font-semibold">×{c.quantity}</span>
                      </p>
                      <p className="text-xs text-muted mt-1">
                        {c.memberName} · <span style={{ color: team?.color }}>{c.teamName}</span>
                      </p>
                      <p className={`text-xs mt-1 font-semibold ${dl < 0 ? 'text-rose-500' : dl <= 2 ? 'text-amber-500' : 'text-muted'}`}>
                        {dl < 0 ? `${Math.abs(dl)} ${t('daysOverdue')}` : dl === 0 ? t('dueToday') : `${dl} ${t('daysRemaining')}`}
                      </p>
                    </div>
                    <RotateCcw size={18} className="text-emerald-500 shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <ConfirmDialog
          open={!!confirmReturn}
          onClose={() => setConfirmReturn(null)}
          onConfirm={() => doReturn(confirmReturn)}
          message={t('confirmReturn')}
          t={t}
        />
      </div>
    );
  }

  const availForSelected = selectedAsset ? getAvailableQty(selectedAsset, checkouts) : 1;

  return (
    <div className="space-y-4 max-w-2xl">
      <button
        type="button"
        disabled={submitting}
        onClick={step > 1 ? () => setStep(step - 1) : reset}
        className="inline-flex items-center gap-1 text-amber-500 text-sm font-bold hover:underline"
      >
        <ChevronLeft size={18} />
        {t('back')}
      </button>

      <div className="flex items-center gap-2">
        {[1, 2, 3, 4].map((s) => (
          <div
            key={s}
            className={`h-2 flex-1 rounded-full transition-colors ${
              s <= step ? 'bg-gradient-to-r from-amber-500 to-teal-400' : 'bg-card'
            }`}
          />
        ))}
      </div>
      <p className="text-xs text-muted font-bold font-mono-tech uppercase tracking-wider">
        {t('step')} {step} {t('of')} 4
      </p>

      {step === 1 && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold text-heading">{t('selectAsset')}</h2>
          <div className="relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-teal-500" />
            <input
              value={assetSearch}
              onChange={(e) => setAssetSearch(e.target.value)}
              placeholder={t('search')}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          {filteredAssets.length === 0 ? (
            <EmptyState message={t('noMatchingAssets')} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredAssets.map((a, idx) => {
                const cat = categoryById.get(a.category);
                const catColor = cat?.color || '#64748b';
                const out = checkedOutByAssetId.get(a.id) || 0;
                const avail = Math.max(0, (a.totalQuantity || 0) - out);
                const { location } = extractLocation(a);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedAsset(a);
                      setQty(1);
                      setStep(2);
                    }}
                    className={`w-full text-left rounded-2xl p-3.5 border flex items-center gap-3 transition-colors ${
                      idx >= 10 ? 'asset-card-deferred ' : ''
                    }${
                      selectedAsset?.id === a.id ? 'bg-amber-500/15 border-amber-500' : 'bg-card-list card-interactive'
                    }`}
                  >
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{ backgroundColor: catColor + '16', borderColor: catColor + '35' }}
                    >
                      <CategoryIllustration category={cat} size={36} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-heading truncate">{a.name}</p>
                      {location && (
                        <p className="text-xs text-muted mt-0.5 flex items-center gap-1 truncate">
                          <MapPin size={11} className="text-teal-500 shrink-0" />
                          {location}
                        </p>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        {cat && <Badge color={cat.color}>{cat.name}</Badge>}
                        <span className="text-xs font-bold font-mono-tech text-emerald-500">
                          {avail} {t('availableQty')}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <h2 className="text-xl font-extrabold text-heading">{t('selectTeam')}</h2>
          {teams.length === 0 ? (
            <EmptyState message={t('noTeams')} />
          ) : (
            <div className="space-y-2">
              {teams.map((tm) => {
                const members = tm.members || [];
                const isSelected = selectedTeam?.id === tm.id;
                return (
                  <div key={tm.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeam(tm);
                        setSelectedMember(null);
                      }}
                      className={`w-full text-left rounded-2xl p-3.5 border transition-colors ${
                        isSelected ? 'bg-amber-500/15 border-amber-500' : 'bg-card-alt card-interactive'
                      }`}
                      style={{ borderLeft: `4px solid ${tm.color}` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-heading">{tm.name}</span>
                        <span className="text-xs font-mono-tech text-muted">
                          {members.length} {t('members').toLowerCase()}
                        </span>
                      </div>
                    </button>
                    {isSelected && (
                      <div className="ml-4 mt-2 space-y-1.5">
                        {members.length === 0 ? (
                          <p className="text-xs text-amber-500 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25">
                            {t('noMembers')}
                          </p>
                        ) : (
                          members.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setSelectedMember(m);
                                setStep(3);
                              }}
                              className={`w-full text-left rounded-xl p-2.5 px-3.5 text-sm font-semibold border transition-colors ${
                                selectedMember?.id === m.id
                                  ? 'bg-amber-500/20 border-amber-500 text-amber-500'
                                  : 'bg-card-alt hover:bg-card'
                              }`}
                            >
                              {m.name}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <h2 className="text-xl font-extrabold text-heading">
            {t('checkoutQty')} & {t('duration')}
          </h2>
          <Input
            label={`${t('checkoutQty')} (max ${availForSelected})`}
            type="number"
            inputMode="numeric"
            min="1"
            max={availForSelected}
            value={qty}
            onChange={(e) => {
              const raw = e.target.value;
              if (raw === '') {
                setQty('');
              } else {
                setQty(Math.min(Math.max(1, parseInt(raw, 10) || 1), availForSelected));
              }
            }}
            onBlur={() =>
              setQty((prev) => Math.min(Math.max(1, parseInt(prev, 10) || 1), Math.max(1, availForSelected)))
            }
          />

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('duration')}</label>
            <div className="grid grid-cols-3 gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDurationDays(d);
                    setUseCustom(false);
                  }}
                  className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
                    !useCustom && durationDays === d
                      ? 'btn-workshop-primary border-transparent'
                      : 'bg-card-alt text-body hover:bg-card'
                  }`}
                >
                  <span className="font-mono-tech">{d}</span> {d === 1 ? t('day') : t('days')}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUseCustom(true)}
                className={`px-3.5 py-2.5 rounded-xl text-sm font-bold border transition-colors ${
                  useCustom ? 'btn-workshop-primary border-transparent' : 'bg-card-alt text-body hover:bg-card'
                }`}
              >
                {t('custom')}
              </button>
              {useCustom && (
                <input
                  type="number"
                  min="1"
                  max={MAX_CHECKOUT_DAYS}
                  inputMode="numeric"
                  aria-label={t('duration')}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  placeholder={t('days')}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-input border text-sm font-mono-tech focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('notes')}</label>
            <textarea
              value={notes}
              maxLength={FIELD_LIMITS.notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>
          <Btn className="w-full" onClick={handleAdvanceToConfirm}>
            {t('next')}
          </Btn>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <h2 className="text-xl font-extrabold text-heading">{t('confirm')}</h2>
          <div className="bg-card rounded-2xl p-5 border space-y-3" style={{ borderTop: '4px solid #f59e0b' }}>
            <div className="flex justify-between text-sm gap-4">
              <span className="text-muted">{t('assets')}</span>
              <span className="text-heading font-bold text-right">{selectedAsset?.name}</span>
            </div>
            <div className="flex justify-between text-sm gap-4">
              <span className="text-muted">{t('teams')}</span>
              <span className="font-bold text-right" style={{ color: selectedTeam?.color }}>
                {selectedTeam?.name}
              </span>
            </div>
            <div className="flex justify-between text-sm gap-4">
              <span className="text-muted">{t('selectMember')}</span>
              <span className="text-heading font-bold text-right">{selectedMember?.name}</span>
            </div>
            <div className="flex justify-between text-sm gap-4">
              <span className="text-muted">{t('checkoutQty')}</span>
              <span className="text-heading font-bold font-mono-tech">{qty}</span>
            </div>
            <div className="flex justify-between text-sm gap-4">
              <span className="text-muted">{t('duration')}</span>
              <span className="text-heading font-bold">
                <span className="font-mono-tech">{effectiveDuration}</span> {effectiveDuration === 1 ? t('day') : t('days')} (
                {fmtDate(addDays(new Date(), effectiveDuration), lang)})
              </span>
            </div>
            {notes.trim() && (
              <div className="flex justify-between text-sm gap-4">
                <span className="text-muted">{t('notes')}</span>
                <span className="text-heading font-medium text-right max-w-[65%]">{notes.trim()}</span>
              </div>
            )}
          </div>
          <div className="flex gap-3">
            <Btn variant="secondary" className="flex-1" disabled={submitting} onClick={() => setStep(3)}>
              {t('back')}
            </Btn>
            <Btn className="flex-1" disabled={submitting} onClick={submitCheckout}>
              {submitting ? t('savingBtn') : t('submitCheckout')}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
};

export default CheckoutScreen;
