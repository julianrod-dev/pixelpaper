// Custom pixel art media player (GIF, animated WebP/APNG, static PNG/JPG, WebM/MP4)
// + unified host config router for PixelPaper (Living Worlds + CanvasCycle Extra + Custom).
(function () {
  "use strict";

  var customState = {
    active: false,
    filename: null,
    loadToken: 0,
    rafId: 0,
    speed: 1.0,
    fps: 30,
    gifStream: null,
    frames: null,
    frameIdx: 0,
    lastStepTs: 0,
    width: 0,
    height: 0,
    imageData: null,
    videoEl: null,
    offCanvas: null,
    offCtx: null
  };

  function loadArrayBuffer(url) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url, true);
      xhr.responseType = "arraybuffer";
      xhr.onload = function () {
        if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.response)) {
          resolve(xhr.response);
        } else {
          reject(new Error("XHR status " + xhr.status + " for " + url));
        }
      };
      xhr.onerror = function () {
        reject(new Error("XHR network error for " + url));
      };
      xhr.send();
    });
  }

  function getCanvasAndCtx() {
    var canvas = document.getElementById("mycanvas");
    if (!canvas) return null;
    if (!window.CC.ctx) window.CC.ctx = canvas.getContext("2d");
    return { canvas: canvas, ctx: window.CC.ctx };
  }

  function prepareCanvasSize(w, h) {
    var pair = getCanvasAndCtx();
    if (!pair) return null;
    if (pair.canvas.width !== w || pair.canvas.height !== h) {
      pair.canvas.width = w;
      pair.canvas.height = h;
      window.CC.imageData = null;
    }
    customState.width = w;
    customState.height = h;
    customState.imageData = pair.ctx.createImageData(w, h);
    if (window.CC && window.CC.handleResize) {
      window.CC.handleResize();
    }
    return pair;
  }

  function stopCustom() {
    customState.active = false;
    customState.loadToken++;
    if (customState.rafId) {
      cancelAnimationFrame(customState.rafId);
      customState.rafId = 0;
    }
    if (customState.videoEl) {
      try {
        customState.videoEl.pause();
        customState.videoEl.removeAttribute("src");
        customState.videoEl.load();
      } catch (e) {}
      customState.videoEl = null;
    }
    customState.gifStream = null;
    customState.frames = null;
    customState.filename = null;
  }

  function startGifStreamLoop(token) {
    var pair = getCanvasAndCtx();
    var stream = customState.gifStream;
    if (!pair || !stream || stream.frameCount === 0) return;

    function drawFrame(idx) {
      var rgba = stream.renderFrame(idx);
      customState.imageData.data.set(rgba);
      pair.ctx.putImageData(customState.imageData, 0, 0);
    }

    customState.frameIdx = 0;
    customState.lastStepTs = performance.now();
    drawFrame(0);

    if (stream.frameCount === 1) return;

    function tick(now) {
      if (!customState.active || customState.loadToken !== token) return;
      customState.rafId = requestAnimationFrame(tick);

      var speed = Math.max(0.05, customState.speed || 1.0);
      var delay = stream.getDelayMs(customState.frameIdx) / speed;
      if (now - customState.lastStepTs >= delay) {
        customState.lastStepTs = now;
        customState.frameIdx = (customState.frameIdx + 1) % stream.frameCount;
        drawFrame(customState.frameIdx);
      }
    }

    customState.rafId = requestAnimationFrame(tick);
  }

  function startFrameArrayLoop(token) {
    var pair = getCanvasAndCtx();
    if (!pair || !customState.frames || customState.frames.length === 0) return;

    function drawFrame(idx) {
      customState.imageData.data.set(customState.frames[idx].data);
      pair.ctx.putImageData(customState.imageData, 0, 0);
    }

    customState.frameIdx = 0;
    customState.lastStepTs = performance.now();
    drawFrame(0);

    if (customState.frames.length === 1) return;

    function tick(now) {
      if (!customState.active || customState.loadToken !== token) return;
      customState.rafId = requestAnimationFrame(tick);

      var speed = Math.max(0.05, customState.speed || 1.0);
      var delay = customState.frames[customState.frameIdx].delayMs / speed;
      if (now - customState.lastStepTs >= delay) {
        customState.lastStepTs = now;
        customState.frameIdx = (customState.frameIdx + 1) % customState.frames.length;
        drawFrame(customState.frameIdx);
      }
    }

    customState.rafId = requestAnimationFrame(tick);
  }

  function loadGif(url, token) {
    loadArrayBuffer(url)
      .then(function (buf) {
        if (!customState.active || customState.loadToken !== token) return;
        var stream = window.PixelPaperGif.createStream(buf);
        if (!stream || stream.frameCount === 0) {
          throw new Error("GIF has no frames");
        }
        prepareCanvasSize(stream.width, stream.height);
        customState.gifStream = stream;
        if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
        startGifStreamLoop(token);
      })
      .catch(function (err) {
        console.error("[pixelpaper-custom] GIF load failed:", err);
        if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
      });
  }

  function loadImageOrAnimated(url, mime, token) {
    if (typeof window.ImageDecoder !== "undefined" && (mime === "image/webp" || mime === "image/png")) {
      loadArrayBuffer(url)
        .then(function (buf) {
          if (!customState.active || customState.loadToken !== token) return null;
          var decoder = new window.ImageDecoder({ data: buf, type: mime });
          return decoder.tracks.ready.then(function () {
            var count = decoder.tracks.selectedTrack ? decoder.tracks.selectedTrack.frameCount : 1;
            if (count <= 1) {
              decoder.close();
              return null;
            }
            var frames = [];
            var off = document.createElement("canvas");
            var octx = null;
            var chain = Promise.resolve();
            for (var i = 0; i < count; i++) {
              (function (idx) {
                chain = chain.then(function () {
                  return decoder.decode({ frameIndex: idx }).then(function (res) {
                    var vf = res.image;
                    if (!octx) {
                      off.width = vf.displayWidth;
                      off.height = vf.displayHeight;
                      octx = off.getContext("2d");
                    }
                    octx.clearRect(0, 0, off.width, off.height);
                    octx.drawImage(vf, 0, 0);
                    var imgData = octx.getImageData(0, 0, off.width, off.height);
                    var delayMs = vf.duration ? Math.max(16, Math.round(vf.duration / 1000)) : 100;
                    vf.close();
                    frames.push({ data: new Uint8ClampedArray(imgData.data), delayMs: delayMs });
                  });
                });
              })(i);
            }
            return chain.then(function () {
              decoder.close();
              if (!customState.active || customState.loadToken !== token) return "done";
              prepareCanvasSize(off.width, off.height);
              customState.frames = frames;
              if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
              startFrameArrayLoop(token);
              return "done";
            });
          });
        })
        .then(function (status) {
          if (status !== "done" && customState.active && customState.loadToken === token) {
            loadStaticImage(url, token);
          }
        })
        .catch(function () {
          if (customState.active && customState.loadToken === token) {
            loadStaticImage(url, token);
          }
        });
      return;
    }

    loadStaticImage(url, token);
  }

  function loadStaticImage(url, token) {
    var img = new Image();
    img.onload = function () {
      if (!customState.active || customState.loadToken !== token) return;
      var w = img.naturalWidth || 640;
      var h = img.naturalHeight || 480;
      var pair = prepareCanvasSize(w, h);
      if (!pair) return;

      if (!customState.offCanvas) {
        customState.offCanvas = document.createElement("canvas");
        customState.offCtx = customState.offCanvas.getContext("2d");
      }
      customState.offCanvas.width = w;
      customState.offCanvas.height = h;
      customState.offCtx.clearRect(0, 0, w, h);
      customState.offCtx.drawImage(img, 0, 0, w, h);
      var data = customState.offCtx.getImageData(0, 0, w, h);
      pair.ctx.putImageData(data, 0, 0);
      if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
    };
    img.onerror = function () {
      console.error("[pixelpaper-custom] Image load failed:", url);
      if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
    };
    img.src = url;
  }

  function loadVideo(url, token) {
    var video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    video.playbackRate = Math.max(0.1, customState.speed || 1.0);
    customState.videoEl = video;

    video.addEventListener("loadeddata", function () {
      if (!customState.active || customState.loadToken !== token) return;
      var w = video.videoWidth || 640;
      var h = video.videoHeight || 360;
      var pair = prepareCanvasSize(w, h);
      if (!pair) return;

      if (!customState.offCanvas) {
        customState.offCanvas = document.createElement("canvas");
        customState.offCtx = customState.offCanvas.getContext("2d");
      }
      customState.offCanvas.width = w;
      customState.offCanvas.height = h;
      if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
      video.play().catch(function () {});

      var lastDraw = 0;
      function tick(now) {
        if (!customState.active || customState.loadToken !== token) return;
        customState.rafId = requestAnimationFrame(tick);
        var minInterval = 1000 / Math.max(5, customState.fps || 30);
        if (now - lastDraw < minInterval) return;
        if (video.readyState >= 2) {
          lastDraw = now;
          customState.offCtx.drawImage(video, 0, 0, w, h);
          var frameData = customState.offCtx.getImageData(0, 0, w, h);
          pair.ctx.putImageData(frameData, 0, 0);
        }
      }
      customState.rafId = requestAnimationFrame(tick);
    });
    video.addEventListener("error", function () {
      console.error("[pixelpaper-custom] Video load failed:", url);
      if (window.CC && window.CC.hideLoading) window.CC.hideLoading();
    });
    video.src = url;
  }

  function loadCustom(filename, opts) {
    opts = opts || {};
    customState.speed = opts.speed !== undefined ? opts.speed : customState.speed;
    customState.fps = opts.fps !== undefined ? opts.fps : customState.fps;

    if (customState.active && customState.filename === filename) {
      if (customState.videoEl) {
        customState.videoEl.playbackRate = Math.max(0.1, customState.speed || 1.0);
      }
      return;
    }

    stopCustom();
    if (window.CC) {
      window.CC.stop();
      window.CC.stopSceneAudio();
      window.CC.bmp = null;
      window.CC.sceneIdx = -1;
      window.CC.extraSceneId = null;
      window.CC.activeExtraScene = null;
      window.CC.showLoading();
    }

    customState.active = true;
    customState.filename = filename;
    var token = customState.loadToken;
    // Same-origin relative path under pixelpaper://app/__custom__/ for full WebKitGTK XHR compatibility
    var url = "__custom__/" + encodeURIComponent(filename);
    var lower = String(filename || "").toLowerCase();

    if (lower.endsWith(".gif")) {
      loadGif(url, token);
    } else if (lower.endsWith(".webm") || lower.endsWith(".mp4")) {
      loadVideo(url, token);
    } else if (lower.endsWith(".webp")) {
      loadImageOrAnimated(url, "image/webp", token);
    } else if (lower.endsWith(".png") || lower.endsWith(".apng")) {
      loadImageOrAnimated(url, "image/png", token);
    } else {
      loadStaticImage(url, token);
    }
  }

  window.PixelPaperCustom = {
    load: loadCustom,
    stop: stopCustom,
    isActive: function () {
      return customState.active;
    },
    setSpeed: function (s) {
      customState.speed = s;
      if (customState.videoEl) customState.videoEl.playbackRate = Math.max(0.1, s || 1.0);
    },
    setFps: function (f) {
      customState.fps = f;
    }
  };

  var randomTimer = null;
  var lastRandomConfig = "";
  var todTimer = null;
  var todState = {
    enabled: true,
    syncTime: true,
    fixedHour: 12,
    timeMult: 1,
    offsetSec: 12 * 3600,
    lastTickMs: 0,
    activeKind: "living-worlds", // living-worlds | extra | custom
    activeExtraBase: "day"
  };

  function computeTintStrength() {
    if (!todState.enabled) return 0.0;
    if (todState.activeKind === "living-worlds") return 0.0; // Native 24h palettes already handle lighting
    if (todState.activeKind === "extra") {
      if (todState.activeExtraBase === "night" || todState.activeExtraBase === "native24h") return 0.0;
      if (todState.activeExtraBase === "dusk") return 0.5;
      return 1.0;
    }
    return 1.0; // custom GIF / WebP / PNG / video
  }

  function updateWebGLTimeOfDay() {
    if (!window.LivingWorldsUpscaler || !window.LivingWorldsUpscaler.setTimeOfDay) return;
    var strength = computeTintStrength();
    if (strength <= 0.001) {
      window.LivingWorldsUpscaler.setTimeOfDay(12.0, 0.0);
      return;
    }

    var nowMs = Date.now();
    if (todState.syncTime) {
      if (todState.timeMult == 1) {
        var d = new Date();
        todState.offsetSec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
      } else {
        var dtSec = todState.lastTickMs ? (nowMs - todState.lastTickMs) / 1000.0 : 0;
        todState.offsetSec = (todState.offsetSec + dtSec * todState.timeMult) % 86400;
      }
    } else {
      todState.offsetSec = (todState.fixedHour || 12) * 3600;
    }
    todState.lastTickMs = nowMs;

    var hour = todState.offsetSec / 3600.0;
    window.LivingWorldsUpscaler.setTimeOfDay(hour, strength);
  }

  function ensureTodTimer() {
    if (todTimer) return;
    todTimer = setInterval(updateWebGLTimeOfDay, 1000);
  }

  function pickRandomFromPool(pool, currentKey) {
    if (!pool || pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    for (var attempt = 0; attempt < 12; attempt++) {
      var pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick !== currentKey) return pick;
    }
    return pool[0];
  }

  function activateSceneKey(key, cfg) {
    var s = String(key);
    if (s.indexOf("custom:") === 0) {
      todState.activeKind = "custom";
      todState.activeExtraBase = "day";
      updateWebGLTimeOfDay();
      loadCustom(s.slice(7), { speed: cfg.speed, fps: cfg.fps });
    } else if (s.indexOf("extra:") === 0) {
      var extraId = s.slice(6);
      var extraMeta = window.CC.findExtraScene ? window.CC.findExtraScene(extraId) : null;
      todState.activeKind = "extra";
      todState.activeExtraBase = (extraMeta && extraMeta.baseTime) ? extraMeta.baseTime : "day";
      updateWebGLTimeOfDay();
      window.CC.switchExtraScene(extraId);
    } else {
      var num = parseInt(s, 10);
      if (isNaN(num) || num < 0 || num >= scenes.length) num = 0;
      todState.activeKind = "living-worlds";
      todState.activeExtraBase = "day";
      updateWebGLTimeOfDay();
      window.CC.switchScene(num);
    }
  }

  window.PixelPaperHost = {
    applyConfig: function (cfg) {
      if (!window.CC) return;

      document.body.style.backgroundColor = "rgb(0,0,0)";
      window.CC.setSpeed(cfg.speed);
      window.CC.settings.targetFPS = cfg.fps;
      window.CC.blendShift = !!cfg.blend_shift;
      window.CC.stretch = cfg.stretch || "horizontal";
      window.CC.audioVolume = cfg.audio_volume;
      window.CC.settings.transitionFade = !!cfg.transition_fade;
      window.PixelPaperCustom.setSpeed(cfg.speed);
      window.PixelPaperCustom.setFps(cfg.fps);

      if (cfg.audio_enabled) {
        if (!window.CC.audioEnabled) {
          window.CC.audioEnabled = true;
          window.CC.stopSceneAudio();
          window.CC.startSceneAudio();
        }
      } else {
        window.CC.audioEnabled = false;
        window.CC.stopSceneAudio();
      }

      todState.enabled = cfg.time_tint !== false;
      todState.syncTime = !!cfg.sync_time;
      todState.fixedHour = cfg.time !== undefined ? cfg.time : 12;
      todState.timeMult = cfg.time_mult || 1;
      todState.lastTickMs = Date.now();

      if (cfg.sync_time) {
        window.CC.syncTime = true;
        var now = new Date();
        var sec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
        window.CC.timeOffset = sec;
        todState.offsetSec = sec;
      } else {
        window.CC.syncTime = false;
        var fixedSec = (cfg.time || 12) * 3600;
        window.CC.timeOffset = fixedSec;
        todState.offsetSec = fixedSec;
      }
      window.CC.timeMult = cfg.time_mult || 1;
      ensureTodTimer();

      if (window.LivingWorldsUpscaler) {
        window.LivingWorldsUpscaler.setMode(cfg.shader || "soft");
      }

      var randomKey = cfg.random_mode ? JSON.stringify([cfg.random_delay, cfg.random_pool]) : "";
      if (!cfg.random_mode && randomTimer) {
        clearInterval(randomTimer);
        randomTimer = null;
        lastRandomConfig = "";
      }

      if (cfg.calendar_mode) {
        todState.activeKind = "living-worlds";
        updateWebGLTimeOfDay();
        window.CC.switchScene(window.CC.findSceneByMonth());
      } else if (cfg.random_mode && cfg.random_pool && cfg.random_pool.length > 0) {
        if (randomKey !== lastRandomConfig) {
          if (randomTimer) clearInterval(randomTimer);
          lastRandomConfig = randomKey;
          var currentKey = null;
          var next = function () {
            currentKey = pickRandomFromPool(cfg.random_pool, currentKey);
            if (currentKey !== null) activateSceneKey(currentKey, cfg);
          };
          next();
          randomTimer = setInterval(next, Math.max(1, cfg.random_delay || 10) * 60 * 1000);
        } else {
          updateWebGLTimeOfDay();
        }
      } else {
        activateSceneKey(cfg.scene, cfg);
      }

      updateWebGLTimeOfDay();
      window.CC.handleResize();
    }
  };
})();
