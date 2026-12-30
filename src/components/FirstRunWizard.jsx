import React, { useState } from 'react';
import { Plus, Trash2, Cloud, Upload, Globe, Sun, Moon, Shield } from 'lucide-react';
import { Btn, Input } from './UI';
import { CategoryIllustration } from './Illustrations';
import { genId, TEAM_COLORS, WORKSHOP_COLORS, getSeedCategories, FIELD_LIMITS } from '../helpers';

const HERO_ART = `${import.meta.env.BASE_URL}illustrations/workbench-hero.webp`;
const BRAND_CREST = `${import.meta.env.BASE_URL}illustrations/brand-crest.webp`;

const FirstRunWizard = ({
  onComplete,
  onJoinRoomCode,
  onOpenAdmin,
  onImportJson,
  syncLoading,
  t,
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
}) => {
  const seedCategories = getSeedCategories(lang);
  const [step, setStep] = useState(0);
  const [quickCode, setQuickCode] = useState('');
  const [wizWorkshop, setWizWorkshop] = useState({ name: '', color: '#f59e0b' });
  const [wizTeams, setWizTeams] = useState([]);
  const [wizAssets, setWizAssets] = useState([]);
  const [teamForm, setTeamForm] = useState({ name: '', color: '#3b82f6' });
  const [memberInputs, setMemberInputs] = useState({});
  const [assetForm, setAssetForm] = useState({ name: '', location: '', category: seedCategories[0]?.id || '', totalQuantity: 1 });

  const addTeam = () => {
    const clean = teamForm.name.trim().slice(0, FIELD_LIMITS.teamName);
    if (!clean) return;
    const newTeam = { id: genId(), name: clean, color: teamForm.color, members: [] };
    setWizTeams((p) => [...p, newTeam]);
    setTeamForm({ name: '', color: TEAM_COLORS[(wizTeams.length + 1) % TEAM_COLORS.length] });
  };

  const removeTeam = (id) => setWizTeams((p) => p.filter((t2) => t2.id !== id));

  const addMember = (teamId) => {
    const name = (memberInputs[teamId] || '').trim().slice(0, FIELD_LIMITS.memberName);
    if (!name) return;
    setWizTeams((p) =>
      p.map((t2) => (t2.id === teamId ? { ...t2, members: [...t2.members, { id: genId(), name }] } : t2))
    );
    setMemberInputs((p) => ({ ...p, [teamId]: '' }));
  };

  const removeMember = (teamId, memberId) => {
    setWizTeams((p) =>
      p.map((t2) => (t2.id === teamId ? { ...t2, members: t2.members.filter((m) => m.id !== memberId) } : t2))
    );
  };

  const addAsset = () => {
    const cleanName = assetForm.name.trim().slice(0, FIELD_LIMITS.assetName);
    if (!cleanName) return;
    setWizAssets((p) => [
      ...p,
      {
        id: genId(),
        name: cleanName,
        category: assetForm.category,
        location: assetForm.location.trim().slice(0, FIELD_LIMITS.location),
        description: '',
        totalQuantity: Math.max(1, parseInt(assetForm.totalQuantity, 10) || 1),
        createdAt: new Date().toISOString(),
      },
    ]);
    setAssetForm({ name: '', location: '', category: seedCategories[0]?.id || '', totalQuantity: 1 });
  };

  const removeAsset = (id) => setWizAssets((p) => p.filter((a) => a.id !== id));

  const finish = () => {
    const wsName = wizWorkshop.name.trim().slice(0, FIELD_LIMITS.workshopName) || t('defaultWorkshop');
    const workshop = { id: genId(), name: wsName, color: wizWorkshop.color, createdAt: new Date().toISOString() };
    onComplete({ workshop, teams: wizTeams, assets: wizAssets, categories: seedCategories });
  };

  const skip = () => {
    const workshop = { id: genId(), name: t('defaultWorkshop'), color: '#f59e0b', createdAt: new Date().toISOString() };
    onComplete({ workshop, teams: [], assets: [], categories: seedCategories });
  };

  const totalMembers = wizTeams.reduce((s, t2) => s + t2.members.length, 0);
  const TOTAL_STEPS = 5;

  if (step === 0) {
    return (
      <div className="min-h-screen flex flex-col p-4 sm:p-6">
        <div className="h-1 fixed top-0 left-0 right-0 bg-gradient-to-r from-amber-500 via-teal-400 to-indigo-500 z-50" />

        <div className="flex justify-end gap-2 max-w-4xl w-full mx-auto pt-1">
          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card border text-xs font-bold text-amber-500 hover:bg-amber-500/10 transition-colors"
            >
              <Shield size={14} />
              <span>{t('roleAdmin')}</span>
            </button>
          )}
          {onToggleLang && (
            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-card border text-xs font-bold text-muted hover:text-heading transition-colors"
            >
              <Globe size={14} className="text-teal-500" />
              <span>{lang === 'en' ? 'TR' : 'EN'}</span>
            </button>
          )}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 rounded-xl bg-card border text-amber-500 hover:scale-105 transition-all"
              title={t('theme')}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} className="text-indigo-500" />}
            </button>
          )}
        </div>

        <div className="flex-1 flex items-center justify-center py-6">
          <div
            className="max-w-xl w-full bg-card rounded-3xl border overflow-hidden shadow-2xl"
            style={{ animation: 'fadeIn 0.4s ease' }}
          >
            {/* Illustrated Workbench Artwork Header */}
            <div className="relative h-52 sm:h-60 bg-[#0e1627] overflow-hidden border-b border-themed">
              <img src={HERO_ART} alt="Makerspace Workbench" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <div className="absolute bottom-4 left-5 flex items-center gap-3">
                <img
                  src={BRAND_CREST}
                  alt=""
                  className="w-14 h-14 rounded-2xl border-2 border-amber-400/60 shadow-xl bg-[#0d1526]"
                />
                <div className="text-left">
                  <span className="text-[10px] font-mono-tech font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-300 border border-amber-400/30">
                    MAKERSPACE · INVENTORY
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mt-1">
                    {t('welcomeTitle')}
                  </h1>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-5 text-center">
              <p className="text-body text-sm leading-relaxed">{t('welcomeSubtitle')}</p>

              {/* Direct 1-Step Room Join (leaves Local State clean so exiting resets the PC!) */}
              {onJoinRoomCode && (
                <div className="bg-surface-tinted rounded-2xl p-4 border space-y-2.5 text-left">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-teal-500 flex items-center gap-1.5">
                    <Cloud size={14} />
                    {t('joinWithRoomCode')}
                  </p>
                  <div className="flex flex-col gap-2.5">
                    <input
                      value={quickCode}
                      onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => e.key === 'Enter' && quickCode.trim().length >= 4 && onJoinRoomCode(quickCode)}
                      placeholder={t('enterRoomCode')}
                      maxLength={8}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm text-center font-mono-tech font-bold tracking-[0.25em] uppercase focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <Btn
                      variant="teal"
                      className="w-full"
                      onClick={() => onJoinRoomCode(quickCode)}
                      disabled={syncLoading || quickCode.trim().length < 4}
                    >
                      {syncLoading ? t('connecting') : t('joinRoom')}
                    </Btn>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Btn className="w-full" onClick={() => setStep(1)}>
                    {t('getStarted')}
                  </Btn>
                  {onImportJson && (
                    <button
                      type="button"
                      onClick={onImportJson}
                      className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-500/12 border border-indigo-500/30 text-xs font-bold text-indigo-500 hover:bg-indigo-500/20 transition-colors"
                    >
                      <Upload size={15} />
                      {t('importData')}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={skip}
                  className="text-xs font-semibold text-muted hover:text-heading transition-colors pt-1 inline-block"
                >
                  {t('skipSetup')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="min-h-screen p-6 pb-24">
        <div className="max-w-md mx-auto space-y-6" style={{ animation: 'fadeIn 0.25s ease' }}>
          <div className="flex items-center gap-2 mb-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <div key={i} className={`h-2 flex-1 rounded-full ${i < 1 ? 'bg-gradient-to-r from-amber-500 to-teal-400' : 'bg-card'}`} />
            ))}
          </div>
          <img src={BRAND_CREST} alt="" className="w-16 h-16 rounded-2xl border border-amber-500/40 shadow-lg" />
          <h2 className="text-2xl font-extrabold text-heading">{t('workshopName')}</h2>

          <div className="space-y-4">
            <Input
              label={t('workshopName')}
              value={wizWorkshop.name}
              maxLength={FIELD_LIMITS.workshopName}
              onChange={(e) => setWizWorkshop((p) => ({ ...p, name: e.target.value }))}
              placeholder={t('defaultWorkshop')}
              autoFocus
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">
                {t('workshopColor')}
              </label>
              <div className="flex gap-2 flex-wrap">
                {WORKSHOP_COLORS.map((clr) => (
                  <button
                    key={clr}
                    type="button"
                    onClick={() => setWizWorkshop((p) => ({ ...p, color: clr }))}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      wizWorkshop.color === clr ? 'border-amber-400 scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: clr }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <Btn variant="secondary" className="flex-1" onClick={() => setStep(0)}>
              {t('back')}
            </Btn>
            <Btn className="flex-1" onClick={() => setStep(2)}>
              {t('next')}
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="min-h-screen p-6 pb-24">
        <div className="max-w-md mx-auto space-y-6" style={{ animation: 'fadeIn 0.25s ease' }}>
          <div className="flex items-center gap-2 mb-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <div key={i} className={`h-2 flex-1 rounded-full ${i < 2 ? 'bg-gradient-to-r from-amber-500 to-teal-400' : 'bg-card'}`} />
            ))}
          </div>
          <h2 className="text-2xl font-extrabold text-heading">{t('setupTeams')}</h2>

          <div className="space-y-3">
            <Input
              label={t('teamName')}
              value={teamForm.name}
              maxLength={FIELD_LIMITS.teamName}
              onChange={(e) => setTeamForm((p) => ({ ...p, name: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && addTeam()}
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('teamColor')}</label>
              <div className="flex gap-2 flex-wrap">
                {TEAM_COLORS.map((clr) => (
                  <button
                    key={clr}
                    type="button"
                    onClick={() => setTeamForm((p) => ({ ...p, color: clr }))}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      teamForm.color === clr ? 'border-amber-400 scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: clr }}
                  />
                ))}
              </div>
            </div>
            <Btn variant="secondary" className="w-full" onClick={addTeam}>
              <Plus size={16} />
              {t('addTeam')}
            </Btn>
          </div>

          {wizTeams.length > 0 && (
            <div className="space-y-2">
              {wizTeams.map((tm) => (
                <div key={tm.id} className="bg-card-alt rounded-xl p-3 border flex items-center gap-3">
                  <div className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: tm.color }} />
                  <span className="flex-1 text-sm text-heading font-semibold">{tm.name}</span>
                  <button type="button" onClick={() => removeTeam(tm.id)} className="p-1 text-muted hover:text-rose-500">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Btn variant="secondary" className="flex-1" onClick={() => setStep(1)}>
              {t('back')}
            </Btn>
            <Btn className="flex-1" onClick={() => setStep(3)}>
              {t('next')}
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="min-h-screen p-6 pb-24">
        <div className="max-w-md mx-auto space-y-6" style={{ animation: 'fadeIn 0.25s ease' }}>
          <div className="flex items-center gap-2 mb-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <div key={i} className={`h-2 flex-1 rounded-full ${i < 3 ? 'bg-gradient-to-r from-amber-500 to-teal-400' : 'bg-card'}`} />
            ))}
          </div>
          <h2 className="text-2xl font-extrabold text-heading">{t('setupPeople')}</h2>

          {wizTeams.length === 0 ? (
            <p className="text-muted text-sm">{t('noTeamsYet')}</p>
          ) : (
            <div className="space-y-4">
              {wizTeams.map((tm) => (
                <div key={tm.id} className="bg-card rounded-2xl p-4 border space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: tm.color }} />
                    <span className="font-bold text-heading text-sm">{tm.name}</span>
                    <span className="text-xs font-mono-tech text-muted">({tm.members.length})</span>
                  </div>
                  {tm.members.map((m) => (
                    <div key={m.id} className="flex items-center gap-2 ml-5">
                      <span className="text-sm text-body flex-1">{m.name}</span>
                      <button
                        type="button"
                        onClick={() => removeMember(tm.id, m.id)}
                        className="text-muted hover:text-rose-500"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      value={memberInputs[tm.id] || ''}
                      maxLength={FIELD_LIMITS.memberName}
                      onChange={(e) => setMemberInputs((p) => ({ ...p, [tm.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && addMember(tm.id)}
                      placeholder={t('memberName')}
                      className="flex-1 px-3 py-2 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <Btn onClick={() => addMember(tm.id)}>
                      <Plus size={16} />
                    </Btn>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Btn variant="secondary" className="flex-1" onClick={() => setStep(2)}>
              {t('back')}
            </Btn>
            <Btn className="flex-1" onClick={() => setStep(4)}>
              {t('next')}
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  if (step === 4) {
    return (
      <div className="min-h-screen p-6 pb-24">
        <div className="max-w-md mx-auto space-y-6" style={{ animation: 'fadeIn 0.25s ease' }}>
          <div className="flex items-center gap-2 mb-2">
            {Array.from({ length: TOTAL_STEPS }, (_, i) => (
              <div key={i} className={`h-2 flex-1 rounded-full ${i < 4 ? 'bg-gradient-to-r from-amber-500 to-teal-400' : 'bg-card'}`} />
            ))}
          </div>
          <h2 className="text-2xl font-extrabold text-heading">{t('setupItems')}</h2>

          <div className="space-y-3">
            <Input
              label={t('assetName')}
              value={assetForm.name}
              maxLength={FIELD_LIMITS.assetName}
              onChange={(e) => setAssetForm((p) => ({ ...p, name: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && addAsset()}
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('category')}</label>
              <select
                value={assetForm.category}
                onChange={(e) => setAssetForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {seedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label={t('locationLabel')}
              placeholder={t('locationPlaceholder')}
              maxLength={FIELD_LIMITS.location}
              value={assetForm.location}
              onChange={(e) => setAssetForm((p) => ({ ...p, location: e.target.value }))}
            />
            <Input
              label={t('quantity')}
              type="number"
              min="1"
              value={assetForm.totalQuantity}
              onChange={(e) => setAssetForm((p) => ({ ...p, totalQuantity: parseInt(e.target.value, 10) || 1 }))}
            />
            <Btn variant="secondary" className="w-full" onClick={addAsset}>
              <Plus size={16} />
              {t('addAsset')}
            </Btn>
          </div>

          {wizAssets.length > 0 && (
            <div className="space-y-2">
              {wizAssets.map((a) => {
                const cat = seedCategories.find((c) => c.id === a.category);
                return (
                  <div key={a.id} className="bg-card-alt rounded-xl p-3 border flex items-center gap-3">
                    <CategoryIllustration category={cat} size={28} />
                    <span className="flex-1 text-sm text-heading font-semibold">
                      {a.name} <span className="text-muted font-mono-tech">×{a.totalQuantity}</span>
                    </span>
                    <button type="button" onClick={() => removeAsset(a.id)} className="p-1 text-muted hover:text-rose-500">
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <Btn variant="secondary" className="flex-1" onClick={() => setStep(3)}>
              {t('back')}
            </Btn>
            <Btn className="flex-1" onClick={() => setStep(5)}>
              {t('next')}
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  const wsName = wizWorkshop.name.trim() || t('defaultWorkshop');
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-card rounded-3xl border p-7 text-center space-y-6 shadow-2xl" style={{ animation: 'fadeIn 0.4s ease' }}>
        <img src={BRAND_CREST} alt="" className="w-20 h-20 rounded-3xl border-2 border-emerald-400/50 mx-auto shadow-lg" />
        <div>
          <h1 className="text-3xl font-extrabold text-heading mb-2">{t('setupDone')}</h1>
          <p className="text-muted text-sm mb-2">{t('setupSummary')}</p>
          <p className="text-sm font-bold" style={{ color: wizWorkshop.color }}>
            {t('workshop')}: {wsName}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3 text-sm bg-surface-tinted p-4 rounded-2xl border">
          <div>
            <p className="text-2xl font-extrabold font-mono-tech text-sky-500">{wizTeams.length}</p>
            <p className="text-xs text-muted">{t('teamsCount')}</p>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono-tech text-emerald-500">{totalMembers}</p>
            <p className="text-xs text-muted">{t('membersCount')}</p>
          </div>
          <div>
            <p className="text-2xl font-extrabold font-mono-tech text-amber-500">{wizAssets.length}</p>
            <p className="text-xs text-muted">{t('itemsCount')}</p>
          </div>
        </div>
        <div className="space-y-3">
          <Btn className="w-full !py-3.5 !text-base" onClick={finish}>
            {t('letsGo')}
          </Btn>
          <button
            type="button"
            onClick={() => setStep(4)}
            className="text-sm font-semibold text-muted hover:text-heading transition-colors"
          >
            {t('back')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FirstRunWizard;
