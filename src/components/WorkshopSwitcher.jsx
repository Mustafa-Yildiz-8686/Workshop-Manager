import React, { useState, useRef, useEffect } from 'react';
import { Plus, Edit2, Trash2, ChevronDown } from 'lucide-react';
import { Modal, ConfirmDialog, Btn, Input } from './UI';
import { genId, WORKSHOP_COLORS, FIELD_LIMITS } from '../helpers';

const WorkshopSwitcher = ({
  workshops,
  activeWorkshopId,
  setActiveWorkshopId,
  setWorkshops,
  checkouts,
  setAssets,
  setCategories,
  setCheckouts,
  onLogActivity,
  showToast,
  t,
  canWrite,
}) => {
  const [open, setOpen] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editWs, setEditWs] = useState(null);
  const [form, setForm] = useState({ name: '', color: '#3b82f6' });
  const [confirmDel, setConfirmDel] = useState(null);
  const dropRef = useRef(null);

  const activeWorkshop = workshops.find((w) => w.id === activeWorkshopId);
  const activeCheckoutsForWs = (wsId) => checkouts.filter((c) => !c.returnedDate && c.workshopId === wsId);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (dropRef.current && !dropRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', handler);
    return () => document.removeEventListener('pointerdown', handler);
  }, [open]);

  const openAdd = () => {
    setForm({ name: '', color: WORKSHOP_COLORS[workshops.length % WORKSHOP_COLORS.length] });
    setEditWs(null);
    setShowAdd(true);
    setOpen(false);
  };

  const openEdit = (ws) => {
    setForm({ name: ws.name, color: ws.color });
    setEditWs(ws);
    setShowAdd(true);
    setOpen(false);
  };

  const handleSave = () => {
    const cleanName = form.name.trim().slice(0, FIELD_LIMITS.workshopName);
    if (!cleanName) return;
    if (editWs) {
      setWorkshops((p) =>
        p.map((w) => (w.id === editWs.id ? { ...w, name: cleanName, color: form.color } : w))
      );
      onLogActivity?.('workshop_updated', cleanName, editWs.name);
      showToast(t('workshopUpdated'));
    } else {
      const newWs = { id: genId(), name: cleanName, color: form.color, createdAt: new Date().toISOString() };
      setWorkshops((p) => [...p, newWs]);
      setActiveWorkshopId(newWs.id);
      onLogActivity?.('workshop_added', cleanName);
      showToast(t('workshopAdded'));
    }
    setShowAdd(false);
  };

  const handleDelete = (wsId) => {
    if (activeCheckoutsForWs(wsId).length > 0) {
      showToast(t('workshopHasActiveCheckouts'), 'error');
      setConfirmDel(null);
      return;
    }
    setAssets((p) => p.filter((a) => a.workshopId !== wsId));
    setCategories((p) => p.filter((c) => c.workshopId !== wsId));
    setCheckouts((p) => p.filter((c) => c.workshopId !== wsId));
    setWorkshops((p) => p.filter((w) => w.id !== wsId));
    if (activeWorkshopId === wsId) {
      const remaining = workshops.filter((w) => w.id !== wsId);
      setActiveWorkshopId(remaining.length > 0 ? remaining[0].id : null);
    }
    onLogActivity?.('workshop_deleted', workshops.find((w) => w.id === wsId)?.name || wsId);
    showToast(t('workshopDeleted'));
    setConfirmDel(null);
  };

  const switchTo = (wsId) => {
    setActiveWorkshopId(wsId);
    setOpen(false);
  };

  return (
    <div className="relative min-w-0 lg:min-w-[150px] flex-1 max-w-[210px] sm:max-w-[240px]" ref={dropRef}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="w-full max-w-full min-w-0 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-card border text-xs sm:text-sm font-bold text-heading hover:border-amber-500/45 transition-colors overflow-hidden"
      >
        <div
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: activeWorkshop?.color || '#3b82f6' }}
        />
        <span className="truncate min-w-0 flex-1 text-left">
          {activeWorkshop?.name || t('workshop')}
        </span>
        <ChevronDown size={14} className={`text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-2 w-60 max-w-[calc(100vw-2rem)] bg-card-solid rounded-2xl border shadow-2xl p-2 space-y-1 z-50"
          style={{ animation: 'fadeIn 0.15s ease' }}
        >
          {workshops.map((ws) => (
            <div key={ws.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => switchTo(ws.id)}
                className={`flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors min-w-0 ${
                  ws.id === activeWorkshopId ? 'bg-amber-500/15 text-amber-500' : 'text-body hover:bg-card-alt'
                }`}
              >
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ws.color }} />
                <span className="truncate">{ws.name}</span>
              </button>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => openEdit(ws)}
                  aria-label={t('editWorkshop')}
                  className="p-2 rounded-lg text-faint hover:text-heading hover:bg-card-alt transition-colors shrink-0"
                >
                  <Edit2 size={13} />
                </button>
              )}
            </div>
          ))}
          {canWrite && (
            <>
              <hr className="border-themed !my-1.5" />
              <button
                type="button"
                onClick={openAdd}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-muted hover:text-heading hover:bg-card-alt transition-colors"
              >
                <Plus size={14} />
                {t('addWorkshop')}
              </button>
            </>
          )}
        </div>
      )}

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title={editWs ? t('editWorkshop') : t('addWorkshop')}>
        <div className="space-y-4">
          <Input
            label={t('workshopName')}
            value={form.name}
            maxLength={FIELD_LIMITS.workshopName}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            autoFocus
          />
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted">
              {t('workshopColor')}
            </label>
            <div className="flex gap-2 flex-wrap">
              {WORKSHOP_COLORS.map((clr) => (
                <button
                  key={clr}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, color: clr }))}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    form.color === clr ? 'border-amber-400 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: clr }}
                />
              ))}
            </div>
          </div>
          {editWs && workshops.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setShowAdd(false);
                setConfirmDel(editWs.id);
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-500 hover:bg-rose-500/10 transition-colors"
            >
              <Trash2 size={14} />
              {t('deleteWorkshop')}
            </button>
          )}
          <div className="flex gap-3 pt-2">
            <Btn variant="secondary" className="flex-1" onClick={() => setShowAdd(false)}>
              {t('cancel')}
            </Btn>
            <Btn className="flex-1" onClick={handleSave}>
              {t('save')}
            </Btn>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => handleDelete(confirmDel)}
        message={t('deleteWorkshopConfirm')}
        t={t}
      />
    </div>
  );
};

export default WorkshopSwitcher;
