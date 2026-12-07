(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  var CANVAS_WIDTH = 1280;
  var CANVAS_HEIGHT = 720;

  var PITCH = {
    x: 118,
    y: 96,
    w: 1044,
    h: 536,
    cx: 118 + 1044 / 2,
    cy: 96 + 536 / 2,
    centerRadius: 72,
    penaltyW: 158,
    penaltyH: 296,
    goalBoxW: 58,
    goalBoxH: 176,
    penaltySpotDist: 108,
    cornerRadius: 20,
    goalDepth: 42,
    goalWidth: 152,
    goalHeight: 36,
    postRadius: 5.5
  };

  PITCH.right = PITCH.x + PITCH.w;
  PITCH.bottom = PITCH.y + PITCH.h;
  PITCH.goalTop = PITCH.cy - PITCH.goalWidth / 2;
  PITCH.goalBottom = PITCH.cy + PITCH.goalWidth / 2;

  var TEAMS = {
    home: {
      id: 'home',
      name: 'SOLAR VIXENS',
      shortName: 'SLV',
      attackDir: 1,
      primary: '#ff6a2b',
      secondary: '#ffd166',
      trim: '#3a1408',
      gkPrimary: '#f5b82e',
      gkTrim: '#3d2404',
      glow: 'rgba(255, 134, 62, 0.55)',
      bannerBg: 'rgba(255, 106, 43, 0.24)'
    },
    away: {
      id: 'away',
      name: 'COBALT OWLS',
      shortName: 'CBO',
      attackDir: -1,
      primary: '#1cc6ff',
      secondary: '#9ef2ff',
      trim: '#06263a',
      gkPrimary: '#4be3a4',
      gkTrim: '#073424',
      glow: 'rgba(28, 198, 255, 0.55)',
      bannerBg: 'rgba(28, 198, 255, 0.24)'
    }
  };

  var MATCH = {
    durationSeconds: 180,
    goalCelebrationSeconds: 2.35,
    kickoffDelaySeconds: 0.45
  };

  var PHYSICS = {
    playerRadius: 16,
    ballRadius: 8.5,
    playerBaseSpeed: 214,
    playerSprintSpeed: 304,
    playerExhaustedSpeed: 152,
    playerAccel: 1380,
    playerFriction: 10.5,
    dribbleSpeedFactor: 0.91,
    gkSpeed: 158,
    gkDiveSpeed: 238,
    staminaMax: 100,
    staminaDrainPerSec: 34,
    staminaRegenIdle: 28,
    staminaRegenMove: 13,
    staminaExhaustRecover: 24,
    controlDist: 25,
    kickReach: 34,
    stealReach: 30,
    stealCooldown: 0.55,
    trapPauseDuration: 0.14,
    chargeMinTime: 0.05,
    chargeMaxTime: 0.95,
    shotMinSpeed: 470,
    shotMaxSpeed: 820,
    chipThreshold: 0.42,
    passMinSpeed: 360,
    passMaxSpeed: 640,
    ballGroundDrag: 1.55,
    ballAirDrag: 0.42,
    ballGravity: 540,
    ballBounceRestitution: 0.56,
    ballWallRestitution: 0.72,
    ballStopSpeed: 6
  };

  // Relative positions in [0..1] across pitch width/height for Home (attacking right).
  // Away mirrors horizontally around center.
  var FORMATIONS = [
    { role: 'GK', number: 1, rx: 0.042, ry: 0.50 },
    { role: 'DEF', number: 4, rx: 0.23, ry: 0.50 },
    { role: 'WING_TOP', number: 7, rx: 0.37, ry: 0.23 },
    { role: 'WING_BOT', number: 10, rx: 0.37, ry: 0.77 },
    { role: 'FWD', number: 9, rx: 0.478, ry: 0.50 }
  ];

  var COLORS = {
    bgDark: '#060d15',
    stadiumWall: '#0c1b29',
    turfA: '#0f4c2b',
    turfB: '#135933',
    turfEdge: '#0a361e',
    line: 'rgba(236, 255, 245, 0.90)',
    lineGlow: 'rgba(130, 255, 200, 0.24)',
    floodlight: 'rgba(255, 224, 138, 0.22)',
    floodlightBulb: '#fff3c4',
    captainGold: '#ffd95e',
    staminaGood: '#5ef29d',
    staminaMid: '#ffd166',
    staminaLow: '#ff5d5d',
    netLine: 'rgba(215, 245, 238, 0.34)',
    postMetal: '#eaf6f8'
  };

  NP.CONFIG = {
    CANVAS_WIDTH: CANVAS_WIDTH,
    CANVAS_HEIGHT: CANVAS_HEIGHT,
    PITCH: PITCH,
    TEAMS: TEAMS,
    MATCH: MATCH,
    PHYSICS: PHYSICS,
    FORMATIONS: FORMATIONS,
    COLORS: COLORS
  };
})();
