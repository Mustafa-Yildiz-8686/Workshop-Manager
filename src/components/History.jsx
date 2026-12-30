import React, { useState, useMemo } from 'react';
import { Clock } from 'lucide-react';
import { Badge, EmptyState } from './UI';
import { today, daysDiff, fmtDate, isCheckoutOverdue } from '../helpers';

const HistoryScreen = ({ checkouts, teams, t, lang, workshopName }) => {
  const [filterTeam, setFilterTeam] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const now = today();

  const enriched = useMemo(
    () =>
      checkouts
        .map((c) => {
          const overdue = isCheckoutOverdue(c, now);
          const wasLate = c.returnedDate && daysDiff(c.returnedDate, c.dueDate) > 0;
          return {
            ...c,
            computedStatus: c.returnedDate ? 'returned' : overdue ? 'overdue' : 'active',
            wasLate,
          };
        })
        .sort((a, b) => new Date(b.checkoutDate) - new Date(a.checkoutDate)),
    [checkouts, now]
  );

  const filtered = enriched.filter((c) => {
    if (filterTeam !== 'all' && c.teamId !== filterTeam) return false;
    if (filterStatus !== 'all' && c.computedStatus !== filterStatus) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-heading tracking-tight">{t('history')}</h1>
        {workshopName && <p className="text-sm text-muted font-medium mt-0.5">{workshopName}</p>}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
        <select
          value={filterTeam}
          onChange={(e) => setFilterTeam(e.target.value)}
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">{t('filterByTeam')}</option>
          {teams.map((tm) => (
            <option key={tm.id} value={tm.id}>
              {tm.name}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="flex-1 px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="all">{t('filterByStatus')}</option>
          <option value="active">{t('active')}</option>
          <option value="returned">{t('returned')}</option>
          <option value="overdue">{t('overdue')}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={Clock} message={t('noHistory')} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filtered.map((c, idx) => {
            const team = teams.find((tm) => tm.id === c.teamId);
            const dur = Math.max(0, daysDiff(c.returnedDate || now, c.checkoutDate));
            return (
              <div
                key={c.id}
                className={`bg-card-list rounded-2xl p-4 border ${idx >= 10 ? 'asset-card-deferred ' : ''}${
                  c.computedStatus === 'overdue' ? 'border-red-500/40 !bg-red-950/15' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-heading truncate">
                      {c.assetName} <span className="text-muted font-normal">×{c.quantity}</span>
                    </p>
                    <p className="text-xs text-muted mt-0.5 truncate">
                      {c.memberName} · <span style={{ color: team?.color }}>{c.teamName}</span>
                    </p>
                  </div>
                  <Badge
                    color={
                      c.computedStatus === 'returned'
                        ? c.wasLate
                          ? '#f59e0b'
                          : '#22c55e'
                        : c.computedStatus === 'overdue'
                        ? '#ef4444'
                        : '#3b82f6'
                    }
                  >
                    {c.computedStatus === 'returned'
                      ? c.wasLate
                        ? t('late')
                        : t('onTime')
                      : c.computedStatus === 'overdue'
                      ? t('overdue')
                      : t('active')}
                  </Badge>
                </div>

                {c.notes && <p className="text-xs text-body mt-2 italic">“{c.notes}”</p>}

                <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2.5 text-xs text-muted">
                  <span>
                    {t('checkoutDate')}: {fmtDate(c.checkoutDate, lang)}
                  </span>
                  <span>
                    {t('dueDate')}: {fmtDate(c.dueDate, lang)}
                  </span>
                  {c.returnedDate && (
                    <span>
                      {t('returnedDate')}: {fmtDate(c.returnedDate, lang)}
                    </span>
                  )}
                </div>
                <p className="text-xs text-faint mt-1">
                  {dur} {dur === 1 ? t('day') : t('days')}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default HistoryScreen;
