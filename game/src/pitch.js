(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function createCrowdDots() {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var dots = [];
    var seed = 1337;

    function nextRand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // Top stands (above pitch, below scoreboard space)
    for (var row = 0; row < 3; row++) {
      var y = 30 + row * 18;
      for (var x = 132; x <= 1148; x += 15) {
        if (x > 420 && x < 860 && row < 2) continue;
        var r = nextRand();
        dots.push({
          x: x + (r - 0.5) * 6,
          y: y + (nextRand() - 0.5) * 4,
          teamBias: x < p.cx ? 'home' : 'away',
          phase: nextRand() * Math.PI * 2,
          size: 2.2 + nextRand() * 1.4
        });
      }
    }

    // Bottom stands
    for (var brow = 0; brow < 2; brow++) {
      var by = p.bottom + 24 + brow * 18;
      for (var bx = 132; bx <= 1148; bx += 16) {
        var br = nextRand();
        dots.push({
          x: bx + (br - 0.5) * 6,
          y: by + (nextRand() - 0.5) * 4,
          teamBias: bx < p.cx ? 'home' : 'away',
          phase: nextRand() * Math.PI * 2,
          size: 2.2 + nextRand() * 1.4
        });
      }
    }

    // Left & right side stands (above and below goals)
    var sides = [
      { xBase: 22, team: 'home' },
      { xBase: 42, team: 'home' },
      { xBase: 1238, team: 'away' },
      { xBase: 1258, team: 'away' }
    ];
    for (var s = 0; s < sides.length; s++) {
      var side = sides[s];
      for (var sy = p.y + 12; sy <= p.bottom - 12; sy += 16) {
        if (sy > p.goalTop - 22 && sy < p.goalBottom + 22) continue;
        dots.push({
          x: side.xBase + (nextRand() - 0.5) * 5,
          y: sy + (nextRand() - 0.5) * 5,
          teamBias: side.team,
          phase: nextRand() * Math.PI * 2,
          size: 2.2 + nextRand() * 1.4
        });
      }
    }

    return dots;
  }

  var crowdDots = null;

  function drawStadiumAndCrowd(ctx, time, celebration) {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var W = cfg.CANVAS_WIDTH;
    var H = cfg.CANVAS_HEIGHT;

    if (!crowdDots) {
      crowdDots = createCrowdDots();
    }

    // Deep night backdrop
    var bgGrad = ctx.createRadialGradient(p.cx, p.cy, 120, p.cx, p.cy, 780);
    bgGrad.addColorStop(0, '#0c2131');
    bgGrad.addColorStop(1, '#040910');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Bleacher terraces
    ctx.fillStyle = '#091522';
    ctx.fillRect(108, 16, 1064, 66);
    ctx.fillRect(108, p.bottom + 12, 1064, 52);
    ctx.fillRect(10, p.y - 6, 56, p.h + 12);
    ctx.fillRect(W - 66, p.y - 6, 56, p.h + 12);

    // Subtle neon stadium rail trim
    var railColor = 'rgba(84, 214, 182, 0.25)';
    if (celebration && celebration.active) {
      var teamObj = cfg.TEAMS[celebration.team];
      var pulse = 0.55 + 0.45 * Math.sin(time * 14);
      railColor = teamObj.id === 'home'
        ? 'rgba(255, 164, 72, ' + (0.45 + pulse * 0.45).toFixed(2) + ')'
        : 'rgba(68, 224, 255, ' + (0.45 + pulse * 0.45).toFixed(2) + ')';
    }
    ctx.strokeStyle = railColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 16, p.y - 16, p.w + 32, p.h + 32);

    // Crowd spectators
    var cheerActive = celebration && celebration.active;
    var cheerTeam = cheerActive ? cfg.TEAMS[celebration.team] : null;
    for (var i = 0; i < crowdDots.length; i++) {
      var d = crowdDots[i];
      var bounce = 0;
      var alpha = 0.34;
      var color = d.teamBias === 'home' ? '#c86842' : '#3d8db3';

      if (cheerActive) {
        var wave = Math.sin(time * 12 + d.phase);
        bounce = Math.abs(wave) * -4.2;
        alpha = 0.65 + 0.35 * Math.max(0, wave);
        color = (i % 3 === 0) ? '#ffe484' : cheerTeam.primary;
      } else {
        alpha = 0.28 + 0.12 * Math.sin(time * 2.1 + d.phase);
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(d.x, d.y + bounce, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Celebration stadium light flashes in stands
    if (cheerActive) {
      var glowCol = cheerTeam.id === 'home' ? 'rgba(255, 168, 76, 0.20)' : 'rgba(56, 218, 255, 0.20)';
      var flashAlpha = 0.5 + 0.5 * Math.sin(time * 11);
      ctx.save();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = glowCol;
      ctx.fillRect(108, 16, 1064, 66);
      ctx.fillRect(108, p.bottom + 12, 1064, 52);
      ctx.restore();
    }
  }

  function drawTurfAndLines(ctx) {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var col = cfg.COLORS;

    // Outer turf apron
    ctx.fillStyle = col.turfEdge;
    ctx.fillRect(p.x - 12, p.y - 12, p.w + 24, p.h + 24);

    // Mowed vertical turf stripes
    var stripeCount = 12;
    var stripeW = p.w / stripeCount;
    for (var i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? col.turfA : col.turfB;
      ctx.fillRect(p.x + i * stripeW, p.y, stripeW + 0.5, p.h);
    }

    // Subtle stadium lighting pool in center of pitch
    var pitchGlow = ctx.createRadialGradient(p.cx, p.cy, 60, p.cx, p.cy, p.w * 0.62);
    pitchGlow.addColorStop(0, 'rgba(195, 255, 210, 0.08)');
    pitchGlow.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
    pitchGlow.addColorStop(1, 'rgba(0, 12, 10, 0.26)');
    ctx.fillStyle = pitchGlow;
    ctx.fillRect(p.x, p.y, p.w, p.h);

    // Crisp neon-softened white pitch lines
    ctx.save();
    ctx.strokeStyle = col.line;
    ctx.fillStyle = col.line;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = col.lineGlow;
    ctx.shadowBlur = 7;

    // Outer boundary
    ctx.strokeRect(p.x, p.y, p.w, p.h);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(p.cx, p.y);
    ctx.lineTo(p.cx, p.bottom);
    ctx.stroke();

    // Center circle & center spot
    ctx.beginPath();
    ctx.arc(p.cx, p.cy, p.centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p.cx, p.cy, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Left penalty area, 6-yard box, penalty spot & arc
    var penTop = p.cy - p.penaltyH / 2;
    var boxTop = p.cy - p.goalBoxH / 2;
    ctx.strokeRect(p.x, penTop, p.penaltyW, p.penaltyH);
    ctx.strokeRect(p.x, boxTop, p.goalBoxW, p.goalBoxH);

    var leftSpotX = p.x + p.penaltySpotDist;
    ctx.beginPath();
    ctx.arc(leftSpotX, p.cy, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(leftSpotX, p.cy, 64, -0.66, 0.66);
    ctx.stroke();

    // Right penalty area, 6-yard box, penalty spot & arc
    ctx.strokeRect(p.right - p.penaltyW, penTop, p.penaltyW, p.penaltyH);
    ctx.strokeRect(p.right - p.goalBoxW, boxTop, p.goalBoxW, p.goalBoxH);

    var rightSpotX = p.right - p.penaltySpotDist;
    ctx.beginPath();
    ctx.arc(rightSpotX, p.cy, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(rightSpotX, p.cy, 64, Math.PI - 0.66, Math.PI + 0.66);
    ctx.stroke();

    // Corner arcs
    var cr = p.cornerRadius;
    ctx.beginPath();
    ctx.arc(p.x, p.y, cr, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.right, p.y, cr, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.right, p.bottom, cr, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.bottom, cr, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    // Corner flags
    var corners = [
      { x: p.x, y: p.y, dx: 1, dy: 1 },
      { x: p.right, y: p.y, dx: -1, dy: 1 },
      { x: p.right, y: p.bottom, dx: -1, dy: -1 },
      { x: p.x, y: p.bottom, dx: 1, dy: -1 }
    ];
    for (var c = 0; c < corners.length; c++) {
      var k = corners[c];
      ctx.fillStyle = '#ffe169';
      ctx.beginPath();
      ctx.arc(k.x, k.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c === 0 || c === 3 ? cfg.TEAMS.home.primary : cfg.TEAMS.away.primary;
      ctx.beginPath();
      ctx.moveTo(k.x, k.y);
      ctx.lineTo(k.x - k.dx * 11, k.y - k.dy * 4);
      ctx.lineTo(k.x - k.dx * 3, k.y - k.dy * 11);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawSingleGoal(ctx, side, time, celebration) {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var col = cfg.COLORS;
    var isLeft = side === 'left';
    var gx = isLeft ? p.x - p.goalDepth : p.right;
    var gy = p.goalTop;
    var gw = p.goalDepth;
    var gh = p.goalWidth;

    // Goal scored flash if this goal was just scored into
    var scoredHere = celebration && celebration.active && (
      (isLeft && celebration.team === 'away') || (!isLeft && celebration.team === 'home')
    );

    ctx.save();

    // Dark recessed goal mouth floor
    ctx.fillStyle = scoredHere ? 'rgba(255, 224, 120, 0.22)' : 'rgba(6, 18, 24, 0.68)';
    ctx.fillRect(gx, gy, gw, gh);

    // Netting mesh
    ctx.strokeStyle = scoredHere ? 'rgba(255, 238, 168, 0.72)' : col.netLine;
    ctx.lineWidth = 1;
    var step = 12;
    var ripple = scoredHere ? Math.sin(time * 24) * 2.5 : 0;

    ctx.beginPath();
    for (var nx = gx + step; nx < gx + gw; nx += step) {
      ctx.moveTo(nx + ripple * 0.4, gy);
      ctx.lineTo(nx - ripple * 0.4, gy + gh);
    }
    for (var ny = gy + step; ny < gy + gh; ny += step) {
      ctx.moveTo(gx, ny);
      ctx.lineTo(gx + gw, ny + ripple * 0.35);
    }
    ctx.stroke();

    // Outer frame (back & side bars)
    ctx.strokeStyle = isLeft ? cfg.TEAMS.home.secondary : cfg.TEAMS.away.secondary;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (isLeft) {
      ctx.moveTo(p.x, gy);
      ctx.lineTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.lineTo(p.x, gy + gh);
    } else {
      ctx.moveTo(p.right, gy);
      ctx.lineTo(gx + gw, gy);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.lineTo(p.right, gy + gh);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Metallic posts
    var postX = isLeft ? p.x : p.right;
    ctx.fillStyle = col.postMetal;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.65)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(postX, gy, p.postRadius, 0, Math.PI * 2);
    ctx.arc(postX, gy + gh, p.postRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFloodlights(ctx, celebration, time) {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var towers = [
      { x: p.x - 36, y: p.y - 34, tx: p.x + 170, ty: p.y + 130 },
      { x: p.right + 36, y: p.y - 34, tx: p.right - 170, ty: p.y + 130 },
      { x: p.x - 36, y: p.bottom + 34, tx: p.x + 170, ty: p.bottom - 130 },
      { x: p.right + 36, y: p.bottom + 34, tx: p.right - 170, ty: p.bottom - 130 }
    ];

    var boost = celebration && celebration.active ? 1.55 + 0.35 * Math.sin(time * 12) : 1;

    ctx.save();
    for (var i = 0; i < towers.length; i++) {
      var t = towers[i];
      var grad = ctx.createRadialGradient(t.x, t.y, 4, t.tx, t.ty, 270);
      grad.addColorStop(0, 'rgba(255, 232, 162, ' + Math.min(0.32, 0.16 * boost).toFixed(2) + ')');
      grad.addColorStop(0.5, 'rgba(255, 224, 140, ' + Math.min(0.14, 0.06 * boost).toFixed(2) + ')');
      grad.addColorStop(1, 'rgba(255, 224, 140, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 290, 0, Math.PI * 2);
      ctx.fill();

      // Tower housing & warm bulb
      ctx.fillStyle = '#182b3b';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cfg.COLORS.floodlightBulb;
      ctx.shadowColor = '#ffe484';
      ctx.shadowBlur = 12 * boost;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  function renderPitch(ctx, time, celebration) {
    drawStadiumAndCrowd(ctx, time, celebration);
    drawTurfAndLines(ctx);
    drawSingleGoal(ctx, 'left', time, celebration);
    drawSingleGoal(ctx, 'right', time, celebration);
  }

  function renderStadiumLighting(ctx, time, celebration) {
    drawFloodlights(ctx, celebration, time);
  }

  NP.renderPitch = renderPitch;
  NP.renderStadiumLighting = renderStadiumLighting;
})();
