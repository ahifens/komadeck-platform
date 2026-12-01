// Mocks globales para los tests de la app.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'public-anon-key-for-tests';
process.env.EXPO_PUBLIC_WEB_URL = 'http://localhost:3000';
