import { Capacitor } from '@capacitor/core';

/**
 * Google sign-in settings (docs/google-cloud-setup.md).
 *  - In a browser (and the laptop app), sign-in uses the web client ID from app/.env.local.
 *    A client ID only names the app to Google; it is not a secret.
 *  - In the Android app, sign-in is native (Google Play services). Google matches the app by its
 *    package name and signing key, so no ID is needed in the app.
 */
export const isNativeApp = Capacitor.isNativePlatform();

export const googleWebClientId = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined)?.trim() || undefined;

export const hasGoogleConfig = isNativeApp || Boolean(googleWebClientId);
