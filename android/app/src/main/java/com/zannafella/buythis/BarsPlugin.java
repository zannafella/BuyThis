package com.zannafella.buythis;

import android.graphics.Color;
import android.os.Build;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Colours the strips behind the status and gesture bars to match the app's own theme, which can differ from the phone's. */
@CapacitorPlugin(name = "Bars")
public class BarsPlugin extends Plugin {

    @PluginMethod
    @SuppressWarnings("deprecation")
    public void set(PluginCall call) {
        boolean dark = call.getBoolean("dark", false);
        int color = Color.parseColor(call.getString("color", "#F7F5F0"));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            // MainActivity pads this view by the size of the bars, so its background is what shows there.
            window.findViewById(android.R.id.content).setBackgroundColor(color);
            window.setStatusBarColor(color);
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setAppearanceLightStatusBars(!dark);
            // Before Android 8 the buttons are always white.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                window.setNavigationBarColor(color);
                bars.setAppearanceLightNavigationBars(!dark);
            }
            call.resolve();
        });
    }
}
