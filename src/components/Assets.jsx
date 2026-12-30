import React, { useState, useRef, useMemo, useEffect, useId, useCallback } from 'react';
import {
  Search, ChevronLeft, ChevronRight, Plus, Edit2, Trash2,
  Camera, X as XIcon, MapPin, ClipboardList, SlidersHorizontal, Tag, RotateCcw
} from 'lucide-react';
import { Modal, ConfirmDialog, Badge, Input, Btn, EmptyState } from './UI';
import { CategoryIllustration } from './Illustrations';
import {
  genId,
  daysDiff,
  fmtDate,
  today,
  TEAM_COLORS,
  getSeedCategories,
  FIELD_LIMITS,
  matchesAssetSearch,
  migrateAssetToV3,
  getUniqueLocations,
  getAvailableQty,
  getCheckedOutQty,
} from '../helpers';

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const PAGE_SIZE = 32;

const AssetListCard = React.memo(function AssetListCard({
  asset,
  cat,
  avail,
  availableLabel,
  checkedOutLabel,
  onSelect,
  deferred,
}) {
  const catColor = cat?.color || '#64748b';
  const outCount = asset.totalQuantity - avail;

  return (
    <button
      type="button"
      onClick={() => onSelect(asset)}
      className={`relative overflow-hidden w-full text-left bg-card-list rounded-2xl p-3.5 pl-4 border card-interactive flex items-center gap-3.5 group ${
        deferred ? 'asset-card-deferred' : ''
      }`}
    >
      <span className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: catColor }} />

      {asset.photo ? (
        <img
          src={asset.photo}
          alt=""
          loading="lazy"
          decoding="async"
          className="w-12 h-12 rounded-2xl object-cover shrink-0 border border-themed"
        />
      ) : (
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105"
          style={{ backgroundColor: catColor + '16', borderColor: catColor + '35' }}
        >
          <CategoryIllustration category={cat} size={40} />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-sm font-extrabold text-heading truncate group-hover:text-amber-500 transition-colors">
          {asset.name}
        </p>

        {(asset.location || asset.description) && (
          <p className="text-xs text-muted truncate mt-0.5 flex items-center gap-1">
            {asset.location && (
              <>
                <MapPin size={11} className="text-teal-500 shrink-0" />
                <span className="font-semibold text-body truncate">{asset.location}</span>
              </>
            )}
            {asset.location && asset.description && <span className="text-faint shrink-0">·</span>}
            {asset.description && <span className="truncate">{asset.description}</span>}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 mt-1.5">
          {cat && <Badge color={cat.color}>{cat.name}</Badge>}
          <span
            className={`text-xs font-bold font-mono-tech ${
              avail > 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}
          >
            {avail}/{asset.totalQuantity} {availableLabel}
          </span>
          {outCount > 0 && (
            <span className="text-xs font-bold font-mono-tech text-amber-500">
              · {outCount} {checkedOutLabel}
            </span>
          )}
        </div>
      </div>

      <ChevronRight size={17} className="text-faint group-hover:text-amber-500 transition-colors shrink-0" />
    </button>
  );
});

const resizeImage = (file, maxSize = 360) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/') || file.size > MAX_PHOTO_BYTES) {
      reject(new Error('Invalid image'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read error'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Decode error'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > h) {
          if (w > maxSize) {
            h = Math.round((h * maxSize) / w);
            w = maxSize;
          }
        } else if (h > maxSize) {
          w = Math.round((w * maxSize) / h);
          h = maxSize;
        }
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.68));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });

const AssetsScreen = ({
  assets,
  allWorkshopAssets,
  categories,
  checkouts,
  setAssets,
  setCategories,
  setCheckouts,
  initialCategory,
  onClearInitialCategory,
  onQuickCheckout,
  onMoveToTrash,
  onLogActivity,
  showToast,
  t,
  lang,
  activeWorkshopId,
  canWrite,
  canCheckout = true,
  trash = [],
  canRestoreTrash = false,
  onRestoreTrashItem,
  onEmptyTrash,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [selectedLoc, setSelectedLoc] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editAsset, setEditAsset] = useState(null);
  const [showCatMgmt, setShowCatMgmt] = useState(false);
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [catForm, setCatForm] = useState(null);
  const [catFormData, setCatFormData] = useState({ name: '', color: '#3b82f6' });
  const [confirmDel, setConfirmDel] = useState(null);
  const [confirmDelCat, setConfirmDelCat] = useState(null);
  const [form, setForm] = useState({ name: '', category: '', location: '', description: '', totalQuantity: 1, photo: null });
  const [errors, setErrors] = useState({});
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const fileRef = useRef(null);
  const loadMoreRef = useRef(null);
  const prevWorkshopRef = useRef(activeWorkshopId);
  const locDatalistId = useId();

  // Normalize all assets to v3 ({ location, description }) on read
  const normalizedAssets = useMemo(() => assets.map(migrateAssetToV3), [assets]);

  // O(1) lookup maps for categories and checked-out quantities to avoid O(N*M) per-card loops during scroll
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

  // Reset detail view & filters when switching workshops
  useEffect(() => {
    if (prevWorkshopRef.current !== activeWorkshopId) {
      prevWorkshopRef.current = activeWorkshopId;
      setSelectedAsset(null);
      setSelectedCat('all');
      setSelectedLoc('all');
      setVisibleCount(PAGE_SIZE);
    }
  }, [activeWorkshopId]);

  // Exit detail view gracefully if the open asset is deleted remotely on another device
  useEffect(() => {
    if (selectedAsset && !normalizedAssets.some((x) => x.id === selectedAsset.id)) {
      setSelectedAsset(null);
    }
  }, [selectedAsset, normalizedAssets]);

  useEffect(() => {
    if (initialCategory) {
      setSelectedCat(initialCategory);
      setSelectedAsset(null);
      onClearInitialCategory?.();
    }
  }, [initialCategory, onClearInitialCategory]);

  const categoryCounts = useMemo(() => {
    const map = {};
    for (const a of normalizedAssets) {
      map[a.category] = (map[a.category] || 0) + 1;
    }
    return map;
  }, [normalizedAssets]);

  const uniqueLocations = useMemo(
    () => getUniqueLocations((allWorkshopAssets || normalizedAssets).map(migrateAssetToV3), lang),
    [allWorkshopAssets, normalizedAssets, lang]
  );

  const locationCounts = useMemo(() => {
    const map = { __none__: 0 };
    for (const a of normalizedAssets) {
      if (a.location) {
        map[a.location] = (map[a.location] || 0) + 1;
      } else {
        map.__none__++;
      }
    }
    return map;
  }, [normalizedAssets]);

  const filtered = useMemo(() => {
    const base = normalizedAssets.filter((a) => {
      if (selectedCat !== 'all' && a.category !== selectedCat) return false;
      if (selectedLoc === '__none__' && a.location) return false;
      if (selectedLoc !== 'all' && selectedLoc !== '__none__' && a.location !== selectedLoc) return false;
      if (sortBy === 'avail') {
        const out = checkedOutByAssetId.get(a.id) || 0;
        if (Math.max(0, (a.totalQuantity || 0) - out) <= 0) return false;
      }
      return matchesAssetSearch(a, search, categories);
    });

    return [...base].sort((a, b) => {
      if (sortBy === 'qty') return (b.totalQuantity || 0) - (a.totalQuantity || 0);
      return String(a.name || '').localeCompare(String(b.name || ''), lang === 'tr' ? 'tr' : 'en', { sensitivity: 'base' });
    });
  }, [normalizedAssets, categories, checkedOutByAssetId, search, selectedCat, selectedLoc, sortBy, lang]);

  // Reset progressive render window when filter/search criteria change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, selectedCat, selectedLoc, sortBy]);

  // Progressive infinite window observer so mobile only mounts 32 cards initially and streams seamlessly on scroll
  useEffect(() => {
    if (selectedAsset || visibleCount >= filtered.length) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisibleCount(filtered.length);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filtered.length));
        }
      },
      { rootMargin: '520px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [selectedAsset, visibleCount, filtered.length]);

  const handleSelectAsset = useCallback((asset) => {
    setSelectedAsset(asset);
  }, []);

  const openAdd = () => {
    setForm({
      name: '',
      category: selectedCat !== 'all' ? selectedCat : categories[0]?.id || '',
      location: selectedLoc !== 'all' && selectedLoc !== '__none__' ? selectedLoc : '',
      description: '',
      totalQuantity: 1,
      photo: null,
    });
    setErrors({});
    setEditAsset(null);
    setShowForm(true);
  };

  const openEdit = (rawAsset) => {
    const a = migrateAssetToV3(rawAsset);
    setForm({
      name: a.name,
      category: a.category,
      location: a.location || '',
      description: a.description || '',
      totalQuantity: a.totalQuantity,
      photo: a.photo || null,
    });
    setErrors({});
    setEditAsset(a);
    setShowForm(true);
  };

  const validate = () => {
    const e = {};
    const parsedQty = parseInt(form.totalQuantity, 10);
    if (!form.name.trim()) e.name = t('required');
    if (!form.category) e.category = t('required');
    if (!parsedQty || parsedQty < 1) {
      e.totalQuantity = t('required');
    } else if (editAsset) {
      const outNow = getCheckedOutQty(editAsset.id, checkouts);
      if (parsedQty < outNow) {
        e.totalQuantity = `${t('qtyBelowCheckedOut')} (${outNow})`;
      }
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const cleaned = {
      name: form.name.trim().slice(0, FIELD_LIMITS.assetName),
      category: form.category,
      location: form.location.trim().slice(0, FIELD_LIMITS.location),
      description: form.description.trim().slice(0, FIELD_LIMITS.description),
      totalQuantity: Math.max(1, parseInt(form.totalQuantity, 10) || 1),
      ...(form.photo ? { photo: form.photo } : {}),
    };

    if (editAsset) {
      const updated = { ...editAsset, ...cleaned };
      if (!form.photo) delete updated.photo;
      setAssets((p) => p.map((a) => (a.id === editAsset.id ? updated : a)));
      setSelectedAsset(updated);
      if (editAsset.name !== cleaned.name) {
        setCheckouts((p) => p.map((c) => (c.assetId === editAsset.id ? { ...c, assetName: cleaned.name } : c)));
      }
      onLogActivity?.('asset_updated', cleaned.name, `${cleaned.location || '—'} · ×${cleaned.totalQuantity}`);
      showToast(t('assetUpdated'));
    } else {
      const created = { id: genId(), ...cleaned, workshopId: activeWorkshopId, createdAt: new Date().toISOString() };
      setAssets((p) => [...p, created]);
      onLogActivity?.('asset_added', cleaned.name, `${cleaned.location || '—'} · ×${cleaned.totalQuantity}`);
      showToast(t('assetAdded'));
    }
    setShowForm(false);
  };

  const requestDeleteAsset = (id) => {
    if (getCheckedOutQty(id, checkouts) > 0) {
      showToast(t('assetHasActiveCheckouts'), 'error');
      return;
    }
    setConfirmDel(id);
  };

  const handleDelete = (id) => {
    if (getCheckedOutQty(id, checkouts) > 0) {
      showToast(t('assetHasActiveCheckouts'), 'error');
      setConfirmDel(null);
      return;
    }
    const target = normalizedAssets.find((a) => a.id === id);
    if (target) onMoveToTrash?.(target);
    setAssets((p) => p.filter((a) => a.id !== id));
    showToast(t('assetDeleted'));
    setConfirmDel(null);
    setSelectedAsset(null);
  };

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      setForm((p) => ({ ...p, photo: dataUrl }));
    } catch {
      showToast(t('photoError'), 'error');
    }
  };

  const saveCat = () => {
    if (!catFormData.name.trim()) return;
    const trimmed = catFormData.name.trim().slice(0, FIELD_LIMITS.categoryName);
    if (catForm?.id) {
      setCategories((p) => p.map((c) => (c.id === catForm.id ? { ...c, name: trimmed, color: catFormData.color } : c)));
      onLogActivity?.('category_updated', trimmed);
      showToast(t('categoryUpdated'));
    } else {
      setCategories((p) => [...p, { id: genId(), name: trimmed, color: catFormData.color, workshopId: activeWorkshopId }]);
      onLogActivity?.('category_added', trimmed);
      showToast(t('categoryAdded'));
    }
    setCatForm(null);
  };

  const requestDeleteCat = (catId) => {
    const inUseCount = normalizedAssets.filter((a) => a.category === catId).length;
    if (inUseCount > 0) {
      showToast(`${t('categoryInUse')} (${inUseCount})`, 'error');
      return;
    }
    setConfirmDelCat(catId);
  };

  const confirmDeleteCat = (catId) => {
    const catObj = categories.find((c) => c.id === catId);
    setCategories((p) => p.filter((c) => c.id !== catId));
    if (selectedCat === catId) setSelectedCat('all');
    onLogActivity?.('category_deleted', catObj?.name || catId);
    showToast(t('categoryDeleted'));
    setConfirmDelCat(null);
  };

  const handleSeedDefaultCategories = () => {
    if (!activeWorkshopId) return;
    const created = getSeedCategories(lang).map((c) => ({
      id: genId(),
      name: c.name,
      color: c.color,
      workshopId: activeWorkshopId,
    }));
    setCategories((p) => [...p, ...created]);
    if (created[0]) {
      setForm((p) => ({ ...p, category: created[0].id }));
    }
    onLogActivity?.('category_added', `${created.length} default categories`);
    showToast(t('categoriesSeededToast'));
  };

  const renderAssetFormModal = () => (
    <Modal open={showForm} onClose={() => setShowForm(false)} title={editAsset ? t('editAsset') : t('addAsset')}>
      <div className="space-y-4">
        <Input
          label={t('assetName')}
          value={form.name}
          maxLength={FIELD_LIMITS.assetName}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          error={errors.name}
          autoFocus
        />
        <div className="space-y-1.5">
          <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('category')}</label>
          <select
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            {categories.length === 0 && <option value="">—</option>}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {categories.length === 0 && canWrite && (
            <button
              type="button"
              onClick={handleSeedDefaultCategories}
              className="text-xs font-bold text-teal-500 hover:underline pt-0.5 inline-flex items-center gap-1"
            >
              <Plus size={13} />
              {t('seedDefaultCategoriesBtn')}
            </button>
          )}
          {errors.category && <p className="text-xs text-rose-500 font-medium">{errors.category}</p>}
        </div>

        {/* Dedicated Physical Location Field with Autocomplete Datalist */}
        <div>
          <Input
            label={t('locationLabel')}
            list={locDatalistId}
            placeholder={t('locationPlaceholder')}
            maxLength={FIELD_LIMITS.location}
            value={form.location}
            onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
          />
          <datalist id={locDatalistId}>
            {uniqueLocations.map((loc) => (
              <option key={loc} value={loc} />
            ))}
          </datalist>
        </div>

        {/* Separate Technical Description Field */}
        <Input
          label={t('description')}
          placeholder={t('descriptionHint')}
          maxLength={FIELD_LIMITS.description}
          value={form.description}
          onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
        />

        <Input
          label={t('quantity')}
          type="number"
          inputMode="numeric"
          min="1"
          value={form.totalQuantity}
          onChange={(e) => {
            const raw = e.target.value;
            setForm((p) => ({
              ...p,
              totalQuantity: raw === '' ? '' : Math.max(0, parseInt(raw, 10) || 0),
            }));
          }}
          onBlur={() =>
            setForm((p) => ({
              ...p,
              totalQuantity: Math.max(1, parseInt(p.totalQuantity, 10) || 1),
            }))
          }
          error={errors.totalQuantity}
        />

        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('photo')}</label>
          {form.photo ? (
            <div className="relative inline-block">
              <img src={form.photo} alt="" className="w-24 h-24 rounded-xl object-cover border border-themed" />
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, photo: null }))}
                aria-label={t('removePhoto')}
                className="absolute -top-2 -right-2 w-6 h-6 bg-rose-500 rounded-full flex items-center justify-center text-white shadow"
              >
                <XIcon size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-card-alt border border-dashed text-sm text-muted hover:text-heading hover:border-amber-500/45 transition-colors w-full"
            >
              <Camera size={18} />
              {t('addPhoto')}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        </div>

        <div className="flex gap-3 pt-2">
          <Btn variant="secondary" className="flex-1" onClick={() => setShowForm(false)}>
            {t('cancel')}
          </Btn>
          <Btn className="flex-1" onClick={handleSave}>
            {t('save')}
          </Btn>
        </div>
      </div>
    </Modal>
  );

  // Detail View
  const liveSelectedAsset = selectedAsset ? normalizedAssets.find((x) => x.id === selectedAsset.id) : null;
  if (liveSelectedAsset) {
    const a = liveSelectedAsset;
    const cat = categoryById.get(a.category);
    const catColor = cat?.color || '#f59e0b';
    const assetCheckouts = checkouts.filter((c) => c.assetId === a.id);
    const assetActive = assetCheckouts.filter((c) => !c.returnedDate);
    const assetHistory = assetCheckouts.filter((c) => c.returnedDate);
    const avail = getAvailableQty(a, checkouts);
    const outCount = a.totalQuantity - avail;

    return (
      <div className="space-y-4 max-w-2xl">
        <button
          type="button"
          onClick={() => setSelectedAsset(null)}
          className="inline-flex items-center gap-1 text-amber-500 text-sm font-bold hover:underline"
        >
          <ChevronLeft size={18} />
          {t('back')}
        </button>

        <div
          className="bg-card rounded-3xl p-5 sm:p-6 border space-y-5 relative overflow-hidden"
          style={{ borderTop: `4px solid ${catColor}` }}
        >
          {a.photo && (
            <img src={a.photo} alt={a.name} className="w-full h-56 object-cover rounded-2xl border border-themed" />
          )}

          <div className="flex items-start gap-4">
            {!a.photo && (
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 border"
                style={{ backgroundColor: catColor + '18', borderColor: catColor + '3d' }}
              >
                <CategoryIllustration category={cat} size={52} />
              </div>
            )}

            <div className="flex-1 min-w-0 space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-heading leading-tight">{a.name}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {cat && <Badge color={cat.color}>{cat.name}</Badge>}
                {a.location && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-500/12 border border-teal-500/30 text-teal-500">
                    <MapPin size={12} className="shrink-0" />
                    {a.location}
                  </span>
                )}
              </div>
            </div>

            {canWrite && (
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(a)}
                  aria-label={t('editAsset')}
                  className="p-2 rounded-xl bg-btn-sec hover:text-heading transition-colors"
                >
                  <Edit2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => requestDeleteAsset(a.id)}
                  aria-label={t('delete')}
                  className="p-2 rounded-xl bg-btn-sec text-rose-500 hover:bg-rose-500/15 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            )}
          </div>

          {a.description && (
            <p className="text-sm text-body bg-surface-tinted rounded-2xl p-3.5 border">{a.description}</p>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-surface-tinted rounded-2xl p-3 border text-center">
              <p className="text-[11px] uppercase tracking-wider text-muted font-bold">{t('totalLabel')}</p>
              <p className="text-xl font-extrabold font-mono-tech text-sky-400 mt-0.5">{a.totalQuantity}</p>
            </div>
            <div className="bg-surface-tinted rounded-2xl p-3 border text-center">
              <p className="text-[11px] uppercase tracking-wider text-muted font-bold">{t('available')}</p>
              <p className="text-xl font-extrabold font-mono-tech text-emerald-500 mt-0.5">{avail}</p>
            </div>
            <div className="bg-surface-tinted rounded-2xl p-3 border text-center">
              <p className="text-[11px] uppercase tracking-wider text-muted font-bold">{t('checkedOut')}</p>
              <p className="text-xl font-extrabold font-mono-tech text-amber-500 mt-0.5">{outCount}</p>
            </div>
          </div>

          {canCheckout && avail > 0 && onQuickCheckout && (
            <Btn className="w-full !py-3" onClick={() => onQuickCheckout(a)}>
              <ClipboardList size={16} />
              {t('quickCheckout')}
            </Btn>
          )}
        </div>

        {assetActive.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-extrabold text-muted uppercase tracking-wider">{t('currentCheckouts')}</h3>
            <div className="space-y-2">
              {assetActive.map((c) => {
                const dl = daysDiff(c.dueDate, today());
                return (
                  <div key={c.id} className="bg-card-alt rounded-2xl p-3.5 border">
                    <p className="text-sm font-bold text-heading">
                      {c.memberName} · <span className="text-muted font-normal">{c.teamName}</span>
                    </p>
                    <p className="text-xs text-muted mt-1">
                      {t('qtyShort')}: <span className="font-mono-tech font-semibold">{c.quantity}</span> ·{' '}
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

        {assetHistory.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-extrabold text-muted uppercase tracking-wider">{t('history')}</h3>
            <div className="space-y-2">
              {assetHistory.map((c) => (
                <div key={c.id} className="bg-card-alt rounded-2xl p-3.5 border">
                  <p className="text-sm text-heading font-semibold">
                    {c.memberName} · <span className="text-muted font-normal">{c.teamName}</span>
                  </p>
                  <p className="text-xs text-muted mt-1">
                    {t('qtyShort')}: <span className="font-mono-tech">{c.quantity}</span> · {fmtDate(c.checkoutDate, lang)} →{' '}
                    {fmtDate(c.returnedDate, lang)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {renderAssetFormModal()}
        <ConfirmDialog
          open={!!confirmDel}
          onClose={() => setConfirmDel(null)}
          onConfirm={() => handleDelete(confirmDel)}
          message={t('confirmDelete')}
          t={t}
        />
      </div>
    );
  }

  const hasActiveFilter =
    search.trim() !== '' || selectedCat !== 'all' || selectedLoc !== 'all' || sortBy === 'avail';

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-extrabold text-heading tracking-tight">{t('assets')}</h1>
          <span className="text-xs font-bold font-mono-tech text-amber-500 px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/30">
            {filtered.length === normalizedAssets.length
              ? `${normalizedAssets.length}`
              : `${filtered.length} / ${normalizedAssets.length}`}{' '}
            {t('itemsShown')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {canRestoreTrash && (
            <button
              type="button"
              onClick={() => setShowTrashModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-card border text-xs font-bold text-body hover:text-heading transition-colors"
              title={t('trashTitle')}
            >
              <RotateCcw size={14} className="text-amber-500" />
              <span className="hidden sm:inline">{t('openTrashBtn')}</span>
              {trash.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono-tech font-bold bg-amber-500/18 text-amber-500">
                  {trash.length}
                </span>
              )}
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowCatMgmt(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-card border text-xs font-bold text-body hover:text-heading transition-colors"
            >
              <Tag size={14} className="text-teal-500" />
              {t('categoryMgmt')}
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={openAdd}
              className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl btn-workshop-primary text-xs font-bold transition-all"
            >
              <Plus size={15} />
              {t('addAsset')}
            </button>
          )}
        </div>
      </div>

      {/* Search, Location Filter & Sort Bar */}
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-teal-500 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-input border text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('clearFilters')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted hover:text-heading"
            >
              <XIcon size={15} />
            </button>
          )}
        </div>

        <div className="flex gap-2">
          {uniqueLocations.length > 0 && (
            <div className="relative flex-1 md:w-52 shrink-0">
              <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-500 pointer-events-none" />
              <select
                value={selectedLoc}
                onChange={(e) => setSelectedLoc(e.target.value)}
                aria-label={t('locationLabel')}
                className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-input border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="all">
                  {t('allLocations')} ({uniqueLocations.length})
                </option>
                {uniqueLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc} ({locationCounts[loc] || 0})
                  </option>
                ))}
                {locationCounts.__none__ > 0 && (
                  <option value="__none__">
                    {t('noLocation')} ({locationCounts.__none__})
                  </option>
                )}
              </select>
            </div>
          )}

          <div className="relative w-36 sm:w-44 shrink-0">
            <SlidersHorizontal size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-500 pointer-events-none" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-input border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="name">{t('sortByName')}</option>
              <option value="qty">{t('sortByQty')}</option>
              <option value="avail">{t('sortByAvail')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Illustrated Category Filter Pills */}
      {categories.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
              selectedCat === 'all'
                ? 'btn-workshop-primary border-transparent'
                : 'bg-card text-muted hover:text-heading'
            }`}
          >
            {t('all')} <span className="font-mono-tech">({normalizedAssets.length})</span>
          </button>
          {categories.map((cat) => {
            const count = categoryCounts[cat.id] || 0;
            const active = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(active ? 'all' : cat.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 pl-2 pr-3 py-1 rounded-full text-xs font-bold border transition-all ${
                  active ? 'shadow-sm scale-[1.02]' : 'bg-card text-muted hover:text-heading'
                }`}
                style={
                  active
                    ? { backgroundColor: cat.color + '24', borderColor: cat.color, color: cat.color }
                    : undefined
                }
              >
                <CategoryIllustration category={cat} size={20} />
                <span>{cat.name}</span>
                <span className="font-mono-tech opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Asset Cards Grid */}
      {normalizedAssets.length === 0 ? (
        <EmptyState
          message={t('noAssets')}
          action={
            canWrite && (
              <Btn onClick={openAdd}>
                <Plus size={16} />
                {t('addAsset')}
              </Btn>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          message={t('noMatchingAssets')}
          action={
            hasActiveFilter && (
              <Btn
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setSelectedCat('all');
                  setSelectedLoc('all');
                  setSortBy('name');
                }}
              >
                {t('clearFilters')}
              </Btn>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.slice(0, visibleCount).map((a, idx) => {
              const cat = categoryById.get(a.category);
              const out = checkedOutByAssetId.get(a.id) || 0;
              const avail = Math.max(0, (a.totalQuantity || 0) - out);

              return (
                <AssetListCard
                  key={a.id}
                  asset={a}
                  cat={cat}
                  avail={avail}
                  availableLabel={t('availableQty')}
                  checkedOutLabel={t('checkedOutQty')}
                  onSelect={handleSelectAsset}
                  deferred={idx >= 10}
                />
              );
            })}
          </div>
          {visibleCount < filtered.length && (
            <div ref={loadMoreRef} className="py-3 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filtered.length))}
                className="px-4 py-2 rounded-xl bg-card border text-xs font-bold text-muted hover:text-heading transition-colors"
              >
                {visibleCount} / {filtered.length} {t('itemsShown')}
              </button>
            </div>
          )}
        </>
      )}

      {canWrite && (
        <button
          type="button"
          onClick={openAdd}
          aria-label={t('addAsset')}
          className="sm:hidden fixed bottom-20 right-4 w-14 h-14 btn-workshop-primary rounded-2xl flex items-center justify-center text-white z-30"
        >
          <Plus size={24} />
        </button>
      )}

      {renderAssetFormModal()}

      {/* Category Management Modal */}
      <Modal
        open={showCatMgmt}
        onClose={() => {
          setShowCatMgmt(false);
          setCatForm(null);
        }}
        title={t('categoryMgmt')}
      >
        <div className="space-y-3">
          <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1">
            {categories.map((c) => {
              const usedBy = categoryCounts[c.id] || 0;
              return (
                <div key={c.id} className="flex items-center gap-3 bg-card-alt rounded-xl p-2.5 border">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: c.color + '18' }}
                  >
                    <CategoryIllustration category={c} size={26} />
                  </div>
                  <span className="flex-1 text-sm text-heading font-semibold truncate">{c.name}</span>
                  <span className="text-xs font-mono-tech text-faint">{usedBy}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCatForm(c);
                      setCatFormData({ name: c.name, color: c.color });
                    }}
                    className="p-1.5 rounded-lg text-muted hover:text-heading"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => requestDeleteCat(c.id)}
                    className="p-1.5 rounded-lg text-muted hover:text-rose-500"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>

          {catForm !== null ? (
            <div className="space-y-3 pt-3 border-t border-themed">
              <Input
                label={t('categoryName')}
                value={catFormData.name}
                maxLength={FIELD_LIMITS.categoryName}
                onChange={(e) => setCatFormData((p) => ({ ...p, name: e.target.value }))}
                onKeyDown={(e) => e.key === 'Enter' && saveCat()}
                autoFocus
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('color')}</label>
                <div className="flex gap-2 flex-wrap">
                  {TEAM_COLORS.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setCatFormData((p) => ({ ...p, color: clr }))}
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${
                        catFormData.color === clr ? 'border-amber-400 scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: clr }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex gap-2.5">
                <Btn variant="secondary" className="flex-1" onClick={() => setCatForm(null)}>
                  {t('cancel')}
                </Btn>
                <Btn className="flex-1" onClick={saveCat}>
                  {t('save')}
                </Btn>
              </div>
            </div>
          ) : (
            <Btn
              variant="secondary"
              className="w-full"
              onClick={() => {
                setCatForm({});
                setCatFormData({ name: '', color: '#3b82f6' });
              }}
            >
              <Plus size={16} />
              {t('addCategory')}
            </Btn>
          )}
        </div>
      </Modal>

      {/* Trash Modal accessible to both Team Leaders and Admins */}
      <Modal open={showTrashModal} onClose={() => setShowTrashModal(false)} title={t('trashTitle')}>
        <div className="space-y-3">
          {trash.length === 0 ? (
            <p className="text-xs text-faint py-4 text-center">{t('trashEmpty')}</p>
          ) : (
            <>
              {onEmptyTrash && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="text-xs font-bold text-rose-500 hover:underline"
                  >
                    {t('emptyTrashBtn')}
                  </button>
                </div>
              )}
              <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
                {trash.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 bg-card-alt rounded-xl p-3 border">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-heading truncate">{item.name}</p>
                      <p className="text-[11px] text-faint truncate">
                        {item.location ? `${item.location} · ` : ''}
                        {fmtDate(item.deletedAt, lang)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreTrashItem?.(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 text-xs font-bold shrink-0"
                    >
                      {t('restoreBtn')}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <ConfirmDialog
          open={confirmEmptyTrash}
          onClose={() => setConfirmEmptyTrash(false)}
          onConfirm={() => {
            onEmptyTrash?.();
            setConfirmEmptyTrash(false);
          }}
          message={t('confirmEmptyTrash')}
          t={t}
        />
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={() => handleDelete(confirmDel)}
        message={t('confirmDelete')}
        t={t}
      />
      <ConfirmDialog
        open={!!confirmDelCat}
        onClose={() => setConfirmDelCat(null)}
        onConfirm={() => confirmDeleteCat(confirmDelCat)}
        message={t('confirmDelete')}
        t={t}
      />
    </div>
  );
};

export default AssetsScreen;
