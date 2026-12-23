/**
 * Runtime polyfills for React Native Hermes (Expo Go iOS & Android).
 * `three@0.187.0` CommonJS entry (`three.cjs`, required by `@react-three/fiber/native`)
 * calls `process.emitWarning(...)`, which is undefined on Hermes `globalThis.process`.
 */
const g = globalThis as Record<string, any>;
if (!g.process || typeof g.process !== 'object') {
  g.process = { env: {} };
}
if (typeof g.process.emitWarning !== 'function') {
  g.process.emitWarning = () => {};
}
