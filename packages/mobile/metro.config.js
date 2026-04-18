const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

const workspaceSourceEntry = new Map([
  [
    '@practice-manager/shared',
    path.join(workspaceRoot, 'packages', 'shared', 'src', 'index.ts'),
  ],
  [
    '@practice-manager/application',
    path.join(workspaceRoot, 'packages', 'application', 'src', 'index.ts'),
  ],
]);

const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const filePath = workspaceSourceEntry.get(moduleName);
  if (filePath) {
    return { type: 'sourceFile', filePath };
  }
  if (typeof upstreamResolveRequest === 'function') {
    return upstreamResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
