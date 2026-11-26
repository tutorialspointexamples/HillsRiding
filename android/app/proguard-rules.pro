# Add project specific ProGuard / R8 rules here.
# Play Feb 2027: shrinking / optimization / obfuscation enabled (R8 full mode).
# Keep app entry points, Capacitor/Cordova/AdMob bridges, and reflection targets.

-allowaccessmodification
-keepattributes SourceFile,LineNumberTable,*Annotation*,InnerClasses,Signature,EnclosingMethod,RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,AnnotationDefault
-renamesourcefileattribute SourceFile

# App entry point and resources
-keep class com.w3stech.HillsRiding.** { *; }

# Capacitor / Cordova / WebView JS bridges (instantiated via reflection at launch)
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class org.apache.cordova.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepclassmembers class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
}

# AndroidX SplashScreen & Startup Initializers
-keep class androidx.core.splashscreen.** { *; }
-keep class * extends androidx.startup.Initializer { *; }

# R8 full-mode fixes for older AndroidX / GMS AAR consumer rules that omit { <init>(...); }
-keep class androidx.room.RoomDatabase { *; }
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.work.impl.WorkDatabase { *; }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class * extends androidx.work.Worker { public <init>(...); }
-keep class * extends androidx.work.ListenableWorker { public <init>(...); }
-keep class * extends androidx.work.InputMerger { public <init>(...); }
-keep class androidx.work.WorkerParameters { *; }
-keep class * implements androidx.versionedparcelable.VersionedParcelable { *; }
-keep class androidx.versionedparcelable.ParcelImpl { *; }
-keep class * implements com.google.android.gms.common.internal.ReflectedParcelable { *; }
-keep @androidx.annotation.Keep class * { *; }

# AdMob / Play Services Ads / UMP Consent SDK
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.ump.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn com.google.ads.**
-dontwarn com.google.android.ump.**
-dontwarn org.apache.cordova.**

# Keep native JNI entry points
-keepclasseswithmembernames class * {
    native <methods>;
}

# Do not strip enum values used by plugins
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}
