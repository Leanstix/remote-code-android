/// <reference types="node" />
import Module from 'node:module';
import { join } from 'node:path';

const native = ['react-native', 'react-native-safe-area-context', 'expo-status-bar', 'expo-secure-store'];
const loader = Module as unknown as { _resolveFilename(request: string, ...rest: unknown[]): string };
const resolve = loader._resolveFilename;
loader._resolveFilename = function (request, ...rest) {
  return native.includes(request) ? join(__dirname, 'react-native.ts') : resolve.call(this, request, ...rest);
};
Object.assign(globalThis, { __DEV__: false, IS_REACT_ACT_ENVIRONMENT: true });
