# Keep @JavascriptInterface metadata, annotations, exceptions, and the private nested bridge class + methods in R8 full mode
-keepattributes JavascriptInterface, *Annotation*, Exceptions, Signature
-keep class com.dailyexpenserecord.app.MainActivity$AndroidExportBridge {
    @android.webkit.JavascriptInterface <methods>;
}
