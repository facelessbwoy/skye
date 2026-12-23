// Vendor stub: @anthropic-ai/sandbox-runtime not shipped (unsupported provider/platform path).
export type FsReadRestrictionConfig = any;
export const FsReadRestrictionConfig: any = (..._args: any[]) => null;
export type FsWriteRestrictionConfig = any;
export const FsWriteRestrictionConfig: any = (..._args: any[]) => null;
export type IgnoreViolationsConfig = any;
export const IgnoreViolationsConfig: any = (..._args: any[]) => null;
export type NetworkHostPattern = any;
export const NetworkHostPattern: any = (..._args: any[]) => null;
export type NetworkRestrictionConfig = any;
export const NetworkRestrictionConfig: any = (..._args: any[]) => null;
export type SandboxAskCallback = any;
export const SandboxAskCallback: any = (..._args: any[]) => null;
export type SandboxDependencyCheck = any;
export const SandboxDependencyCheck: any = (..._args: any[]) => null;
export type SandboxManager = any;
// Unsupported platform: isSupportedPlatform() === false drives the adapter's
// degraded (unsandboxed) path — every other static is a safe no-op.
export const SandboxManager: any = {
  isSupportedPlatform: () => false,
  checkDependencies: (_opts?: any) => ({ errors: ["Sandbox runtime unavailable"], warnings: [] }),
  wrapWithSandbox: (...args: any[]) => args[0],
  annotateStderrWithSandboxFailures: (...args: any[]) => args[0],
  cleanupAfterCommand: () => undefined,
  getAllowLocalBinding: () => false,
  getAllowUnixSockets: () => false,
  getEnableWeakerNestedSandbox: () => false,
  getFsReadConfig: () => ({}),
  getFsWriteConfig: () => ({}),
  getIgnoreViolations: () => ({}),
  getLinuxHttpSocketPath: () => undefined,
  getLinuxSocksSocketPath: () => undefined,
  getNetworkRestrictionConfig: () => undefined,
  getProxyPort: () => undefined,
  getSocksProxyPort: () => undefined,
  getSandboxViolationStore: () => new SandboxViolationStore(),
  initialize: async () => undefined,
  reset: () => undefined,
  updateConfig: () => undefined,
  waitForNetworkInitialization: async () => undefined,
};
export type SandboxRuntimeConfig = any;
export const SandboxRuntimeConfig: any = (..._args: any[]) => null;
export type SandboxRuntimeConfigSchema = any;
export const SandboxRuntimeConfigSchema: any = (..._args: any[]) => null;
export type SandboxViolationEvent = any;
export const SandboxViolationEvent: any = (..._args: any[]) => null;
export class SandboxViolationStore {
  readonly violations: any[] = [];
  record(_v: any): void {}
  list(): any[] { return []; }
  clear(): void {}
}
