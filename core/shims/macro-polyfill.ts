// Runtime replacement for bun --define MACRO.* — env-overridable, honest defaults.
const g = globalThis as typeof globalThis & { MACRO?: typeof MACRO };
if (typeof g.MACRO === 'undefined') {
  g.MACRO = Object.freeze({
    VERSION: process.env.SKYE_VERSION ?? '0.0.0',
    BUILD_TIME: process.env.SKYE_BUILD_TIME ?? new Date().toISOString(),
    ISSUES_EXPLAINER:
      process.env.SKYE_ISSUES_EXPLAINER ??
      'https://github.com/facelessbwoy/skye/issues',
    FEEDBACK_CHANNEL:
      process.env.SKYE_FEEDBACK_CHANNEL ??
      'the Skye discussions (https://github.com/facelessbwoy/skye/discussions)',
  });
}
export {};
