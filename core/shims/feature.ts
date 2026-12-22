// Shim for bun:bundle (build-time feature flags). All optional feature-gated
// modules are archived or stubbed to their feature-off behavior, so every flag
// resolves off — identical to a build with the flag disabled.
export function feature(_name: string): boolean {
  return false;
}
