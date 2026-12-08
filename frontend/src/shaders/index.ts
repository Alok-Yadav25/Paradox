export {
  RAIN_WINDOW_VERTEX_SHADER,
  RAIN_WINDOW_FRAGMENT_SHADER,
  createRainWindowMaterial,
} from './rainWindowShader';
export type { RainWindowMaterialOptions } from './rainWindowShader';

export {
  DUST_MOTES_VERTEX_SHADER,
  DUST_MOTES_FRAGMENT_SHADER,
  VOLUMETRIC_FOG_VERTEX_SHADER,
  VOLUMETRIC_FOG_FRAGMENT_SHADER,
  createDustPositions,
  createDustMotesMaterial,
  createVolumetricFogMaterial,
} from './dustFogShader';
export type {
  DustMotesBufferData,
  DustMotesMaterialOptions,
  VolumetricFogMaterialOptions,
} from './dustFogShader';

export {
  WET_ASPHALT_VERTEX_SHADER,
  WET_ASPHALT_FRAGMENT_SHADER,
  createWetAsphaltMaterial,
} from './wetAsphaltShader';
export type { WetAsphaltMaterialOptions } from './wetAsphaltShader';

export {
  FLICKER_LIGHT_VERTEX_SHADER,
  FLICKER_LIGHT_FRAGMENT_SHADER,
  evaluateLightFlicker,
  createFlickerLightMaterial,
} from './flickerLightShader';
export type { FlickerLightMode, FlickerLightMaterialOptions } from './flickerLightShader';

export { createProceduralTexture } from './proceduralTextures';
export type { ProceduralTextureKind } from './proceduralTextures';
