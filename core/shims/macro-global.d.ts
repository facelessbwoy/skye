// Build-time constant injection (bun --define MACRO.*), replaced by runtime env-backed values.
declare const MACRO: {
  readonly VERSION: string;
  readonly BUILD_TIME: string;
  readonly ISSUES_EXPLAINER: string;
  readonly FEEDBACK_CHANNEL: string;
};
