import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'KomaDeck',
  slug: 'komadeck',
  scheme: 'komadeck',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  backgroundColor: '#F8F9FA',
  ios: {
    bundleIdentifier: 'app.komadeck.mobile',
    supportsTablet: false,
    infoPlist: {
      NSCameraUsageDescription: 'KomaDeck usa la cámara para hacer fotos de tus trabajos.',
      NSPhotoLibraryUsageDescription: 'KomaDeck accede a tus fotos para subir tus trabajos.',
    },
  },
  android: {
    package: 'app.komadeck.mobile',
    // Notificaciones push en Android (FCM): descarga google-services.json de Firebase (README).
    googleServicesFile:
      process.env.GOOGLE_SERVICES_JSON ??
      (existsSync('./google-services.json') ? './google-services.json' : undefined),
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#F8F9FA' },
  },
  plugins: [
    'expo-router',
    'expo-font',
    ['expo-notifications', { color: '#FF2E93' }],
    [
      'expo-image-picker',
      {
        photosPermission: 'KomaDeck accede a tus fotos para subir tus trabajos.',
        cameraPermission: 'KomaDeck usa la cámara para hacer fotos de tus trabajos.',
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        backgroundColor: '#F8F9FA',
        dark: { image: './assets/splash-icon.png', backgroundColor: '#0B081A' },
      },
    ],
  ],
  experiments: { typedRoutes: true },
  owner: process.env.EXPO_OWNER || undefined,
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
};

export default config;
