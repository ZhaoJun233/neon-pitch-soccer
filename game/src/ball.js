(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function createBall() {
    var p = NP.CONFIG.PITCH;
    return {
      x: p.cx,
      y: p.cy,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: NP.CONFIG.PHYSICS.ballRadius,
      angle: 0,
      trail: [],
      ownerId: null,
      lastTouchTeam: null,
      lastTouchPlayerId: null,
      lastTouchNumber: null,
      inGoal: false,
      goalSide: null,
      passFlash: null
    };
  }

  function resetBall(ball) {
    var p = NP.CONFIG.PITCH;
    ball.x = p.cx;
    ball.y = p.cy;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.angle = 0;
    ball.trail = [];
    ball.ownerId = null;
    ball.inGoal = false;
    ball.goalSide = null;
    ball.passFlash = null;
  }

  function kickBall(ball, vx, vy, vz, player, kind, targetPos) {
    ball.ownerId = null;
    ball.vx = vx;
    ball.vy = vy;
    ball.vz = vz || 0;
    if (player) {
      ball.lastTouchTeam = player.team;
      ball.lastTouchPlayerId = player.id;
      ball.lastTouchNumber = player.number;
    }
    if (kind === 'pass' && targetPos) {
      ball.passFlash = {
        x1: ball.x,
        y1: ball.y,
        x2: targetPos.x,
        y2: targetPos.y,
        team: player ? player.team : 'home',
        ttl: 0.42,
        maxTtl: 0.42
      };
    }
  }

  function collidePost(ball, px, py, audio) {
    var pr = NP.CONFIG.PITCH.postRadius;
    var dx = ball.x - px;
    var dy = ball.y - py;
    var dist = Math.hypot(dx, dy);
    var minDist = ball.radius + pr;
    if (dist > 0 && dist < minDist) {
      var nx = dx / dist;
      var ny = dy / dist;
      ball.x = px + nx * minDist;
      ball.y = py + ny * minDist;
      var dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 1.82 * dot * nx;
        ball.vy -= 1.82 * dot * ny;
        if (audio) audio.playPostClang();
      }
    }
  }

  function updateBall(ball, dt, audio, onGoalScored) {
    var p = NP.CONFIG.PITCH;
    var phys = NP.CONFIG.PHYSICS;

    if (ball.passFlash) {
      ball.passFlash.ttl -= dt;
      if (ball.passFlash.ttl <= 0) {
        ball.passFlash = null;
      }
    }

    // Record motion trail when fast or lofted
    var speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 210 || ball.z > 8) {
      ball.trail.push({
        x: ball.x,
        y: ball.y,
        z: ball.z,
        speed: speed,
        team: ball.lastTouchTeam
      });
      if (ball.trail.length > 14) {
        ball.trail.shift();
      }
    } else if (ball.trail.length > 0) {
      ball.trail.shift();
    }

    if (ball.ownerId !== null) {
      return;
    }

    // Integrate 2.5D motion
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    // Spin visual
    ball.angle += speed * dt * 0.055;

    // Gravity & bounce on turf
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= phys.ballGravity * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 45) {
          ball.vz = -ball.vz * phys.ballBounceRestitution;
          ball.vx *= 0.92;
          ball.vy *= 0.92;
        } else {
          ball.vz = 0;
        }
      }
    }

    // Drag (less drag in air than rolling on grass)
    var drag = ball.z > 1 ? phys.ballAirDrag : phys.ballGroundDrag;
    var damp = Math.exp(-drag * dt);
    ball.vx *= damp;
    ball.vy *= damp;

    if (ball.z === 0 && Math.hypot(ball.vx, ball.vy) < phys.ballStopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
    }

    // If ball already entered a goal, keep it inside the net pocket
    if (ball.inGoal) {
      var isLeftNet = ball.goalSide === 'left';
      var minX = isLeftNet ? p.x - p.goalDepth + ball.radius : p.right + ball.radius;
      var maxX = isLeftNet ? p.x - ball.radius : p.right + p.goalDepth - ball.radius;
      if (ball.x < minX) {
        ball.x = minX;
        ball.vx = Math.abs(ball.vx) * 0.3;
      }
      if (ball.x > maxX) {
        ball.x = maxX;
        ball.vx = -Math.abs(ball.vx) * 0.3;
      }
      if (ball.y < p.goalTop + ball.radius) {
        ball.y = p.goalTop + ball.radius;
        ball.vy = Math.abs(ball.vy) * 0.35;
      }
      if (ball.y > p.goalBottom - ball.radius) {
        ball.y = p.goalBottom - ball.radius;
        ball.vy = -Math.abs(ball.vy) * 0.35;
      }
      ball.vx *= Math.exp(-3.5 * dt);
      ball.vy *= Math.exp(-3.5 * dt);
      return;
    }

    // Goal post collisions
    collidePost(ball, p.x, p.goalTop, audio);
    collidePost(ball, p.x, p.goalBottom, audio);
    collidePost(ball, p.right, p.goalTop, audio);
    collidePost(ball, p.right, p.goalBottom, audio);

    // Top and bottom touchlines
    if (ball.y - ball.radius < p.y) {
      ball.y = p.y + ball.radius;
      ball.vy = Math.abs(ball.vy) * phys.ballWallRestitution;
    } else if (ball.y + ball.radius > p.bottom) {
      ball.y = p.bottom - ball.radius;
      ball.vy = -Math.abs(ball.vy) * phys.ballWallRestitution;
    }

    // Check left and right goal lines
    var inMouthY = ball.y > p.goalTop + ball.radius * 0.35 && ball.y < p.goalBottom - ball.radius * 0.35;
    var underBar = ball.z <= p.goalHeight;

    if (ball.x - ball.radius < p.x) {
      if (inMouthY && underBar) {
        if (ball.x < p.x - ball.radius * 0.2) {
          ball.inGoal = true;
          ball.goalSide = 'left';
          if (onGoalScored) onGoalScored('away');
        }
      } else {
        ball.x = p.x + ball.radius;
        ball.vx = Math.abs(ball.vx) * phys.ballWallRestitution;
        if (inMouthY && !underBar && audio) audio.playPostClang();
      }
    } else if (ball.x + ball.radius > p.right) {
      if (inMouthY && underBar) {
        if (ball.x > p.right + ball.radius * 0.2) {
          ball.inGoal = true;
          ball.goalSide = 'right';
          if (onGoalScored) onGoalScored('home');
        }
      } else {
        ball.x = p.right - ball.radius;
        ball.vx = -Math.abs(ball.vx) * phys.ballWallRestitution;
        if (inMouthY && !underBar && audio) audio.playPostClang();
      }
    }
  }

  function renderBall(ctx, ball) {
    var cfg = NP.CONFIG;

    // Pass flight trajectory hint line
    if (ball.passFlash && ball.passFlash.ttl > 0) {
      var pf = ball.passFlash;
      var frac = pf.ttl / pf.maxTtl;
      var col = pf.team === 'home' ? 'rgba(255, 209, 102, ' : 'rgba(130, 232, 255, ';
      ctx.save();
      ctx.strokeStyle = col + (0.45 * frac).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(pf.x1, pf.y1);
      ctx.lineTo(pf.x2, pf.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Motion afterimage trail
    if (ball.trail.length > 1) {
      ctx.save();
      for (var i = 0; i < ball.trail.length; i++) {
        var t = ball.trail[i];
        var fracT = (i + 1) / ball.trail.length;
        var liftT = t.z * 0.42;
        var rT = ball.radius * (0.42 + fracT * 0.56);
        var tint = t.team === 'home'
          ? 'rgba(255, 198, 104, ' + (fracT * 0.34).toFixed(2) + ')'
          : t.team === 'away'
            ? 'rgba(92, 224, 255, ' + (fracT * 0.34).toFixed(2) + ')'
            : 'rgba(255, 255, 255, ' + (fracT * 0.28).toFixed(2) + ')';
        ctx.fillStyle = tint;
        ctx.beginPath();
        ctx.arc(t.x, t.y - liftT, rT, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Ground shadow (shifts slightly down-right and shrinks as z rises)
    var shadowScale = Math.max(0.55, 1 - ball.z / 95);
    var shadowAlpha = Math.max(0.16, 0.42 - ball.z / 160);
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, ' + shadowAlpha.toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(
      ball.x + 2 + ball.z * 0.16,
      ball.y + 4 + ball.z * 0.12,
      ball.radius * shadowScale * 1.08,
      ball.radius * shadowScale * 0.72,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // Elevated ball position & perspective scale
    var lift = ball.z * 0.45;
    var scale = 1 + Math.min(0.42, ball.z / 78);
    var bx = ball.x;
    var by = ball.y - lift;
    var r = ball.radius * scale;

    ctx.save();
    ctx.translate(bx, by);

    // Subtle glow around fast/lofted ball
    if (ball.z > 6 || Math.hypot(ball.vx, ball.vy) > 340) {
      ctx.shadowColor = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowBlur = 10;
    }

    // White base sphere
    var grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.15, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.72, '#e4edf2');
    grad.addColorStop(1, '#9fb2bf');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Rotating dark pentagon panels clipped to ball circle
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.rotate(ball.angle);
    ctx.fillStyle = '#141d26';
    // Center pentagon
    ctx.beginPath();
    for (var k = 0; k < 5; k++) {
      var a = (k * Math.PI * 2) / 5 - Math.PI / 2;
      var px = Math.cos(a) * r * 0.38;
      var py = Math.sin(a) * r * 0.38;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Outer edge patches
    for (var j = 0; j < 5; j++) {
      var pa = (j * Math.PI * 2) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(pa) * r * 0.96, Math.sin(pa) * r * 0.96, r * 0.33, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp outline
    ctx.strokeStyle = 'rgba(12, 22, 30, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  NP.createBall = createBall;
  NP.resetBall = resetBall;
  NP.kickBall = kickBall;
  NP.updateBall = updateBall;
  NP.renderBall = renderBall;
})();
