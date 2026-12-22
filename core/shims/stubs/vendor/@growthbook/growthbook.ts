// Vendor stub: @growthbook/growthbook not shipped — feature flags resolve via env (feature()=false).
export class GrowthBook {
  [key: string]: any;
  constructor(..._args: any[]) {}
  loadFeatures(..._args: any[]): Promise<void> { return Promise.resolve(); }
  getFeatureValue(_key: string, _fallback?: any): any { return _fallback; }
  isOn(..._args: any[]): boolean { return false; }
  setAttributes(..._args: any[]): void {}
}
