(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function formatClock(seconds) {
    var s = Math.max(0, Math.ceil(seconds));
    var mins = Math.floor(s / 60);
    var secs = s % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  function renderEffects(ctx, effects) {
    for (var i = 0; i < effects.length; i++) {
      var ef = effects[i];
      if (ef.ttl <= 0) continue;
      var frac = 1 - ef.ttl / ef.maxTtl;
      ctx.save();
      if (ef.type === 'ring') {
        ctx.strokeStyle = ef.color;
        ctx.globalAlpha = (1 - frac) * 0.85;
        ctx.lineWidth = 2.6 * (1 - frac * 0.5);
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r + (ef.maxR - ef.r) * frac, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ef.type === 'spark') {
        ctx.fillStyle = ef.color;
        ctx.globalAlpha = Math.max(0, 1 - frac);
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.size * (1 - frac * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function renderScoreboard(ctx, state) {
    var cfg = NP.CONFIG;
    var W = cfg.CANVAS_WIDTH;
    var home = cfg.TEAMS.home;
    var away = cfg.TEAMS.away;

    var bw = 476;
    var bh = 54;
    var bx = (W - bw) / 2;
    var by = 14;

    ctx.save();

    // Main broadcast bar
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = 'rgba(7, 17, 28, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 232, 212, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Team color edge bars
    roundRect(ctx, bx + 2, by + 6, 5, bh - 12, 2);
    ctx.fillStyle = home.primary;
    ctx.fill();

    roundRect(ctx, bx + bw - 7, by + 6, 5, bh - 12, 2);
    ctx.fillStyle = away.primary;
    ctx.fill();

    // Home team name & score
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = home.secondary;
    ctx.textAlign = 'left';
    ctx.fillText(home.name, bx + 18, by + 20);

    ctx.font = '600 10px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 240, 245, 0.62)';
    ctx.fillText('HOME · ' + home.shortName, bx + 18, by + 37);

    // Home score box
    roundRect(ctx, bx + 150, by + 9, 40, 36, 7);
    ctx.fillStyle = 'rgba(255, 106, 43, 0.22)';
    ctx.fill();
    ctx.strokeStyle = home.primary;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '800 24px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.score.home), bx + 170, by + 28);

    // Center clock pill
    roundRect(ctx, bx + 198, by + 6, 80, 42, 8);
    ctx.fillStyle = 'rgba(15, 32, 48, 0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = '800 20px "Courier New", Consolas, monospace';
    ctx.fillStyle = state.timeRemaining <= 15 && state.phase === 'playing' ? '#ff7b7b' : '#fff7d6';
    ctx.textAlign = 'center';
    ctx.fillText(formatClock(state.timeRemaining), bx + 238, by + 22);

    var phaseText = 'LIVE';
    var phaseColor = '#66f2aa';
    if (state.phase === 'kickoff') {
      phaseText = 'KICKOFF';
      phaseColor = '#ffd166';
    } else if (state.phase === 'goal') {
      phaseText = 'GOAL!';
      phaseColor = '#ffe484';
    } else if (state.phase === 'paused') {
      phaseText = 'PAUSED';
      phaseColor = '#a8c6d8';
    } else if (state.phase === 'ended') {
      phaseText = 'FULL TIME';
      phaseColor = '#8ceeff';
    }
    ctx.font = '700 9.5px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = phaseColor;
    ctx.fillText(phaseText, bx + 238, by + 40);

    // Away score box
    roundRect(ctx, bx + 286, by + 9, 40, 36, 7);
    ctx.fillStyle = 'rgba(28, 198, 255, 0.22)';
    ctx.fill();
    ctx.strokeStyle = away.primary;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '800 24px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.score.away), bx + 306, by + 28);

    // Away team name
    ctx.font = '700 13px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = away.secondary;
    ctx.textAlign = 'right';
    ctx.fillText(away.name, bx + bw - 18, by + 20);

    ctx.font = '600 10px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 240, 245, 0.62)';
    ctx.fillText(away.shortName + ' · AWAY', bx + bw - 18, by + 37);

    // Audio status badge top-right
    var muted = state.audio && state.audio.isMuted();
    roundRect(ctx, W - 122, 22, 98, 28, 7);
    ctx.fillStyle = 'rgba(7, 17, 28, 0.85)';
    ctx.fill();
    ctx.strokeStyle = muted ? 'rgba(255, 110, 110, 0.5)' : 'rgba(110, 240, 185, 0.4)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = '700 11px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = muted ? '#ff8b8b' : '#9ff5d2';
    ctx.textAlign = 'center';
    ctx.fillText(muted ? 'MUTED [M]' : 'AUDIO [M]', W - 73, 36.5);

    ctx.restore();
  }

  function renderBottomBar(ctx, state) {
    var cfg = NP.CONFIG;
    var W = cfg.CANVAS_WIDTH;
    var active = NP.getPlayerById(state.players, state.activePlayerId);

    ctx.save();
    roundRect(ctx, 118, 676, 1044, 34, 9);
    ctx.fillStyle = 'rgba(7, 17, 28, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 210, 195, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Active captain stamina bar
    if (active) {
      var stam = Math.max(0, Math.min(100, active.stamina));
      var frac = stam / 100;
      ctx.font = '700 11px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = '#ffd95e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('CAPTAIN #' + active.number, 134, 693);

      // Bar track
      var trackX = 216;
      var trackY = 687;
      var trackW = 114;
      var trackH = 12;
      roundRect(ctx, trackX, trackY, trackW, trackH, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();

      var barCol = active.exhausted || frac < 0.25
        ? cfg.COLORS.staminaLow
        : frac < 0.55
          ? cfg.COLORS.staminaMid
          : cfg.COLORS.staminaGood;
      if (frac > 0.02) {
        roundRect(ctx, trackX, trackY, Math.max(8, trackW * frac), trackH, 6);
        ctx.fillStyle = barCol;
        ctx.fill();
      }

      ctx.font = '700 10px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = active.exhausted ? '#ff7b7b' : 'rgba(220, 240, 246, 0.78)';
      ctx.fillText(active.exhausted ? 'WINDED' : Math.round(stam) + '%', trackX + trackW + 8, 693);
    }

    // Concise controls hint
    ctx.font = '600 11px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(218, 238, 245, 0.80)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'WASD/Arrows Move  ·  Hold Space Shoot (Low/Chip)  ·  X / Click Pass  ·  Click Mate Switch  ·  Shift Sprint  ·  P Pause  ·  R Restart',
      W - 132,
      693
    );

    ctx.restore();
  }

  function renderKickoffPrompt(ctx, state, time) {
    if (state.phase !== 'kickoff') return;
    var p = NP.CONFIG.PITCH;
    var pulse = 0.72 + 0.28 * Math.sin(time * 4.5);

    ctx.save();
    roundRect(ctx, p.cx - 210, p.y + 20, 420, 34, 17);
    ctx.fillStyle = 'rgba(7, 17, 28, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 217, 94, ' + (0.45 * pulse).toFixed(2) + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '700 12.5px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#fff1be';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KICKOFF — MOVE, PASS (X), OR SHOOT (SPACE) TO START', p.cx, p.y + 37.5);
    ctx.restore();
  }

  function renderGoalBanner(ctx, state, time) {
    if (state.phase !== 'goal' || !state.celebration || !state.celebration.active) return;
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var team = cfg.TEAMS[state.celebration.team];
    var pulse = 1 + 0.04 * Math.sin(time * 16);

    ctx.save();
    ctx.translate(p.cx, p.cy - 10);
    ctx.scale(pulse, pulse);

    roundRect(ctx, -230, -64, 460, 128, 18);
    ctx.fillStyle = 'rgba(7, 16, 26, 0.90)';
    ctx.fill();
    ctx.strokeStyle = team.primary;
    ctx.lineWidth = 3;
    ctx.shadowColor = team.primary;
    ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#fff5cc';
    ctx.shadowColor = team.primary;
    ctx.shadowBlur = 16;
    ctx.fillText('GOAL!', 0, -12);
    ctx.shadowBlur = 0;

    var scorer = state.celebration.scorerNumber ? (' · #' + state.celebration.scorerNumber) : '';
    ctx.font = '700 17px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = team.secondary;
    ctx.fillText(team.name + scorer, 0, 34);

    ctx.restore();
  }

  function renderPauseOverlay(ctx, state) {
    if (state.phase !== 'paused') return;
    var cfg = NP.CONFIG;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 18, 0.56)';
    ctx.fillRect(0, 0, cfg.CANVAS_WIDTH, cfg.CANVAS_HEIGHT);

    var cx = cfg.CANVAS_WIDTH / 2;
    var cy = cfg.CANVAS_HEIGHT / 2;
    roundRect(ctx, cx - 190, cy - 82, 380, 164, 16);
    ctx.fillStyle = 'rgba(8, 19, 31, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 232, 212, 0.48)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 32px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#f4fbff';
    ctx.fillText('MATCH PAUSED', cx, cy - 26);

    ctx.font = '600 14px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#b9d8e6';
    ctx.fillText('Press P to Resume   ·   R to Restart   ·   M to Mute', cx, cy + 28);
    ctx.restore();
  }

  function renderFullTimeOverlay(ctx, state) {
    if (state.phase !== 'ended') return;
    var cfg = NP.CONFIG;
    var home = cfg.TEAMS.home;
    var away = cfg.TEAMS.away;
    var hs = state.score.home;
    var as = state.score.away;

    var verdict = 'MATCH DRAW';
    var verdictColor = '#ffe484';
    var accentColor = 'rgba(255, 224, 130, 0.62)';
    if (hs > as) {
      verdict = home.name + ' WIN!';
      verdictColor = home.secondary;
      accentColor = home.primary;
    } else if (as > hs) {
      verdict = away.name + ' WIN!';
      verdictColor = away.secondary;
      accentColor = away.primary;
    }

    var totalPoss = (state.stats.home.possessionTime + state.stats.away.possessionTime) || 1;
    var homePoss = Math.round((state.stats.home.possessionTime / totalPoss) * 100);
    var awayPoss = 100 - homePoss;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 10, 18, 0.62)';
    ctx.fillRect(0, 0, cfg.CANVAS_WIDTH, cfg.CANVAS_HEIGHT);

    var cx = cfg.CANVAS_WIDTH / 2;
    var cy = cfg.CANVAS_HEIGHT / 2 + 8;
    var cw = 540;
    var ch = 368;
    var x0 = cx - cw / 2;
    var y0 = cy - ch / 2;

    roundRect(ctx, x0, y0, cw, ch, 18);
    ctx.fillStyle = 'rgba(8, 18, 30, 0.95)';
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 12px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(180, 224, 232, 0.78)';
    ctx.fillText('FULL TIME WHISTLE · 3:00 COMPLETE', cx, y0 + 28);

    ctx.font = '900 34px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = verdictColor;
    ctx.fillText(verdict, cx, y0 + 66);

    // Big score block
    roundRect(ctx, x0 + 38, y0 + 96, cw - 76, 74, 12);
    ctx.fillStyle = 'rgba(16, 33, 49, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '800 17px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = home.secondary;
    ctx.textAlign = 'left';
    ctx.fillText(home.name, x0 + 58, y0 + 133);

    ctx.fillStyle = away.secondary;
    ctx.textAlign = 'right';
    ctx.fillText(away.name, x0 + cw - 58, y0 + 133);

    ctx.font = '900 40px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(hs + '  -  ' + as, cx, y0 + 134);

    // Match statistics rows
    var rows = [
      { label: 'SHOTS', h: String(state.stats.home.shots), a: String(state.stats.away.shots) },
      { label: 'ON TARGET', h: String(state.stats.home.shotsOnTarget), a: String(state.stats.away.shotsOnTarget) },
      { label: 'PASSES', h: String(state.stats.home.passes), a: String(state.stats.away.passes) },
      { label: 'POSSESSION', h: homePoss + '%', a: awayPoss + '%' }
    ];

    for (var i = 0; i < rows.length; i++) {
      var ry = y0 + 200 + i * 28;
      var row = rows[i];

      ctx.font = '700 14px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(row.h, x0 + 82, ry);

      ctx.font = '700 11.5px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(195, 224, 236, 0.72)';
      ctx.textAlign = 'center';
      ctx.fillText(row.label, cx, ry);

      ctx.font = '700 14px "Trebuchet MS", system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(row.a, x0 + cw - 82, ry);
    }

    // Restart pill
    roundRect(ctx, cx - 134, y0 + ch - 52, 268, 36, 18);
    ctx.fillStyle = 'rgba(255, 217, 94, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#ffd95e';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = '800 14px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#fff5cc';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS R TO PLAY AGAIN', cx, y0 + ch - 33.5);

    ctx.restore();
  }

  function renderHud(ctx, state, time) {
    renderKickoffPrompt(ctx, state, time);
    renderGoalBanner(ctx, state, time);
    renderPauseOverlay(ctx, state);
    renderFullTimeOverlay(ctx, state);
    renderScoreboard(ctx, state);
    renderBottomBar(ctx, state);
  }

  NP.renderEffects = renderEffects;
  NP.renderHud = renderHud;
})();
