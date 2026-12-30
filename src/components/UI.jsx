import React, { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle, AlertCircle, Info, X, AlertTriangle, Eye, EyeOff } from 'lucide-react';

const CRATE_ART = `${import.meta.env.BASE_URL}illustrations/tool-crate.webp`;

export const Toast = ({ toast, onClose }) => {
  const popRef = useRef(null);

  useEffect(() => {
    const el = popRef.current;
    if (!toast || !el) return;
    try {
      if (!el.hasAttribute('popover')) {
        el.setAttribute('popover', 'manual');
      }
      if (typeof el.showPopover === 'function') {
        if (el.matches(':popover-open')) {
          el.hidePopover();
        }
        el.showPopover();
      }
    } catch {
      // Fallback to fixed z-index positioning if Popover API isn't supported
    }
  }, [toast]);

  if (!toast) return null;
  const message = typeof toast === 'string' ? toast : toast.message;
  const type = typeof toast === 'string' ? 'success' : toast.type || 'success';

  const styles = {
    success: 'bg-emerald-600/95 border-emerald-400/35 text-white shadow-emerald-950/40',
    error: 'bg-rose-600/95 border-rose-400/35 text-white shadow-rose-950/40',
    info: 'bg-amber-600/95 border-amber-400/35 text-white shadow-amber-950/40',
  };
  const Icon = type === 'error' ? AlertCircle : type === 'info' ? Info : CheckCircle;

  return (
    <div
      ref={popRef}
      {...{ popover: 'manual' }}
      role="status"
      aria-live="polite"
      className="toast-popover"
    >
      <div
        className={`backdrop-blur-md border px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 min-w-[280px] max-w-[92vw] ${styles[type] || styles.success}`}
        style={{ animation: 'slideDown 0.22s ease' }}
      >
        <Icon size={18} className="shrink-0" />
        <span className="flex-1 text-sm font-semibold">{message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notification"
          className="p-1 rounded-lg hover:bg-white/15 transition-colors"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
};

// Native top-layer <dialog> modal with closedby="any" + Safari backdrop light-dismiss fallback
export const Modal = ({ open, onClose, title, size = 'md', children }) => {
  const dialogRef = useRef(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      onCloseRef.current?.();
    };
    dialog.addEventListener('close', handleNativeClose);

    let cleanupFallback = null;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const handleBackdropClick = (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      };
      dialog.addEventListener('click', handleBackdropClick);
      cleanupFallback = () => dialog.removeEventListener('click', handleBackdropClick);
    }

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      cleanupFallback?.();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [open]);

  if (!open) return null;

  const requestClose = () => {
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    } else {
      onCloseRef.current?.();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...{ closedby: 'any' }}
      aria-labelledby={titleId}
      className={`app-dialog sheet-mobile rounded-2xl w-full ${size === 'lg' ? 'max-w-2xl' : 'max-w-md'} shadow-2xl overflow-hidden`}
      style={{ animation: 'slideUp 0.22s ease' }}
    >
      <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-teal-400 to-indigo-500" />
      <div className="flex items-center justify-between px-5 py-4 border-b border-modal-themed sticky top-0 bg-card-solid z-10">
        <h1 id={titleId} className="text-base font-extrabold text-heading tracking-tight">
          {title}
        </h1>
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close"
          className="p-1.5 rounded-xl bg-hover text-muted hover:text-heading transition-colors"
        >
          <X size={18} />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
};

export const ConfirmDialog = ({ open, onClose, onConfirm, message, t }) => {
  const dialogRef = useRef(null);
  const msgId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const handleNativeClose = () => {
      dialog.returnValue = '';
      onCloseRef.current?.();
    };
    dialog.addEventListener('close', handleNativeClose);

    let cleanupFallback = null;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const handleBackdropClick = (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) dialog.close();
      };
      dialog.addEventListener('click', handleBackdropClick);
      cleanupFallback = () => dialog.removeEventListener('click', handleBackdropClick);
    }

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      cleanupFallback?.();
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [open]);

  if (!open) return null;

  const requestClose = () => {
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    } else {
      onCloseRef.current?.();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...{ closedby: 'any' }}
      aria-labelledby={msgId}
      className="app-dialog rounded-2xl w-[92vw] max-w-sm shadow-2xl overflow-hidden"
      style={{ animation: 'slideUp 0.2s ease' }}
    >
      <div className="h-1 w-full bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500" />
      <div className="p-6">
        <div className="flex items-start gap-3.5 mb-6">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="text-amber-500" size={20} />
          </div>
          <h1 id={msgId} className="text-sm font-medium text-body leading-relaxed pt-1">
            {message}
          </h1>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            autoFocus
            onClick={requestClose}
            className="flex-1 py-2.5 rounded-xl bg-btn-sec text-sm font-semibold transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-500 transition-colors shadow-lg shadow-rose-600/25"
          >
            {t('confirm')}
          </button>
        </div>
      </div>
    </dialog>
  );
};

export const Badge = ({ children, color = '#64748b', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight ${className}`}
    style={{ backgroundColor: color + '20', color, border: `1px solid ${color}3d` }}
  >
    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
    {children}
  </span>
);

export const Input = ({ label, error, hint, className = '', ...props }) => (
  <div className="space-y-1.5">
    {label && <label className="block text-xs font-bold uppercase tracking-wider text-muted">{label}</label>}
    <input
      {...props}
      className={`w-full px-3.5 py-2.5 rounded-xl bg-input text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 transition-all ${
        error ? 'border-rose-500 ring-1 ring-rose-500/40' : ''
      } border ${className}`}
    />
    {hint && !error && <p className="text-xs text-faint">{hint}</p>}
    {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
  </div>
);

export const PasswordField = ({
  label,
  value,
  onChange,
  placeholder,
  error,
  statusText,
  statusOk,
  showToggleLabel = 'Show password',
  hideToggleLabel = 'Hide password',
  className = '',
  ...props
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      {(label || statusText) && (
        <div className="flex items-center justify-between gap-2">
          {label && <label className="block text-xs font-bold uppercase tracking-wider text-muted">{label}</label>}
          {statusText && (
            <span
              className={`text-[11px] font-bold ${
                statusOk ? 'text-emerald-500' : 'text-amber-500'
              }`}
            >
              {statusText}
            </span>
          )}
        </div>
      )}
      <div className="relative">
        <input
          {...props}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={`w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-input text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/70 transition-all ${
            error ? 'border-rose-500 ring-1 ring-rose-500/40' : ''
          } border ${className}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? hideToggleLabel : showToggleLabel}
          title={visible ? hideToggleLabel : showToggleLabel}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted hover:text-heading transition-colors"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <p className="text-xs text-rose-500 font-medium">{error}</p>}
    </div>
  );
};

export const Btn = ({ children, variant = 'primary', className = '', type = 'button', ...props }) => {
  const base =
    'px-4 py-2.5 rounded-xl font-bold text-sm transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99]';
  const variants = {
    primary: 'btn-workshop-primary',
    teal: 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white hover:brightness-105 shadow-md shadow-teal-600/25',
    secondary: 'bg-btn-sec font-semibold',
    danger: 'bg-rose-600 text-white hover:bg-rose-500 shadow-md shadow-rose-600/20',
    ghost: 'text-muted hover:text-heading bg-hover font-semibold',
  };
  return (
    <button type={type} className={`${base} ${variants[variant] || variants.primary} ${className}`} {...props}>
      {children}
    </button>
  );
};

export const EmptyState = ({ message, action }) => (
  <div className="flex flex-col items-center justify-center py-10 px-4 text-center bg-card-alt rounded-3xl border border-dashed border-themed">
    <div className="w-24 h-24 rounded-2xl overflow-hidden mb-3.5 border border-themed shadow-md bg-[#131c2e]">
      <img src={CRATE_ART} alt="" className="w-full h-full object-cover" loading="lazy" />
    </div>
    <p className="text-sm font-medium text-muted max-w-xs">{message}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
