(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function getShotMode() {
    var search = window.location.search || '';
    var match = /[?&]shot=([a-zA-Z0-9_-]+)/.exec(search);
    if (!match) return null;
    var mode = match[1].toLowerCase();
    if (mode === 'start' || mode === 'play' || mode === 'end') return mode;
    return null;
  }

  function placePlayer(players, id, x, y, facing, stamina, extra) {
    var pl = NP.getPlayerById(players, id);
    if (!pl) return;
    pl.x = x;
    pl.y = y;
    pl.vx = 0;
    pl.vy = 0;
    pl.facing = facing;
    if (typeof stamina === 'number') pl.stamina = stamina;
    if (extra) {
      for (var k in extra) {
        pl[k] = extra[k];
      }
    }
  }

  function applyShotPreset(state, mode) {
    var p = NP.CONFIG.PITCH;
    state.shotMode = mode;
    state.effects = [];
    state.celebration = { active: false, team: 'home', scorerNumber: null, timer: 0 };
    state.isChargingShot = false;
    state.shotCharge = 0;
    state.shake = 0;

    if (mode === 'start') {
      state.phase = 'kickoff';
      state.timeRemaining = NP.CONFIG.MATCH.durationSeconds;
      state.score.home = 0;
      state.score.away = 0;
      state.activePlayerId = 'home-9';
      NP.resetBall(state.ball);
      NP.resetPlayersForKickoff(state.players, 'home');
      return;
    }

    if (mode === 'play') {
      state.phase = 'playing';
      state.timeRemaining = 102;
      state.score.home = 2;
      state.score.away = 1;
      state.activePlayerId = 'home-9';
      state.stats.home = { shots: 6, shotsOnTarget: 4, passes: 14, possessionTime: 46 };
      state.stats.away = { shots: 4, shotsOnTarget: 2, passes: 11, possessionTime: 32 };

      // Dynamic mid-match attacking surge by Solar Vixens
      placePlayer(state.players, 'home-1', p.x + 32, p.cy + 8, 0.08, 100);
      placePlayer(state.players, 'home-4', p.x + 410, p.cy + 18, -0.05, 84);
      placePlayer(state.players, 'home-7', p.x + 715, p.y + 118, 0.25, 72);
      placePlayer(state.players, 'home-10', p.x + 690, p.bottom - 122, -0.35, 78);
      placePlayer(state.players, 'home-9', p.x + 762, p.cy - 18, -0.22, 62);

      // Cobalt Owls defending & goalkeeper tracking lofted strike
      placePlayer(state.players, 'away-1', p.right - 34, p.cy - 34, Math.PI + 0.18, 100, { diveTimer: 0.2 });
      placePlayer(state.players, 'away-4', p.x + 845, p.cy + 26, Math.PI - 0.35, 68);
      placePlayer(state.players, 'away-7', p.x + 792, p.y + 165, Math.PI - 0.52, 54);
      placePlayer(state.players, 'away-10', p.x + 635, p.bottom - 148, -0.2, 66);
      placePlayer(state.players, 'away-9', p.x + 515, p.cy - 54, Math.PI, 74);

      // Ball flying on a glowing shot trajectory toward the upper corner
      var ball = state.ball;
      ball.ownerId = null;
      ball.x = p.x + 908;
      ball.y = p.cy - 48;
      ball.z = 16;
      ball.vx = 680;
      ball.vy = -120;
      ball.vz = 45;
      ball.lastTouchTeam = 'home';
      ball.lastTouchNumber = 9;
      ball.inGoal = false;
      ball.trail = [];
      for (var i = 0; i < 12; i++) {
        var t = (11 - i) * 0.018;
        ball.trail.push({
          x: ball.x - ball.vx * t,
          y: ball.y - ball.vy * t,
          z: Math.max(0, ball.z - t * 68),
          speed: 690,
          team: 'home'
        });
      }
      ball.passFlash = {
        x1: p.x + 690,
        y1: p.bottom - 122,
        x2: p.x + 762,
        y2: p.cy - 18,
        team: 'home',
        ttl: 0.28,
        maxTtl: 0.42
      };

      state.effects.push({
        type: 'ring',
        x: p.x + 782,
        y: p.cy - 24,
        r: 12,
        maxR: 52,
        color: '#ffd166',
        ttl: 0.16,
        maxTtl: 0.28
      });
      return;
    }

    if (mode === 'end') {
      state.phase = 'ended';
      state.timeRemaining = 0;
      state.score.home = 3;
      state.score.away = 2;
      state.activePlayerId = 'home-9';
      state.stats.home = { shots: 11, shotsOnTarget: 7, passes: 28, possessionTime: 101 };
      state.stats.away = { shots: 7, shotsOnTarget: 4, passes: 22, possessionTime: 79 };

      placePlayer(state.players, 'home-1', p.x + 38, p.cy, 0, 100);
      placePlayer(state.players, 'home-4', p.x + 360, p.cy + 40, 0.1, 76);
      placePlayer(state.players, 'home-7', p.x + 640, p.y + 145, 0.3, 68);
      placePlayer(state.players, 'home-10', p.x + 610, p.bottom - 140, -0.2, 72);
      placePlayer(state.players, 'home-9', p.cx + 150, p.cy - 20, 0.1, 58);

      placePlayer(state.players, 'away-1', p.right - 38, p.cy, Math.PI, 100);
      placePlayer(state.players, 'away-4', p.right - 260, p.cy - 30, Math.PI, 62);
      placePlayer(state.players, 'away-7', p.right - 410, p.y + 160, Math.PI, 55);
      placePlayer(state.players, 'away-10', p.right - 430, p.bottom - 150, Math.PI, 64);
      placePlayer(state.players, 'away-9', p.cx - 80, p.cy + 25, Math.PI, 52);

      NP.resetBall(state.ball);
      state.ball.x = p.cx + 68;
      state.ball.y = p.cy + 14;
    }
  }

  NP.getShotMode = getShotMode;
  NP.applyShotPreset = applyShotPreset;
})();
