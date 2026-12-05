import React from 'react';
import {useModalA11y} from '../hooks/useModalA11y';

interface PWAInstallModalProps {
  open: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  swReady: boolean;
  isPwaSupported: boolean;
  onInstall: () => Promise<void>;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  open,
  isInstallable,
  isInstalled,
  isIOS,
  isAndroid,
  swReady,
  isPwaSupported,
  onInstall,
  onClose,
}) => {
  const sheetRef = useModalA11y(open, onClose);
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        className="modal-sheet"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
      >
        <div className="modal-head">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-[18px] font-black text-emerald-400 shadow-sm"
              aria-hidden="true"
            >
              ₹
            </div>
            <div>
              <h3 className="modal-title">
                {!isPwaSupported
                  ? 'Standalone Offline HTML'
                  : isInstallable
                    ? 'Install App'
                    : 'Install steps (manual)'}
              </h3>
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                {!isPwaSupported
                  ? 'Opened as a local HTML file — no PWA manifest or service worker needed'
                  : 'Add to Home Screen on Android, iOS, or Desktop'}
              </div>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            &times;
          </button>
        </div>

        {isInstalled ? (
          <div className="pwa-status-card">
            <strong className="text-[var(--earning)]">Installed App Mode Active ✓</strong>
            <span>
              Daily Expense Record is running in standalone app mode on your device.
            </span>
          </div>
        ) : !isPwaSupported ? (
          <>
            <div className="pwa-status-card">
              <strong className="text-[var(--text-primary)]">
                Local File Mode (Not a Hosted PWA)
              </strong>
              <span className="leading-relaxed">
                You are viewing the self-contained single-file HTML build from local storage (
                <code>file://</code>). Browsers do not run a Web App Manifest or Service Worker for
                local HTML files, so home-screen PWA installation is not available here.
              </span>
              <span className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                <strong>Offline access already works:</strong> simply bookmark this file or keep it
                saved on your phone/computer and open it anytime in your browser — no internet
                connection required.
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span>Offline Mode</span>
              <span className="text-[var(--text-muted)]">Local Standalone HTML (No SW)</span>
            </div>
          </>
        ) : (
          <>
            {/* Android / Chrome / Desktop 1-Tap Native Install (only when browser fires beforeinstallprompt) */}
            {isInstallable && (
              <div className="pwa-status-card">
                <strong className="text-[var(--text-primary)]">
                  1-Tap Browser Install ({isAndroid ? 'Android' : 'Desktop'})
                </strong>
                <span>
                  {swReady
                    ? 'Install directly onto your home screen with manifest.json and registered service worker offline caching.'
                    : 'Install directly onto your home screen via your browser.'}
                </span>
                <button
                  type="button"
                  className="action-btn-full btn-indigo mt-1"
                  onClick={onInstall}
                >
                  <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.3" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
                    />
                  </svg>
                  <span>Install App Now</span>
                </button>
              </div>
            )}

            {/* iOS Safari Manual Steps */}
            <div className="pwa-status-card">
              <div className="flex items-center justify-between">
                <strong className="text-[var(--text-primary)]">
                  Install steps (manual) — iPhone / iPad (Safari)
                </strong>
                {isIOS && <span className="badge-pill smart">Your Device</span>}
              </div>
              <ol className="m-0 flex flex-col gap-2 pl-4 text-[12px] text-[var(--text-secondary)]">
                <li>
                  Open this page in <strong>Safari</strong> on your iPhone or iPad.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  <span>Tap the</span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--accent)]">
                    <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0-12l-4 4m4-4l4 4M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" />
                    </svg>
                    Share
                  </span>
                  <span>button in the Safari toolbar.</span>
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                  <strong>Add</strong>.
                </li>
              </ol>
            </div>

            {/* Android Chrome Manual Steps */}
            {!isInstallable && (
              <div className="pwa-status-card">
                <div className="flex items-center justify-between">
                  <strong className="text-[var(--text-primary)]">
                    Install steps (manual) — Android (Chrome / Edge)
                  </strong>
                  {isAndroid && <span className="badge-pill smart">Your Device</span>}
                </div>
                <ol className="m-0 flex flex-col gap-1.5 pl-4 text-[12px] text-[var(--text-secondary)]">
                  <li>
                    Open this page in <strong>Chrome</strong> or <strong>Edge</strong>.
                  </li>
                  <li>
                    Tap the <strong>⋮ Menu</strong> button at the top-right of the browser.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>, then
                    confirm.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-subtle)] px-3 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
              <span>Service Worker &amp; Manifest</span>
              <span
                className={
                  swReady
                    ? 'font-extrabold text-[var(--earning)]'
                    : 'text-[var(--text-muted)]'
                }
              >
                {swReady ? 'Registered & Ready ✓' : 'Not registered (reload over HTTPS)'}
              </span>
            </div>
          </>
        )}

        <button type="button" className="action-btn-full btn-subtle" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
};
