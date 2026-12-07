(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function createMatchState(audio) {
    return {
      phase: 'kickoff', // 'kickoff' | 'playing' | 'goal' | 'paused' | 'ended'
      prevPhase: 'playing',
      timeRemaining: NP.CONFIG.MATCH.durationSeconds,
      score: { home: 0, away: 0 },
      kickoffTeam: 'home',
      activePlayerId: 'home-9',
      players: NP.createAllPlayers('home'),
      ball: NP.createBall(),
      audio: audio,
      shotCharge: 0,
      isChargingShot: false,
      shake: 0,
      effects: [],
      celebration: {
        active: false,
        team: 'home',
        scorerNumber: null,
        timer: 0
      },
      stats: {
        home: { shots: 0, shotsOnTarget: 0, passes: 0, possessionTime: 0 },
        away: { shots: 0, shotsOnTarget: 0, passes: 0, possessionTime: 0 }
      },
      shotMode: null,
      elapsedTime: 0
    };
  }

  function spawnGoalSparks(state, scoringTeam) {
    var p = NP.CONFIG.PITCH;
    var team = NP.CONFIG.TEAMS[scoringTeam];
    var gx = scoringTeam === 'home' ? p.right - 8 : p.x + 8;
    var gy = p.cy;
    for (var i = 0; i < 34; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 90 + Math.random() * 260;
      state.effects.push({
        type: 'spark',
        x: gx,
        y: gy + (Math.random() - 0.5) * 90,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.8 + Math.random() * 3.4,
        color: i % 3 === 0 ? '#ffe484' : (i % 2 === 0 ? team.primary : team.secondary),
        ttl: 0.8 + Math.random() * 0.9,
        maxTtl: 1.7
      });
    }
  }

  function boot() {
    var canvas = document.getElementById('pitch-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var cfg = NP.CONFIG;
    var audio = NP.createAudioEngine();
    var state = createMatchState(audio);

    function startNewMatch() {
      state.shotMode = null;
      state.phase = 'kickoff';
      state.timeRemaining = cfg.MATCH.durationSeconds;
      state.score.home = 0;
      state.score.away = 0;
      state.kickoffTeam = 'home';
      state.activePlayerId = 'home-9';
      state.shotCharge = 0;
      state.isChargingShot = false;
      state.shake = 0;
      state.effects = [];
      state.celebration = { active: false, team: 'home', scorerNumber: null, timer: 0 };
      state.stats.home = { shots: 0, shotsOnTarget: 0, passes: 0, possessionTime: 0 };
      state.stats.away = { shots: 0, shotsOnTarget: 0, passes: 0, possessionTime: 0 };
      NP.resetBall(state.ball);
      NP.resetPlayersForKickoff(state.players, 'home');
      input.clearTransient();
      audio.playWhistle('kickoff');
    }

    function togglePause() {
      if (state.shotMode) return;
      if (state.phase === 'playing' || state.phase === 'kickoff') {
        state.prevPhase = state.phase;
        state.phase = 'paused';
      } else if (state.phase === 'paused') {
        state.phase = state.prevPhase || 'playing';
      }
    }

    function onGoalScored(scoringTeam) {
      if (state.phase !== 'playing') return;
      state.score[scoringTeam] += 1;
      state.phase = 'goal';
      state.isChargingShot = false;
      state.shotCharge = 0;
      state.shake = 9;
      state.kickoffTeam = scoringTeam === 'home' ? 'away' : 'home';
      state.celebration = {
        active: true,
        team: scoringTeam,
        scorerNumber: state.ball.lastTouchTeam === scoringTeam ? state.ball.lastTouchNumber : null,
        timer: cfg.MATCH.goalCelebrationSeconds
      };
      spawnGoalSparks(state, scoringTeam);
      audio.playGoalCheer();
    }

    var input = NP.createInputController(canvas, {
      onInteract: function () {
        audio.unlock();
      },
      onTogglePause: togglePause,
      onToggleMute: function () {
        audio.toggleMute();
      },
      onRestart: startNewMatch
    });

    // Apply ?shot=start|play|end preset if requested
    var shotMode = NP.getShotMode();
    if (shotMode) {
      NP.applyShotPreset(state, shotMode);
    }

    // Expose read-only test handle for local verification
    window.__NEON_PITCH_STATE__ = state;

    function updateEffects(dt) {
      for (var i = state.effects.length - 1; i >= 0; i--) {
        var ef = state.effects[i];
        ef.ttl -= dt;
        if (ef.type === 'spark') {
          ef.x += ef.vx * dt;
          ef.y += ef.vy * dt;
          ef.vx *= Math.exp(-2.2 * dt);
          ef.vy *= Math.exp(-2.2 * dt);
        }
        if (ef.ttl <= 0) {
          state.effects.splice(i, 1);
        }
      }
      if (state.shake > 0) {
        state.shake = Math.max(0, state.shake - dt * 24);
      }
    }

    function step(dt) {
      state.elapsedTime += dt;

      // Frozen screenshot preset stays deterministic until user presses R
      if (state.shotMode) {
        return;
      }

      updateEffects(dt);

      if (state.phase === 'paused' || state.phase === 'ended') {
        return;
      }

      if (state.phase === 'kickoff') {
        var mv = input.getMoveVector();
        var userActed = Math.hypot(mv.x, mv.y) > 0.1 || input.isShootHeld() || state.kickoffTeam === 'away';
        if (userActed) {
          state.phase = 'playing';
          audio.playWhistle('kickoff');
        } else {
          // Check pass key or mouse click to kick off immediately
          var kickPass = input.consumePass();
          var kickClick = input.consumeClick();
          if (kickPass || kickClick) {
            state.phase = 'playing';
            audio.playWhistle('kickoff');
            var active = NP.getPlayerById(state.players, state.activePlayerId);
            if (active) {
              var mate = NP.findBestPassTarget(active, state.players, 1, 0, kickClick);
              if (mate) NP.performPass(active, mate, state);
            }
          } else {
            return;
          }
        }
      }

      if (state.phase === 'goal') {
        NP.updateBall(state.ball, dt, audio, null);
        state.celebration.timer -= dt;
        if (state.celebration.timer <= 0) {
          state.celebration.active = false;
          state.phase = 'kickoff';
          state.activePlayerId = 'home-9';
          NP.resetBall(state.ball);
          NP.resetPlayersForKickoff(state.players, state.kickoffTeam);
          input.clearTransient();
        }
        return;
      }

      // Live match play
      state.timeRemaining = Math.max(0, state.timeRemaining - dt);
      NP.updatePlayers(state, input, dt);
      NP.updateBall(state.ball, dt, audio, onGoalScored);

      if (state.timeRemaining <= 0 && state.phase === 'playing') {
        state.phase = 'ended';
        state.isChargingShot = false;
        state.shotCharge = 0;
        audio.playWhistle('fulltime');
      }
    }

    function render() {
      ctx.save();
      if (state.shake > 0.2) {
        var sx = (Math.random() - 0.5) * state.shake;
        var sy = (Math.random() - 0.5) * state.shake;
        ctx.translate(sx, sy);
      }

      NP.renderPitch(ctx, state.elapsedTime, state.celebration);
      NP.renderEffects(ctx, state.effects);
      NP.renderPlayers(ctx, state, state.elapsedTime, input.getHoverPoint());
      NP.renderBall(ctx, state.ball);
      NP.renderStadiumLighting(ctx, state.elapsedTime, state.celebration);

      ctx.restore();

      NP.renderHud(ctx, state, state.elapsedTime);
    }

    var lastTime = performance.now();
    function frame(now) {
      var rawDt = (now - lastTime) / 1000;
      lastTime = now;
      var dt = Math.min(0.05, Math.max(0.001, rawDt));
      step(dt);
      render();
      requestAnimationFrame(frame);
    }

    render();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
