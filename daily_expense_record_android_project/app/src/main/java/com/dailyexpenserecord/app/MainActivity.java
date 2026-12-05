package com.dailyexpenserecord.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebBackForwardList;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

public class MainActivity extends AppCompatActivity {

    private static final String TRUSTED_ORIGIN = "https://appassets.androidplatform.net";
    private static final String TRUSTED_ORIGIN_PREFIX = TRUSTED_ORIGIN + "/assets/";
    private static final String APP_URL = TRUSTED_ORIGIN_PREFIX + "index.html";
    private static final int MAX_EXPORT_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
    private static final long STALE_TEMP_FILE_MAX_AGE_MS = 24L * 60L * 60L * 1000L; // 24 hours
    private static final String STATE_LAST_BACK_PRESS_MS = "state_last_back_press_ms";
    private static final String STATE_PENDING_SAVE_FILE = "state_pending_save_file";
    private static final String STATE_SAVE_DIALOG_IN_FLIGHT = "state_save_dialog_in_flight";
    private static final Pattern SAFE_TEMP_FILE_PATTERN =
            Pattern.compile("^pending_export_[a-f0-9-]+\\.tmp$");
    private static final Pattern WINDOWS_RESERVED_NAME =
            Pattern.compile("^(?i)(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\\..*)?$");

    private static final String BRIDGE_BOOTSTRAP_JS = "(function(){"
            + "if(window.__androidExportBridgeReady)return;"
            + "window.__androidExportBridgeReady=true;"
            + "window.print=function(){"
            + "  if(window.AndroidExport&&window.AndroidExport.printPage){"
            + "    window.AndroidExport.printPage(document.title||'');"
            + "  }"
            + "};"
            + "var origClick=HTMLAnchorElement.prototype.click;"
            + "HTMLAnchorElement.prototype.click=function(){"
            + "  try{"
            + "    var href=this.getAttribute('href')||'';"
            + "    var dl=this.getAttribute('download');"
            + "    if(window.AndroidExport&&(dl!==null||href.indexOf('blob:')===0||href.indexOf('data:')===0)){"
            + "      var self=this;"
            + "      var filename=(dl&&dl.trim())||'daily_expense_record_export.json';"
            + "      if(href.indexOf('blob:')===0){"
            + "        fetch(href).then(function(r){return r.blob();}).then(function(blob){"
            + "          var reader=new FileReader();"
            + "          reader.onloadend=function(){"
            + "            var res=String(reader.result||'');"
            + "            var idx=res.indexOf(',');"
            + "            if(idx>=0){"
            + "              var mime=blob.type||'application/octet-stream';"
            + "              window.AndroidExport.saveBase64File(filename,mime,res.slice(idx+1));"
            + "            }"
            + "          };"
            + "          reader.readAsDataURL(blob);"
            + "        }).catch(function(){origClick.call(self);});"
            + "        return;"
            + "      }"
            + "      if(href.indexOf('data:')===0){"
            + "        var comma=href.indexOf(',');"
            + "        if(comma>=5){"
            + "          var header=href.slice(5,comma);"
            + "          var mime=header.split(';')[0]||'application/octet-stream';"
            + "          var payload=href.slice(comma+1);"
            + "          var b64=header.indexOf(';base64')!==-1?payload:btoa(unescape(encodeURIComponent(decodeURIComponent(payload))));"
            + "          window.AndroidExport.saveBase64File(filename,mime,b64);"
            + "          return;"
            + "        }"
            + "      }"
            + "    }"
            + "  }catch(e){}"
            + "  return origClick.apply(this,arguments);"
            + "};"
            + "})();";

    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private WebView webView;
    @Nullable
    private ValueCallback<Uri[]> filePathCallback;
    @Nullable
    private String pendingSaveFileName;
    private boolean saveDialogInFlight = false;
    private boolean documentStartBridgeInstalled = false;
    private long lastBackPressMs = 0L;

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                ValueCallback<Uri[]> callback = filePathCallback;
                filePathCallback = null;
                if (callback == null) {
                    return;
                }
                Uri[] uris = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        uris = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            uris[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        uris = new Uri[]{data.getData()};
                    }
                }
                callback.onReceiveValue(uris);
            });

    private final ActivityResultLauncher<Intent> createDocumentLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                saveDialogInFlight = false;
                final String tempName = pendingSaveFileName;
                pendingSaveFileName = null;

                final Uri uri = (result.getResultCode() == Activity.RESULT_OK && result.getData() != null)
                        ? result.getData().getData()
                        : null;

                if (uri == null) {
                    ioExecutor.execute(() -> deleteTempFileByName(tempName));
                    return;
                }

                ioExecutor.execute(() -> streamPendingTempFileToUri(tempName, uri));
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (savedInstanceState != null) {
            lastBackPressMs = savedInstanceState.getLong(STATE_LAST_BACK_PRESS_MS, 0L);
            pendingSaveFileName = savedInstanceState.getString(STATE_PENDING_SAVE_FILE, null);
            saveDialogInFlight = savedInstanceState.getBoolean(STATE_SAVE_DIALOG_IN_FLIGHT, false);
        }
        final String activeTempName = pendingSaveFileName;
        final boolean isDialogActive = saveDialogInFlight;
        ioExecutor.execute(() -> cleanupOrphanedPendingFiles(activeTempName, isDialogActive));

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat insetsController =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0f172a"));
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0f172a"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(webView);
        setContentView(root);

        ViewCompat.setOnApplyWindowInsetsListener(root, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.addJavascriptInterface(new AndroidExportBridge(this), "AndroidExport");

        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(
                    webView,
                    BRIDGE_BOOTSTRAP_JS,
                    Collections.singleton(TRUSTED_ORIGIN)
            );
            documentStartBridgeInstalled = true;
        }

        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (!isTrustedAppOrigin() || url == null || url.isEmpty()) {
                return;
            }
            final String safeMime = normalizeMimeType(mimetype);
            final String guessedName = sanitizeFilename(URLUtil.guessFileName(url, contentDisposition, safeMime));

            if (url.startsWith("data:")) {
                ioExecutor.execute(() -> handleDataUrlDownload(url, guessedName, safeMime));
            } else if (url.startsWith("blob:")) {
                String jsFetchBlob = "(function(){"
                        + "fetch(" + toJsStringLiteral(url) + ")"
                        + ".then(function(r){return r.blob();})"
                        + ".then(function(b){"
                        + "  var rd=new FileReader();"
                        + "  rd.onloadend=function(){"
                        + "    var res=String(rd.result||'');"
                        + "    var idx=res.indexOf(',');"
                        + "    if(idx>=0&&window.AndroidExport){"
                        + "      window.AndroidExport.saveBase64File("
                        + toJsStringLiteral(guessedName) + ","
                        + "b.type||" + toJsStringLiteral(safeMime) + ","
                        + "res.slice(idx+1));"
                        + "    }"
                        + "  };"
                        + "  rd.readAsDataURL(b);"
                        + "});"
                        + "})();";
                webView.evaluateJavascript(jsFetchBlob, null);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    @NonNull WebView view,
                    @NonNull WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    @NonNull WebView view,
                    @NonNull WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && "appassets.androidplatform.net".equals(uri.getHost())) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageFinished(@NonNull WebView view, @NonNull String url) {
                super.onPageFinished(view, url);
                if (!documentStartBridgeInstalled && url != null && url.startsWith(TRUSTED_ORIGIN_PREFIX)) {
                    view.evaluateJavascript(BRIDGE_BOOTSTRAP_JS, null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams fileChooserParams) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;

                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");

                String[] acceptTypes = (fileChooserParams != null) ? fileChooserParams.getAcceptTypes() : null;
                String[] extraMimeTypes = resolveAcceptMimeTypes(acceptTypes);
                if (extraMimeTypes != null && extraMimeTypes.length > 0) {
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, extraMimeTypes);
                }

                if (fileChooserParams != null &&
                        fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Select Backup or CSV File"));
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "No file picker available.", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                    return;
                }
                long now = System.currentTimeMillis();
                if (now - lastBackPressMs < 2000L) {
                    finish();
                } else {
                    lastBackPressMs = now;
                    Toast.makeText(MainActivity.this, "Press back again to exit", Toast.LENGTH_SHORT).show();
                }
            }
        });

        if (savedInstanceState != null) {
            WebBackForwardList restored = webView.restoreState(savedInstanceState);
            if (restored == null || restored.getSize() == 0) {
                webView.loadUrl(APP_URL);
            }
        } else {
            webView.loadUrl(APP_URL);
        }
    }

    private boolean isTrustedAppOrigin() {
        if (webView == null) {
            return false;
        }
        String currentUrl = webView.getUrl();
        return currentUrl != null && currentUrl.startsWith(TRUSTED_ORIGIN_PREFIX);
    }

    private static String toJsStringLiteral(@NonNull String value) {
        StringBuilder sb = new StringBuilder(value.length() + 2);
        sb.append('"');
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                case '<': sb.append("\\u003c"); break;
                case '>': sb.append("\\u003e"); break;
                default:
                    if (c < 0x20) {
                        sb.append(String.format(Locale.US, "\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        sb.append('"');
        return sb.toString();
    }

    @NonNull
    static String sanitizeFilename(@Nullable String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return "daily_expense_record_export.json";
        }
        String cleaned = raw.trim()
                .replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", "_")
                .replaceAll("^[.\\s]+", "")
                .replaceAll("[.\\s]+$", "");
        if (cleaned.length() > 120) {
            cleaned = cleaned.substring(0, 120).replaceAll("[.\\s]+$", "");
        }
        if (cleaned.isEmpty()) {
            return "daily_expense_record_export.json";
        }
        if (WINDOWS_RESERVED_NAME.matcher(cleaned).matches()) {
            cleaned = "_" + cleaned;
        }
        return cleaned;
    }

    @NonNull
    static String normalizeMimeType(@Nullable String rawMime) {
        if (rawMime == null) {
            return "application/octet-stream";
        }
        String base = rawMime.trim();
        int semi = base.indexOf(';');
        if (semi >= 0) {
            base = base.substring(0, semi).trim();
        }
        if (base.isEmpty() || !base.contains("/")) {
            return "application/octet-stream";
        }
        return base.toLowerCase(Locale.US);
    }

    @NonNull
    static String sanitizePrintJobName(@Nullable String rawTitle) {
        if (rawTitle == null || rawTitle.trim().isEmpty()) {
            return "Daily_Expense_Record_Report";
        }
        String cleaned = rawTitle.trim()
                .replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", "_")
                .replaceAll("^[.\\s]+", "")
                .replaceAll("[.\\s]+$", "");
        if (cleaned.length() > 80) {
            cleaned = cleaned.substring(0, 80).replaceAll("[.\\s]+$", "");
        }
        return cleaned.isEmpty() ? "Daily_Expense_Record_Report" : cleaned;
    }

    @Nullable
    static String[] resolveAcceptMimeTypes(@Nullable String[] acceptTypes) {
        if (acceptTypes == null || acceptTypes.length == 0) {
            return null;
        }
        Set<String> resolved = new LinkedHashSet<>();
        for (String raw : acceptTypes) {
            if (raw == null) {
                continue;
            }
            for (String part : raw.split(",")) {
                String token = part.trim().toLowerCase(Locale.US);
                if (token.isEmpty()) {
                    continue;
                }
                if ("*/*".equals(token)) {
                    return null;
                }
                if (token.equals(".json") || token.equals(".enc.json") || token.equals("application/json")) {
                    resolved.add("application/json");
                    resolved.add("text/plain");
                    resolved.add("application/octet-stream");
                } else if (token.equals(".csv") || token.equals("text/csv") || token.equals("text/comma-separated-values")) {
                    resolved.add("text/csv");
                    resolved.add("text/comma-separated-values");
                    resolved.add("application/csv");
                    resolved.add("text/plain");
                } else if (token.equals(".txt") || token.equals("text/plain")) {
                    resolved.add("text/plain");
                } else if (token.equals(".html") || token.equals(".htm") || token.equals("text/html")) {
                    resolved.add("text/html");
                } else if (token.contains("/") && !token.contains("*")) {
                    resolved.add(token);
                }
            }
        }
        return resolved.isEmpty() ? null : resolved.toArray(new String[0]);
    }

    private void showToast(@NonNull String message, int duration) {
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) {
                Toast.makeText(MainActivity.this, message, duration).show();
            }
        });
    }

    private void handleDataUrlDownload(@NonNull String dataUrl, @NonNull String filename, @NonNull String fallbackMime) {
        int comma = dataUrl.indexOf(',');
        if (comma < 5) {
            showToast("Invalid download data.", Toast.LENGTH_SHORT);
            return;
        }
        String header = dataUrl.substring(5, comma);
        String payload = dataUrl.substring(comma + 1);
        String mime = normalizeMimeType(header.split(";")[0]);
        if ("application/octet-stream".equals(mime) && !"application/octet-stream".equals(fallbackMime)) {
            mime = fallbackMime;
        }
        final byte[] decoded;
        try {
            if (header.contains(";base64")) {
                decoded = payload.isEmpty() ? new byte[0] : Base64.decode(payload, Base64.DEFAULT);
            } else {
                String text = URLDecoder.decode(payload, "UTF-8");
                decoded = text.getBytes(StandardCharsets.UTF_8);
            }
        } catch (Exception e) {
            showToast("Invalid export file data.", Toast.LENGTH_SHORT);
            return;
        }
        if (decoded.length > MAX_EXPORT_BYTES) {
            showToast("Export exceeds the 25 MB limit.", Toast.LENGTH_SHORT);
            return;
        }
        saveBytesOffUiThread(filename, mime, decoded);
    }

    @Nullable
    private File resolveSafePendingFile(@Nullable String fileName) {
        if (fileName == null || !SAFE_TEMP_FILE_PATTERN.matcher(fileName).matches()) {
            return null;
        }
        try {
            File cacheDir = getCacheDir().getCanonicalFile();
            File target = new File(cacheDir, fileName).getCanonicalFile();
            if (!target.getPath().startsWith(cacheDir.getPath() + File.separator)) {
                return null;
            }
            return target;
        } catch (IOException e) {
            return null;
        }
    }

    private void deleteTempFileByName(@Nullable String fileName) {
        File tempFile = resolveSafePendingFile(fileName);
        if (tempFile != null && tempFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            tempFile.delete();
        }
    }

    /**
     * Cleans up any orphaned pending export temp files left in cacheDir after a crash
     * or OS process kill, preserving only an active in-flight file restored via savedInstanceState.
     */
    private void cleanupOrphanedPendingFiles(@Nullable String activeTempName, boolean isDialogActive) {
        File cacheDir = getCacheDir();
        if (cacheDir == null || !cacheDir.isDirectory()) {
            return;
        }
        File[] files = cacheDir.listFiles();
        if (files == null) {
            return;
        }
        long now = System.currentTimeMillis();
        for (File file : files) {
            String name = file.getName();
            if (!SAFE_TEMP_FILE_PATTERN.matcher(name).matches()) {
                continue;
            }
            boolean isActivePending = isDialogActive && name.equals(activeTempName);
            boolean isExpired = (now - file.lastModified()) > STALE_TEMP_FILE_MAX_AGE_MS;
            if (!isActivePending || isExpired) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
                if (name.equals(activeTempName)) {
                    runOnUiThread(() -> {
                        if (name.equals(pendingSaveFileName)) {
                            pendingSaveFileName = null;
                            saveDialogInFlight = false;
                        }
                    });
                }
            }
        }
    }

    /**
     * Writes a new pending export temp file off the UI thread, returning the temp filename
     * only after flush completes. Never deletes a previous temp file before the new write succeeds.
     */
    @Nullable
    private String writeTempFileOffUiThread(@NonNull byte[] bytes) {
        String newName = "pending_export_" + UUID.randomUUID() + ".tmp";
        File newTempFile = resolveSafePendingFile(newName);
        if (newTempFile == null) {
            return null;
        }
        try (FileOutputStream fos = new FileOutputStream(newTempFile)) {
            fos.write(bytes);
            fos.flush();
            return newName;
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            newTempFile.delete();
            return null;
        }
    }

    /**
     * Streams the temp file directly to the SAF document URI on a background thread in 8 KB chunks,
     * avoiding UI-thread jank/ANR and preventing double-buffering up to 25 MB in RAM.
     */
    private void streamPendingTempFileToUri(@Nullable String tempName, @NonNull Uri destUri) {
        File tempFile = resolveSafePendingFile(tempName);
        if (tempFile == null || !tempFile.isFile()) {
            showToast("Export expired before saving. Please try exporting again.", Toast.LENGTH_LONG);
            return;
        }
        try {
            if (tempFile.length() > MAX_EXPORT_BYTES) {
                showToast("Export exceeds the 25 MB limit and could not be saved.", Toast.LENGTH_LONG);
                return;
            }
            try (FileInputStream fis = new FileInputStream(tempFile);
                 OutputStream out = getContentResolver().openOutputStream(destUri)) {
                if (out == null) {
                    showToast("Could not open destination file.", Toast.LENGTH_LONG);
                    return;
                }
                byte[] buf = new byte[8192];
                int total = 0;
                int n;
                while ((n = fis.read(buf)) != -1) {
                    total += n;
                    if (total > MAX_EXPORT_BYTES) {
                        showToast("Export exceeds the 25 MB limit and could not be saved.", Toast.LENGTH_LONG);
                        return;
                    }
                    out.write(buf, 0, n);
                }
                out.flush();
                showToast("File saved successfully", Toast.LENGTH_SHORT);
            } catch (Exception e) {
                showToast("Could not save file: " + e.getMessage(), Toast.LENGTH_LONG);
            }
        } finally {
            //noinspection ResultOfMethodCallIgnored
            tempFile.delete();
        }
    }

    private void saveBytesOffUiThread(@NonNull String filename, @NonNull String mimeType, @NonNull byte[] bytes) {
        final String safeMime = normalizeMimeType(mimeType);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                showToast("Could not create file in Downloads.", Toast.LENGTH_LONG);
                return;
            }
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) {
                    throw new IllegalStateException("Output stream unavailable");
                }
                out.write(bytes);
                out.flush();

                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, values, null, null);
                showToast("Saved to Downloads: " + filename, Toast.LENGTH_LONG);
            } catch (Exception e) {
                resolver.delete(uri, null, null);
                showToast("Export failed: " + e.getMessage(), Toast.LENGTH_LONG);
            }
        } else {
            final String newTempName = writeTempFileOffUiThread(bytes);
            if (newTempName == null) {
                showToast("Could not prepare export file.", Toast.LENGTH_LONG);
                return;
            }
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    ioExecutor.execute(() -> deleteTempFileByName(newTempName));
                    return;
                }
                if (saveDialogInFlight && pendingSaveFileName != null) {
                    ioExecutor.execute(() -> deleteTempFileByName(newTempName));
                    Toast.makeText(
                            MainActivity.this,
                            "Please finish or cancel the open Save dialog first.",
                            Toast.LENGTH_SHORT
                    ).show();
                    return;
                }
                final String previousFileName = pendingSaveFileName;
                pendingSaveFileName = newTempName;
                saveDialogInFlight = true;
                if (previousFileName != null && !previousFileName.equals(newTempName)) {
                    ioExecutor.execute(() -> deleteTempFileByName(previousFileName));
                }

                Intent createIntent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                createIntent.addCategory(Intent.CATEGORY_OPENABLE);
                createIntent.setType(safeMime);
                createIntent.putExtra(Intent.EXTRA_TITLE, filename);
                try {
                    createDocumentLauncher.launch(createIntent);
                } catch (Exception e) {
                    final String failedTemp = pendingSaveFileName;
                    pendingSaveFileName = null;
                    saveDialogInFlight = false;
                    ioExecutor.execute(() -> deleteTempFileByName(failedTemp));
                    Toast.makeText(MainActivity.this, "Could not open Save dialog.", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private void printWebView(@Nullable String requestedTitle) {
        if (webView == null) {
            return;
        }
        PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
        if (printManager == null) {
            Toast.makeText(this, "Printing unavailable on this device.", Toast.LENGTH_SHORT).show();
            dispatchAfterPrint();
            return;
        }
        String jobName = sanitizePrintJobName(requestedTitle);
        PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
        printManager.print(
                jobName,
                adapter,
                new PrintAttributes.Builder().build());
        dispatchAfterPrint();
    }

    private void dispatchAfterPrint() {
        if (webView != null) {
            webView.postDelayed(() -> {
                if (webView != null && !isFinishing() && !isDestroyed()) {
                    webView.evaluateJavascript(
                            "window.dispatchEvent(new Event('afterprint'));",
                            null
                    );
                }
            }, 300L);
        }
    }

    private static final class AndroidExportBridge {
        private final WeakReference<MainActivity> activityRef;

        private AndroidExportBridge(@NonNull MainActivity activity) {
            this.activityRef = new WeakReference<>(activity);
        }

        @JavascriptInterface
        public void saveBase64File(final String filename, final String mimeType, final String base64Data) {
            final MainActivity activity = activityRef.get();
            if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
                return;
            }
            if (base64Data == null) {
                activity.showToast("Missing export file data.", Toast.LENGTH_SHORT);
                return;
            }
            final String safeName = sanitizeFilename(filename);
            final String safeMime = normalizeMimeType(mimeType);
            final byte[] decoded;
            try {
                decoded = base64Data.isEmpty() ? new byte[0] : Base64.decode(base64Data, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                activity.showToast("Invalid export file data.", Toast.LENGTH_SHORT);
                return;
            }
            if (decoded.length > MAX_EXPORT_BYTES) {
                activity.showToast("Export exceeds the 25 MB limit.", Toast.LENGTH_SHORT);
                return;
            }
            activity.runOnUiThread(() -> {
                MainActivity current = activityRef.get();
                if (current != null
                        && !current.isFinishing()
                        && !current.isDestroyed()
                        && current.isTrustedAppOrigin()) {
                    current.ioExecutor.execute(() -> current.saveBytesOffUiThread(safeName, safeMime, decoded));
                }
            });
        }

        @JavascriptInterface
        public void printPage() {
            printPage(null);
        }

        @JavascriptInterface
        public void printPage(@Nullable final String documentTitle) {
            final MainActivity activity = activityRef.get();
            if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
                return;
            }
            activity.runOnUiThread(() -> {
                MainActivity current = activityRef.get();
                if (current != null
                        && !current.isFinishing()
                        && !current.isDestroyed()
                        && current.isTrustedAppOrigin()) {
                    current.printWebView(documentTitle);
                }
            });
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putLong(STATE_LAST_BACK_PRESS_MS, lastBackPressMs);
        outState.putBoolean(STATE_SAVE_DIALOG_IN_FLIGHT, saveDialogInFlight);
        if (pendingSaveFileName != null) {
            outState.putString(STATE_PENDING_SAVE_FILE, pendingSaveFileName);
        }
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        if (isFinishing()) {
            final String tempName = pendingSaveFileName;
            pendingSaveFileName = null;
            saveDialogInFlight = false;
            deleteTempFileByName(tempName);
        }
        ioExecutor.shutdown();
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidExport");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
