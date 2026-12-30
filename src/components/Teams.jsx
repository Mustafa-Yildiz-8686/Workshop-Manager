import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Plus, Edit2, Trash2, Check, X } from 'lucide-react';
import { Modal, ConfirmDialog, Btn, Input, EmptyState } from './UI';
import { NavIllustration } from './Illustrations';
import { genId, today, daysDiff, TEAM_COLORS, FIELD_LIMITS } from '../helpers';

const initialsOf = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase('tr-TR') || '')
    .join('');

const TeamsScreen = ({ teams, setTeams, checkouts, setCheckouts, onLogActivity, showToast, t, canWrite }) => {
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [editName, setEditName] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [newMember, setNewMember] = useState('');
  const [editingMemberId, setEditingMemberId] = useState(null);
  const [editingMemberName, setEditingMemberName] = useState('');
  const [confirmDel, setConfirmDel] = useState(null);
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [newTeamForm, setNewTeamForm] = useState({ name: '', color: '#3b82f6' });
  const [confirmDelTeam, setConfirmDelTeam] = useState(null);

  useEffect(() => {
    if (selectedTeam && !teams.some((t2) => t2.id === selectedTeam.id)) {
      setSelectedTeam(null);
      setIsEditing(false);
      setEditingMemberId(null);
    }
  }, [selectedTeam, teams]);

  const activeCheckouts = checkouts.filter((c) => !c.returnedDate);
  const getTeamCheckouts = (tid) => activeCheckouts.filter((c) => c.teamId === tid);

  const renameTm = (tm) => {
    if (!editName.trim()) return;
    const newName = editName.trim().slice(0, FIELD_LIMITS.teamName);
    setTeams((p) => p.map((t2) => (t2.id === tm.id ? { ...t2, name: newName } : t2)));
    setCheckouts((p) => p.map((c) => (c.teamId === tm.id ? { ...c, teamName: newName } : c)));
    onLogActivity?.('team_updated', newName, tm.name);
    showToast(t('teamRenamed'));
    setIsEditing(false);
  };

  const addMbr = (tm) => {
    if (!newMember.trim()) return;
    const cleanMember = newMember.trim().slice(0, FIELD_LIMITS.memberName);
    setTeams((p) =>
      p.map((t2) =>
        t2.id === tm.id ? { ...t2, members: [...(t2.members || []), { id: genId(), name: cleanMember }] } : t2
      )
    );
    onLogActivity?.('member_added', cleanMember, tm.name);
    showToast(t('memberAdded'));
    setNewMember('');
  };

  const saveMemberRename = (tm, mid) => {
    const trimmed = editingMemberName.trim().slice(0, FIELD_LIMITS.memberName);
    if (!trimmed) return;
    setTeams((p) =>
      p.map((t2) =>
        t2.id === tm.id
          ? { ...t2, members: (t2.members || []).map((m) => (m.id === mid ? { ...m, name: trimmed } : m)) }
          : t2
      )
    );
    setCheckouts((p) => p.map((c) => (c.memberId === mid ? { ...c, memberName: trimmed } : c)));
    onLogActivity?.('member_updated', trimmed, tm.name);
    setEditingMemberId(null);
    showToast(t('memberRenamed'));
  };

  const requestRemoveMbr = (mid) => {
    if (activeCheckouts.some((c) => c.memberId === mid)) {
      showToast(t('memberHasActiveCheckouts'), 'error');
      return;
    }
    setConfirmDel(mid);
  };

  const removeMbr = (tm, mid) => {
    if (activeCheckouts.some((c) => c.memberId === mid)) {
      showToast(t('memberHasActiveCheckouts'), 'error');
      setConfirmDel(null);
      return;
    }
    setTeams((p) =>
      p.map((t2) => (t2.id === tm.id ? { ...t2, members: (t2.members || []).filter((m) => m.id !== mid) } : t2))
    );
    onLogActivity?.('member_removed', (tm.members || []).find((m) => m.id === mid)?.name || mid, tm.name);
    showToast(t('memberRemoved'));
    setConfirmDel(null);
  };

  const addTeam = () => {
    if (!newTeamForm.name.trim()) return;
    const cleanName = newTeamForm.name.trim().slice(0, FIELD_LIMITS.teamName);
    setTeams((p) => [...p, { id: genId(), name: cleanName, color: newTeamForm.color, members: [] }]);
    onLogActivity?.('team_added', cleanName);
    showToast(t('teamAdded'));
    setShowAddTeam(false);
    setNewTeamForm({ name: '', color: '#3b82f6' });
  };

  const deleteTeam = (tid) => {
    if (getTeamCheckouts(tid).length > 0) {
      showToast(t('teamHasActiveCheckouts'), 'error');
      setConfirmDelTeam(null);
      return;
    }
    setTeams((p) => p.filter((t2) => t2.id !== tid));
    onLogActivity?.('team_deleted', teams.find((t2) => t2.id === tid)?.name || tid);
    showToast(t('teamDeleted'));
    setConfirmDelTeam(null);
    setSelectedTeam(null);
  };

  const liveSelectedTeam = selectedTeam ? teams.find((t2) => t2.id === selectedTeam.id) : null;
  if (liveSelectedTeam) {
    const tm = liveSelectedTeam;
    const members = tm.members || [];
    const tCheckouts = getTeamCheckouts(tm.id);

    return (
      <div className="space-y-4 max-w-2xl">
        <button
          type="button"
          onClick={() => {
            setSelectedTeam(null);
            setIsEditing(false);
            setEditingMemberId(null);
          }}
          className="inline-flex items-center gap-1 text-amber-500 text-sm font-bold hover:underline"
        >
          <ChevronLeft size={18} />
          {t('back')}
        </button>

        <div className="bg-card rounded-3xl p-5 border" style={{ borderTop: `4px solid ${tm.color}` }}>
          {isEditing ? (
            <div className="flex gap-2">
              <input
                value={editName}
                maxLength={FIELD_LIMITS.teamName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && renameTm(tm)}
                autoFocus
                className="flex-1 px-3.5 py-2 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <Btn onClick={() => renameTm(tm)}>
                <Check size={16} />
              </Btn>
              <Btn variant="ghost" onClick={() => setIsEditing(false)}>
                <X size={16} />
              </Btn>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border"
                style={{ backgroundColor: tm.color + '1a', borderColor: tm.color + '40' }}
              >
                <NavIllustration id="teams" size={24} />
              </div>
              <h2 className="text-xl font-extrabold text-heading flex-1 truncate">{tm.name}</h2>
              {canWrite && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditName(tm.name);
                      setIsEditing(true);
                    }}
                    className="p-2 rounded-xl bg-btn-sec"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelTeam(tm.id)}
                    className="p-2 rounded-xl bg-btn-sec text-rose-500"
                  >
                    <Trash2 size={16} />
                  </button>
                </>
              )}
            </div>
          )}
          <div className="flex gap-4 mt-3 text-sm font-semibold">
            <span className="text-muted">
              <span className="font-mono-tech text-heading">{members.length}</span> {t('members')}
            </span>
            <span className="text-amber-500">
              <span className="font-mono-tech">{tCheckouts.length}</span> {t('checkedOut')}
            </span>
          </div>
        </div>

        <section className="space-y-2.5">
          <h3 className="text-xs font-extrabold text-muted uppercase tracking-wider">{t('members')}</h3>
          {members.length === 0 ? (
            <p className="text-sm text-faint bg-card-alt rounded-2xl p-4 border border-dashed">{t('noMembers')}</p>
          ) : (
            <div className="space-y-2">
              {members.map((m, idx) => {
                const avatarColor = TEAM_COLORS[idx % TEAM_COLORS.length];
                return (
                  <div key={m.id} className="flex items-center gap-3 bg-card-alt rounded-2xl p-3 border">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0"
                      style={{ backgroundColor: avatarColor + '22', color: avatarColor }}
                    >
                      {initialsOf(m.name)}
                    </div>
                    {editingMemberId === m.id ? (
                      <>
                        <input
                          value={editingMemberName}
                          maxLength={FIELD_LIMITS.memberName}
                          onChange={(e) => setEditingMemberName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && saveMemberRename(tm, m.id)}
                          autoFocus
                          className="flex-1 px-2.5 py-1 rounded-lg bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => saveMemberRename(tm, m.id)}
                          className="p-1.5 text-emerald-500 hover:bg-emerald-500/15 rounded-lg"
                        >
                          <Check size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingMemberId(null)}
                          className="p-1.5 text-muted hover:text-heading rounded-lg"
                        >
                          <X size={15} />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="flex-1 text-sm font-bold text-heading">{m.name}</span>
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemberId(m.id);
                                setEditingMemberName(m.name);
                              }}
                              className="p-1 text-muted hover:text-heading"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestRemoveMbr(m.id)}
                              className="p-1 text-muted hover:text-rose-500"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canWrite && (
            <div className="flex gap-2 pt-1">
              <input
                value={newMember}
                maxLength={FIELD_LIMITS.memberName}
                onChange={(e) => setNewMember(e.target.value)}
                placeholder={t('memberName')}
                onKeyDown={(e) => e.key === 'Enter' && addMbr(tm)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <Btn onClick={() => addMbr(tm)}>
                <Plus size={16} />
              </Btn>
            </div>
          )}
        </section>

        {tCheckouts.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-extrabold text-muted uppercase tracking-wider">{t('currentCheckouts')}</h3>
            <div className="space-y-2">
              {tCheckouts.map((c) => {
                const dl = daysDiff(c.dueDate, today());
                return (
                  <div key={c.id} className="bg-card-alt rounded-2xl p-3.5 border">
                    <p className="text-sm font-bold text-heading">
                      {c.assetName} <span className="text-muted font-mono-tech font-semibold">×{c.quantity}</span>
                    </p>
                    <p className="text-xs text-muted mt-1">
                      {c.memberName} ·{' '}
                      {dl < 0 ? (
                        <span className="text-rose-500 font-semibold">{Math.abs(dl)} {t('daysOverdue')}</span>
                      ) : dl === 0 ? (
                        <span className="text-amber-500 font-semibold">{t('dueToday')}</span>
                      ) : (
                        <span>{dl} {t('daysRemaining')}</span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <ConfirmDialog
          open={!!confirmDel}
          onClose={() => setConfirmDel(null)}
          onConfirm={() => removeMbr(tm, confirmDel)}
          message={t('confirmDelete')}
          t={t}
        />
        <ConfirmDialog
          open={!!confirmDelTeam}
          onClose={() => setConfirmDelTeam(null)}
          onConfirm={() => deleteTeam(confirmDelTeam)}
          message={t('confirmDelete')}
          t={t}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-heading tracking-tight">{t('teams')}</h1>
        {canWrite && (
          <button
            type="button"
            onClick={() => setShowAddTeam(true)}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-workshop-primary text-xs font-bold transition-all"
          >
            <Plus size={15} />
            {t('addTeam')}
          </button>
        )}
      </div>

      {teams.length === 0 ? (
        <EmptyState message={t('noTeams')} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {teams.map((tm) => {
            const cnt = getTeamCheckouts(tm.id).length;
            const members = tm.members || [];
            return (
              <button
                key={tm.id}
                type="button"
                onClick={() => setSelectedTeam(tm)}
                className="relative overflow-hidden w-full text-left bg-card-list rounded-2xl p-4 pl-5 border card-interactive transition-all group"
              >
                <span className="absolute left-0 top-0 bottom-0 w-1.5" style={{ backgroundColor: tm.color }} />
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border"
                    style={{ backgroundColor: tm.color + '18', borderColor: tm.color + '40' }}
                  >
                    <NavIllustration id="teams" size={26} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-extrabold text-heading truncate group-hover:text-amber-500 transition-colors">
                      {tm.name}
                    </p>
                    <p className="text-xs text-muted mt-1">
                      <span className="font-mono-tech font-bold text-heading">{members.length}</span> {t('members')} ·{' '}
                      <span className="font-mono-tech font-bold text-amber-500">{cnt}</span> {t('checkedOutQty')}
                    </p>
                    {members.length > 0 && (
                      <div className="flex items-center gap-1 mt-2 flex-wrap">
                        {members.slice(0, 4).map((m) => (
                          <span
                            key={m.id}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-tinted border text-body truncate max-w-[120px]"
                          >
                            {m.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <ChevronRight size={18} className="text-faint group-hover:text-amber-500 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {canWrite && (
        <button
          type="button"
          onClick={() => setShowAddTeam(true)}
          aria-label={t('addTeam')}
          className="sm:hidden fixed bottom-20 right-4 w-14 h-14 btn-workshop-primary rounded-2xl flex items-center justify-center text-white z-30"
        >
          <Plus size={24} />
        </button>
      )}

      <Modal open={showAddTeam} onClose={() => setShowAddTeam(false)} title={t('addTeam')}>
        <div className="space-y-4">
          <Input
            label={t('teamName')}
            value={newTeamForm.name}
            maxLength={FIELD_LIMITS.teamName}
            onChange={(e) => setNewTeamForm((p) => ({ ...p, name: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && addTeam()}
            autoFocus
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('teamColor')}</label>
            <div className="flex gap-2 flex-wrap">
              {TEAM_COLORS.map((clr) => (
                <button
                  key={clr}
                  type="button"
                  onClick={() => setNewTeamForm((p) => ({ ...p, color: clr }))}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    newTeamForm.color === clr ? 'border-amber-400 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: clr }}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Btn variant="secondary" className="flex-1" onClick={() => setShowAddTeam(false)}>
              {t('cancel')}
            </Btn>
            <Btn className="flex-1" onClick={addTeam}>
              {t('save')}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default TeamsScreen;
