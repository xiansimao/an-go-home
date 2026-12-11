export interface ForestPalette {
  readonly sky: readonly [string, string, string, string];
  readonly cloud: readonly [string, string, string];
  readonly light: string;
  readonly halo: string;
  readonly ridge: string;
  readonly trees: string;
  readonly ridgeShade: string;
  readonly meadow: string;
  readonly meadowShade: string;
  readonly grass: string;
  readonly leaf: string;
  readonly leafLight: string;
  readonly flower: string;
  readonly rock: string;
  readonly pathEdge: string;
  readonly path: string;
}

export const DAYLIGHT: ForestPalette = {
  sky: ['#E4F0CF', '#F1EDCF', '#CFE9E7', '#8EC3DC'],
  cloud: ['#B9DBE4', '#E4F4F1', '#FFF9E8'], light: '#FFF3C3', halo: '#FFE59A',
  ridge: '#CADFBF', trees: '#A9CBA8', ridgeShade: '#BBD4AB',
  meadow: '#D9E9AC', meadowShade: '#C9DB9F', grass: '#A7BE83',
  leaf: '#86A976', leafLight: '#B5CB86', flower: '#FFF0BA', rock: '#ADBA9D',
  pathEdge: '#D6DBA8', path: '#ECE8C1',
};

export const LIGHT_PALETTES: Record<DayPhase, ForestPalette> = {
  day: DAYLIGHT,
  dusk: {
    sky: ['#E2CBB0', '#F2C5A1', '#D2ACBF', '#818FB9'],
    cloud: ['#AA90AA', '#E6B7BC', '#FCE1CA'], light: '#FFE9BC', halo: '#FFD3A1',
    ridge: '#BAADA2', trees: '#8F9D90', ridgeShade: '#A7A193',
    meadow: '#C7C39B', meadowShade: '#ABAE88', grass: '#8B976E',
    leaf: '#849364', leafLight: '#ABB383', flower: '#F7DBAB', rock: '#9A986E',
    pathEdge: '#B8AD84', path: '#D9CB9F',
  },
  night: {
    sky: ['#456374', '#526B86', '#344C6B', '#202D51'],
    cloud: ['#273957', '#4B6482', '#627C96'], light: '#FFF1C6', halo: '#E3E6B4',
    ridge: '#4E6D69', trees: '#345A5E', ridgeShade: '#3F6562',
    meadow: '#668475', meadowShade: '#517264', grass: '#779383',
    leaf: '#466E65', leafLight: '#759889', flower: '#D1C798', rock: '#91A7A0',
    pathEdge: '#6A8174', path: '#9EAA91',
  },
};

export const LANDSCAPE = {
  skyBody: {
    day: { x: 175, y: 333, radius: 36 },
    dusk: { x: 191, y: 250, radius: 33 },
    night: { x: 171, y: 326, radius: 29 },
  },
  halos: [{ size: 2.46, alpha: 24 }, { size: 2.02, alpha: 31 }, { size: 1.62, alpha: 43 }, { size: 1.24, alpha: 81 }],
  sunGlint: { x: -0.18, y: 0.22, size: 0.65, alpha: 60 },
  moonMarks: [[-0.33, 0.28, 0.19], [0.31, -0.14, 0.24], [-0.13, -0.37, 0.13]],
  moonMarkAlpha: 67,
  stars: [[-215, 365, 1.6], [-177, 378, 1.3], [-94, 319, 1.8], [-58, 387, 1.3], [-23, 352, 2],
    [13, 317, 1.2], [61, 392, 1.4], [90, 337, 1.8], [127, 368, 1.5], [206, 389, 1.8], [224, 303, 1.5]],
  cloudShape: {
    shade: [[0, -10, 65, 16], [-30, -3, 30, 15], [7, 7, 27, 23], [35, -3, 25, 14]],
    body: [[-28, 0, 29, 14], [-2, 12, 25, 22], [21, 7, 23, 16], [41, -3, 26, 12]],
    rim: [[-18, 8, 22, 6], [-3, 21, 17, 9], [23, 12, 17, 6]],
    shadowAlpha: 115, rimAlpha: 145,
  },
  meadow: [
    { x: -198, y: -472, w: 345, h: 180 }, { x: 248, y: -445, w: 326, h: 147 },
    { x: 170, y: -590, w: 502, h: 212 },
  ],
  treeShade: { y: -0.26, w: 0.74, h: 0.14 },
  grassTufts: [[-216, -310, 0.7], [-147, -353, 0.8], [-104, -394, 1], [137, -361, 0.9],
    [166, -284, 0.8], [220, -391, 1.1], [-224, -414, 0.9], [201, -432, 0.8]],
  tuft: [[-9, 0], [-8, 8], [-3, 3], [0, 13], [3, 4], [9, 9], [6, 0]],
  flowers: { stemW: 0.9, stemH: 4, petalW: 3.8, petalH: 2.7, center: 1.05, height: 3.6 },
  stones: [[-201, -365, 7], [183, -385, 5], [217, -337, 4], [-163, -410, 5]],
  wildlife: {
    animals: [
      { kind: 'a', x: -190, y: -344, unit: 46, index: 1, tempo: 1.36 },
      { kind: 'd', x: 203, y: -285, unit: 41, index: 3, tempo: 1.53 },
    ],
    shadow: { y: -0.31, w: 0.47, h: 0.105, color: '#456950', alpha: 65 },
    opacity: { day: 225, dusk: 206, night: 189 },
  },
} as const;
import type { DayPhase } from '../platform/daylight';
