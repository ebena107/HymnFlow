package ng.com.ebena.hymnflow.remote;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * What the phone remote (public/remote/remote.js) cannot do in a web view: keep the screen on,
 * keep the OBS password encrypted, and scan OBS's "Show Connect Info" QR code.
 */
@CapacitorPlugin(name = "HymnFlowNative")
public class HymnFlowNativePlugin extends Plugin {

    private static final String KEY_ALIAS = "hymnflow-obs-password";
    private static final String PREFS = "hymnflow-secure";
    private static final String ENTRY = "obs-password";
    private static final String CIPHER = "AES/GCM/NoPadding";

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** Saves the password encrypted with a key that never leaves the Android Keystore. "" removes it. */
    @PluginMethod
    public void setPassword(PluginCall call) {
        String value = call.getString("value", "");
        try {
            if (value == null || value.isEmpty()) {
                prefs().edit().remove(ENTRY).apply();
            } else {
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.ENCRYPT_MODE, key());
                byte[] sealed = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
                prefs().edit().putString(ENTRY, encode(cipher.getIV()) + ":" + encode(sealed)).apply();
            }
            call.resolve();
        } catch (Exception e) {
            // never keep an older password when saving the new one failed
            prefs().edit().remove(ENTRY).apply();
            call.reject("Could not save the password");
        }
    }

    @PluginMethod
    public void getPassword(PluginCall call) {
        String value = "";
        String stored = prefs().getString(ENTRY, null);
        if (stored != null) {
            try {
                String[] parts = stored.split(":", 2);
                Cipher cipher = Cipher.getInstance(CIPHER);
                cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, decode(parts[0])));
                value = new String(cipher.doFinal(decode(parts[1])), StandardCharsets.UTF_8);
            } catch (Exception e) {
                prefs().edit().remove(ENTRY).apply();   // unreadable: it has to be typed again
            }
        }
        JSObject result = new JSObject();
        result.put("value", value);
        call.resolve(result);
    }

    /** Google's scanner screen: it needs no camera permission, but it does need Google Play services. */
    @PluginMethod
    public void scanQr(PluginCall call) {
        GmsBarcodeScannerOptions options = new GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .build();
        GmsBarcodeScanning.getClient(getContext(), options)
            .startScan()
            .addOnSuccessListener(code -> {
                JSObject result = new JSObject();
                result.put("value", code.getRawValue() == null ? "" : code.getRawValue());
                call.resolve(result);
            })
            .addOnCanceledListener(() -> {
                JSObject result = new JSObject();
                result.put("cancelled", true);
                call.resolve(result);
            })
            .addOnFailureListener(e -> call.reject("The scanner is not available"));
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey existing = (SecretKey) store.getKey(KEY_ALIAS, null);
        if (existing != null) return existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build());
        return generator.generateKey();
    }

    private static String encode(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.NO_WRAP);
    }

    private static byte[] decode(String text) {
        return Base64.decode(text, Base64.NO_WRAP);
    }
}
