(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-4) return Math.hypot(px - x1, py - y1);
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function createTeamPlayers(teamId, kickoffTeam) {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var forms = cfg.FORMATIONS;
    var list = [];

    for (var i = 0; i < forms.length; i++) {
      var f = forms[i];
      var rx = f.rx;
      // Non-kickoff striker stands just outside the center circle
      if (f.role === 'FWD' && kickoffTeam && teamId !== kickoffTeam) {
        rx = 0.415;
      }
      var homeX = p.x + p.w * rx;
      var homeY = p.y + p.h * f.ry;
      var x = teamId === 'home' ? homeX : p.right - p.w * rx;
      var y = homeY;

      list.push({
        id: teamId + '-' + f.number,
        team: teamId,
        role: f.role,
        number: f.number,
        isGK: f.role === 'GK',
        x: x,
        y: y,
        vx: 0,
        vy: 0,
        facing: teamId === 'home' ? 0 : Math.PI,
        homeX: x,
        homeY: y,
        radius: cfg.PHYSICS.playerRadius,
        stamina: cfg.PHYSICS.staminaMax,
        exhausted: false,
        sprinting: false,
        kickCooldown: 0,
        stealCooldown: 0,
        trapTimer: 0,
        trapRing: 0,
        gkHoldTimer: 0,
        diveTimer: 0,
        aiDecisionTimer: 0.25 + i * 0.08
      });
    }
    return list;
  }

  function createAllPlayers(kickoffTeam) {
    var home = createTeamPlayers('home', kickoffTeam || 'home');
    var away = createTeamPlayers('away', kickoffTeam || 'home');
    return home.concat(away);
  }

  function resetPlayersForKickoff(players, kickoffTeam) {
    var cfg = NP.CONFIG;
    var p = cfg.PITCH;
    var forms = cfg.FORMATIONS;
    for (var i = 0; i < players.length; i++) {
      var pl = players[i];
      var f = null;
      for (var k = 0; k < forms.length; k++) {
        if (forms[k].role === pl.role) {
          f = forms[k];
          break;
        }
      }
      if (!f) continue;
      var rx = f.rx;
      if (f.role === 'FWD' && kickoffTeam && pl.team !== kickoffTeam) {
        rx = 0.415;
      }
      pl.x = pl.team === 'home' ? p.x + p.w * rx : p.right - p.w * rx;
      pl.y = p.y + p.h * f.ry;
      pl.vx = 0;
      pl.vy = 0;
      pl.facing = pl.team === 'home' ? 0 : Math.PI;
      pl.stamina = Math.max(pl.stamina, 75);
      pl.exhausted = false;
      pl.sprinting = false;
      pl.kickCooldown = 0;
      pl.stealCooldown = 0;
      pl.trapTimer = 0;
      pl.trapRing = 0;
      pl.gkHoldTimer = 0;
      pl.diveTimer = 0;
    }
  }

  function getPlayerById(players, id) {
    if (!id) return null;
    for (var i = 0; i < players.length; i++) {
      if (players[i].id === id) return players[i];
    }
    return null;
  }

  function isLaneClear(x1, y1, x2, y2, team, players) {
    for (var i = 0; i < players.length; i++) {
      var opp = players[i];
      if (opp.team === team) continue;
      var d = distToSegment(opp.x, opp.y, x1, y1, x2, y2);
      if (d < 24) return false;
    }
    return true;
  }

  function findBestPassTarget(passer, players, aimDirX, aimDirY, clickedPoint) {
    var best = null;
    var bestScore = -1e9;
    var attackDir = NP.CONFIG.TEAMS[passer.team].attackDir;

    for (var i = 0; i < players.length; i++) {
      var mate = players[i];
      if (mate.team !== passer.team || mate.id === passer.id) continue;

      var dx = mate.x - passer.x;
      var dy = mate.y - passer.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 36) continue;

      var score = 0;

      // If user clicked near a specific teammate, prioritize that teammate strongly
      if (clickedPoint) {
        var clickDist = Math.hypot(mate.x - clickedPoint.x, mate.y - clickedPoint.y);
        if (clickDist < 42) {
          score += 500 - clickDist * 4;
        } else {
          var cdx = clickedPoint.x - passer.x;
          var cdy = clickedPoint.y - passer.y;
          var clen = Math.hypot(cdx, cdy) || 1;
          var alignClick = (dx * cdx + dy * cdy) / (dist * clen);
          score += alignClick * 140;
        }
      } else if (aimDirX || aimDirY) {
        var alen = Math.hypot(aimDirX, aimDirY) || 1;
        var align = (dx * aimDirX + dy * aimDirY) / (dist * alen);
        score += align * 115;
      } else {
        var fx = Math.cos(passer.facing);
        var fy = Math.sin(passer.facing);
        score += ((dx * fx + dy * fy) / dist) * 55;
      }

      // Reward forward progress slightly and open space
      score += (dx * attackDir) * 0.22;
      if (mate.isGK) score -= 95;

      // Prefer ideal pass distances (110..340px)
      if (dist > 95 && dist < 360) score += 35;
      if (dist > 480) score -= (dist - 480) * 0.25;

      // Check nearest opponent marking the receiver
      var nearestOpp = 999;
      for (var j = 0; j < players.length; j++) {
        var o = players[j];
        if (o.team === passer.team) continue;
        var od = Math.hypot(o.x - mate.x, o.y - mate.y);
        if (od < nearestOpp) nearestOpp = od;
      }
      score += Math.min(nearestOpp, 120) * 0.65;

      // Heavy penalty if opponent stands directly in the passing lane
      if (!isLaneClear(passer.x, passer.y, mate.x, mate.y, passer.team, players)) {
        score -= 130;
      }

      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }

    return best;
  }

  function performPass(passer, target, state) {
    var phys = NP.CONFIG.PHYSICS;
    var p = NP.CONFIG.PITCH;
    var ball = state.ball;

    var rawDist = Math.hypot(target.x - passer.x, target.y - passer.y);
    var passSpeed = clamp(phys.passMinSpeed + rawDist * 0.72, phys.passMinSpeed, phys.passMaxSpeed);
    var flightTime = clamp(rawDist / passSpeed, 0.14, 0.68);

    // Lead the receiver smoothly along their current run
    var leadX = clamp(target.x + target.vx * flightTime * 0.56, p.x + 24, p.right - 24);
    var leadY = clamp(target.y + target.vy * flightTime * 0.56, p.y + 24, p.bottom - 24);

    var dx = leadX - ball.x;
    var dy = leadY - ball.y;
    var dist = Math.hypot(dx, dy) || 1;
    var nx = dx / dist;
    var ny = dy / dist;

    // Slight loft on long cross-field passes
    var vz = dist > 300 ? 68 : 0;

    passer.facing = Math.atan2(ny, nx);
    passer.kickCooldown = 0.28;
    ball.x = passer.x + nx * (passer.radius + ball.radius + 2);
    ball.y = passer.y + ny * (passer.radius + ball.radius + 2);

    NP.kickBall(ball, nx * passSpeed, ny * passSpeed, vz, passer, 'pass', { x: leadX, y: leadY });

    if (state.stats && state.stats[passer.team]) {
      state.stats[passer.team].passes += 1;
    }
    if (state.audio) {
      state.audio.playPass();
    }
    // Auto-switch human control to the target teammate so the player runs onto the pass
    if (passer.team === 'home' && !target.isGK) {
      state.activePlayerId = target.id;
    }
  }

  function performShot(shooter, aimX, aimY, chargeRatio, state) {
    var phys = NP.CONFIG.PHYSICS;
    var p = NP.CONFIG.PITCH;
    var ball = state.ball;
    var power = clamp(chargeRatio, 0.08, 1);

    var dx = aimX;
    var dy = aimY;
    var len = Math.hypot(dx, dy);

    // Default toward opponent goal if aim vector is zero
    var goalX = shooter.team === 'home' ? p.right : p.x;
    if (len < 0.1) {
      dx = goalX - shooter.x;
      dy = p.cy - shooter.y;
      len = Math.hypot(dx, dy) || 1;
    } else {
      // Gentle magnetic goal-frame assist when aiming generally toward goal
      var toGoalX = goalX - shooter.x;
      var toGoalY = clamp(shooter.y, p.goalTop + 18, p.goalBottom - 18) - shooter.y;
      var toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;
      var dot = (dx / len) * (toGoalX / toGoalLen) + (dy / len) * (toGoalY / toGoalLen);
      if (dot > 0.72) {
        dx = dx / len * 0.84 + (toGoalX / toGoalLen) * 0.16;
        dy = dy / len * 0.84 + (toGoalY / toGoalLen) * 0.16;
        len = Math.hypot(dx, dy) || 1;
      }
    }

    var nx = dx / len;
    var ny = dy / len;

    var isChip = power >= phys.chipThreshold;
    var speed = phys.shotMinSpeed + (phys.shotMaxSpeed - phys.shotMinSpeed) * power;
    var vz = isChip ? 125 + (power - phys.chipThreshold) * 210 : 18 + power * 65;

    shooter.facing = Math.atan2(ny, nx);
    shooter.kickCooldown = 0.34;
    ball.x = shooter.x + nx * (shooter.radius + ball.radius + 3);
    ball.y = shooter.y + ny * (shooter.radius + ball.radius + 3);

    NP.kickBall(ball, nx * speed, ny * speed, vz, shooter, 'shot', null);

    if (state.stats && state.stats[shooter.team]) {
      state.stats[shooter.team].shots += 1;
      // Check if shot trajectory points inside opponent goal mouth
      if ((shooter.team === 'home' && nx > 0.15) || (shooter.team === 'away' && nx < -0.15)) {
        var tGoal = (goalX - ball.x) / (nx * speed);
        if (tGoal > 0 && tGoal < 2.2) {
          var predY = ball.y + ny * speed * tGoal;
          if (predY >= p.goalTop - 10 && predY <= p.goalBottom + 10) {
            state.stats[shooter.team].shotsOnTarget += 1;
          }
        }
      }
    }

    // Impact ring & subtle camera kick
    state.effects.push({
      type: 'ring',
      x: ball.x,
      y: ball.y,
      r: 8,
      maxR: 36 + power * 24,
      color: shooter.team === 'home' ? '#ffd166' : '#8ef0ff',
      ttl: 0.28,
      maxTtl: 0.28
    });
    state.shake = Math.max(state.shake, 2.5 + power * 5.5);

    if (state.audio) {
      state.audio.playKick(0.45 + power * 0.55);
    }
  }

  function applyMovement(pl, dirX, dirY, wantsSprint, dt, hasBall) {
    var phys = NP.CONFIG.PHYSICS;
    var p = NP.CONFIG.PITCH;
    var moving = Math.hypot(dirX, dirY) > 0.08;

    // Brief reception trap pause slows movement for a crisp settle feel
    var trapScale = pl.trapTimer > 0 ? 0.52 : 1;

    var canSprint = wantsSprint && moving && !pl.exhausted && pl.stamina > 1 && !pl.isGK;
    pl.sprinting = canSprint;

    if (canSprint) {
      pl.stamina = Math.max(0, pl.stamina - phys.staminaDrainPerSec * dt);
      if (pl.stamina <= 0.5) {
        pl.stamina = 0;
        pl.exhausted = true;
        pl.sprinting = false;
      }
    } else {
      var regen = moving ? phys.staminaRegenMove : phys.staminaRegenIdle;
      pl.stamina = Math.min(phys.staminaMax, pl.stamina + regen * dt);
      if (pl.exhausted && pl.stamina >= phys.staminaExhaustRecover) {
        pl.exhausted = false;
      }
    }

    var maxSpeed = pl.isGK
      ? (pl.diveTimer > 0 ? phys.gkDiveSpeed : phys.gkSpeed)
      : (pl.exhausted ? phys.playerExhaustedSpeed : (pl.sprinting ? phys.playerSprintSpeed : phys.playerBaseSpeed));

    if (hasBall && !pl.isGK) {
      maxSpeed *= phys.dribbleSpeedFactor;
    }
    maxSpeed *= trapScale;

    if (moving) {
      var len = Math.hypot(dirX, dirY);
      var nx = dirX / len;
      var ny = dirY / len;
      var targetVx = nx * maxSpeed;
      var targetVy = ny * maxSpeed;
      var accel = phys.playerAccel * dt;
      var dvx = targetVx - pl.vx;
      var dvy = targetVy - pl.vy;
      var dLen = Math.hypot(dvx, dvy);
      if (dLen <= accel) {
        pl.vx = targetVx;
        pl.vy = targetVy;
      } else {
        pl.vx += (dvx / dLen) * accel;
        pl.vy += (dvy / dLen) * accel;
      }
      pl.facing = Math.atan2(ny, nx);
    } else {
      var damp = Math.exp(-phys.playerFriction * dt);
      pl.vx *= damp;
      pl.vy *= damp;
      if (Math.hypot(pl.vx, pl.vy) < 4) {
        pl.vx = 0;
        pl.vy = 0;
      }
    }

    pl.x += pl.vx * dt;
    pl.y += pl.vy * dt;

    // Keep players inside the pitch apron
    var pad = pl.radius + 2;
    pl.x = clamp(pl.x, p.x + pad * 0.4, p.right - pad * 0.4);
    pl.y = clamp(pl.y, p.y + pad * 0.5, p.bottom - pad * 0.5);
  }

  function updateGoalkeeperAI(gk, state, dt) {
    var p = NP.CONFIG.PITCH;
    var ball = state.ball;
    var isHome = gk.team === 'home';
    var goalLineX = isHome ? p.x + 26 : p.right - 26;
    var hasBall = ball.ownerId === gk.id;

    // If GK holds ball, pause briefly then distribute cleanly to an open teammate
    if (hasBall) {
      gk.gkHoldTimer -= dt;
      applyMovement(gk, 0, 0, false, dt, true);
      gk.facing = isHome ? 0 : Math.PI;
      if (gk.gkHoldTimer <= 0) {
        var target = findBestPassTarget(gk, state.players, isHome ? 1 : -1, 0, null);
        if (target) {
          performPass(gk, target, state);
        } else {
          performShot(gk, isHome ? 1 : -1, (Math.random() - 0.5) * 0.4, 0.5, state);
        }
      }
      return;
    }

    // Predict where a shot heading toward this goal will cross the goal line
    var threatShot = (isHome && ball.vx < -140) || (!isHome && ball.vx > 140);
    var targetX = goalLineX;
    var targetY = p.cy;

    if (threatShot && ball.ownerId === null && Math.abs(ball.x - goalLineX) < 340) {
      var tCross = (goalLineX - ball.x) / ball.vx;
      if (tCross > 0 && tCross < 0.95) {
        var predY = ball.y + ball.vy * tCross;
        targetY = clamp(predY, p.goalTop + 20, p.goalBottom - 20);
        if (Math.abs(targetY - gk.y) > 26 && tCross < 0.45) {
          gk.diveTimer = 0.22;
        }
      } else {
        targetY = clamp(p.cy + (ball.y - p.cy) * 0.48, p.goalTop + 20, p.goalBottom - 20);
      }
    } else {
      // Rush out for loose balls inside the 6-yard box
      var inBox = isHome
        ? (ball.x < p.x + p.goalBoxW + 32 && Math.abs(ball.y - p.cy) < p.goalBoxH * 0.56)
        : (ball.x > p.right - p.goalBoxW - 32 && Math.abs(ball.y - p.cy) < p.goalBoxH * 0.56);

      if (inBox && ball.ownerId === null && ball.z < 16) {
        targetX = ball.x;
        targetY = ball.y;
      } else {
        // Angle-closing arc in front of goal
        var ballDist = Math.abs(ball.x - goalLineX);
        var stepOut = clamp(1 - ballDist / 420, 0, 1) * 26;
        targetX = isHome ? goalLineX + stepOut : goalLineX - stepOut;
        targetY = clamp(p.cy + (ball.y - p.cy) * 0.46, p.goalTop + 18, p.goalBottom - 18);
      }
    }

    var dx = targetX - gk.x;
    var dy = targetY - gk.y;
    var d = Math.hypot(dx, dy);
    if (d > 5) {
      applyMovement(gk, dx / d, dy / d, false, dt, false);
    } else {
      applyMovement(gk, 0, 0, false, dt, false);
    }
    gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
  }

  function computeOffBallTarget(pl, state, roleAssign) {
    var p = NP.CONFIG.PITCH;
    var ball = state.ball;
    var isHome = pl.team === 'home';
    var dir = isHome ? 1 : -1;
    var owner = getPlayerById(state.players, ball.ownerId);
    var teamHasBall = owner && owner.team === pl.team;
    var ballProgress = isHome ? (ball.x - p.x) / p.w : (p.right - ball.x) / p.w;

    // Presser closes down the ball carrier or loose ball
    if (roleAssign === 'press') {
      var px = ball.x + ball.vx * 0.16;
      var py = ball.y + ball.vy * 0.16;
      return { x: px, y: py, sprint: Math.hypot(px - pl.x, py - pl.y) > 75 && pl.stamina > 34 };
    }

    // Blocker shades between the ball and own goal to cut shot & central pass lanes
    if (roleAssign === 'block') {
      var ownGoalX = isHome ? p.x + 36 : p.right - 36;
      var bx = ball.x * 0.62 + ownGoalX * 0.38;
      var by = ball.y * 0.70 + p.cy * 0.30;
      return { x: bx, y: by, sprint: Math.hypot(bx - pl.x, by - pl.y) > 130 && pl.stamina > 42 };
    }

    // Attacking support runs when our team has possession
    var tx = pl.homeX;
    var ty = pl.homeY;

    if (teamHasBall) {
      if (pl.role === 'DEF') {
        tx = isHome ? p.x + p.w * clamp(0.24 + ballProgress * 0.34, 0.22, 0.56) : p.right - p.w * clamp(0.24 + ballProgress * 0.34, 0.22, 0.56);
        ty = clamp(p.cy + (ball.y - p.cy) * 0.45, p.y + 85, p.bottom - 85);
      } else if (pl.role === 'WING_TOP') {
        tx = isHome ? p.x + p.w * clamp(0.42 + ballProgress * 0.44, 0.42, 0.86) : p.right - p.w * clamp(0.42 + ballProgress * 0.44, 0.42, 0.86);
        ty = p.y + p.h * (ball.y > p.cy ? 0.18 : 0.27);
      } else if (pl.role === 'WING_BOT') {
        tx = isHome ? p.x + p.w * clamp(0.42 + ballProgress * 0.44, 0.42, 0.86) : p.right - p.w * clamp(0.42 + ballProgress * 0.44, 0.42, 0.86);
        ty = p.y + p.h * (ball.y < p.cy ? 0.82 : 0.73);
      } else if (pl.role === 'FWD') {
        tx = isHome ? p.x + p.w * clamp(0.56 + ballProgress * 0.34, 0.54, 0.88) : p.right - p.w * clamp(0.56 + ballProgress * 0.34, 0.54, 0.88);
        ty = clamp(p.cy - (ball.y - p.cy) * 0.35, p.y + 95, p.bottom - 95);
      }

      // Gently pull away from the ball carrier so we stay a good passing option
      if (owner && owner.id !== pl.id) {
        var odx = tx - owner.x;
        var ody = ty - owner.y;
        var od = Math.hypot(odx, ody);
        if (od < 135 && od > 1) {
          tx += (odx / od) * (135 - od);
          ty += (ody / od) * (135 - od);
        }
      }
      // Subtle drift away from nearest defender to find pocket of space
      for (var i = 0; i < state.players.length; i++) {
        var opp = state.players[i];
        if (opp.team === pl.team) continue;
        var mdx = tx - opp.x;
        var mdy = ty - opp.y;
        var md = Math.hypot(mdx, mdy);
        if (md < 82 && md > 1) {
          tx += (mdx / md) * (82 - md) * 0.55;
          ty += (mdy / md) * (82 - md) * 0.55;
        }
      }
    } else {
      // Defensive shape shifted toward ball side
      var shift = (ballProgress - 0.5) * p.w * 0.38;
      tx = pl.homeX + shift * dir;
      if (pl.role === 'DEF') {
        tx = isHome ? clamp(tx, p.x + 125, p.cx - 35) : clamp(tx, p.cx + 35, p.right - 125);
        ty = clamp(p.cy + (ball.y - p.cy) * 0.55, p.y + 90, p.bottom - 90);
      } else if (pl.role === 'WING_TOP') {
        ty = clamp(p.y + p.h * 0.24 + (ball.y - p.cy) * 0.25, p.y + 52, p.cy - 24);
      } else if (pl.role === 'WING_BOT') {
        ty = clamp(p.y + p.h * 0.76 + (ball.y - p.cy) * 0.25, p.cy + 24, p.bottom - 52);
      } else {
        ty = clamp(p.cy + (ball.y - p.cy) * 0.35, p.y + 80, p.bottom - 80);
      }
    }

    tx = clamp(tx, p.x + 48, p.right - 48);
    ty = clamp(ty, p.y + 38, p.bottom - 38);
    var dist = Math.hypot(tx - pl.x, ty - pl.y);
    return { x: tx, y: ty, sprint: teamHasBall && dist > 140 && pl.stamina > 46 };
  }

  function updateAwayCarrierAI(pl, state, dt) {
    var p = NP.CONFIG.PITCH;
    var targetGoalX = p.x;
    var distToGoal = Math.hypot(targetGoalX - pl.x, p.cy - pl.y);

    pl.aiDecisionTimer -= dt;

    // Look for shot opportunity when in range
    if (pl.aiDecisionTimer <= 0 && distToGoal < 355 && pl.x < p.cx + 40) {
      var cornerY = pl.y < p.cy ? p.goalBottom - 26 : p.goalTop + 26;
      var clearShot = isLaneClear(pl.x, pl.y, targetGoalX, cornerY, pl.team, state.players);
      if (clearShot || distToGoal < 225) {
        var homeGK = null;
        for (var g = 0; g < state.players.length; g++) {
          if (state.players[g].team === 'home' && state.players[g].isGK) {
            homeGK = state.players[g];
            break;
          }
        }
        var gkOut = homeGK && homeGK.x > p.x + 52;
        var charge = gkOut ? 0.76 : clamp(0.32 + (distToGoal / 480) * 0.48, 0.28, 0.85);
        performShot(pl, targetGoalX - pl.x, cornerY - pl.y, charge, state);
        pl.aiDecisionTimer = 0.5;
        return;
      }
    }

    // Check if pressured closely; pass to open forward teammate
    var nearestThreat = 999;
    var threatX = 0;
    var threatY = 0;
    for (var i = 0; i < state.players.length; i++) {
      var opp = state.players[i];
      if (opp.team === pl.team) continue;
      var d = Math.hypot(opp.x - pl.x, opp.y - pl.y);
      if (d < nearestThreat) {
        nearestThreat = d;
        threatX = opp.x;
        threatY = opp.y;
      }
    }

    if (pl.aiDecisionTimer <= 0 && (nearestThreat < 72 || pl.x > p.cx + 80)) {
      var mate = findBestPassTarget(pl, state.players, -1, 0, null);
      if (mate && mate.x < pl.x + 25 && isLaneClear(pl.x, pl.y, mate.x, mate.y, pl.team, state.players)) {
        performPass(pl, mate, state);
        pl.aiDecisionTimer = 0.55;
        return;
      }
      pl.aiDecisionTimer = 0.28;
    }

    // Dribble toward left goal while steering subtly around immediate defender
    var dx = (targetGoalX + 24) - pl.x;
    var dy = (p.cy + (pl.y < p.cy ? -34 : 34)) - pl.y;
    var dLen = Math.hypot(dx, dy) || 1;
    dx /= dLen;
    dy /= dLen;

    if (nearestThreat < 92) {
      var awayX = pl.x - threatX;
      var awayY = pl.y - threatY;
      var aLen = Math.hypot(awayX, awayY) || 1;
      dx += (awayX / aLen) * 0.65;
      dy += (awayY / aLen) * 0.65;
    }

    var sprint = distToGoal > 180 && nearestThreat < 140 && pl.stamina > 36;
    applyMovement(pl, dx, dy, sprint, dt, true);
  }

  function assignDefensiveRoles(teamId, state) {
    var ball = state.ball;
    var candidates = [];
    for (var i = 0; i < state.players.length; i++) {
      var pl = state.players[i];
      if (pl.team !== teamId || pl.isGK) continue;
      if (teamId === 'home' && pl.id === state.activePlayerId) continue;
      candidates.push({
        id: pl.id,
        dist: Math.hypot(pl.x - ball.x, pl.y - ball.y)
      });
    }
    candidates.sort(function (a, b) {
      return a.dist - b.dist;
    });
    var roles = {};
    if (teamId === 'away') {
      if (candidates[0]) roles[candidates[0].id] = 'press';
      if (candidates[1]) roles[candidates[1].id] = 'block';
    } else {
      // For Home, human presses directly; AI teammate closest behind helps block lanes
      if (candidates[0]) roles[candidates[0].id] = 'block';
    }
    return roles;
  }

  function resolvePlayerCollisions(players) {
    for (var i = 0; i < players.length; i++) {
      for (var j = i + 1; j < players.length; j++) {
        var a = players[i];
        var b = players[j];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var dist = Math.hypot(dx, dy);
        var minDist = a.radius + b.radius - 1;
        if (dist > 0.01 && dist < minDist) {
          var overlap = (minDist - dist) * 0.5;
          var nx = dx / dist;
          var ny = dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }
  }

  function updateBallControlAndTackles(state, dt) {
    var ball = state.ball;
    var phys = NP.CONFIG.PHYSICS;
    if (ball.inGoal) return;

    var owner = getPlayerById(state.players, ball.ownerId);

    // Track team possession time for match stats
    if (owner && state.stats && state.stats[owner.team]) {
      state.stats[owner.team].possessionTime += dt;
    }

    // If ball is owned, keep it smoothly at carrier's feet & check opponent steals
    if (owner) {
      var offset = owner.radius + ball.radius + 1;
      ball.x = owner.x + Math.cos(owner.facing) * offset;
      ball.y = owner.y + Math.sin(owner.facing) * offset;
      ball.z = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;

      // Opponent steal check (goalkeeper holding in box is protected)
      if (!owner.isGK) {
        for (var i = 0; i < state.players.length; i++) {
          var opp = state.players[i];
          if (opp.team === owner.team || opp.stealCooldown > 0 || opp.kickCooldown > 0) continue;
          var d = Math.hypot(opp.x - ball.x, opp.y - ball.y);
          if (d < phys.stealReach - 3) {
            owner.kickCooldown = 0.45;
            owner.stealCooldown = phys.stealCooldown;
            opp.stealCooldown = phys.stealCooldown;
            opp.trapTimer = 0.08;
            ball.ownerId = opp.id;
            ball.lastTouchTeam = opp.team;
            ball.lastTouchPlayerId = opp.id;
            ball.lastTouchNumber = opp.number;
            if (opp.team === 'home' && !opp.isGK) {
              state.activePlayerId = opp.id;
            }
            if (state.audio) state.audio.playKick(0.32);
            break;
          }
        }
      }
      return;
    }

    // Loose ball pickup / goalkeeper save check
    var ballSpeed = Math.hypot(ball.vx, ball.vy);
    for (var k = 0; k < state.players.length; k++) {
      var pl = state.players[k];
      if (pl.kickCooldown > 0) continue;
      var dist = Math.hypot(pl.x - ball.x, pl.y - ball.y);

      if (pl.isGK) {
        var reach = pl.diveTimer > 0 ? phys.controlDist + 6 : phys.controlDist + 2;
        // High chips can clear a goalkeeper if z > 20
        if (dist < reach && ball.z < 21) {
          if (ballSpeed > 520 && ball.z > 14) {
            // Parried deflection!
            var deflectX = pl.team === 'home' ? 1 : -1;
            var deflectY = ball.y < NP.CONFIG.PITCH.cy ? -0.7 : 0.7;
            var dl = Math.hypot(deflectX, deflectY);
            NP.kickBall(ball, (deflectX / dl) * 290, (deflectY / dl) * 290, 75, pl, 'save', null);
            pl.kickCooldown = 0.35;
          } else {
            ball.ownerId = pl.id;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.z = 0;
            ball.lastTouchTeam = pl.team;
            ball.lastTouchPlayerId = pl.id;
            ball.lastTouchNumber = pl.number;
            pl.gkHoldTimer = 0.58;
          }
          if (state.audio) state.audio.playSave();
          state.effects.push({
            type: 'ring',
            x: pl.x,
            y: pl.y,
            r: 10,
            maxR: 42,
            color: '#63f5b2',
            ttl: 0.32,
            maxTtl: 0.32
          });
          return;
        }
      } else if (dist < phys.controlDist && ball.z < 15) {
        ball.ownerId = pl.id;
        ball.z = 0;
        ball.vz = 0;
        if (ballSpeed > 180) {
          pl.trapTimer = phys.trapPauseDuration;
          pl.trapRing = 0.28;
        }
        ball.lastTouchTeam = pl.team;
        ball.lastTouchPlayerId = pl.id;
        ball.lastTouchNumber = pl.number;
        if (pl.team === 'home') {
          state.activePlayerId = pl.id;
        }
        return;
      }
    }
  }

  function updatePlayers(state, input, dt) {
    var ball = state.ball;
    var phys = NP.CONFIG.PHYSICS;
    var owner = getPlayerById(state.players, ball.ownerId);
    var active = getPlayerById(state.players, state.activePlayerId);

    // Ensure activePlayerId points to a valid home outfielder
    if (!active || active.team !== 'home' || active.isGK) {
      for (var s = 0; s < state.players.length; s++) {
        if (state.players[s].team === 'home' && state.players[s].role === 'FWD') {
          active = state.players[s];
          state.activePlayerId = active.id;
          break;
        }
      }
    }

    // Handle quick switch key (Q / Tab)
    if (input.consumeSwitch()) {
      var closest = null;
      var bestD = 1e9;
      for (var q = 0; q < state.players.length; q++) {
        var cand = state.players[q];
        if (cand.team !== 'home' || cand.isGK || cand.id === active.id) continue;
        var cd = Math.hypot(cand.x - ball.x, cand.y - ball.y);
        if (cd < bestD) {
          bestD = cd;
          closest = cand;
        }
      }
      if (closest) {
        active = closest;
        state.activePlayerId = closest.id;
      }
    }

    // Handle mouse click (either switch teammate or pass)
    var click = input.consumeClick();
    if (click) {
      var clickedMate = null;
      for (var m = 0; m < state.players.length; m++) {
        var hm = state.players[m];
        if (hm.team !== 'home' || hm.isGK) continue;
        if (Math.hypot(hm.x - click.x, hm.y - click.y) <= 34) {
          clickedMate = hm;
          break;
        }
      }

      if (click.button === 2 && clickedMate) {
        // Right click on any home teammate switches control immediately
        active = clickedMate;
        state.activePlayerId = clickedMate.id;
      } else if (ball.ownerId === active.id) {
        // Active player has ball: pass to clicked teammate or best open teammate along click
        var clickTarget = (clickedMate && clickedMate.id !== active.id)
          ? clickedMate
          : findBestPassTarget(active, state.players, click.x - active.x, click.y - active.y, click);
        if (clickTarget) {
          performPass(active, clickTarget, state);
          active = getPlayerById(state.players, state.activePlayerId) || active;
        }
      } else if (clickedMate && clickedMate.id !== active.id) {
        // Off-ball left click on teammate switches control directly to them
        active = clickedMate;
        state.activePlayerId = clickedMate.id;
      } else if (Math.hypot(active.x - ball.x, active.y - ball.y) < phys.kickReach && ball.z < 16 && active.kickCooldown <= 0) {
        var nearTarget = findBestPassTarget(active, state.players, click.x - active.x, click.y - active.y, click);
        if (nearTarget) {
          performPass(active, nearTarget, state);
          active = getPlayerById(state.players, state.activePlayerId) || active;
        }
      }
    }

    // Handle X key pass
    if (input.consumePass()) {
      var canPass = (ball.ownerId === active.id) || (Math.hypot(active.x - ball.x, active.y - ball.y) < phys.kickReach && ball.z < 16 && active.kickCooldown <= 0);
      if (canPass) {
        var mv = input.getMoveVector();
        var passTarget = findBestPassTarget(active, state.players, mv.x, mv.y, null);
        if (passTarget) {
          performPass(active, passTarget, state);
          active = getPlayerById(state.players, state.activePlayerId) || active;
        }
      }
    }

    // Handle Spacebar shot charging & release (or lunge tackle when defending)
    var moveVec = input.getMoveVector();
    var hasBallActive = ball.ownerId === active.id;
    var nearBallActive = Math.hypot(active.x - ball.x, active.y - ball.y) < phys.kickReach && ball.z < 16 && active.kickCooldown <= 0;

    if (input.isShootHeld() && (hasBallActive || nearBallActive)) {
      state.shotCharge = Math.min(1, state.shotCharge + dt / phys.chargeMaxTime);
      state.isChargingShot = true;
    } else if (state.isChargingShot) {
      if (hasBallActive || nearBallActive) {
        var aimX = moveVec.x;
        var aimY = moveVec.y;
        if (Math.hypot(aimX, aimY) < 0.1) {
          aimX = Math.cos(active.facing);
          aimY = Math.sin(active.facing);
        }
        performShot(active, aimX, aimY, Math.max(0.14, state.shotCharge), state);
      }
      state.shotCharge = 0;
      state.isChargingShot = false;
    } else if (input.consumeShootTap() && !hasBallActive && !nearBallActive) {
      // Defensive lunge tackle burst when pressing Space without the ball
      if (!active.exhausted && active.stamina > 12 && active.stealCooldown <= 0) {
        var ldx = ball.x - active.x;
        var ldy = ball.y - active.y;
        var lLen = Math.hypot(ldx, ldy) || 1;
        active.vx = (ldx / lLen) * 335;
        active.vy = (ldy / lLen) * 335;
        active.facing = Math.atan2(ldy, ldx);
        active.stamina = Math.max(0, active.stamina - 11);
        active.stealCooldown = 0.42;
      }
    }

    // Refresh owner reference after kicks/passes
    owner = getPlayerById(state.players, ball.ownerId);

    var homeDefRoles = (!owner || owner.team === 'away') ? assignDefensiveRoles('home', state) : {};
    var awayDefRoles = (!owner || owner.team === 'home') ? assignDefensiveRoles('away', state) : {};

    // Update each player's timers & movement
    for (var i = 0; i < state.players.length; i++) {
      var pl = state.players[i];
      if (pl.kickCooldown > 0) pl.kickCooldown = Math.max(0, pl.kickCooldown - dt);
      if (pl.stealCooldown > 0) pl.stealCooldown = Math.max(0, pl.stealCooldown - dt);
      if (pl.trapTimer > 0) pl.trapTimer = Math.max(0, pl.trapTimer - dt);
      if (pl.trapRing > 0) pl.trapRing = Math.max(0, pl.trapRing - dt);
      if (pl.diveTimer > 0) pl.diveTimer = Math.max(0, pl.diveTimer - dt);

      if (pl.isGK) {
        updateGoalkeeperAI(pl, state, dt);
        continue;
      }

      if (pl.id === state.activePlayerId) {
        var sprint = input.isSprintHeld();
        applyMovement(pl, moveVec.x, moveVec.y, sprint, dt, ball.ownerId === pl.id);
        continue;
      }

      if (pl.team === 'away' && ball.ownerId === pl.id) {
        updateAwayCarrierAI(pl, state, dt);
        continue;
      }

      var roleMap = pl.team === 'home' ? homeDefRoles : awayDefRoles;
      var goalPos = computeOffBallTarget(pl, state, roleMap[pl.id] || 'support');
      var gdx = goalPos.x - pl.x;
      var gdy = goalPos.y - pl.y;
      var gDist = Math.hypot(gdx, gdy);
      if (gDist > 8) {
        applyMovement(pl, gdx / gDist, gdy / gDist, goalPos.sprint, dt, false);
      } else {
        applyMovement(pl, 0, 0, false, dt, false);
        pl.facing = Math.atan2(ball.y - pl.y, ball.x - pl.x);
      }
    }

    resolvePlayerCollisions(state.players);
    updateBallControlAndTackles(state, dt);
  }

  function renderPlayers(ctx, state, time, hoverPoint) {
    var cfg = NP.CONFIG;
    var active = getPlayerById(state.players, state.activePlayerId);
    var ball = state.ball;

    // Identify best pass target to show subtle targeting reticle when active player has ball
    var passHintTarget = null;
    if (active && ball.ownerId === active.id && state.phase === 'playing') {
      passHintTarget = findBestPassTarget(active, state.players, Math.cos(active.facing), Math.sin(active.facing), null);
    }

    // Draw best pass target indicator underneath players
    if (passHintTarget) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 217, 94, 0.58)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(passHintTarget.x, passHintTarget.y, passHintTarget.radius + 9, time * 2.2, time * 2.2 + Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (var i = 0; i < state.players.length; i++) {
      var pl = state.players[i];
      var team = cfg.TEAMS[pl.team];
      var isActive = pl.id === state.activePlayerId;
      var isHovered = hoverPoint && pl.team === 'home' && !pl.isGK && !isActive &&
        Math.hypot(pl.x - hoverPoint.x, pl.y - hoverPoint.y) <= 26;

      ctx.save();

      // Reception trap ripple ring
      if (pl.trapRing > 0) {
        var frac = 1 - pl.trapRing / 0.28;
        ctx.strokeStyle = team.secondary;
        ctx.globalAlpha = (1 - frac) * 0.75;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.radius + 4 + frac * 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Hover switch ring for home teammates
      if (isHovered) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active captain neon ring + curved stamina arc
      if (isActive) {
        var pulse = 1 + 0.08 * Math.sin(time * 7);
        ctx.strokeStyle = cfg.COLORS.captainGold;
        ctx.shadowColor = cfg.COLORS.captainGold;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, (pl.radius + 6) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Compact stamina arc underneath active player
        var stamFrac = pl.stamina / cfg.PHYSICS.staminaMax;
        var stamCol = pl.exhausted || stamFrac < 0.25
          ? cfg.COLORS.staminaLow
          : stamFrac < 0.55
            ? cfg.COLORS.staminaMid
            : cfg.COLORS.staminaGood;
        ctx.strokeStyle = 'rgba(8, 16, 24, 0.75)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.radius + 12, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();

        ctx.strokeStyle = stamCol;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.radius + 12, Math.PI * 0.18, Math.PI * (0.18 + 0.64 * stamFrac));
        ctx.stroke();
      }

      // Shot power charge gauge & aim arrow
      if (isActive && state.isChargingShot && state.shotCharge > 0.02) {
        var ch = state.shotCharge;
        var isChip = ch >= cfg.PHYSICS.chipThreshold;
        var gaugeCol = isChip ? '#5ef2ff' : '#ffd166';
        var ax = pl.x + Math.cos(pl.facing) * (pl.radius + 16 + ch * 32);
        var ay = pl.y + Math.sin(pl.facing) * (pl.radius + 16 + ch * 32);

        ctx.strokeStyle = gaugeCol;
        ctx.lineWidth = 3.2;
        ctx.shadowColor = gaugeCol;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(pl.x + Math.cos(pl.facing) * (pl.radius + 8), pl.y + Math.sin(pl.facing) * (pl.radius + 8));
        ctx.lineTo(ax, ay);
        ctx.stroke();

        // Arrow head
        var headLen = 8;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - Math.cos(pl.facing - 0.5) * headLen, ay - Math.sin(pl.facing - 0.5) * headLen);
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - Math.cos(pl.facing + 0.5) * headLen, ay - Math.sin(pl.facing + 0.5) * headLen);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Power arc above player
        ctx.strokeStyle = gaugeCol;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.radius + 12, -Math.PI * 0.82, -Math.PI * (0.82 - 0.64 * ch));
        ctx.stroke();
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.beginPath();
      ctx.ellipse(pl.x + 2, pl.y + 5, pl.radius * 0.96, pl.radius * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();

      // Player body circle
      var jersey = pl.isGK ? team.gkPrimary : team.primary;
      var trim = pl.isGK ? team.gkTrim : team.trim;

      var bodyGrad = ctx.createRadialGradient(
        pl.x - pl.radius * 0.3,
        pl.y - pl.radius * 0.35,
        3,
        pl.x,
        pl.y,
        pl.radius
      );
      bodyGrad.addColorStop(0, team.secondary);
      bodyGrad.addColorStop(0.35, jersey);
      bodyGrad.addColorStop(1, trim);

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.radius, 0, Math.PI * 2);
      ctx.fill();

      // Crisp rim
      ctx.strokeStyle = pl.exhausted ? '#ff6b6b' : '#f4fbff';
      ctx.lineWidth = isActive ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.radius - 0.6, 0, Math.PI * 2);
      ctx.stroke();

      // Direction facing indicator (subtle shoulder chevron / boot tip)
      var fx = pl.x + Math.cos(pl.facing) * (pl.radius - 1);
      var fy = pl.y + Math.sin(pl.facing) * (pl.radius - 1);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Goalkeeper gloves accent
      if (pl.isGK) {
        var perp = pl.facing + Math.PI / 2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pl.x + Math.cos(pl.facing) * 8 + Math.cos(perp) * 11, pl.y + Math.sin(pl.facing) * 8 + Math.sin(perp) * 11, 3.2, 0, Math.PI * 2);
        ctx.arc(pl.x + Math.cos(pl.facing) * 8 - Math.cos(perp) * 11, pl.y + Math.sin(pl.facing) * 8 - Math.sin(perp) * 11, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Jersey number
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 3;
      ctx.fillText(String(pl.number), pl.x, pl.y + 0.5);
      ctx.shadowBlur = 0;

      // Captain marker triangle above active player's head
      if (isActive) {
        var bob = Math.sin(time * 6) * 2.2;
        var my = pl.y - pl.radius - 12 + bob;
        ctx.fillStyle = cfg.COLORS.captainGold;
        ctx.shadowColor = cfg.COLORS.captainGold;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(pl.x, my + 7);
        ctx.lineTo(pl.x - 6, my - 3);
        ctx.lineTo(pl.x + 6, my - 3);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      ctx.restore();
    }
  }

  NP.createAllPlayers = createAllPlayers;
  NP.resetPlayersForKickoff = resetPlayersForKickoff;
  NP.getPlayerById = getPlayerById;
  NP.findBestPassTarget = findBestPassTarget;
  NP.performPass = performPass;
  NP.performShot = performShot;
  NP.updatePlayers = updatePlayers;
  NP.renderPlayers = renderPlayers;
})();
