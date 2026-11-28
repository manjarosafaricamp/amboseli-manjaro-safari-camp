export type PhotoStylePresetId =
  | 'luxury-safari'
  | 'natural-elegant'
  | 'warm-golden-hour'
  | 'professional-hospitality'
  | 'vibrant-wildlife'
  | 'soft-natural-light'
  | 'clean-bright'
  | 'original';

export interface PhotoEnhancementSettings {
  preset: PhotoStylePresetId;
  brightness: number; // -50 .. +50
  contrast: number; // -50 .. +50
  saturation: number; // -50 .. +50
  temperature: number; // -50 .. +50 (cool .. warm amber)
  tint: number; // -50 .. +50 (green .. magenta)
  sharpness: number; // 0 .. 100
  highlights: number; // -50 .. +50
  shadows: number; // -50 .. +50
  exposure: number; // -50 .. +50
  clarity: number; // 0 .. 100
  noiseReduction: number; // 0 .. 100
}

export interface PhotoStylePresetDefinition {
  id: PhotoStylePresetId;
  label: string;
  description: string;
  settings: PhotoEnhancementSettings;
}

export const DEFAULT_ENHANCEMENT_SETTINGS: PhotoEnhancementSettings = {
  preset: 'original',
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  highlights: 0,
  shadows: 0,
  exposure: 0,
  clarity: 0,
  noiseReduction: 0,
};

export const PHOTO_STYLE_PRESETS: readonly PhotoStylePresetDefinition[] = [
  {
    id: 'luxury-safari',
    label: 'Luxury Safari',
    description: 'Rich ivory warmth, balanced shadows, crisp micro-contrast',
    settings: {
      preset: 'luxury-safari',
      brightness: 4,
      contrast: 14,
      saturation: 10,
      temperature: 12,
      tint: -2,
      sharpness: 24,
      highlights: -10,
      shadows: 18,
      exposure: 4,
      clarity: 18,
      noiseReduction: 12,
    },
  },
  {
    id: 'natural-elegant',
    label: 'Natural & Elegant',
    description: 'True-to-life camp tones with soft highlight roll-off',
    settings: {
      preset: 'natural-elegant',
      brightness: 3,
      contrast: 8,
      saturation: 4,
      temperature: 4,
      tint: 0,
      sharpness: 16,
      highlights: -8,
      shadows: 12,
      exposure: 3,
      clarity: 10,
      noiseReduction: 10,
    },
  },
  {
    id: 'warm-golden-hour',
    label: 'Warm Golden Hour',
    description: 'Amber savannah glow and gentle evening luminosity',
    settings: {
      preset: 'warm-golden-hour',
      brightness: 5,
      contrast: 10,
      saturation: 14,
      temperature: 26,
      tint: 4,
      sharpness: 18,
      highlights: -14,
      shadows: 16,
      exposure: 6,
      clarity: 12,
      noiseReduction: 14,
    },
  },
  {
    id: 'professional-hospitality',
    label: 'Professional Hospitality',
    description: 'Clean suite interiors, balanced exposure, lifted dark corners',
    settings: {
      preset: 'professional-hospitality',
      brightness: 8,
      contrast: 10,
      saturation: 5,
      temperature: 6,
      tint: -1,
      sharpness: 26,
      highlights: -12,
      shadows: 26,
      exposure: 10,
      clarity: 16,
      noiseReduction: 20,
    },
  },
  {
    id: 'vibrant-wildlife',
    label: 'Vibrant Wildlife',
    description: 'Natural colour depth and crisp feather and coat detail',
    settings: {
      preset: 'vibrant-wildlife',
      brightness: 2,
      contrast: 16,
      saturation: 22,
      temperature: 8,
      tint: -2,
      sharpness: 36,
      highlights: -8,
      shadows: 14,
      exposure: 2,
      clarity: 24,
      noiseReduction: 12,
    },
  },
  {
    id: 'soft-natural-light',
    label: 'Soft Natural Light',
    description: 'Gentle contrast with luminous shadows and airy atmosphere',
    settings: {
      preset: 'soft-natural-light',
      brightness: 9,
      contrast: -4,
      saturation: 2,
      temperature: 5,
      tint: 2,
      sharpness: 10,
      highlights: -16,
      shadows: 24,
      exposure: 8,
      clarity: 4,
      noiseReduction: 18,
    },
  },
  {
    id: 'clean-bright',
    label: 'Clean & Bright',
    description: 'Crisp architectural brightness with neutral white balance',
    settings: {
      preset: 'clean-bright',
      brightness: 14,
      contrast: 9,
      saturation: 4,
      temperature: -4,
      tint: 0,
      sharpness: 22,
      highlights: -6,
      shadows: 24,
      exposure: 14,
      clarity: 14,
      noiseReduction: 16,
    },
  },
  {
    id: 'original',
    label: 'Original Photo',
    description: 'Unedited original photograph with zero colour adjustments',
    settings: { ...DEFAULT_ENHANCEMENT_SETTINGS },
  },
] as const;

export function getPresetSettings(presetId: PhotoStylePresetId): PhotoEnhancementSettings {
  const found = PHOTO_STYLE_PRESETS.find((p) => p.id === presetId);
  return found ? { ...found.settings } : { ...DEFAULT_ENHANCEMENT_SETTINGS };
}

export function clampEnhancementSettings(
  input: Partial<PhotoEnhancementSettings>
): PhotoEnhancementSettings {
  const clampSigned = (v: unknown, min = -50, max = 50): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : 0;
  const clampUnsigned = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : 0;

  return {
    preset: input.preset ?? 'original',
    brightness: clampSigned(input.brightness),
    contrast: clampSigned(input.contrast),
    saturation: clampSigned(input.saturation),
    temperature: clampSigned(input.temperature),
    tint: clampSigned(input.tint),
    sharpness: clampUnsigned(input.sharpness),
    highlights: clampSigned(input.highlights),
    shadows: clampSigned(input.shadows),
    exposure: clampSigned(input.exposure),
    clarity: clampUnsigned(input.clarity),
    noiseReduction: clampUnsigned(input.noiseReduction),
  };
}

export function hasActiveEnhancements(settings: PhotoEnhancementSettings): boolean {
  return (
    settings.brightness !== 0 ||
    settings.contrast !== 0 ||
    settings.saturation !== 0 ||
    settings.temperature !== 0 ||
    settings.tint !== 0 ||
    settings.sharpness !== 0 ||
    settings.highlights !== 0 ||
    settings.shadows !== 0 ||
    settings.exposure !== 0 ||
    settings.clarity !== 0 ||
    settings.noiseReduction !== 0
  );
}

function clampByte(n: number): number {
  if (n <= 0) return 0;
  if (n >= 255) return 255;
  return n < 0 ? 0 : Math.round(n);
}

/**
 * Computes balanced one-click hospitality enhancement settings from image histogram and white-balance statistics.
 */
export function analyzeImageForAutoEnhance(
  pixels: Uint8ClampedArray
): PhotoEnhancementSettings {
  if (pixels.length < 4) {
    return getPresetSettings('luxury-safari');
  }

  let lumSum = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let shadowCount = 0;
  let highlightCount = 0;
  let sampleCount = 0;
  let satSum = 0;

  const stepPixels = Math.max(1, Math.floor(pixels.length / 4 / 8000));
  const stride = stepPixels * 4;

  for (let i = 0; i + 2 < pixels.length; i += stride) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumSum += lum;
    rSum += r;
    gSum += g;
    bSum += b;

    if (lum < 58) shadowCount++;
    if (lum > 215) highlightCount++;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    satSum += maxC > 0 ? (maxC - minC) / maxC : 0;
    sampleCount++;
  }

  if (sampleCount === 0) {
    return getPresetSettings('luxury-safari');
  }

  const meanLum = lumSum / sampleCount; // target natural bright ~ 124-134
  const shadowRatio = shadowCount / sampleCount;
  const highlightRatio = highlightCount / sampleCount;
  const meanSat = satSum / sampleCount;

  const rMean = rSum / sampleCount;
  const gMean = gSum / sampleCount;
  const bMean = bSum / sampleCount;

  // Exposure & brightness lift for underexposed rooms/tents, restraint on bright exteriors
  const lumDelta = 128 - meanLum;
  const exposure = Math.max(-18, Math.min(26, Math.round(lumDelta * 0.28)));
  const brightness = Math.max(-10, Math.min(18, Math.round(lumDelta * 0.14)));

  // Recover shadows or calm blown sky highlights
  const shadows = Math.max(4, Math.min(34, Math.round(shadowRatio * 68 + 6)));
  const highlights = Math.max(-32, Math.min(8, Math.round(-highlightRatio * 72 - 6)));

  // Gentle white-balance correction toward natural daylight + warm luxury bias
  const warmthCast = (rMean - bMean) / 255;
  const temperature = Math.max(
    -20,
    Math.min(22, Math.round(8 - warmthCast * 28))
  );
  const greenCast = (gMean - (rMean + bMean) / 2) / 255;
  const tint = Math.max(-12, Math.min(12, Math.round(greenCast * 18)));

  // Natural saturation lift when flat, restrained when already vivid
  const saturation =
    meanSat < 0.28 ? 16 : meanSat < 0.42 ? 10 : 4;

  const contrast = meanLum < 105 ? 10 : 14;

  return clampEnhancementSettings({
    preset: 'luxury-safari',
    exposure,
    brightness,
    contrast,
    saturation,
    temperature,
    tint,
    highlights,
    shadows,
    sharpness: 24,
    clarity: 16,
    noiseReduction: shadowRatio > 0.25 ? 20 : 12,
  });
}

/**
 * Pure TypeScript pixel processor operating on RGBA pixel buffers.
 * Safe in both Browser Canvas contexts and Node unit tests.
 */
export function applyEnhancementsToImageData(
  source: { data: Uint8ClampedArray; width: number; height: number },
  rawSettings: PhotoEnhancementSettings
): Uint8ClampedArray {
  const settings = clampEnhancementSettings(rawSettings);
  const { width, height, data } = source;
  const totalBytes = width * height * 4;
  const out = new Uint8ClampedArray(data);

  if (!hasActiveEnhancements(settings) || totalBytes === 0) {
    return out;
  }

  // Optional subtle edge-preserving 3x3 denoise pass before tone & sharpening
  if (settings.noiseReduction > 0 && width >= 3 && height >= 3) {
    const denoiseMix = Math.min(0.65, (settings.noiseReduction / 100) * 0.65);
    const edgeThreshold = 28;
    const denoised = new Uint8ClampedArray(out);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const cR = out[idx];
        const cG = out[idx + 1];
        const cB = out[idx + 2];

        let accR = 0;
        let accG = 0;
        let accB = 0;
        let weightSum = 0;

        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const nIdx = ((y + ky) * width + (x + kx)) * 4;
            const nR = out[nIdx];
            const nG = out[nIdx + 1];
            const nB = out[nIdx + 2];
            const diff = (Math.abs(nR - cR) + Math.abs(nG - cG) + Math.abs(nB - cB)) / 3;
            if (diff <= edgeThreshold) {
              const w = ky === 0 && kx === 0 ? 2 : 1;
              accR += nR * w;
              accG += nG * w;
              accB += nB * w;
              weightSum += w;
            }
          }
        }

        if (weightSum > 0) {
          const avgR = accR / weightSum;
          const avgG = accG / weightSum;
          const avgB = accB / weightSum;
          denoised[idx] = clampByte(cR + (avgR - cR) * denoiseMix);
          denoised[idx + 1] = clampByte(cG + (avgG - cG) * denoiseMix);
          denoised[idx + 2] = clampByte(cB + (avgB - cB) * denoiseMix);
        }
      }
    }
    out.set(denoised);
  }

  // Tone, color balance, clarity & vibrance/saturation factors
  const exposureMul = Math.pow(2, settings.exposure / 45);
  const brightnessOffset = settings.brightness * 1.45;
  const contrastFactor = Math.pow((settings.contrast + 100) / 100, 1.35);
  const satGain = 1 + settings.saturation / 55;
  const tempShift = settings.temperature * 0.72; // +R, -B
  const tintShift = settings.tint * 0.45; // +R/B, -G
  const shadowStrength = settings.shadows / 50;
  const highlightStrength = settings.highlights / 50;
  const clarityAmt = (settings.clarity / 100) * 0.35;

  // Subtle preset color-grading mood while keeping natural colours honest
  const isLuxurySafari = settings.preset === 'luxury-safari';
  const isGoldenHour = settings.preset === 'warm-golden-hour';

  for (let i = 0; i < totalBytes; i += 4) {
    let r = out[i];
    let g = out[i + 1];
    let b = out[i + 2];

    // 1. Exposure
    if (settings.exposure !== 0) {
      r *= exposureMul;
      g *= exposureMul;
      b *= exposureMul;
    }

    // 2. Temperature & Tint white balance
    if (settings.temperature !== 0 || settings.tint !== 0) {
      r += tempShift + tintShift * 0.45;
      g += tempShift * 0.12 - tintShift * 0.75;
      b -= tempShift - tintShift * 0.45;
    }

    // 3. Luminance-aware Shadows & Highlights recovery
    if (settings.shadows !== 0 || settings.highlights !== 0) {
      const lumNorm = Math.max(0, Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255));
      const shadowMask = Math.pow(1 - lumNorm, 2);
      const highlightMask = Math.pow(lumNorm, 2);
      const adj = shadowMask * shadowStrength * 54 + highlightMask * highlightStrength * 48;
      r += adj;
      g += adj;
      b += adj;
    }

    // 4. Brightness & Contrast (plus subtle midtone clarity)
    r = (r + brightnessOffset - 128) * contrastFactor + 128;
    g = (g + brightnessOffset - 128) * contrastFactor + 128;
    b = (b + brightnessOffset - 128) * contrastFactor + 128;

    if (clarityAmt > 0) {
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const midWeight = 4 * lum * (1 - lum); // peaks at midtones (0.5)
      const sCurve = (lum - 0.5) * 44 * clarityAmt * midWeight;
      r += sCurve;
      g += sCurve;
      b += sCurve;
    }

    // 5. Subtle luxury warm tone polish for editorial presets
    if (isLuxurySafari) {
      const lumNorm = Math.max(0, Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255));
      r += lumNorm * 3.5;
      g += lumNorm * 1.5;
      b -= lumNorm * 2.5;
    } else if (isGoldenHour) {
      const lumNorm = Math.max(0, Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255));
      r += lumNorm * 6;
      g += lumNorm * 2.5;
      b -= lumNorm * 4.5;
    }

    // 6. Saturation / natural vibrance protection
    if (settings.saturation !== 0) {
      const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const currentSat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const effectiveGain =
        settings.saturation > 0
          ? 1 + (satGain - 1) * (1 - currentSat * 0.45)
          : satGain;

      r = gray + (r - gray) * effectiveGain;
      g = gray + (g - gray) * effectiveGain;
      b = gray + (b - gray) * effectiveGain;
    }

    out[i] = clampByte(r);
    out[i + 1] = clampByte(g);
    out[i + 2] = clampByte(b);
  }

  // 7. 3x3 Luminance-weighted unsharp mask for crisp sharpness without colour halos
  if (settings.sharpness > 0 && width >= 3 && height >= 3) {
    const amount = (settings.sharpness / 100) * 0.85;
    const preSharp = new Uint8ClampedArray(out);

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const top = ((y - 1) * width + x) * 4;
        const bottom = ((y + 1) * width + x) * 4;
        const left = (y * width + (x - 1)) * 4;
        const right = (y * width + (x + 1)) * 4;

        for (let c = 0; c < 3; c++) {
          const centerVal = preSharp[idx + c];
          const blurNeighbor =
            (preSharp[top + c] +
              preSharp[bottom + c] +
              preSharp[left + c] +
              preSharp[right + c]) *
            0.25;
          const detail = centerVal - blurNeighbor;
          out[idx + c] = clampByte(centerVal + detail * amount);
        }
      }
    }
  }

  return out;
}
