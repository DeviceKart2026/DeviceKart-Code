const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Force compiled JS entry for react-native-svg.
// Its "react-native" field points at TypeScript src which breaks Metro
// on "./lib/extract/types".
const svgEntry = path.resolve(
  __dirname,
  'node_modules/react-native-svg/lib/commonjs/index.js',
);

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native-svg') {
    return { type: 'sourceFile', filePath: svgEntry };
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
