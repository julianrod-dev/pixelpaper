// Lightweight zero-dependency GIF87a / GIF89a decoder for PixelPaper.
// Stores compact 8-bit indexed frame patches (~100x less RAM than full RGBA arrays)
// and composites frames on demand into a single reusable RGBA buffer for WebGL.
(function (root) {
  "use strict";

  function lzwDecode(minCodeSize, data, pixelCount) {
    var clearCode = 1 << minCodeSize;
    var eoiCode = clearCode + 1;
    var codeSize = minCodeSize + 1;
    var codeMask = (1 << codeSize) - 1;

    var prefix = new Int32Array(4096);
    var suffix = new Uint8Array(4096);
    var pixelStack = new Uint8Array(4097);
    var out = new Uint8Array(pixelCount);

    for (var i = 0; i < clearCode; i++) {
      prefix[i] = 0;
      suffix[i] = i;
    }

    var available = clearCode + 2;
    var oldCode = -1;
    var first = 0;
    var bits = 0;
    var datum = 0;
    var bytePos = 0;
    var dataLen = data.length;
    var outPos = 0;
    var top = 0;

    while (outPos < pixelCount) {
      if (top === 0) {
        while (bits < codeSize) {
          if (bytePos >= dataLen) return out;
          datum += data[bytePos++] << bits;
          bits += 8;
        }
        var code = datum & codeMask;
        datum >>= codeSize;
        bits -= codeSize;

        if (code === clearCode) {
          codeSize = minCodeSize + 1;
          codeMask = (1 << codeSize) - 1;
          available = clearCode + 2;
          oldCode = -1;
          continue;
        }
        if (code === eoiCode) break;

        if (oldCode === -1) {
          if (code >= clearCode) break;
          out[outPos++] = suffix[code];
          oldCode = code;
          first = code;
          continue;
        }

        var inCode = code;
        if (code >= available) {
          if (code > available) break;
          pixelStack[top++] = first;
          code = oldCode;
        }
        while (code >= clearCode) {
          pixelStack[top++] = suffix[code];
          code = prefix[code];
        }
        first = suffix[code] & 0xff;
        pixelStack[top++] = first;

        if (available < 4096) {
          prefix[available] = oldCode;
          suffix[available] = first;
          available++;
          if ((available & codeMask) === 0 && available < 4096) {
            codeSize++;
            codeMask = (1 << codeSize) - 1;
          }
        }
        oldCode = inCode;
      }

      top--;
      out[outPos++] = pixelStack[top];
    }

    return out;
  }

  function deinterlace(pixels, width, height) {
    var out = new Uint8Array(pixels.length);
    var starts = [0, 4, 2, 1];
    var steps = [8, 8, 4, 2];
    var srcRow = 0;
    for (var pass = 0; pass < 4; pass++) {
      for (var y = starts[pass]; y < height; y += steps[pass]) {
        var srcOff = srcRow * width;
        var dstOff = y * width;
        out.set(pixels.subarray(srcOff, srcOff + width), dstOff);
        srcRow++;
      }
    }
    return out;
  }

  function parse(buffer) {
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var pos = 0;

    function readByte() {
      return pos < bytes.length ? bytes[pos++] : 0;
    }
    function readU16() {
      var lo = readByte();
      var hi = readByte();
      return lo | (hi << 8);
    }
    function readSubBlocks() {
      var chunks = [];
      var total = 0;
      while (pos < bytes.length) {
        var size = readByte();
        if (size === 0) break;
        var end = Math.min(pos + size, bytes.length);
        chunks.push(bytes.subarray(pos, end));
        total += end - pos;
        pos = end;
      }
      var merged = new Uint8Array(total);
      var offset = 0;
      for (var i = 0; i < chunks.length; i++) {
        merged.set(chunks[i], offset);
        offset += chunks[i].length;
      }
      return merged;
    }
    function skipSubBlocks() {
      while (pos < bytes.length) {
        var size = readByte();
        if (size === 0) break;
        pos = Math.min(pos + size, bytes.length);
      }
    }

    if (bytes.length < 13) throw new Error("Invalid GIF: too short");
    var header = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5]);
    if (header !== "GIF87a" && header !== "GIF89a") {
      throw new Error("Invalid GIF header: " + header);
    }
    pos = 6;

    var width = readU16();
    var height = readU16();
    var packed = readByte();
    var bgIndex = readByte();
    readByte();

    var hasGct = (packed & 0x80) !== 0;
    var gctSize = 1 << ((packed & 0x07) + 1);
    var gct = null;
    if (hasGct) {
      gct = new Uint8Array(bytes.subarray(pos, pos + gctSize * 3));
      pos += gctSize * 3;
    }

    var frames = [];
    var gce = { delayMs: 100, disposal: 0, transparentIndex: -1 };

    while (pos < bytes.length) {
      var block = readByte();
      if (block === 0x3b) {
        break;
      } else if (block === 0x21) {
        var label = readByte();
        if (label === 0xf9) {
          var blockSize = readByte();
          var gPacked = readByte();
          var delayCs = readU16();
          var transIdx = readByte();
          if (blockSize > 4) pos += blockSize - 4;
          readByte();
          gce = {
            delayMs: delayCs <= 1 ? 100 : delayCs * 10,
            disposal: (gPacked >> 2) & 0x07,
            transparentIndex: (gPacked & 0x01) !== 0 ? transIdx : -1
          };
        } else {
          skipSubBlocks();
        }
      } else if (block === 0x2c) {
        var left = readU16();
        var top = readU16();
        var fw = readU16();
        var fh = readU16();
        var fPacked = readByte();
        var hasLct = (fPacked & 0x80) !== 0;
        var interlaced = (fPacked & 0x40) !== 0;
        var lctSize = 1 << ((fPacked & 0x07) + 1);

        var palette = gct;
        if (hasLct) {
          palette = new Uint8Array(bytes.subarray(pos, pos + lctSize * 3));
          pos += lctSize * 3;
        }

        var minCodeSize = readByte();
        var compressed = readSubBlocks();
        var indices = lzwDecode(minCodeSize, compressed, fw * fh);
        if (interlaced) {
          indices = deinterlace(indices, fw, fh);
        }

        frames.push({
          left: left,
          top: top,
          fw: fw,
          fh: fh,
          indices: indices,
          palette: palette,
          transparentIndex: gce.transparentIndex,
          disposal: gce.disposal,
          delayMs: gce.delayMs
        });

        gce = { delayMs: 100, disposal: 0, transparentIndex: -1 };
      } else {
        break;
      }
    }

    return {
      width: width,
      height: height,
      gct: gct,
      bgIndex: bgIndex,
      frames: frames
    };
  }

  function createStream(buffer) {
    var parsed = parse(buffer);
    var width = parsed.width;
    var height = parsed.height;
    var gct = parsed.gct;
    var bgIndex = parsed.bgIndex;
    var frames = parsed.frames;
    var canvas = new Uint8ClampedArray(width * height * 4);
    var prevSnapshot = null;
    var lastFrame = null;

    function clearCanvas() {
      var bgR = 0, bgG = 0, bgB = 0;
      if (gct) {
        bgR = gct[bgIndex * 3] || 0;
        bgG = gct[bgIndex * 3 + 1] || 0;
        bgB = gct[bgIndex * 3 + 2] || 0;
      }
      for (var p = 0; p < canvas.length; p += 4) {
        canvas[p] = bgR;
        canvas[p + 1] = bgG;
        canvas[p + 2] = bgB;
        canvas[p + 3] = 255;
      }
    }

    function applyDisposal(f) {
      if (!f) return;
      if (f.disposal === 2) {
        var bgR = 0, bgG = 0, bgB = 0;
        if (gct && f.transparentIndex !== bgIndex) {
          bgR = gct[bgIndex * 3] || 0;
          bgG = gct[bgIndex * 3 + 1] || 0;
          bgB = gct[bgIndex * 3 + 2] || 0;
        }
        for (var ry = 0; ry < f.fh; ry++) {
          var rdy = f.top + ry;
          if (rdy < 0 || rdy >= height) continue;
          for (var rx = 0; rx < f.fw; rx++) {
            var rdx = f.left + rx;
            if (rdx < 0 || rdx >= width) continue;
            var rdi = (rdy * width + rdx) * 4;
            canvas[rdi] = bgR;
            canvas[rdi + 1] = bgG;
            canvas[rdi + 2] = bgB;
            canvas[rdi + 3] = 255;
          }
        }
      } else if (f.disposal === 3 && prevSnapshot) {
        canvas.set(prevSnapshot);
      }
    }

    clearCanvas();

    return {
      width: width,
      height: height,
      frameCount: frames.length,
      getDelayMs: function (idx) {
        return frames[idx] ? frames[idx].delayMs : 100;
      },
      renderFrame: function (idx) {
        if (idx === 0) {
          clearCanvas();
          lastFrame = null;
        } else if (lastFrame) {
          applyDisposal(lastFrame);
        }

        var f = frames[idx];
        if (!f) return canvas;

        if (f.disposal === 3) {
          if (!prevSnapshot) prevSnapshot = new Uint8ClampedArray(canvas.length);
          prevSnapshot.set(canvas);
        }

        if (f.palette) {
          var trans = f.transparentIndex;
          var pal = f.palette;
          var ind = f.indices;
          var fw = f.fw;
          var fh = f.fh;
          var left = f.left;
          var top = f.top;
          for (var y = 0; y < fh; y++) {
            var dy = top + y;
            if (dy < 0 || dy >= height) continue;
            var rowOff = dy * width;
            var srcRow = y * fw;
            for (var x = 0; x < fw; x++) {
              var dx = left + x;
              if (dx < 0 || dx >= width) continue;
              var pi = ind[srcRow + x];
              if (pi === trans) continue;
              var ci = pi * 3;
              var di = (rowOff + dx) * 4;
              canvas[di] = pal[ci] || 0;
              canvas[di + 1] = pal[ci + 1] || 0;
              canvas[di + 2] = pal[ci + 2] || 0;
              canvas[di + 3] = 255;
            }
          }
        }

        lastFrame = f;
        return canvas;
      }
    };
  }

  function decode(buffer) {
    var stream = createStream(buffer);
    var out = [];
    for (var i = 0; i < stream.frameCount; i++) {
      out.push({
        data: new Uint8ClampedArray(stream.renderFrame(i)),
        delayMs: stream.getDelayMs(i)
      });
    }
    return { width: stream.width, height: stream.height, frames: out };
  }

  root.PixelPaperGif = { parse: parse, createStream: createStream, decode: decode };
})(typeof window !== "undefined" ? window : globalThis);
