export type WeatherType = 'snow' | 'pollen' | 'leaves' | 'dust';
export type HandlingProfile = 'on-foot' | 'drift-vehicle' | 'aerial';
export type CameraMode = 'chase-3p' | 'first-person' | 'orbit';

export interface EnvironmentPreset {
  id: string;
  name: string;
  badge: string;
  // Sky & Atmosphere
  skyTop: number;
  skyMid: number;
  horizon: number;
  sunColor: number;
  sunPosition: [number, number, number];
  fogColor: number;
  fogDensity: number;
  auroraIntensity: number;
  godRaysExposure: number;
  // 4-Layer Terrain Splatting Colors
  trackColor: number;
  shoulderColor: number;
  groundColor: number;
  cliffColor: number;
  snowSparkle: number;
  // Foliage & Weather
  foliagePrimary: number;
  foliageSecondary: number;
  foliageSnowTip: number;
  trunkColor: number;
  weather: WeatherType;
  weatherColor: number;
  footprintColor: number;
}
