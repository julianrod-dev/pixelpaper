(function () {
  "use strict";

  if (window.__LW_UPSCALER_INSTALLED__) return;
  window.__LW_UPSCALER_INSTALLED__ = true;

  var VERT_PASS = [
    "attribute vec2 a_pos;",
    "varying vec2 v_uv;",
    "void main() {",
    "  v_uv = a_pos * 0.5 + 0.5;",
    "  gl_Position = vec4(a_pos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var VERT_SCREEN = [
    "attribute vec2 a_pos;",
    "varying vec2 v_uv;",
    "void main() {",
    "  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);",
    "  gl_Position = vec4(a_pos, 0.0, 1.0);",
    "}"
  ].join("\n");

  // Pass 1: Pattern-aware edge-preserving de-dither
  var FRAG_DEDITHER = [
    "precision highp float;",
    "uniform sampler2D u_tex;",
    "uniform vec2 u_texel;",
    "uniform float u_strength;",
    "varying vec2 v_uv;",
    "",
    "float cdist(vec3 a, vec3 b) {",
    "  vec3 d = a - b;",
    "  float y = 0.299 * d.r + 0.587 * d.g + 0.114 * d.b;",
    "  float u = -0.169 * d.r - 0.331 * d.g + 0.500 * d.b;",
    "  float v = 0.500 * d.r - 0.419 * d.g - 0.081 * d.b;",
    "  return sqrt(y * y * 2.0 + u * u + v * v);",
    "}",
    "",
    "vec3 s(float dx, float dy) {",
    "  return texture2D(u_tex, v_uv + vec2(dx, dy) * u_texel).rgb;",
    "}",
    "",
    "void main() {",
    "  vec3 c = s(0.0, 0.0);",
    "  if (u_strength <= 0.001) {",
    "    gl_FragColor = vec4(c, 1.0);",
    "    return;",
    "  }",
    "",
    "  vec3 n  = s( 0.0, -1.0);",
    "  vec3 so = s( 0.0,  1.0);",
    "  vec3 w  = s(-1.0,  0.0);",
    "  vec3 e  = s( 1.0,  0.0);",
    "  vec3 nw = s(-1.0, -1.0);",
    "  vec3 ne = s( 1.0, -1.0);",
    "  vec3 sw = s(-1.0,  1.0);",
    "  vec3 se = s( 1.0,  1.0);",
    "  vec3 ww = s(-2.0,  0.0);",
    "  vec3 ee = s( 2.0,  0.0);",
    "  vec3 nn = s( 0.0, -2.0);",
    "  vec3 ss = s( 0.0,  2.0);",
    "",
    "  float diagSim = 0.25 * (cdist(c, nw) + cdist(c, ne) + cdist(c, sw) + cdist(c, se));",
    "  vec3 cardAvg = 0.25 * (n + so + w + e);",
    "  float cardSpread = 0.25 * (cdist(n, cardAvg) + cdist(so, cardAvg) + cdist(w, cardAvg) + cdist(e, cardAvg));",
    "  float cCardDiff = cdist(c, cardAvg);",
    "  float cbWeight = (1.0 - smoothstep(0.04, 0.16, diagSim))",
    "                 * (1.0 - smoothstep(0.04, 0.18, cardSpread))",
    "                 * smoothstep(0.02, 0.08, cCardDiff)",
    "                 * (1.0 - smoothstep(0.28, 0.55, cCardDiff));",
    "",
    "  float hPair = cdist(w, e);",
    "  float hAlt  = min(cdist(c, ww), cdist(c, ee));",
    "  vec3 hAvg = 0.5 * (w + e);",
    "  float hDiff = cdist(c, hAvg);",
    "  float hWeight = (1.0 - smoothstep(0.03, 0.13, hPair))",
    "                * (1.0 - smoothstep(0.03, 0.15, hAlt))",
    "                * smoothstep(0.02, 0.08, hDiff)",
    "                * (1.0 - smoothstep(0.25, 0.50, hDiff));",
    "",
    "  float vPair = cdist(n, so);",
    "  float vAlt  = min(cdist(c, nn), cdist(c, ss));",
    "  vec3 vAvg = 0.5 * (n + so);",
    "  float vDiff = cdist(c, vAvg);",
    "  float vWeight = (1.0 - smoothstep(0.03, 0.13, vPair))",
    "                * (1.0 - smoothstep(0.03, 0.15, vAlt))",
    "                * smoothstep(0.02, 0.08, vDiff)",
    "                * (1.0 - smoothstep(0.25, 0.50, vDiff));",
    "",
    "  float wSum = 1.0;",
    "  vec3 bSum = c;",
    "  float bwN = 1.0 - smoothstep(0.02, 0.10, cdist(c, n));  bSum += n  * bwN * 0.35; wSum += bwN * 0.35;",
    "  float bwS = 1.0 - smoothstep(0.02, 0.10, cdist(c, so)); bSum += so * bwS * 0.35; wSum += bwS * 0.35;",
    "  float bwW = 1.0 - smoothstep(0.02, 0.10, cdist(c, w));  bSum += w  * bwW * 0.35; wSum += bwW * 0.35;",
    "  float bwE = 1.0 - smoothstep(0.02, 0.10, cdist(c, e));  bSum += e  * bwE * 0.35; wSum += bwE * 0.35;",
    "  vec3 gentle = bSum / wSum;",
    "",
    "  vec3 outCol = mix(c, gentle, 0.45 * u_strength);",
    "  outCol = mix(outCol, 0.5 * (c + hAvg), hWeight * 0.65 * u_strength);",
    "  outCol = mix(outCol, 0.5 * (c + vAvg), vWeight * 0.65 * u_strength);",
    "  outCol = mix(outCol, 0.5 * (c + cardAvg), cbWeight * 0.85 * u_strength);",
    "",
    "  gl_FragColor = vec4(outCol, 1.0);",
    "}"
  ].join("\n");

  // Pass 2: Hyllian xBR-lv2 / Catmull-Rom / Pixelated + optional 24h atmospheric time-of-day grading
  var FRAG_XBR = [
    "precision highp float;",
    "uniform sampler2D u_tex;",
    "uniform vec2 u_texSize;",
    "uniform vec2 u_outSize;",
    "uniform int u_mode;", // 0 = pixelated, 1 = painterly, 2 = xbr, 3 = soft, 4 = smooth
    "uniform vec3 u_todGain;",
    "uniform vec3 u_todShadow;",
    "uniform float u_todSat;",
    "uniform float u_todStrength;",
    "varying vec2 v_uv;",
    "",
    "vec3 applyTimeOfDay(vec3 col) {",
    "  if (u_todStrength <= 0.001) return col;",
    "  float luma = dot(col, vec3(0.299, 0.587, 0.114));",
    "  vec3 satCol = mix(vec3(luma), col, u_todSat);",
    "  // Keep bright highlights, lanterns, water reflections & fire luminous at night",
    "  float hiMask = smoothstep(0.66, 0.98, luma);",
    "  vec3 effGain = mix(u_todGain, mix(u_todGain, vec3(1.0), 0.58), hiMask);",
    "  vec3 graded = satCol * effGain + u_todShadow * (1.0 - luma);",
    "  return clamp(mix(col, graded, u_todStrength), 0.0, 1.0);",
    "}",
    "",
    "float df(vec3 A, vec3 B) {",
    "  vec3 d = A - B;",
    "  float y = abs(0.299 * d.r + 0.587 * d.g + 0.114 * d.b);",
    "  float u = abs(-0.169 * d.r - 0.331 * d.g + 0.500 * d.b);",
    "  float v = abs(0.500 * d.r - 0.419 * d.g - 0.081 * d.b);",
    "  return 48.0 * y + 7.0 * u + 6.0 * v;",
    "}",
    "",
    "vec3 sampleTexel(vec2 baseIdx, vec2 off, vec2 invSize) {",
    "  return texture2D(u_tex, (baseIdx + off + 0.5) * invSize).rgb;",
    "}",
    "",
    "vec4 evalCorner(",
    "  vec2 q, float aa,",
    "  vec3 e, vec3 f, vec3 h, vec3 i,",
    "  vec3 b, vec3 d, vec3 c, vec3 g,",
    "  vec3 f4, vec3 i4, vec3 h5, vec3 i5",
    ") {",
    "  float ef = df(e, f);",
    "  float eh = df(e, h);",
    "  if (ef < 0.01 || eh < 0.01) return vec4(0.0);",
    "",
    "  float wd1 = df(e, c) + df(e, g) + df(i, h5) + df(i, f4) + 4.0 * df(h, f);",
    "  float wd2 = df(h, d) + df(h, i5) + df(f, i4) + df(f, b) + 4.0 * df(e, i);",
    "",
    "  if (wd1 >= wd2) return vec4(0.0);",
    "",
    "  float edgeConf = smoothstep(0.0, 2.2, wd2 - wd1);",
    "  float ke = df(f, g);",
    "  float ki = df(h, c);",
    "",
    "  bool leftCond = (2.0 * ke <= ki) && (df(e, g) > 0.4) && (df(d, g) > 0.4);",
    "  bool upCond   = (ke >= 2.0 * ki) && (df(e, c) > 0.4) && (df(b, c) > 0.4);",
    "",
    "  float d45 = (q.x + q.y - 0.5) * 0.70710678;",
    "  float dL  = (0.5 * q.x + q.y - 0.25) * 0.89442719;",
    "  float dU  = (q.x + 0.5 * q.y - 0.25) * 0.89442719;",
    "",
    "  float dist = d45;",
    "  if (leftCond && !upCond) {",
    "    dist = dL;",
    "  } else if (upCond && !leftCond) {",
    "    dist = dU;",
    "  }",
    "",
    "  float mask = smoothstep(-aa, aa, dist) * edgeConf;",
    "  if (mask <= 0.001) return vec4(0.0);",
    "",
    "  float fhMix = smoothstep(-1.5, 1.5, ef - eh);",
    "  vec3 px = mix(f, h, fhMix);",
    "  return vec4(px, mask);",
    "}",
    "",
    "vec3 sampleCatmullRom(vec2 uv, vec2 texSize) {",
    "  vec2 pos = uv * texSize - 0.5;",
    "  vec2 f = fract(pos);",
    "  vec2 i = floor(pos);",
    "  vec2 inv = 1.0 / texSize;",
    "",
    "  vec2 f2 = f * f;",
    "  vec2 f3 = f2 * f;",
    "",
    "  vec2 w0 = -0.5 * f3 + f2 - 0.5 * f;",
    "  vec2 w1 =  1.5 * f3 - 2.5 * f2 + 1.0;",
    "  vec2 w2 = -1.5 * f3 + 2.0 * f2 + 0.5 * f;",
    "  vec2 w3 =  0.5 * f3 - 0.5 * f2;",
    "",
    "  vec3 col = vec3(0.0);",
    "  for (int y = -1; y <= 2; y++) {",
    "    float wy = (y == -1) ? w0.y : ((y == 0) ? w1.y : ((y == 1) ? w2.y : w3.y));",
    "    vec3 row = vec3(0.0);",
    "    for (int x = -1; x <= 2; x++) {",
    "      float wx = (x == -1) ? w0.x : ((x == 0) ? w1.x : ((x == 1) ? w2.x : w3.x));",
    "      row += texture2D(u_tex, (i + vec2(float(x), float(y)) + 0.5) * inv).rgb * wx;",
    "    }",
    "    col += row * wy;",
    "  }",
    "  return clamp(col, 0.0, 1.0);",
    "}",
    "",
    "void main() {",
    "  if (u_mode == 0) {",
    "    vec2 inv0 = 1.0 / u_texSize;",
    "    vec2 idx0 = floor(v_uv * u_texSize);",
    "    vec3 pCol = texture2D(u_tex, (idx0 + 0.5) * inv0).rgb;",
    "    gl_FragColor = vec4(applyTimeOfDay(pCol), 1.0);",
    "    return;",
    "  }",
    "",
    "  if (u_mode == 4) {",
    "    gl_FragColor = vec4(applyTimeOfDay(sampleCatmullRom(v_uv, u_texSize)), 1.0);",
    "    return;",
    "  }",
    "",
    "  vec2 invSize = 1.0 / u_texSize;",
    "  vec2 tc = v_uv * u_texSize;",
    "  vec2 baseIdx = floor(tc);",
    "  vec2 p = fract(tc) - 0.5;",
    "",
    "  vec2 scale = max(u_outSize / u_texSize, vec2(1.0));",
    "  float aa = (u_mode == 2) ? (0.45 / min(scale.x, scale.y)) : (0.75 / min(scale.x, scale.y));",
    "",
    "  vec3 A1 = sampleTexel(baseIdx, vec2(-1.0, -2.0), invSize);",
    "  vec3 B1 = sampleTexel(baseIdx, vec2( 0.0, -2.0), invSize);",
    "  vec3 C1 = sampleTexel(baseIdx, vec2( 1.0, -2.0), invSize);",
    "",
    "  vec3 A0 = sampleTexel(baseIdx, vec2(-2.0, -1.0), invSize);",
    "  vec3 A  = sampleTexel(baseIdx, vec2(-1.0, -1.0), invSize);",
    "  vec3 B  = sampleTexel(baseIdx, vec2( 0.0, -1.0), invSize);",
    "  vec3 C  = sampleTexel(baseIdx, vec2( 1.0, -1.0), invSize);",
    "  vec3 C4 = sampleTexel(baseIdx, vec2( 2.0, -1.0), invSize);",
    "",
    "  vec3 D0 = sampleTexel(baseIdx, vec2(-2.0,  0.0), invSize);",
    "  vec3 D  = sampleTexel(baseIdx, vec2(-1.0,  0.0), invSize);",
    "  vec3 E  = sampleTexel(baseIdx, vec2( 0.0,  0.0), invSize);",
    "  vec3 F  = sampleTexel(baseIdx, vec2( 1.0,  0.0), invSize);",
    "  vec3 F4 = sampleTexel(baseIdx, vec2( 2.0,  0.0), invSize);",
    "",
    "  vec3 G0 = sampleTexel(baseIdx, vec2(-2.0,  1.0), invSize);",
    "  vec3 G  = sampleTexel(baseIdx, vec2(-1.0,  1.0), invSize);",
    "  vec3 H  = sampleTexel(baseIdx, vec2( 0.0,  1.0), invSize);",
    "  vec3 I  = sampleTexel(baseIdx, vec2( 1.0,  1.0), invSize);",
    "  vec3 I4 = sampleTexel(baseIdx, vec2( 2.0,  1.0), invSize);",
    "",
    "  vec3 G5 = sampleTexel(baseIdx, vec2(-1.0,  2.0), invSize);",
    "  vec3 H5 = sampleTexel(baseIdx, vec2( 0.0,  2.0), invSize);",
    "  vec3 I5 = sampleTexel(baseIdx, vec2( 1.0,  2.0), invSize);",
    "",
    "  vec4 cBR = evalCorner(vec2( p.x,  p.y), aa, E, F, H, I, B, D, C, G, F4, I4, H5, I5);",
    "  vec4 cBL = evalCorner(vec2(-p.x,  p.y), aa, E, D, H, G, B, F, A, I, D0, G0, H5, G5);",
    "  vec4 cTR = evalCorner(vec2( p.x, -p.y), aa, E, F, B, C, H, D, I, A, F4, C4, B1, C1);",
    "  vec4 cTL = evalCorner(vec2(-p.x, -p.y), aa, E, D, B, A, H, F, G, C, D0, A0, B1, A1);",
    "",
    "  vec3 xbrCol = E;",
    "  float maxMask = 0.0;",
    "  if (cBR.a > maxMask) { xbrCol = mix(E, cBR.rgb, cBR.a); maxMask = cBR.a; }",
    "  if (cBL.a > maxMask) { xbrCol = mix(E, cBL.rgb, cBL.a); maxMask = cBL.a; }",
    "  if (cTR.a > maxMask) { xbrCol = mix(E, cTR.rgb, cTR.a); maxMask = cTR.a; }",
    "  if (cTL.a > maxMask) { xbrCol = mix(E, cTL.rgb, cTL.a); maxMask = cTL.a; }",
    "",
    "  if (u_mode == 2) {",
    "    gl_FragColor = vec4(applyTimeOfDay(xbrCol), 1.0);",
    "    return;",
    "  }",
    "",
    "  vec3 smoothCol = sampleCatmullRom(v_uv, u_texSize);",
    "  float localContrast = max(max(df(E, B), df(E, H)), max(df(E, D), df(E, F)));",
    "  float gradFactor = 1.0 - smoothstep(4.5, 16.0, localContrast);",
    "",
    "  float blendSmooth = gradFactor * (1.0 - maxMask * 0.85);",
    "  if (u_mode == 3) {",
    "    blendSmooth = clamp(blendSmooth + 0.30 * (1.0 - maxMask), 0.0, 0.85);",
    "  }",
    "  vec3 finalCol = mix(xbrCol, smoothCol, blendSmooth);",
    "",
    "  if (u_mode == 1) {",
    "    vec3 avg4 = 0.25 * (B + H + D + F);",
    "    vec3 detail = finalCol - avg4;",
    "    finalCol = clamp(finalCol + detail * 0.14, 0.0, 1.0);",
    "  }",
    "",
    "  gl_FragColor = vec4(applyTimeOfDay(finalCol), 1.0);",
    "}"
  ].join("\n");

  // 24h atmospheric lighting keyframes (hour, gainRGB, shadowRGB, saturation)
  var TOD_KEYS = [
    { h: 0.0,  g: [0.30, 0.38, 0.62], s: [0.015, 0.025, 0.065], sat: 0.74 },
    { h: 4.5,  g: [0.32, 0.40, 0.64], s: [0.018, 0.028, 0.070], sat: 0.76 },
    { h: 6.0,  g: [0.94, 0.77, 0.78], s: [0.042, 0.020, 0.045], sat: 1.05 },
    { h: 8.5,  g: [1.00, 0.98, 0.94], s: [0.000, 0.000, 0.000], sat: 1.02 },
    { h: 12.0, g: [1.00, 1.00, 1.00], s: [0.000, 0.000, 0.000], sat: 1.00 },
    { h: 15.5, g: [1.02, 0.98, 0.92], s: [0.005, 0.002, 0.000], sat: 1.02 },
    { h: 18.0, g: [1.08, 0.78, 0.56], s: [0.050, 0.015, 0.032], sat: 1.12 },
    { h: 20.0, g: [0.46, 0.52, 0.78], s: [0.022, 0.030, 0.080], sat: 0.85 },
    { h: 22.0, g: [0.30, 0.38, 0.62], s: [0.015, 0.025, 0.065], sat: 0.74 },
    { h: 24.0, g: [0.30, 0.38, 0.62], s: [0.015, 0.025, 0.065], sat: 0.74 }
  ];

  function computeTodGrade(hour) {
    var h = ((hour % 24) + 24) % 24;
    var a = TOD_KEYS[0];
    var b = TOD_KEYS[TOD_KEYS.length - 1];
    for (var i = 0; i < TOD_KEYS.length - 1; i++) {
      if (h >= TOD_KEYS[i].h && h <= TOD_KEYS[i + 1].h) {
        a = TOD_KEYS[i];
        b = TOD_KEYS[i + 1];
        break;
      }
    }
    var span = Math.max(0.0001, b.h - a.h);
    var t = (h - a.h) / span;
    // Smoothstep easing for natural twilight transitions
    t = t * t * (3.0 - 2.0 * t);
    return {
      gain: [
        a.g[0] + (b.g[0] - a.g[0]) * t,
        a.g[1] + (b.g[1] - a.g[1]) * t,
        a.g[2] + (b.g[2] - a.g[2]) * t
      ],
      shadow: [
        a.s[0] + (b.s[0] - a.s[0]) * t,
        a.s[1] + (b.s[1] - a.s[1]) * t,
        a.s[2] + (b.s[2] - a.s[2]) * t
      ],
      sat: a.sat + (b.sat - a.sat) * t
    };
  }

  var state = {
    mode: "soft",
    todHour: 12.0,
    todStrength: 0.0,
    glCanvas: null,
    gl: null,
    progDedither: null,
    progXbr: null,
    locs: null,
    quadBuf: null,
    texSrc: null,
    texFbo: null,
    fbo: null,
    texW: 640,
    texH: 480,
    ready: false,
    failed: false,
    lastImageData: null
  };

  function needsWebGL() {
    return state.mode !== "pixelated" || state.todStrength > 0.001;
  }

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("[lw-upscaler] Shader compile error:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vSrc, fSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("[lw-upscaler] Program link error:", gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  function makeTexture(gl, w, h) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return tex;
  }

  function initWebGL(srcCanvas) {
    if (state.ready || state.failed) return state.ready;

    var glCanvas = document.createElement("canvas");
    glCanvas.id = "glcanvas";
    glCanvas.style.float = "left";
    glCanvas.style.zIndex = "2";
    glCanvas.style.display = "block";

    var gl = glCanvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance"
    });
    if (!gl) {
      console.error("[lw-upscaler] WebGL unavailable; falling back to 2D canvas.");
      state.failed = true;
      return false;
    }

    var progDedither = createProgram(gl, VERT_PASS, FRAG_DEDITHER);
    var progXbr = createProgram(gl, VERT_SCREEN, FRAG_XBR);
    if (!progDedither || !progXbr) {
      state.failed = true;
      return false;
    }

    var quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    var w = srcCanvas.width || 640;
    var h = srcCanvas.height || 480;
    var texSrc = makeTexture(gl, w, h);
    var texFbo = makeTexture(gl, w, h);

    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texFbo, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      console.error("[lw-upscaler] Framebuffer incomplete.");
      state.failed = true;
      return false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    srcCanvas.parentNode.insertBefore(glCanvas, srcCanvas.nextSibling);

    state.glCanvas = glCanvas;
    state.gl = gl;
    state.progDedither = progDedither;
    state.progXbr = progXbr;
    state.locs = {
      dPos: gl.getAttribLocation(progDedither, "a_pos"),
      dTex: gl.getUniformLocation(progDedither, "u_tex"),
      dTexel: gl.getUniformLocation(progDedither, "u_texel"),
      dStrength: gl.getUniformLocation(progDedither, "u_strength"),
      xPos: gl.getAttribLocation(progXbr, "a_pos"),
      xTex: gl.getUniformLocation(progXbr, "u_tex"),
      xTexSize: gl.getUniformLocation(progXbr, "u_texSize"),
      xOutSize: gl.getUniformLocation(progXbr, "u_outSize"),
      xMode: gl.getUniformLocation(progXbr, "u_mode"),
      xTodGain: gl.getUniformLocation(progXbr, "u_todGain"),
      xTodShadow: gl.getUniformLocation(progXbr, "u_todShadow"),
      xTodSat: gl.getUniformLocation(progXbr, "u_todSat"),
      xTodStrength: gl.getUniformLocation(progXbr, "u_todStrength")
    };
    state.quadBuf = quadBuf;
    state.texSrc = texSrc;
    state.texFbo = texFbo;
    state.fbo = fbo;
    state.texW = w;
    state.texH = h;
    state.ready = true;

    syncCanvasVisibilityAndSize();
    return true;
  }

  function syncCanvasVisibilityAndSize() {
    var src = document.getElementById("mycanvas");
    if (!src) return;
    if (!state.ready || !needsWebGL()) {
      src.style.display = "block";
      if (state.glCanvas) state.glCanvas.style.display = "none";
      return;
    }

    src.style.display = "none";
    var glc = state.glCanvas;
    glc.style.display = "block";
    glc.style.width = src.style.width || "640px";
    glc.style.height = src.style.height || "480px";

    var cssW = parseFloat(glc.style.width) || window.innerWidth || 640;
    var cssH = parseFloat(glc.style.height) || window.innerHeight || 480;
    var dpr = window.devicePixelRatio || 1;
    var targetW = Math.max(1, Math.round(cssW * dpr));
    var targetH = Math.max(1, Math.round(cssH * dpr));

    if (glc.width !== targetW || glc.height !== targetH) {
      glc.width = targetW;
      glc.height = targetH;
    }
  }

  function renderFrame(imageData) {
    if (!state.ready || !needsWebGL()) return false;
    var gl = state.gl;
    var glc = state.glCanvas;
    var locs = state.locs;

    if (imageData.width !== state.texW || imageData.height !== state.texH) {
      state.texW = imageData.width;
      state.texH = imageData.height;
      gl.bindTexture(gl.TEXTURE_2D, state.texSrc);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, state.texW, state.texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindTexture(gl.TEXTURE_2D, state.texFbo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, state.texW, state.texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, state.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, state.texFbo, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, state.texSrc);
    var pixels = new Uint8Array(imageData.data.buffer, imageData.data.byteOffset, imageData.data.byteLength);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, state.texW, state.texH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    gl.bindBuffer(gl.ARRAY_BUFFER, state.quadBuf);

    var deditherStrength = 0.0;
    var xbrMode = 3;
    if (state.mode === "pixelated") {
      deditherStrength = 0.0;
      xbrMode = 0;
    } else if (state.mode === "painterly") {
      deditherStrength = 0.85;
      xbrMode = 1;
    } else if (state.mode === "xbr") {
      deditherStrength = 0.0;
      xbrMode = 2;
    } else if (state.mode === "soft") {
      deditherStrength = 1.0;
      xbrMode = 3;
    } else if (state.mode === "smooth") {
      deditherStrength = 0.7;
      xbrMode = 4;
    }

    var inputTex = state.texSrc;

    if (deditherStrength > 0.001) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, state.fbo);
      gl.viewport(0, 0, state.texW, state.texH);
      gl.useProgram(state.progDedither);

      gl.enableVertexAttribArray(locs.dPos);
      gl.vertexAttribPointer(locs.dPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform1i(locs.dTex, 0);
      gl.uniform2f(locs.dTexel, 1.0 / state.texW, 1.0 / state.texH);
      gl.uniform1f(locs.dStrength, deditherStrength);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      inputTex = state.texFbo;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glc.width, glc.height);
    gl.useProgram(state.progXbr);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, inputTex);

    gl.enableVertexAttribArray(locs.xPos);
    gl.vertexAttribPointer(locs.xPos, 2, gl.FLOAT, false, 0, 0);

    gl.uniform1i(locs.xTex, 0);
    gl.uniform2f(locs.xTexSize, state.texW, state.texH);
    gl.uniform2f(locs.xOutSize, glc.width, glc.height);
    gl.uniform1i(locs.xMode, xbrMode);

    var tod = computeTodGrade(state.todHour);
    gl.uniform3f(locs.xTodGain, tod.gain[0], tod.gain[1], tod.gain[2]);
    gl.uniform3f(locs.xTodShadow, tod.shadow[0], tod.shadow[1], tod.shadow[2]);
    gl.uniform1f(locs.xTodSat, tod.sat);
    gl.uniform1f(locs.xTodStrength, state.todStrength);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return true;
  }

  var origPutImageData = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (imageData, dx, dy) {
    if (this && this.canvas && this.canvas.id === "mycanvas") {
      state.lastImageData = imageData;
      if (!state.ready && !state.failed && needsWebGL()) {
        initWebGL(this.canvas);
      }
      if (state.ready && needsWebGL()) {
        renderFrame(imageData);
        return;
      }
    }
    return origPutImageData.apply(this, arguments);
  };

  function hookResize() {
    if (window.CC && window.CC.handleResize && !window.CC.__lwUpscalerResized) {
      var origResize = window.CC.handleResize;
      window.CC.__lwUpscalerResized = true;
      window.CC.handleResize = function () {
        var res = origResize.apply(this, arguments);
        syncCanvasVisibilityAndSize();
        if (state.lastImageData && state.ready && needsWebGL()) {
          renderFrame(state.lastImageData);
        }
        return res;
      };
    }
  }

  function redrawCurrent() {
    var src = document.getElementById("mycanvas");
    if (src && !state.ready && !state.failed && needsWebGL()) {
      initWebGL(src);
    }
    hookResize();
    syncCanvasVisibilityAndSize();
    if (state.lastImageData) {
      if (!needsWebGL() && window.CC && window.CC.ctx) {
        origPutImageData.call(window.CC.ctx, state.lastImageData, 0, 0);
      } else if (state.ready) {
        renderFrame(state.lastImageData);
      }
    }
  }

  window.LivingWorldsUpscaler = {
    setMode: function (mode) {
      var valid = { soft: 1, painterly: 1, xbr: 1, smooth: 1, pixelated: 1 };
      state.mode = valid[mode] ? mode : "soft";
      redrawCurrent();
    },
    setTimeOfDay: function (hour, strength) {
      var h = Number(hour);
      var s = Number(strength);
      if (!isFinite(h)) h = 12.0;
      if (!isFinite(s)) s = 0.0;
      var changed = Math.abs(state.todHour - h) > 0.0005 || Math.abs(state.todStrength - s) > 0.001;
      state.todHour = h;
      state.todStrength = Math.max(0.0, Math.min(1.0, s));
      if (changed) redrawCurrent();
    },
    getMode: function () {
      return state.mode;
    }
  };

  hookResize();
  window.addEventListener("load", function () {
    hookResize();
    syncCanvasVisibilityAndSize();
  });
})();
