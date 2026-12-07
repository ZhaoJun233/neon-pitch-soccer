(function () {
  'use strict';

  var NP = (window.NeonPitch = window.NeonPitch || {});

  function createAudioEngine() {
    var ctx = null;
    var muted = false;
    var noiseBuffer = null;

    function ensureContext() {
      if (muted) return null;
      if (!ctx) {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          ctx = new AudioCtx();
        } catch (err) {
          return null;
        }
      }
      if (ctx && ctx.state === 'suspended') {
        try {
          ctx.resume();
        } catch (err) {
          // Ignored until next user gesture.
        }
      }
      if (ctx && !noiseBuffer) {
        var len = Math.floor(ctx.sampleRate * 1.5);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        var data = noiseBuffer.getChannelData(0);
        for (var i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      return ctx;
    }

    function unlock() {
      ensureContext();
    }

    function isMuted() {
      return muted;
    }

    function toggleMute() {
      muted = !muted;
      return muted;
    }

    function setMuted(val) {
      muted = !!val;
    }

    function playKick(power) {
      var c = ensureContext();
      if (!c) return;
      var now = c.currentTime;
      var strength = Math.max(0.25, Math.min(1, power || 0.5));

      // Low-end leather thump
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 + strength * 75, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.11 + strength * 0.05);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26 * strength, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13 + strength * 0.06);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.22);

      // Crisp boot strike noise burst
      if (noiseBuffer) {
        var src = c.createBufferSource();
        src.buffer = noiseBuffer;
        var filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950 + strength * 800, now);
        filter.Q.setValueAtTime(1.4, now);

        var nGain = c.createGain();
        nGain.gain.setValueAtTime(0.14 * strength, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

        src.connect(filter);
        filter.connect(nGain);
        nGain.connect(c.destination);
        src.start(now);
        src.stop(now + 0.07);
      }
    }

    function playPass() {
      playKick(0.45);
    }

    function playSave() {
      var c = ensureContext();
      if (!c || !noiseBuffer) return;
      var now = c.currentTime;

      var src = c.createBufferSource();
      src.buffer = noiseBuffer;
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.14);

      var gain = c.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(now);
      src.stop(now + 0.16);
    }

    function playPostClang() {
      var c = ensureContext();
      if (!c) return;
      var now = c.currentTime;
      var freqs = [520, 784, 1185];
      for (var i = 0; i < freqs.length; i++) {
        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i], now);
        gain.gain.setValueAtTime(0.11 / (i + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.32 - i * 0.06);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + 0.35);
      }
    }

    function whistleBurst(c, startTime, duration, baseFreq) {
      var osc1 = c.createOscillator();
      var osc2 = c.createOscillator();
      var lfo = c.createOscillator();
      var lfoGain = c.createGain();
      var gain = c.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(baseFreq, startTime);
      osc2.frequency.setValueAtTime(baseFreq * 1.035, startTime);

      // Pea-whistle trill modulation
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(36, startTime);
      lfoGain.gain.setValueAtTime(95, startTime);
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfoGain.connect(osc2.frequency);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.14, startTime + 0.025);
      gain.gain.setValueAtTime(0.13, startTime + Math.max(0.04, duration - 0.05));
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(c.destination);

      lfo.start(startTime);
      osc1.start(startTime);
      osc2.start(startTime);

      var stopAt = startTime + duration + 0.02;
      lfo.stop(stopAt);
      osc1.stop(stopAt);
      osc2.stop(stopAt);
    }

    function playWhistle(kind) {
      var c = ensureContext();
      if (!c) return;
      var now = c.currentTime;
      if (kind === 'fulltime') {
        whistleBurst(c, now, 0.24, 2850);
        whistleBurst(c, now + 0.30, 0.24, 2850);
        whistleBurst(c, now + 0.62, 0.62, 2780);
      } else if (kind === 'goal') {
        whistleBurst(c, now, 0.36, 2940);
      } else {
        whistleBurst(c, now, 0.28, 2860);
      }
    }

    function playGoalCheer() {
      var c = ensureContext();
      if (!c) return;
      var now = c.currentTime;

      playWhistle('goal');

      // Synthesized stadium crowd roar (dual filtered noise bands)
      if (noiseBuffer) {
        var bands = [
          { freq: 620, q: 0.9, peak: 0.20, dur: 1.85 },
          { freq: 1450, q: 1.2, peak: 0.12, dur: 1.65 }
        ];
        for (var i = 0; i < bands.length; i++) {
          var b = bands[i];
          var src = c.createBufferSource();
          src.buffer = noiseBuffer;
          src.loop = true;

          var filter = c.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(b.freq * 0.75, now);
          filter.frequency.linearRampToValueAtTime(b.freq * 1.15, now + 0.35);
          filter.frequency.linearRampToValueAtTime(b.freq * 0.85, now + b.dur);
          filter.Q.setValueAtTime(b.q, now);

          var gain = c.createGain();
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(b.peak, now + 0.22);
          gain.gain.setValueAtTime(b.peak * 0.85, now + 0.95);
          gain.gain.exponentialRampToValueAtTime(0.001, now + b.dur);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(c.destination);
          src.start(now);
          src.stop(now + b.dur + 0.05);
        }
      }

      // Triumphant neon stadium chord chime
      var notes = [330, 415.3, 493.88, 659.25];
      for (var n = 0; n < notes.length; n++) {
        var osc = c.createOscillator();
        var g = c.createGain();
        osc.type = 'sawtooth';
        var filt = c.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(1400, now + n * 0.055);

        osc.frequency.setValueAtTime(notes[n], now + n * 0.055);
        g.gain.setValueAtTime(0.001, now + n * 0.055);
        g.gain.linearRampToValueAtTime(0.045, now + n * 0.055 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0008, now + n * 0.055 + 0.72);

        osc.connect(filt);
        filt.connect(g);
        g.connect(c.destination);
        osc.start(now + n * 0.055);
        osc.stop(now + n * 0.055 + 0.78);
      }
    }

    return {
      unlock: unlock,
      isMuted: isMuted,
      toggleMute: toggleMute,
      setMuted: setMuted,
      playKick: playKick,
      playPass: playPass,
      playSave: playSave,
      playPostClang: playPostClang,
      playWhistle: playWhistle,
      playGoalCheer: playGoalCheer
    };
  }

  NP.createAudioEngine = createAudioEngine;
})();
