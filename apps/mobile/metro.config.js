const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const rootReactNative = path.resolve(__dirname, '../../node_modules/react-native');
const rootExports = {
  'react-native/asset-registry': path.join(rootReactNative, 'src/asset-registry.js'),
  'react-native/setup-env': path.join(rootReactNative, 'src/setup-env.js'),
  'react-native/react-private-interface': path.join(rootReactNative, 'src/react-private-interface.js'),
  'react-native/unstable-internals-do-not-use': path.join(rootReactNative, 'src/unstable-internals-do-not-use.js'),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolvedName = rootExports[moduleName] ?? (moduleName.startsWith('react-native/')
    ? path.join(rootReactNative, moduleName.slice('react-native/'.length))
    : moduleName === 'react-native'
      ? rootReactNative
      : moduleName);
  return context.resolveRequest(context, resolvedName, platform);
};

module.exports = config;