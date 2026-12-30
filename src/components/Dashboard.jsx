import React, { useMemo, useState } from 'react';
import { Clock, AlertTriangle, RotateCcw, Search, ArrowRight } from 'lucide-react';
import { EmptyState, ConfirmDialog } from './UI';
import { KpiIllustration, CategoryIllustration } from './Illustrations';
import { today, daysDiff, isCheckoutOverdue } from '../helpers';

const HERO_ART = `${import.meta.env.BASE_URL}illustrations/workbench-hero.webp`;

const StatCard = ({ label, sublabel, value, color, kind }) => (
  <div
    className="relative overflow-hidden bg-card backdrop-blur rounded-2xl p-4 border flex items-center justify-between gap-3"
    style={{ borderTop: `3px solid ${color}` }}
  >
    <div
      className="pointer-events-none absolute -right-6 -bottom-6 w-24 h-24 rounded-full blur-2xl opacity-20"
      style={{ backgroundColor: color }}
    />
    <div className="min-w-0">
      <p className="text-[11px] font-bold text-muted uppercase tracking-wider truncate">{label}</p>
      <p className="text-2xl sm:text-3xl font-extrabold mt-1 tracking-tight font-mono-tech" style={{ color }}>
        {value}
      </p>
      {sublabel && <p className="text-xs text-muted font-medium mt-1 truncate">{sublabel}</p>}
    </div>
    <div
      className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border"
      style={{ backgroundColor: color + '16', borderColor: color + '35' }}
    >
      <KpiIllustration kind={kind} size={36} />
    </div>
  </div>
);

const DashboardScreen = ({
  assets,
  categories = [],
  checkouts,
  teams,
  onReturn,
  onNavigate,
  onSelectCategory,
  t,
  workshopName,
  workshopColor = '#f59e0b',
  canWrite,
}) => {
  const now = today();
  const activeCheckouts = checkouts.filter((c) => !c.returnedDate);
  const overdueList = activeCheckouts.filter((c) => isCheckoutOverdue(c, now));
  const dueSoonList = activeCheckouts.filter((c) => {
    const d = daysDiff(c.dueDate, now);
    return d >= 0 && d <= 2;
  });
  const totalQty = assets.reduce((s, a) => s + (Number(a.totalQuantity) || 0), 0);
  const outQty = activeCheckouts.reduce((s, c) => s + (Number(c.quantity) || 0), 0);
  const availQty = Math.max(0, totalQty - outQty);
  const utilPct = totalQty > 0 ? Math.min(100, Math.round((outQty / totalQty) * 100)) : 0;

  const categoryBreakdown = useMemo(() => {
    const counts = {};
    const units = {};
    for (const a of assets) {
      counts[a.category] = (counts[a.category] || 0) + 1;
      units[a.category] = (units[a.category] || 0) + (Number(a.totalQuantity) || 0);
    }
    return categories
      .map((cat) => ({
        ...cat,
        itemCount: counts[cat.id] || 0,
        unitCount: units[cat.id] || 0,
      }))
      .filter((c) => c.itemCount > 0)
      .sort((a, b) => b.itemCount - a.itemCount);
  }, [assets, categories]);

  const maxCatItems = categoryBreakdown[0]?.itemCount || 1;

  const groupedByTeam = {};
  activeCheckouts.forEach((c) => {
    if (!groupedByTeam[c.teamId]) {
      groupedByTeam[c.teamId] = {
        name: c.teamName,
        color: teams.find((tm) => tm.id === c.teamId)?.color || '#64748b',
        items: [],
      };
    }
    groupedByTeam[c.teamId].items.push(c);
  });

  const [confirmReturn, setConfirmReturn] = useState(null);

  const formatDueText = (daysLeft) => {
    if (daysLeft < 0) return `${Math.abs(daysLeft)} ${t('daysOverdue')}`;
    if (daysLeft === 0) return t('dueToday');
    return `${daysLeft} ${t('daysRemaining')}`;
  };

  const CheckoutCard = ({ co, showTeam = true, highlight }) => {
    const daysLeft = daysDiff(co.dueDate, now);
    const team = teams.find((tm) => tm.id === co.teamId);
    return (
      <div
        className={`bg-card-alt rounded-2xl p-3.5 border flex items-center gap-3 transition-colors ${
          highlight === 'red'
            ? 'border-rose-500/50 !bg-rose-950/20'
            : highlight === 'amber'
            ? 'border-amber-500/50 !bg-amber-950/15'
            : ''
        }`}
      >
        <div className="flex-1 min-w-0">
          <p className="font-bold text-sm text-heading truncate">
            {co.assetName} <span className="text-muted font-mono-tech font-semibold">×{co.quantity}</span>
          </p>
          <p className="text-xs text-muted mt-0.5 truncate">
            {co.memberName}
            {showTeam && (
              <span>
                {' '}· <span className="font-semibold" style={{ color: team?.color }}>{co.teamName}</span>
              </span>
            )}
          </p>
          <p
            className={`text-xs mt-1 font-semibold ${
              daysLeft < 0 ? 'text-rose-500' : daysLeft <= 2 ? 'text-amber-500' : 'text-muted'
            }`}
          >
            {formatDueText(daysLeft)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmReturn(co)}
          disabled={!canWrite}
          className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
            canWrite
              ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500/25'
              : 'bg-card-alt text-faint cursor-not-allowed'
          }`}
        >
          <RotateCcw size={13} />
          {t('markReturned')}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={!!confirmReturn}
        onClose={() => setConfirmReturn(null)}
        onConfirm={() => {
          onReturn(confirmReturn);
          setConfirmReturn(null);
        }}
        message={t('confirmReturn')}
        t={t}
      />
      {/* Illustrated Makerspace Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-card border grid grid-cols-1 md:grid-cols-12 items-stretch">
        <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4 z-10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border bg-surface-tinted">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: workshopColor }} />
              <span className="text-heading">{workshopName || t('workshop')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-heading tracking-tight">
              {t('dashboard')}
            </h1>
            <p className="text-xs sm:text-sm text-muted max-w-md leading-relaxed">
              {t('heroSubtitle')}
            </p>
          </div>

          {onNavigate && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('checkout')}
                className="btn-workshop-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all"
              >
                <span>{t('newCheckout')}</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('assets')}
                className="px-4 py-2.5 rounded-xl bg-surface-tinted border text-xs sm:text-sm font-bold text-heading hover:border-teal-500/45 flex items-center gap-2 transition-colors"
              >
                <Search size={14} className="text-teal-500" />
                <span>{t('assets')}</span>
                <span className="font-mono-tech text-teal-500">({assets.length})</span>
              </button>
            </div>
          )}
        </div>

        <div className="md:col-span-5 relative min-h-[165px] sm:min-h-[195px] bg-[#101829] overflow-hidden border-t md:border-t-0 md:border-l border-themed">
          <img
            src={HERO_ART}
            alt="Workshop workbench"
            className="w-full h-full object-cover object-center"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-black/35 via-transparent to-transparent" />
        </div>
      </div>

      {/* 4 Multi-Color Illustrated KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          label={t('totalAssets')}
          sublabel={`${assets.length} ${t('itemsShown')}`}
          value={totalQty}
          color="#38bdf8"
          kind="total"
        />
        <StatCard
          label={t('available')}
          sublabel={totalQty > 0 ? `${100 - utilPct}%` : null}
          value={availQty}
          color="#10b981"
          kind="available"
        />
        <StatCard
          label={t('checkedOut')}
          sublabel={totalQty > 0 ? `${utilPct}% ${t('utilization').toLowerCase()}` : null}
          value={outQty}
          color="#f59e0b"
          kind="checkedOut"
        />
        <StatCard
          label={t('overdue')}
          value={overdueList.length}
          color={overdueList.length > 0 ? '#f43f5e' : '#8b5cf6'}
          kind="overdue"
        />
      </div>

      {/* Overdue Alert Section */}
      {overdueList.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-extrabold text-rose-500 uppercase tracking-wider flex items-center gap-2">
            <AlertTriangle size={15} />
            {t('overdueItems')} ({overdueList.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {overdueList.map((c) => (
              <CheckoutCard key={c.id} co={c} highlight="red" />
            ))}
          </div>
        </section>
      )}

      {/* Due Soon Section */}
      {dueSoonList.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-extrabold text-amber-500 uppercase tracking-wider flex items-center gap-2">
            <Clock size={15} />
            {t('dueSoon')} ({dueSoonList.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {dueSoonList.map((c) => (
              <CheckoutCard key={c.id} co={c} highlight="amber" />
            ))}
          </div>
        </section>
      )}

      {/* Illustrated Category Mosaic — Click any category to explore */}
      {categoryBreakdown.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-muted uppercase tracking-wider">
              {t('categoryOverview')}
            </h2>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('assets')}
                className="text-xs font-bold text-amber-500 hover:underline flex items-center gap-1"
              >
                <span>{t('all')}</span>
                <ArrowRight size={12} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {categoryBreakdown.map((cat) => {
              const barPct = Math.max(12, Math.round((cat.itemCount / maxCatItems) * 100));
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory?.(cat.id)}
                  className="text-left bg-card-alt rounded-2xl p-3 border card-interactive flex flex-col justify-between gap-2.5 group relative overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 transition-transform group-hover:scale-105"
                      style={{ backgroundColor: cat.color + '18', borderColor: cat.color + '38' }}
                    >
                      <CategoryIllustration category={cat} size={36} />
                    </div>
                    <span
                      className="font-mono-tech text-xs font-extrabold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: cat.color + '20', color: cat.color }}
                    >
                      {cat.itemCount}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-heading line-clamp-1 group-hover:text-amber-500 transition-colors">
                      {cat.name}
                    </p>
                    <p className="text-[11px] text-muted font-mono-tech mt-0.5">
                      {cat.unitCount} {t('qtyShort').toLowerCase()}
                    </p>
                    <div className="h-1.5 w-full rounded-full bg-surface-tinted mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${barPct}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Currently Checked Out by Team */}
      <section className="space-y-3">
        <h2 className="text-xs font-extrabold text-muted uppercase tracking-wider">{t('currentlyOut')}</h2>
        {activeCheckouts.length === 0 ? (
          <EmptyState message={t('noCheckouts')} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries(groupedByTeam).map(([tid, g]) => (
              <div
                key={tid}
                className="bg-card rounded-2xl p-4 border space-y-2.5"
                style={{ borderLeft: `4px solid ${g.color}` }}
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: g.color }} />
                  <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: g.color }}>
                    {g.name}
                  </p>
                  <span className="text-xs font-mono-tech text-faint ml-auto">{g.items.length}</span>
                </div>
                <div className="space-y-2">
                  {g.items.map((c) => (
                    <CheckoutCard key={c.id} co={c} showTeam={false} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default DashboardScreen;
