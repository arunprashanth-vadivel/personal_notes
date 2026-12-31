package com.personalnotes.app;

import android.app.Activity;
import android.app.PendingIntent;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;

import java.util.Arrays;
import java.util.List;

/**
 * Native Google sign-in for the Android app (PLAN.md §7, Drive-only). Google blocks its web
 * sign-in inside app web views, so the phone asks Google Play services for a short-lived
 * access token instead. Scopes: who you are (email) and the app's hidden Drive folder only.
 * No password or token is stored here; the token lives in memory in the web layer.
 */
@CapacitorPlugin(name = "GoogleDriveAuth")
public class GoogleDriveAuthPlugin extends Plugin {
    private static final List<Scope> SCOPES = Arrays.asList(
        new Scope("openid"),
        new Scope("email"),
        new Scope("profile"),
        new Scope("https://www.googleapis.com/auth/drive.appdata")
    );

    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;

    @Override
    public void load() {
        launcher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            res -> {
                PluginCall call = pending;
                pending = null;
                if (call == null) return;
                if (res.getResultCode() != Activity.RESULT_OK || res.getData() == null) {
                    call.reject("Google sign-in was cancelled.", "CANCELLED");
                    return;
                }
                try {
                    AuthorizationResult result = Identity.getAuthorizationClient(getActivity())
                        .getAuthorizationResultFromIntent(res.getData());
                    resolveWith(call, result);
                } catch (ApiException e) {
                    call.reject("Google sign-in failed (" + e.getStatusCode() + ").", "FAILED");
                }
            }
        );
    }

    /** { interactive: boolean } → { accessToken }. Non-interactive calls never show Google's screen. */
    @PluginMethod
    public void authorize(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", true));
        AuthorizationRequest request = AuthorizationRequest.builder().setRequestedScopes(SCOPES).build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(request)
            .addOnSuccessListener(result -> {
                if (!result.hasResolution()) {
                    resolveWith(call, result);
                    return;
                }
                if (!interactive) {
                    call.reject("Google sign-in needs to be renewed.", "RECONNECT");
                    return;
                }
                PendingIntent intent = result.getPendingIntent();
                if (intent == null) {
                    call.reject("Google sign-in could not start.", "FAILED");
                    return;
                }
                if (pending != null) pending.reject("Replaced by a newer sign-in request.", "CANCELLED");
                pending = call;
                launcher.launch(new IntentSenderRequest.Builder(intent.getIntentSender()).build());
            })
            .addOnFailureListener(e -> {
                String code = (e instanceof ApiException) ? String.valueOf(((ApiException) e).getStatusCode()) : "?";
                call.reject("Google sign-in failed (" + code + "). Check the Android sign-in client in Google Cloud.", "FAILED");
            });
    }

    private void resolveWith(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null) {
            call.reject("Google did not give access to the app's Drive folder.", "FAILED");
            return;
        }
        JSObject out = new JSObject();
        out.put("accessToken", token);
        call.resolve(out);
    }
}
