# Sayfa (index.html) Android tarafına AndroidBridge adıyla ulaşır; bu yöntemlerin adları değişmemeli.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
-keep class com.egemen.pafta.MainActivity$Bridge { *; }

# Hata raporlarında satır numaraları okunabilsin
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
