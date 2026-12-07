(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function createInputController(canvas, callbacks) {
    var keys = Object.create(null);
    var pendingPass = false;
    var pendingSwitch = false;
    var pendingShootTap = false;
    var pendingClick = null;
    var hoverPoint = null;

    function toCanvasPoint(evt) {
      var rect = canvas.getBoundingClientRect();
      var scaleX = NP.CONFIG.CANVAS_WIDTH / (rect.width || 1);
      var scaleY = NP.CONFIG.CANVAS_HEIGHT / (rect.height || 1);
      return {
        x: (evt.clientX - rect.left) * scaleX,
        y: (evt.clientY - rect.top) * scaleY
      };
    }

    function onKeyDown(evt) {
      var code = evt.code || evt.key;
      if (callbacks && callbacks.onInteract) callbacks.onInteract();

      // Prevent browser scrolling on game keys
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Tab'
      ) {
        evt.preventDefault();
      }

      var wasDown = !!keys[code];
      keys[code] = true;

      if (!wasDown) {
        if (code === 'KeyX') {
          pendingPass = true;
        } else if (code === 'KeyQ' || code === 'Tab') {
          pendingSwitch = true;
        } else if (code === 'Space') {
          pendingShootTap = true;
        } else if (code === 'KeyP') {
          if (callbacks && callbacks.onTogglePause) callbacks.onTogglePause();
        } else if (code === 'KeyM') {
          if (callbacks && callbacks.onToggleMute) callbacks.onToggleMute();
        } else if (code === 'KeyR') {
          if (callbacks && callbacks.onRestart) callbacks.onRestart();
        }
      }
    }

    function onKeyUp(evt) {
      var code = evt.code || evt.key;
      keys[code] = false;
    }

    function onBlur() {
      for (var k in keys) {
        keys[k] = false;
      }
    }

    function onMouseMove(evt) {
      hoverPoint = toCanvasPoint(evt);
    }

    function onMouseLeave() {
      hoverPoint = null;
    }

    function onMouseDown(evt) {
      if (callbacks && callbacks.onInteract) callbacks.onInteract();
      var pt = toCanvasPoint(evt);
      pendingClick = { x: pt.x, y: pt.y, button: evt.button };
    }

    function onContextMenu(evt) {
      evt.preventDefault();
    }

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('contextmenu', onContextMenu);

    function getMoveVector() {
      var x = 0;
      var y = 0;
      if (keys.KeyA || keys.ArrowLeft) x -= 1;
      if (keys.KeyD || keys.ArrowRight) x += 1;
      if (keys.KeyW || keys.ArrowUp) y -= 1;
      if (keys.KeyS || keys.ArrowDown) y += 1;
      var len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      return { x: x, y: y };
    }

    function isSprintHeld() {
      return !!(keys.ShiftLeft || keys.ShiftRight);
    }

    function isShootHeld() {
      return !!keys.Space;
    }

    function consumePass() {
      var v = pendingPass;
      pendingPass = false;
      return v;
    }

    function consumeSwitch() {
      var v = pendingSwitch;
      pendingSwitch = false;
      return v;
    }

    function consumeShootTap() {
      var v = pendingShootTap;
      pendingShootTap = false;
      return v;
    }

    function consumeClick() {
      var v = pendingClick;
      pendingClick = null;
      return v;
    }

    function getHoverPoint() {
      return hoverPoint;
    }

    function clearTransient() {
      pendingPass = false;
      pendingSwitch = false;
      pendingShootTap = false;
      pendingClick = null;
    }

    return {
      getMoveVector: getMoveVector,
      isSprintHeld: isSprintHeld,
      isShootHeld: isShootHeld,
      consumePass: consumePass,
      consumeSwitch: consumeSwitch,
      consumeShootTap: consumeShootTap,
      consumeClick: consumeClick,
      getHoverPoint: getHoverPoint,
      clearTransient: clearTransient
    };
  }

  NP.createInputController = createInputController;
})();
