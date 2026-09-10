# Add project specific ProGuard / R8 rules here.
# Play Feb 2027: ≥25% shrinking / optimization / obfuscation when DEX is large.
# Keep Capacitor/AdMob bridges; everything else may be renamed/stripped.

-allowaccessmodification
-optimizationpasses 5
-keepattributes SourceFile,LineNumberTable,*Annotation*,InnerClasses,Signature,EnclosingMethod
-renamesourcefileattribute SourceFile

# Capacitor / WebView JS bridges
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# AdMob / Play services ads
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.gms.common.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn com.google.ads.**

# Keep native JNI entry points
-keepclasseswithmembernames class * {
    native <methods>;
}

# Do not strip enum values used by plugins
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}
