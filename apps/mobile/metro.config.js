// Expo detecta el monorepo automáticamente (SDK 52+).
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
