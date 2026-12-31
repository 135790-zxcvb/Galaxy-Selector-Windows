// High-clarity WebGL 2 celestial renderer for Galaxy Model Selector.
// Uses NASA Blue Marble + Black Marble (terra-material.webp) for razor-sharp Earth continents & city lights,
// NASA LRO CGI Moon Kit + LOLA elevation (luna-material.webp) for normal-mapped crater relief & terminator shadows,
// procedural 3D turbulent photosphere + corona prominences for Sol + crisp eclipse,
// and dual-pass spiral filament + 3,800 GPU point-sprite starfield for Astra.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Lemniscate of Bernoulli parametric point for Persistent (∞) mode.
function lemniscate(t, rx, ry) {
  const s = Math.sin(t);
  const c = Math.cos(t);
  const denom = 1 + s * s;
  return { x: (rx * c) / denom, y: (ry * s * c) / denom };
}

const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 2, (gl_VertexID >> 1) * 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Shared GLSL helpers + 4 razor-sharp celestial body shaders
const BODY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 frag;

uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform int uKind;        // 0 = luna, 1 = terra, 2 = sol, 3 = astra
uniform vec2 uCenter;     // CSS px (origin bottom-left)
uniform float uRadius;    // CSS px
uniform float uEffort;    // 0..1
uniform float uAlpha;     // visibility / focus alpha
uniform float uSpin;      // extra rotation
uniform sampler2D uMap;   // luna-material or terra-material
uniform float uHasMap;

const float PI = 3.14159265359;

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0,0,0));
  float n100 = hash31(i + vec3(1,0,0));
  float n010 = hash31(i + vec3(0,1,0));
  float n110 = hash31(i + vec3(1,1,0));
  float n001 = hash31(i + vec3(0,0,1));
  float n101 = hash31(i + vec3(1,0,1));
  float n011 = hash31(i + vec3(0,1,1));
  float n111 = hash31(i + vec3(1,1,1));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise2(p);
    p = m * p * 2.06 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 5; i++) {
    v += a * noise3(p);
    p = p * 2.05 + vec3(1.3, 4.7, 2.9);
    a *= 0.5;
  }
  return v;
}

// =========================================================================
// 0. LUNA — NASA LRO Albedo + LOLA Elevation Crater Relief & Phase Shadows
// =========================================================================
vec4 renderLuna(vec2 p, float rPx) {
  float d = length(p);
  float aa = 1.15 / max(rPx, 1.0);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);

  // Subtle lunar halo scaled by illumination
  float halo = exp(-max(0.0, d - 0.96) * 6.5) * mix(0.05, 0.24, uEffort);
  vec3 haloCol = vec3(0.76, 0.82, 0.94) * halo * (1.0 - mask);

  if (mask <= 0.001) {
    return vec4(haloCol, clamp(halo * 1.4, 0.0, 1.0));
  }

  float z = sqrt(max(0.0, 1.0 - dot(p, p)));
  vec3 n = vec3(p.x, p.y, z);

  // Gentle lunar orientation showing rich Tycho/Copernicus/Maria hemisphere
  vec3 g = n;
  g.xz = rot(0.22 + uSpin * 0.08) * g.xz;
  g.yz = rot(-0.08) * g.yz;

  // Sun sweeps smoothly from thin left crescent (uEffort=0) -> crisp 50% half moon (0.5) -> full moon (1.0)
  float sunAngle = mix(-2.46, 0.0, uEffort);
  vec3 lightDir = normalize(vec3(sin(sunAngle), 0.08 * (1.0 - uEffort), cos(sunAngle)));

  // Convert lightDir into the rotated globe frame for crater-wall relief & shadows
  vec3 glLight = lightDir;
  glLight.xz = rot(0.22 + uSpin * 0.08) * glLight.xz;
  glLight.yz = rot(-0.08) * glLight.yz;

  float lambert = dot(g, glLight);
  float rim = 1.0 - z;

  vec3 col = vec3(0.0);
  if (uHasMap > 0.5) {
    float lon = atan(g.x, g.z);
    float lat = asin(clamp(g.y, -1.0, 1.0));
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);

    // Analytical screen-space UV derivatives avoid seam artifacts at lon = +/-PI
    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    if (abs(dx.x) > 0.4) dx.x -= sign(dx.x);
    if (abs(dy.x) > 0.4) dy.x -= sign(dy.x);

    vec4 mat = textureGrad(uMap, uv, dx * 0.72, dy * 0.72);
    vec2 texel = 1.0 / vec2(textureSize(uMap, 0));
    float spacing = max(0.18, length(g.xz));

    // Tangent-plane unit vectors (east, north)
    vec3 east = normalize(vec3(g.z, 0.0, -g.x) + vec3(1e-5, 0.0, 0.0));
    vec3 north = cross(g, east);
    vec2 sunward = vec2(dot(glLight, east), dot(glLight, north));

    // Central difference on NASA LOLA height channel (alpha) -> razor-sharp crater slopes!
    vec2 du = vec2(texel.x, 0.0);
    vec2 dv = vec2(0.0, texel.y);
    float ew = textureGrad(uMap, uv + du, dx * 0.65, dy * 0.65).a
             - textureGrad(uMap, uv - du, dx * 0.65, dy * 0.65).a;
    float ns = textureGrad(uMap, uv - dv, dx * 0.65, dy * 0.65).a
             - textureGrad(uMap, uv + dv, dx * 0.65, dy * 0.65).a;
    vec2 slope = vec2(ew / spacing, ns) * 4.4;
    float incidence = (lambert - dot(slope, sunward)) * inversesqrt(1.0 + dot(slope, slope));

    // Horizon ray-march for crisp physical crater shadows along the terminator
    float shadow = 1.0;
    if (lambert < 0.65) {
      vec2 stepUV = texel * vec2(sunward.x / spacing, -sunward.y);
      float horizon = 0.0;
      for (int i = 0; i < 4; i++) {
        float span = 1.6 * exp2(float(i));
        float alt = textureGrad(uMap, uv + span * stepUV, dx, dy).a - mat.a;
        horizon = max(horizon, alt * 4.8 / span);
      }
      shadow = smoothstep(-0.055, 0.028, lambert - horizon);
    }

    // Lommel-Seeliger / lunar regolith reflectance + high-frequency micro-contrast
    float direct = max(0.0, incidence);
    float ls = direct / (direct + max(0.14, 0.55 * z));
    float detail = mat.r - textureLod(uMap, uv, 2.8).r;
    vec3 rock = clamp(pow(mat.rgb, vec3(1.12)) + 0.68 * detail, 0.0, 1.4);

    // Subtle earthshine on night side so dark lunar maria remain faintly legible like 0:09
    vec3 earthshine = rock * vec3(0.085, 0.105, 0.145) * (0.65 + 0.35 * (1.0 - uEffort));
    vec3 sunlit = rock * vec3(1.12, 1.11, 1.08) * shadow * (0.68 * sqrt(direct) + 0.62 * ls);
    col = earthshine + sunlit;
    // Crisp lunar rim catch-light
    col += vec3(0.18, 0.21, 0.26) * pow(rim, 3.0) * smoothstep(-0.25, 0.35, lambert);
  } else {
    col = vec3(0.25) * max(0.1, lambert);
  }

  col = col / (1.0 + 0.18 * col); // soft highlight roll-off
  vec3 outCol = mix(haloCol, col, mask);
  return vec4(outCol, max(mask, clamp(halo * 1.4, 0.0, 1.0)));
}

// =========================================================================
// 1. TERRA — NASA Blue Marble Continents + Black Marble Razor-Sharp City Lights
// =========================================================================
vec4 renderTerra(vec2 p, float rPx) {
  float d = length(p);
  float aa = 1.15 / max(rPx, 1.0);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);

  // Outer blue Rayleigh atmospheric aura
  float outerAtmo = exp(-max(0.0, d - 0.985) * 8.2);
  vec3 atmoHalo = vec3(0.16, 0.48, 1.0) * outerAtmo * mix(0.42, 0.68, uEffort);

  if (mask <= 0.001) {
    return vec4(atmoHalo, clamp(outerAtmo * 0.85, 0.0, 1.0));
  }

  float z = sqrt(max(0.0, 1.0 - dot(p, p)));
  vec3 n = vec3(p.x, p.y, z);
  float rim = 1.0 - z;

  // Frame Europe / Africa / Middle East / India / East Asia (centered ~42E, 22N — matches video 0:07–0:08)
  vec3 g = n;
  g.yz = rot(-0.36) * g.yz;
  g.xz = rot(0.76 + sin(uTime * 0.08) * 0.025 + uSpin * 0.12) * g.xz;

  vec3 col = vec3(0.0);
  if (uHasMap > 0.5) {
    float lon = atan(g.x, g.z);
    float lat = asin(clamp(g.y, -1.0, 1.0));
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);

    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    if (abs(dx.x) > 0.4) dx.x -= sign(dx.x);
    if (abs(dy.x) > 0.4) dy.x -= sign(dy.x);

    // Sharp mip-biased sample for crisp coastlines & tiny pixel-sharp city lights
    vec4 mat = textureGrad(uMap, uv, dx * 0.65, dy * 0.65);
    vec3 map = mat.rgb;

    float water = smoothstep(0.025, 0.14, map.b - map.g);
    float clouds = smoothstep(0.42, 0.84, min(map.r, map.g)) * smoothstep(0.42, 0.80, map.b);

    // Deep night-side earth with clear continental relief (matches 0:07 & 0:08)
    vec3 nightLand = pow(map, vec3(1.15)) * vec3(0.15, 0.17, 0.21) + vec3(0.018, 0.024, 0.034);
    vec3 nightOcean = vec3(0.008, 0.022, 0.058) + map * vec3(0.02, 0.055, 0.11);
    vec3 baseSurface = mix(nightLand, nightOcean, water);

    // Very subtle moonlight gradient from upper-left so the globe feels 3D & solid
    float moonLit = max(0.0, dot(n, normalize(vec3(-0.35, 0.42, 0.84))));
    col = baseSurface * (0.68 + 0.52 * moonLit);
    // Faint wispy clouds on night side
    col += vec3(0.035, 0.058, 0.105) * clouds * (0.25 + 0.4 * moonLit);

    // NASA Black Marble city lights from lossless alpha channel!
    // Decoded per surfaces/README.zh-CN.md: alpha = (64 + 0.75 * max(gray-3, 0)) / 255 -> baseline ~0.251
    float rawCity = max(0.0, (mat.a - 0.255) * 1.52);
    // Tight secondary halo (small LOD 1.5, restrained so lights stay razor-sharp!)
    float tightHalo = max(0.0, (textureLod(uMap, uv, 1.5).a - 0.255) * 1.38);

    // Effort smoothly wakes up city lights from Low (nearly dark) -> Ultra (full golden network)
    float power = smoothstep(0.04, 1.0, uEffort);
    float threshold = mix(0.42, 0.0, power);
    float crispSparks = smoothstep(threshold, threshold + 0.22, rawCity) * pow(rawCity, 0.62);
    float warmGlow = smoothstep(threshold * 0.85, threshold + 0.34, tightHalo) * tightHalo;

    float limbFade = 1.0 - 0.42 * pow(rim, 1.7);
    float cloudOccl = 1.0 - 0.35 * clouds;
    vec3 cityCol = crispSparks * vec3(3.2, 2.35, 1.12) + warmGlow * vec3(0.92, 0.46, 0.11);
    col += cityCol * power * limbFade * cloudOccl * 1.35;

    // Crisp blue atmospheric limb glow inside the sphere edge
    col += vec3(0.08, 0.34, 0.88) * pow(rim, 2.2) * mix(0.55, 0.95, uEffort);
    col += vec3(0.46, 0.80, 1.0) * pow(rim, 6.2) * mix(0.45, 0.85, uEffort);
  }

  col = 1.0 - exp(-col * 1.25);
  vec3 outCol = mix(atmoHalo, col, mask);
  return vec4(outCol, max(mask, clamp(outerAtmo * 0.85, 0.0, 1.0)));
}

// =========================================================================
// 2. SOL — 3D Turbulent Solar Photosphere + Filamented Corona + Crisp Eclipse
// =========================================================================
float solarProminence(vec2 p, float angle, vec2 ext, float drift) {
  vec2 v = rot(angle) * p - vec2(0.995, 0.0);
  if (abs(v.y) > 0.42 || v.x < -0.06 || v.x > 0.52) return 0.0;
  v.y += drift * v.x * v.x;
  float turb = fbm2(v * 18.0 + uTime * 0.22) - 0.5;
  v += 0.015 * turb;
  float loop = length(v / ext);
  float arc = exp(-abs(loop - 1.0) * 18.0) + 0.55 * exp(-abs(loop - 0.78) * 28.0);
  return arc * (0.65 + 0.7 * turb);
}

vec4 renderSol(vec2 p, float rPx) {
  float d = length(p);
  float aa = 1.15 / max(rPx, 1.0);
  float mask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);

  // Corona rays & solar flares outside disk
  vec3 coronaCol = vec3(0.0);
  float coronaAlpha = 0.0;
  if (d > 0.86) {
    float dist = max(0.0, d - 1.0);
    vec2 dir = p / max(d, 0.001);
    float ang = atan(dir.y, dir.x);
    // Fine radial streamer filaments
    float radial1 = fbm2(vec2(ang * 5.0 + uTime * 0.06, dist * 3.2 - uTime * 0.14));
    float radial2 = noise2(vec2(ang * 19.0 - uTime * 0.09, dist * 6.5 - uTime * 0.2));
    float flareBoost = mix(0.62, 1.28, uEffort);
    float innerRim = exp(-dist * 34.0) * (0.95 + 0.45 * radial2);
    float midGlow = exp(-dist * 5.8) * (0.45 + 0.65 * radial1) * flareBoost;
    float outerStreaks = exp(-dist * 2.9) * pow(radial1 * 0.65 + radial2 * 0.35, 1.8) * 0.58 * flareBoost;

    coronaCol += vec3(1.0, 0.68, 0.22) * innerRim * 1.15;
    coronaCol += vec3(1.0, 0.38, 0.05) * midGlow;
    coronaCol += vec3(1.0, 0.26, 0.02) * outerStreaks;

    // Animated magnetic prominence loops around limb
    if (dist < 0.48) {
      float prom = solarProminence(p, 0.55 + uTime * 0.015, vec2(0.18, 0.11), 1.4)
                 + solarProminence(p, 2.35 - uTime * 0.012, vec2(0.15, 0.09), -1.8)
                 + solarProminence(p, -1.15 + uTime * 0.01, vec2(0.14, 0.08), 1.2)
                 + solarProminence(p, -2.55, vec2(0.16, 0.10), -1.3);
      coronaCol += vec3(1.25, 0.42, 0.06) * prom * mix(0.55, 1.15, uEffort);
    }
    coronaAlpha = clamp(max(coronaCol.r, max(coronaCol.g, coronaCol.b)), 0.0, 1.0);
  }

  vec3 diskCol = vec3(0.0);
  if (mask > 0.001) {
    float z = sqrt(max(0.0, 1.0 - dot(p, p)));
    vec3 n = vec3(p.x, p.y, z);
    vec3 sp = n;
    sp.xz = rot(uTime * 0.045 + uSpin * 0.2) * sp.xz;

    // High-frequency NASA SDO-style boiling solar convection (fine bright granules + dark intergranular lanes)
    float warp = fbm3(sp * 5.2 + vec3(0.0, uTime * 0.04, 0.0));
    float superGran = fbm3(sp * 11.5 + warp * 1.15 - vec3(uTime * 0.03));
    float granules = fbm3(sp * 28.0 + warp * 1.6 + vec3(0.0, -uTime * 0.07, uTime * 0.04));
    float microCells = noise3(sp * 64.0 + granules * 1.8);
    float filaments = abs(fbm3(sp * 17.0 + vec3(2.4, -1.7, 3.1)) - 0.5);
    float activeRegions = smoothstep(0.58, 0.82, superGran) * smoothstep(0.46, 0.76, granules);

    // Rich crisp solar brightness field
    float temp = 0.42 * superGran + 0.38 * granules + 0.22 * microCells - 0.28 * filaments + 0.26 * activeRegions;
    // Physical limb darkening + fiery limb rim
    float limb = pow(z, 0.48);
    float edgeGlow = pow(1.0 - z, 3.4);

    // Vibrant fiery orange-gold solar palette matching video 0:05–0:06
    vec3 deepRed = vec3(0.72, 0.12, 0.005);
    vec3 fieryOrange = vec3(1.0, 0.38, 0.02);
    vec3 brightGold = vec3(1.0, 0.70, 0.12);
    vec3 whiteHot = vec3(1.0, 0.94, 0.62);

    float k = clamp((temp - 0.16) * 1.65, 0.0, 1.0);
    diskCol = mix(deepRed, fieryOrange, smoothstep(0.0, 0.44, k));
    diskCol = mix(diskCol, brightGold, smoothstep(0.38, 0.80, k));
    diskCol = mix(diskCol, whiteHot, smoothstep(0.74, 1.0, k));
    diskCol *= mix(0.62, 1.20, limb);
    diskCol += vec3(1.0, 0.48, 0.06) * edgeGlow * 0.72;
  }

  vec3 col = mix(coronaCol, diskCol, mask);
  float outA = max(mask, coronaAlpha);

  // Razor-sharp eclipsing dark planet sliding from right across the Sun (0:05 -> 0:06)
  // uEffort = 0 (Low) -> deep eclipse (offset 0.22); uEffort = 0.6 (Extra High) -> offset 1.05; uEffort = 1.0 (Ultra) -> cleared (2.45)
  float eclipseOffset = mix(0.24, 2.48, smoothstep(0.0, 0.96, uEffort));
  vec2 ep = p - vec2(eclipseOffset, 0.03);
  float ed = length(ep);
  float eRadius = 1.02;
  float eMask = 1.0 - smoothstep(eRadius - aa, eRadius + aa, ed);

  if (eMask > 0.001) {
    // Pitch-black eclipsing body with faintest warm solar diffraction along its left edge
    float eRim = smoothstep(eRadius - 0.055, eRadius, ed);
    vec3 darkBody = vec3(0.02, 0.022, 0.032) + vec3(0.35, 0.14, 0.03) * eRim * smoothstep(0.2, -0.5, ep.x) * mask;
    col = mix(col, darkBody, eMask);
    outA = max(outA, eMask);
  }
  // Thin fiery corona diffraction glow kissing the eclipsing limb
  float kiss = exp(-abs(ed - eRadius) * 28.0) * smoothstep(1.22, 0.85, d) * smoothstep(2.15, 1.5, eclipseOffset);
  col += vec3(1.0, 0.58, 0.16) * kiss * 0.55;

  col = 1.0 - exp(-col * 1.18);
  return vec4(col, outA);
}

// =========================================================================
// 3. ASTRA — Delicate Alternating Spiral Arms + Dense Pinpoint Starfield
// =========================================================================
vec4 renderAstra(vec2 p, float rPx) {
  float expand = smoothstep(0.0, 1.0, uEffort);
  // Scale expands smoothly from tiny singularity at Low (0:02) to grand galaxy at Ultra (0:04)
  float scale = mix(0.14, 1.20, pow(expand, 0.82));

  // Gentle inclined galactic disk matching video
  vec2 sp = rot(0.12) * p;
  float tilt = 0.58;
  vec2 q = vec2(sp.x, sp.y / tilt) / max(scale, 0.05);
  float r = length(q);
  float spin = uTime * 0.14 + uSpin;
  float a = atan(q.y, q.x) - spin;

  vec3 col = vec3(0.0);

  if (expand > 0.03 && r < 2.2) {
    vec2 disk = rot(-spin) * q;
    float gas = fbm2(disk * 3.6 + vec2(2.1, -1.4));
    float fine = fbm2(disk * 11.0 + gas * 1.45);
    float micro = noise2(disk * 28.0 - fine * 1.2);

    // 2 slender primary arms + alternating lighter interleaved 3rd/spur arm (gossamer, not heavy)
    float spiralBase = a - 3.75 * log(r + 0.13);
    float armPrimary = pow(0.5 + 0.5 * cos(2.0 * spiralBase + (gas - 0.5) * 0.85), 5.2);
    float armInterleave = pow(0.5 + 0.5 * cos(3.0 * spiralBase + 1.55 + (fine - 0.5) * 1.05), 6.4);
    float fade = (1.0 - smoothstep(0.68, 1.55, r + 0.22 * (gas - 0.5))) * smoothstep(0.04, 0.22, r);

    // Airy, translucent pale-blue starlight mist along the narrow arms (lets dark space breathe!)
    float veil = (0.10 + 0.78 * armPrimary + 0.44 * armInterleave) * (0.42 + 0.58 * fine) * fade;
    // Fine sparkling star-cloud filaments embedded inside the slender arms
    float filaments = (armPrimary + 0.65 * armInterleave) * pow(max(0.0, fine * 0.65 + micro * 0.62 - 0.28), 2.3) * fade * 0.95;

    vec3 paleBlue = mix(vec3(0.24, 0.40, 0.78), vec3(0.74, 0.86, 1.0), smoothstep(0.2, 0.85, fine));
    vec3 mistCol = mix(paleBlue, vec3(0.92, 0.96, 1.0), smoothstep(0.55, 0.98, armPrimary * micro));

    col += (mistCol * veil + vec3(0.86, 0.93, 1.0) * filaments) * mix(0.20, 1.05, expand);
    // Subtle translucent blue halo around the core
    col += vec3(0.16, 0.30, 0.68) * exp(-r * 2.15) * (0.45 + 0.55 * gas) * expand * 0.42;

    // Gentle inter-arm dust lanes to keep the 2–3 arms clearly separated
    float dustBand = pow(0.5 + 0.5 * cos(2.0 * spiralBase + 1.65 + (fine - 0.5) * 1.1), 3.0);
    col *= exp(-vec3(0.85, 1.0, 1.25) * dustBand * smoothstep(0.12, 0.40, r) * fade * 0.85 * expand);
  }

  // Luminous pearlescent galactic nucleus (compact & crisp, not bloated)
  float bulgeR = length(sp * vec2(1.0, 1.48)) / max(scale, 0.16);
  col += vec3(0.58, 0.78, 1.0) * exp(-bulgeR * 4.4) * mix(0.58, 0.95, expand);
  col += vec3(1.0, 0.99, 0.97) * exp(-bulgeR * 12.0) * mix(1.35, 2.35, expand);

  // Intense pinpoint core + razor-sharp optical diffraction lens flare near Low (matches 0:02!)
  float flareStr = 1.0 - smoothstep(0.0, 0.52, expand);
  if (flareStr > 0.01) {
    float coreDot = exp(-length(p) * 14.5) * 3.2;
    float horiz = exp(-abs(p.y) * 95.0 - abs(p.x) * 2.8) * 1.65;
    float vert = exp(-abs(p.x) * 95.0 - abs(p.y) * 4.4) * 1.1;
    vec2 diag = rot(0.785) * p;
    float crossD = (exp(-abs(diag.y) * 110.0 - abs(diag.x) * 6.5) + exp(-abs(diag.x) * 110.0 - abs(diag.y) * 6.5)) * 0.55;
    vec3 flareCol = vec3(0.88, 0.94, 1.0) * (horiz + vert + crossD) + vec3(1.0) * coreDot;
    col += flareCol * flareStr;
  }

  col = 1.0 - exp(-col * 1.15);
  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.35, 0.0, 1.0);
  return vec4(col, alpha);
}

void main() {
  vec2 fragPx = gl_FragCoord.xy / uDpr;
  vec2 p = (fragPx - uCenter) / max(uRadius, 1.0);
  // Quick bounding reject for non-visible regions
  if (dot(p, p) > 6.2) discard;

  vec4 res;
  if (uKind == 0) res = renderLuna(p, uRadius);
  else if (uKind == 1) res = renderTerra(p, uRadius);
  else if (uKind == 2) res = renderSol(p, uRadius);
  else res = renderAstra(p, uRadius);

  res.a *= uAlpha;
  res.rgb *= res.a; // premultiplied alpha output
  if (res.a < 0.002) discard;
  frag = res;
}`;

// Pass 2: GPU Point-Sprite Starfield + Astra 3,600 Pinpoint Spiral Stars
const STARS_VS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform int uMode;        // 0 = deep space bg stars, 1 = astra spiral pinpoint stars
uniform vec2 uCenter;     // CSS px (origin bottom-left)
uniform float uRadius;    // CSS px
uniform float uEffort;    // 0..1
uniform float uAlpha;
uniform float uCamShift;  // parallax offset
out vec3 vColor;
out float vGlow;

float rand(inout uint s) {
  s = s * 747796405u + 2891336453u;
  uint v = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return float((v >> 22u) ^ v) / 4294967295.0;
}

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  uint seed = uint(gl_VertexID) + (uMode == 0 ? 101u : 7919u);
  float a = rand(seed), b = rand(seed), c = rand(seed), d = rand(seed), e = rand(seed), f = rand(seed);

  if (uMode == 0) {
    // Crisp deep space background stars with parallax
    float depth = 0.25 + c * 0.75;
    float x = fract(a - uCamShift * 0.075 * depth) * uRes.x;
    float y = b * uRes.y;
    float twinkle = 0.72 + 0.28 * sin(uTime * (0.8 + d * 2.2) + e * 6.283);
    float bright = pow(d, 5.5);
    vGlow = bright;
    vec3 tint = mix(vec3(0.76, 0.87, 1.0), vec3(1.0, 0.90, 0.76), smoothstep(0.62, 0.98, f));
    vColor = tint * (0.28 + 0.62 * e + bright * 0.9) * twinkle * uAlpha;
    gl_Position = vec4((vec2(x, y) / uRes) * 2.0 - 1.0, 0.0, 1.0);
    gl_PointSize = clamp((0.85 + depth * 0.75 + bright * 2.2) * uDpr, 1.0, 6.0);
    return;
  }

  // Mode 1: 7,200 razor-sharp pinpoint stars tracing the slender alternating spiral arms + core + halo!
  float expand = smoothstep(0.0, 1.0, uEffort);
  float scale = mix(0.14, 1.20, pow(expand, 0.82));
  int bucket = gl_VertexID % 20;
  bool isBulge = bucket < 3;           // 15% glittering core stars
  bool isInterleave = bucket >= 13 && bucket < 17; // 20% 3rd interleaved pale arm
  bool isScatter = bucket >= 17;       // 15% delicate outer field/halo dust stars

  float r = isBulge
    ? pow(a, 1.9) * 0.34
    : isScatter
      ? 0.12 + pow(a, 0.72) * 1.56
      : 0.06 + pow(a, 0.76) * 1.44;

  float armBase = isInterleave
    ? float(gl_VertexID % 3) * 2.0943951 + 0.52
    : float(gl_VertexID & 1) * 3.14159265;
  float spread = isBulge
    ? 2.2 * (b + c - 1.0)
    : isScatter
      ? 6.283185 * b
      : (0.085 + r * 0.13) * (b + c - 1.0);

  float angle = isScatter
    ? spread + uTime * 0.11
    : 3.75 * log(r + 0.13) + armBase + spread + uTime * 0.14;

  float zOff = (d + e - 1.0) * (isBulge ? 0.11 : isScatter ? 0.09 : 0.028);
  vec2 diskPt = vec2(cos(angle) * r, sin(angle) * r * 0.58 + zOff) * scale;
  vec2 screenPt = uCenter + rot(-0.12) * diskPt * uRadius;

  float sparkle = pow(rand(seed), 18.0);
  vGlow = sparkle;
  vec3 cool = mix(vec3(0.62, 0.80, 1.0), vec3(0.88, 0.94, 1.0), c);
  vec3 warm = vec3(1.0, 0.94, 0.84);
  vec3 starCol = mix(cool, warm, smoothstep(0.62, 0.96, e) + exp(-r * 3.6) * 0.45);
  float edgeFade = 1.0 - smoothstep(0.86, 1.56, r);
  float vis = smoothstep(0.04, 0.32, expand) * edgeFade * uAlpha;
  float weight = isScatter ? 0.58 : isInterleave ? 0.78 : 1.0;
  vColor = starCol * (0.28 + 0.62 * d + sparkle * 1.45) * vis * weight;

  gl_Position = vec4((screenPt / uRes) * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = clamp((0.68 + pow(d, 3.0) * 0.65 + sparkle * 2.5) * uDpr * clamp(uRadius / 74.0, 0.65, 1.3), 1.0, 5.2);
}`;

const STARS_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vGlow;
out vec4 frag;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  // Tight razor-sharp pinpoint star profile (crisp diamond glint, zero blur)
  float core = exp(-r2 * 7.2);
  float crossSpike = vGlow * 0.7 * (exp(-abs(q.x) * 11.0 - abs(q.y) * 2.0) + exp(-abs(q.y) * 11.0 - abs(q.x) * 2.0));
  float intensity = core + crossSpike;
  frag = vec4(vColor * intensity, intensity);
}`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${log}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(p)}`);
  }
  return p;
}

const sharedBitmaps = new Map();
function loadSharedBitmap(url) {
  if (!sharedBitmaps.has(url)) {
    sharedBitmaps.set(
      url,
      fetch(url)
        .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`HTTP ${res.status}`))))
        .then((blob) => createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    );
  }
  return sharedBitmaps.get(url);
}

export class CelestialRenderer {
  constructor(canvas, overlayCanvas) {
    this.canvas = canvas;
    this.overlay = overlayCanvas;
    this.octx = overlayCanvas ? overlayCanvas.getContext('2d') : null;
    this.gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });

    this.width = 324;
    this.height = 324;
    this.dpr = 1;
    this.time = 0;
    this.lastFrame = 0;
    this.rafId = null;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.textures = { luna: null, terra: null };
    this.texReady = { luna: false, terra: false };

    this.state = {
      familyIndex: 3,
      effortNorm: 0.8,
      persistentBlend: 0,
      dragCarouselOffset: 0,
      families: ['luna', 'terra', 'sol', 'astra'],
    };
    this.target = {
      familyIndex: 3,
      effortNorm: 0.8,
      persistent: false,
      dragCarouselOffset: 0,
      families: ['luna', 'terra', 'sol', 'astra'],
    };

    if (this.gl) {
      this.initGL();
      this.loadMaterialTexture('terra', './surfaces/terra-material.webp');
      this.loadMaterialTexture('luna', './surfaces/luna-material.webp');
    }
    this.resize();
  }

  initGL() {
    const gl = this.gl;
    this.bodyProg = createProgram(gl, FULLSCREEN_VS, BODY_FS);
    this.starsProg = createProgram(gl, STARS_VS, STARS_FS);
    this.vao = gl.createVertexArray();

    this.bu = {
      res: gl.getUniformLocation(this.bodyProg, 'uRes'),
      dpr: gl.getUniformLocation(this.bodyProg, 'uDpr'),
      time: gl.getUniformLocation(this.bodyProg, 'uTime'),
      kind: gl.getUniformLocation(this.bodyProg, 'uKind'),
      center: gl.getUniformLocation(this.bodyProg, 'uCenter'),
      radius: gl.getUniformLocation(this.bodyProg, 'uRadius'),
      effort: gl.getUniformLocation(this.bodyProg, 'uEffort'),
      alpha: gl.getUniformLocation(this.bodyProg, 'uAlpha'),
      spin: gl.getUniformLocation(this.bodyProg, 'uSpin'),
      map: gl.getUniformLocation(this.bodyProg, 'uMap'),
      hasMap: gl.getUniformLocation(this.bodyProg, 'uHasMap'),
    };

    this.su = {
      res: gl.getUniformLocation(this.starsProg, 'uRes'),
      dpr: gl.getUniformLocation(this.starsProg, 'uDpr'),
      time: gl.getUniformLocation(this.starsProg, 'uTime'),
      mode: gl.getUniformLocation(this.starsProg, 'uMode'),
      center: gl.getUniformLocation(this.starsProg, 'uCenter'),
      radius: gl.getUniformLocation(this.starsProg, 'uRadius'),
      effort: gl.getUniformLocation(this.starsProg, 'uEffort'),
      alpha: gl.getUniformLocation(this.starsProg, 'uAlpha'),
      camShift: gl.getUniformLocation(this.starsProg, 'uCamShift'),
    };

    // Placeholder 1x1 texture
    this.blankTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blankTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  }

  async loadMaterialTexture(key, url) {
    const gl = this.gl;
    if (!gl) return;
    try {
      const bitmap = await loadSharedBitmap(url);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      // Enable anisotropic filtering if available for ultra-sharp grazing craters & coastlines
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) {
        const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
      }
      this.textures[key] = tex;
      this.texReady[key] = true;
      if (this.rafId === null) this.renderFrame(0);
    } catch (err) {
      console.warn(`Failed to load ${key} surface map:`, err);
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Full native DPR (up to 3x) for razor-sharp craters, stars, and city lights
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.width = rect.width;
    this.height = rect.height;
    const pw = Math.round(this.width * this.dpr);
    const ph = Math.round(this.height * this.dpr);
    this.canvas.width = pw;
    this.canvas.height = ph;
    if (this.gl) this.gl.viewport(0, 0, pw, ph);
    if (this.overlay && this.octx) {
      this.overlay.width = pw;
      this.overlay.height = ph;
      this.octx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  setTarget({ families, familyIndex, effortNorm, persistent, dragCarouselOffset = 0, immediate = false }) {
    if (Array.isArray(families) && families.length) {
      this.target.families = families;
      this.state.families = families;
    }
    if (typeof familyIndex === 'number') this.target.familyIndex = familyIndex;
    if (typeof effortNorm === 'number') this.target.effortNorm = clamp(effortNorm, 0, 1);
    if (typeof persistent === 'boolean') this.target.persistent = persistent;
    this.target.dragCarouselOffset = dragCarouselOffset;

    if (immediate || this.reducedMotion) {
      this.state.familyIndex = this.target.familyIndex;
      this.state.effortNorm = this.target.effortNorm;
      this.state.persistentBlend = this.target.persistent ? 1 : 0;
      this.state.dragCarouselOffset = this.target.dragCarouselOffset;
      this.renderFrame(0.016);
    }
  }

  start() {
    if (this.rafId !== null) return;
    this.lastFrame = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      this.renderFrame(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  drawGLBody(kind, cx, cyFromTop, radius, effort, alpha, spin = 0) {
    const gl = this.gl;
    if (!gl || alpha <= 0.005) return;
    const cy = this.height - cyFromTop; // WebGL origin is bottom-left

    gl.useProgram(this.bodyProg);
    gl.bindVertexArray(this.vao);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.uniform2f(this.bu.res, this.width, this.height);
    gl.uniform1f(this.bu.dpr, this.dpr);
    gl.uniform1f(this.bu.time, this.time);
    gl.uniform1i(this.bu.kind, kind);
    gl.uniform2f(this.bu.center, cx, cy);
    gl.uniform1f(this.bu.radius, radius);
    gl.uniform1f(this.bu.effort, effort);
    gl.uniform1f(this.bu.alpha, alpha);
    gl.uniform1f(this.bu.spin, spin);

    gl.activeTexture(gl.TEXTURE0);
    if (kind === 0 && this.texReady.luna) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures.luna);
      gl.uniform1f(this.bu.hasMap, 1.0);
    } else if (kind === 1 && this.texReady.terra) {
      gl.bindTexture(gl.TEXTURE_2D, this.textures.terra);
      gl.uniform1f(this.bu.hasMap, 1.0);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, this.blankTex);
      gl.uniform1f(this.bu.hasMap, 0.0);
    }
    gl.uniform1i(this.bu.map, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // For Astra, draw 7,200 crisp GPU point-sprite stars on top of the slender spiral arms!
    if (kind === 3 && effort > 0.04) {
      gl.useProgram(this.starsProg);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform2f(this.su.res, this.width, this.height);
      gl.uniform1f(this.su.dpr, this.dpr);
      gl.uniform1f(this.su.time, this.time);
      gl.uniform1i(this.su.mode, 1);
      gl.uniform2f(this.su.center, cx, cy);
      gl.uniform1f(this.su.radius, radius);
      gl.uniform1f(this.su.effort, effort);
      gl.uniform1f(this.su.alpha, alpha);
      gl.uniform1f(this.su.camShift, 0);
      gl.drawArrays(gl.POINTS, 0, 7200);
    }
  }

  renderFrame(dt) {
    if (!this.reducedMotion) this.time += dt;
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 13);
    const pEase = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 10);

    this.state.familyIndex = lerp(this.state.familyIndex, this.target.familyIndex, ease);
    this.state.effortNorm = lerp(this.state.effortNorm, this.target.effortNorm, ease);
    this.state.persistentBlend = lerp(this.state.persistentBlend, this.target.persistent ? 1 : 0, pEase);
    this.state.dragCarouselOffset = lerp(this.state.dragCarouselOffset, this.target.dragCarouselOffset, ease);

    const gl = this.gl;
    const w = this.width;
    const h = this.height;
    const camPos = this.state.familyIndex + this.state.dragCarouselOffset;

    if (this.octx) this.octx.clearRect(0, 0, w, h);
    if (!gl) return;

    gl.enable(gl.BLEND);
    gl.clearColor(0.016, 0.02, 0.032, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 1. Crisp deep-space starfield (420 GPU point sprites)
    gl.useProgram(this.starsProg);
    gl.bindVertexArray(this.vao);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.uniform2f(this.su.res, w, h);
    gl.uniform1f(this.su.dpr, this.dpr);
    gl.uniform1f(this.su.time, this.time);
    gl.uniform1i(this.su.mode, 0);
    gl.uniform2f(this.su.center, w * 0.5, h * 0.5);
    gl.uniform1f(this.su.radius, 100);
    gl.uniform1f(this.su.effort, 1);
    gl.uniform1f(this.su.alpha, 1);
    gl.uniform1f(this.su.camShift, camPos);
    gl.drawArrays(gl.POINTS, 0, 420);

    // 2. Carousel bodies (peeking neighbors + active center body)
    const spacing = w * 0.53;
    const cx = w * 0.5;
    const cy = h * 0.51;
    const baseRadius = Math.min(w, h) * 0.255;
    const families = this.state.families;
    const pBlend = this.state.persistentBlend;
    const kindMap = { luna: 0, terra: 1, sol: 2, astra: 3 };

    const order = families.map((fam, idx) => ({ fam, idx, rel: idx - camPos }));
    order.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel));

    for (const item of order) {
      const dist = Math.abs(item.rel);
      if (dist > 1.38) continue;
      const x = cx + item.rel * spacing;
      const focus = clamp(1 - dist * 0.9, 0, 1);
      const scale = lerp(0.58, 1.0, smoothstep(0, 1, focus));
      const alpha = lerp(0.84, 1.0, focus);
      const localEffort = focus > 0.5 ? this.state.effortNorm : 0.78;
      const localPersistent = focus > 0.55 ? pBlend * smoothstep(0.55, 0.95, focus) : 0;
      const kind = kindMap[item.fam] ?? 3;
      // Slightly larger radius for Astra disk so spiral arms breathe cleanly
      const bodyR = (kind === 3 ? baseRadius * 1.12 : baseRadius) * scale;

      if (localPersistent > 0.01) {
        if (localPersistent < 0.99) {
          this.drawGLBody(kind, x, cy, bodyR, localEffort, alpha * (1 - localPersistent));
        }
        this.drawPersistent(item.fam, x, cy, w * 0.31, h * 0.24, alpha * localPersistent);
      } else {
        this.drawGLBody(kind, x, cy, bodyR, localEffort, alpha);
      }
    }
  }

  // Persistent (∞) animations — uses real WebGL2 NASA globes for Terra/Luna and razor-sharp Canvas2D tracks/comets for Astra/Sol
  drawPersistent(family, cx, cy, rx, ry, alpha) {
    const tBase = this.time * 1.25;
    const ctx = this.octx;

    if (family === 'astra') {
      if (!ctx) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      // Glowing crisp figure-eight infinity track
      this.strokeInfinityTrack(ctx, rx * 1.08, ry * 1.12, 'rgba(190, 214, 255, 0.32)', 1.25);

      const comets = [
        { offset: 0, core: '#ffffff', glow: 'rgba(147, 197, 253, 0.92)', trail: [147, 197, 253] },
        { offset: Math.PI, core: '#fffdf4', glow: 'rgba(253, 211, 115, 0.92)', trail: [251, 191, 75] },
      ];
      for (const comet of comets) {
        const headT = tBase * 1.02 + comet.offset;
        const steps = 34;
        for (let i = steps; i >= 1; i--) {
          const frac = 1 - i / steps;
          const p1 = lemniscate(headT - (i / steps) * 1.4, rx * 1.08, ry * 1.12);
          const p2 = lemniscate(headT - ((i - 1) / steps) * 1.4, rx * 1.08, ry * 1.12);
          ctx.strokeStyle = `rgba(${comet.trail[0]}, ${comet.trail[1]}, ${comet.trail[2]}, ${Math.pow(frac, 1.4) * 0.8})`;
          ctx.lineWidth = lerp(0.5, 2.6, frac);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
        const head = lemniscate(headT, rx * 1.08, ry * 1.12);
        const hg = ctx.createRadialGradient(head.x, head.y, 0.3, head.x, head.y, 11);
        hg.addColorStop(0, comet.core);
        hg.addColorStop(0.28, comet.glow);
        hg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 11, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (family === 'terra') {
      if (ctx) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(cx, cy);
        this.strokeInfinityTrack(ctx, rx * 1.08, ry * 1.12, 'rgba(255, 255, 255, 0.34)', 1.15);
        ctx.restore();
      }
      // Real NASA WebGL2 Earth anchored at left lobe + real NASA WebGL2 Moon orbiting the ∞ track!
      this.drawGLBody(1, cx - rx * 0.56, cy, ry * 0.66, 0.92, alpha);
      const pt = lemniscate(tBase * 0.92, rx * 1.08, ry * 1.12);
      this.drawGLBody(0, cx + pt.x, cy + pt.y, 10.5, 0.78, alpha);
      return;
    }

    if (family === 'luna') {
      // 18 real NASA WebGL2 lunar-phase moons flowing along the ∞ loop!
      const count = 18;
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const t = u * TAU + tBase * 0.52;
        const pt = lemniscate(t, rx * 1.04, ry * 1.12);
        const phase = 0.5 + 0.5 * Math.sin(u * TAU * 2);
        const mr = lerp(5.8, 9.2, 0.5 + 0.5 * Math.cos(t * 2));
        this.drawGLBody(0, cx + pt.x, cy + pt.y, mr, phase, alpha);
      }
      return;
    }

    // Sol persistent (video demo mode): 18 glowing orange solar orbs flowing along ∞
    if (ctx) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      const count = 18;
      for (let i = 0; i < count; i++) {
        const u = i / count;
        const t = u * TAU + tBase * 0.72;
        const pt = lemniscate(t, rx * 1.06, ry * 1.12);
        const wave = 0.55 + 0.45 * Math.sin(u * TAU - tBase * 1.3);
        const orbR = lerp(4.2, 8.2, wave);
        const g = ctx.createRadialGradient(pt.x, pt.y, 0.4, pt.x, pt.y, orbR * 2.0);
        g.addColorStop(0, '#fff7d6');
        g.addColorStop(0.32, '#ff9e22');
        g.addColorStop(0.68, 'rgba(235, 86, 12, 0.35)');
        g.addColorStop(1, 'rgba(235, 86, 12, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, orbR * 2.0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  strokeInfinityTrack(ctx, rx, ry, color, lineWidth) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    const steps = 112;
    for (let i = 0; i <= steps; i++) {
      const pt = lemniscate((i / steps) * TAU, rx, ry);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}
