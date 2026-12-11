import type { Direction, Kind } from '../core/board';

export const THEME = {
  color: {
    wood: '#E6CDA7', haze: '#E5EED5', card: '#FFFAEB', tray: '#D9BE95', gridBed: '#CFB388',
    cell: '#FFFDF2', wall: '#AD8966', wallDetail: '#765C44',
    ink: '#30473D', muted: '#526A5D', shadow: '#CBD9B7', tokenShadow: '#D8DFD5', houseShadow: '#E7DCBD',
    primary: '#C9DFC0', secondary: '#F4EEE4', success: '#E1EED7', warning: '#F6E9DB',
    halo: '#FFF1CD', floorShadow: '#BBBAA3',
    crate: '#C29363', crateGrain: '#856044', skill: '#597659', skillOff: '#9A785D',
  },
  screen: { width: 480, height: 800 },
  layout: {
    headerY: 328, titleX: 31, titleWidth: 302, titleHeight: 62, summaryY: 257, railY: 230,
    boardY: 19, boardW: 440, boardH: 396, gridW: 410, gridH: 372, trayInset: 5,
    maxCell: 94, detailedCell: 48, cellGap: 6, tokenGap: 10, shadowOffset: 4, railHeight: 8,
    stepsY: -195, messageY: -231, messageW: 432, messageH: 34,
    actionY: -283, actionOffset: 109, actionW: 206, actionH: 60,
    footerY: -355, footerW: 78, footerH: 58, footerGap: 10, skillW: 62, messageMs: 2200,
    headerButtonX: -174, headerButtonW: 80, headerButtonH: 64, safeMargin: 9,
  },
  size: { title: 44, action: 20, body: 18, small: 16, glyphStroke: 2.7 },
  radius: { board: 32, tray: 22, button: 22, cell: 10, token: 13, dot: 4 },
  audio: {
    width: 378, height: 362, smallHeight: 60, overlayOpacity: 58,
    titleY: 140, titleWidth: 200, channelToggleY: 70, channelToggleX: 76, channelToggleWidth: 144,
    musicY: 5, effectsY: -60, actionsY: -130,
    labelX: -106, labelWidth: 100, percentX: 40, percentWidth: 48, minusX: -22, plusX: 102,
    actionOffset: 72, actionWidth: 130,
  },
  home: {
    titleY: 192, subtitleY: 141, heroY: 42, heroSize: 138, titleW: 424, titleH: 58,
    menuY: -89, menuGap: 72, buttonW: 282, buttonH: 60, statusY: -319, statusW: 408, statusH: 42,
  },
  reading: { opacity: 235, homeStatusW: 250, lineH: 28, stepsW: 330 },
  boardCamera: { threshold: 9, minCell: 49, dragThreshold: 12, maxZoom: 2.6 },
  roads: { stroke: '#9DBA97', bend: '#55795A', width: 0.19, corner: 0.08 },
  wordmark: { outline: 2, shadow: '#718166', light: '#FFF9E6', leading: '#375B46', accent: '#795331',
    leaf: '#6A8958', leafLight: '#C4D19A', tilts: [-3, 3], iconX: -28 },
  nav: { outline: '#5A694B', roof: '#8BA96F', wall: '#FFF1CE', glow: '#FFEB9E', glowOff: '#DCE0CF',
    glass: '#F2C96F', glassOff: '#B3BCA5', base: '#7F815E', diameter: 46, iconHeight: 45 },
  confirm: { width: 376, height: 228, titleY: 68, messageY: 18, buttonY: -65, buttonX: 79, buttonW: 142, rowH: 52 },
  assist: { width: 400, height: 348, titleY: 130, artY: 63, artSpacing: 68, animalSize: 50,
    leadY: -1, detailY: -64, lineH: 56, lineGap: 23, inset: 26, buttonY: -127, buttonX: 85,
    buttonW: 154, buttonH: 56, open: 0.22, close: 0.15, fromScale: 0.97,
    hintPositions: { title: 107, lead: 42, detail: -25, button: -102 } },
  forest: {
    bands: 32, bleed: 360, reducedRate: 0.58, slowP95: 33.3, slowWindows: 2,
    clouds: [
      { x: -153, y: 340, period: 21, travel: 31, phase: 2.2 },
      { x: 39, y: 373, period: 26, travel: -27, phase: 7 },
    ],
    plants: [
      { x: -199, y: -325, period: 4.8, angle: 6, phase: 0.9 },
      { x: 198, y: -281, period: 6.3, angle: 5, phase: 2.1 },
      { x: -228, y: 185, period: 5.5, angle: 3, phase: 1.6 },
    ],
    ridges: [
      { x: -179, y: -275, w: 283, h: 129 }, { x: 220, y: -315, w: 274, h: 155 },
    ],
    distantTrees: [
      { x: -225, y: -170, s: 31 }, { x: -192, y: -193, s: 21 }, { x: -271, y: -163, s: 36 },
      { x: 233, y: -146, s: 30 }, { x: 263, y: -158, s: 36 }, { x: 210, y: -177, s: 18 },
    ],
    path: {
      edge: {
        start: [-196, -760],
        curves: [[-245, -500, -110, -405, -60, -349], [-14, -295, 54, -287, 106, -277],
          [47, -297, 34, -335, 6, -381], [-26, -442, 22, -547, 98, -760]],
      },
      inset: {
        start: [-180, -760],
        curves: [[-228, -503, -99, -411, -54, -355], [-12, -302, 47, -293, 86, -283],
          [48, -301, 32, -327, 13, -371], [-17, -448, 25, -551, 82, -760]],
      },
    },
    specks: [
      [-204, -260, 3], [-188, -274, 2], [-220, -273, 2], [-146, -357, 3], [-158, -365, 2],
      [176, -308, 3], [188, -315, 2], [219, -349, 3], [230, -359, 2], [133, -387, 3], [150, -382, 2],
    ],
    flowers: [[-191, -321], [-211, -334], [206, -302], [225, -322]],
  },
  token: {
    haloPadding: 3, normalScale: 0.91, homeScale: 0.54, arrowY: -0.43,
    homeX: 0.19, homeY: -0.22, homeGlow: 0.25,
    arrowRadius: 0.14, arrowFrame: 0.19, houseScale: 0.94,
  },
  teaching: { x: -6, width: 104, height: 28 },
  details: { frameBevel: 6, terrainLip: 2, houseShadow: { y: -0.34, w: 0.44, h: 0.075 },
    animalShadow: { y: -0.30, w: 0.40, h: 0.085 } },
  idle: { eyeHeight: 0.04, squirrelFace: 0.065, blinkStart: 1.25, blinkOffset: 0.43,
    blinkPeriod: 3.4, blinkVariance: 0.39, blinkClose: 0.085, blinkOpen: 0.13, blinkScale: 0.13, reducedCount: 2,
    breathPeriod: 2.9, breathVariance: 0.25, breathOffset: 0.27, breathWidth: 0.99, breathHeight: 1.027,
    head: { angle: 3.3, angleSpread: 0.5, returnRatio: 0.53, first: 1.1, sweep: 1.18, settle: 0.86,
      wait: 2.7, waitSpread: 0.38, phase: 0.51, start: 0.73, moveSettle: 0.1 } },
  terrain: {
    portal: { label: '传送', fill: '#E2E9F4', ink: '#485C83' },
    spring: { label: '弹簧', fill: '#F7E8BF', ink: '#6B552A' },
    mud: { label: '泥沟', fill: '#D4DBC9', ink: '#405A36' },
    turn: { label: '转纹', fill: '#E8DFEF', ink: '#684877' },
    fork: { label: '分岔', fill: '#DAEBDA', ink: '#3C6652' },
    gate: { wood: '#8E5E42', open: '#63864B', closed: '#957348', lock: '#F4CA77',
      wash: '#FFE5AB', accent: '#669975', dim: 150, badge: 0.28, badgeFont: 12, fade: 0.24, cageAngle: -12 },
    marker: 0.28, markerRadius: 0.15, markerFont: 0.22, markerMinFont: 10, iconStroke: 0.05,
  },
  skills: { holdMs: 420, moveThreshold: 12, jumpTime: 0.13, jumpHeight: 0.53, breakTime: 0.15,
    markerSize: 0.29, markerOffset: 0.36, markerFont: 12, line: 3, previewRadius: 0.26, crateSize: 0.73 },
  motion: { slide: 0.16, press: 0.08, pulse: 0.62, fade: 0.2, pressScale: 0.97, pulseScale: 0.96, disabledOpacity: 130,
    floorEntry: 0.12, floorExit: 0.18, floorPulse: 0.08, floorSquash: 0.86, portalScale: 0.50,
    turn: 0.22 },
} as const;

export const PIECES: Record<Kind, { fill: string; well: string; stroke: string; face: string }> = {
  a: { fill: '#F4DBA6', well: '#FCF1D9', stroke: '#674938', face: '#E8AF91' },
  b: { fill: '#BDD9E8', well: '#E8F2F7', stroke: '#3E5866', face: '#D8E9EA' },
  c: { fill: '#EDCBD4', well: '#F8EAF0', stroke: '#774655', face: '#F9E6D7' },
  d: { fill: '#DDB08B', well: '#FBEDDA', stroke: '#704838', face: '#F4D4A7' },
};

export const DIRECTIONS: Record<Direction, number> = {
  '>': 0, '^': 90, '<': 180, v: 270, '↗': 45, '↘': 315, '↙': 225, '↖': 135,
};
