import {isOfflineStandaloneRuntime, triggerDownload} from './storage';

export const FRESH_HTML_FILENAME = 'daily_expense_record.html';
export const ANDROID_PROJECT_ZIP_FILENAME = 'daily_expense_record_android_project.zip';
export const GITHUB_PAGES_ZIP_FILENAME = 'daily_expense_record_github_pages.zip';
const STANDALONE_MARKER = 'name="der-standalone-build"';

export interface ServerDownloadCapabilities {
  standaloneHtml: boolean;
  androidProjectZip: boolean;
  githubPagesZip: boolean;
}

function stripHostHelperScripts(html: string): string {
  return html.replace(
    /<script\b[^>]*\bsrc=["'][^"']*\/_aistudio-iframe\.js[^"']*["'][^>]*>\s*<\/script>/gi,
    ''
  );
}

function isValidStandaloneHtml(html: string): boolean {
  if (!html || html.length < 50000) return false;
  const lower = html.toLowerCase();
  return (
    lower.includes('<!doctype html') &&
    html.includes(STANDALONE_MARKER) &&
    html.includes('id="root"') &&
    lower.includes('</script>') &&
    lower.includes('</html>')
  );
}

/**
 * Checks whether the current HTTP(S) origin provides our server-backed download endpoints
 * (standalone HTML and Android APK project ZIP). Returns false on file://, offline, or
 * static/SPA hosts where /api/* falls back to index.html or 404.
 */
export async function checkServerDownloadCapabilities(): Promise<ServerDownloadCapabilities> {
  if (isOfflineStandaloneRuntime()) {
    return {standaloneHtml: false, androidProjectZip: false, githubPagesZip: false};
  }

  try {
    const resp = await fetch(`/api/capabilities?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {Accept: 'application/json'},
    });
    if (!resp.ok) {
      return {standaloneHtml: false, androidProjectZip: false, githubPagesZip: false};
    }
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {standaloneHtml: false, androidProjectZip: false, githubPagesZip: false};
    }
    const data = (await resp.json()) as {
      app?: unknown;
      standaloneHtml?: unknown;
      androidProjectZip?: unknown;
      githubPagesZip?: unknown;
    };
    if (!data || data.app !== 'daily-expense-record') {
      return {standaloneHtml: false, androidProjectZip: false, githubPagesZip: false};
    }
    return {
      standaloneHtml: data.standaloneHtml === true,
      androidProjectZip: data.androidProjectZip === true,
      githubPagesZip: data.githubPagesZip === true,
    };
  } catch {
    return {standaloneHtml: false, androidProjectZip: false, githubPagesZip: false};
  }
}

/**
 * Reconstructs a clean, fresh copy of the standalone offline HTML when running
 * directly from a local file:// standalone build or the offline Android APK
 * WebView (which splits assets into index.html + app.css + app.js).
 */
async function buildCleanStandaloneCopyFromDocument(): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  const headClone = document.head.cloneNode(true) as HTMLHeadElement;
  // Strip transient runtime scripts and strict asset-only CSP when producing a single-file copy
  headClone.querySelectorAll('script').forEach((el) => el.remove());
  headClone
    .querySelectorAll('meta[http-equiv="Content-Security-Policy"]')
    .forEach((el) => el.remove());

  if (!headClone.querySelector('meta[name="der-standalone-build"]')) {
    const marker = document.createElement('meta');
    marker.setAttribute('name', 'der-standalone-build');
    marker.setAttribute('content', 'daily-expense-record-v2');
    headClone.appendChild(marker);
  }

  // Path 1: Inline single-file standalone bundle
  const inlineScripts = Array.from(document.querySelectorAll<HTMLScriptElement>('body script')).filter(
    (s) => !s.src && (s.textContent || '').length > 10000
  );
  if (inlineScripts.length > 0) {
    const scriptsHtml = inlineScripts
      .map((s) => `<script>${(s.textContent || '').replace(/<\/script/gi, '<\\/script')}</script>`)
      .join('\n    ');

    return `<!doctype html>
<html lang="en">
  <head>
${headClone.innerHTML}
  </head>
  <body>
    <div id="root"></div>
    ${scriptsHtml}
  </body>
</html>
`;
  }

  // Path 2: Split offline Android WebView bundle (./app.css + ./app.js served by WebViewAssetLoader)
  const appScriptEl = document.querySelector<HTMLScriptElement>('script[src="./app.js"]');
  const appStyleEl = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href="./app.css"]');
  if (appScriptEl && appStyleEl) {
    try {
      const [cssResp, jsResp] = await Promise.all([
        fetch('./app.css', {cache: 'no-store'}),
        fetch('./app.js', {cache: 'no-store'}),
      ]);
      if (!cssResp.ok || !jsResp.ok) return null;
      const cssText = (await cssResp.text()).replace(/<\/style/gi, '<\\/style');
      const jsText = (await jsResp.text()).replace(/<\/script/gi, '<\\/script');
      if (jsText.length < 10000) return null;

      headClone
        .querySelectorAll('link[rel="stylesheet"][href="./app.css"]')
        .forEach((el) => el.remove());
      const styleNode = document.createElement('style');
      styleNode.textContent = cssText;
      headClone.appendChild(styleNode);

      return `<!doctype html>
<html lang="en">
  <head>
${headClone.innerHTML}
  </head>
  <body>
    <div id="root"></div>
    <script>${jsText}</script>
  </body>
</html>
`;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Retrieves the freshest clean standalone HTML app (zero personal data baked in).
 * Fetches cache-busted /api/download-html on HTTP/HTTPS and verifies the standalone
 * build marker before accepting it; falls back to cloning the local offline bundle.
 */
export async function getFreshHtmlContent(): Promise<{html: string; sizeKb: number}> {
  if (!isOfflineStandaloneRuntime()) {
    try {
      const resp = await fetch(`/api/download-html?t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (resp.ok) {
        const html = stripHostHelperScripts(await resp.text());
        if (isValidStandaloneHtml(html)) {
          const sizeKb = Math.round((new Blob([html]).size / 1024) * 10) / 10;
          return {html, sizeKb};
        }
      }
    } catch {
      // Fall through to local standalone reconstruction if offline
    }
  }

  const localCopy = await buildCleanStandaloneCopyFromDocument();
  if (localCopy && isValidStandaloneHtml(localCopy)) {
    const sizeKb = Math.round((new Blob([localCopy]).size / 1024) * 10) / 10;
    return {html: localCopy, sizeKb};
  }

  throw new Error(
    'Fresh standalone HTML download is unavailable on this host. Check your connection or open from the main server.'
  );
}

export async function downloadFreshHtmlFile(): Promise<{sizeKb: number}> {
  const {html, sizeKb} = await getFreshHtmlContent();
  triggerDownload(html, FRESH_HTML_FILENAME, 'text/html;charset=utf-8;');
  return {sizeKb};
}

export async function shareFreshHtmlFile(): Promise<{
  mode: 'shared' | 'downloaded' | 'cancelled';
  sizeKb: number;
}> {
  const {html, sizeKb} = await getFreshHtmlContent();

  // Prefer native Web Share API with file attachment (Android Chrome, iOS Safari, Edge, macOS Safari)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([html], FRESH_HTML_FILENAME, {type: 'text/html'});
      const shareData: ShareData = {
        files: [file],
        title: 'Daily Expense Record (Offline App)',
        text: 'Fresh standalone offline copy of Daily Expense Record (no personal data included). Open this HTML file in any browser!',
      };

      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({files: [file]}) : false;

      if (canShareFiles) {
        await navigator.share(shareData);
        return {mode: 'shared', sizeKb};
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return {mode: 'cancelled', sizeKb};
      }
      // Fall through to download fallback if file sharing is blocked (e.g. iframe or unsupported browser)
    }
  }

  // Fallback: download the fresh HTML file so the user can attach & send it directly
  triggerDownload(html, FRESH_HTML_FILENAME, 'text/html;charset=utf-8;');
  return {mode: 'downloaded', sizeKb};
}

async function downloadValidatedServerZip(
  endpoint: string,
  filename: string,
  label: string
): Promise<{sizeKb: number}> {
  if (isOfflineStandaloneRuntime()) {
    throw new Error(`${label} can only be downloaded from the hosted app server.`);
  }

  const resp = await fetch(`${endpoint}?t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!resp.ok) {
    throw new Error(`${label} is unavailable on this host.`);
  }
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(`${label} is unavailable on this host.`);
  }

  const buf = await resp.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const isZipMagic =
    bytes.length >= 1024 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;
  if (!isZipMagic) {
    throw new Error('Server did not return a valid ZIP archive.');
  }

  const blob = new Blob([bytes], {type: 'application/zip'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60_000);

  return {sizeKb: Math.round((bytes.length / 1024) * 10) / 10};
}

/**
 * Fetches and validates the Android APK project ZIP (checking HTTP status, non-HTML
 * content type, and PK\x03\x04 ZIP magic bytes) before triggering a browser download.
 */
export async function downloadAndroidProjectZip(): Promise<{sizeKb: number}> {
  return downloadValidatedServerZip(
    '/api/download-android-project',
    ANDROID_PROJECT_ZIP_FILENAME,
    'Android APK project ZIP'
  );
}

/**
 * Fetches and validates the GitHub Pages & PWABuilder site ZIP (relative paths,
 * .nojekyll, index.html, manifest.json, sw.js, and icons) before triggering download.
 */
export async function downloadGitHubPagesZip(): Promise<{sizeKb: number}> {
  return downloadValidatedServerZip(
    '/api/download-github-pages',
    GITHUB_PAGES_ZIP_FILENAME,
    'GitHub Pages site ZIP'
  );
}
