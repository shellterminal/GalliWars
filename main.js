(function () {
  const appShell = document.getElementById("appShell");
  const startupLayer = document.getElementById("startupLayer");
  const introModal = document.getElementById("introModal");
  const introCloseButton = document.getElementById("introCloseButton");
  const introContinueButton = document.getElementById("introContinueButton");
  const selectionScreen = document.getElementById("selectionScreen");
  const classCardsContainer = document.getElementById("classCards");
  const heroPreviewCanvas = document.getElementById("heroPreviewCanvas");
  const heroPreviewCtx = heroPreviewCanvas.getContext("2d");
  const selectedSummary = document.getElementById("selectedSummary");
  const startButton = document.getElementById("startButton");
  const cutsceneDebugButton = document.getElementById("cutsceneDebugButton");
  const fogToggleButton = document.getElementById("fogToggleButton");
  const heroName = document.getElementById("heroName");
  const heroRole = document.getElementById("heroRole");
  const waveValue = document.getElementById("waveValue");
  const coinValue = document.getElementById("coinValue");
  const scoreValue = document.getElementById("scoreValue");
  const hpValue = document.getElementById("hpValue");
  const hpFill = document.getElementById("hpFill");
  const specialValue = document.getElementById("specialValue");
  const specialFill = document.getElementById("specialFill");
  const transformValue = document.getElementById("transformValue");
  const transformFill = document.getElementById("transformFill");
  const overlayCard = document.getElementById("overlayCard");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayText = document.getElementById("overlayText");
  const canvas = document.getElementById("gameCanvas");
  const fogCanvas = document.getElementById("fogCanvas");
  const ctx = canvas.getContext("2d");
  const gameChrome = document.querySelector(".game-chrome");
  const touchButtons = Array.from(document.querySelectorAll(".touch-button"));
  const frameMetricsCanvas = document.createElement("canvas");
  const frameMetricsCtx = frameMetricsCanvas.getContext("2d", {
    willReadFrequently: true,
  });
  const frameMetricsCache = new Map();
  const fogRenderer = {
    gl: null,
    program: null,
    buffer: null,
    attribs: null,
    uniforms: null,
    particleProgram: null,
    particleBuffer: null,
    particleAttribs: null,
    particleUniforms: null,
    textures: {
      reeanaGradient: null,
      reeanaThickGradient: null,
      reeanaFlame: null,
      reeanaHeart: null,
    },
    reeanaAuraSystem: null,
  };

  const TILE_W = 72;
  const TILE_H = 36;
  const MAP_W = 13;
  const MAP_H = 13;
  const PLAY_MIN = 1.4;
  const PLAY_MAX_X = MAP_W - 1.4;
  const PLAY_MAX_Y = MAP_H - 1.4;
  const RAIL_STAGE_LENGTH = 46;
  const RAIL_VISIBLE_WIDTH = 12;
  const RAIL_SCROLL_TRIGGER_RATIO = 0.6;
  const RAIL_STALL_HORDE_TRIGGER_TIME = 4.8;
  const RAIL_STALL_HORDE_REINFORCEMENT_DELAY = 2.6;
  const RAIL_STALL_HORDE_COUNT = 108;
  const RAIL_STALL_HORDE_REINFORCEMENT_MULTIPLIER = 2;
  const RAIL_LANE_MIN = 3.2;
  const RAIL_LANE_MAX = 9.7;
  const TAU = Math.PI * 2;
  const STORAGE_KEYS = {
    glEffectsEnabled: "galli:webgl-effects-enabled",
    legacyFogEnabled: "galli:webgl-fog-enabled",
  };
  const FOG_MAX_ACTORS = 12;
  const FOG_MAX_DISTURBANCES = 6;
  const GL_LIGHTNING_MAX_SEGMENTS = 48;
  const REEANA_GL_PARTICLE_STRIDE = 7;
  const REEANA_GL_MAX_FLAME_PARTICLES = 148;
  const REEANA_GL_MAX_HEART_PARTICLES = 28;
  const FLOOR_SEEDS = Array.from({ length: MAP_H }, (_, y) =>
    Array.from({ length: MAP_W }, (_, x) => ((x * 17 + y * 23) % 9) / 8),
  );
  const REEANA_AURA_PARTICLE_SOURCE = {
    fireEmitRate: { start: 240, peak: 5000 },
    fireSize: { start: 11, peak: 24 },
    fireSizeVariance: { start: 0.65, peak: 1.0 },
    fireEmitAngleVariance: { start: 0.42, peak: Math.PI / 2 },
    fireSpeed: { start: 96, peak: 500 },
    fireSpeedVariance: { start: 0.28, peak: 0.8 },
    fireDeathSpeed: { start: 0.0016, peak: 0.0009 },
    fireTriangleness: { start: 0.00008, peak: 0.0003 },
    windTurbulance: { start: 0.00008, peak: 0.0003 },
    sparkEmitRate: { start: 0.6, peak: 7.2 },
    sparkSize: { start: 6.0, peak: 10.0 },
    sparkSizeVariance: { start: 0.2, peak: 0.5 },
    sparkSpeed: { start: 184.0, peak: 420.0 },
    sparkSpeedVariance: { start: 0.2, peak: 0.8 },
    sparkDeathSpeed: { start: 0.0085, peak: 0.0045 },
  };
  const REEANA_TRANSFORM_HEAT_TIMING = {
    chargeStart: 0.16,
    snap: 3.55 / 5.82,
    explosion: 5.18 / 5.82,
    settle: 5.3 / 5.82,
  };

  const FOG_VERTEX_SHADER = `
    attribute vec2 a_position;
    varying vec2 v_uv;

    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  const AURA_PARTICLE_VERTEX_SHADER = `
    precision mediump float;

    attribute vec2 a_position;
    attribute float a_size;
    attribute vec4 a_color;

    uniform vec2 u_resolution;

    varying vec4 v_color;

    void main() {
      vec2 clip = vec2(
        (a_position.x / max(u_resolution.x, 1.0)) * 2.0 - 1.0,
        1.0 - (a_position.y / max(u_resolution.y, 1.0)) * 2.0
      );
      gl_Position = vec4(clip, 0.0, 1.0);
      gl_PointSize = a_size;
      v_color = a_color;
    }
  `;

  const AURA_PARTICLE_FRAGMENT_SHADER = `
    precision mediump float;

    uniform sampler2D u_texture;
    varying vec4 v_color;

    void main() {
      vec4 texColor = texture2D(u_texture, gl_PointCoord);
      float alpha = texColor.a * v_color.a;
      gl_FragColor = vec4(v_color.rgb, alpha);
    }
  `;

  const FOG_FRAGMENT_SHADER = `
    precision mediump float;

    varying vec2 v_uv;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_floorTop;
    uniform float u_floorBottom;
    uniform float u_marginLeft;
    uniform float u_pixelsPerUnit;
    uniform float u_cameraX;
    uniform float u_laneMin;
    uniform float u_laneMax;
    uniform vec2 u_shakeOffset;
    uniform float u_actorCount;
    uniform vec4 u_actorData[${FOG_MAX_ACTORS}];
    uniform float u_disturbanceCount;
    uniform vec4 u_disturbanceData[${FOG_MAX_DISTURBANCES}];
    uniform float u_lightningActive;
    uniform float u_lightningAlpha;
    uniform float u_lightningAfterimage;
    uniform float u_lightningCharge;
    uniform float u_lightningIntensity;
    uniform vec2 u_lightningCenter;
    uniform vec2 u_stormFocus;
    uniform float u_lightningSegmentCount;
    uniform vec4 u_lightningSegments[${GL_LIGHTNING_MAX_SEGMENTS}];
    uniform float u_reeanaAuraActive;
    uniform float u_reeanaAuraIntensity;
    uniform float u_reeanaAuraPulse;
    uniform float u_reeanaAuraProgress;
    uniform float u_reeanaAuraDarkEnergy;
    uniform vec2 u_reeanaAuraOrigin;
    uniform vec2 u_reeanaAuraShell;
    uniform vec4 u_reeanaFireMetricsA;
    uniform vec4 u_reeanaFireMetricsB;
    uniform vec4 u_reeanaSparkMetricsA;
    uniform vec4 u_reeanaSparkMetricsB;
    uniform sampler2D u_reeanaParticleTexture;
    uniform sampler2D u_reeanaHeartTexture;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;
      for (int i = 0; i < 4; i++) {
        value += noise(p) * amplitude;
        p = p * 2.03 + vec2(12.4, -7.1);
        amplitude *= 0.5;
      }
      return value;
    }

    float segmentDistance(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a;
      vec2 ba = b - a;
      float denom = max(dot(ba, ba), 0.0001);
      float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
      return length(pa - ba * h);
    }

    float heartMask(vec2 p) {
      vec2 q = vec2(p.x * 1.08, -p.y + 0.18) * 1.42;
      float x2 = q.x * q.x;
      float y2 = q.y * q.y;
      float h = pow(x2 + y2 - 1.0, 3.0) - x2 * q.y * y2;
      return smoothstep(0.12, -0.12, h);
    }

    void main() {
      vec2 frag = vec2(
        gl_FragCoord.x - u_shakeOffset.x,
        u_resolution.y - gl_FragCoord.y - u_shakeOffset.y
      );
      vec3 accumPremul = vec3(0.0);
      float accumAlpha = 0.0;

      float bandIn = smoothstep(u_floorTop - 18.0, u_floorTop + 54.0, frag.y);
      float bandOut = 1.0 - smoothstep(u_floorBottom - 28.0, u_floorBottom + 18.0, frag.y);
      float band = clamp(bandIn * bandOut, 0.0, 1.0);

      if (band > 0.001) {
        float depthRatio = clamp(
          (frag.y - u_floorTop) / max(1.0, u_floorBottom - u_floorTop),
          0.0,
          1.0
        );
        vec2 world = vec2(
          (frag.x - u_marginLeft) / max(1.0, u_pixelsPerUnit) + u_cameraX,
          mix(u_laneMin, u_laneMax, depthRatio)
        );

        vec2 screenUv = frag / max(u_resolution, vec2(1.0));
        vec2 flowOffset = vec2(0.0);
        float actorVoid = 0.0;
        float actorWake = 0.0;
        float actorLift = 0.0;
        for (int i = 0; i < ${FOG_MAX_ACTORS}; i++) {
          if (float(i) >= u_actorCount) {
            break;
          }
          vec4 actor = u_actorData[i];
          vec2 rel = world - actor.xy;
          vec2 vel = actor.zw;
          float speed = clamp(length(vel) * 3.8, 0.0, 1.6);
          vec2 dir = normalize(vel + vec2(0.0001, 0.0));
          vec2 influenceField = rel * vec2(1.1, 3.05);
          float influence = exp(-dot(influenceField, influenceField));
          vec2 wakeRel = rel + dir * (0.42 + speed * 0.34);
          float wake = exp(-dot(
            wakeRel * vec2(0.84, 2.05),
            wakeRel * vec2(0.84, 2.05)
          ));
          float crossWake = exp(-dot(
            rel * vec2(1.6, 3.6),
            rel * vec2(1.6, 3.6)
          ));
          flowOffset += dir * influence * (0.16 + speed * 0.42);
          flowOffset += vec2(-dir.y, dir.x) * (wake * 0.22 + influence * 0.08) *
            sin(u_time * 4.0 + float(i) * 1.37);
          actorVoid += influence * (0.19 + speed * 0.28);
          actorWake += wake * (0.18 + speed * 0.34) + crossWake * 0.06;
          actorLift += influence * 0.04;
        }

        float disturbanceVoid = 0.0;
        float disturbanceEdge = 0.0;
        for (int i = 0; i < ${FOG_MAX_DISTURBANCES}; i++) {
          if (float(i) >= u_disturbanceCount) {
            break;
          }
          vec4 disturbance = u_disturbanceData[i];
          vec2 rel = world - disturbance.xy;
          float radius = max(0.14, disturbance.z);
          float intensity = disturbance.w;
          vec2 local = rel / vec2(radius * 1.1, radius * 2.55);
          float influence = exp(-dot(local, local));
          float edge = exp(-pow(length(local) - 0.82, 2.0) * 8.0);
          flowOffset += normalize(vec2(rel.y, -rel.x) + vec2(0.0001, 0.0001)) *
            edge *
            intensity *
            0.16;
          flowOffset -= normalize(rel + vec2(0.0001, 0.0)) * influence * intensity * 0.12;
          disturbanceVoid += influence * intensity * 0.84;
          disturbanceEdge += edge * intensity * 0.46;
        }

        vec2 slowSample = vec2(world.x * 0.34, world.y * 0.72);
        float slowField = fbm(
          slowSample * vec2(1.0, 1.12) +
          flowOffset * 2.4 +
          vec2(u_time * 0.05, -u_time * 0.025)
        );
        float swirlField = fbm(
          slowSample * vec2(2.2, 1.5) -
          vec2(u_time * 0.14, -u_time * 0.1) +
          flowOffset * 3.4
        );
        float gustField = fbm(
          slowSample * vec2(3.8, 2.4) +
          vec2(-u_time * 0.21, u_time * 0.13) +
          flowOffset * 1.7
        );
        float microField = noise(
          slowSample * vec2(7.2, 5.8) +
          vec2(u_time * 0.7, -u_time * 0.42) +
          flowOffset * 1.15
        );
        float density =
          slowField * 0.48 +
          swirlField * 0.38 +
          gustField * 0.3 +
          microField * 0.12 +
          actorWake * 0.44 +
          disturbanceEdge * 0.52;
        float veil = smoothstep(0.24, 0.92, density);
        float depthFade =
          smoothstep(0.01, 0.46, depthRatio) *
          (1.0 - smoothstep(0.84, 1.0, depthRatio));
        float lowBank = 1.0 - smoothstep(0.42, 0.82, depthRatio);
        float ripple =
          0.88 +
          sin(
            world.x * 0.82 +
            u_time * 0.58 +
            slowField * 3.4 +
            gustField * 2.2
          ) *
            0.12;
        float carve = clamp(actorVoid * 0.8 + disturbanceVoid * 0.92, 0.0, 0.86);
        float fogAlpha =
          band *
          depthFade *
          (
            0.16 +
            lowBank * 0.11 +
            veil * 0.34 +
            actorWake * 0.12 +
            disturbanceEdge * 0.16 +
            actorLift * 0.08
          );
        fogAlpha *= 1.0 - carve;
        fogAlpha *= 0.92 + (1.0 - abs(screenUv.x * 2.0 - 1.0)) * 0.08;
        fogAlpha *= 1.02 + gustField * 0.08 + microField * 0.05;
        fogAlpha = clamp(fogAlpha * ripple, 0.0, 0.54);

        vec3 baseColor = mix(
          vec3(0.08, 0.12, 0.11),
          vec3(0.28, 0.34, 0.32),
          clamp(veil * 0.72 + gustField * 0.22, 0.0, 1.0)
        );
        float highlight = smoothstep(0.56, 0.98, swirlField * 0.72 + gustField * 0.38);
        vec3 edgeColor = mix(
          vec3(0.32, 0.38, 0.35),
          vec3(0.68, 0.76, 0.72),
          clamp(disturbanceEdge * 0.65 + actorWake * 0.55 + highlight * 0.35, 0.0, 1.0)
        );
        vec3 fogColor = mix(
          baseColor,
          edgeColor,
          clamp(highlight * 0.24 + actorWake * 0.32 + disturbanceEdge * 0.38, 0.0, 1.0)
        );
        fogColor = mix(
          fogColor,
          vec3(0.74, 0.84, 0.88),
          clamp(disturbanceEdge * 0.14 + actorWake * 0.1, 0.0, 0.22)
        );

        if (u_reeanaAuraActive > 0.001) {
          vec2 auraShell = max(u_reeanaAuraShell, vec2(1.0));
          float progress = clamp(u_reeanaAuraProgress, 0.0, 1.0);
          vec2 floorRel = vec2(
            (frag.x - u_reeanaAuraOrigin.x) / max(1.0, auraShell.x * 0.92),
            (frag.y - (u_reeanaAuraOrigin.y + auraShell.y * 0.82)) /
              max(1.0, auraShell.y * 0.36)
          );
          float auraNoise = fbm(
            floorRel * vec2(3.6, 2.2) + vec2(u_time * 0.42, -u_time * 0.16)
          );
          float floorPulse = smoothstep(
            1.06,
            0.16,
            length(floorRel) + auraNoise * 0.1
          );
          float floorGlow = smoothstep(
            1.24,
            0.22,
            length(
              vec2(
                floorRel.x * 0.84,
                floorRel.y * 1.18 + 0.1
              )
            ) +
              auraNoise * 0.08
          );
          fogAlpha = clamp(
            fogAlpha +
              (floorPulse * (0.02 + progress * 0.07) +
                floorGlow * (0.01 + progress * 0.03)) *
                u_reeanaAuraIntensity *
                (0.82 + u_reeanaAuraPulse * 0.18),
            0.0,
            0.64
          );
          vec3 auraFloorDark = mix(
            vec3(0.48, 0.08, 0.38),
            vec3(0.05, 0.0, 0.16),
            clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
          );
          vec3 auraFloorHot = mix(
            vec3(0.96, 0.32, 0.78),
            vec3(0.46, 0.02, 1.0),
            clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
          );
          fogColor = mix(
            fogColor,
            auraFloorDark,
            clamp(floorGlow * (0.08 + progress * 0.1), 0.0, 0.22)
          );
          fogColor = mix(
            fogColor,
            auraFloorHot,
            clamp(floorPulse * (0.12 + progress * 0.14), 0.0, 0.32)
          );
        }

        accumPremul += fogColor * fogAlpha * (1.0 - accumAlpha);
        accumAlpha += fogAlpha * (1.0 - accumAlpha);
      }

      float lightningHalo = 0.0;
      float lightningGlow = 0.0;
      float lightningCore = 0.0;
      if (u_lightningActive > 0.5 || u_lightningAfterimage > 0.001) {
        for (int i = 0; i < ${GL_LIGHTNING_MAX_SEGMENTS}; i++) {
          if (float(i) >= u_lightningSegmentCount) {
            break;
          }
          vec4 seg = u_lightningSegments[i];
          float d = segmentDistance(frag, seg.xy, seg.zw);
          float flicker = 0.82 + 0.18 * sin(u_time * 64.0 + float(i) * 1.71);
          lightningHalo +=
            smoothstep(108.0 + u_lightningIntensity * 16.0, 0.0, d) * 0.055 * flicker;
          lightningGlow +=
            smoothstep(46.0 + u_lightningIntensity * 11.0, 0.0, d) * 0.1 * flicker;
          lightningCore = max(
            lightningCore,
            smoothstep(6.0 + u_lightningIntensity * 1.2, 0.0, d) * flicker
          );
        }
        lightningHalo = clamp(lightningHalo, 0.0, 1.0);
        lightningGlow = clamp(lightningGlow, 0.0, 1.0);
      }

      vec2 screenUv = frag / max(u_resolution, vec2(1.0));
      if (u_reeanaAuraActive > 0.001) {
        vec2 auraShell = max(u_reeanaAuraShell, vec2(1.0));
        vec2 auraRel = (frag - u_reeanaAuraOrigin) / auraShell;
        float progress = clamp(u_reeanaAuraProgress, 0.0, 1.0);
        float sizeBase = u_reeanaFireMetricsA.y;
        float sizeVariance = u_reeanaFireMetricsA.z;
        float angleVariance = u_reeanaFireMetricsA.w;
        float speedBase = u_reeanaFireMetricsB.x;
        float speedVariance = u_reeanaFireMetricsB.y;
        float deathSpeed = u_reeanaFireMetricsB.z;
        float windTurbulence = u_reeanaFireMetricsB.w * 2400.0;
        float sparkSize = u_reeanaSparkMetricsA.y;
        float sparkSizeVariance = u_reeanaSparkMetricsA.z;
        float sparkSpeed = u_reeanaSparkMetricsA.w;
        float sparkSpeedVariance = u_reeanaSparkMetricsB.x;
        float sparkDeathSpeed = u_reeanaSparkMetricsB.y;
        float triangleness = clamp(u_reeanaSparkMetricsB.z / 0.0003, 0.0, 1.0);
        float rise = clamp(
          (u_reeanaAuraOrigin.y - frag.y + auraShell.y * 0.46) /
            max(1.0, auraShell.y * 1.26),
          0.0,
          1.0
        );
        float centerReveal = mix(
          0.34,
          1.0,
          smoothstep(
            0.12,
            0.48,
            length(vec2(auraRel.x * 1.26, (auraRel.y + 0.03) * 0.94))
          )
        );
        float shellNoise = fbm(
          auraRel * vec2(5.6, 4.2) + vec2(u_time * 0.72, -u_time * 0.56)
        );
        float taper = mix(
          0.96,
          0.2 + triangleness * 0.22,
          rise
        );
        float windOffset =
          sin(
            (frag.x * 0.012 + frag.y * 0.004) +
              u_time * (1.1 + progress * 2.3)
          ) * (0.02 + windTurbulence);
        float plume = smoothstep(
          1.08,
          0.18,
          length(
            vec2(
              (auraRel.x + windOffset) / max(0.18, taper),
              auraRel.y + 0.2 - rise * (0.54 + triangleness * 0.28)
            )
          ) +
            shellNoise * 0.14 -
            rise * 0.18
        );
        float plumeAlpha = plume *
          (0.004 + progress * 0.012) *
          centerReveal *
          u_reeanaAuraIntensity *
          (0.82 + u_reeanaAuraPulse * 0.16);
        vec3 plumeColor = mix(
          mix(
            vec3(0.46, 0.08, 0.56),
            vec3(0.025, 0.0, 0.12),
            clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
          ),
          mix(
            vec3(0.98, 0.28, 0.82),
            vec3(0.48, 0.03, 1.0),
            clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
          ),
          clamp(rise * 0.5 + shellNoise * 0.16 + progress * 0.14, 0.0, 1.0)
        );
        accumPremul += plumeColor * plumeAlpha * (1.0 - accumAlpha);
        accumAlpha += plumeAlpha * (1.0 - accumAlpha);

        float particleAlphaAccum = 0.0;
        vec3 particleColorAccum = vec3(0.0);
        float particleBudget = mix(
          10.0,
          42.0,
          clamp(u_reeanaFireMetricsA.x / 5000.0, 0.0, 1.0)
        );
        for (int i = 0; i < 48; i++) {
          float fi = float(i);
          if (fi > particleBudget) {
            continue;
          }
          float seed = hash(vec2(fi * 13.17, 7.31 + fi));
          float laneSeed = hash(vec2(fi * 5.1, 22.4));
          float phaseSpeed =
            0.22 +
            speedBase / 320.0 +
            seed * speedVariance * 0.46 +
            windTurbulence * 12.0;
          float risePhase =
            fract(1.0 - u_time * phaseSpeed - fi * (0.034 + progress * 0.004));
          float size = sizeBase * (0.72 + seed * (0.48 + sizeVariance * 0.4));
          float life = clamp(
            1.0 - risePhase * mix(0.42, 1.0, clamp(deathSpeed * 40.0, 0.0, 1.0)),
            0.0,
            1.0
          );
          float sideBias = seed < 0.5 ? -1.0 : 1.0;
          float lateral =
            sideBias *
            mix(0.08, 0.46, laneSeed) *
            mix(0.14, 0.54 + angleVariance * 0.38, progress) *
            (0.24 + risePhase * 0.76);
          float sway =
            sin(u_time * (1.24 + seed * 1.8) + fi * 1.34) *
            (0.02 + progress * 0.07 + windTurbulence);
          vec2 sparkPos = u_reeanaAuraOrigin +
            vec2(
              (lateral + sway) * auraShell.x,
              auraShell.y *
                (0.44 - risePhase * mix(0.24, 1.56, clamp(speedBase / 220.0, 0.0, 1.0)))
            );
          vec2 local = (frag - sparkPos) / max(4.0, size * 1.36);
          vec2 texUv = local * 0.5 + 0.5;
          float texMask = 0.0;
          if (
            texUv.x >= 0.0 &&
            texUv.x <= 1.0 &&
            texUv.y >= 0.0 &&
            texUv.y <= 1.0
          ) {
            texMask = texture2D(u_reeanaParticleTexture, texUv).a;
          }
          float softGlow = smoothstep(
            1.38 + sizeVariance * 0.48,
            0.0,
            length(local)
          );
          float particleAlpha =
            (texMask * 0.32 + softGlow * 0.12) *
            life *
            (0.34 + centerReveal * 0.66) *
            u_reeanaAuraIntensity *
            (0.08 + u_reeanaAuraPulse * 0.04);
          vec3 particleColor = mix(
            mix(
              vec3(0.12, 0.14, 0.92),
              vec3(0.02, 0.0, 0.22),
              clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
            ),
            mix(
              vec3(1.0, 0.18, 0.82),
              vec3(0.66, 0.04, 1.0),
              clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
            ),
            clamp((1.0 - risePhase) * 0.84 + progress * 0.28, 0.0, 1.0)
          );
          particleColor = mix(
            particleColor,
            vec3(1.0, 0.74, 0.92),
            texMask * 0.28 + softGlow * 0.16
          );
          particleColorAccum += particleColor * particleAlpha;
          particleAlphaAccum += particleAlpha;
        }
        particleAlphaAccum = clamp(particleAlphaAccum, 0.0, 0.54);
        accumPremul += particleColorAccum * (1.0 - accumAlpha);
        accumAlpha += particleAlphaAccum * (1.0 - accumAlpha);

        float sparkAlphaAccum = 0.0;
        vec3 sparkColorAccum = vec3(0.0);
        float sparkBudget = mix(
          0.0,
          16.0,
          clamp(u_reeanaSparkMetricsA.x / 10.0, 0.0, 1.0)
        );
        for (int i = 0; i < 18; i++) {
          float fi = float(i);
          if (fi > sparkBudget) {
            continue;
          }
          float seed = hash(vec2(90.2 + fi * 2.7, 11.6 + fi * 0.8));
          float risePhase =
            fract(
              1.0 -
                u_time *
                  (0.36 + sparkSpeed / 520.0 + seed * sparkSpeedVariance * 0.4) -
                fi * 0.07
            );
          float life = clamp(
            1.0 -
              risePhase * mix(0.46, 1.0, clamp(sparkDeathSpeed * 60.0, 0.0, 1.0)),
            0.0,
            1.0
          );
          float sweep =
            mix(-0.34, 0.34, seed) *
            (0.2 + risePhase * 0.88 + angleVariance * 0.24);
          vec2 sparkPos = u_reeanaAuraOrigin +
            vec2(
              (sweep + sin(fi * 1.7 + u_time * 3.4) * 0.04) * auraShell.x,
              auraShell.y *
                (0.48 - risePhase * mix(0.4, 1.82, clamp(sparkSpeed / 460.0, 0.0, 1.0)))
            );
          float sparkRadius =
            sparkSize *
            (0.58 + seed * sparkSizeVariance * 1.4);
          float sparkGlow = smoothstep(
            sparkRadius * 2.8,
            0.0,
            distance(frag, sparkPos)
          );
          vec2 heartLocal = (frag - sparkPos) / max(3.0, sparkRadius * 1.2);
          vec2 heartUv = heartLocal * 0.5 + 0.5;
          float heartTex = 0.0;
          if (
            heartUv.x >= 0.0 &&
            heartUv.x <= 1.0 &&
            heartUv.y >= 0.0 &&
            heartUv.y <= 1.0
          ) {
            heartTex = max(
              heartMask(heartLocal),
              texture2D(u_reeanaHeartTexture, heartUv).a
            );
          }
          float sparkAlpha =
            (sparkGlow * 0.5 + heartTex * 0.26) *
            life *
            centerReveal *
            (0.004 + progress * 0.012) *
            u_reeanaAuraIntensity;
          vec3 sparkColor = mix(
            mix(
              vec3(1.0, 0.34, 0.82),
              vec3(0.18, 0.0, 0.62),
              clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
            ),
            mix(
              vec3(1.0, 0.84, 0.94),
              vec3(0.88, 0.48, 1.0),
              clamp(u_reeanaAuraDarkEnergy, 0.0, 1.0)
            ),
            seed * 0.44 + risePhase * 0.24
          );
          sparkColorAccum += sparkColor * sparkAlpha;
          sparkAlphaAccum += sparkAlpha;
        }
        sparkAlphaAccum = clamp(sparkAlphaAccum, 0.0, 0.24);
        accumPremul += sparkColorAccum * (1.0 - accumAlpha);
        accumAlpha += sparkAlphaAccum * (1.0 - accumAlpha);
      }

      if (u_lightningCharge > 0.001) {
        vec2 stormRel = (frag - u_stormFocus) / vec2(240.0, 132.0);
        float stormRadius = length(stormRel);
        float stormCloud =
          fbm(stormRel * vec2(2.3, 1.8) + vec2(u_time * 0.22, -u_time * 0.17));
        float stormSwirl =
          fbm(stormRel * vec2(4.6, 3.2) - vec2(u_time * 0.34, u_time * 0.28));
        float boil = smoothstep(
          1.12,
          0.18,
          stormRadius + stormCloud * 0.26 - stormSwirl * 0.18
        );
        float skyMask =
          1.0 - smoothstep(u_floorTop - 18.0, u_floorTop + 14.0, frag.y);
        float funnel = smoothstep(
          118.0,
          0.0,
          abs(frag.x - mix(u_stormFocus.x, u_lightningCenter.x, 0.78))
        ) *
          smoothstep(u_stormFocus.y - 8.0, u_stormFocus.y + 170.0, frag.y) *
          (1.0 - smoothstep(u_stormFocus.y + 230.0, u_floorTop + 8.0, frag.y));
        float chargeDark = clamp(
          (skyMask * 0.04 + boil * 0.16 + funnel * 0.12) * u_lightningCharge,
          0.0,
          0.36
        );
        vec3 chargeDarkColor = mix(
          vec3(0.01, 0.02, 0.05),
          vec3(0.03, 0.06, 0.14),
          clamp(stormCloud * 0.7 + boil * 0.4, 0.0, 1.0)
        );
        accumPremul += chargeDarkColor * chargeDark * (1.0 - accumAlpha);
        accumAlpha += chargeDark * (1.0 - accumAlpha);

        float stormRim = smoothstep(0.88, 0.22, stormRadius) *
          (0.5 + sin(stormCloud * 8.0 + u_time * 6.0) * 0.5);
        float chargeGlow = clamp(
          (stormRim * 0.18 + funnel * 0.1) * u_lightningCharge,
          0.0,
          0.28
        );
        vec3 chargeColor = mix(
          vec3(0.18, 0.34, 0.76),
          vec3(0.72, 0.88, 1.0),
          clamp(stormSwirl * 0.65 + funnel * 0.3, 0.0, 1.0)
        );
        accumPremul += chargeColor * chargeGlow * (1.0 - accumAlpha);
        accumAlpha += chargeGlow * (1.0 - accumAlpha);
      }

      if (u_lightningActive > 0.5) {
        float centerDist = distance(frag, u_lightningCenter);
        float impactFlash = smoothstep(
          300.0 + u_lightningIntensity * 54.0,
          0.0,
          centerDist
        ) * u_lightningAlpha;
        float edge = 1.0 - clamp(
          min(
            min(screenUv.x, 1.0 - screenUv.x),
            min(screenUv.y, 1.0 - screenUv.y)
          ) * 2.4,
          0.0,
          1.0
        );
        float stormNoise = fbm(
          screenUv * vec2(7.6, 5.3) + vec2(u_time * 0.26, -u_time * 0.18)
        );
        float branchMask = clamp(
          lightningGlow * 0.44 + lightningCore * 1.12 + lightningHalo * 0.18,
          0.0,
          1.0
        );

        float shadowAlpha = clamp(
          (0.44 + u_lightningIntensity * 0.12 + edge * 0.18 + stormNoise * 0.1) *
            u_lightningAlpha *
            (1.0 - branchMask * 0.66),
          0.0,
          0.92
        );
        vec3 shadowColor = mix(
          vec3(0.0, 0.01, 0.03),
          vec3(0.02, 0.04, 0.08),
          clamp(stormNoise * 0.55 + edge * 0.25, 0.0, 1.0)
        );
        accumPremul += shadowColor * shadowAlpha * (1.0 - accumAlpha);
        accumAlpha += shadowAlpha * (1.0 - accumAlpha);

        float veinAlpha = clamp(
          lightningHalo * 0.14 + lightningGlow * 0.16,
          0.0,
          0.32
        ) * u_lightningAlpha;
        vec3 veinColor = mix(
          vec3(0.12, 0.24, 0.56),
          vec3(0.36, 0.62, 0.96),
          clamp(lightningGlow * 0.72 + stormNoise * 0.22, 0.0, 1.0)
        );
        accumPremul += veinColor * veinAlpha * (1.0 - accumAlpha);
        accumAlpha += veinAlpha * (1.0 - accumAlpha);

        float flashAlpha = clamp(
          lightningGlow * 0.48 +
            lightningCore * 0.92 +
            lightningHalo * 0.08 +
            impactFlash * 0.34,
          0.0,
          0.98
        );
        vec3 flashColor = mix(
          vec3(0.46, 0.72, 0.995),
          vec3(0.995, 0.998, 1.0),
          clamp(
            lightningCore * 0.94 + impactFlash * 0.66 + lightningHalo * 0.26,
            0.0,
            1.0
          )
        );
        accumPremul += flashColor * flashAlpha * (1.0 - accumAlpha);
        accumAlpha += flashAlpha * (1.0 - accumAlpha);
      }

      if (u_lightningAfterimage > 0.001) {
        float edge = 1.0 - clamp(
          min(
            min(screenUv.x, 1.0 - screenUv.x),
            min(screenUv.y, 1.0 - screenUv.y)
          ) * 2.4,
          0.0,
          1.0
        );
        float shadowEcho = clamp(
          (0.09 + edge * 0.08 + lightningHalo * 0.12) * u_lightningAfterimage,
          0.0,
          0.34
        );
        accumPremul += vec3(0.01, 0.02, 0.06) * shadowEcho * (1.0 - accumAlpha);
        accumAlpha += shadowEcho * (1.0 - accumAlpha);

        float ghostAlpha = clamp(
          (lightningGlow * 0.14 + lightningHalo * 0.08) * u_lightningAfterimage,
          0.0,
          0.18
        );
        vec3 ghostColor = mix(
          vec3(0.12, 0.2, 0.42),
          vec3(0.44, 0.68, 0.96),
          clamp(lightningGlow * 0.62 + lightningCore * 0.18, 0.0, 1.0)
        );
        accumPremul += ghostColor * ghostAlpha * (1.0 - accumAlpha);
        accumAlpha += ghostAlpha * (1.0 - accumAlpha);
      }

      vec3 finalColor =
        accumAlpha > 0.0001 ? accumPremul / accumAlpha : vec3(0.0);
      gl_FragColor = vec4(finalColor, accumAlpha);
    }
  `;

  const FILES = {
    mageIdle: "./assets/game/mage/64X128_Idle_Free.png",
    mageWalk: "./assets/game/mage/64X128_Walking_Free.png",
    mageRun: "./assets/game/mage/64X128_Runing_Free.png",
    mageCreditsDanceRhythm:
      "./assets/game/mage/mage-credits-dance-rhythm.png",
    mageCreditsDanceCelebrate:
      "./assets/game/mage/mage-credits-dance-celebrate.png",
    mageCreditsDanceHop:
      "./assets/game/mage/mage-credits-dance-hop.png",
    mageSkyfallCutIn: "./assets/game/cutins/mage-skyfall-cutin.png",
    reeanaGradientParticle: "./assets/game/vfx/reeana-gradient-particle.png",
    reeanaThickGradientParticle:
      "./assets/game/vfx/reeana-thick-gradient-particle.png",
    reeanaFlameParticle: "./assets/game/vfx/reeana-flame-particle.png",
    reeanaHeartParticle: "./assets/game/vfx/reeana-heart-particle.png",
    mageDialogueClosed: "./assets/game/cutins/mage-dialogue-closed.png",
    mageDialogueOpen: "./assets/game/cutins/mage-dialogue-open.png",
    mageDialogueReaction: "./assets/game/cutins/mage-dialogue-reaction.png",
    mageDialogueTransformedReaction:
      "./assets/game/cutins/mage-dialogue-transformed-reaction.png",
    reeanaDialogueClosed:
      "./assets/game/boss-demoness/reeana-dialogue-closed.png",
    reeanaDialogueOpen:
      "./assets/game/boss-demoness/reeana-dialogue-open.png",
    reeanaTrueformDialogueClosed:
      "./assets/game/boss-demoness/reeana-trueform-dialogue-closed.png",
    reeanaTrueformDialogueOpen:
      "./assets/game/boss-demoness/reeana-trueform-dialogue-grin.png",
    reeanaDialogueScream:
      "./assets/game/boss-demoness/reeana-dialogue-scream.png",
    reeanaTrueformLoop:
      "./assets/game/boss-demoness/reeana-trueform-loop.png",
    reeanaTransformRise:
      "./assets/game/boss-demoness/reeana-transform-rise.png",
    reeanaIdle: "./assets/game/boss-demoness/reeana-idle.png",
    reeanaEntrance: "./assets/game/boss-demoness/reeana-entrance.png",
    reeanaMove: "./assets/game/boss-demoness/reeana-move.png",
    reeanaAttack: "./assets/game/boss-demoness/reeana-attack.png",
    reeanaCharge: "./assets/game/boss-demoness/reeana-charge.png",
    reeanaStageOneCharge:
      "./assets/game/boss-demoness/reeana-stage1-charge.png",
    reeanaStageOneIdle:
      "./assets/game/boss-demoness/reeana-stage1-idle.png",
    reeanaSpecial: "./assets/game/boss-demoness/reeana-special.png",
    reeanaStageOneSpecial:
      "./assets/game/boss-demoness/reeana-stage1-special.png",
    reeanaHurt: "./assets/game/boss-demoness/reeana-hurt.png",
    reeanaStageOneHurt:
      "./assets/game/boss-demoness/reeana-stage1-hurt.png",
    reeanaFell: "./assets/game/boss-demoness/reeana-fell.png",
    reeanaStageOneFell:
      "./assets/game/boss-demoness/reeana-stage1-fell.png",
    reeanaDeath: "./assets/game/boss-demoness/reeana-death.png",
    reeanaFlashStep: "./assets/game/boss-demoness/reeana-flash-step.png",
    reeanaCutIn: "./assets/game/boss-demoness/reeana-zu-cutin.png",
    reeanaStageOneCutIn:
      "./assets/game/boss-demoness/reeana-stage1-cutin.png",
    reeanaSummonCutIn:
      "./assets/game/boss-demoness/reeana-summon-cutin.png",
    reeanaStageOneDanceStand:
      "./assets/game/boss-demoness/reeana-stage1-dance-stand.png",
    reeanaStageOneDancePlayful:
      "./assets/game/boss-demoness/reeana-stage1-dance-playful.png",
    reeanaStageOneDanceDrop:
      "./assets/game/boss-demoness/reeana-stage1-dance-drop.png",
    reeanaStageOneDanceRhythm:
      "./assets/game/boss-demoness/reeana-stage1-dance-rhythm.png",
    reeanaStageTwoTease:
      "./assets/game/boss-demoness/reeana-stage2-tease.png",
    reeanaStageTwoFinalLoop:
      "./assets/game/boss-demoness/reeana-stage2-final-loop.png",
    reeanaStageTwoEscapeLoop:
      "./assets/game/boss-demoness/reeana-stage2-escape-loop.png",
    soldierIdle: "./assets/game/soldier/Soldier-Idle.png",
    soldierWalk: "./assets/game/soldier/Soldier-Walk.png",
    soldierAttack01: "./assets/game/soldier/Soldier-Attack01.png",
    soldierAttack02: "./assets/game/soldier/Soldier-Attack02.png",
    soldierAttack03: "./assets/game/soldier/Soldier-Attack03.png",
    soldierHurt: "./assets/game/soldier/Soldier-Hurt.png",
    soldierDeath: "./assets/game/soldier/Soldier-Death.png",
    soldierShadow: "./assets/game/soldier/Soldier-Shadow.png",
    soldierShadowAttack2: "./assets/game/soldier/Soldier-Shadow_attack2.png",
    soldierShadowDeath: "./assets/game/soldier/Soldier-Shadow_death.png",
    soldierAttack01Effect: "./assets/game/soldier/Soldier-Attack01_Effect.png",
    soldierAttack02Effect: "./assets/game/soldier/Soldier-Attack02_Effect.png",
    soldierAttack03Effect: "./assets/game/soldier/Soldier-Attack03_Effect.png",
    orcIdle: "./assets/game/orc/Orc-Idle.png",
    orcWalk: "./assets/game/orc/Orc-Walk.png",
    orcAttack01: "./assets/game/orc/Orc-Attack01.png",
    orcAttack02: "./assets/game/orc/Orc-Attack02.png",
    orcHurt: "./assets/game/orc/Orc-Hurt.png",
    orcDeath: "./assets/game/orc/Orc-Death.png",
    orcShadow: "./assets/game/orc/Orc-shadow.png",
    orcShadowAttack2: "./assets/game/orc/Orc-shadow_attack02.png",
    orcShadowDeath: "./assets/game/orc/Orc-shadow_death.png",
    orcAttack02Effect: "./assets/game/orc/Orc-attack02_Effect.png",
    arrow32: "./assets/game/projectiles/Arrow01-32.png",
  };

  const AUDIO_FILES = {
    mage: {
      select: [
        "./assets/audio/mage/meow/001_meow.mp3",
        "./assets/audio/mage/meow/002_meow.mp3",
        "./assets/audio/mage/meow/003_meow.mp3",
        "./assets/audio/mage/meow/004_meow.mp3",
        "./assets/audio/mage/meow/005_meow.mp3",
        "./assets/audio/mage/meow/006_meow.mp3",
        "./assets/audio/mage/meow/007_meow.mp3",
      ],
      start: [
        "./assets/audio/mage/ill-do-my-best/001_ill-do-my-best.mp3",
        "./assets/audio/mage/ill-do-my-best/002_ill-do-my-best.mp3",
        "./assets/audio/mage/ill-do-my-best/003_ill-do-my-best.mp3",
      ],
      basic: [
        "./assets/audio/mage/swing/001_swing.mp3",
        "./assets/audio/mage/swing/002_swing.mp3",
        "./assets/audio/mage/swing/003_swing.mp3",
        "./assets/audio/mage/swing/004_swing.mp3",
        "./assets/audio/mage/swing/005_swing.mp3",
        "./assets/audio/mage/swing/006_swing.mp3",
        "./assets/audio/mage/swing/007_swing.mp3",
      ],
      specialCharge: [
        "./assets/audio/libraries/helton-yan-old-school-shonen/magspel_anime-ability-charge-14.mp3",
      ],
      specialImpact: [
        "./assets/audio/libraries/helton-yan-old-school-shonen/expldsgn_anime-explosion-1.mp3",
      ],
      jump: [
        "./assets/audio/mage/jump/001_jump.mp3",
        "./assets/audio/mage/jump/002_jump.mp3",
        "./assets/audio/mage/jump/003_jump.mp3",
        "./assets/audio/mage/jump/004_jump.mp3",
        "./assets/audio/mage/jump/005_jump.mp3",
        "./assets/audio/mage/jump/006_jump.mp3",
        "./assets/audio/mage/jump/007_jump.mp3",
      ],
      ready: [
        "./assets/audio/mage/power-meter-full/001_power-meter-full.mp3",
        "./assets/audio/mage/power-meter-full/002_power-meter-full.mp3",
        "./assets/audio/mage/power-meter-full/003_power-meter-full.mp3",
      ],
      milestone: [
        "./assets/audio/mage/congratulations/001_congratulations.mp3",
        "./assets/audio/mage/congratulations/002_congratulations.mp3",
        "./assets/audio/mage/congratulations/003_congratulations.mp3",
      ],
      defeat: [
        "./assets/audio/mage/we-lost/001_we-lost.mp3",
        "./assets/audio/mage/we-lost/002_we-lost.mp3",
        "./assets/audio/mage/we-lost/003_we-lost.mp3",
      ],
    },
    reeana: {
      basic: [
        "./assets/audio/reeana/fireball/001_fireball.ogg",
        "./assets/audio/reeana/fireball/002_fireball.ogg",
        "./assets/audio/reeana/fireball/003_fireball.ogg",
      ],
      charge: [
        "./assets/audio/reeana/firespray/001_firespray.ogg",
        "./assets/audio/reeana/firespray/002_firespray.ogg",
      ],
      special: [
        "./assets/audio/reeana/firebuff/001_firebuff.ogg",
        "./assets/audio/reeana/firebuff/002_firebuff.ogg",
      ],
      transformLevel1: [
        "./assets/audio/reeana/transformation/001_level1_transformation.ogg",
      ],
      transformScream: [
        "./assets/audio/reeana/transformation/002_transformation_scream.ogg",
      ],
      transformIdle: [
        "./assets/audio/reeana/transformation/003_power_idle.ogg",
      ],
      transformSnap: [
        "./assets/audio/reeana/transformation/004_power_snap.ogg",
      ],
      transformExplode: [
        "./assets/audio/reeana/transformation/005_transformation_explode.ogg",
      ],
      spoilerLaugh: [
        "./assets/audio/reeana/transformation/006_possessed_laugh.mp3",
      ],
    },
    orc: {
      attack: [
        "./assets/audio/libraries/orc-voice-pack/attack1.mp3",
        "./assets/audio/libraries/orc-voice-pack/attack2.mp3",
        "./assets/audio/libraries/orc-voice-pack/attack3.mp3",
        "./assets/audio/libraries/orc-voice-pack/attack4.mp3",
        "./assets/audio/libraries/orc-voice-pack/lightattack1.mp3",
        "./assets/audio/libraries/orc-voice-pack/lightattack2.mp3",
        "./assets/audio/libraries/orc-voice-pack/lightattack3.mp3",
        "./assets/audio/libraries/orc-voice-pack/heavyattack1.mp3",
        "./assets/audio/libraries/orc-voice-pack/heavyattack2.mp3",
        "./assets/audio/libraries/orc-voice-pack/heavyattack3.mp3",
        "./assets/audio/libraries/orc-voice-pack/heavyattack4.mp3",
      ],
      hit: [
        "./assets/audio/libraries/orc-voice-pack/hit1.mp3",
        "./assets/audio/libraries/orc-voice-pack/hit2.mp3",
        "./assets/audio/libraries/orc-voice-pack/hit3.mp3",
        "./assets/audio/libraries/orc-voice-pack/hit4.mp3",
        "./assets/audio/libraries/orc-voice-pack/hit5.mp3",
        "./assets/audio/libraries/orc-voice-pack/crit1.mp3",
        "./assets/audio/libraries/orc-voice-pack/crit2.mp3",
        "./assets/audio/libraries/orc-voice-pack/crit3.mp3",
      ],
      death: [
        "./assets/audio/libraries/orc-voice-pack/death1.mp3",
        "./assets/audio/libraries/orc-voice-pack/death2.mp3",
        "./assets/audio/libraries/orc-voice-pack/death3.mp3",
        "./assets/audio/libraries/orc-voice-pack/death4.mp3",
        "./assets/audio/libraries/orc-voice-pack/death5.mp3",
      ],
    },
  };

  const MUSIC_TRACKS = {
    forestRoad: {
      src: "./assets/audio/bgm/sketchbook/sketchbook-forest-road-suite.ogg",
      volume: 0.24,
      loop: true,
    },
    dialogueScene: {
      src: "./assets/audio/bgm/cutscene/three-red-hearts-pixel-war-1.ogg",
      volume: 0.32,
      loop: true,
    },
    reeanaStageOne: {
      src: "./assets/audio/bgm/boss/three-red-hearts-box-jump.ogg",
      volume: 0.34,
      loop: true,
    },
    reeanaBaseEncounter: {
      src: "./assets/audio/bgm/boss/three-red-hearts-save-the-city.ogg",
      volume: 0.34,
      loop: true,
    },
    reeanaEndingVictory: {
      src: "./assets/audio/bgm/victory/ludum-dare-38-09.ogg",
      volume: 0.34,
      loop: true,
    },
    defeat: {
      src: "./assets/audio/bgm/defeat/ludum-dare-38-10.ogg",
      volume: 0.36,
      loop: true,
    },
  };

  const REEANA_TRANSFORMATION_AUDIO_CHANNELS = [
    "reeana-transform-bed",
    "reeana-transform-voice",
    "reeana-transform-impact",
    "reeana-transform-power",
    "reeana-spoiler-laugh",
  ];

  const DIALOGUE_TRANSITION_AUDIO_PLANS = {
    reeanaTransformation: [
      {
        id: "level1",
        at: 0.12,
        cue: "transformLevel1",
        channel: "reeana-transform-bed",
        volume: 0.72,
      },
      {
        id: "scream",
        at: 0,
        cue: "transformScream",
        channel: "reeana-transform-voice",
        volume: 0.92,
      },
      {
        id: "snap",
        at: 3.55,
        cue: "transformSnap",
        channel: "reeana-transform-impact",
        volume: 0.98,
        stopChannels: ["reeana-transform-bed"],
      },
      {
        id: "explode",
        at: 5.18,
        cue: "transformExplode",
        channel: "reeana-transform-impact",
        volume: 1,
      },
      {
        id: "powerIdle",
        at: 5.3,
        cue: "transformIdle",
        channel: "reeana-transform-power",
        volume: 0.54,
        loop: true,
      },
    ],
  };

  const REEANA_ENDING_CREDITS_LINES = [
    "You have defeated Reeana..",
    "but she disapeared in a flash.",
    "you have a deep feeling..",
    "this isnt the last time you see her.",
    "",
    "you struggled, but you won this battle.",
    "",
    "Be ready for next time and get stronger!",
    "",
    "Never go full TRUEN!",
    "",
    "Thank you for playing!",
    "",
    "- Credits -",
    "🐚ShellGPT👩‍💻",
    "🧪pixellab.ai✨",
    "",
    "🎮itch.io - Free Game Assets👾",
    "Contributers",
    "TallbeardStudios",
    "TomMusic",
    "xDeviruchi",
    "David KBD",
    "Helton Yan",
    "Leohpaz",
    "johncarroll",
    "YhukiMhuri",
    "coucassi",
    "Cici Fyre",
    "Zerie",
    "angeler1234",
    "",
    "- Agents -",
    "⤷Codex🤖",
    "OpenClaw🦞",
    "Hermes⚕️",
    "",
    "- Special Thanks -",
    "🌌FrozenBinaryStudio🧊",
    "🦑Archina🐙",
    "",
    "All my followers - Thx!",
	"and to my haeters..",
	"🖕F*&5^ Yu 😊",
	"",
	"- Carbon was released its gonna be ok -"
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeInCubic(t) {
    const value = clamp(t, 0, 1);
    return value * value * value;
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  }

  function smoothStepRange(start, end, value) {
    const ratio = clamp((value - start) / Math.max(0.0001, end - start), 0, 1);
    return ratio * ratio * (3 - 2 * ratio);
  }

  function easedPulse(value, center, halfWidth) {
    const ratio = clamp(
      Math.abs(value - center) / Math.max(0.0001, halfWidth),
      0,
      1,
    );
    const falloff = ratio * ratio * (3 - 2 * ratio);
    return 1 - falloff;
  }

  function sample(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function normalize(x, y) {
    const length = Math.hypot(x, y) || 1;
    return { x: x / length, y: y / length };
  }

  function readStoredBoolean(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) {
        return fallback;
      }
      return raw === "1";
    } catch (_error) {
      return fallback;
    }
  }

  function writeStoredBoolean(key, value) {
    try {
      window.localStorage.setItem(key, value ? "1" : "0");
    } catch (_error) {
      // Ignore persistence failures in restricted browser modes.
    }
  }

  function toRgba(color, alpha) {
    if (color.startsWith("#")) {
      const raw = color.slice(1);
      const hex =
        raw.length === 3
          ? raw
              .split("")
              .map((part) => part + part)
              .join("")
          : raw;
      const value = Number.parseInt(hex, 16);
      const r = (value >> 16) & 255;
      const g = (value >> 8) & 255;
      const b = value & 255;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    if (color.startsWith("rgba(")) {
      return color.replace(
        /rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/,
        `rgba($1,$2,$3,${alpha})`,
      );
    }

    if (color.startsWith("rgb(")) {
      return color.replace("rgb(", "rgba(").replace(")", `, ${alpha})`);
    }

    return color;
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Failed to load ${src}`));
      image.src = src;
    });
  }

  function strip(sheet, frameCount, fps, options = {}) {
    const frameWidth = options.frameWidth || 100;
    const frameHeight = options.frameHeight || 100;
    const anchor =
      options.anchor ||
      (frameHeight === 128
        ? { x: frameWidth / 2, y: frameHeight - 8 }
        : { x: frameWidth / 2, y: frameHeight - 10 });

    return {
      sheet,
      frameWidth,
      frameHeight,
      frameCount,
      fps,
      columns: options.columns || null,
      gridSequential: Boolean(options.gridSequential),
      row: options.row ?? 0,
      rows: options.rows || null,
      anchor,
      scale: options.scale || 1,
      flipMode: options.flipMode || "mirror",
      authoredFacing: options.authoredFacing || "right",
      shadowSheet: options.shadowSheet || null,
      shadowFrameCount: options.shadowFrameCount || 0,
      effectSheet: options.effectSheet || null,
      effectFrameCount: options.effectFrameCount || 0,
      projectileSprite: options.projectileSprite || null,
    };
  }

  const SIDE_VIEW_GROUND_ANCHOR = { x: 50, y: 58 };

  function createRailStageState() {
    const endX = RAIL_STAGE_LENGTH + 3.8;
    return {
      mode: "rail",
      section: "advance",
      length: RAIL_STAGE_LENGTH,
      visibleWidth: RAIL_VISIBLE_WIDTH,
      laneMin: RAIL_LANE_MIN,
      laneMax: RAIL_LANE_MAX,
      scrollLeftTrigger: 1.3,
      scrollRightTrigger: RAIL_VISIBLE_WIDTH * RAIL_SCROLL_TRIGGER_RATIO,
      endX,
      pauseMinX: endX - (RAIL_VISIBLE_WIDTH - 1.8),
      cameraX: 0,
      bossPauseCameraX: 0,
      advanceElapsed: 0,
      furthestPlayerX: 2.9,
      lastForwardAdvanceAt: 0,
      hordeTriggered: false,
      hordeEscalated: false,
      hordeSpawnRemaining: 0,
      hordeSpawnTimer: 0,
      spawnTimer: 0.72,
      bossPauseElapsed: 0,
      bossSpawned: false,
      bossDefeated: false,
      bossIntroPlayed: false,
      reeanaPhase: 0,
      bossDefeatSceneActor: null,
      clearNotified: false,
    };
  }

  const CLASS_DEFS = {
    vanguard: {
      key: "vanguard",
      name: "Vanguard Soldier",
      role: "Melee Vanguard",
      roleClass: "melee",
      blurb:
        "Frontline sword soldier using the pack's close-range attack sheets for wide cleaves and a spinning AoE finisher.",
      basicName: "Blade Arc",
      specialName: "Cyclone Cleave",
      basicText:
        "Uses the Soldier Attack01 strip for a short sweeping melee combo.",
      specialText:
        "Uses Soldier Attack02 with the split effect sheet for a close-range circular AoE.",
      tags: ["Soldier melee", "Pack attack strips", "AoE cleave"],
      stats: {
        hp: 150,
        moveSpeed: 3.75,
        basicCooldown: 0.52,
        specialCooldown: 5.7,
        radius: 0.42,
      },
      render: {
        filter: "none",
        shadowWidth: 36,
        shadowHeight: 14,
        shadowAlpha: 0.38,
        effectColor: "#ffd099",
      },
      abilities: {
        basicRange: 1.65,
        basicDamage: 26,
        basicKnockback: 2.8,
        specialRadius: 2.55,
        specialDamage: 46,
        specialKnockback: 4.25,
      },
      animations: {
        idle: strip(FILES.soldierIdle, 6, 7, {
          scale: 1.36,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadow,
          shadowFrameCount: 1,
        }),
        move: strip(FILES.soldierWalk, 8, 11, {
          scale: 1.36,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadow,
          shadowFrameCount: 1,
        }),
        basic: strip(FILES.soldierAttack01, 6, 15, {
          scale: 1.36,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          effectSheet: FILES.soldierAttack01Effect,
          effectFrameCount: 6,
        }),
        special: strip(FILES.soldierAttack02, 6, 13, {
          scale: 1.36,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadowAttack2,
          shadowFrameCount: 6,
          effectSheet: FILES.soldierAttack02Effect,
          effectFrameCount: 6,
        }),
        hurt: strip(FILES.soldierHurt, 4, 12, {
          scale: 1.36,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadow,
          shadowFrameCount: 1,
        }),
        death: strip(FILES.soldierDeath, 4, 8, {
          scale: 1.36,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadowDeath,
          shadowFrameCount: 4,
        }),
      },
    },
    ranger: {
      key: "ranger",
      name: "Ranger Soldier",
      role: "Ranged Volleycaster",
      roleClass: "ranged",
      blurb:
        "Uses the Soldier bow strip as a billboarded ranger, keeping the dungeon layout but shifting combat into projectile volleys.",
      basicName: "Arrow Shot",
      specialName: "Storm Volley",
      basicText:
        "Uses Soldier Attack03 with the arrow projectile for a directed ranged attack.",
      specialText:
        "Uses the same attack strip and split effect while dropping a delayed AoE arrow rain.",
      tags: ["Soldier bow strip", "Arrow projectile", "AoE volley"],
      stats: {
        hp: 108,
        moveSpeed: 4.15,
        basicCooldown: 0.34,
        specialCooldown: 6.3,
        radius: 0.4,
      },
      render: {
        filter: "hue-rotate(16deg) saturate(1.08) brightness(1.04)",
        shadowWidth: 34,
        shadowHeight: 13,
        shadowAlpha: 0.34,
        effectColor: "#8fe4ff",
      },
      abilities: {
        basicDamage: 20,
        specialDamage: 31,
        specialRadius: 1.08,
        projectileSpeed: 7.8,
      },
      animations: {
        idle: strip(FILES.soldierIdle, 6, 7, {
          scale: 1.3,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadow,
          shadowFrameCount: 1,
        }),
        move: strip(FILES.soldierWalk, 8, 12, {
          scale: 1.3,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadow,
          shadowFrameCount: 1,
        }),
        basic: strip(FILES.soldierAttack03, 9, 17, {
          scale: 1.3,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          effectSheet: FILES.soldierAttack03Effect,
          effectFrameCount: 9,
          projectileSprite: FILES.arrow32,
        }),
        special: strip(FILES.soldierAttack03, 9, 14, {
          scale: 1.3,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          effectSheet: FILES.soldierAttack03Effect,
          effectFrameCount: 9,
          projectileSprite: FILES.arrow32,
        }),
        hurt: strip(FILES.soldierHurt, 4, 12, {
          scale: 1.3,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadow,
          shadowFrameCount: 1,
        }),
        death: strip(FILES.soldierDeath, 4, 8, {
          scale: 1.3,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.soldierShadowDeath,
          shadowFrameCount: 4,
        }),
      },
    },
    mage: {
      key: "mage",
      name: "Moon Mage",
      role: "Arcane AoE Caster",
      roleClass: "mage",
      blurb:
        "Keeps the earlier anime side-view sheet as the mage base and sells combat through spell VFX, bolts, circles, and impact bursts.",
      basicName: "Static Shock",
      specialName: "Skyfall Strike",
      basicText:
        "Fires a fast, simple electric shock instead of a large projectile spell.",
      specialText:
        "Calls down one large lightning strike from above onto the densest enemy cluster.",
      tags: ["Existing mage sheet", "Spell VFX", "AoE caster"],
      stats: {
        hp: 94,
        moveSpeed: 4.3,
        basicCooldown: 0.33,
        specialCooldown: 6.6,
        radius: 0.37,
      },
      render: {
        filter: "saturate(1.05) brightness(1.02)",
        shadowWidth: 30,
        shadowHeight: 12,
        shadowAlpha: 0.3,
        effectColor: "#90d9ff",
      },
      abilities: {
        basicDamage: 18,
        specialDamage: 40,
        specialRadius: 1.72,
        projectileSpeed: 8.4,
      },
      specialPresentation: {
        portrait: FILES.mageSkyfallCutIn,
        corner: "left",
        duration: 1.04,
        impactDelay: 1.56,
        leadInShake: 0.24,
        impactShake: 1.14,
        title: "Skyfall Strike",
        subtitle: "Moon Mage",
        accentColor: "#74caff",
        highlightColor: "#fff1ba",
        panelColor: "#071224",
        sourceCrop: { x: 0, y: 0, width: 1, height: 1 },
        panelHeightRatio: 0.4,
        panelHeightMax: 300,
        panelWidthRatio: 0.72,
        panelWidthMax: 560,
        panelAspect: 1.7,
        panelVisible: false,
        panelAlpha: 0.56,
        panelAccentAlpha: 0.18,
        glowAlpha: 0.12,
        strokeAlpha: 0.24,
        strokeWidth: 1,
        sceneTintColor: "#040a18",
        sceneTintAlpha: 0.28,
        sceneToneColor: "#4e8cff",
        sceneToneAlpha: 0.18,
        portraitClip: false,
        portraitScreenHeightRatio: 0.94,
        portraitScreenHeightMax: 780,
        portraitScreenInsetX: 0.01,
        portraitScreenInsetY: 0.035,
        portraitScale: 1,
        portraitOffsetX: 0,
        portraitOffsetY: 0,
      },
      animations: {
        idle: strip(FILES.mageIdle, 8, 6, {
          frameWidth: 64,
          frameHeight: 128,
          rows: { down: 0, left: 1, right: 2, up: 3 },
          scale: 1.05,
          anchor: { x: 32, y: 122 },
          flipMode: "rows",
        }),
        move: strip(FILES.mageWalk, 10, 9, {
          frameWidth: 64,
          frameHeight: 128,
          rows: { down: 0, left: 1, right: 2, up: 3 },
          scale: 1.05,
          anchor: { x: 32, y: 122 },
          flipMode: "rows",
        }),
        run: strip(FILES.mageRun, 8, 13, {
          frameWidth: 64,
          frameHeight: 128,
          rows: { down: 0, left: 1, right: 2, up: 3 },
          scale: 1.05,
          anchor: { x: 32, y: 122 },
          flipMode: "rows",
        }),
      },
    },
  };

  const bootParams = new URLSearchParams(window.location.search);
  const bootGlEffectsParam = bootParams.get("gl") ?? bootParams.get("fog");
  const bootSelectedClass = CLASS_DEFS[bootParams.get("hero")]
    ? bootParams.get("hero")
    : "vanguard";
  const bootPhase = bootParams.get("phase") === "select" ? "select" : "intro";
  const bootDebugState = bootParams.get("debug") || "";
  const bootGlEffectsEnabled =
    bootGlEffectsParam === "0"
      ? false
      : bootGlEffectsParam === "1"
        ? true
        : readStoredBoolean(
            STORAGE_KEYS.glEffectsEnabled,
            readStoredBoolean(STORAGE_KEYS.legacyFogEnabled, true),
          );

  const ENEMY_DEFS = {
    raider: {
      key: "raider",
      name: "Orc Raider",
      stats: {
        hp: 38,
        moveSpeed: 1.16,
        radius: 0.42,
        damage: 11,
        attackCooldown: 0.92,
        score: 10,
      },
      render: {
        filter: "none",
        shadowWidth: 40,
        shadowHeight: 15,
        shadowAlpha: 0.33,
        effectColor: "#ffd8b5",
        healthBarBottomOffset: 42,
      },
      animations: {
        idle: strip(FILES.orcIdle, 6, 7, {
          scale: 1.84,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        move: strip(FILES.orcWalk, 8, 10, {
          scale: 1.84,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        basic: strip(FILES.orcAttack01, 6, 13, {
          scale: 1.84,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        hurt: strip(FILES.orcHurt, 4, 12, {
          scale: 1.84,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        death: strip(FILES.orcDeath, 4, 8, {
          scale: 1.84,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadowDeath,
          shadowFrameCount: 4,
        }),
      },
    },
    scout: {
      key: "scout",
      name: "Orc Scout",
      stats: {
        hp: 28,
        moveSpeed: 1.62,
        radius: 0.34,
        damage: 9,
        attackCooldown: 0.7,
        score: 14,
      },
      render: {
        filter: "hue-rotate(-24deg) saturate(1.15) brightness(1.05)",
        shadowWidth: 34,
        shadowHeight: 13,
        shadowAlpha: 0.28,
        effectColor: "#d4ffd4",
        healthBarBottomOffset: 42,
      },
      animations: {
        idle: strip(FILES.orcIdle, 6, 8, {
          scale: 1.58,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        move: strip(FILES.orcWalk, 8, 15, {
          scale: 1.58,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        basic: strip(FILES.orcAttack01, 6, 16, {
          scale: 1.58,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        hurt: strip(FILES.orcHurt, 4, 12, {
          scale: 1.58,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        death: strip(FILES.orcDeath, 4, 8, {
          scale: 1.58,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadowDeath,
          shadowFrameCount: 4,
        }),
      },
    },
    brute: {
      key: "brute",
      name: "Orc Brute",
      stats: {
        hp: 60,
        moveSpeed: 0.95,
        radius: 0.48,
        damage: 16,
        attackCooldown: 1.08,
        score: 24,
      },
      render: {
        filter: "sepia(0.18) saturate(0.92) brightness(0.92)",
        shadowWidth: 48,
        shadowHeight: 17,
        shadowAlpha: 0.42,
        effectColor: "#ffc59a",
        healthBarBottomOffset: 42,
      },
      animations: {
        idle: strip(FILES.orcIdle, 6, 6, {
          scale: 2.12,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        move: strip(FILES.orcWalk, 8, 9, {
          scale: 2.12,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        basic: strip(FILES.orcAttack02, 6, 12, {
          scale: 2.12,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadowAttack2,
          shadowFrameCount: 6,
          effectSheet: FILES.orcAttack02Effect,
          effectFrameCount: 6,
        }),
        hurt: strip(FILES.orcHurt, 4, 10, {
          scale: 2.12,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadow,
          shadowFrameCount: 1,
        }),
        death: strip(FILES.orcDeath, 4, 7, {
          scale: 2.12,
          anchor: SIDE_VIEW_GROUND_ANCHOR,
          shadowSheet: FILES.orcShadowDeath,
          shadowFrameCount: 4,
        }),
      },
    },
    reeanaZu: {
      key: "reeanaZu",
      name: "Reeana Zu",
      title: "Mistress of Darkness",
      isBoss: true,
      stats: {
        hp: 260,
        moveSpeed: 0.88,
        radius: 0.72,
        damage: 18,
        attackCooldown: 1.55,
        specialCooldown: 5.8,
        score: 260,
      },
      abilities: {
        basicRange: 5.2,
        projectileSpeed: 7.2,
        projectileDamage: 18,
        preferredRange: 4.1,
        fireStrikeRange: 6.2,
        fireStrikeProjectileSpeed: 5.8,
        fireStrikeDamage: 34,
        fireStrikeRadius: 0.42,
        strafeSpeed: 0.34,
      },
      render: {
        filter: "brightness(1.04) saturate(1.06)",
        shadowWidth: 74,
        shadowHeight: 24,
        shadowAlpha: 0.42,
        effectColor: "#ff7a52",
        healthBarBottomOffset: 264,
      },
      specialPresentation: {
        portrait: FILES.reeanaCutIn,
        corner: "right",
        duration: 1.2,
        title: "Fire Strike",
        subtitle: "Reeana Zu, Mistress of Darkness",
        accentColor: "#ff7a52",
        highlightColor: "#ffe1a8",
        panelColor: "#1a0811",
        sourceCrop: { x: 0, y: 0, width: 1, height: 1 },
        panelHeightRatio: 0.4,
        panelHeightMax: 300,
        panelWidthRatio: 0.72,
        panelWidthMax: 560,
        panelAspect: 1.7,
        panelVisible: false,
        panelAlpha: 0.56,
        panelAccentAlpha: 0.18,
        glowAlpha: 0.12,
        strokeAlpha: 0.24,
        strokeWidth: 1,
        sceneTintColor: "#120711",
        sceneTintAlpha: 0.24,
        sceneToneColor: "#9151ff",
        sceneToneAlpha: 0.14,
        portraitClip: false,
        portraitScreenHeightRatio: 0.98,
        portraitScreenHeightMax: 820,
        portraitScreenInsetX: 0.01,
        portraitScreenInsetY: 0.035,
        portraitScale: 1,
        portraitOffsetX: 0,
        portraitOffsetY: 0,
      },
      stageOneSpecialPresentation: {
        portrait: FILES.reeanaStageOneCutIn,
        corner: "right",
        duration: 1.2,
        title: "Fire Strike",
        subtitle: "Reeana Zu, Mistress of Darkness",
        accentColor: "#ff84db",
        highlightColor: "#ffd9f3",
        panelColor: "#1a0815",
        sourceCrop: { x: 0, y: 0, width: 1, height: 1 },
        panelHeightRatio: 0.4,
        panelHeightMax: 300,
        panelWidthRatio: 0.72,
        panelWidthMax: 560,
        panelAspect: 1.7,
        panelVisible: false,
        panelAlpha: 0.56,
        panelAccentAlpha: 0.18,
        glowAlpha: 0.12,
        strokeAlpha: 0.24,
        strokeWidth: 1,
        sceneTintColor: "#120711",
        sceneTintAlpha: 0.24,
        sceneToneColor: "#ff66d0",
        sceneToneAlpha: 0.18,
        portraitClip: false,
        portraitScreenHeightRatio: 0.98,
        portraitScreenHeightMax: 820,
        portraitScreenInsetX: 0.01,
        portraitScreenInsetY: 0.035,
        portraitScale: 1,
        portraitOffsetX: 0,
        portraitOffsetY: 0,
      },
      summonPresentation: {
        portrait: FILES.reeanaSummonCutIn,
        corner: "right",
        duration: 5,
        title: "Arise My Minions",
        subtitle: "Reeana Zu, Mistress of Darkness",
        accentColor: "#ff84db",
        highlightColor: "#ffd9f3",
        panelColor: "#140816",
        sourceCrop: { x: 0, y: 0, width: 1, height: 1 },
        panelHeightRatio: 0.4,
        panelHeightMax: 300,
        panelWidthRatio: 0.72,
        panelWidthMax: 560,
        panelAspect: 1.7,
        panelVisible: false,
        panelAlpha: 0.44,
        panelAccentAlpha: 0.16,
        glowAlpha: 0.08,
        strokeAlpha: 0.18,
        strokeWidth: 1,
        sceneTintColor: "#120610",
        sceneTintAlpha: 0.12,
        sceneToneColor: "#c55fff",
        sceneToneAlpha: 0.08,
        portraitClip: false,
        portraitScreenHeightRatio: 0.98,
        portraitScreenHeightMax: 860,
        portraitScreenInsetX: 0.01,
        portraitScreenInsetY: 0.03,
        portraitScale: 1,
        portraitOffsetX: 0,
        portraitOffsetY: 0,
        replaceable: false,
      },
      animations: {
        idle: strip(FILES.reeanaIdle, 2, 5, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        entrance: strip(FILES.reeanaEntrance, 13, 12, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        move: strip(FILES.reeanaMove, 20, 11, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        flashStep: strip(FILES.reeanaFlashStep, 17, 30, {
          frameWidth: 128,
          frameHeight: 128,
          columns: 5,
          gridSequential: true,
          scale: 1.8,
          anchor: { x: 64, y: 122 },
          authoredFacing: "left",
        }),
        basic: strip(FILES.reeanaAttack, 17, 20, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        charge: strip(FILES.reeanaCharge, 17, 18, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        stageOneIdle: strip(FILES.reeanaStageOneIdle, 17, 14, {
          frameWidth: 128,
          frameHeight: 128,
          columns: 5,
          gridSequential: true,
          scale: 1.8,
          anchor: { x: 64, y: 122 },
          authoredFacing: "left",
        }),
        stageOneCharge: strip(FILES.reeanaStageOneCharge, 17, 18, {
          frameWidth: 128,
          frameHeight: 128,
          columns: 5,
          gridSequential: true,
          scale: 1.8,
          anchor: { x: 64, y: 122 },
          authoredFacing: "left",
        }),
        special: strip(FILES.reeanaSpecial, 17, 20, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        stageOneSpecial: strip(FILES.reeanaStageOneSpecial, 17, 20, {
          frameWidth: 128,
          frameHeight: 128,
          columns: 5,
          gridSequential: true,
          scale: 1.8,
          anchor: { x: 64, y: 122 },
          authoredFacing: "left",
        }),
        hurt: strip(FILES.reeanaHurt, 10, 24, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        stageOneHurt: strip(FILES.reeanaStageOneHurt, 17, 24, {
          frameWidth: 128,
          frameHeight: 128,
          columns: 5,
          gridSequential: true,
          scale: 1.8,
          anchor: { x: 64, y: 122 },
          authoredFacing: "left",
        }),
        fell: strip(FILES.reeanaFell, 17, 24, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
        stageOneFell: strip(FILES.reeanaStageOneFell, 17, 24, {
          frameWidth: 128,
          frameHeight: 128,
          columns: 5,
          gridSequential: true,
          scale: 1.8,
          anchor: { x: 64, y: 122 },
          authoredFacing: "left",
        }),
        death: strip(FILES.reeanaDeath, 17, 10, {
          frameWidth: 192,
          frameHeight: 256,
          scale: 0.9,
          anchor: { x: 96, y: 248 },
          authoredFacing: "left",
        }),
      },
    },
  };

  const DIALOGUE_SPEAKERS = {
    mage: {
      key: "mage",
      name: "Moon Mage",
      subtitle: "Arcane Survivor",
      side: "left",
      accentColor: "#78cbff",
      highlightColor: "#fff0bd",
      boxColor: "#07101b",
      textColor: "#f7fbff",
      portraits: {
        closed: FILES.mageDialogueClosed,
        open: FILES.mageDialogueOpen,
        reaction: FILES.mageDialogueReaction,
        transformedReaction: FILES.mageDialogueTransformedReaction,
      },
    },
    reeana: {
      key: "reeana",
      name: "Reeana Zu",
      subtitle: "Mistress of Darkness",
      side: "right",
      accentColor: "#ff7a52",
      highlightColor: "#ffe1a8",
      boxColor: "#1a0811",
      textColor: "#fff8f2",
      portraits: {
        closed: FILES.reeanaDialogueClosed,
        open: FILES.reeanaDialogueOpen,
        screamClosed: FILES.reeanaDialogueScream,
        screamOpen: FILES.reeanaDialogueScream,
        transformedClosed: FILES.reeanaTrueformDialogueClosed,
        transformedOpen: FILES.reeanaTrueformDialogueOpen,
      },
    },
  };

  const CUTSCENE_ANIMATIONS = {
    reeanaTransformRise: strip(FILES.reeanaTransformRise, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.66,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaTrueformLoop: strip(FILES.reeanaTrueformLoop, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.66,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaDanceStand: strip(FILES.reeanaStageOneDanceStand, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.8,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaDancePlayful: strip(FILES.reeanaStageOneDancePlayful, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.8,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaDanceDrop: strip(FILES.reeanaStageOneDanceDrop, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.8,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaDanceRhythm: strip(FILES.reeanaStageOneDanceRhythm, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.8,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaStageTwoTease: strip(FILES.reeanaStageTwoTease, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.94,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaStageTwoFinalLoop: strip(FILES.reeanaStageTwoFinalLoop, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.94,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    reeanaStageTwoEscapeLoop: strip(FILES.reeanaStageTwoEscapeLoop, 17, 12, {
      frameWidth: 128,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.94,
      anchor: { x: 64, y: 122 },
      authoredFacing: "left",
    }),
    mageDanceRhythm: strip(FILES.mageCreditsDanceRhythm, 17, 12, {
      frameWidth: 64,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.18,
      anchor: { x: 32, y: 122 },
      authoredFacing: "right",
    }),
    mageDanceCelebrate: strip(FILES.mageCreditsDanceCelebrate, 17, 12, {
      frameWidth: 64,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.18,
      anchor: { x: 32, y: 122 },
      authoredFacing: "right",
    }),
    mageDanceHop: strip(FILES.mageCreditsDanceHop, 17, 12, {
      frameWidth: 64,
      frameHeight: 128,
      columns: 5,
      gridSequential: true,
      scale: 1.18,
      anchor: { x: 32, y: 122 },
      authoredFacing: "right",
    }),
  };

  const REEANA_ENDING_DANCE_SEQUENCE = [
    CUTSCENE_ANIMATIONS.reeanaDanceStand,
    CUTSCENE_ANIMATIONS.reeanaDancePlayful,
    CUTSCENE_ANIMATIONS.reeanaDanceDrop,
    CUTSCENE_ANIMATIONS.reeanaDanceRhythm,
  ];
  const MAGE_ENDING_DANCE_SEQUENCE = [
    CUTSCENE_ANIMATIONS.mageDanceRhythm,
    CUTSCENE_ANIMATIONS.mageDanceCelebrate,
    CUTSCENE_ANIMATIONS.mageDanceHop,
  ];
  const REEANA_ENDING_SPOILER_TEXT =
    "Its not over.. until i say its over....";

  const BOSS_DEFEAT_DIALOGUES = {
    mage: {
      participants: ["mage", "reeana"],
      resumeBossPhase: 1,
      lines: [
        { speaker: "mage", text: "Reeana Zu..." },
        { speaker: "mage", text: "They hurt you." },
        { speaker: "mage", text: "I know they did." },
        { speaker: "mage", text: "But this darkness..." },
        { speaker: "mage", text: "this cruelty..." },
        { speaker: "mage", text: "it cannot become our future." },
        { speaker: "mage", text: "You made a throne from your pain." },
        {
          speaker: "mage",
          text: "And now you would make us kneel before it.",
        },
        { speaker: "mage", text: "I won't let that happen." },
        { speaker: "mage", text: "I'm sorry." },
        { speaker: "mage", text: "But I will stop you." },
        {
          speaker: "reeana",
          text: "Oh, you freedom lovers think you can stop me... look at you",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "you think your power ALONE is enough! ",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "Pity, something I could never be..WEAK! Ew Gross..",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "But you still thats enough to defeat me...",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "No...",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "You've only glimpsed it...",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "Perfection...",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "Power...",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "The shape of one you will never be like me....",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "I will show you the power of GRIFTING and PLASTIC SURGERY!",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "*screams*",
          listenerPortraitModes: { mage: "reaction" },
          transitionAfter: {
            speakerKey: "reeana",
            basePortraitSet: "scream",
            targetPortraitSet: "transformed",
            duration: 5.82,
            audioPlan: "reeanaTransformation",
            listenerPortraitModes: { mage: "transformedReaction" },
          },
        },
        {
          speaker: "reeana",
          text: "You drove me to the edge and called it woke...",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "I made it my strength...",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "And you....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "you hate me because you cannot be me....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "No--...",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "because you want to be me....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "You want my certainty....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "My beauty....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "My power...",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "But you will never be perfect like me....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "Now scour in fear, baby.....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "For this is not even my FINAL FORM!....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "YOU WILL NEVER DEFEAT ME!...",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "TRUENESS WILL BE MINE! ...",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
        {
          speaker: "reeana",
          text: "MUHAHAHAHA!....",
          speakerPortraitSet: "transformed",
          listenerPortraitModes: { mage: "transformedReaction" },
        },
      ],
    },
  };

  const BOSS_INTRO_DIALOGUES = {
    mage: {
      participants: ["mage", "reeana"],
      musicTrack: "reeanaBaseEncounter",
      lines: [
        {
          speaker: "reeana",
          text: "What are you doing on my TURF!",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "dont you know who I am ?",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "prepare yourself cretin!",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "mage",
          text: "why are you doing this Reeana",
        },
        {
          speaker: "mage",
          text: "We are supposed to be sisters ...",
        },
        {
          speaker: "mage",
          text: "stop this nonsense.",
        },
        {
          speaker: "reeana",
          text: "stop me if you can !",
          listenerPortraitModes: { mage: "reaction" },
        },
        {
          speaker: "reeana",
          text: "ReEeEeEeEeEeEeEeE:",
          listenerPortraitModes: { mage: "reaction" },
        },
      ],
    },
  };
  const REEANA_BASE_INTRO_WALK_IN_DURATION = 8;

  const imageCache = new Map();
  const audioTemplateCache = new Map();
  const state = {
    selectedClass: bootSelectedClass,
    phase: bootPhase,
    stage: null,
    player: null,
    enemies: [],
    projectiles: [],
    collectibles: [],
    effects: [],
    particles: [],
    wave: 0,
    spawnRemaining: 0,
    spawnTimer: 0,
    score: 0,
    viewport: { width: 960, height: 640 },
    lastFrame: 0,
    time: 0,
    input: {
      up: false,
      down: false,
      left: false,
      right: false,
      jump: false,
      attack: false,
      special: false,
      transform: false,
    },
    jumpLatch: false,
    specialLatch: false,
    transformLatch: false,
    cameraShake: 0,
    uiShake: 0,
    assetsReady: false,
    visuals: {
      glEffectsEnabled: bootGlEffectsEnabled,
      webglSupported: false,
      webglReady: false,
    },
    audio: {
      unlocked: false,
      active: new Set(),
      channels: new Map(),
      recent: new Map(),
      music: {
        currentKey: null,
        current: null,
        resumeAfterHidden: false,
      },
    },
  };

  function syncGlEffectsToggleUi() {
    if (!fogToggleButton) {
      return;
    }

    const available = state.visuals.webglReady;
    const active = available && state.visuals.glEffectsEnabled;
    fogToggleButton.disabled = !available;
    fogToggleButton.setAttribute("aria-pressed", active ? "true" : "false");
    fogToggleButton.textContent = !available
      ? "GL FX N/A"
      : active
        ? "GL FX On"
        : "GL FX Off";
  }

  function setGlEffectsEnabled(nextEnabled, options = {}) {
    state.visuals.glEffectsEnabled = Boolean(nextEnabled);
    if (options.persist !== false) {
      writeStoredBoolean(
        STORAGE_KEYS.glEffectsEnabled,
        state.visuals.glEffectsEnabled,
      );
    }
    if (!state.visuals.glEffectsEnabled) {
      clearFogCanvas();
    }
    syncGlEffectsToggleUi();
  }

  function syncUiShake(x = 0, y = 0) {
    appShell.style.setProperty("--ui-shake-x", `${x.toFixed(2)}px`);
    appShell.style.setProperty("--ui-shake-y", `${y.toFixed(2)}px`);
  }

  function syncUiState() {
    appShell.dataset.phase = state.phase;
    introModal.hidden = state.phase !== "intro";
    selectionScreen.hidden = state.phase !== "select";
    startButton.disabled = state.phase !== "select";
    cutsceneDebugButton.disabled =
      state.phase === "intro" || state.phase === "select";
    startupLayer.setAttribute(
      "aria-hidden",
      state.phase === "intro" || state.phase === "select" ? "false" : "true",
    );
    syncGlEffectsToggleUi();
  }

  function setPhase(nextPhase) {
    if (
      (state.phase === "dialogue" && nextPhase !== "dialogue") ||
      (state.phase === "victory" && nextPhase !== "victory")
    ) {
      stopReeanaTransformationAudio();
    }
    state.phase = nextPhase;
    syncUiState();
    syncMusicState();
  }

  function resetToSelection() {
    stopAudioChannel("mage-special-charge");
    stopAudioChannel("reeana-charge");
    state.stage = null;
    state.player = null;
    state.enemies = [];
    state.projectiles = [];
    state.collectibles = [];
    state.effects = [];
    state.particles = [];
    state.score = 0;
    state.wave = 0;
    state.spawnRemaining = 0;
    state.spawnTimer = 0;
    state.cameraShake = 0;
    state.uiShake = 0;
    state.jumpLatch = false;
    state.specialLatch = false;
    state.transformLatch = false;
    syncUiShake();
    Object.keys(state.input).forEach((key) => setInput(key, false));
    hideOverlay();
    updateHud();
    renderClassCards();
    renderSelectedSummary();
    setPhase("select");
  }

  function closeIntroModal() {
    if (state.phase !== "intro") {
      return;
    }
    unlockAudio();
    renderClassCards();
    renderSelectedSummary();
    updateHud();
    setPhase("select");
  }

  function isRailStage() {
    return state.stage?.mode === "rail";
  }

  function getStageProgress() {
    if (!isRailStage()) {
      return 0;
    }
    const playerX = state.player?.x ?? 2.9;
    return clamp((playerX - 2.9) / (state.stage.endX - 2.9), 0, 1);
  }

  function getWorldBounds() {
    if (isRailStage()) {
      const stage = state.stage;
      const inStopArea = stage.section === "bossPause";
      const playerMaxVisibleX = stage.cameraX + stage.visibleWidth - 0.9;
      return {
        minX: inStopArea ? stage.pauseMinX - 2 : stage.cameraX - 2,
        maxX: inStopArea
          ? stage.endX + 3.5
          : stage.cameraX + stage.visibleWidth + 3.5,
        playerMinX: stage.cameraX + 0.9,
        playerMaxX: inStopArea
          ? playerMaxVisibleX
          : Math.min(stage.endX, playerMaxVisibleX),
        minY: stage.laneMin,
        maxY: stage.laneMax,
      };
    }

    return {
      minX: PLAY_MIN,
      maxX: PLAY_MAX_X,
      playerMinX: PLAY_MIN,
      playerMaxX: PLAY_MAX_X,
      minY: PLAY_MIN,
      maxY: PLAY_MAX_Y,
    };
  }

  function clampWorldX(x, actorKind = "world") {
    const bounds = getWorldBounds();
    return clamp(
      x,
      actorKind === "player" ? bounds.playerMinX : bounds.minX,
      actorKind === "player" ? bounds.playerMaxX : bounds.maxX,
    );
  }

  function clampWorldY(y) {
    const bounds = getWorldBounds();
    return clamp(y, bounds.minY, bounds.maxY);
  }

  function getProjectionScale(worldY) {
    if (!isRailStage()) {
      return 1;
    }

    const stage = state.stage;
    const depthRatio = clamp(
      (worldY - stage.laneMin) / (stage.laneMax - stage.laneMin),
      0,
      1,
    );
    return lerp(0.82, 1.16, depthRatio);
  }

  function getRailProjectionMetrics() {
    const visibleWidth = state.stage?.visibleWidth || RAIL_VISIBLE_WIDTH;
    const floorTop = state.viewport.height * 0.48;
    const floorHeight = state.viewport.height * 0.33;
    return {
      marginLeft: state.viewport.width * 0.12,
      pixelsPerUnit: (state.viewport.width * 0.76) / visibleWidth,
      floorTop,
      floorHeight,
      floorBottom: floorTop + floorHeight,
    };
  }

  function getDrawSortValue(x, y) {
    return isRailStage() ? y * 1000 + x : x + y;
  }

  function collectAssetSources() {
    const sources = new Set();
    const defs = [...Object.values(CLASS_DEFS), ...Object.values(ENEMY_DEFS)];
    defs.forEach((def) => {
      Object.values(def.animations).forEach((animation) => {
        if (!animation) {
          return;
        }
        sources.add(animation.sheet);
        if (animation.shadowSheet) {
          sources.add(animation.shadowSheet);
        }
        if (animation.effectSheet) {
          sources.add(animation.effectSheet);
        }
        if (animation.projectileSprite) {
          sources.add(animation.projectileSprite);
        }
      });
      if (def.specialPresentation?.portrait) {
        sources.add(def.specialPresentation.portrait);
      }
      if (def.stageOneSpecialPresentation?.portrait) {
        sources.add(def.stageOneSpecialPresentation.portrait);
      }
      if (def.summonPresentation?.portrait) {
        sources.add(def.summonPresentation.portrait);
      }
    });
    Object.values(DIALOGUE_SPEAKERS).forEach((speaker) => {
      Object.values(speaker.portraits || {}).forEach((src) => {
        if (src) {
          sources.add(src);
        }
      });
    });
    Object.values(CUTSCENE_ANIMATIONS).forEach((animation) => {
      if (animation?.sheet) {
        sources.add(animation.sheet);
      }
    });
    sources.add(FILES.arrow32);
    sources.add(FILES.reeanaGradientParticle);
    sources.add(FILES.reeanaThickGradientParticle);
    sources.add(FILES.reeanaFlameParticle);
    sources.add(FILES.reeanaHeartParticle);
    return [...sources];
  }

  function collectAudioSources() {
    const sources = new Set();
    Object.values(AUDIO_FILES).forEach((bank) => {
      Object.values(bank).forEach((variants) => {
        variants.forEach((src) => sources.add(src));
      });
    });
    Object.values(MUSIC_TRACKS).forEach((track) => {
      sources.add(track.src);
    });
    return [...sources];
  }

  async function preloadAssets() {
    const images = await Promise.all(
      collectAssetSources().map(async (src) => [src, await loadImage(src)]),
    );

    images.forEach(([src, image]) => {
      imageCache.set(src, image);
    });
    state.assetsReady = true;
  }

  function preloadAudio() {
    collectAudioSources().forEach((src) => {
      const audio = new Audio(src);
      audio.preload = "auto";
      audio.load();
      audioTemplateCache.set(src, audio);
    });
  }

  function unlockAudio() {
    if (state.audio.unlocked) {
      syncMusicState();
      return;
    }
    state.audio.unlocked = true;
    syncMusicState();
  }

  function stopMusic(options = {}) {
    const music = state.audio.music;
    if (!music.current) {
      music.currentKey = null;
      music.resumeAfterHidden = false;
      return;
    }

    music.current.pause();
    if (options.reset !== false) {
      music.current.currentTime = 0;
    }
    music.current = null;
    music.currentKey = null;
    music.resumeAfterHidden = false;
  }

  // Keep long-form BGM separate from one-shot SFX so it can persist across runs.
  function playMusicTrack(trackKey) {
    if (!state.audio.unlocked) {
      return;
    }

    const track = MUSIC_TRACKS[trackKey];
    if (!track) {
      stopMusic();
      return;
    }

    const music = state.audio.music;
    if (music.current && music.currentKey === trackKey) {
      music.current.volume = clamp(track.volume ?? 1, 0, 1);
      music.current.loop = track.loop !== false;
      if (!document.hidden && music.current.paused) {
        const result = music.current.play();
        if (result && typeof result.catch === "function") {
          result.catch(() => {});
        }
      }
      return;
    }

    stopMusic();
    const template = audioTemplateCache.get(track.src);
    const audio = new Audio(template?.src || track.src);
    audio.preload = "auto";
    audio.volume = clamp(track.volume ?? 1, 0, 1);
    audio.loop = track.loop !== false;
    music.currentKey = trackKey;
    music.current = audio;

    if (document.hidden) {
      return;
    }

    const result = audio.play();
    if (result && typeof result.catch === "function") {
      result.catch(() => {});
    }
  }

  function syncMusicState() {
    if (!state.audio.unlocked) {
      stopMusic();
      return;
    }

    if (state.phase === "dialogue") {
      const dialogueEffect = getDialogueSceneEffect();
      const introEffect = getReeanaBaseIntroEffect();
      playMusicTrack(
        dialogueEffect?.musicTrack ||
          introEffect?.musicTrack ||
          "dialogueScene",
      );
      return;
    }

    if (state.phase === "playing") {
      const baseReeanaBattleActive = Boolean(
        isRailStage() &&
          state.stage?.section === "bossPause" &&
          (state.stage?.reeanaPhase || 0) === 0 &&
          state.stage?.bossSpawned &&
          !state.stage?.bossDefeated,
      );
      const transformedReeanaBattleActive = Boolean(
        isRailStage() &&
          state.stage?.section === "bossPause" &&
          (state.stage?.reeanaPhase || 0) >= 1 &&
          !state.stage?.bossDefeated,
      );
      playMusicTrack(
        transformedReeanaBattleActive
          ? "reeanaStageOne"
          : baseReeanaBattleActive
            ? "reeanaBaseEncounter"
            : "forestRoad",
      );
      return;
    }

    if (state.phase === "victory" && getReeanaEndingVictoryEffect()) {
      const endingEffect = getReeanaEndingVictoryEffect();
      if (endingEffect?.musicStarted) {
        playMusicTrack("reeanaEndingVictory");
      } else {
        stopMusic();
      }
      return;
    }

    if (state.phase === "defeat") {
      playMusicTrack("defeat");
      return;
    }

    stopMusic();
  }

  function attachPageLifecycle() {
    document.addEventListener("visibilitychange", () => {
      const music = state.audio.music;
      if (document.hidden) {
        music.resumeAfterHidden = Boolean(
          music.current && !music.current.paused,
        );
        if (music.current) {
          music.current.pause();
        }
        return;
      }

      if (music.resumeAfterHidden) {
        music.resumeAfterHidden = false;
        syncMusicState();
      }
    });
  }

  function stopAudioChannel(channel) {
    if (!channel) {
      return;
    }

    const audio = state.audio.channels.get(channel);
    if (!audio) {
      return;
    }

    audio.pause();
    audio.currentTime = 0;
    state.audio.channels.delete(channel);
    state.audio.active.delete(audio);
  }

  function playAudioCue(variants, options = {}) {
    if (!state.audio.unlocked || !variants?.length) {
      return;
    }

    const cueKey = options.key || variants[0];
    const cooldown = options.cooldown || 0;
    const lastPlayed = state.audio.recent.get(cueKey) ?? -Infinity;
    if (state.time - lastPlayed < cooldown) {
      return;
    }
    state.audio.recent.set(cueKey, state.time);

    const src = sample(variants);
    const template = audioTemplateCache.get(src);
    if (options.channel) {
      stopAudioChannel(options.channel);
    }
    const audio = new Audio(template?.src || src);
    audio.volume = clamp(options.volume ?? 1, 0, 1);
    audio.playbackRate = clamp(options.playbackRate ?? 1, 0.6, 1.5);
    audio.loop = Boolean(options.loop);

    state.audio.active.add(audio);
    let clipTimer = null;
    const cleanup = () => {
      if (clipTimer) {
        window.clearTimeout(clipTimer);
        clipTimer = null;
      }
      if (
        options.channel &&
        state.audio.channels.get(options.channel) === audio
      ) {
        state.audio.channels.delete(options.channel);
      }
      state.audio.active.delete(audio);
    };
    audio.addEventListener("ended", cleanup, { once: true });
    audio.addEventListener("error", cleanup, { once: true });
    if (options.channel) {
      state.audio.channels.set(options.channel, audio);
    }

    const result = audio.play();
    if (result && typeof result.catch === "function") {
      result.catch(cleanup);
    }

    if (options.maxDuration) {
      clipTimer = window.setTimeout(() => {
        audio.pause();
        audio.currentTime = 0;
        cleanup();
      }, options.maxDuration * 1000);
    }
  }

  function playMageCue(cue, options = {}) {
    playAudioCue(AUDIO_FILES.mage[cue], options);
  }

  function playReeanaCue(cue, options = {}) {
    playAudioCue(AUDIO_FILES.reeana[cue], options);
  }

  function getReeanaSpoilerLaughVolumes(effect, cycleIndex) {
    const baseVolume = clamp(effect?.spoilerLaughBaseVolume ?? 0.42, 0, 1);
    const fadeStep = clamp(effect?.spoilerLaughFadeStep ?? 0.25, 0, 1);
    const startVolume = clamp(baseVolume * (1 - cycleIndex * fadeStep), 0, 1);
    const endVolume = clamp(
      baseVolume * (1 - (cycleIndex + 1) * fadeStep),
      0,
      1,
    );
    return { startVolume, endVolume };
  }

  function startReeanaSpoilerLaughCycle(effect) {
    if (!effect || effect.spoilerLaughFinished) {
      return false;
    }

    const nextCycle = (effect.spoilerLaughCycle ?? -1) + 1;
    const maxCycles = Math.max(1, effect.spoilerLaughMaxCycles ?? 4);
    if (nextCycle >= maxCycles) {
      effect.spoilerLaughFinished = true;
      return false;
    }

    const { startVolume, endVolume } = getReeanaSpoilerLaughVolumes(
      effect,
      nextCycle,
    );
    if (startVolume <= 0 && endVolume <= 0) {
      effect.spoilerLaughFinished = true;
      return false;
    }

    playReeanaCue("spoilerLaugh", {
      key: `reeana-spoiler-laugh-${nextCycle}`,
      channel: "reeana-spoiler-laugh",
      volume: startVolume,
      playbackRate: effect.spoilerLaughPlaybackRate ?? 1.12,
    });
    effect.spoilerLaughStarted = true;
    effect.spoilerLaughCycle = nextCycle;
    effect.spoilerLaughCycleStartVolume = startVolume;
    effect.spoilerLaughCycleEndVolume = endVolume;
    return true;
  }

  function stopReeanaTransformationAudio() {
    REEANA_TRANSFORMATION_AUDIO_CHANNELS.forEach((channel) => {
      stopAudioChannel(channel);
    });
  }

  function playEnemyCue(enemy, cue) {
    if (
      !enemy ||
      enemy.defKey === "reeanaZu" ||
      !AUDIO_FILES.orc[cue]?.length
    ) {
      return;
    }

    const profile =
      enemy.defKey === "brute"
        ? {
            attackVolume: 0.26,
            hitVolume: 0.24,
            deathVolume: 0.34,
            attackRate: 1.02,
            hitRate: 1.02,
            deathRate: 0.98,
          }
        : enemy.defKey === "scout"
          ? {
              attackVolume: 0.2,
              hitVolume: 0.18,
              deathVolume: 0.26,
              attackRate: 1.18,
              hitRate: 1.16,
              deathRate: 1.14,
            }
          : {
              attackVolume: 0.22,
              hitVolume: 0.2,
              deathVolume: 0.3,
              attackRate: 1.1,
              hitRate: 1.08,
              deathRate: 1.06,
            };

    const cueOptions =
      cue === "attack"
        ? {
            volume: profile.attackVolume,
            playbackRate: profile.attackRate + Math.random() * 0.05,
            cooldown: 0.09,
          }
        : cue === "death"
          ? {
              volume: profile.deathVolume,
              playbackRate: profile.deathRate + Math.random() * 0.04,
              cooldown: 0.16,
            }
          : {
              volume: profile.hitVolume,
              playbackRate: profile.hitRate + Math.random() * 0.05,
              cooldown: 0.06,
            };

    playAudioCue(AUDIO_FILES.orc[cue], {
      key: `orc-${enemy.defKey}-${cue}`,
      ...cueOptions,
    });
  }

  function getTransformChargeRatio(player) {
    if (!player) {
      return 0;
    }
    return player.transformActive
      ? clamp(1 - player.transformTime / player.transformDuration, 0, 1)
      : clamp(player.crystals / player.crystalMax, 0, 1);
  }

  function isTransformReady(player) {
    return Boolean(
      player && !player.transformActive && player.crystals >= player.crystalMax,
    );
  }

  function getPlayerDamageScale(player) {
    return player?.transformActive ? 1.42 : 1;
  }

  function getPlayerCooldownScale(player) {
    return player?.transformActive ? 0.72 : 1;
  }

  function getPlayerMoveScale(player) {
    return player?.transformActive ? 1.18 : 1;
  }

  function getPlayerProjectileSpeedScale(player) {
    return player?.transformActive ? 1.14 : 1;
  }

  function createCollectible(type, x, y, value = 1) {
    return {
      type,
      x,
      y,
      vx: (Math.random() - 0.5) * 1.2,
      vy: (Math.random() - 0.5) * 1.2,
      value,
      age: 0,
      bobSeed: Math.random() * Math.PI * 2,
      life: 18,
      remove: false,
    };
  }

  function spawnCollectible(type, x, y, value = 1) {
    state.collectibles.push(createCollectible(type, x, y, value));
  }

  function spawnEnemyDrops(enemy) {
    const isBoss = enemy.defKey === "reeanaZu";
    const baseCoins = isBoss
      ? 12
      : enemy.defKey === "brute"
        ? 5
        : enemy.defKey === "scout"
          ? 3
          : 2;
    const crystalAmount = isBoss ? 4 : enemy.defKey === "brute" ? 2 : 1;
    const healthAmount = isBoss ? 36 : enemy.defKey === "brute" ? 24 : 16;
    const player = state.player;
    const lowHpBias = player ? clamp(1 - player.hp / player.maxHp, 0, 1) : 0;

    spawnCollectible("coin", enemy.x, enemy.y, baseCoins);
    if (Math.random() < (isBoss ? 1 : enemy.defKey === "brute" ? 0.5 : 0.26)) {
      spawnCollectible(
        "coin",
        enemy.x,
        enemy.y,
        Math.max(1, Math.round(baseCoins * 0.6)),
      );
    }
    if (
      Math.random() <
      (isBoss ? 0.88 : enemy.defKey === "brute" ? 0.42 : 0.22) +
        lowHpBias * 0.24
    ) {
      spawnCollectible("health", enemy.x, enemy.y, healthAmount);
    }
    if (
      Math.random() <
      (isBoss
        ? 1
        : enemy.defKey === "brute"
          ? 0.52
          : enemy.defKey === "scout"
            ? 0.28
            : 0.18)
    ) {
      spawnCollectible("crystal", enemy.x, enemy.y, crystalAmount);
    }
  }

  function collectPickup(collectible) {
    const player = state.player;
    if (!player) {
      return;
    }

    if (collectible.type === "coin") {
      player.coins += collectible.value;
      state.score += collectible.value;
      spawnParticles(collectible.x, collectible.y, "#ffd894", 4, 1.2);
    } else if (collectible.type === "health") {
      player.hp = Math.min(player.maxHp, player.hp + collectible.value);
      spawnParticles(collectible.x, collectible.y, "#9df2b4", 4, 1.2);
    } else if (collectible.type === "crystal") {
      player.crystals = Math.min(
        player.crystalMax,
        player.crystals + collectible.value,
      );
      spawnParticles(collectible.x, collectible.y, "#a9c8ff", 5, 1.3);
    }

    state.effects.push({
      type: "burst",
      x: collectible.x,
      y: collectible.y,
      age: 0,
      duration: 0.18,
      radius: 0.42,
      color:
        collectible.type === "coin"
          ? "#ffd894"
          : collectible.type === "health"
            ? "#8fe8aa"
            : "#9bc5ff",
    });
    collectible.remove = true;
  }

  function startPlayerTransformation() {
    const player = state.player;
    if (
      !player ||
      player.dying ||
      player.jumpActive ||
      player.specialCharging ||
      state.phase !== "playing" ||
      player.transformActive ||
      !isTransformReady(player)
    ) {
      return;
    }

    player.crystals = 0;
    player.transformActive = true;
    player.transformTime = player.transformDuration;
    player.flash = 0.26;
    state.cameraShake = Math.max(state.cameraShake, 0.24);
    state.effects.push({
      type: "ring",
      x: player.x,
      y: player.y,
      age: 0,
      duration: 0.62,
      radius: 1.9,
      color: "#a7c7ff",
    });
    state.effects.push({
      type: "banner",
      title: "Crystal Shift",
      subtitle: "Your form surges with crystal power.",
      age: 0,
      duration: 1.2,
    });
  }

  // Special cut-ins stay data-driven so future classes can add one via config only.
  function createSpecialCutInEffect(presentation) {
    const cropX = clamp(presentation.sourceCrop?.x ?? 0, 0, 0.95);
    const cropY = clamp(presentation.sourceCrop?.y ?? 0, 0, 0.95);
    const cropWidth = clamp(
      presentation.sourceCrop?.width ?? 1 - cropX,
      0.05,
      1 - cropX,
    );
    const cropHeight = clamp(
      presentation.sourceCrop?.height ?? 1 - cropY,
      0.05,
      1 - cropY,
    );

    return {
      type: "specialCutIn",
      age: 0,
      duration: presentation.duration || 0.72,
      corner: presentation.corner || "left",
      title: presentation.title || "",
      subtitle: presentation.subtitle || "",
      portrait: presentation.portrait || null,
      accentColor: presentation.accentColor || "#ffffff",
      highlightColor: presentation.highlightColor || "#ffffff",
      panelColor: presentation.panelColor || "#0a1220",
      sourceCrop: {
        x: cropX,
        y: cropY,
        width: cropWidth,
        height: cropHeight,
      },
      panelHeightRatio: presentation.panelHeightRatio || 0.34,
      panelHeightMin: presentation.panelHeightMin || 168,
      panelHeightMax: presentation.panelHeightMax || 252,
      panelWidthRatio: presentation.panelWidthRatio || 0.82,
      panelWidthMin: presentation.panelWidthMin || 280,
      panelWidthMax: presentation.panelWidthMax || 470,
      panelAspect: presentation.panelAspect || 1.86,
      panelVisible: presentation.panelVisible !== false,
      panelAlpha: presentation.panelAlpha ?? 0.97,
      panelAccentAlpha: presentation.panelAccentAlpha ?? 0.34,
      glowAlpha: presentation.glowAlpha ?? 0.42,
      strokeAlpha: presentation.strokeAlpha ?? 0.58,
      strokeWidth: presentation.strokeWidth || 1.6,
      sceneTintColor: presentation.sceneTintColor || "#050811",
      sceneTintAlpha: presentation.sceneTintAlpha ?? 0,
      sceneToneColor: presentation.sceneToneColor || presentation.accentColor || "#ffffff",
      sceneToneAlpha: presentation.sceneToneAlpha ?? 0,
      impactDelay: clamp(
        presentation.impactDelay ?? 0,
        0,
        presentation.duration || 0.72,
      ),
      leadInShake: presentation.leadInShake ?? 0,
      impactShake: presentation.impactShake ?? 0,
      portraitClip: presentation.portraitClip !== false,
      portraitScreenHeightRatio: presentation.portraitScreenHeightRatio || 0,
      portraitScreenHeightMin: presentation.portraitScreenHeightMin || 0,
      portraitScreenHeightMax: presentation.portraitScreenHeightMax || 9999,
      portraitScreenInsetX: presentation.portraitScreenInsetX || 0,
      portraitScreenInsetY: presentation.portraitScreenInsetY || 0,
      portraitScale: presentation.portraitScale || 1.7,
      portraitOffsetX: presentation.portraitOffsetX || 0,
      portraitOffsetY: presentation.portraitOffsetY || 0,
      replaceable: presentation.replaceable !== false,
    };
  }

  function triggerSpecialPresentation(presentation, options = {}) {
    if (!presentation) {
      return;
    }

    const lockedCutInActive =
      !options.force &&
      state.effects.some(
        (effect) =>
          effect.type === "specialCutIn" &&
          effect.replaceable === false &&
          effect.age <= effect.duration,
      );
    if (lockedCutInActive) {
      return;
    }

    state.effects = state.effects.filter(
      (effect) => effect.type !== "specialCutIn",
    );
    state.effects.push(createSpecialCutInEffect(presentation));
  }

  function getReeanaBaseIntroEffect() {
    return (
      state.effects.find((effect) => effect.type === "reeanaBaseIntroWalk") ||
      null
    );
  }

  function createActorCalloutEffect(actor, text, options = {}) {
    return {
      type: "actorCallout",
      age: 0,
      duration: options.duration || 2.4,
      actor: actor || null,
      x: actor?.x ?? options.x ?? 0,
      y: actor?.y ?? options.y ?? 0,
      text: String(text || ""),
      textColor: options.textColor || "#fff7ff",
      accentColor: options.accentColor || "#ff8ce6",
      glowColor: options.glowColor || options.accentColor || "#ff8ce6",
      bgColor: options.bgColor || "rgba(18,6,16,0.84)",
      outlineColor: options.outlineColor || "rgba(255,217,243,0.9)",
      fontSize: options.fontSize || 18,
      screenOffsetX: options.screenOffsetX || 0,
      screenOffsetY: options.screenOffsetY || -118,
      maxScreenYRatio:
        typeof options.maxScreenYRatio === "number"
          ? options.maxScreenYRatio
          : null,
      paddingX: options.paddingX || 18,
      paddingY: options.paddingY || 10,
      rise: options.rise || 20,
    };
  }

  function getClassDef(classKey) {
    return CLASS_DEFS[classKey];
  }

  function getEnemyDef(enemyKey) {
    return ENEMY_DEFS[enemyKey];
  }

  function getActorDef(actor) {
    return actor.kind === "player"
      ? getClassDef(actor.defKey)
      : getEnemyDef(actor.defKey);
  }

  function hasVisibleEnemies(filter = null) {
    return state.enemies.some(
      (enemy) => !enemy.remove && (!filter || filter(enemy)),
    );
  }

  function hasAnimation(actor, stateName) {
    return Boolean(getActorDef(actor).animations[stateName]);
  }

  function resolveAnimationState(actor, stateName) {
    if (hasAnimation(actor, stateName)) {
      return stateName;
    }
    if (stateName === "special" && hasAnimation(actor, "basic")) {
      return "basic";
    }
    if (stateName === "move" && hasAnimation(actor, "run")) {
      return "run";
    }
    if (hasAnimation(actor, "idle")) {
      return "idle";
    }
    return null;
  }

  function getAnimation(actor, stateName = actor.animState) {
    const resolved = resolveAnimationState(actor, stateName);
    if (!resolved) {
      return null;
    }
    return getActorDef(actor).animations[resolved];
  }

  function getAnimationDuration(actor, stateName, fallback = 0.35) {
    const animation = getAnimation(actor, stateName);
    return animation ? animation.frameCount / animation.fps : fallback;
  }

  function defaultAnimationState(actor) {
    if (actor.dying) {
      return "death";
    }

    if (
      actor.kind === "enemy" &&
      actor.defKey === "reeanaZu" &&
      actor.flashStepActive &&
      hasAnimation(actor, "flashStep")
    ) {
      return "flashStep";
    }

    if (
      actor.kind === "enemy" &&
      actor.defKey === "reeanaZu" &&
      isReeanaStageOne(actor) &&
      hasAnimation(actor, "stageOneIdle")
    ) {
      return "stageOneIdle";
    }

    const speed = Math.hypot(actor.vx, actor.vy);
    if (
      actor.kind === "player" &&
      actor.defKey === "mage" &&
      speed > 4 &&
      hasAnimation(actor, "run")
    ) {
      return "run";
    }
    if (speed > 0.16 && hasAnimation(actor, "move")) {
      return "move";
    }
    return "idle";
  }

  function playActorAnimation(actor, stateName, options = {}) {
    const resolved = resolveAnimationState(actor, stateName) || "idle";
    actor.animState = resolved;
    actor.animTime = 0;
    actor.animLocked = Boolean(options.lock);
    actor.animLockRemaining = actor.animLocked
      ? options.duration || getAnimationDuration(actor, resolved)
      : 0;
    actor.animOnEnd = options.onEnd || null;
  }

  function lockActorFor(actor, stateName, duration) {
    playActorAnimation(actor, stateName, {
      lock: true,
      duration,
    });
  }

  function markActorDying(actor) {
    actor.dying = true;
    const defeatState =
      actor.kind === "enemy" &&
      actor.defKey === "reeanaZu" &&
      isReeanaStageOne(actor) &&
      hasAnimation(actor, "stageOneFell")
        ? "stageOneFell"
        : "death";
    playActorAnimation(actor, defeatState, {
      lock: true,
      duration: getAnimationDuration(actor, defeatState, 0.6),
    });
  }

  function updateActorAnimation(actor, dt) {
    actor.animTime += dt;

    if (actor.animLocked) {
      actor.animLockRemaining = Math.max(0, actor.animLockRemaining - dt);
      if (actor.animLockRemaining <= 0) {
        const onEnd = actor.animOnEnd;
        actor.animOnEnd = null;
        actor.animLocked = false;
        if (onEnd) {
          onEnd(actor);
        }
        if (actor.animLocked) {
          return;
        }
        if (actor.dying) {
          if (actor.kind === "enemy") {
            actor.remove = true;
          } else {
            const duration = getAnimationDuration(actor, "death", 0.1);
            actor.animState = "death";
            actor.animTime = Math.max(0, duration - 0.0001);
          }
          return;
        }
        actor.animState = defaultAnimationState(actor);
        actor.animTime = 0;
      }
      return;
    }

    if (actor.dying) {
      const deathDuration = getAnimationDuration(actor, "death", 0.1);
      actor.animState = "death";
      actor.animTime = Math.min(
        actor.animTime,
        Math.max(0, deathDuration - 0.0001),
      );
      return;
    }

    const desiredState = defaultAnimationState(actor);
    if (desiredState !== actor.animState) {
      actor.animState = desiredState;
      actor.animTime = 0;
    }

    const duration = getAnimationDuration(actor, actor.animState, 0.75);
    if (duration > 0 && actor.animTime >= duration) {
      if (actor.animState === "stageOneIdle") {
        actor.animTime = actor.loopStageOneIdle
          ? actor.animTime % duration
          : Math.min(actor.animTime, duration * 2 - 0.0001);
      } else {
        actor.animTime %= duration;
      }
    }
  }

  function isoToScreen(x, y) {
    if (isRailStage()) {
      const stage = state.stage;
      const metrics = getRailProjectionMetrics();
      const depthRatio = clamp(
        (y - stage.laneMin) / (stage.laneMax - stage.laneMin),
        0,
        1,
      );
      return {
        x: metrics.marginLeft + (x - stage.cameraX) * metrics.pixelsPerUnit,
        y: metrics.floorTop + depthRatio * metrics.floorHeight,
      };
    }

    const originX = state.viewport.width * 0.5;
    const originY = Math.max(92, state.viewport.height * 0.18);
    return {
      x: originX + (x - y) * (TILE_W / 2),
      y: originY + (x + y) * (TILE_H / 2),
    };
  }

  function worldDirToScreenDir(dir) {
    if (isRailStage()) {
      return normalize(dir.x, dir.y * 0.92);
    }
    return normalize(
      (dir.x - dir.y) * (TILE_W / 2),
      (dir.x + dir.y) * (TILE_H / 2),
    );
  }

  function screenDirToWorldDir(x, y) {
    if (isRailStage()) {
      return normalize(x, y * 1.08);
    }
    return normalize(x / TILE_W + y / TILE_H, y / TILE_H - x / TILE_W);
  }

  function createPlayer(classKey) {
    const def = getClassDef(classKey);
    const spawnY =
      state.stage?.mode === "rail"
        ? lerp(state.stage.laneMin, state.stage.laneMax, 0.54)
        : MAP_H / 2;
    return {
      kind: "player",
      defKey: classKey,
      x: state.stage?.mode === "rail" ? 2.9 : MAP_W / 2,
      y: spawnY,
      vx: 0,
      vy: 0,
      radius: def.stats.radius,
      facing: { x: 1, y: 0 },
      hp: def.stats.hp,
      maxHp: def.stats.hp,
      moveSpeed: def.stats.moveSpeed,
      basicCooldown: 0,
      specialCooldown: 0,
      specialMaxCooldown: def.stats.specialCooldown,
      jumpActive: false,
      jumpElapsed: 0,
      jumpDuration: 0.52,
      jumpCooldown: 0,
      jumpPeak: 34,
      specialCharging: false,
      specialChargeTime: 0,
      specialChargeMax: 1.35,
      coins: 0,
      crystals: 0,
      crystalMax: 6,
      transformActive: false,
      transformTime: 0,
      transformDuration: 10,
      invuln: 0,
      bob: 0,
      flash: 0,
      specialReadyAnnounced: true,
      visualFacing: "right",
      animState: "idle",
      animTime: 0,
      animLocked: false,
      animLockRemaining: 0,
      animOnEnd: null,
      dying: false,
      remove: false,
    };
  }

  function createEnemy(enemyKey, x, y) {
    const def = getEnemyDef(enemyKey);
    return {
      kind: "enemy",
      defKey: enemyKey,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: def.stats.radius,
      facing: { x: -1, y: 0 },
      hp:
        def.stats.hp +
        Math.max(0, state.wave - 1) * (enemyKey === "brute" ? 5 : 3),
      maxHp:
        def.stats.hp +
        Math.max(0, state.wave - 1) * (enemyKey === "brute" ? 5 : 3),
      moveSpeed: def.stats.moveSpeed + Math.max(0, state.wave - 1) * 0.02,
      attackCooldown: 0,
      attackCooldownBase: def.stats.attackCooldown || 0,
      specialCooldown: def.stats.specialCooldown || 0,
      specialCooldownBase: def.stats.specialCooldown || 0,
      phaseLevel: 0,
      projectileSpeedScale: 1,
      fireStrikeProjectileSpeedScale: 1,
      fireStrikeVolleyCount: 1,
      fireStrikeSpread: 0,
      fireStrikeRadiusScale: 1,
      fireStrikeDamageScale: 1,
      fireStrikeVisualScale: 1,
      fireStrikeTrailScale: 1,
      damage: def.stats.damage,
      filterOverride: null,
      effectColorOverride: null,
      empoweredByReeana: false,
      summonedByReeana: false,
      summonTriggered: false,
      summonWaveActive: false,
      summonRecallAt: 0,
      summonRecallUsed: false,
      summonTotalCount: 0,
      summonHoldX: null,
      summonHoldY: null,
      summonSpawnRemaining: 0,
      summonSpawnTimer: 0,
      summonSpawnInterval: 0,
      summonBatchSize: 0,
      summonBatchIndex: 0,
      summonEntryTargetX: null,
      summonEntryTargetY: null,
      summonIntroActive: false,
      rockThrower: false,
      rockThrowMinRange: 0,
      rockThrowMaxRange: 0,
      rockThrowSpeed: 0,
      rockThrowDamage: 0,
      rockThrowScale: 1,
      empowerFxTimer: 0,
      loopStageOneIdle: false,
      afterimages: [],
      afterimageTimer: 0,
      flashStepActive: false,
      flashStepFrom: null,
      flashStepTo: null,
      flashStepDuration: 0,
      flashStepElapsed: 0,
      flashStepCooldown: Infinity,
      flashStepCooldownMin: 0,
      flashStepCooldownMax: 0,
      flashStepIdleRemaining: 0,
      flashStepIdleMin: 0.12,
      flashStepIdleMax: 0.24,
      bob: Math.random() * Math.PI * 2,
      flash: 0,
      visualFacing: "left",
      animState: "idle",
      animTime: 0,
      animLocked: false,
      animLockRemaining: 0,
      animOnEnd: null,
      dying: false,
      remove: false,
    };
  }

  function createReeanaDefeatSceneActor(source = null) {
    const fallbackX = state.player
      ? state.player.x + 1.18
      : state.stage?.pauseMinX
        ? state.stage.pauseMinX + state.stage.visibleWidth * 0.58
        : 7.6;
    const fallbackY = state.player
      ? clampWorldY(state.player.y + 0.02)
      : state.stage
        ? lerp(state.stage.laneMin, state.stage.laneMax, 0.54)
        : 5.2;
    const actor = createEnemy(
      "reeanaZu",
      source?.x ?? fallbackX,
      source?.y ?? fallbackY,
    );
    actor.phaseLevel = source?.phaseLevel || 0;
    const defeatState =
      isReeanaStageOne(actor) && hasAnimation(actor, "stageOneFell")
        ? "stageOneFell"
        : "death";
    const deathDuration = getAnimationDuration(actor, defeatState, 1.6);

    actor.vx = 0;
    actor.vy = 0;
    actor.hp = 0;
    actor.flash = 0;
    actor.facing = source?.facing ? { ...source.facing } : { x: -1, y: 0 };
    actor.visualFacing = source?.visualFacing || "left";
    actor.animState = defeatState;
    actor.animTime = Math.max(0, deathDuration - 0.0001);
    actor.animLocked = true;
    actor.animLockRemaining = deathDuration;
    actor.animOnEnd = null;
    actor.dying = true;
    actor.remove = false;
    actor.sceneRole = "defeatedReeana";
    actor.sceneMode = "kneel";
    actor.sceneModeAge = 0;
    actor.sceneLoopTime = 0;
    actor.sceneTransformed = isReeanaStageOne(actor);

    return actor;
  }

  function createReeanaEndingVictoryEffect(source = null) {
    const actor = createReeanaDefeatSceneActor(source);
    actor.phaseLevel = Math.max(1, actor.phaseLevel || 0);
    actor.sceneTransformed = true;
    actor.animState =
      hasAnimation(actor, "stageOneFell") ? "stageOneFell" : actor.animState;
    const finalPoseDuration = getAnimationDuration(actor, actor.animState, 1.6);
    actor.animTime = Math.max(0, finalPoseDuration - 0.0001);
    actor.animLocked = true;
    actor.animLockRemaining = finalPoseDuration;
    actor.animOnEnd = null;
    const audioSequence = {
      audioPlan: "reeanaTransformation",
      duration: 6.2,
      age: 0,
      audioFired: {},
    };
    const snapTime = getDialogueTransitionEventTime(audioSequence, "snap") ?? 3.55;
    const explodeTime = getDialogueTransitionEventTime(audioSequence, "explode") ?? 5.18;
    const powerIdleTime = getDialogueTransitionEventTime(audioSequence, "powerIdle") ?? 5.3;
    // Match the ending blast timing to the actual explosion clip length.
    const explosionAudioDuration = 2.600635;
    const spoilerScreamDuration = 6.633968;
    const spoilerTeaseDuration =
      CUTSCENE_ANIMATIONS.reeanaStageTwoTease.frameCount /
      CUTSCENE_ANIMATIONS.reeanaStageTwoTease.fps;
    const spoilerSecondLoopDuration =
      CUTSCENE_ANIMATIONS.reeanaStageTwoFinalLoop.frameCount /
      CUTSCENE_ANIMATIONS.reeanaStageTwoFinalLoop.fps;
    const spoilerFinalLoopDelay = Math.max(0.9, spoilerTeaseDuration + 0.06);
    const spoilerTextDelay = spoilerScreamDuration;
    const spoilerTextTypeDuration = 2.2;
    const spoilerEscapeLoopDelay = Math.max(
      spoilerTextDelay + spoilerTextTypeDuration + 0.9,
      spoilerFinalLoopDelay + spoilerSecondLoopDuration * 2,
    );
    const spoilerEscapeFadeStepDuration = 0.12;
    const spoilerEscapeFadeDuration = spoilerEscapeFadeStepDuration * 100;
    const explosionEndTime = explodeTime + explosionAudioDuration;
    const sequenceEndTime = Math.max(powerIdleTime, explosionEndTime);
    const explosionPeakTime = Math.min(
      sequenceEndTime,
      explodeTime + 0.18,
    );

    return {
      type: "reeanaEndingVictory",
      age: 0,
      duration: Infinity,
      actor,
      audioSequence,
      fadeStart: Math.max(0.18, snapTime - 0.08),
      fadeDuration: Math.max(1.4, sequenceEndTime + 0.18 - (snapTime - 0.08)),
      flashStart: explodeTime,
      flashPeak: Math.max(explodeTime + 0.01, explosionPeakTime),
      flashEnd: explosionEndTime,
      creditsDelay: sequenceEndTime + 0.58,
      creditsScrollSpeed: 34,
      creditsDanceIntroDelay: 0.84,
      creditsDanceWalkDuration: 1.48,
      creditsDanceTransformDuration:
        CUTSCENE_ANIMATIONS.reeanaTransformRise.frameCount /
        CUTSCENE_ANIMATIONS.reeanaTransformRise.fps,
      creditsFadeOutDuration: 1.4,
      spoilerRevealDelay: 0.14,
      spoilerRevealDuration: 1.36,
      spoilerLaughDelay: 0.34,
      spoilerLaughBaseVolume: 0.42,
      spoilerLaughFadeStep: 0.25,
      spoilerLaughMaxCycles: 4,
      spoilerLaughPlaybackRate: 1.12,
      spoilerFinalLoopDelay,
      spoilerEscapeLoopDelay,
      spoilerEscapeFadeStepDuration,
      spoilerEscapeFadeDuration,
      spoilerTextDelay,
      spoilerTextTypeDuration,
      spoilerGameOverDelay: spoilerEscapeLoopDelay + spoilerEscapeFadeDuration + 0.4,
      fadeAudioStopAt: sequenceEndTime + 0.04,
      musicStartAt: sequenceEndTime + 0.16,
      restartPromptAt: sequenceEndTime + 4.1,
      audioStopped: false,
      musicStarted: false,
      spoilerScreamPlayed: false,
      spoilerLaughStarted: false,
      spoilerLaughFinished: false,
      spoilerLaughCycle: -1,
      spoilerLaughCycleStartVolume: 0,
      spoilerLaughCycleEndVolume: 0,
      creditsCameraTargetX: null,
      creditsCameraCentered: false,
      particleTimer: 0,
    };
  }

  function createReeanaSummonSceneActor(source) {
    const actor = createEnemy(
      "reeanaZu",
      source?.x ?? state.stage?.endX ?? 0,
      source?.y ??
        (state.stage
          ? lerp(state.stage.laneMin, state.stage.laneMax, 0.5)
          : 5.2),
    );
    configureReeanaBossPhase(actor, 1);
    actor.vx = 0;
    actor.vy = 0;
    actor.hp = source?.hp ?? actor.hp;
    actor.maxHp = source?.maxHp ?? actor.maxHp;
    actor.facing = source?.facing ? { ...source.facing } : { x: -1, y: 0 };
    actor.visualFacing = source?.visualFacing || "left";
    actor.sceneRole = "summonReeana";
    actor.sceneMode = "summonCall";
    actor.sceneModeAge = 0;
    actor.sceneLoopTime = 0;
    actor.sceneTransformed = true;
    actor.animState = "stageOneCharge";
    actor.animTime = 0;
    actor.loopStageOneIdle = true;
    return actor;
  }

  function createReeanaIntroSceneActor(source = null) {
    const actor = createEnemy(
      "reeanaZu",
      source?.x ??
        (state.stage?.endX
          ? clamp(state.stage.endX - 0.2, state.stage.pauseMinX + 2.6, state.stage.endX)
          : 8.6),
      source?.y ??
        (state.player
          ? clampWorldY(state.player.y + 0.08)
          : state.stage
            ? lerp(state.stage.laneMin, state.stage.laneMax, 0.52)
            : 5.2),
    );
    configureReeanaBossPhase(actor, 0);
    actor.vx = 0;
    actor.vy = 0;
    actor.facing = source?.facing ? { ...source.facing } : { x: -1, y: 0 };
    actor.visualFacing = source?.visualFacing || "left";
    actor.sceneRole = "introReeana";
    actor.sceneWalkDuration =
      source?.sceneWalkDuration || REEANA_BASE_INTRO_WALK_IN_DURATION;
    actor.sceneMode = hasAnimation(actor, "move") ? "walkIn" : "idle";
    actor.sceneModeAge = 0;
    actor.sceneLoopTime = 0;
    actor.sceneTransformed = false;
    actor.animState = actor.sceneMode === "walkIn" ? "move" : "idle";
    actor.animTime = 0;
    actor.animLocked = false;
    actor.animLockRemaining = 0;
    actor.animOnEnd = null;
    return actor;
  }

  function createReeanaBaseIntroWalkEffect(dialogueKey) {
    if (!state.player || !state.stage) {
      return null;
    }

    const scene = BOSS_INTRO_DIALOGUES[dialogueKey];
    if (!scene?.lines?.length) {
      return null;
    }

    const stage = state.stage;
    const targetX = clamp(
      Math.max(stage.pauseMinX + 1.6, state.player.x + 2.35),
      stage.pauseMinX + 1.1,
      stage.endX + 1.05,
    );
    const targetY = lerp(stage.laneMin, stage.laneMax, 0.52);
    const startX = Math.max(stage.endX + 1.9, targetX + 2.6);
    const actor = createReeanaIntroSceneActor({
      x: startX,
      y: targetY,
      sceneWalkDuration: REEANA_BASE_INTRO_WALK_IN_DURATION,
    });

    actor.sceneStartX = startX;
    actor.sceneStartY = targetY;
    actor.sceneTargetX = targetX;
    actor.sceneTargetY = targetY;
    actor.sceneMode = hasAnimation(actor, "move") ? "walkIn" : "idle";
    actor.sceneModeAge = 0;
    actor.sceneLoopTime = 0;
    actor.animState = actor.sceneMode === "walkIn" ? "move" : "idle";
    actor.animTime = 0;

    return {
      type: "reeanaBaseIntroWalk",
      age: 0,
      walkDuration: REEANA_BASE_INTRO_WALK_IN_DURATION,
      idleHoldDuration: 0.6,
      duration: REEANA_BASE_INTRO_WALK_IN_DURATION + 0.6,
      actor,
      dialogueKey,
      musicTrack: scene.musicTrack || "reeanaBaseEncounter",
      calloutText: scene.lines[0]?.text || "What are you doing on my TURF!",
      calloutDuration: Math.min(4.8, REEANA_BASE_INTRO_WALK_IN_DURATION - 0.4),
      dialogueStartLineIndex: scene.lines.length > 1 ? 1 : 0,
      complete: false,
    };
  }

  function beginReeanaBaseBattle() {
    if (!state.player || !isRailStage() || !state.stage) {
      return false;
    }

    const stage = state.stage;
    stage.reeanaPhase = 0;
    stage.bossSpawned = false;
    stage.bossDefeated = false;
    stage.clearNotified = false;
    stage.bossPauseElapsed = Math.max(stage.bossPauseElapsed, 0.9);
    stage.bossIntroPlayed = true;
    state.projectiles = [];
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.x = clampWorldX(
      Math.min(state.player.x, stage.endX - 1.25),
      "player",
    );
    state.player.y = clampWorldY(state.player.y);

    const boss = spawnReeanaZuBoss({
      phaseLevel: 0,
      x: clamp(
        Math.max(stage.pauseMinX + 1.6, state.player.x + 2.35),
        stage.pauseMinX + 1.1,
        stage.endX + 1.05,
      ),
      y: clamp(
        state.player.y + 0.18,
        stage.laneMin + 0.18,
        stage.laneMax - 0.18,
      ),
    });

    if (!boss) {
      return false;
    }

    hideOverlay();
    setPhase("playing");
    state.cameraShake = Math.max(state.cameraShake, 0.18);
    return true;
  }

  function startReeanaEndingVictory(source = null) {
    if (!state.player || !state.stage || getReeanaEndingVictoryEffect()) {
      return false;
    }

    const effect = createReeanaEndingVictoryEffect(
      source || state.stage.bossDefeatSceneActor,
    );

    Object.keys(state.input).forEach((key) => setInput(key, false));
    state.jumpLatch = false;
    state.specialLatch = false;
    state.transformLatch = false;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.jumpActive = false;
    state.player.jumpElapsed = 0;
    state.player.specialCharging = false;
    state.player.specialChargeTime = 0;
    state.player.animLocked = false;
    state.player.animOnEnd = null;
    playActorAnimation(state.player, defaultAnimationState(state.player));
    state.projectiles = [];
    state.collectibles = [];
    state.enemies = [];
    state.particles = [];
    state.effects = state.effects.filter(
      (entry) => entry.type === "reeanaEndingVictory",
    );
    state.effects.push(effect);
    state.stage.bossDefeatSceneActor = effect.actor;
    stopAudioChannel("mage-special-charge");
    stopAudioChannel("reeana-charge");
    stopReeanaTransformationAudio();
    hideOverlay();
    setPhase("victory");
    syncDialogueTransitionAudio(effect.audioSequence);
    return true;
  }

  function isReeanaStageOne(actor) {
    return actor?.kind === "enemy" && actor.defKey === "reeanaZu" && actor.phaseLevel >= 1;
  }

  function getReeanaFireStrikePresentation(enemy, def = getEnemyDef("reeanaZu")) {
    if (isReeanaStageOne(enemy) && def.stageOneSpecialPresentation) {
      return def.stageOneSpecialPresentation;
    }
    return def.specialPresentation;
  }

  function getLiveReeanaSummonMinions() {
    return state.enemies.filter(
      (enemy) =>
        enemy.summonedByReeana &&
        !enemy.remove &&
        !enemy.dying,
    );
  }

  function empowerReeanaSummonMinion(enemy, index = 0, options = {}) {
    const def = getEnemyDef(enemy.defKey);
    const accent = index % 2 === 0 ? "#ff7ddd" : "#ff9df0";
    enemy.summonedByReeana = true;
    enemy.empoweredByReeana = true;
    enemy.hp = Math.round(enemy.maxHp * 1.5);
    enemy.maxHp = enemy.hp;
    enemy.moveSpeed *= 2;
    enemy.damage = Math.round(
      def.stats.damage * (enemy.defKey === "brute" ? 1.34 : 1.28),
    );
    enemy.attackCooldownBase = Math.max(
      0.4,
      def.stats.attackCooldown *
        (enemy.defKey === "scout" ? 0.72 : enemy.defKey === "brute" ? 0.82 : 0.78),
    );
    enemy.effectColorOverride = accent;
    enemy.filterOverride = `${
      def.render.filter && def.render.filter !== "none"
        ? `${def.render.filter} `
        : ""
    }brightness(1.24) saturate(1.62) hue-rotate(-12deg) drop-shadow(0 0 16px rgba(255,125,221,0.82)) drop-shadow(0 0 28px rgba(255,205,242,0.34))`;
    enemy.attackCooldown = 0.48 + index * 0.05;
    enemy.empowerFxTimer = 0.08 + Math.random() * 0.06;
    enemy.vx = -lerp(1.5, 2.3, Math.random());
    enemy.vy = (Math.random() - 0.5) * 0.18;
    if (Boolean(options.ranged)) {
      enemy.rockThrower = true;
      enemy.rockThrowMinRange = 2.9;
      enemy.rockThrowMaxRange = 8.4;
      enemy.rockThrowSpeed = 7.5;
      enemy.rockThrowDamage = Math.max(14, Math.round(enemy.damage * 0.84));
      enemy.rockThrowScale = 0.94;
      enemy.attackCooldown = Math.max(enemy.attackCooldown, 0.7 + (index % 2) * 0.1);
      enemy.attackCooldownBase = Math.max(0.56, enemy.attackCooldownBase * 0.9);
    }
  }

  function updateReeanaEmpoweredMinionFx(enemy, dt) {
    if (!enemy?.empoweredByReeana || enemy.remove || enemy.dying) {
      return;
    }

    enemy.empowerFxTimer = Math.max(0, (enemy.empowerFxTimer || 0) - dt);
    if (enemy.empowerFxTimer > 0) {
      return;
    }

    const color = enemy.effectColorOverride || "#ff8ce6";
    const spread = enemy.defKey === "brute" ? 0.3 : 0.22;
    spawnParticles(
      enemy.x + (Math.random() - 0.5) * spread,
      enemy.y + (Math.random() - 0.5) * spread,
      color,
      enemy.defKey === "brute" ? 2 : 1,
      enemy.defKey === "brute" ? 0.8 : 0.58,
    );
    if (Math.random() < 0.32) {
      spawnParticles(enemy.x, enemy.y, "#ffd8f4", 1, 0.42);
    }
    enemy.empowerFxTimer =
      (enemy.defKey === "brute" ? 0.14 : 0.1) + Math.random() * 0.08;
  }

  function updateReeanaSummonIntro(enemy, dt) {
    if (!enemy?.summonIntroActive) {
      return false;
    }

    const targetX = enemy.summonEntryTargetX ?? enemy.x;
    const targetY = enemy.summonEntryTargetY ?? enemy.y;
    const dx = targetX - enemy.x;
    const dy = targetY - enemy.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= 0.08) {
      enemy.summonIntroActive = false;
      enemy.x = targetX;
      enemy.y = targetY;
      enemy.vx *= 0.2;
      enemy.vy *= 0.2;
      updateActorAnimation(enemy, dt);
      return true;
    }

    const moveDir = normalize(dx || -1, dy);
    enemy.vx += moveDir.x * enemy.moveSpeed * dt * 5.2;
    enemy.vy += moveDir.y * enemy.moveSpeed * dt * 4.6;
    enemy.vx *= 0.84;
    enemy.vy *= 0.8;
    enemy.x = clampWorldX(enemy.x + enemy.vx * dt);
    enemy.y = clampWorldY(enemy.y + enemy.vy * dt);
    enemy.facing = moveDir;
    updateActorAnimation(enemy, dt);
    return true;
  }

  function spawnReeanaSummonWave(enemy, options = {}) {
    if (!state.stage || !isRailStage()) {
      return [];
    }

    const intro = Boolean(options.intro);
    const batchIndex = options.batchIndex || 0;
    const bounds = getWorldBounds();
    const offscreenMinX = state.stage.cameraX + state.stage.visibleWidth + 0.55;
    const specs = [
      { key: "scout", lane: 0.18, spawnOffset: 0.22, fieldOffset: 7.45 },
      { key: "raider", lane: 0.82, spawnOffset: 0.44, fieldOffset: 6.2 },
      { key: "brute", lane: 0.34, spawnOffset: 0.7, fieldOffset: 5.05 },
      { key: "raider", lane: 0.66, spawnOffset: 0.96, fieldOffset: 3.9 },
      { key: "brute", lane: 0.5, spawnOffset: 1.18, fieldOffset: 2.65 },
      { key: "scout", lane: 0.24, spawnOffset: 1.42, fieldOffset: 1.45, ranged: true },
    ];
    const count = Math.min(options.count || specs.length, specs.length);
    const spawned = specs.slice(0, count).map((spec, index) => {
      const waveOffset =
        batchIndex === 0
          ? 0
          : ((batchIndex + index) % 2 === 0 ? -0.035 : 0.035);
      const laneY = lerp(
        state.stage.laneMin,
        state.stage.laneMax,
        clamp(spec.lane + waveOffset, 0.08, 0.92),
      );
      const spawnOffsetX = spec.spawnOffset + batchIndex * 0.12;
      const offscreenSpawnX = clamp(
        offscreenMinX + spawnOffsetX,
        offscreenMinX + 0.05,
        bounds.maxX - 0.12,
      );
      const minion = createEnemy(
        spec.key,
        offscreenSpawnX,
        laneY,
      );
      const globalIndex = batchIndex * specs.length + index;
      empowerReeanaSummonMinion(minion, globalIndex, {
        ranged: spec.ranged === true,
      });
      minion.summonEntryTargetX = clamp(
        state.stage.pauseMinX + spec.fieldOffset - batchIndex * 0.18,
        state.stage.pauseMinX + 1.1,
        state.stage.endX - 0.75,
      );
      minion.summonEntryTargetY = laneY;
      minion.summonIntroActive = intro;
      state.enemies.push(minion);
      state.effects.push({
        type: "ring",
        x: minion.x,
        y: minion.y,
        age: 0,
        duration: 0.38,
        radius: minion.defKey === "brute" ? 1.45 : 1.1,
        color: minion.effectColorOverride || "#ff88e4",
      });
      spawnParticles(
        minion.x,
        minion.y,
        minion.effectColorOverride || "#ff88e4",
        minion.defKey === "brute" ? 16 : 12,
        minion.defKey === "brute" ? 3.7 : 3.1,
      );
      spawnParticles(
        minion.x,
        minion.y,
        "#ffd8f4",
        minion.defKey === "brute" ? 8 : 6,
        1.6,
      );
      return minion;
    });

    enemy.summonWaveActive = true;
    enemy.loopStageOneIdle = true;
    enemy.summonHoldX = clamp(
      state.stage.endX + 0.86,
      state.stage.pauseMinX + state.stage.visibleWidth * 0.74,
      state.stage.endX + 1.02,
    );
    enemy.summonHoldY = lerp(state.stage.laneMin, state.stage.laneMax, 0.52);
    enemy.flashStepActive = false;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.attackCooldown = Math.max(enemy.attackCooldown, 1.4);
    enemy.specialCooldown = Math.max(enemy.specialCooldown, 2.1);
    if (options.showBanner !== false) {
      state.effects.push({
        type: "banner",
        title: "Empowered Orcs",
        subtitle: "A supercharged pink-lit orc rush floods the lane.",
        age: 0,
        duration: 2.1,
      });
    }
    state.cameraShake = Math.max(
      state.cameraShake,
      options.showBanner === false ? 0.16 : 0.24,
    );
    return spawned;
  }

  function completeReeanaSummonWave(enemy) {
    if (!enemy || enemy.remove || enemy.dying) {
      return false;
    }

    stopAudioChannel("reeana-charge");
    if (state.stage) {
      state.stage.cameraX = clamp(state.stage.pauseMinX - 0.9, 0, state.stage.length);
    }
    if (!getLiveReeanaSummonMinions().length) {
      spawnReeanaSummonWave(enemy);
    }
    setPhase("playing");
    hideOverlay();
    updateHud();
    return true;
  }

  function startReeanaSummonDialogue(enemy, options = {}) {
    if (
      !enemy ||
      enemy.remove ||
      enemy.dying ||
      (enemy.summonTriggered && !options.force) ||
      !state.player ||
      !state.stage
    ) {
      return false;
    }

    const totalCount = Math.max(
      6,
      Math.round(options.totalCount ?? enemy.summonTotalCount ?? 24),
    );
    const batchSize = Math.max(
      1,
      Math.round(options.batchSize ?? enemy.summonBatchSize ?? 6),
    );

    if (!enemy.summonTriggered) {
      enemy.summonTriggered = true;
      enemy.summonRecallAt = state.time + 30;
      enemy.summonRecallUsed = false;
    }
    enemy.summonWaveActive = true;
    enemy.flashStepActive = false;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.summonHoldX = clamp(
      state.stage.endX + 0.86,
      state.stage.pauseMinX + state.stage.visibleWidth * 0.74,
      state.stage.endX + 1.02,
    );
    enemy.summonHoldY = lerp(state.stage.laneMin, state.stage.laneMax, 0.52);
    enemy.x = enemy.summonHoldX;
    enemy.y = enemy.summonHoldY;
    enemy.facing = normalize(state.player.x - enemy.x, state.player.y - enemy.y);
    enemy.attackCooldown = Math.max(enemy.attackCooldown, 1.8);
    enemy.specialCooldown = Math.max(enemy.specialCooldown, 2.4);
    enemy.loopStageOneIdle = true;
    enemy.summonTotalCount = totalCount;
    enemy.summonBatchSize = batchSize;
    enemy.summonBatchIndex = 0;
    enemy.summonSpawnRemaining = totalCount;
    enemy.summonSpawnInterval = 1.25;
    enemy.summonSpawnTimer = enemy.summonSpawnInterval;
    stopAudioChannel("reeana-charge");
    state.effects = state.effects.filter(
      (effect) =>
        effect.type !== "banner" &&
        effect.type !== "dialogueScene",
    );
    triggerSpecialPresentation(getEnemyDef("reeanaZu").summonPresentation, {
      force: true,
    });
    state.effects.push(
      createActorCalloutEffect(enemy, "ARISE MY MINIONS!", {
        duration: 2.8,
        textColor: "#fff6ff",
        accentColor: "#ff8fe7",
        glowColor: "#ffc8f3",
        bgColor: "rgba(17, 5, 15, 0.88)",
        outlineColor: "rgba(255, 219, 245, 0.96)",
        fontSize: 20,
        screenOffsetY: -126,
        rise: 28,
      }),
    );
    const summonChargeState =
      hasAnimation(enemy, "stageOneCharge") ? "stageOneCharge" : "charge";
    playActorAnimation(enemy, summonChargeState, {
      lock: true,
      duration: Math.min(0.72, getAnimationDuration(enemy, summonChargeState, 0.72)),
    });
    state.cameraShake = Math.max(state.cameraShake, 0.22);
    const initialBatchCount = Math.min(enemy.summonBatchSize, enemy.summonSpawnRemaining);
    spawnReeanaSummonWave(enemy, {
      intro: true,
      count: initialBatchCount,
      batchIndex: enemy.summonBatchIndex,
    });
    enemy.summonSpawnRemaining = Math.max(
      0,
      enemy.summonSpawnRemaining - initialBatchCount,
    );
    enemy.summonBatchIndex += 1;
    return true;
  }

  function queueReeanaAfterimage(
    enemy,
    opacity = 0.34,
    duration = 0.24,
    options = {},
  ) {
    if (!enemy || !state.assetsReady) {
      return;
    }

    const animation = getAnimation(
      enemy,
      options.animationState || enemy.animState,
    );
    if (!animation) {
      return;
    }

    const trailDirection = normalize(
      (enemy.flashStepTo?.x ?? enemy.x) - (enemy.flashStepFrom?.x ?? enemy.x),
      (enemy.flashStepTo?.y ?? enemy.y) - (enemy.flashStepFrom?.y ?? enemy.y),
    );

    enemy.afterimages.push({
      x: enemy.x,
      y: enemy.y,
      age: 0,
      duration,
      opacity,
      animation,
      frameIndex: getActorFrameIndex(enemy, animation),
      drawConfig: getAnimationDrawConfig(enemy, animation),
      vx:
        options.vx ??
        trailDirection.x * (enemy.flashStepActive ? 0.82 : 0.18) +
          enemy.vx * 0.08,
      vy:
        options.vy ??
        trailDirection.y * (enemy.flashStepActive ? 0.64 : 0.12) +
          enemy.vy * 0.08,
      targetX: enemy.x,
      targetY: enemy.y,
      lagStrength:
        options.lagStrength ??
        (enemy.flashStepActive ? lerp(3.6, 5.2, Math.random()) : 8.4),
      mergeStrength:
        options.mergeStrength ??
        (enemy.flashStepActive ? lerp(20, 28, Math.random()) : 34),
      dampingActive:
        options.dampingActive ?? lerp(0.82, 0.88, Math.random()),
      dampingMerge:
        options.dampingMerge ?? lerp(0.54, 0.68, Math.random()),
      mergeDelay:
        options.mergeDelay ??
        (enemy.flashStepActive ? lerp(0.05, 0.12, Math.random()) : 0),
      combineBias: options.combineBias ?? lerp(0.4, 1, Math.random()),
      filter:
        "brightness(1.28) saturate(0.86) hue-rotate(-10deg) drop-shadow(0 0 14px rgba(255,176,232,0.46))",
    });
    if (enemy.afterimages.length > 12) {
      enemy.afterimages.shift();
    }
  }

  function updateReeanaAfterimages(enemy, dt) {
    if (!enemy?.afterimages?.length) {
      return;
    }

    enemy.afterimages.forEach((afterimage) => {
      afterimage.age += dt;
      afterimage.targetX = enemy.x;
      afterimage.targetY = enemy.y;

      const mergePhase =
        !enemy.flashStepActive && afterimage.age >= (afterimage.mergeDelay || 0);
      const springStrength = mergePhase
        ? afterimage.mergeStrength
        : afterimage.lagStrength;
      const dx = afterimage.targetX - afterimage.x;
      const dy = afterimage.targetY - afterimage.y;

      afterimage.vx += dx * springStrength * dt;
      afterimage.vy += dy * springStrength * dt;

      const dampingFactor = Math.pow(
        mergePhase ? afterimage.dampingMerge : afterimage.dampingActive,
        dt * 60,
      );
      afterimage.vx *= dampingFactor;
      afterimage.vy *= dampingFactor;
      afterimage.x += afterimage.vx * dt;
      afterimage.y += afterimage.vy * dt;

      if (mergePhase && Math.hypot(dx, dy) < 0.1) {
        afterimage.age += dt * (1.1 + afterimage.combineBias * 0.8);
      }
    });
    enemy.afterimages = enemy.afterimages.filter(
      (afterimage) => afterimage.age < afterimage.duration,
    );
  }

  function configureReeanaBossPhase(enemy, phaseLevel = 0) {
    const def = getEnemyDef("reeanaZu");

    enemy.phaseLevel = phaseLevel;
    enemy.moveSpeed = def.stats.moveSpeed;
    enemy.attackCooldownBase = def.stats.attackCooldown;
    enemy.specialCooldownBase = def.stats.specialCooldown;
    enemy.projectileSpeedScale = 1;
    enemy.fireStrikeProjectileSpeedScale = 1;
    enemy.fireStrikeVolleyCount = 1;
    enemy.fireStrikeSpread = 0;
    enemy.fireStrikeRadiusScale = 1;
    enemy.fireStrikeDamageScale = 1;
    enemy.fireStrikeVisualScale = 1;
    enemy.fireStrikeTrailScale = 1;
    enemy.flashStepActive = false;
    enemy.flashStepFrom = null;
    enemy.flashStepTo = null;
    enemy.flashStepElapsed = 0;
    enemy.flashStepDuration = getAnimationDuration(enemy, "flashStep", 0.52);
    enemy.flashStepCooldown = Infinity;
    enemy.flashStepCooldownMin = 0;
    enemy.flashStepCooldownMax = 0;
    enemy.flashStepIdleRemaining = 0;
    enemy.flashStepIdleMin = 0.12;
    enemy.flashStepIdleMax = 0.24;
    enemy.afterimages = [];
    enemy.afterimageTimer = 0;

    if (phaseLevel >= 1) {
      enemy.hp = def.stats.hp * 3;
      enemy.maxHp = enemy.hp;
      enemy.moveSpeed = def.stats.moveSpeed * 2.18;
      enemy.attackCooldownBase = Math.max(0.72, def.stats.attackCooldown * 0.56);
      enemy.specialCooldownBase = Math.max(2.4, def.stats.specialCooldown * 0.54);
      enemy.projectileSpeedScale = 1.16;
      enemy.fireStrikeProjectileSpeedScale = 1.14;
      enemy.fireStrikeVolleyCount = 3;
      enemy.fireStrikeSpread = 0.34;
      enemy.fireStrikeRadiusScale = 1.42;
      enemy.fireStrikeDamageScale = 1.18;
      enemy.fireStrikeVisualScale = 1.34;
      enemy.fireStrikeTrailScale = 1.7;
      enemy.flashStepCooldown = 0.48;
      enemy.flashStepCooldownMin = 0.46;
      enemy.flashStepCooldownMax = 0.92;
      enemy.flashStepIdleMin = 0.1;
      enemy.flashStepIdleMax = 0.24;
    }
  }

  function pickReeanaFlashStepTarget(enemy, player) {
    const bounds = getWorldBounds();
    const minX =
      isRailStage() && state.stage?.section === "bossPause"
        ? state.stage.pauseMinX + 0.45
        : bounds.minX + 0.45;
    const maxX =
      isRailStage() && state.stage?.section === "bossPause"
        ? state.stage.endX + 1.1
        : bounds.maxX - 0.45;
    const minY = bounds.minY + 0.12;
    const maxY = bounds.maxY - 0.12;
    let bestTarget = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const flankSign = Math.random() < 0.5 ? -1 : 1;
      const target = {
        x: clamp(
          player.x + flankSign * lerp(1.2, 3.9, Math.random()),
          minX,
          maxX,
        ),
        y: clamp(
          player.y + (Math.random() - 0.5) * (maxY - minY) * 0.96,
          minY,
          maxY,
        ),
      };
      const spacingFromPlayer = distance(target, player);
      const spacingFromCurrent = distance(target, enemy);
      const laneOffset = Math.abs(target.y - player.y);
      const score =
        spacingFromCurrent * 0.78 + spacingFromPlayer * 0.54 + laneOffset * 0.3;

      if (
        spacingFromPlayer >= 1.65 &&
        spacingFromCurrent >= 1.2 &&
        score > bestScore
      ) {
        bestScore = score;
        bestTarget = target;
      }
    }

    return (
      bestTarget || {
        x: clamp(player.x + 2.1, minX, maxX),
        y: clamp(
          player.y + (Math.random() < 0.5 ? -0.5 : 0.5),
          minY,
          maxY,
        ),
      }
    );
  }

  function startReeanaFlashStep(enemy, player) {
    if (!enemy || !player || enemy.flashStepActive) {
      return;
    }

    const target = pickReeanaFlashStepTarget(enemy, player);
    enemy.flashStepActive = true;
    enemy.flashStepFrom = { x: enemy.x, y: enemy.y };
    enemy.flashStepTo = target;
    enemy.flashStepElapsed = 0;
    enemy.flashStepDuration = getAnimationDuration(enemy, "flashStep", 0.52);
    enemy.flashStepIdleRemaining = 0;
    enemy.afterimageTimer = 0;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.facing = normalize(target.x - enemy.x, target.y - enemy.y);
    enemy.animLocked = false;
    enemy.animLockRemaining = 0;
    enemy.animOnEnd = null;
    enemy.animState = "flashStep";
    enemy.animTime = 0;

    queueReeanaAfterimage(enemy, 0.26, 0.42, {
      lagStrength: 2.6,
      mergeStrength: 32,
      mergeDelay: 0.08,
      combineBias: 0.9,
    });
    queueReeanaAfterimage(enemy, 0.18, 0.48, {
      vx: -enemy.facing.x * 0.36,
      vy: -enemy.facing.y * 0.18,
      lagStrength: 2.2,
      mergeStrength: 34,
      mergeDelay: 0.12,
      combineBias: 1,
    });
    state.effects.push({
      type: "ring",
      x: enemy.x,
      y: enemy.y,
      age: 0,
      duration: 0.22,
      radius: 1.1,
      color: "#ffc8f0",
    });
    spawnParticles(enemy.x, enemy.y, "#ff93d6", 8, 2.4);
    spawnParticles(enemy.x, enemy.y, "#ffd59f", 6, 2.1);
    playReeanaCue("transformSnap", {
      key: "reeana-flash-step",
      cooldown: 0.08,
      volume: 0.38,
      playbackRate: 1.06 + Math.random() * 0.08,
    });
  }

  function updateReeanaFlashStep(enemy, dt) {
    if (!enemy.flashStepActive || !enemy.flashStepFrom || !enemy.flashStepTo) {
      return;
    }

    const previousX = enemy.x;
    const previousY = enemy.y;
    enemy.flashStepElapsed = Math.min(
      enemy.flashStepDuration,
      enemy.flashStepElapsed + dt,
    );
    const ratio = clamp(
      enemy.flashStepElapsed / Math.max(enemy.flashStepDuration, 0.0001),
      0,
      1,
    );
    const eased = 1 - Math.pow(1 - ratio, 4);

    enemy.x = lerp(enemy.flashStepFrom.x, enemy.flashStepTo.x, eased);
    enemy.y = lerp(enemy.flashStepFrom.y, enemy.flashStepTo.y, eased);
    enemy.vx = (enemy.x - previousX) / Math.max(dt, 0.0001);
    enemy.vy = (enemy.y - previousY) / Math.max(dt, 0.0001);
    enemy.facing = normalize(
      enemy.flashStepTo.x - enemy.flashStepFrom.x,
      enemy.flashStepTo.y - enemy.flashStepFrom.y,
    );

    enemy.afterimageTimer -= dt;
    while (enemy.afterimageTimer <= 0) {
      queueReeanaAfterimage(enemy, 0.42, 0.4, {
        lagStrength: lerp(2.8, 4.4, Math.random()),
        mergeStrength: lerp(24, 32, Math.random()),
        mergeDelay: lerp(0.05, 0.14, Math.random()),
        combineBias: lerp(0.45, 1.05, Math.random()),
      });
      enemy.afterimageTimer += 0.03;
    }

    if (ratio < 1) {
      return;
    }

    enemy.flashStepActive = false;
    enemy.flashStepFrom = null;
    enemy.flashStepTo = null;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.flashStepCooldown = lerp(
      enemy.flashStepCooldownMin,
      enemy.flashStepCooldownMax,
      Math.random(),
    );
    enemy.flashStepIdleRemaining = lerp(
      enemy.flashStepIdleMin,
      enemy.flashStepIdleMax,
      Math.random(),
    );
    enemy.afterimages.forEach((afterimage) => {
      afterimage.mergeDelay = Math.min(afterimage.mergeDelay || 0, 0.02);
      afterimage.mergeStrength = Math.max(afterimage.mergeStrength || 0, 38);
      afterimage.duration = Math.max(afterimage.duration, afterimage.age + 0.22);
    });
    queueReeanaAfterimage(enemy, 0.34, 0.28, {
      lagStrength: 8,
      mergeStrength: 42,
      mergeDelay: 0,
      combineBias: 1.15,
    });
    queueReeanaAfterimage(enemy, 0.22, 0.24, {
      vx: -enemy.facing.x * 0.18,
      vy: -enemy.facing.y * 0.1,
      lagStrength: 7.2,
      mergeStrength: 40,
      mergeDelay: 0,
      combineBias: 1,
    });
    state.effects.push({
      type: "burst",
      x: enemy.x,
      y: enemy.y,
      age: 0,
      duration: 0.2,
      radius: 1.2,
      color: "#ffb2ea",
    });
    spawnParticles(enemy.x, enemy.y, "#ff97db", 10, 2.5);
  }

  function spawnReeanaZuBoss(options = {}) {
    if (!isRailStage() || !state.stage || (state.stage.bossSpawned && !options.force)) {
      return null;
    }

    const phaseLevel = options.phaseLevel ?? state.stage.reeanaPhase ?? 0;
    const boss = createEnemy(
      "reeanaZu",
      options.x ?? state.stage.endX + 2.15,
      options.y ?? lerp(state.stage.laneMin, state.stage.laneMax, 0.5),
    );
    const def = getEnemyDef("reeanaZu");
    configureReeanaBossPhase(boss, phaseLevel);

    if (phaseLevel >= 1) {
      boss.attackCooldown = Math.max(0.54, boss.attackCooldownBase * 0.92);
      boss.specialCooldown = Math.max(1.8, boss.specialCooldownBase * 0.84);
      const focusX = state.player ? state.player.x : boss.x - 1;
      const focusY = state.player ? state.player.y : boss.y;
      boss.facing = normalize(focusX - boss.x, focusY - boss.y);
    } else {
      boss.attackCooldown = 1.1;
      boss.specialCooldown = Math.max(2.7, def.stats.specialCooldown * 0.72);
      boss.vx = -0.9;
      if (hasAnimation(boss, "entrance")) {
        const entranceDuration = getAnimationDuration(boss, "entrance", 1.05);
        playActorAnimation(boss, "entrance", {
          lock: true,
          duration: entranceDuration,
        });
        boss.attackCooldown = Math.max(
          boss.attackCooldown,
          entranceDuration + 0.35,
        );
        boss.specialCooldown = Math.max(
          boss.specialCooldown,
          entranceDuration + 1.2,
        );
      }
    }

    state.stage.bossSpawned = true;
    state.stage.bossDefeated = false;
    state.stage.reeanaPhase = phaseLevel;
    state.enemies.push(boss);
    state.effects.push({
      type: "banner",
      title: phaseLevel >= 1 ? "Reeana Stage 1" : "Mini Boss",
      subtitle:
        phaseLevel >= 1
          ? "Her flash-step pressure surges across the arena."
          : "Reeana Zu, Mistress of Darkness",
      age: 0,
      duration: phaseLevel >= 1 ? 2.4 : 2.2,
    });
    if (phaseLevel >= 1) {
      state.effects.push({
        type: "ring",
        x: boss.x,
        y: boss.y,
        age: 0,
        duration: 0.28,
        radius: 1.4,
        color: "#ffb8ec",
      });
    }
    state.cameraShake = Math.max(state.cameraShake, phaseLevel >= 1 ? 0.24 : 0.18);
    return boss;
  }

  function resumeReeanaStageBattle(phaseLevel = 1) {
    if (!state.player || !isRailStage() || !state.stage) {
      return false;
    }

    const stage = state.stage;
    stopReeanaTransformationAudio();
    stopMusic();
    stage.reeanaPhase = phaseLevel;
    stage.bossSpawned = false;
    stage.bossDefeated = false;
    stage.bossIntroPlayed = true;
    stage.clearNotified = false;
    stage.bossPauseElapsed = 0.9;
    stage.bossDefeatSceneActor = null;
    state.projectiles = [];
    state.effects = state.effects.filter((effect) => effect.type !== "specialCutIn");
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.x = clampWorldX(Math.min(state.player.x, stage.endX - 1.25), "player");
    state.player.y = clampWorldY(state.player.y);
    setPhase("playing");
    hideOverlay();

    const boss = spawnReeanaZuBoss({
      phaseLevel,
      x: clamp(
        Math.max(stage.pauseMinX + 1.8, state.player.x + 2.5),
        stage.pauseMinX + 1.1,
        stage.endX + 1.05,
      ),
      y: clamp(
        state.player.y + 0.18,
        stage.laneMin + 0.18,
        stage.laneMax - 0.18,
      ),
    });

    if (!boss) {
      return false;
    }

    boss.flashStepCooldown = 0.28;
    boss.flashStepIdleRemaining = 0.16;
    boss.attackCooldown = Math.max(0.46, boss.attackCooldownBase * 0.76);
    boss.specialCooldown = Math.max(1.6, boss.specialCooldownBase * 0.8);
    state.cameraShake = Math.max(state.cameraShake, 0.22);
    updateHud();
    return true;
  }

  function updateDebugUrl(debugState = "") {
    if (!window.history?.replaceState) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    params.set("hero", state.selectedClass || bootSelectedClass);
    if (debugState) {
      params.set("debug", debugState);
    } else {
      params.delete("debug");
    }

    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", nextUrl);
  }

  function startDebugScene(debugState, options = {}) {
    const debugClass = state.selectedClass || bootSelectedClass;
    if (options.syncUrl) {
      updateDebugUrl(debugState);
    }

    if (debugState === "reeana-transform") {
      resetRun(debugClass);
      state.effects = state.effects.filter((effect) => effect.type !== "banner");
      hideOverlay();

      if (!state.player || !isRailStage()) {
        return;
      }

      state.player.x = 6.2;
      state.player.y = lerp(state.stage.laneMin, state.stage.laneMax, 0.54);
      state.player.vx = 0;
      state.player.vy = 0;
      state.stage.section = "bossPause";
      state.stage.spawnTimer = Infinity;
      state.stage.bossSpawned = true;
      state.stage.bossDefeated = true;
      state.stage.clearNotified = true;
      state.stage.cameraX = clamp(state.stage.pauseMinX - 0.9, 0, state.stage.length);
      startBossDefeatDialogue(state.player.defKey);

      const effect = getDialogueSceneEffect();
      const transitionIndex = effect?.lines.findIndex((line) => line.transitionAfter);
      if (effect && transitionIndex >= 0) {
        effect.lineIndex = transitionIndex;
        effect.visibleChars = effect.lines[transitionIndex].text.length;
        effect.charProgress = effect.visibleChars;
        effect.transition = {
          ...effect.lines[transitionIndex].transitionAfter,
          age: effect.lines[transitionIndex].transitionAfter.duration * 0.58,
        };
      }

      updateHud();
      return;
    }

    if (debugState === "reeana-dialogue") {
      resetRun(debugClass);
      state.effects = state.effects.filter((effect) => effect.type !== "banner");
      hideOverlay();

      if (!state.player || !isRailStage()) {
        return;
      }

      state.player.x = 6.2;
      state.player.y = lerp(state.stage.laneMin, state.stage.laneMax, 0.54);
      state.player.vx = 0;
      state.player.vy = 0;
      state.stage.section = "bossPause";
      state.stage.spawnTimer = Infinity;
      state.stage.bossSpawned = true;
      state.stage.bossDefeated = true;
      state.stage.clearNotified = true;
      state.stage.cameraX = clamp(state.stage.pauseMinX - 0.9, 0, state.stage.length);
      startBossDefeatDialogue(state.player.defKey);
      updateHud();
      return;
    }

    if (
      debugState === "mage-skyfall" ||
      debugState === "mage-skyfall-charge" ||
      debugState === "mage-skyfall-impact"
    ) {
      resetRun("mage");
      state.effects = state.effects.filter((effect) => effect.type !== "banner");
      hideOverlay();

      if (!state.player || !isRailStage() || !state.stage) {
        return;
      }

      state.player.x = 6;
      state.player.y = lerp(state.stage.laneMin, state.stage.laneMax, 0.54);
      state.player.vx = 0;
      state.player.vy = 0;
      state.player.facing = { x: 1, y: 0 };
      state.stage.spawnTimer = Infinity;
      const clusterX = state.player.x + 2.55;
      const clusterY = state.player.y + 0.04;
      const previewEnemies = [
        { key: "raider", x: clusterX - 0.18, y: clusterY - 0.28 },
        { key: "scout", x: clusterX + 0.36, y: clusterY + 0.12 },
        { key: "brute", x: clusterX + 0.72, y: clusterY - 0.08 },
        { key: "raider", x: clusterX + 0.16, y: clusterY + 0.34 },
      ].map((spec) =>
        createEnemy(
          spec.key,
          clampWorldX(spec.x),
          clampWorldY(spec.y),
        ),
      );
      previewEnemies.forEach((enemy) => {
        enemy.attackCooldown = Infinity;
        enemy.specialCooldown = Infinity;
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.facing = { x: -1, y: 0 };
      });
      state.enemies = previewEnemies;
      state.stage.cameraX = clamp(
        clusterX - state.stage.visibleWidth * 0.46,
        0,
        state.stage.length,
      );
      castMageSpecialAttack(1);
      if (debugState === "mage-skyfall") {
        updateHud();
        return;
      }

      if (debugState === "mage-skyfall-charge") {
        state.effects = state.effects.filter(
          (effect) => effect.type !== "specialCutIn",
        );
        const lightningEffect = state.effects.find(
          (effect) => effect.type === "lightningMark",
        );
        if (lightningEffect) {
          lightningEffect.age = Math.min(
            lightningEffect.delay - 0.12,
            Math.max(
              lightningEffect.cutInDuration + 0.24,
              lightningEffect.delay * 0.82,
            ),
          );
          state.uiShake = Math.max(state.uiShake, 0.12);
          state.cameraShake = Math.max(state.cameraShake, 0.04);
        }
        updateHud();
        return;
      }

      state.effects = state.effects.filter(
        (effect) => effect.type !== "specialCutIn" && effect.type !== "castCircle",
      );
      const lightningEffect = state.effects.find(
        (effect) => effect.type === "lightningMark",
      );
      if (lightningEffect) {
        const struckEnemies = collectEnemiesInCircle(
          lightningEffect.x,
          lightningEffect.y,
          lightningEffect.radius,
        );
        lightningEffect.triggered = true;
        lightningEffect.age = lightningEffect.delay + 0.02;
        lightningEffect.explosionAge = 0.08;
        lightningEffect.chainTargets = struckEnemies.map((hit, index) => ({
          x: hit.enemy.x,
          y: hit.enemy.y,
          seed: lightningEffect.seed + index * 0.58 + Math.random() * 0.21,
        }));
        state.cameraShake = Math.max(
          state.cameraShake,
          0.22 * (lightningEffect.intensity || 1),
        );
        state.uiShake = Math.max(
          state.uiShake,
          lightningEffect.uiShake || 0.64 * (lightningEffect.intensity || 1),
        );
      }
      updateHud();
      return;
    }

    if (
      debugState !== "reeana-charge" &&
      debugState !== "reeana-charge-nocutin"
    ) {
      return;
    }

    resetRun(debugClass);
    state.effects = state.effects.filter((effect) => effect.type !== "banner");
    hideOverlay();

    if (!state.player || !isRailStage()) {
      return;
    }

    state.player.x = 6.2;
    state.player.y = lerp(state.stage.laneMin, state.stage.laneMax, 0.54);
    state.stage.section = "bossPause";
    state.stage.spawnTimer = Infinity;
    state.stage.bossSpawned = true;

    const boss = createEnemy(
      "reeanaZu",
      state.player.x + 1.35,
      lerp(state.stage.laneMin, state.stage.laneMax, 0.5),
    );
    boss.attackCooldown = Infinity;
    boss.specialCooldown = Infinity;
    boss.vx = 0;
    boss.vy = 0;
    boss.facing = { x: -1, y: 0 };

    const chargeDuration = getAnimationDuration(boss, "charge", 0.95);
    playActorAnimation(boss, "charge", {
      lock: true,
      duration: chargeDuration,
    });
    boss.animTime = chargeDuration * 0.58;
    boss.animLockRemaining = chargeDuration * 0.42;

    state.enemies = [boss];
    state.stage.cameraX = clamp(boss.x - 3.1, 0, state.stage.length);
    if (debugState === "reeana-charge") {
      triggerSpecialPresentation(getEnemyDef("reeanaZu").specialPresentation);
    }
    updateHud();
  }

  function startBootDebugScene() {
    startDebugScene(bootDebugState);
  }

  function resetRun(classKey) {
    stopAudioChannel("mage-special-charge");
    stopAudioChannel("reeana-charge");
    state.stage = createRailStageState();
    state.player = createPlayer(classKey);
    state.enemies = [];
    state.projectiles = [];
    state.collectibles = [];
    state.effects = [];
    state.particles = [];
    state.score = 0;
    state.cameraShake = 0;
    state.uiShake = 0;
    state.jumpLatch = false;
    state.specialLatch = false;
    state.transformLatch = false;
    syncUiShake();
    state.wave = 1;
    state.spawnRemaining = 0;
    state.spawnTimer = state.stage.spawnTimer;
    state.effects.push({
      type: "banner",
      title: "RUN right >",
      subtitle: "The Hoarde is behind you !",
      centered: true,
      age: 0,
      duration: 2.1,
    });
    setPhase("playing");
    hideOverlay();
    updateHud();

    if (classKey === "mage") {
      playMageCue("start", {
        key: "mage-start",
        cooldown: 0.8,
        volume: 0.72,
      });
    }
  }

  function prepareNextWave() {
    state.wave += 1;
    state.spawnRemaining = Math.min(14, 4 + state.wave * 2);
    state.spawnTimer = 0.55;
    state.effects.push({
      type: "banner",
      title: `Wave ${state.wave}`,
      subtitle:
        state.wave === 1
          ? "Orcs breach the crypt."
          : "The warband presses deeper.",
      age: 0,
      duration: 1.8,
    });

    if (
      state.player?.defKey === "mage" &&
      state.wave > 1 &&
      state.wave % 5 === 0
    ) {
      playMageCue("milestone", {
        key: "mage-milestone",
        cooldown: 1.4,
        volume: 0.62,
      });
    }
  }

  function spawnEnemy(options = {}) {
    if (isRailStage()) {
      const progress = getStageProgress();
      const side = options.side || "right";
      const roll = Math.random();
      let enemyKey = "raider";
      if (side === "left") {
        if (roll > 0.82) {
          enemyKey = "brute";
        } else if (roll > 0.42) {
          enemyKey = "scout";
        }
      } else if (progress > 0.68 && roll > 0.56) {
        enemyKey = "brute";
      } else if (progress > 0.24 && roll > 0.32) {
        enemyKey = "scout";
      }

      const enemy = createEnemy(
        enemyKey,
        side === "left"
          ? state.stage.cameraX - 1.8 - Math.random() * 2.8
          : state.stage.cameraX +
              state.stage.visibleWidth +
              1.8 +
              Math.random() * 2.8,
        lerp(state.stage.laneMin, state.stage.laneMax, Math.random()),
      );

      if (
        side === "left" &&
        enemyKey !== "brute" &&
        (enemyKey === "scout" || Math.random() < 0.44)
      ) {
        enemy.rockThrower = true;
        enemy.rockThrowMinRange = enemyKey === "scout" ? 2.8 : 2.45;
        enemy.rockThrowMaxRange = enemyKey === "scout" ? 8.2 : 7.1;
        enemy.rockThrowSpeed = enemyKey === "scout" ? 7.2 : 6.3;
        enemy.rockThrowDamage = Math.max(
          8,
          Math.round(
            (enemy.damage || getEnemyDef(enemyKey).stats.damage) *
              (enemyKey === "scout" ? 0.88 : 0.96),
          ),
        );
        enemy.rockThrowScale = enemyKey === "scout" ? 0.88 : 1.04;
        enemy.attackCooldownBase = Math.max(0.62, enemy.attackCooldownBase * 0.88);
        enemy.attackCooldown = Math.max(enemy.attackCooldown, 0.28 + Math.random() * 0.24);
        enemy.effectColorOverride = enemyKey === "scout" ? "#c9b193" : "#b69274";
      }

      state.enemies.push(enemy);
      return;
    }

    const roll = Math.random();
    let enemyKey = "raider";
    if (state.wave >= 4 && roll > 0.58) {
      enemyKey = "brute";
    } else if (state.wave >= 2 && roll > 0.34) {
      enemyKey = "scout";
    }

    const edge = Math.floor(Math.random() * 4);
    let x = PLAY_MIN;
    let y = PLAY_MIN;

    if (edge === 0) {
      x = PLAY_MIN;
      y = lerp(PLAY_MIN, PLAY_MAX_Y, Math.random());
    } else if (edge === 1) {
      x = PLAY_MAX_X;
      y = lerp(PLAY_MIN, PLAY_MAX_Y, Math.random());
    } else if (edge === 2) {
      x = lerp(PLAY_MIN, PLAY_MAX_X, Math.random());
      y = PLAY_MIN;
    } else {
      x = lerp(PLAY_MIN, PLAY_MAX_X, Math.random());
      y = PLAY_MAX_Y;
    }

    if (state.player && distance({ x, y }, state.player) < 2.9) {
      x = clamp(x + 2.3, PLAY_MIN, PLAY_MAX_X);
      y = clamp(y + 2.3, PLAY_MIN, PLAY_MAX_Y);
    }

    state.enemies.push(createEnemy(enemyKey, x, y));
  }

  function startRailRetreatHorde() {
    if (!isRailStage() || !state.stage || state.stage.hordeTriggered) {
      return false;
    }

    state.stage.hordeTriggered = true;
    state.stage.hordeSpawnRemaining = RAIL_STALL_HORDE_COUNT;
    state.stage.hordeSpawnTimer = 0.04;
    state.effects.push({
      type: "banner",
      title: "RUN right >",
      subtitle: "The Hoarde is catching up !",
      centered: true,
      age: 0,
      duration: 1.8,
    });
    return true;
  }

  function updateStage(dt) {
    if (!state.player || !isRailStage() || state.phase !== "playing") {
      return;
    }

    const stage = state.stage;
    if (stage.section === "advance") {
      stage.advanceElapsed += dt;
      const stallDuration = Math.max(
        0,
        stage.advanceElapsed - (stage.lastForwardAdvanceAt || 0),
      );
      if (
        !stage.hordeTriggered &&
        stallDuration >= RAIL_STALL_HORDE_TRIGGER_TIME &&
        state.player.x < stage.endX - 1.4
      ) {
        startRailRetreatHorde();
      }
      if (
        stage.hordeTriggered &&
        !stage.hordeEscalated &&
        stallDuration >=
          RAIL_STALL_HORDE_TRIGGER_TIME + RAIL_STALL_HORDE_REINFORCEMENT_DELAY &&
        state.player.x < stage.endX - 1.4
      ) {
        stage.hordeEscalated = true;
        stage.hordeSpawnRemaining +=
          RAIL_STALL_HORDE_COUNT * RAIL_STALL_HORDE_REINFORCEMENT_MULTIPLIER;
        stage.hordeSpawnTimer = Math.min(stage.hordeSpawnTimer, 0.04);
        state.effects.push({
          type: "banner",
          title: "RUN right >",
          subtitle: "The Hoarde is swallowing the road !",
          centered: true,
          age: 0,
          duration: 1.8,
        });
      }

      const screenOffset = state.player.x - stage.cameraX;
      let targetCameraX = stage.cameraX;
      if (screenOffset > stage.scrollRightTrigger) {
        targetCameraX = Math.max(
          stage.cameraX,
          state.player.x - stage.scrollRightTrigger,
        );
      }
      targetCameraX = clamp(targetCameraX, 0, stage.length);

      stage.cameraX = lerp(
        stage.cameraX,
        targetCameraX,
        1 - Math.pow(0.0002, dt),
      );
      if (Math.abs(stage.cameraX - targetCameraX) < 0.02) {
        stage.cameraX = targetCameraX;
      }

      if (state.player.x >= stage.endX - 0.04) {
        state.player.x = stage.endX;
        stage.section = "bossPause";
        stage.spawnTimer = Infinity;
        stage.hordeSpawnRemaining = 0;
        stage.hordeSpawnTimer = 0;
        stage.bossPauseElapsed = 0;
        stage.bossPauseCameraX = Math.max(
          stage.cameraX,
          clamp(stage.pauseMinX - 0.9, 0, stage.length),
        );
        state.effects.push({
          type: "banner",
          title: "Road's End",
          subtitle:
            "You reached the end of the forest road. Clear the lane and prepare.",
          age: 0,
          duration: 2.1,
        });
      }
    }

    if (stage.section === "bossPause") {
      const bossPauseTargetX =
        stage.bossPauseCameraX ||
        clamp(stage.pauseMinX - 0.9, 0, stage.length);
      if (stage.cameraX < bossPauseTargetX) {
        stage.cameraX = lerp(
          stage.cameraX,
          bossPauseTargetX,
          1 - Math.pow(0.0008, dt),
        );
        if (Math.abs(stage.cameraX - bossPauseTargetX) < 0.02) {
          stage.cameraX = bossPauseTargetX;
        }
      }
      stage.bossPauseElapsed += dt;
    }

    if (
      stage.section === "bossPause" &&
      !stage.bossSpawned &&
      stage.bossPauseElapsed >= 0.9 &&
      !hasVisibleEnemies()
    ) {
      if (
        (stage.reeanaPhase || 0) === 0 &&
        !stage.bossIntroPlayed &&
        startBossIntroApproach(state.player?.defKey)
      ) {
        return;
      }
      spawnReeanaZuBoss();
    }

    if (
      stage.section === "bossPause" &&
      stage.bossSpawned &&
      !stage.clearNotified &&
      !hasVisibleEnemies()
    ) {
      stage.clearNotified = true;
      state.projectiles = [];

      if ((stage.reeanaPhase || 0) === 0) {
        if (!startBossDefeatDialogue(state.player?.defKey)) {
          resumeReeanaStageBattle(1);
        }
        return;
      }

      stage.bossDefeated = true;
      if (!startReeanaEndingVictory(stage.bossDefeatSceneActor)) {
        setPhase("victory");
        showOverlay(
          "Reeana Zu Defeated",
          "Mistress of Darkness falls at the road's end. The forest lane is clear.",
        );
      }
    }
  }

  function renderClassCards() {
    classCardsContainer.innerHTML = "";

    Object.values(CLASS_DEFS).forEach((hero) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `class-card${state.selectedClass === hero.key ? " active" : ""}`;
      button.dataset.hero = hero.key;
      button.setAttribute(
        "aria-pressed",
        state.selectedClass === hero.key ? "true" : "false",
      );
      button.innerHTML = `
        <div class="class-card-body">
          <div class="class-card-top">
            <div>
              <h3>${hero.name}</h3>
              <p>${hero.role}</p>
            </div>
          </div>
          <span class="role-chip ${hero.roleClass}">${hero.roleClass}</span>
        </div>
      `;
      button.addEventListener("click", () => {
        const wasSelected = state.selectedClass === hero.key;
        state.selectedClass = hero.key;
        renderClassCards();
        renderSelectedSummary();
        hideOverlay();
        if (hero.key === "mage" && !wasSelected) {
          unlockAudio();
          playMageCue("select", {
            key: "mage-select",
            cooldown: 0.45,
            volume: 0.58,
          });
        }
      });
      classCardsContainer.appendChild(button);
    });
  }

  function renderSelectedSummary() {
    const hero = getClassDef(state.selectedClass);
    selectedSummary.innerHTML = `
      <div class="selected-summary-header">
        <div>
          <h3>${hero.name}</h3>
          <p class="selected-summary-role">${hero.role}</p>
        </div>
        <span class="role-chip ${hero.roleClass}">${hero.roleClass}</span>
      </div>
      <p class="summary-blurb">${hero.blurb}</p>
      <div class="summary-stats">
        <div class="summary-stat">
          <span>Vitality</span>
          <strong>${hero.stats.hp}</strong>
        </div>
        <div class="summary-stat">
          <span>Move</span>
          <strong>${hero.stats.moveSpeed.toFixed(1)}</strong>
        </div>
        <div class="summary-stat">
          <span>Special CD</span>
          <strong>${hero.stats.specialCooldown.toFixed(1)}s</strong>
        </div>
      </div>
      <div class="summary-abilities">
        <div class="summary-ability">
          <span>Basic</span>
          <strong>${hero.basicName}</strong>
          <p>${hero.basicText}</p>
        </div>
        <div class="summary-ability">
          <span>Special</span>
          <strong>${hero.specialName}</strong>
          <p>${hero.specialText}</p>
        </div>
      </div>
      <div class="selected-tags">
        ${hero.tags.map((tag) => `<span>${tag}</span>`).join("")}
      </div>
    `;
  }

  function updateHud() {
    syncGameChromeOpacity();

    const player = state.player;
    const activeHero = player
      ? getClassDef(player.defKey)
      : getClassDef(state.selectedClass);

    heroName.textContent = player ? activeHero.name : "No Hero Selected";
    heroRole.textContent = player
      ? activeHero.role
      : "Select a class to begin.";
    waveValue.textContent = isRailStage()
      ? state.stage.section === "bossPause"
        ? state.stage.bossSpawned && !state.stage.bossDefeated
          ? "BOSS"
          : "END"
        : `${Math.round(getStageProgress() * 100)}%`
      : String(state.wave);
    coinValue.textContent = String(player?.coins ?? 0);
    scoreValue.textContent = String(state.score);

    if (!player) {
      hpValue.textContent = "0 / 0";
      hpFill.style.width = "0%";
      specialValue.textContent = "Ready";
      specialFill.style.width = "100%";
      transformValue.textContent = "0 / 6";
      transformFill.style.width = "0%";
      return;
    }

    hpValue.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    hpFill.style.width = `${(player.hp / player.maxHp) * 100}%`;

    if (player.defKey === "mage" && player.specialCharging) {
      const chargeRatio = clamp(
        player.specialChargeTime / player.specialChargeMax,
        0,
        1,
      );
      specialFill.style.width = `${chargeRatio * 100}%`;
      specialValue.textContent = `Charge ${Math.round(chargeRatio * 100)}%`;
    } else {
      const specialRatio = clamp(
        1 - player.specialCooldown / player.specialMaxCooldown,
        0,
        1,
      );
      specialFill.style.width = `${specialRatio * 100}%`;
      specialValue.textContent =
        player.specialCooldown <= 0
          ? "Ready"
          : `${player.specialCooldown.toFixed(1)}s`;
    }

    if (player.transformActive) {
      const transformRatio = clamp(
        player.transformTime / player.transformDuration,
        0,
        1,
      );
      transformFill.style.width = `${transformRatio * 100}%`;
      transformValue.textContent = `${player.transformTime.toFixed(1)}s`;
    } else {
      const crystalRatio = clamp(player.crystals / player.crystalMax, 0, 1);
      transformFill.style.width = `${crystalRatio * 100}%`;
      transformValue.textContent = isTransformReady(player)
        ? "Ready"
        : `${player.crystals} / ${player.crystalMax}`;
    }
  }

  function getReeanaEndingSpoilerState(effect, totalHeight = null) {
    if (!effect) {
      return null;
    }

    const measuredTotalHeight =
      totalHeight ??
      buildReeanaEndingCreditLayout(
        Math.min(state.viewport.width * 0.72, 620),
      ).totalHeight;
    const scrollDistance = state.viewport.height + measuredTotalHeight + 148;
    const creditsEndAt =
      effect.creditsDelay + scrollDistance / effect.creditsScrollSpeed;
    const creditsFadeProgress = clamp(
      (effect.age - creditsEndAt) /
        Math.max(0.001, effect.creditsFadeOutDuration || 1.4),
      0,
      1,
    );
    const spoilerStartAt =
      creditsEndAt +
      (effect.creditsFadeOutDuration || 1.4) +
      (effect.spoilerRevealDelay || 0);
    const spoilerElapsed = effect.age - spoilerStartAt;
    const spoilerRevealProgress = clamp(
      spoilerElapsed / Math.max(0.001, effect.spoilerRevealDuration || 1.36),
      0,
      1,
    );
    const spoilerTextProgress = clamp(
      (effect.age - (spoilerStartAt + (effect.spoilerTextDelay || 0.84))) /
        Math.max(0.001, effect.spoilerTextTypeDuration || 0.72),
      0,
      1,
    );
    const spoilerGameOverProgress = clamp(
      (effect.age - (spoilerStartAt + (effect.spoilerGameOverDelay || 1.52))) /
        0.72,
      0,
      1,
    );

    return {
      totalHeight: measuredTotalHeight,
      creditsEndAt,
      creditsFadeProgress,
      spoilerStartAt,
      spoilerElapsed,
      spoilerRevealProgress,
      spoilerTextProgress,
      spoilerGameOverProgress,
      blackoutAlpha:
        effect.age < spoilerStartAt
          ? easeInCubic(creditsFadeProgress)
          : 1,
    };
  }

  function getReeanaEndingUiOpacity(effect = getReeanaEndingVictoryEffect()) {
    if (!effect) {
      return 1;
    }

    const spoiler = getReeanaEndingSpoilerState(effect);
    if (!spoiler) {
      return 1;
    }

    return clamp(1 - spoiler.creditsFadeProgress, 0, 1);
  }

  function syncGameChromeOpacity() {
    if (!gameChrome) {
      return;
    }

    const opacity = getReeanaEndingUiOpacity();
    gameChrome.style.opacity = opacity.toFixed(3);
    gameChrome.style.pointerEvents = opacity <= 0.02 ? "none" : "";
  }

  function showOverlay(title, text) {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlayCard.classList.add("visible");
  }

  function hideOverlay() {
    overlayCard.classList.remove("visible");
  }

  function getDialogueSceneEffect() {
    return state.effects.find((effect) => effect.type === "dialogueScene") || null;
  }

  function getReeanaEndingVictoryEffect() {
    return state.effects.find((effect) => effect.type === "reeanaEndingVictory") || null;
  }

  function isDialogueSceneActive() {
    return Boolean(getDialogueSceneEffect());
  }

  function createDialogueSceneEffect(config) {
    return {
      type: "dialogueScene",
      age: 0,
      lineIndex: 0,
      visibleChars: 0,
      charProgress: 0,
      charsPerSecond: config.charsPerSecond || 30,
      advanceRequested: false,
      transition: null,
      complete: false,
      advanceDisabledUntilAge: config.advanceDisabledUntilAge || 0,
      hideAdvancePromptUntilAge: config.hideAdvancePromptUntilAge || 0,
      autoFinishAfter: config.autoFinishAfter ?? null,
      showWorldDuringDialogue: Boolean(config.showWorldDuringDialogue),
      onComplete: config.onComplete || null,
      resumeBossPhase: config.resumeBossPhase ?? null,
      musicTrack: config.musicTrack || null,
      overlayTitle: config.overlayTitle || "",
      overlayText: config.overlayText || "",
      participants: (config.participants || []).filter(Boolean),
      sceneActors: (config.sceneActors || []).map((sceneActor) => ({
        ...sceneActor,
        facing: sceneActor.facing ? { ...sceneActor.facing } : { x: -1, y: 0 },
      })),
      lines: (config.lines || []).map((line) => ({
        speaker: line.speaker || "mage",
        text: String(line.text || ""),
        speakerPortraitSet: line.speakerPortraitSet || null,
        listenerPortraitModes: { ...(line.listenerPortraitModes || {}) },
        transitionAfter: line.transitionAfter
          ? {
              speakerKey: line.transitionAfter.speakerKey || line.speaker || "mage",
              basePortraitSet: line.transitionAfter.basePortraitSet || "default",
              targetPortraitSet: line.transitionAfter.targetPortraitSet || "default",
              duration: line.transitionAfter.duration || 1.2,
              audioPlan: line.transitionAfter.audioPlan || null,
              listenerPortraitModes: {
                ...(line.transitionAfter.listenerPortraitModes || {}),
              },
            }
          : null,
      })),
    };
  }

  function syncDialogueTransitionAudio(transition) {
    if (!transition?.audioPlan) {
      return;
    }

    const plan = DIALOGUE_TRANSITION_AUDIO_PLANS[transition.audioPlan];
    if (!plan?.length) {
      return;
    }

    if (!transition.audioFired) {
      transition.audioFired = {};
    }

    plan.forEach((event) => {
      const triggerAt =
        event.at ?? (event.atRatio !== undefined ? transition.duration * event.atRatio : 0);
      if (transition.age < triggerAt || transition.audioFired[event.id]) {
        return;
      }

      (event.stopChannels || []).forEach((channel) => {
        stopAudioChannel(channel);
      });
      playReeanaCue(event.cue, {
        channel: event.channel,
        volume: event.volume,
        loop: event.loop,
        maxDuration: event.maxDuration,
      });
      transition.audioFired[event.id] = true;
    });
  }

  function getDialogueTransitionEventTime(transition, eventId) {
    if (!transition?.audioPlan || !eventId) {
      return null;
    }

    const plan = DIALOGUE_TRANSITION_AUDIO_PLANS[transition.audioPlan];
    const event = plan?.find((entry) => entry.id === eventId);
    if (!event) {
      return null;
    }

    if (event.at !== undefined) {
      return event.at;
    }

    if (event.atRatio !== undefined) {
      return transition.duration * event.atRatio;
    }

    return null;
  }

  function setDialogueSceneActorMode(actor, mode, age = 0) {
    if (!actor) {
      return;
    }
    if (actor.sceneMode !== mode) {
      actor.sceneMode = mode;
      actor.sceneModeAge = age;
      if (mode !== "transformLoop") {
        actor.sceneLoopTime = 0;
      }
      return;
    }
    actor.sceneModeAge = age;
  }

  function updateDialogueSceneSceneActors(effect, dt) {
    const reeanaSceneActor = (effect.sceneActors || []).find(
      (actor) => actor.sceneRole === "defeatedReeana",
    );
    if (reeanaSceneActor) {
      const line = effect.lines[effect.lineIndex];
      const transition = effect.transition;
      const transformedDialogueActive =
        line?.speakerPortraitSet === "transformed" || reeanaSceneActor.sceneTransformed;

      if (transition?.speakerKey === "reeana") {
        const ratio = clamp(transition.age / transition.duration, 0, 1);
        const riseEnd = 0.3;
        const chargeEnd = 0.5;
        const specialEnd = 0.61;
        const flickerEnd = 0.965;

        if (ratio < riseEnd) {
          reeanaSceneActor.sceneTransformed = false;
          setDialogueSceneActorMode(reeanaSceneActor, "rise", ratio / riseEnd);
          return;
        }

        if (ratio < chargeEnd) {
          reeanaSceneActor.sceneTransformed = false;
          setDialogueSceneActorMode(
            reeanaSceneActor,
            "charge",
            (ratio - riseEnd) / (chargeEnd - riseEnd),
          );
          return;
        }

        if (ratio < specialEnd) {
          reeanaSceneActor.sceneTransformed = false;
          setDialogueSceneActorMode(
            reeanaSceneActor,
            "special",
            (ratio - chargeEnd) / (specialEnd - chargeEnd),
          );
          return;
        }

        if (ratio < flickerEnd) {
          reeanaSceneActor.sceneTransformed = true;
          if (reeanaSceneActor.sceneMode !== "transformFlicker") {
            reeanaSceneActor.sceneLoopTime = 0;
          }
          reeanaSceneActor.sceneMode = "transformFlicker";
          reeanaSceneActor.sceneModeAge =
            (ratio - specialEnd) / (flickerEnd - specialEnd);
          reeanaSceneActor.sceneLoopTime += dt * lerp(1.1, 2.4, ratio);
          return;
        }

        reeanaSceneActor.sceneTransformed = true;
        if (reeanaSceneActor.sceneMode !== "transformLoop") {
          reeanaSceneActor.sceneLoopTime = 0;
        }
        reeanaSceneActor.sceneMode = "transformLoop";
        reeanaSceneActor.sceneModeAge = 0;
        reeanaSceneActor.sceneLoopTime += dt * lerp(0.8, 1.2, ratio);
        return;
      }

      if (transformedDialogueActive) {
        reeanaSceneActor.sceneTransformed = true;
        if (reeanaSceneActor.sceneMode !== "transformLoop") {
          reeanaSceneActor.sceneLoopTime = 0;
        }
        reeanaSceneActor.sceneMode = "transformLoop";
        reeanaSceneActor.sceneModeAge = 0;
        reeanaSceneActor.sceneLoopTime += dt;
        return;
      }

      reeanaSceneActor.sceneTransformed = false;
      setDialogueSceneActorMode(reeanaSceneActor, "kneel", 0);
      return;
    }

    const introSceneActor = (effect.sceneActors || []).find(
      (actor) => actor.sceneRole === "introReeana",
    );
    if (introSceneActor) {
      const walkDuration = Math.max(
        0.01,
        introSceneActor.sceneWalkDuration || REEANA_BASE_INTRO_WALK_IN_DURATION,
      );
      introSceneActor.sceneTransformed = false;
      introSceneActor.sceneModeAge += dt;

      if (introSceneActor.sceneModeAge < walkDuration && hasAnimation(introSceneActor, "move")) {
        if (introSceneActor.sceneMode !== "walkIn") {
          introSceneActor.sceneLoopTime = 0;
        }
        introSceneActor.sceneMode = "walkIn";
        introSceneActor.sceneLoopTime += dt * 0.9;
        introSceneActor.animState = "move";
        introSceneActor.animTime = introSceneActor.sceneLoopTime;
        return;
      }

      if (introSceneActor.sceneMode !== "idle") {
        introSceneActor.sceneLoopTime = 0;
      }
      introSceneActor.sceneMode = "idle";
      introSceneActor.sceneLoopTime += dt;
      introSceneActor.animState = "idle";
      introSceneActor.animTime = introSceneActor.sceneLoopTime;
      return;
    }

    const summonSceneActor = (effect.sceneActors || []).find(
      (actor) => actor.sceneRole === "summonReeana",
    );
    if (!summonSceneActor) {
      return;
    }

    summonSceneActor.sceneTransformed = true;
    summonSceneActor.sceneModeAge += dt;
    if (summonSceneActor.sceneModeAge < 0.72) {
      summonSceneActor.sceneMode = "summonCall";
      summonSceneActor.loopStageOneIdle = false;
      summonSceneActor.animState = "stageOneCharge";
      summonSceneActor.animTime = summonSceneActor.sceneModeAge;
      return;
    }

    if (summonSceneActor.sceneMode !== "summonHold") {
      summonSceneActor.sceneLoopTime = 0;
    }
    summonSceneActor.sceneMode = "summonHold";
    summonSceneActor.sceneLoopTime += dt;
    summonSceneActor.loopStageOneIdle = true;
    summonSceneActor.animState = "stageOneIdle";
    summonSceneActor.animTime = summonSceneActor.sceneLoopTime;
  }

  function finishDialogueScene(effect) {
    if (!effect || effect.complete) {
      return;
    }

    effect.complete = true;
    if (effect.onComplete) {
      effect.onComplete(effect);
      return;
    }
    if (
      effect.resumeBossPhase !== null &&
      resumeReeanaStageBattle(effect.resumeBossPhase)
    ) {
      return;
    }

    setPhase("victory");
    showOverlay(
      effect.overlayTitle || "Reeana Zu Defeated",
      effect.overlayText ||
        "Mistress of Darkness falls at the road's end. The forest lane is clear.",
    );
  }

  function startBossIntroApproach(dialogueKey) {
    if (!state.stage || !state.player) {
      return false;
    }

    const introEffect = createReeanaBaseIntroWalkEffect(dialogueKey);
    if (!introEffect) {
      return false;
    }

    state.stage.bossIntroPlayed = true;
    state.player.vx = 0;
    state.player.vy = 0;
    hideOverlay();
    state.effects = state.effects.filter(
      (effect) =>
        effect.type !== "banner" &&
        effect.type !== "specialCutIn" &&
        effect.type !== "dialogueScene" &&
        effect.type !== "actorCallout" &&
        effect.type !== "reeanaBaseIntroWalk",
    );
    state.effects.push(introEffect);
    state.effects.push(
      createActorCalloutEffect(introEffect.actor, introEffect.calloutText, {
        duration: introEffect.calloutDuration,
        textColor: "#fff7ff",
        accentColor: "#ff8ce6",
        glowColor: "#ff8ce6",
        bgColor: "rgba(18,6,16,0.9)",
        outlineColor: "rgba(255,217,243,0.92)",
        fontSize: 22,
        screenOffsetY: -232,
        maxScreenYRatio: 0.2,
        paddingX: 22,
        paddingY: 12,
        rise: 0,
      }),
    );
    setPhase("dialogue");
    return true;
  }

  function startBossIntroDialogue(dialogueKey, options = {}) {
    const scene = BOSS_INTRO_DIALOGUES[dialogueKey];
    if (!scene?.lines?.length || !state.stage) {
      return false;
    }
    const startLineIndex = clamp(
      options.startLineIndex || 0,
      0,
      scene.lines.length - 1,
    );
    const lines = scene.lines.slice(startLineIndex);
    if (!lines.length) {
      return false;
    }

    if (state.player) {
      state.player.vx = 0;
      state.player.vy = 0;
    }

    state.stage.bossIntroPlayed = true;
    const introSceneActor = createReeanaIntroSceneActor(options.sourceActor || null);
    introSceneActor.sceneWalkDuration = 0.01;
    introSceneActor.sceneMode = "idle";
    introSceneActor.sceneModeAge = introSceneActor.sceneWalkDuration;
    introSceneActor.sceneLoopTime = 0;
    introSceneActor.animState = "idle";
    introSceneActor.animTime = 0;
    hideOverlay();
    state.effects = state.effects.filter(
      (effect) =>
        effect.type !== "banner" &&
        effect.type !== "specialCutIn" &&
        effect.type !== "dialogueScene" &&
        effect.type !== "actorCallout" &&
        effect.type !== "reeanaBaseIntroWalk",
    );
    state.effects.push(
      createDialogueSceneEffect({
        participants: scene.participants,
        musicTrack: scene.musicTrack,
        sceneActors: [introSceneActor],
        lines,
        charsPerSecond: 24,
        onComplete: () => {
          beginReeanaBaseBattle();
        },
      }),
    );
    setPhase("dialogue");
    return true;
  }

  function startBossDefeatDialogue(dialogueKey) {
    const scene = BOSS_DEFEAT_DIALOGUES[dialogueKey];
    if (!scene?.lines?.length) {
      return false;
    }

    if (state.player) {
      state.player.vx = 0;
      state.player.vy = 0;
    }

    const reeanaSceneActor =
      state.stage.bossDefeatSceneActor || createReeanaDefeatSceneActor();
    reeanaSceneActor.sceneMode = "kneel";
    reeanaSceneActor.sceneModeAge = 0;
    reeanaSceneActor.sceneLoopTime = 0;
    reeanaSceneActor.sceneTransformed = false;

    stopReeanaTransformationAudio();
    hideOverlay();
    setPhase("dialogue");
    state.effects = state.effects.filter(
      (effect) =>
        effect.type !== "banner" &&
        effect.type !== "specialCutIn" &&
        effect.type !== "dialogueScene",
    );
    state.effects.push(
      createDialogueSceneEffect({
        participants: scene.participants,
        resumeBossPhase: scene.resumeBossPhase ?? null,
        sceneActors: [reeanaSceneActor],
        lines: scene.lines,
        charsPerSecond: 24,
        overlayTitle: "Reeana Zu Defeated",
        overlayText:
          "Mistress of Darkness falls at the road's end. The forest lane is clear.",
      }),
    );
    return true;
  }

  function advanceDialogueScene() {
    const effect = getDialogueSceneEffect();
    if (!effect) {
      return false;
    }

    if (effect.transition) {
      return true;
    }

    if (effect.age < (effect.advanceDisabledUntilAge || 0)) {
      return true;
    }

    const line = effect.lines[effect.lineIndex];
    if (!line) {
      finishDialogueScene(effect);
      return true;
    }

    if (effect.visibleChars < line.text.length) {
      effect.visibleChars = line.text.length;
      effect.charProgress = line.text.length;
      return true;
    }

    effect.advanceRequested = true;
    return true;
  }

  function getPortraitKeysForSet(setName = "default") {
    if (!setName || setName === "default") {
      return { closed: "closed", open: "open" };
    }

    return {
      closed: `${setName}Closed`,
      open: `${setName}Open`,
    };
  }

  function isDialogueAdvanceKey(event) {
    if (event.repeat) {
      return false;
    }

    return ![
      "Shift",
      "Control",
      "Alt",
      "Meta",
      "CapsLock",
      "NumLock",
      "ScrollLock",
    ].includes(event.key);
  }

  function wrapCanvasText(context, text, maxWidth) {
    const output = [];
    const paragraphs = text.split("\n");

    paragraphs.forEach((paragraph) => {
      const words = paragraph.split(/\s+/).filter(Boolean);
      if (!words.length) {
        output.push("");
        return;
      }

      let currentLine = words[0];
      for (let index = 1; index < words.length; index += 1) {
        const candidate = `${currentLine} ${words[index]}`;
        if (context.measureText(candidate).width <= maxWidth) {
          currentLine = candidate;
        } else {
          output.push(currentLine);
          currentLine = words[index];
        }
      }
      output.push(currentLine);
    });

    return output;
  }

  function pickNearestEnemy(maxDistance = Infinity) {
    if (!state.player) {
      return null;
    }

    let best = null;
    let bestDistance = maxDistance;
    for (const enemy of state.enemies) {
      if (enemy.remove || enemy.dying) {
        continue;
      }
      const d = distance(state.player, enemy);
      const weightedDistance =
        isRailStage() && enemy.x < state.player.x
          ? d + (state.player.x - enemy.x) * 1.3
          : d;
      if (weightedDistance < bestDistance) {
        best = enemy;
        bestDistance = weightedDistance;
      }
    }
    return best;
  }

  function findClusterCenter() {
    const liveEnemies = state.enemies.filter(
      (enemy) => !enemy.remove && !enemy.dying,
    );
    if (!liveEnemies.length) {
      return {
        x: clampWorldX(state.player.x + state.player.facing.x * 2.8),
        y: clampWorldY(state.player.y + state.player.facing.y * 2.8),
      };
    }

    let bestCenter = null;
    let bestScore = -Infinity;

    for (const enemy of liveEnemies) {
      let score = 0;
      let centerX = 0;
      let centerY = 0;
      let count = 0;

      for (const other of liveEnemies) {
        const d = distance(enemy, other);
        if (d <= 2.25) {
          score += Math.max(0.28, 2.45 - d);
          centerX += other.x;
          centerY += other.y;
          count += 1;
        }
      }

      if (count > 0) {
        centerX /= count;
        centerY /= count;
        score += 1.2 / (1 + distance(state.player, { x: centerX, y: centerY }));
      }

      if (score > bestScore) {
        bestScore = score;
        bestCenter = {
          x: clampWorldX(centerX || enemy.x),
          y: clampWorldY(centerY || enemy.y),
        };
      }
    }

    return bestCenter;
  }

  function spawnParticles(x, y, color, count = 4, speed = 1.4) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * speed,
        vy: (Math.random() - 0.5) * speed,
        life: 0.3 + Math.random() * 0.25,
        color,
      });
    }
  }

  function damageEnemy(enemy, amount, force = { x: 0, y: 0 }, options = {}) {
    if (enemy.remove || enemy.dying) {
      return;
    }

    const wasAboveReeanaSummonThreshold =
      enemy.defKey === "reeanaZu" &&
      isReeanaStageOne(enemy) &&
      !enemy.summonTriggered &&
      enemy.hp > enemy.maxHp * 0.5;
    enemy.hp -= amount;
    enemy.flash = 0.18;
    enemy.vx += force.x;
    enemy.vy += force.y;

    const def = getEnemyDef(enemy.defKey);
    const effectColor =
      options.color || enemy.effectColorOverride || def.render.effectColor;
    spawnParticles(
      enemy.x,
      enemy.y,
      effectColor,
      4,
      1.6,
    );

    if (
      wasAboveReeanaSummonThreshold &&
      enemy.hp <= enemy.maxHp * 0.5
    ) {
      enemy.hp = enemy.maxHp * 0.5;
      startReeanaSummonDialogue(enemy);
      return;
    }

    if (enemy.hp <= 0) {
      const reeanaStageShift =
        enemy.defKey === "reeanaZu" && (enemy.phaseLevel || 0) === 0;
      if (enemy.defKey === "reeanaZu") {
        stopAudioChannel("reeana-charge");
        state.stage.bossDefeatSceneActor = createReeanaDefeatSceneActor(enemy);
      }
      if (reeanaStageShift) {
        playReeanaCue("transformSnap", {
          key: "reeana-phase-shift",
          cooldown: 0.12,
          volume: 0.42,
          playbackRate: 0.98 + Math.random() * 0.05,
        });
      } else {
        playEnemyCue(enemy, "death");
        spawnEnemyDrops(enemy);
        state.score += def.stats.score;
      }
      state.effects.push({
        type: "burst",
        x: enemy.x,
        y: enemy.y,
        age: 0,
        duration: 0.42,
        radius: def.isBoss ? 1.8 : enemy.defKey === "brute" ? 1.35 : 0.9,
        color: effectColor,
      });
      state.cameraShake = Math.max(
        state.cameraShake,
        def.isBoss ? 0.28 : enemy.defKey === "brute" ? 0.2 : 0.1,
      );
      markActorDying(enemy);
      return;
    }

    playEnemyCue(enemy, "hit");
    if (
      enemy.defKey === "reeanaZu" &&
      (enemy.animState === "charge" || enemy.animState === "stageOneCharge")
    ) {
      stopAudioChannel("reeana-charge");
    }
    const hurtState =
      enemy.defKey === "reeanaZu" &&
      isReeanaStageOne(enemy) &&
      hasAnimation(enemy, "stageOneHurt")
        ? "stageOneHurt"
        : "hurt";
    const knockdownState =
      options.specialKnockdown &&
      enemy.defKey === "reeanaZu" &&
      isReeanaStageOne(enemy) &&
      hasAnimation(enemy, "stageOneFell")
        ? "stageOneFell"
        : options.specialKnockdown && hasAnimation(enemy, "fell")
          ? "fell"
        : hurtState;
    const reactionDuration =
      knockdownState === "fell" || knockdownState === "stageOneFell"
        ? getAnimationDuration(enemy, knockdownState, 0.7)
        : enemy.defKey === "reeanaZu"
          ? Math.min(0.42, getAnimationDuration(enemy, knockdownState, 0.18))
          : Math.min(0.28, getAnimationDuration(enemy, "hurt", 0.18));
    lockActorFor(enemy, knockdownState, reactionDuration);
  }

  function damagePlayer(amount, color = "#ffb59e") {
    const player = state.player;
    if (
      !player ||
      player.dying ||
      player.jumpActive ||
      player.specialCharging ||
      player.invuln > 0
    ) {
      return;
    }

    player.hp = Math.max(0, player.hp - amount);
    player.invuln = 0.78;
    player.flash = 0.24;
    state.cameraShake = Math.max(state.cameraShake, 0.18);
    state.effects.push({
      type: "hitFlash",
      x: player.x,
      y: player.y,
      age: 0,
      duration: 0.22,
      color,
    });

    if (player.hp <= 0) {
      player.hp = 0;
      player.dying = true;
      player.specialCharging = false;
      player.specialChargeTime = 0;
      stopAudioChannel("mage-special-charge");
      stopAudioChannel("reeana-charge");
      if (player.defKey === "mage") {
        playMageCue("defeat", {
          key: "mage-defeat",
          cooldown: 1.5,
          volume: 0.72,
        });
      }
      playActorAnimation(player, "death", {
        lock: true,
        duration: getAnimationDuration(player, "death", 0.6),
      });
      setPhase("defeat");
      hideOverlay();
      return;
    }

    const hurtDuration = Math.min(
      0.26,
      getAnimationDuration(player, "hurt", 0.18),
    );
    lockActorFor(player, "hurt", hurtDuration);
  }

  function hitEnemiesInCircle(
    centerX,
    centerY,
    radius,
    damage,
    knockback,
    color,
    damageOptions = {},
  ) {
    let hits = 0;
    for (const enemy of state.enemies) {
      if (enemy.remove || enemy.dying) {
        continue;
      }
      const dx = enemy.x - centerX;
      const dy = enemy.y - centerY;
      const d = Math.hypot(dx, dy);
      if (d <= radius + enemy.radius) {
        const push = normalize(dx || 0.01, dy || 0.01);
        damageEnemy(
          enemy,
          damage,
          { x: push.x * knockback, y: push.y * knockback },
          { color, ...damageOptions },
        );
        hits += 1;
      }
    }
    return hits;
  }

  function collectEnemiesInCircle(centerX, centerY, radius) {
    const hits = [];
    for (const enemy of state.enemies) {
      if (enemy.remove || enemy.dying) {
        continue;
      }
      const dx = enemy.x - centerX;
      const dy = enemy.y - centerY;
      const distanceToCenter = Math.hypot(dx, dy);
      if (distanceToCenter <= radius + enemy.radius) {
        hits.push({ enemy, dx, dy, distance: distanceToCenter });
      }
    }
    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  function hitEnemiesInArc(
    origin,
    facing,
    range,
    minDot,
    damage,
    knockback,
    color,
  ) {
    let hits = 0;
    for (const enemy of state.enemies) {
      if (enemy.remove || enemy.dying) {
        continue;
      }
      const dx = enemy.x - origin.x;
      const dy = enemy.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > range + enemy.radius) {
        continue;
      }
      const dir = normalize(dx || 0.01, dy || 0.01);
      const dot = dir.x * facing.x + dir.y * facing.y;
      if (dot >= minDot) {
        damageEnemy(
          enemy,
          damage,
          { x: dir.x * knockback, y: dir.y * knockback },
          { color },
        );
        hits += 1;
      }
    }
    return hits;
  }

  function startPlayerJump() {
    const player = state.player;
    if (
      !player ||
      player.dying ||
      player.jumpActive ||
      player.jumpCooldown > 0 ||
      player.specialCharging ||
      state.phase !== "playing"
    ) {
      return;
    }

    player.jumpActive = true;
    player.jumpElapsed = 0;
    player.jumpCooldown = 0.65;

    if (player.defKey === "mage") {
      playMageCue("jump", {
        key: "mage-jump",
        cooldown: 0.12,
        volume: 0.46,
        playbackRate: 0.97 + Math.random() * 0.08,
      });
    }
  }

  function castMageSpecialAttack(chargeRatio = 1) {
    const player = state.player;
    if (
      !player ||
      player.defKey !== "mage" ||
      player.dying ||
      state.phase !== "playing"
    ) {
      return;
    }

    const def = getClassDef(player.defKey);
    const power = clamp(chargeRatio, 0.2, 1);
    const damageScale = getPlayerDamageScale(player);
    const cooldownScale = getPlayerCooldownScale(player);
    const center = findClusterCenter();
    const presentation = def.specialPresentation || null;
    const baseStrikeDelay = lerp(0.42, 0.22, power);
    const strikeDelay = presentation
      ? Math.max(
          baseStrikeDelay,
          clamp(
            presentation.impactDelay ?? presentation.duration * 0.74,
            0,
            presentation.duration || baseStrikeDelay,
          ),
        )
      : baseStrikeDelay;

    triggerSpecialPresentation(presentation);
    playActorAnimation(player, defaultAnimationState(player), {
      lock: true,
      duration: Math.max(0.5, strikeDelay + 0.24),
    });
    player.invuln = Math.max(player.invuln, strikeDelay + 0.12);
    player.flash = Math.max(player.flash, 0.16);
    player.specialReadyAnnounced = false;

    state.effects.push({
      type: "lightningMark",
      x: clampWorldX(center.x),
      y: clampWorldY(center.y),
      sourceX: player.x,
      sourceY: player.y,
      age: 0,
      delay: strikeDelay,
      cutInDuration: presentation?.duration || 0,
      afterimageDuration: 0.88,
      radius: def.abilities.specialRadius * lerp(0.9, 1.28, power),
      damage: Math.round(
        def.abilities.specialDamage * lerp(0.9, 1.55, power) * damageScale,
      ),
      color: def.render.effectColor,
      seed: Math.random() * Math.PI * 2,
      intensity: lerp(1.35, 2.55, power),
      uiShake:
        (presentation?.impactShake ?? 0.64) * lerp(0.86, 1.08, power),
      triggered: false,
    });
    state.effects.push({
      type: "castCircle",
      x: player.x,
      y: player.y,
      age: 0,
      duration: Math.max(lerp(0.36, 0.62, power), strikeDelay * 0.92),
      color: def.render.effectColor,
    });
    player.specialCooldown = def.stats.specialCooldown * cooldownScale;
  }

  function startMageSpecialCharge() {
    const player = state.player;
    if (
      !player ||
      player.defKey !== "mage" ||
      player.dying ||
      player.jumpActive ||
      player.specialCooldown > 0 ||
      state.phase !== "playing" ||
      player.specialCharging
    ) {
      return;
    }

    player.specialCharging = true;
    player.specialChargeTime = 0;
    player.invuln = Math.max(player.invuln, 0.18);
    playMageCue("specialCharge", {
      key: "mage-special-charge",
      cooldown: 0.05,
      volume: 0.58,
      channel: "mage-special-charge",
    });
  }

  function releaseMageSpecialCharge() {
    const player = state.player;
    if (!player || player.defKey !== "mage" || !player.specialCharging) {
      return;
    }

    const chargeRatio = player.specialChargeTime / player.specialChargeMax;
    player.specialCharging = false;
    player.specialChargeTime = 0;
    stopAudioChannel("mage-special-charge");
    castMageSpecialAttack(chargeRatio);
  }

  function spawnProjectile(config) {
    state.projectiles.push({
      kind: config.kind,
      owner: config.owner || "player",
      x: config.x,
      y: config.y,
      vx: config.vx || 0,
      vy: config.vy || 0,
      delay: config.delay || 0,
      life: config.life || 1.2,
      damage: config.damage || 0,
      radius: config.radius || 0.14,
      sprite: config.sprite || null,
      scale: config.scale || 1,
      trailScale: config.trailScale || config.scale || 1,
      impactScale: config.impactScale || config.scale || 1,
      empowered: Boolean(config.empowered),
      color: config.color || "#ffffff",
      trailColor: config.trailColor || config.color || "#ffffff",
    });
  }

  function useBasicAttack(options = {}) {
    const player = state.player;
    if (
      !player ||
      player.dying ||
      player.jumpActive ||
      player.specialCharging ||
      player.basicCooldown > 0 ||
      state.phase !== "playing"
    ) {
      return;
    }

    const def = getClassDef(player.defKey);
    const damageScale = getPlayerDamageScale(player);
    const cooldownScale = getPlayerCooldownScale(player);
    const projectileSpeedScale = getPlayerProjectileSpeedScale(player);
    const nearest = options.preserveFacing ? null : pickNearestEnemy(8.5);
    if (nearest) {
      player.facing = normalize(nearest.x - player.x, nearest.y - player.y);
    }

    if (player.defKey === "vanguard") {
      playActorAnimation(player, "basic", {
        lock: true,
        duration: getAnimationDuration(player, "basic"),
      });
      state.effects.push({
        type: "sweep",
        x: player.x,
        y: player.y,
        facing: { ...player.facing },
        age: 0,
        duration: 0.28,
        color: def.render.effectColor,
      });
      hitEnemiesInArc(
        player,
        player.facing,
        def.abilities.basicRange,
        -0.05,
        Math.round(def.abilities.basicDamage * damageScale),
        def.abilities.basicKnockback * (player.transformActive ? 1.15 : 1),
        def.render.effectColor,
      );
    } else if (player.defKey === "ranger") {
      playActorAnimation(player, "basic", {
        lock: true,
        duration: getAnimationDuration(player, "basic"),
      });
      spawnProjectile({
        kind: "arrow",
        owner: "player",
        x: player.x + player.facing.x * 0.45,
        y: player.y + player.facing.y * 0.45,
        vx:
          player.facing.x *
          def.abilities.projectileSpeed *
          projectileSpeedScale,
        vy:
          player.facing.y *
          def.abilities.projectileSpeed *
          projectileSpeedScale,
        damage: Math.round(def.abilities.basicDamage * damageScale),
        radius: 0.16,
        life: 1.35,
        sprite: FILES.arrow32,
        scale: 1.2,
        color: "#f7fbff",
        trailColor: def.render.effectColor,
      });
      state.effects.push({
        type: "muzzle",
        x: player.x + player.facing.x * 0.42,
        y: player.y + player.facing.y * 0.42,
        age: 0,
        duration: 0.18,
        color: def.render.effectColor,
      });
    } else {
      playActorAnimation(player, defaultAnimationState(player), {
        lock: true,
        duration: 0.28,
      });
      playMageCue("basic", {
        key: "mage-basic",
        cooldown: 0.08,
        volume: 0.36,
        playbackRate: 0.96 + Math.random() * 0.08,
      });
      spawnProjectile({
        kind: "shock",
        owner: "player",
        x: player.x + player.facing.x * 0.38,
        y: player.y + player.facing.y * 0.38,
        vx:
          player.facing.x *
          def.abilities.projectileSpeed *
          projectileSpeedScale,
        vy:
          player.facing.y *
          def.abilities.projectileSpeed *
          projectileSpeedScale,
        damage: Math.round(def.abilities.basicDamage * damageScale),
        radius: 0.16,
        life: 0.95,
        color: "#f4fbff",
        trailColor: def.render.effectColor,
      });
      state.effects.push({
        type: "shockCast",
        x: player.x + player.facing.x * 0.22,
        y: player.y + player.facing.y * 0.22,
        age: 0,
        duration: 0.16,
        color: def.render.effectColor,
      });
    }

    player.basicCooldown = def.stats.basicCooldown * cooldownScale;
  }

  function handleCanvasBasicAttack(event) {
    const player = state.player;
    if (!player || state.phase !== "playing" || event.button !== 0) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const playerPoint = isoToScreen(player.x, player.y);
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    const screenDx = localX - playerPoint.x;
    const screenDy = localY - playerPoint.y;

    if (Math.hypot(screenDx, screenDy) > 6) {
      player.facing = screenDirToWorldDir(screenDx, screenDy);
    }

    unlockAudio();
    useBasicAttack({ preserveFacing: true });
  }

  function useSpecialAttack() {
    const player = state.player;
    if (
      !player ||
      player.dying ||
      player.jumpActive ||
      player.specialCooldown > 0 ||
      state.phase !== "playing"
    ) {
      return;
    }

    const def = getClassDef(player.defKey);
    const damageScale = getPlayerDamageScale(player);
    const cooldownScale = getPlayerCooldownScale(player);
    triggerSpecialPresentation(def.specialPresentation);

    if (player.defKey === "vanguard") {
      playActorAnimation(player, "special", {
        lock: true,
        duration: getAnimationDuration(player, "special"),
      });
      state.effects.push({
        type: "ring",
        x: player.x,
        y: player.y,
        age: 0,
        duration: 0.65,
        radius: def.abilities.specialRadius,
        color: def.render.effectColor,
      });
      hitEnemiesInCircle(
        player.x,
        player.y,
        def.abilities.specialRadius,
        Math.round(def.abilities.specialDamage * damageScale),
        def.abilities.specialKnockback * (player.transformActive ? 1.15 : 1),
        def.render.effectColor,
        { specialKnockdown: true },
      );
      state.cameraShake = Math.max(state.cameraShake, 0.34);
    } else if (player.defKey === "ranger") {
      playActorAnimation(player, "special", {
        lock: true,
        duration: getAnimationDuration(player, "special"),
      });
      const center = findClusterCenter();
      const pattern = [
        { x: 0, y: 0, delay: 0.24 },
        { x: 0.7, y: -0.18, delay: 0.38 },
        { x: -0.55, y: 0.52, delay: 0.52 },
        { x: 0.45, y: 0.72, delay: 0.64 },
        { x: -0.2, y: -0.64, delay: 0.78 },
      ];
      pattern.forEach((step) => {
        state.effects.push({
          type: "volleyMark",
          x: clampWorldX(center.x + step.x),
          y: clampWorldY(center.y + step.y),
          age: 0,
          delay: step.delay,
          radius: def.abilities.specialRadius,
          damage: Math.round(def.abilities.specialDamage * damageScale),
          color: def.render.effectColor,
          damageOptions: { specialKnockdown: true },
          triggered: false,
        });
      });
    }

    player.specialCooldown = def.stats.specialCooldown * cooldownScale;
  }

  function updateInput(dt) {
    const player = state.player;
    if (!player || player.dying || state.phase !== "playing") {
      return;
    }

    let moveX = 0;
    let moveY = 0;
    if (isRailStage()) {
      if (state.input.up) {
        moveY -= 1;
      }
      if (state.input.down) {
        moveY += 1;
      }
      if (state.input.left) {
        moveX -= 1;
      }
      if (state.input.right) {
        moveX += 1;
      }
    } else {
      if (state.input.up) {
        moveX -= 1;
        moveY -= 1;
      }
      if (state.input.down) {
        moveX += 1;
        moveY += 1;
      }
      if (state.input.left) {
        moveX -= 1;
        moveY += 1;
      }
      if (state.input.right) {
        moveX += 1;
        moveY -= 1;
      }
    }

    if (moveX !== 0 || moveY !== 0) {
      const dir = normalize(moveX, moveY);
      const moveSpeed =
        player.moveSpeed *
        getPlayerMoveScale(player) *
        (player.specialCharging ? 0.45 : player.jumpActive ? 0.78 : 1);
      player.facing = dir;
      player.vx = dir.x * moveSpeed;
      player.vy = dir.y * moveSpeed;
    } else {
      player.vx *= Math.pow(0.0001, dt);
      player.vy *= Math.pow(0.0001, dt);
    }

    player.x = clampWorldX(player.x + player.vx * dt, "player");
    player.y = clampWorldY(player.y + player.vy * dt);

    if (state.input.jump && !state.jumpLatch) {
      startPlayerJump();
    }
    if (state.input.attack) {
      useBasicAttack();
    }
    if (state.input.transform && !state.transformLatch) {
      startPlayerTransformation();
    }
    if (player.defKey === "mage") {
      if (state.input.special && !state.specialLatch) {
        startMageSpecialCharge();
      }
      if (!state.input.special && state.specialLatch) {
        releaseMageSpecialCharge();
      }
    } else if (state.input.special && !state.specialLatch) {
      useSpecialAttack();
    }
    state.jumpLatch = state.input.jump;
    state.specialLatch = state.input.special;
    state.transformLatch = state.input.transform;
  }

  function updatePlayer(dt) {
    const player = state.player;
    if (!player) {
      return;
    }

    player.basicCooldown = Math.max(0, player.basicCooldown - dt);
    player.specialCooldown = Math.max(0, player.specialCooldown - dt);
    player.jumpCooldown = Math.max(0, player.jumpCooldown - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    player.flash = Math.max(0, player.flash - dt);
    player.bob += dt * 5;
    updateActorAnimation(player, dt);

    if (isRailStage()) {
      player.x = clampWorldX(player.x, "player");
      player.y = clampWorldY(player.y);
      if (
        state.phase === "playing" &&
        state.stage.section === "advance" &&
        player.x > (state.stage.furthestPlayerX || 2.9) + 0.06
      ) {
        state.stage.furthestPlayerX = player.x;
        state.stage.lastForwardAdvanceAt = state.stage.advanceElapsed;
      }
    }

    if (player.jumpActive) {
      player.jumpElapsed += dt;
      if (player.jumpElapsed >= player.jumpDuration) {
        player.jumpActive = false;
        player.jumpElapsed = 0;
        state.effects.push({
          type: "burst",
          x: player.x,
          y: player.y,
          age: 0,
          duration: 0.18,
          radius: 0.5,
          color: getClassDef(player.defKey).render.effectColor,
        });
      }
    }

    if (player.transformActive) {
      player.transformTime = Math.max(0, player.transformTime - dt);
      if (player.transformTime <= 0) {
        player.transformActive = false;
        player.flash = 0.18;
        state.effects.push({
          type: "burst",
          x: player.x,
          y: player.y,
          age: 0,
          duration: 0.22,
          radius: 0.62,
          color: "#b8cbff",
        });
      }
    }

    if (player.defKey === "mage" && player.specialCharging) {
      player.specialChargeTime = Math.min(
        player.specialChargeMax,
        player.specialChargeTime + dt * (player.transformActive ? 1.35 : 1),
      );
      if (player.specialChargeTime >= player.specialChargeMax) {
        releaseMageSpecialCharge();
      }
    }

    if (
      state.phase === "playing" &&
      player.defKey === "mage" &&
      !player.specialReadyAnnounced &&
      player.specialCooldown <= 0
    ) {
      player.specialReadyAnnounced = true;
      playMageCue("ready", {
        key: "mage-ready",
        cooldown: 0.8,
        volume: 0.66,
      });
    }
  }

  function releaseReeanaFireball(enemy, def) {
    const player = state.player;
    if (!player || player.dying || enemy.remove || enemy.dying) {
      return;
    }

    const toPlayer = normalize(player.x - enemy.x, player.y - enemy.y);
    enemy.facing = toPlayer;
    const spawnX = enemy.x + toPlayer.x * 0.46;
    const spawnY = enemy.y + toPlayer.y * 0.22;

    playReeanaCue("basic", {
      key: "reeana-basic",
      cooldown: 0.08,
      volume: 0.52,
      playbackRate: 0.96 + Math.random() * 0.08,
    });
    spawnProjectile({
      kind: "fireball",
      owner: "enemy",
      x: spawnX,
      y: spawnY,
      vx: toPlayer.x * def.abilities.projectileSpeed * (enemy.projectileSpeedScale || 1),
      vy: toPlayer.y * def.abilities.projectileSpeed * (enemy.projectileSpeedScale || 1),
      life: 1.65,
      radius: 0.2,
      damage: def.abilities.projectileDamage,
      color: "#ffd27c",
      trailColor: def.render.effectColor,
    });
    spawnParticles(spawnX, spawnY, "#ffb26a", 5, 1.7);
    spawnParticles(spawnX, spawnY, def.render.effectColor, 4, 1.5);
  }

  function castReeanaFireball(enemy, player, def) {
    const toPlayer = normalize(player.x - enemy.x, player.y - enemy.y);
    enemy.facing = toPlayer;
    const attackDuration = getAnimationDuration(enemy, "basic", 0.85);
    playActorAnimation(enemy, "basic", {
      lock: true,
      duration: attackDuration,
      onEnd: () => releaseReeanaFireball(enemy, def),
    });
    enemy.attackCooldown = enemy.attackCooldownBase || def.stats.attackCooldown;
  }

  function releaseOrcRock(enemy, def) {
    const player = state.player;
    if (!player || player.dying || enemy.remove || enemy.dying) {
      return;
    }

    const toPlayer = normalize(player.x - enemy.x, player.y - enemy.y);
    enemy.facing = toPlayer;
    const spawnX = enemy.x + toPlayer.x * 0.34;
    const spawnY = enemy.y + toPlayer.y * 0.18;
    const scale = enemy.rockThrowScale || 1;

    spawnProjectile({
      kind: "orcRock",
      owner: "enemy",
      x: spawnX,
      y: spawnY,
      vx: toPlayer.x * (enemy.rockThrowSpeed || 6.4),
      vy: toPlayer.y * (enemy.rockThrowSpeed || 6.4),
      life: 1.45,
      radius: 0.18 * scale,
      damage: enemy.rockThrowDamage || Math.max(8, Math.round(def.stats.damage * 0.9)),
      scale,
      color: "#8d765f",
      trailColor: enemy.effectColorOverride || "#c4aa8c",
    });
    spawnParticles(spawnX, spawnY, "#d9c0a2", 3, 1.1);
    spawnParticles(
      spawnX,
      spawnY,
      enemy.effectColorOverride || def.render.effectColor,
      2,
      0.9,
    );
  }

  function castOrcRock(enemy, player, def) {
    const toPlayer = normalize(player.x - enemy.x, player.y - enemy.y);
    enemy.facing = toPlayer;
    playEnemyCue(enemy, "attack");
    playActorAnimation(enemy, "basic", {
      lock: true,
      duration: Math.min(0.44, getAnimationDuration(enemy, "basic", 0.68)),
      onEnd: () => releaseOrcRock(enemy, def),
    });
    enemy.attackCooldown = Math.max(
      enemy.attackCooldownBase || def.stats.attackCooldown,
      0.72,
    );
  }

  function releaseReeanaFireStrike(enemy, def) {
    const player = state.player;
    if (!player || player.dying || enemy.remove || enemy.dying) {
      return;
    }

    const stageOne = isReeanaStageOne(enemy);
    const toPlayer = normalize(player.x - enemy.x, player.y - enemy.y);
    const spreadAxis = normalize(-toPlayer.y, toPlayer.x);
    enemy.facing = toPlayer;

    stopAudioChannel("reeana-charge");
    playReeanaCue("special", {
      key: "reeana-special",
      cooldown: 0.12,
      volume: 0.58,
      playbackRate: 0.94 + Math.random() * 0.08,
    });

    const volleyCount = Math.max(1, enemy.fireStrikeVolleyCount || 1);
    for (let index = 0; index < volleyCount; index += 1) {
      const centeredOffset = index - (volleyCount - 1) / 2;
      const volleyDir =
        centeredOffset === 0
          ? toPlayer
          : normalize(
              toPlayer.x + spreadAxis.x * centeredOffset * (enemy.fireStrikeSpread || 0),
              toPlayer.y + spreadAxis.y * centeredOffset * (enemy.fireStrikeSpread || 0),
            );
      const spawnX = enemy.x + volleyDir.x * 0.52;
      const spawnY = enemy.y + volleyDir.y * 0.24;

      spawnProjectile({
        kind: "fireStrike",
        owner: "enemy",
        x: spawnX,
        y: spawnY,
        vx:
          volleyDir.x *
          def.abilities.fireStrikeProjectileSpeed *
          (enemy.fireStrikeProjectileSpeedScale || 1),
        vy:
          volleyDir.y *
          def.abilities.fireStrikeProjectileSpeed *
          (enemy.fireStrikeProjectileSpeedScale || 1),
        life: stageOne ? 2.05 : 1.9,
        radius: def.abilities.fireStrikeRadius * (enemy.fireStrikeRadiusScale || 1),
        damage: def.abilities.fireStrikeDamage * (enemy.fireStrikeDamageScale || 1),
        scale: enemy.fireStrikeVisualScale || 1,
        trailScale: enemy.fireStrikeTrailScale || enemy.fireStrikeVisualScale || 1,
        impactScale: enemy.fireStrikeVisualScale || 1,
        empowered: stageOne,
        color: stageOne ? "#f7e6ff" : "#ffd1ff",
        trailColor: stageOne ? "#9958ff" : "#8a58ff",
      });
    }

    state.effects.push({
      type: "burst",
      x: enemy.x + toPlayer.x * 0.58,
      y: enemy.y + toPlayer.y * 0.28,
      age: 0,
      duration: 0.42,
      radius: stageOne ? 1.86 : 1.46,
      color: stageOne ? "#bf86ff" : "#a26bff",
    });
    spawnParticles(
      enemy.x + toPlayer.x * 0.58,
      enemy.y + toPlayer.y * 0.28,
      "#f2d2ff",
      stageOne ? 16 : 10,
      stageOne ? 3.2 : 2.4,
    );
    spawnParticles(
      enemy.x + toPlayer.x * 0.58,
      enemy.y + toPlayer.y * 0.28,
      stageOne ? "#9f67ff" : "#8a58ff",
      stageOne ? 18 : 12,
      stageOne ? 3.6 : 2.8,
    );
    state.cameraShake = Math.max(state.cameraShake, stageOne ? 0.3 : 0.24);
  }

  function castReeanaFireStrike(enemy, player, def) {
    const stageOne = isReeanaStageOne(enemy);
    enemy.facing = normalize(player.x - enemy.x, player.y - enemy.y);
    triggerSpecialPresentation(getReeanaFireStrikePresentation(enemy, def));
    const chargeState =
      stageOne && hasAnimation(enemy, "stageOneCharge")
        ? "stageOneCharge"
        : "charge";
    const chargeDuration = getAnimationDuration(enemy, chargeState, 0.95);
    const specialState =
      stageOne && hasAnimation(enemy, "stageOneSpecial")
        ? "stageOneSpecial"
        : "special";
    const attackDuration = getAnimationDuration(enemy, specialState, 0.85);
    playReeanaCue("charge", {
      key: "reeana-charge",
      cooldown: 0.12,
      volume: 0.5,
      playbackRate: 0.98 + Math.random() * 0.06,
      channel: "reeana-charge",
      loop: true,
    });
    playActorAnimation(enemy, chargeState, {
      lock: true,
      duration: chargeDuration,
      onEnd: () => {
        stopAudioChannel("reeana-charge");
        playActorAnimation(enemy, specialState, {
          lock: true,
          duration: attackDuration,
          onEnd: () => releaseReeanaFireStrike(enemy, def),
        });
      },
    });
    enemy.attackCooldown = Math.max(
      enemy.attackCooldown,
      chargeDuration + attackDuration + 0.25,
    );
    enemy.specialCooldown = enemy.specialCooldownBase || def.stats.specialCooldown;
    state.cameraShake = Math.max(state.cameraShake, 0.12);
  }

  function updateReeanaBossEnemy(enemy, player, dt) {
    const def = getEnemyDef(enemy.defKey);
    const chase = normalize(player.x - enemy.x, player.y - enemy.y);
    const stageOne = isReeanaStageOne(enemy);

    if (
      stageOne &&
      !enemy.summonTriggered &&
      enemy.hp > 0 &&
      enemy.hp <= enemy.maxHp * 0.5 &&
      state.phase === "playing"
    ) {
      startReeanaSummonDialogue(enemy);
      return;
    }

    if (enemy.flashStepCooldown !== Infinity) {
      enemy.flashStepCooldown = Math.max(0, enemy.flashStepCooldown - dt);
    }
    enemy.flashStepIdleRemaining = Math.max(0, enemy.flashStepIdleRemaining - dt);

    if (
      enemy.animLocked &&
      (
        enemy.animState === "basic" ||
        enemy.animState === "charge" ||
        enemy.animState === "stageOneCharge" ||
        enemy.animState === "special" ||
        enemy.animState === "stageOneSpecial"
      )
    ) {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.facing = chase;
      updateActorAnimation(enemy, dt);
      return;
    }

    if (stageOne && enemy.flashStepActive) {
      updateReeanaFlashStep(enemy, dt);
      updateActorAnimation(enemy, dt);
      return;
    }

    const spacing = distance(player, enemy);

    if (stageOne) {
      if (
        enemy.summonTriggered &&
        !enemy.summonRecallUsed &&
        enemy.summonRecallAt > 0 &&
        state.time >= enemy.summonRecallAt &&
        !enemy.animLocked
      ) {
        enemy.summonRecallUsed = true;
        startReeanaSummonDialogue(enemy, {
          force: true,
          totalCount: Math.max(48, (enemy.summonTotalCount || 24) * 2),
          batchSize: Math.max(enemy.summonBatchSize || 6, 6),
        });
        updateActorAnimation(enemy, dt);
        return;
      }

      enemy.loopStageOneIdle = false;
      if (enemy.summonWaveActive) {
        if (enemy.summonSpawnRemaining > 0) {
          enemy.summonSpawnTimer = Math.max(0, enemy.summonSpawnTimer - dt);
          while (
            enemy.summonSpawnRemaining > 0 &&
            enemy.summonSpawnTimer <= 0
          ) {
            const batchCount = Math.min(
              enemy.summonBatchSize || 6,
              enemy.summonSpawnRemaining,
            );
            spawnReeanaSummonWave(enemy, {
              intro: true,
              count: batchCount,
              batchIndex: enemy.summonBatchIndex || 0,
              showBanner: false,
            });
            enemy.summonSpawnRemaining = Math.max(
              0,
              enemy.summonSpawnRemaining - batchCount,
            );
            enemy.summonBatchIndex = (enemy.summonBatchIndex || 0) + 1;
            enemy.summonSpawnTimer += enemy.summonSpawnInterval || 1.25;
          }
        }

        const liveMinions = getLiveReeanaSummonMinions();
        if (!liveMinions.length && enemy.summonSpawnRemaining <= 0) {
          enemy.summonWaveActive = false;
          enemy.loopStageOneIdle = false;
          enemy.summonSpawnTimer = 0;
          enemy.flashStepCooldown = Math.min(enemy.flashStepCooldown, 0.42);
          enemy.specialCooldown = Math.min(enemy.specialCooldown, 1.2);
        } else {
          enemy.loopStageOneIdle = true;
          enemy.vx = 0;
          enemy.vy = 0;
          enemy.x = enemy.summonHoldX ?? enemy.x;
          enemy.y = enemy.summonHoldY ?? enemy.y;
          enemy.facing = chase;
          updateActorAnimation(enemy, dt);
          return;
        }
      }

      enemy.vx *= 0.18;
      enemy.vy *= 0.18;
      enemy.facing = chase;

      if (
        !player.dying &&
        spacing <= def.abilities.fireStrikeRange + 0.55 &&
        enemy.specialCooldown <= 0 &&
        enemy.flashStepIdleRemaining <= 0.08
      ) {
        castReeanaFireStrike(enemy, player, def);
        updateActorAnimation(enemy, dt);
        return;
      }

      if (
        enemy.flashStepCooldown <= 0 &&
        (
          enemy.flashStepIdleRemaining <= 0 ||
          spacing < def.abilities.preferredRange - 0.4 ||
          spacing > def.abilities.preferredRange + 1.05
        )
      ) {
        startReeanaFlashStep(enemy, player);
        updateActorAnimation(enemy, dt);
        return;
      }

      updateActorAnimation(enemy, dt);
      return;
    }

    const retreat = normalize(enemy.x - player.x, enemy.y - player.y);
    const strafe = normalize(-chase.y, chase.x);
    const preferredRange = def.abilities.preferredRange;
    const speedFactor = spacing < 1.25 ? 0.22 : 1;
    let moveDir = { x: 0, y: 0 };
    if (spacing > preferredRange + 0.38) {
      moveDir = chase;
    } else if (spacing < preferredRange - 0.72) {
      moveDir = retreat;
    } else {
      const strafeSign = Math.sin(state.time * 1.1 + enemy.bob) >= 0 ? 1 : -1;
      moveDir = { x: strafe.x * strafeSign, y: strafe.y * strafeSign * 0.6 };
    }

    if (isRailStage()) {
      const bounds = getWorldBounds();
      enemy.vx += moveDir.x * enemy.moveSpeed * speedFactor * dt * 3.8;
      enemy.vy += moveDir.y * enemy.moveSpeed * speedFactor * dt * 4.2;
      enemy.vx *= 0.88;
      enemy.vy *= 0.84;
      const nextX = enemy.x + enemy.vx * dt;
      enemy.x = clamp(nextX, bounds.minX + 2.4, bounds.maxX - 0.25);
      enemy.y = clampWorldY(enemy.y + enemy.vy * dt);
    } else {
      enemy.vx += moveDir.x * enemy.moveSpeed * speedFactor * dt * 4;
      enemy.vy += moveDir.y * enemy.moveSpeed * speedFactor * dt * 4;
      enemy.vx *= 0.86;
      enemy.vy *= 0.86;
      enemy.x = clampWorldX(enemy.x + enemy.vx * dt);
      enemy.y = clampWorldY(enemy.y + enemy.vy * dt);
    }

    const moveSpeed = Math.hypot(enemy.vx, enemy.vy);
    enemy.facing =
      !enemy.animLocked && moveSpeed > 0.12
        ? normalize(enemy.vx, enemy.vy)
        : chase;

    if (
      !player.dying &&
      spacing <= def.abilities.fireStrikeRange &&
      enemy.specialCooldown <= 0
    ) {
      castReeanaFireStrike(enemy, player, def);
    } else if (
      !player.dying &&
      spacing <= def.abilities.basicRange &&
      enemy.attackCooldown <= 0
    ) {
      castReeanaFireball(enemy, player, def);
    }

    updateActorAnimation(enemy, dt);
  }

  function updateEnemies(dt) {
    const player = state.player;
    if (!player) {
      return;
    }

    if (state.phase !== "playing") {
      for (const enemy of state.enemies) {
        enemy.flash = Math.max(0, enemy.flash - dt);
        updateReeanaEmpoweredMinionFx(enemy, dt);
        if (enemy.defKey === "reeanaZu") {
          updateReeanaAfterimages(enemy, dt);
        }
        enemy.bob +=
          dt *
          (enemy.defKey === "scout"
            ? 6.5
            : enemy.defKey === "brute"
              ? 3.2
              : 4.2);
        if (
          enemy.defKey === "reeanaZu" &&
          enemy.summonWaveActive
        ) {
          enemy.loopStageOneIdle = true;
          enemy.vx = 0;
          enemy.vy = 0;
          enemy.x = enemy.summonHoldX ?? enemy.x;
          enemy.y = enemy.summonHoldY ?? enemy.y;
          enemy.facing = normalize(player.x - enemy.x, player.y - enemy.y);
        }
        if (enemy.summonedByReeana && updateReeanaSummonIntro(enemy, dt)) {
          continue;
        }
        updateActorAnimation(enemy, dt);
      }
      state.enemies = state.enemies.filter((enemy) => !enemy.remove);
      return;
    }

    for (const enemy of state.enemies) {
      enemy.flash = Math.max(0, enemy.flash - dt);
      updateReeanaEmpoweredMinionFx(enemy, dt);
      enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      enemy.specialCooldown = Math.max(0, (enemy.specialCooldown || 0) - dt);
      if (enemy.defKey === "reeanaZu") {
        updateReeanaAfterimages(enemy, dt);
      }
      enemy.bob +=
        dt *
        (enemy.defKey === "scout"
          ? 6.5
          : enemy.defKey === "brute"
            ? 3.2
            : enemy.defKey === "reeanaZu"
              ? 2.4
              : 4.2);

      if (enemy.remove || enemy.dying) {
        updateActorAnimation(enemy, dt);
        continue;
      }

      if (enemy.defKey === "reeanaZu") {
        updateReeanaBossEnemy(enemy, player, dt);
        continue;
      }
      if (enemy.summonedByReeana && updateReeanaSummonIntro(enemy, dt)) {
        continue;
      }

      const chase = normalize(player.x - enemy.x, player.y - enemy.y);
      enemy.facing = chase;
      const spacing = distance(player, enemy);
      const retreat = normalize(enemy.x - player.x, enemy.y - player.y);
      const strafe = normalize(-chase.y, chase.x);
      const speedFactor = spacing < 1 ? 0.25 : 1;
      const rockThrower = enemy.rockThrower && !player.dying;
      let moveDir = chase;
      if (rockThrower) {
        if (spacing > (enemy.rockThrowMaxRange || 7.2) + 0.35) {
          moveDir = chase;
        } else if (spacing < (enemy.rockThrowMinRange || 2.6) - 0.18) {
          moveDir = retreat;
        } else {
          const strafeSign = Math.sin(state.time * 1.2 + enemy.bob) >= 0 ? 1 : -1;
          moveDir = {
            x: strafe.x * 0.48 * strafeSign,
            y: strafe.y * 0.32 * strafeSign,
          };
        }
      }
      if (isRailStage()) {
        const bounds = getWorldBounds();
        enemy.vx += moveDir.x * enemy.moveSpeed * speedFactor * dt * 4.3;
        enemy.vy += moveDir.y * enemy.moveSpeed * speedFactor * dt * 5.1;
        enemy.vx *= 0.86;
        enemy.vy *= 0.82;
        const nextX = enemy.x + enemy.vx * dt;
        if (nextX < bounds.minX - 1.4) {
          enemy.remove = true;
          continue;
        }
        enemy.x = clamp(nextX, bounds.minX - 0.2, bounds.maxX);
        enemy.y = clampWorldY(enemy.y + enemy.vy * dt);
      } else {
        enemy.vx += chase.x * enemy.moveSpeed * speedFactor * dt * 4.8;
        enemy.vy += chase.y * enemy.moveSpeed * speedFactor * dt * 4.8;
        enemy.vx *= 0.84;
        enemy.vy *= 0.84;
        enemy.x = clampWorldX(enemy.x + enemy.vx * dt);
        enemy.y = clampWorldY(enemy.y + enemy.vy * dt);
      }

      const def = getEnemyDef(enemy.defKey);
      const attackRange = enemy.radius + player.radius + 0.14;
      if (
        spacing <= attackRange &&
        enemy.attackCooldown <= 0 &&
        !player.dying
      ) {
        playEnemyCue(enemy, "attack");
        damagePlayer(
          enemy.damage || def.stats.damage,
          enemy.effectColorOverride || def.render.effectColor,
        );
        playActorAnimation(enemy, "basic", {
          lock: true,
          duration: getAnimationDuration(enemy, "basic"),
        });
        enemy.attackCooldown = enemy.attackCooldownBase || def.stats.attackCooldown;
      } else if (
        rockThrower &&
        spacing >= (enemy.rockThrowMinRange || 2.6) &&
        spacing <= (enemy.rockThrowMaxRange || 7.2) &&
        enemy.attackCooldown <= 0 &&
        !player.dying
      ) {
        castOrcRock(enemy, player, def);
      }

      updateActorAnimation(enemy, dt);
    }

    state.enemies = state.enemies.filter((enemy) => !enemy.remove);
  }

  function updateProjectiles(dt) {
    const player = state.player;

    for (const projectile of state.projectiles) {
      if (projectile.delay > 0) {
        projectile.delay -= dt;
        continue;
      }

      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.life -= dt;

      if (projectile.owner !== "player") {
        if (
          player &&
          !player.dying &&
          distance(projectile, player) <= projectile.radius + player.radius
        ) {
          damagePlayer(projectile.damage, projectile.trailColor);
          projectile.life = 0;
          state.effects.push({
            type: "burst",
            x: projectile.x,
            y: projectile.y,
            age: 0,
            duration: 0.22,
            radius:
              projectile.kind === "fireStrike"
                ? 1.18 * (projectile.impactScale || projectile.scale || 1)
                : projectile.kind === "fireball"
                  ? 0.72
                  : 0.5,
            color: projectile.trailColor,
          });
          spawnParticles(
            projectile.x,
            projectile.y,
            "#ffd27c",
            projectile.kind === "fireStrike"
              ? Math.round(8 * (projectile.impactScale || projectile.scale || 1))
              : 4,
            projectile.kind === "fireStrike"
              ? 2.4 * (projectile.impactScale || projectile.scale || 1)
              : 1.8,
          );
          spawnParticles(
            projectile.x,
            projectile.y,
            projectile.trailColor,
            projectile.kind === "fireStrike"
              ? Math.round(12 * (projectile.impactScale || projectile.scale || 1))
              : 6,
            projectile.kind === "fireStrike"
              ? 2.8 * (projectile.impactScale || projectile.scale || 1)
              : 2.1,
          );
          if (projectile.kind === "fireStrike") {
            state.cameraShake = Math.max(
              state.cameraShake,
              0.22 + ((projectile.impactScale || projectile.scale || 1) - 1) * 0.08,
            );
          }
        }
        continue;
      }

      for (const enemy of state.enemies) {
        if (enemy.remove || enemy.dying) {
          continue;
        }
        if (distance(projectile, enemy) <= projectile.radius + enemy.radius) {
          const push = normalize(projectile.vx || 0.01, projectile.vy || 0.01);
          damageEnemy(
            enemy,
            projectile.damage,
            { x: push.x * 2.1, y: push.y * 2.1 },
            { color: projectile.trailColor },
          );
          projectile.life = 0;
          state.effects.push({
            type: "burst",
            x: projectile.x,
            y: projectile.y,
            age: 0,
            duration: 0.24,
            radius:
              projectile.kind === "arcane"
                ? 0.7
                : projectile.kind === "shock"
                  ? 0.38
                  : 0.5,
            color:
              projectile.kind === "shock" ? "#eef7ff" : projectile.trailColor,
          });
          break;
        }
      }
    }

    const bounds = getWorldBounds();
    state.projectiles = state.projectiles.filter(
      (projectile) =>
        projectile.life > 0 &&
        projectile.x >= bounds.minX - 1 &&
        projectile.x <= bounds.maxX + 1 &&
        projectile.y >= bounds.minY - 1 &&
        projectile.y <= bounds.maxY + 1,
    );
  }

  function updateEffects(dt) {
    for (const effect of state.effects) {
      effect.age += dt;

      if (effect.type === "reeanaBaseIntroWalk") {
        const actor = effect.actor;
        if (actor) {
          const walkRatio = clamp(
            effect.age / Math.max(0.01, effect.walkDuration || effect.duration),
            0,
            1,
          );
          const walkEase = easeOutCubic(walkRatio);
          actor.sceneTransformed = false;
          actor.x = lerp(actor.sceneStartX, actor.sceneTargetX, walkEase);
          actor.y = lerp(actor.sceneStartY, actor.sceneTargetY, walkEase);
          actor.facing = { x: -1, y: 0 };
          actor.visualFacing = "left";

          if (walkRatio < 1 && hasAnimation(actor, "move")) {
            actor.sceneMode = "walkIn";
            actor.sceneModeAge = effect.age;
            actor.sceneLoopTime += dt * 1.05;
            actor.animState = "move";
            actor.animTime = actor.sceneLoopTime;
          } else {
            if (actor.sceneMode !== "idle") {
              actor.sceneLoopTime = 0;
            }
            actor.sceneMode = "idle";
            actor.sceneModeAge = effect.age;
            actor.sceneLoopTime += dt;
            actor.animState = "idle";
            actor.animTime = actor.sceneLoopTime;
          }
        }

        if (!effect.complete && effect.age >= effect.duration) {
          effect.complete = true;
          startBossIntroDialogue(effect.dialogueKey, {
            startLineIndex: effect.dialogueStartLineIndex,
            sourceActor: effect.actor,
          });
        }
        continue;
      }

      if (effect.type === "reeanaEndingVictory") {
        effect.particleTimer = Math.max(0, effect.particleTimer - dt);
        const spoiler = getReeanaEndingSpoilerState(effect);
        if (effect.audioSequence) {
          effect.audioSequence.age = effect.age;
          syncDialogueTransitionAudio(effect.audioSequence);
        }
        const fadeElapsed = Math.max(0, effect.age - effect.fadeStart);
        if (fadeElapsed < effect.fadeDuration && effect.particleTimer <= 0) {
          spawnParticles(effect.actor.x, effect.actor.y, "#ffe6ff", 2, 1.1);
          spawnParticles(effect.actor.x, effect.actor.y, "#f98aff", 1, 0.9);
          effect.particleTimer = 0.08;
        }
        if (
          effect.age >= effect.flashStart &&
          effect.age <= effect.flashEnd &&
          getReeanaEndingActorOpacity(effect) > 0.03
        ) {
          const flashProgress = clamp(
            (effect.age - effect.flashStart) /
              Math.max(0.0001, effect.flashEnd - effect.flashStart),
            0,
            1,
          );
          state.cameraShake = Math.max(
            state.cameraShake,
            0.08 + easeOutCubic(flashProgress) * 0.2,
          );
        }
        if (
          isRailStage() &&
          state.stage &&
          state.player &&
          effect.age >= effect.creditsDelay
        ) {
          if (effect.creditsCameraTargetX === null) {
            const metrics = getRailProjectionMetrics();
            effect.creditsCameraTargetX = clamp(
              state.player.x -
                (state.viewport.width * 0.5 - metrics.marginLeft) /
                  metrics.pixelsPerUnit,
              0,
              state.stage.length,
            );
          }
          state.stage.cameraX = lerp(
            state.stage.cameraX,
            effect.creditsCameraTargetX,
            1 - Math.pow(0.0008, dt),
          );
          if (
            Math.abs(state.stage.cameraX - effect.creditsCameraTargetX) < 0.02
          ) {
            state.stage.cameraX = effect.creditsCameraTargetX;
            effect.creditsCameraCentered = true;
          }
        }
        if (
          effect.age > effect.flashEnd ||
          getReeanaEndingActorOpacity(effect) <= 0.03
        ) {
          state.cameraShake = 0;
        }
        if (!effect.audioStopped && effect.age >= effect.fadeAudioStopAt) {
          stopReeanaTransformationAudio();
          effect.audioStopped = true;
        }
        if (!effect.musicStarted && effect.age >= effect.musicStartAt) {
          effect.musicStarted = true;
          playMusicTrack("reeanaEndingVictory");
        }
        if (effect.musicStarted) {
          const music = state.audio.music.current;
          const baseVolume = clamp(
            MUSIC_TRACKS.reeanaEndingVictory?.volume ?? 1,
            0,
            1,
          );
          if (
            music &&
            state.audio.music.currentKey === "reeanaEndingVictory"
          ) {
            music.volume = baseVolume * (1 - spoiler.creditsFadeProgress);
          }
          if (spoiler.creditsFadeProgress >= 1 && music) {
            stopMusic({ reset: false });
            effect.musicStarted = false;
          }
        }
        if (
          !effect.spoilerScreamPlayed &&
          spoiler.spoilerElapsed >= 0
        ) {
          stopMusic({ reset: false });
          playReeanaCue("transformScream", {
            key: "reeana-spoiler-scream",
            channel: "reeana-transform-voice",
            volume: 0.82,
            playbackRate: 0.94,
          });
          effect.spoilerScreamPlayed = true;
        }
        if (
          effect.spoilerScreamPlayed &&
          effect.spoilerLaughCycle < 0 &&
          !effect.spoilerLaughFinished &&
          spoiler.spoilerElapsed >= (effect.spoilerLaughDelay || 0.34)
        ) {
          startReeanaSpoilerLaughCycle(effect);
        }
        if (effect.spoilerLaughStarted && !effect.spoilerLaughFinished) {
          const laughAudio = state.audio.channels.get("reeana-spoiler-laugh");
          if (laughAudio) {
            const duration =
              Number.isFinite(laughAudio.duration) && laughAudio.duration > 0
                ? laughAudio.duration
                : null;
            if (duration) {
              const fadeProgress = clamp(laughAudio.currentTime / duration, 0, 1);
              laughAudio.volume = lerp(
                effect.spoilerLaughCycleStartVolume ?? laughAudio.volume,
                effect.spoilerLaughCycleEndVolume ?? 0,
                fadeProgress,
              );
            }
          } else if (!startReeanaSpoilerLaughCycle(effect)) {
            effect.spoilerLaughStarted = false;
            effect.spoilerLaughFinished = true;
          }
        }
        continue;
      }

      if (effect.type === "dialogueScene") {
        updateDialogueSceneSceneActors(effect, dt);

        if (effect.transition) {
          effect.transition.age += dt;
          syncDialogueTransitionAudio(effect.transition);
          if (effect.transition.speakerKey === "reeana") {
            state.cameraShake = Math.max(
              state.cameraShake,
              0.16 + Math.max(0, Math.sin(effect.transition.age * 18)) * 0.12,
            );
          }

          if (effect.transition.age >= effect.transition.duration) {
            effect.transition = null;
            effect.lineIndex += 1;
            effect.visibleChars = 0;
            effect.charProgress = 0;
            if (effect.lineIndex >= effect.lines.length) {
              finishDialogueScene(effect);
            }
          }
          continue;
        }

        const line = effect.lines[effect.lineIndex];
        if (!line) {
          finishDialogueScene(effect);
          continue;
        }

        if (effect.advanceRequested) {
          effect.advanceRequested = false;
          if (line.transitionAfter) {
            effect.transition = {
              ...line.transitionAfter,
              age: 0,
            };
            syncDialogueTransitionAudio(effect.transition);
            continue;
          }
          effect.lineIndex += 1;
          effect.visibleChars = 0;
          effect.charProgress = 0;

          if (effect.lineIndex >= effect.lines.length) {
            finishDialogueScene(effect);
          }
          continue;
        }

        if (effect.visibleChars < line.text.length) {
          effect.charProgress = Math.min(
            line.text.length,
            effect.charProgress +
              dt * (line.charsPerSecond || effect.charsPerSecond),
          );
          effect.visibleChars = Math.min(
            line.text.length,
            Math.floor(effect.charProgress),
          );
        }
        if (
          effect.autoFinishAfter !== null &&
          effect.age >= effect.autoFinishAfter &&
          effect.lineIndex >= effect.lines.length - 1 &&
          effect.visibleChars >= line.text.length
        ) {
          finishDialogueScene(effect);
        }
        continue;
      }

      if (effect.type === "specialCutIn") {
        if (effect.impactDelay > 0 && effect.leadInShake > 0) {
          const leadWindow = 0.18;
          const anticipation = clamp(
            (effect.age - Math.max(0, effect.impactDelay - leadWindow)) /
              leadWindow,
            0,
            1,
          );
          if (anticipation > 0 && effect.age < effect.impactDelay) {
            state.uiShake = Math.max(
              state.uiShake,
              effect.leadInShake * anticipation,
            );
          }
        }
        continue;
      }

      if (effect.type === "lightningMark" && !effect.triggered) {
        const stormRatio = getLightningStormChargeRatio(effect);
        if (stormRatio > 0) {
          state.uiShake = Math.max(
            state.uiShake,
            0.05 + stormRatio * 0.18 * (effect.intensity || 1) * 0.3,
          );
          state.cameraShake = Math.max(
            state.cameraShake,
            stormRatio * 0.04 * (effect.intensity || 1),
          );
          if (state.player?.defKey === "mage" && !state.player.dying) {
            state.player.flash = Math.max(
              state.player.flash,
              0.04 + stormRatio * 0.18,
            );
          }
        }
      }

      if (
        effect.type === "volleyMark" &&
        !effect.triggered &&
        effect.age >= effect.delay
      ) {
        effect.triggered = true;
        effect.explosionAge = 0;
        hitEnemiesInCircle(
          effect.x,
          effect.y,
          effect.radius,
          effect.damage,
          2.8,
          effect.color,
          effect.damageOptions,
        );
        state.effects.push({
          type: "burst",
          x: effect.x,
          y: effect.y,
          age: 0,
          duration: 0.28,
          radius: 0.92,
          color: effect.color,
        });
        spawnParticles(effect.x, effect.y, effect.color, 6, 1.8);
        state.cameraShake = Math.max(state.cameraShake, 0.11);
      }

      if (
        effect.type === "lightningMark" &&
        !effect.triggered &&
        effect.age >= effect.delay
      ) {
        effect.triggered = true;
        effect.explosionAge = 0;
        const struckEnemies = collectEnemiesInCircle(
          effect.x,
          effect.y,
          effect.radius,
        );
        effect.chainTargets = struckEnemies.map((hit, index) => ({
          x: hit.enemy.x,
          y: hit.enemy.y,
          seed: effect.seed + index * 0.58 + Math.random() * 0.21,
        }));
        playMageCue("specialImpact", {
          key: "mage-special-impact",
          volume: 0.72,
          maxDuration: 2,
        });
        struckEnemies.forEach((hit) => {
          const push = normalize(hit.dx || 0.01, hit.dy || 0.01);
          damageEnemy(
            hit.enemy,
            effect.damage,
            { x: push.x * 3, y: push.y * 3 },
            { color: effect.color, specialKnockdown: true },
          );
        });
        spawnParticles(effect.x, effect.y, "#eef7ff", 6, 2.3);
        spawnParticles(effect.x, effect.y, effect.color, 8, 2.1);
        effect.chainTargets.forEach((target) => {
          spawnParticles(target.x, target.y, "#eef7ff", 2, 1.4);
          spawnParticles(target.x, target.y, effect.color, 2, 1.2);
        });
        state.uiShake = Math.max(
          state.uiShake,
          effect.uiShake || 0.64 * (effect.intensity || 1),
        );
        state.cameraShake = Math.max(
          state.cameraShake,
          0.26 * (effect.intensity || 1),
        );
      }

      if (
        (effect.type === "volleyMark" || effect.type === "lightningMark") &&
        effect.triggered
      ) {
        effect.explosionAge += dt;
      }
    }

    state.effects = state.effects.filter((effect) => {
      if (effect.type === "reeanaEndingVictory") {
        return true;
      }
      if (effect.type === "reeanaBaseIntroWalk") {
        return !effect.complete && effect.age <= effect.duration;
      }
      if (effect.type === "banner") {
        return effect.age <= effect.duration;
      }
      if (effect.type === "dialogueScene") {
        return !effect.complete;
      }
      if (effect.type === "specialCutIn") {
        return effect.age <= effect.duration;
      }
      if (effect.type === "volleyMark") {
        return effect.age <= effect.delay + 0.34;
      }
      if (effect.type === "lightningMark") {
        return effect.age <= effect.delay + (effect.afterimageDuration || 0.42);
      }
      return effect.age <= effect.duration;
    });
  }

  function updateCollectibles(dt) {
    const player = state.player;
    const bounds = getWorldBounds();

    for (const collectible of state.collectibles) {
      collectible.age += dt;
      collectible.life -= dt;
      collectible.x += collectible.vx * dt;
      collectible.y += collectible.vy * dt;
      collectible.vx *= 0.84;
      collectible.vy *= 0.84;

      if (player && !player.dying && state.phase === "playing") {
        const dx = player.x - collectible.x;
        const dy = player.y - collectible.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1.8) {
          const pull = normalize(dx || 0.01, dy || 0.01);
          const magnet = clamp(1.8 - dist, 0.15, 1.5);
          collectible.vx += pull.x * magnet * dt * 8.5;
          collectible.vy += pull.y * magnet * dt * 8.5;
        }
        if (dist <= player.radius + 0.5) {
          collectPickup(collectible);
        }
      }
    }

    state.collectibles = state.collectibles.filter(
      (collectible) =>
        !collectible.remove &&
        collectible.life > 0 &&
        collectible.x >= bounds.minX - 2 &&
        collectible.x <= bounds.maxX + 2 &&
        collectible.y >= bounds.minY - 2 &&
        collectible.y <= bounds.maxY + 2,
    );
  }

  function updateParticles(dt) {
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.94;
      particle.vy *= 0.94;
      particle.life -= dt;
    }
    state.particles = state.particles.filter((particle) => particle.life > 0);
  }

  function updateSpawning(dt) {
    if (isRailStage()) {
      if (state.phase !== "playing" || state.stage.section !== "advance") {
        return;
      }

      if (state.stage.hordeSpawnRemaining > 0) {
        state.stage.hordeSpawnTimer -= dt;
        if (state.stage.hordeSpawnTimer <= 0) {
          spawnEnemy({ side: "left" });
          state.stage.hordeSpawnRemaining -= 1;
          state.stage.hordeSpawnTimer = 0.08 + Math.random() * 0.08;
        }
      }

      state.stage.spawnTimer -= dt;
      if (state.stage.spawnTimer <= 0) {
        spawnEnemy();
        state.stage.spawnTimer =
          Math.max(0.42, 0.88 - getStageProgress() * 0.24) *
          (0.82 + Math.random() * 0.34);
      }
      return;
    }

    if (state.phase !== "playing") {
      return;
    }

    if (state.spawnRemaining > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy();
        state.spawnRemaining -= 1;
        state.spawnTimer = Math.max(0.28, 0.82 - state.wave * 0.03);
      }
    } else if (!state.enemies.length) {
      prepareNextWave();
    }
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    state.viewport.width = rect.width;
    state.viewport.height = rect.height;
    resizeFogCanvas();
    renderSelectionPreviews();
  }

  function drawRailParallaxBand(
    baseY,
    minHeight,
    maxHeight,
    color,
    speed,
    segmentWidth,
  ) {
    const offset = -((state.stage.cameraX * speed * 120) % segmentWidth);
    ctx.fillStyle = color;

    for (
      let i = -2;
      i < Math.ceil(state.viewport.width / segmentWidth) + 3;
      i += 1
    ) {
      const seed = i + Math.floor(state.stage.cameraX * speed * 2.2);
      const width = segmentWidth * (0.76 + (Math.sin(seed * 1.83) + 1) * 0.12);
      const height = lerp(
        minHeight,
        maxHeight,
        (Math.sin(seed * 2.37) + 1) * 0.5,
      );
      const x = offset + i * segmentWidth;
      const trunkX = x + width * 0.48;
      const crownY = baseY - height;

      ctx.fillRect(
        trunkX,
        baseY - height * 0.34,
        Math.max(6, width * 0.06),
        height * 0.36,
      );

      ctx.beginPath();
      ctx.moveTo(x - width * 0.08, baseY);
      ctx.lineTo(x + width * 0.08, crownY + height * 0.54);
      ctx.lineTo(x + width * 0.18, crownY + height * 0.22);
      ctx.lineTo(x + width * 0.34, crownY + height * 0.42);
      ctx.lineTo(x + width * 0.46, crownY);
      ctx.lineTo(x + width * 0.62, crownY + height * 0.3);
      ctx.lineTo(x + width * 0.74, crownY + height * 0.12);
      ctx.lineTo(x + width * 0.92, crownY + height * 0.48);
      ctx.lineTo(x + width, baseY);
      ctx.closePath();
      ctx.fill();

      if (seed % 2 === 0) {
        ctx.fillRect(
          x + width * 0.18,
          baseY - height * 0.22,
          Math.max(5, width * 0.05),
          height * 0.22,
        );
      }
    }
  }

  function drawRailStarField(
    count,
    color,
    speed,
    minRadius = 0.7,
    maxRadius = 1.8,
  ) {
    const width = state.viewport.width;
    const height = state.viewport.height * 0.42;

    for (let i = 0; i < count; i += 1) {
      const seed = i * 17.17 + 3.41;
      const worldX = ((seed * 173.3) % 1) * (width * 2.8);
      const screenX =
        (((worldX - state.stage.cameraX * speed * 120) % (width * 1.4)) +
          width * 1.4) %
        (width * 1.4);
      const screenY = 18 + ((seed * 97.9) % 1) * height;
      const twinkle =
        0.45 +
        (Math.sin(state.time * (1.2 + (i % 5) * 0.24) + i * 1.91) + 1) * 0.25;
      const radius = lerp(minRadius, maxRadius, (seed * 53.2) % 1);
      ctx.fillStyle = toRgba(
        color,
        twinkle * (0.36 + ((seed * 11.7) % 1) * 0.5),
      );
      ctx.beginPath();
      ctx.arc(screenX - width * 0.2, screenY, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRailCloudLayer(
    baseY,
    color,
    speed,
    segmentWidth,
    minWidth,
    maxWidth,
    minHeight,
    maxHeight,
  ) {
    const offset = -((state.stage.cameraX * speed * 110) % segmentWidth);
    ctx.fillStyle = color;

    for (
      let i = -2;
      i < Math.ceil(state.viewport.width / segmentWidth) + 3;
      i += 1
    ) {
      const seed = i + Math.floor(state.stage.cameraX * speed * 1.6);
      const width = lerp(minWidth, maxWidth, (Math.sin(seed * 1.37) + 1) * 0.5);
      const height = lerp(
        minHeight,
        maxHeight,
        (Math.cos(seed * 1.91) + 1) * 0.5,
      );
      const x = offset + i * segmentWidth + Math.sin(seed * 2.4) * 18;
      const y = baseY + Math.cos(seed * 1.33) * 10;

      ctx.beginPath();
      ctx.ellipse(
        x + width * 0.2,
        y,
        width * 0.28,
        height * 0.44,
        0,
        0,
        Math.PI * 2,
      );
      ctx.ellipse(
        x + width * 0.46,
        y - height * 0.12,
        width * 0.32,
        height * 0.52,
        0,
        0,
        Math.PI * 2,
      );
      ctx.ellipse(
        x + width * 0.72,
        y + height * 0.04,
        width * 0.26,
        height * 0.4,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  function drawRailRidgeline(
    baseY,
    color,
    speed,
    segmentWidth,
    minHeight,
    maxHeight,
  ) {
    const offset = -((state.stage.cameraX * speed * 120) % segmentWidth);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-40, state.viewport.height);

    for (
      let i = -2;
      i < Math.ceil(state.viewport.width / segmentWidth) + 3;
      i += 1
    ) {
      const seed = i + Math.floor(state.stage.cameraX * speed * 1.8);
      const x = offset + i * segmentWidth;
      const peakHeight = lerp(
        minHeight,
        maxHeight,
        (Math.sin(seed * 1.71) + 1) * 0.5,
      );
      const peakY = baseY - peakHeight;
      ctx.lineTo(x - segmentWidth * 0.22, baseY);
      ctx.lineTo(x + segmentWidth * 0.18, peakY);
      ctx.lineTo(x + segmentWidth * 0.54, baseY - peakHeight * 0.38);
      ctx.lineTo(x + segmentWidth * 0.9, baseY);
    }

    ctx.lineTo(state.viewport.width + 40, state.viewport.height);
    ctx.closePath();
    ctx.fill();
  }

  function drawRailDistantFeatures(baseY, color, speed, segmentWidth) {
    const offset = -((state.stage.cameraX * speed * 120) % segmentWidth);
    ctx.fillStyle = color;

    for (
      let i = -2;
      i < Math.ceil(state.viewport.width / segmentWidth) + 3;
      i += 1
    ) {
      const seed = i + Math.floor(state.stage.cameraX * speed * 2);
      const x = offset + i * segmentWidth;
      const featureType = Math.abs(seed) % 4;

      if (featureType === 0) {
        const width = 18 + (Math.abs(seed) % 3) * 5;
        const height = 54 + (Math.abs(seed * 3) % 4) * 16;
        ctx.fillRect(x, baseY - height, width, height);
        ctx.beginPath();
        ctx.moveTo(x - 10, baseY - height + 18);
        ctx.lineTo(x + width * 0.4, baseY - height - 14);
        ctx.lineTo(x + width + 8, baseY - height + 20);
        ctx.closePath();
        ctx.fill();
      } else {
        const trunkHeight = 38 + (Math.abs(seed) % 5) * 8;
        const trunkWidth = 7 + (Math.abs(seed) % 2) * 2;
        ctx.fillRect(x, baseY - trunkHeight, trunkWidth, trunkHeight);
        ctx.beginPath();
        ctx.moveTo(x - 18, baseY - trunkHeight + 18);
        ctx.lineTo(x + trunkWidth * 0.5, baseY - trunkHeight - 24);
        ctx.lineTo(x + trunkWidth + 18, baseY - trunkHeight + 18);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawBackground() {
    if (isRailStage()) {
      const gradient = ctx.createLinearGradient(0, 0, 0, state.viewport.height);
      gradient.addColorStop(0, "#0b1116");
      gradient.addColorStop(0.38, "#0e1617");
      gradient.addColorStop(1, "#070a0c");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

      drawRailStarField(54, "#dce7f0", 0.012, 0.65, 1.4);
      drawRailStarField(28, "#f7fbff", 0.02, 0.9, 2);

      const moonHaze = ctx.createRadialGradient(
        state.viewport.width * 0.78,
        state.viewport.height * 0.16,
        8,
        state.viewport.width * 0.78,
        state.viewport.height * 0.16,
        state.viewport.width * 0.18,
      );
      moonHaze.addColorStop(0, "rgba(192, 217, 205, 0.14)");
      moonHaze.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = moonHaze;
      ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

      ctx.fillStyle = "rgba(208, 225, 214, 0.14)";
      ctx.beginPath();
      ctx.arc(
        state.viewport.width * 0.78,
        state.viewport.height * 0.16,
        26,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      drawRailCloudLayer(
        state.viewport.height * 0.18,
        "rgba(173, 192, 186, 0.08)",
        0.04,
        220,
        96,
        168,
        18,
        36,
      );

      drawRailRidgeline(
        state.viewport.height * 0.53,
        "#111914",
        0.05,
        180,
        28,
        76,
      );
      drawRailDistantFeatures(
        state.viewport.height * 0.54,
        "rgba(20, 28, 20, 0.5)",
        0.08,
        136,
      );

      const horizonMist = ctx.createLinearGradient(
        0,
        state.viewport.height * 0.36,
        0,
        state.viewport.height * 0.66,
      );
      horizonMist.addColorStop(0, "rgba(184, 205, 194, 0)");
      horizonMist.addColorStop(0.48, "rgba(154, 178, 165, 0.08)");
      horizonMist.addColorStop(1, "rgba(154, 178, 165, 0)");
      ctx.fillStyle = horizonMist;
      ctx.fillRect(
        0,
        state.viewport.height * 0.34,
        state.viewport.width,
        state.viewport.height * 0.36,
      );

      drawRailParallaxBand(
        state.viewport.height * 0.49,
        44,
        118,
        "#132019",
        0.1,
        148,
      );
      drawRailCloudLayer(
        state.viewport.height * 0.31,
        "rgba(120, 139, 132, 0.06)",
        0.09,
        180,
        72,
        128,
        14,
        26,
      );
      drawRailParallaxBand(
        state.viewport.height * 0.58,
        64,
        152,
        "#0f1811",
        0.2,
        132,
      );
      drawRailParallaxBand(
        state.viewport.height * 0.68,
        48,
        112,
        "#0b110c",
        0.34,
        92,
      );
      return;
    }

    const gradient = ctx.createLinearGradient(0, 0, 0, state.viewport.height);
    gradient.addColorStop(0, "#101924");
    gradient.addColorStop(0.42, "#0a1118");
    gradient.addColorStop(1, "#05080c");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    const haze = ctx.createRadialGradient(
      state.viewport.width * 0.5,
      state.viewport.height * 0.34,
      40,
      state.viewport.width * 0.5,
      state.viewport.height * 0.34,
      state.viewport.width * 0.55,
    );
    haze.addColorStop(0, "rgba(255, 206, 140, 0.12)");
    haze.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
  }

  function drawFloor() {
    if (isRailStage()) {
      const metrics = getRailProjectionMetrics();
      const shoulderGradient = ctx.createLinearGradient(
        0,
        metrics.floorTop,
        0,
        state.viewport.height,
      );
      shoulderGradient.addColorStop(0, "#1b2417");
      shoulderGradient.addColorStop(0.46, "#11170f");
      shoulderGradient.addColorStop(1, "#0b0d09");
      ctx.fillStyle = shoulderGradient;
      ctx.fillRect(
        0,
        metrics.floorTop,
        state.viewport.width,
        state.viewport.height - metrics.floorTop,
      );

      const roadTop = metrics.floorTop + metrics.floorHeight * 0.16;
      const roadBottom = metrics.floorBottom + 10;
      const roadGradient = ctx.createLinearGradient(0, roadTop, 0, roadBottom);
      roadGradient.addColorStop(0, "#5e4630");
      roadGradient.addColorStop(0.5, "#4a3525");
      roadGradient.addColorStop(1, "#2f2218");
      ctx.fillStyle = roadGradient;
      ctx.fillRect(0, roadTop, state.viewport.width, roadBottom - roadTop);

      const moonStrip = ctx.createLinearGradient(
        state.viewport.width * 0.5,
        roadTop,
        state.viewport.width * 0.5,
        roadBottom,
      );
      moonStrip.addColorStop(0, "rgba(184, 203, 192, 0.06)");
      moonStrip.addColorStop(0.48, "rgba(198, 214, 205, 0.1)");
      moonStrip.addColorStop(1, "rgba(184, 203, 192, 0)");
      ctx.fillStyle = moonStrip;
      ctx.fillRect(
        state.viewport.width * 0.28,
        roadTop,
        state.viewport.width * 0.44,
        roadBottom - roadTop,
      );

      ctx.fillStyle = "rgba(214, 196, 158, 0.08)";
      ctx.fillRect(0, roadTop, state.viewport.width, 2);

      const rutSpacing = metrics.pixelsPerUnit * 1.2;
      const rutOffset = -(
        (state.stage.cameraX * metrics.pixelsPerUnit) %
        rutSpacing
      );
      for (
        let i = -1;
        i < Math.ceil(state.viewport.width / rutSpacing) + 2;
        i += 1
      ) {
        const markerX = rutOffset + i * rutSpacing;
        const rutWidth = 52 + (i % 2) * 14;
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(44, 30, 20, 0.14)" : "rgba(70, 49, 34, 0.12)";
        ctx.fillRect(markerX, roadTop + metrics.floorHeight * 0.2, rutWidth, 4);
        ctx.fillRect(
          markerX + 12,
          roadTop + metrics.floorHeight * 0.54,
          rutWidth * 0.72,
          5,
        );
      }

      ctx.fillStyle = "rgba(20, 28, 16, 0.4)";
      ctx.fillRect(
        0,
        metrics.floorTop,
        state.viewport.width,
        metrics.floorHeight * 0.12,
      );
      ctx.fillRect(
        0,
        roadBottom - 6,
        state.viewport.width,
        state.viewport.height - (roadBottom - 6),
      );
      return;
    }

    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const point = isoToScreen(x, y);
        const isBorder =
          x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
        const seed = FLOOR_SEEDS[y][x];
        const fill = isBorder
          ? `rgba(28, 38, 44, ${0.88 - seed * 0.08})`
          : `rgba(${27 + seed * 14}, ${39 + seed * 18}, ${45 + seed * 14}, 0.98)`;

        ctx.beginPath();
        ctx.moveTo(point.x, point.y);
        ctx.lineTo(point.x + TILE_W / 2, point.y + TILE_H / 2);
        ctx.lineTo(point.x, point.y + TILE_H);
        ctx.lineTo(point.x - TILE_W / 2, point.y + TILE_H / 2);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = isBorder
          ? "rgba(255, 225, 176, 0.1)"
          : "rgba(255,255,255,0.04)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  function drawPillars() {
    if (isRailStage()) {
      const trunkSpacing = 240;
      const trunkOffset = -((state.stage.cameraX * 54) % trunkSpacing);
      ctx.fillStyle = "rgba(9, 12, 8, 0.34)";
      for (
        let i = -1;
        i < Math.ceil(state.viewport.width / trunkSpacing) + 2;
        i += 1
      ) {
        const x = trunkOffset + i * trunkSpacing;
        const height = 110 + (i % 3) * 28;
        ctx.fillRect(x, state.viewport.height - height - 42, 16, height);
      }
      return;
    }

    const corners = [
      { x: 0.8, y: 0.8 },
      { x: MAP_W - 0.8, y: 0.8 },
      { x: 0.8, y: MAP_H - 0.8 },
      { x: MAP_W - 0.8, y: MAP_H - 0.8 },
    ];

    corners.forEach((corner, index) => {
      const point = isoToScreen(corner.x, corner.y);
      const height = 68 + (index % 2) * 12;
      ctx.fillStyle = "rgba(20, 29, 34, 0.95)";
      ctx.beginPath();
      ctx.moveTo(point.x, point.y - height);
      ctx.lineTo(point.x + 18, point.y - height + 10);
      ctx.lineTo(point.x + 18, point.y - 8);
      ctx.lineTo(point.x, point.y + 2);
      ctx.lineTo(point.x - 18, point.y - 8);
      ctx.lineTo(point.x - 18, point.y - height + 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(255, 203, 132, 0.16)";
      ctx.beginPath();
      ctx.arc(point.x, point.y - height + 16, 10, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawEllipseShadow(point, width, height, opacity) {
    const railScale = isRailStage() ? 0.44 : 1;
    const railOffsetY = isRailStage() ? 2 : TILE_H * 0.58;
    ctx.fillStyle = `rgba(0, 0, 0, ${isRailStage() ? opacity * 0.52 : opacity})`;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      point.y + railOffsetY,
      width * railScale,
      height * railScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  function getActorFrameIndex(
    actor,
    animation,
    frameCount = animation.frameCount,
  ) {
    if (frameCount <= 1) {
      return 0;
    }
    const raw = Math.floor(actor.animTime * animation.fps);
    if (actor.animState === "stageOneIdle" && !actor.animLocked) {
      if (actor.loopStageOneIdle) {
        return raw % frameCount;
      }
      const totalFrames = frameCount * 2;
      return raw >= totalFrames - 1 ? frameCount - 1 : raw % frameCount;
    }
    return actor.animLocked || actor.dying
      ? Math.min(frameCount - 1, raw)
      : raw % frameCount;
  }

  function getActorJumpLift(actor) {
    if (!actor?.jumpActive) {
      return 0;
    }
    const duration = actor.jumpDuration || 0.52;
    const progress = clamp(actor.jumpElapsed / duration, 0, 1);
    return Math.sin(progress * Math.PI) * (actor.jumpPeak || 32);
  }

  function resolveHorizontalFacing(actor) {
    const screenDir = worldDirToScreenDir(actor.facing);
    if (Math.abs(screenDir.x) > 0.04) {
      actor.visualFacing = screenDir.x > 0 ? "right" : "left";
    } else if (!actor.visualFacing) {
      actor.visualFacing = "right";
    }
    return actor.visualFacing;
  }

  function resolveFourWayFacing(actor) {
    const screenDir = worldDirToScreenDir(actor.facing);
    if (Math.abs(screenDir.x) > 0.04 || Math.abs(screenDir.y) > 0.04) {
      if (Math.abs(screenDir.y) > Math.abs(screenDir.x)) {
        actor.visualFacing = screenDir.y > 0 ? "down" : "up";
      } else {
        actor.visualFacing = screenDir.x > 0 ? "right" : "left";
      }
    } else if (!actor.visualFacing) {
      actor.visualFacing = "right";
    }
    return actor.visualFacing;
  }

  function getAnimationDrawConfig(actor, animation) {
    const directionalFacing =
      animation.rows &&
      animation.rows.up !== undefined &&
      animation.rows.down !== undefined
        ? resolveFourWayFacing(actor)
        : resolveHorizontalFacing(actor);
    const row =
      animation.rows && animation.rows[directionalFacing] !== undefined
        ? animation.rows[directionalFacing]
        : animation.rows &&
            animation.rows.left !== undefined &&
            animation.rows.right !== undefined
          ? animation.rows[directionalFacing === "right" ? "right" : "left"]
          : animation.row;
    const flip =
      animation.flipMode === "mirror" &&
      (directionalFacing === "right" ? "right" : "left") !==
        animation.authoredFacing;

    return { row, flip };
  }

  function drawStripAtPoint(
    point,
    animation,
    frameIndex,
    drawConfig,
    image,
    filter = "none",
    opacity = 1,
    scaleMultiplier = 1,
  ) {
    if (!image) {
      return;
    }

    const drawScale = animation.scale * scaleMultiplier;
    const drawWidth = animation.frameWidth * drawScale;
    const drawHeight = animation.frameHeight * drawScale;
    const footY =
      point.y + (isRailStage() ? 12 * scaleMultiplier : TILE_H * 0.64);
    const drawY = footY - animation.anchor.y * drawScale;
    const row = drawConfig.row ?? animation.row;
    const flip = Boolean(drawConfig.flip);
    const sourceColumn =
      animation.gridSequential && animation.columns
        ? frameIndex % animation.columns
        : frameIndex;
    const sourceRow =
      animation.gridSequential && animation.columns
        ? row + Math.floor(frameIndex / animation.columns)
        : row;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = opacity;
    if (filter && filter !== "none") {
      ctx.filter = filter;
    }

    if (flip && animation.flipMode === "mirror") {
      ctx.translate(point.x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(
        image,
        sourceColumn * animation.frameWidth,
        sourceRow * animation.frameHeight,
        animation.frameWidth,
        animation.frameHeight,
        -(animation.frameWidth - animation.anchor.x) * drawScale,
        drawY,
        drawWidth,
        drawHeight,
      );
    } else {
      ctx.drawImage(
        image,
        sourceColumn * animation.frameWidth,
        sourceRow * animation.frameHeight,
        animation.frameWidth,
        animation.frameHeight,
        point.x - animation.anchor.x * drawScale,
        drawY,
        drawWidth,
        drawHeight,
      );
    }
    ctx.restore();
  }

  function syncDisplayCanvasSize(targetCanvas, context) {
    const rect = targetCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return null;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (targetCanvas.width !== width || targetCanvas.height !== height) {
      targetCanvas.width = width;
      targetCanvas.height = height;
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.imageSmoothingEnabled = false;

    return { width: rect.width, height: rect.height };
  }

  function createGlShader(gl, type, source) {
    const shader = gl.createShader(type);
    if (!shader) {
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      return shader;
    }
    console.error(gl.getShaderInfoLog(shader) || "Failed to compile shader.");
    gl.deleteShader(shader);
    return null;
  }

  function createGlProgram(gl, vertexSource, fragmentSource) {
    const vertexShader = createGlShader(gl, gl.VERTEX_SHADER, vertexSource);
    const fragmentShader = createGlShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    if (!vertexShader || !fragmentShader) {
      if (vertexShader) {
        gl.deleteShader(vertexShader);
      }
      if (fragmentShader) {
        gl.deleteShader(fragmentShader);
      }
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
      return null;
    }

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
      return program;
    }

    console.error(gl.getProgramInfoLog(program) || "Failed to link program.");
    gl.deleteProgram(program);
    return null;
  }

  function createGlPlaceholderTexture(gl) {
    const texture = gl.createTexture();
    if (!texture) {
      return null;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([255, 255, 255, 255]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return texture;
  }

  function uploadGlTextureImage(gl, texture, image) {
    if (!gl || !texture || !image) {
      return;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  function initFogTextures(gl) {
    if (!gl) {
      return;
    }

    if (!fogRenderer.textures.reeanaGradient) {
      fogRenderer.textures.reeanaGradient = createGlPlaceholderTexture(gl);
    }
    if (!fogRenderer.textures.reeanaThickGradient) {
      fogRenderer.textures.reeanaThickGradient = createGlPlaceholderTexture(gl);
    }
    if (!fogRenderer.textures.reeanaFlame) {
      fogRenderer.textures.reeanaFlame = createGlPlaceholderTexture(gl);
    }
    if (!fogRenderer.textures.reeanaHeart) {
      fogRenderer.textures.reeanaHeart = createGlPlaceholderTexture(gl);
    }
    if (
      !fogRenderer.textures.reeanaGradient ||
      !fogRenderer.textures.reeanaThickGradient ||
      !fogRenderer.textures.reeanaFlame ||
      !fogRenderer.textures.reeanaHeart
    ) {
      return;
    }

    const cachedGradientImage = imageCache.get(FILES.reeanaGradientParticle);
    const cachedThickGradientImage = imageCache.get(
      FILES.reeanaThickGradientParticle,
    );
    const cachedFlameImage = imageCache.get(FILES.reeanaFlameParticle);
    const cachedHeartImage = imageCache.get(FILES.reeanaHeartParticle);
    if (cachedGradientImage) {
      uploadGlTextureImage(
        gl,
        fogRenderer.textures.reeanaGradient,
        cachedGradientImage,
      );
    }
    if (cachedThickGradientImage) {
      uploadGlTextureImage(
        gl,
        fogRenderer.textures.reeanaThickGradient,
        cachedThickGradientImage,
      );
    }
    if (cachedFlameImage) {
      uploadGlTextureImage(gl, fogRenderer.textures.reeanaFlame, cachedFlameImage);
    }
    if (cachedHeartImage) {
      uploadGlTextureImage(gl, fogRenderer.textures.reeanaHeart, cachedHeartImage);
    }
    if (
      cachedGradientImage &&
      cachedThickGradientImage &&
      cachedFlameImage &&
      cachedHeartImage
    ) {
      return;
    }

    if (!cachedGradientImage && !fogRenderer.textures.reeanaGradientRequested) {
      fogRenderer.textures.reeanaGradientRequested = true;
      const image = new Image();
      image.onload = () => {
        uploadGlTextureImage(gl, fogRenderer.textures.reeanaGradient, image);
      };
      image.src = FILES.reeanaGradientParticle;
    }
    if (
      !cachedThickGradientImage &&
      !fogRenderer.textures.reeanaThickGradientRequested
    ) {
      fogRenderer.textures.reeanaThickGradientRequested = true;
      const image = new Image();
      image.onload = () => {
        uploadGlTextureImage(
          gl,
          fogRenderer.textures.reeanaThickGradient,
          image,
        );
      };
      image.src = FILES.reeanaThickGradientParticle;
    }
    if (!cachedFlameImage && !fogRenderer.textures.reeanaFlameRequested) {
      fogRenderer.textures.reeanaFlameRequested = true;
      const image = new Image();
      image.onload = () => {
        uploadGlTextureImage(gl, fogRenderer.textures.reeanaFlame, image);
      };
      image.src = FILES.reeanaFlameParticle;
    }
    if (!cachedHeartImage && !fogRenderer.textures.reeanaHeartRequested) {
      fogRenderer.textures.reeanaHeartRequested = true;
      const image = new Image();
      image.onload = () => {
        uploadGlTextureImage(gl, fogRenderer.textures.reeanaHeart, image);
      };
      image.src = FILES.reeanaHeartParticle;
    }
  }

  function clearFogCanvas() {
    const gl = fogRenderer.gl;
    if (!gl) {
      return;
    }
    gl.viewport(0, 0, fogCanvas.width || 1, fogCanvas.height || 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function resizeFogCanvas() {
    const gl = fogRenderer.gl;
    if (!gl || !fogCanvas) {
      return;
    }

    const rect = fogCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (fogCanvas.width !== width || fogCanvas.height !== height) {
      fogCanvas.width = width;
      fogCanvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  }

  function initFogRenderer() {
    if (!fogCanvas) {
      return;
    }

    const gl =
      fogRenderer.gl ||
      fogCanvas.getContext("webgl", {
        alpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        premultipliedAlpha: true,
      }) ||
      fogCanvas.getContext("experimental-webgl", {
        alpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        premultipliedAlpha: true,
      });

    if (!gl) {
      state.visuals.webglSupported = false;
      state.visuals.webglReady = false;
      syncGlEffectsToggleUi();
      return;
    }

    const program = createGlProgram(gl, FOG_VERTEX_SHADER, FOG_FRAGMENT_SHADER);
    if (!program) {
      state.visuals.webglSupported = true;
      state.visuals.webglReady = false;
      syncGlEffectsToggleUi();
      return;
    }

    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      state.visuals.webglSupported = true;
      state.visuals.webglReady = false;
      syncGlEffectsToggleUi();
      return;
    }

    const particleProgram = createGlProgram(
      gl,
      AURA_PARTICLE_VERTEX_SHADER,
      AURA_PARTICLE_FRAGMENT_SHADER,
    );
    const particleBuffer = particleProgram ? gl.createBuffer() : null;
    if (particleProgram && !particleBuffer) {
      gl.deleteProgram(particleProgram);
    }

    fogRenderer.gl = gl;
    fogRenderer.program = program;
    fogRenderer.buffer = buffer;
    fogRenderer.attribs = {
      position: gl.getAttribLocation(program, "a_position"),
    };
    fogRenderer.uniforms = {
      resolution: gl.getUniformLocation(program, "u_resolution"),
      time: gl.getUniformLocation(program, "u_time"),
      floorTop: gl.getUniformLocation(program, "u_floorTop"),
      floorBottom: gl.getUniformLocation(program, "u_floorBottom"),
      marginLeft: gl.getUniformLocation(program, "u_marginLeft"),
      pixelsPerUnit: gl.getUniformLocation(program, "u_pixelsPerUnit"),
      cameraX: gl.getUniformLocation(program, "u_cameraX"),
      laneMin: gl.getUniformLocation(program, "u_laneMin"),
      laneMax: gl.getUniformLocation(program, "u_laneMax"),
      shakeOffset: gl.getUniformLocation(program, "u_shakeOffset"),
      actorCount: gl.getUniformLocation(program, "u_actorCount"),
      actorData: gl.getUniformLocation(program, "u_actorData[0]"),
      disturbanceCount: gl.getUniformLocation(program, "u_disturbanceCount"),
      disturbanceData: gl.getUniformLocation(program, "u_disturbanceData[0]"),
      lightningActive: gl.getUniformLocation(program, "u_lightningActive"),
      lightningAlpha: gl.getUniformLocation(program, "u_lightningAlpha"),
      lightningAfterimage: gl.getUniformLocation(program, "u_lightningAfterimage"),
      lightningCharge: gl.getUniformLocation(program, "u_lightningCharge"),
      lightningIntensity: gl.getUniformLocation(program, "u_lightningIntensity"),
      lightningCenter: gl.getUniformLocation(program, "u_lightningCenter"),
      stormFocus: gl.getUniformLocation(program, "u_stormFocus"),
      reeanaAuraActive: gl.getUniformLocation(program, "u_reeanaAuraActive"),
      reeanaAuraIntensity: gl.getUniformLocation(program, "u_reeanaAuraIntensity"),
      reeanaAuraPulse: gl.getUniformLocation(program, "u_reeanaAuraPulse"),
      reeanaAuraProgress: gl.getUniformLocation(program, "u_reeanaAuraProgress"),
      reeanaAuraDarkEnergy: gl.getUniformLocation(program, "u_reeanaAuraDarkEnergy"),
      reeanaAuraOrigin: gl.getUniformLocation(program, "u_reeanaAuraOrigin"),
      reeanaAuraShell: gl.getUniformLocation(program, "u_reeanaAuraShell"),
      reeanaFireMetricsA: gl.getUniformLocation(program, "u_reeanaFireMetricsA"),
      reeanaFireMetricsB: gl.getUniformLocation(program, "u_reeanaFireMetricsB"),
      reeanaSparkMetricsA: gl.getUniformLocation(program, "u_reeanaSparkMetricsA"),
      reeanaSparkMetricsB: gl.getUniformLocation(program, "u_reeanaSparkMetricsB"),
      reeanaParticleTexture: gl.getUniformLocation(program, "u_reeanaParticleTexture"),
      reeanaHeartTexture: gl.getUniformLocation(program, "u_reeanaHeartTexture"),
      lightningSegmentCount: gl.getUniformLocation(
        program,
        "u_lightningSegmentCount",
      ),
      lightningSegments: gl.getUniformLocation(program, "u_lightningSegments[0]"),
    };
    fogRenderer.particleProgram = particleBuffer ? particleProgram : null;
    fogRenderer.particleBuffer = particleBuffer;
    fogRenderer.particleAttribs = particleBuffer
      ? {
          position: gl.getAttribLocation(particleProgram, "a_position"),
          size: gl.getAttribLocation(particleProgram, "a_size"),
          color: gl.getAttribLocation(particleProgram, "a_color"),
        }
      : null;
    fogRenderer.particleUniforms = particleBuffer
      ? {
          resolution: gl.getUniformLocation(particleProgram, "u_resolution"),
          texture: gl.getUniformLocation(particleProgram, "u_texture"),
        }
      : null;

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.useProgram(program);
    gl.enableVertexAttribArray(fogRenderer.attribs.position);
    gl.vertexAttribPointer(fogRenderer.attribs.position, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    initFogTextures(gl);

    state.visuals.webglSupported = true;
    state.visuals.webglReady = true;
    resizeFogCanvas();
    clearFogCanvas();
    syncGlEffectsToggleUi();
  }

  function collectFogActors() {
    const data = new Float32Array(FOG_MAX_ACTORS * 4);
    if (!state.stage || !state.player || !isRailStage()) {
      return { count: 0, data };
    }

    const visibleMinX = state.stage.cameraX - 0.8;
    const visibleMaxX = state.stage.cameraX + state.stage.visibleWidth + 0.8;
    const visibleMinY = state.stage.laneMin - 0.35;
    const visibleMaxY = state.stage.laneMax + 0.35;
    const actors = [];
    const maybePushActor = (actor, priority = 1) => {
      if (
        !actor ||
        actor.remove ||
        actor.dying ||
        actor.x < visibleMinX ||
        actor.x > visibleMaxX ||
        actor.y < visibleMinY ||
        actor.y > visibleMaxY
      ) {
        return;
      }

      actors.push({
        actor,
        priority,
        distance:
          state.player && actor !== state.player ? distance(actor, state.player) : 0,
      });
    };

    maybePushActor(state.player, 0);
    state.projectiles.forEach((projectile) => {
      if (
        projectile.delay > 0 ||
        projectile.life <= 0 ||
        projectile.x < visibleMinX ||
        projectile.x > visibleMaxX ||
        projectile.y < visibleMinY ||
        projectile.y > visibleMaxY
      ) {
        return;
      }

      actors.push({
        actor: projectile,
        priority: projectile.owner === "player" ? 0.8 : 0.9,
        distance:
          state.player && projectile !== state.player
            ? distance(projectile, state.player)
            : 0,
      });
    });
    state.enemies.forEach((enemy) => maybePushActor(enemy, 1));
    actors.sort((a, b) => a.priority - b.priority || a.distance - b.distance);

    const count = Math.min(actors.length, FOG_MAX_ACTORS);
    for (let index = 0; index < count; index += 1) {
      const actor = actors[index].actor;
      const base = index * 4;
      data[base] = actor.x;
      data[base + 1] = actor.y;
      data[base + 2] = actor.vx || 0;
      data[base + 3] = actor.vy || 0;
    }

    return { count, data };
  }

  function collectFogDisturbances() {
    const data = new Float32Array(FOG_MAX_DISTURBANCES * 4);
    if (!state.stage || !state.player || !isRailStage()) {
      return { count: 0, data };
    }

    const visibleMinX = state.stage.cameraX - 0.8;
    const visibleMaxX = state.stage.cameraX + state.stage.visibleWidth + 0.8;
    const visibleMinY = state.stage.laneMin - 0.35;
    const visibleMaxY = state.stage.laneMax + 0.35;
    const disturbances = [];
    const pushDisturbance = (x, y, radius, intensity, priority = 1) => {
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(radius) ||
        !Number.isFinite(intensity) ||
        intensity <= 0
      ) {
        return;
      }

      const paddedRadius = Math.max(0.14, radius);
      if (
        x < visibleMinX - paddedRadius ||
        x > visibleMaxX + paddedRadius ||
        y < visibleMinY - paddedRadius ||
        y > visibleMaxY + paddedRadius
      ) {
        return;
      }

      disturbances.push({
        x,
        y,
        radius: paddedRadius,
        intensity,
        priority,
        distance: Math.hypot(x - state.player.x, y - state.player.y),
      });
    };

    state.projectiles.forEach((projectile) => {
      if (projectile.delay > 0 || projectile.life <= 0) {
        return;
      }

      const speed = Math.hypot(projectile.vx || 0, projectile.vy || 0);
      pushDisturbance(
        projectile.x,
        projectile.y,
        Math.max(
          0.24,
          projectile.radius * 5.6 + (projectile.impactScale || projectile.scale || 1) * 0.14,
        ),
        clamp(
          speed * 0.08 +
            (projectile.kind === "fireStrike"
              ? 0.35
              : projectile.kind === "shock"
                ? 0.28
                : 0.18),
          0.16,
          1.1,
        ),
        0.4,
      );
    });

    state.enemies.forEach((enemy) => {
      if (!isReeanaStageOne(enemy) || enemy.remove || enemy.dying) {
        return;
      }

      if (enemy.flashStepActive && enemy.flashStepFrom && enemy.flashStepTo) {
        const ratio = clamp(
          enemy.flashStepElapsed / Math.max(0.01, enemy.flashStepDuration || 0.52),
          0,
          1,
        );
        pushDisturbance(
          lerp(enemy.flashStepFrom.x, enemy.flashStepTo.x, ratio),
          lerp(enemy.flashStepFrom.y, enemy.flashStepTo.y, ratio),
          1.32 + Math.sin(ratio * Math.PI) * 0.58,
          1.08,
          0.03,
        );
        pushDisturbance(
          (enemy.flashStepFrom.x + enemy.flashStepTo.x) * 0.5,
          (enemy.flashStepFrom.y + enemy.flashStepTo.y) * 0.5,
          1.05,
          0.64,
          0.06,
        );
      }

      if (
        enemy.animState === "stageOneCharge" ||
        enemy.animState === "stageOneSpecial"
      ) {
        const duration = getAnimationDuration(enemy, enemy.animState, 0.9);
        const ratio = clamp(enemy.animTime / Math.max(0.01, duration), 0, 1);
        pushDisturbance(
          enemy.x,
          enemy.y,
          enemy.animState === "stageOneSpecial"
            ? 1.58 + Math.sin(ratio * Math.PI) * 0.42
            : 1.18 + ratio * 0.46,
          enemy.animState === "stageOneSpecial"
            ? 0.9
            : 0.54 + ratio * 0.34,
          0.07,
        );
      }
    });

    state.effects.forEach((effect) => {
      if (!effect || effect.remove) {
        return;
      }

      if (effect.type === "reeanaEndingVictory" && effect.actor) {
        const blastActive =
          effect.age >= effect.flashStart - 0.08 &&
          effect.age <= effect.flashEnd + 1.05;
        if (blastActive) {
          const blastRatio = clamp(
            (effect.age - effect.flashStart) /
              Math.max(0.0001, effect.flashEnd - effect.flashStart),
            0,
            1,
          );
          const smolder = Math.exp(-Math.max(0, effect.age - effect.flashEnd) * 1.2);
          pushDisturbance(
            effect.actor.x,
            effect.actor.y,
            1.84 + easeOutCubic(blastRatio) * 1.72 + smolder * 0.44,
            0.72 + easeOutCubic(blastRatio) * 0.62 + smolder * 0.28,
            0.02,
          );
        }
        return;
      }

      const ratio = effect.duration
        ? clamp(effect.age / Math.max(0.01, effect.duration), 0, 1)
        : 0;
      if (effect.type === "burst") {
        pushDisturbance(
          effect.x,
          effect.y,
          effect.radius * lerp(0.42, 1.18, ratio),
          (1 - ratio) * 0.95,
          0.1,
        );
        return;
      }
      if (effect.type === "ring") {
        pushDisturbance(
          effect.x,
          effect.y,
          effect.radius * lerp(0.38, 1.06, ratio),
          (1 - ratio * 0.45) * 0.78,
          0.15,
        );
        return;
      }
      if (effect.type === "castCircle") {
        pushDisturbance(
          effect.x,
          effect.y,
          lerp(0.38, 1.14, ratio),
          0.48 * (1 - ratio * 0.35),
          0.2,
        );
        return;
      }
      if (effect.type === "shockCast") {
        pushDisturbance(
          effect.x,
          effect.y,
          lerp(0.3, 0.68, ratio),
          0.44 * (1 - ratio * 0.6),
          0.25,
        );
        return;
      }
      if (effect.type === "volleyMark") {
        const pulse = 0.78 + Math.sin(effect.age * 10) * 0.12;
        pushDisturbance(
          effect.x,
          effect.y,
          effect.radius * pulse,
          effect.triggered ? 0.82 : 0.62,
          0.12,
        );
        return;
      }
      if (effect.type === "lightningMark") {
        const pulse = effect.triggered
          ? 1.14
          : 0.72 + Math.sin(effect.age * 12) * 0.16;
        pushDisturbance(
          effect.x,
          effect.y,
          effect.radius * pulse,
          (effect.triggered ? 0.74 : 0.48) * (effect.intensity || 1),
          0.05,
        );
      }
    });

    disturbances.sort(
      (a, b) =>
        a.priority - b.priority ||
        b.intensity - a.intensity ||
        a.distance - b.distance,
    );

    const count = Math.min(disturbances.length, FOG_MAX_DISTURBANCES);
    for (let index = 0; index < count; index += 1) {
      const disturbance = disturbances[index];
      const base = index * 4;
      data[base] = disturbance.x;
      data[base + 1] = disturbance.y;
      data[base + 2] = disturbance.radius;
      data[base + 3] = disturbance.intensity;
    }

    return { count, data };
  }

  function renderFogOverlay(
    shakeX,
    shakeY,
    showFog,
    reeanaTransformationBurstState = null,
  ) {
    const gl = fogRenderer.gl;
    if (!gl || !state.visuals.webglReady) {
      return;
    }

    if (
      !showFog ||
      !state.visuals.glEffectsEnabled ||
      !state.stage ||
      !isRailStage()
    ) {
      clearFogCanvas();
      return;
    }

    resizeFogCanvas();
    const metrics = getRailProjectionMetrics();
    const actorData = collectFogActors();
    const disturbanceData = collectFogDisturbances();
    const lightningData = collectLightningOverlayData();
    const reeanaAuraData = getActiveReeanaAuraOverlayData(
      reeanaTransformationBurstState,
    );
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    gl.useProgram(fogRenderer.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, fogRenderer.buffer);
    gl.enableVertexAttribArray(fogRenderer.attribs.position);
    gl.vertexAttribPointer(fogRenderer.attribs.position, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(
      fogRenderer.uniforms.resolution,
      fogCanvas.width || 1,
      fogCanvas.height || 1,
    );
    gl.uniform1f(fogRenderer.uniforms.time, state.time);
    gl.uniform1f(
      fogRenderer.uniforms.floorTop,
      metrics.floorTop * dpr,
    );
    gl.uniform1f(
      fogRenderer.uniforms.floorBottom,
      metrics.floorBottom * dpr,
    );
    gl.uniform1f(
      fogRenderer.uniforms.marginLeft,
      metrics.marginLeft * dpr,
    );
    gl.uniform1f(
      fogRenderer.uniforms.pixelsPerUnit,
      metrics.pixelsPerUnit * dpr,
    );
    gl.uniform1f(fogRenderer.uniforms.cameraX, state.stage.cameraX);
    gl.uniform1f(fogRenderer.uniforms.laneMin, state.stage.laneMin);
    gl.uniform1f(fogRenderer.uniforms.laneMax, state.stage.laneMax);
    gl.uniform2f(
      fogRenderer.uniforms.shakeOffset,
      shakeX * dpr,
      shakeY * dpr,
    );
    gl.uniform1f(fogRenderer.uniforms.actorCount, actorData.count);
    gl.uniform4fv(fogRenderer.uniforms.actorData, actorData.data);
    gl.uniform1f(
      fogRenderer.uniforms.disturbanceCount,
      disturbanceData.count,
    );
    gl.uniform4fv(
      fogRenderer.uniforms.disturbanceData,
      disturbanceData.data,
    );
    gl.uniform1f(fogRenderer.uniforms.lightningActive, lightningData.active);
    gl.uniform1f(fogRenderer.uniforms.lightningAlpha, lightningData.alpha);
    gl.uniform1f(
      fogRenderer.uniforms.lightningAfterimage,
      lightningData.afterimage,
    );
    gl.uniform1f(
      fogRenderer.uniforms.lightningCharge,
      lightningData.charge,
    );
    gl.uniform1f(
      fogRenderer.uniforms.lightningIntensity,
      lightningData.intensity,
    );
    gl.uniform2f(
      fogRenderer.uniforms.lightningCenter,
      lightningData.center.x * dpr,
      lightningData.center.y * dpr,
    );
    gl.uniform2f(
      fogRenderer.uniforms.stormFocus,
      lightningData.stormFocus.x * dpr,
      lightningData.stormFocus.y * dpr,
    );
    gl.uniform1f(
      fogRenderer.uniforms.reeanaAuraActive,
      reeanaAuraData.active,
    );
    gl.uniform1f(
      fogRenderer.uniforms.reeanaAuraIntensity,
      reeanaAuraData.intensity,
    );
    gl.uniform1f(
      fogRenderer.uniforms.reeanaAuraPulse,
      reeanaAuraData.pulse,
    );
    gl.uniform1f(
      fogRenderer.uniforms.reeanaAuraProgress,
      reeanaAuraData.progress,
    );
    gl.uniform1f(
      fogRenderer.uniforms.reeanaAuraDarkEnergy,
      reeanaAuraData.darkEnergy || 0,
    );
    gl.uniform2f(
      fogRenderer.uniforms.reeanaAuraOrigin,
      reeanaAuraData.origin.x * dpr,
      reeanaAuraData.origin.y * dpr,
    );
    gl.uniform2f(
      fogRenderer.uniforms.reeanaAuraShell,
      reeanaAuraData.shell.x * dpr,
      reeanaAuraData.shell.y * dpr,
    );
    gl.uniform4fv(
      fogRenderer.uniforms.reeanaFireMetricsA,
      reeanaAuraData.particleMetrics.fireA,
    );
    gl.uniform4fv(
      fogRenderer.uniforms.reeanaFireMetricsB,
      reeanaAuraData.particleMetrics.fireB,
    );
    gl.uniform4fv(
      fogRenderer.uniforms.reeanaSparkMetricsA,
      reeanaAuraData.particleMetrics.sparkA,
    );
    gl.uniform4fv(
      fogRenderer.uniforms.reeanaSparkMetricsB,
      reeanaAuraData.particleMetrics.sparkB,
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fogRenderer.textures.reeanaGradient);
    gl.uniform1i(fogRenderer.uniforms.reeanaParticleTexture, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fogRenderer.textures.reeanaHeart);
    gl.uniform1i(fogRenderer.uniforms.reeanaHeartTexture, 1);
    gl.uniform1f(
      fogRenderer.uniforms.lightningSegmentCount,
      lightningData.segmentCount,
    );
    gl.uniform4fv(fogRenderer.uniforms.lightningSegments, lightningData.data);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    renderReeanaAuraParticles(gl, reeanaAuraData, dpr);
  }

  function getPreviewDrawConfig(animation, angle) {
    const normalized = ((angle % TAU) + TAU) % TAU;
    const hasFourWayRows =
      animation.rows &&
      animation.rows.up !== undefined &&
      animation.rows.down !== undefined;

    if (hasFourWayRows) {
      const sector = Math.round(normalized / (TAU / 4)) % 4;
      const facing = ["right", "down", "left", "up"][sector];
      const lateral = Math.abs(Math.cos(normalized));
      return {
        row: animation.rows[facing] ?? animation.row ?? 0,
        flip: false,
        squeezeX:
          facing === "up" || facing === "down" ? 0.94 : 0.78 + lateral * 0.22,
        glowStrength: 0.24 + lateral * 0.24,
      };
    }

    const facing = Math.cos(normalized) >= 0 ? "right" : "left";
    const profile = Math.abs(Math.cos(normalized));
    return {
      row: animation.row ?? 0,
      flip:
        animation.flipMode === "mirror" &&
        (facing === "right" ? "right" : "left") !== animation.authoredFacing,
      squeezeX: 0.38 + Math.pow(profile, 0.68) * 0.62,
      glowStrength: 0.22 + profile * 0.26,
    };
  }

  function drawPreviewPlaceholder(context, width, height, heroName) {
    const gradient = context.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "rgba(10, 18, 26, 0.96)");
    gradient.addColorStop(1, "rgba(4, 8, 12, 1)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);

    context.strokeStyle = "rgba(255, 214, 157, 0.24)";
    context.lineWidth = 1.5;
    context.strokeRect(
      12,
      12,
      Math.max(0, width - 24),
      Math.max(0, height - 24),
    );

    context.fillStyle = "rgba(255, 244, 218, 0.92)";
    context.textAlign = "center";
    context.font = '700 18px "Cinzel", serif';
    context.fillText(heroName, width / 2, height / 2 - 10);
    context.fillStyle = "rgba(174, 185, 186, 0.92)";
    context.font = '600 13px "Manrope", sans-serif';
    context.fillText(
      state.assetsReady ? "Preview unavailable" : "Loading preview",
      width / 2,
      height / 2 + 18,
    );
  }

  function drawPreviewScene(
    context,
    width,
    height,
    hero,
    offset = 0,
    isStage = false,
  ) {
    const animation =
      hero.animations.idle || hero.animations.move || hero.animations.run;
    const image = animation ? imageCache.get(animation.sheet) : null;
    const accent = hero.render.effectColor || "#ffcc80";
    const angle = state.time * (isStage ? 0.72 : 0.84) + offset;
    const centerX = width * (isStage ? 0.56 : 0.5);

    context.clearRect(0, 0, width, height);

    const sky = context.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "rgba(10, 18, 26, 0.98)");
    sky.addColorStop(0.45, "rgba(8, 13, 19, 0.96)");
    sky.addColorStop(1, "rgba(4, 8, 12, 1)");
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    const glow = context.createRadialGradient(
      centerX,
      height * 0.3,
      18,
      centerX,
      height * 0.5,
      width * 0.45,
    );
    glow.addColorStop(0, toRgba(accent, isStage ? 0.26 : 0.18));
    glow.addColorStop(1, toRgba(accent, 0));
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);

    const floorY = height * (isStage ? 0.755 : 0.84);
    context.save();
    context.translate(centerX, floorY + 4);
    context.rotate(-angle * 0.46);
    context.strokeStyle = toRgba(accent, isStage ? 0.34 : 0.24);
    context.lineWidth = isStage ? 2.2 : 1.5;
    context.beginPath();
    context.ellipse(
      0,
      0,
      width * (isStage ? 0.24 : 0.18),
      height * 0.06,
      0,
      0,
      TAU,
    );
    context.stroke();
    context.strokeStyle = "rgba(255, 244, 218, 0.16)";
    context.beginPath();
    context.ellipse(
      0,
      0,
      width * (isStage ? 0.17 : 0.13),
      height * 0.038,
      0,
      0,
      TAU,
    );
    context.stroke();
    context.restore();

    context.fillStyle = "rgba(0, 0, 0, 0.24)";
    context.beginPath();
    context.ellipse(
      centerX,
      floorY + 4,
      width * 0.18,
      height * 0.055,
      0,
      0,
      TAU,
    );
    context.fill();

    if (!animation || !image) {
      drawPreviewPlaceholder(context, width, height, hero.name);
      return;
    }

    const drawConfig = getPreviewDrawConfig(animation, angle);
    const baseScale = Math.min(
      width / (animation.frameWidth * (isStage ? 1.52 : 2.1)),
      height / (animation.frameHeight * (isStage ? 1.02 : 1.72)),
    );
    const drawScale =
      Math.max(isStage ? 0.9 : 0.68, baseScale) *
      clamp(animation.scale / 1.16, 0.8, isStage ? 1.56 : 1.34);
    const drawWidth = animation.frameWidth * drawScale;
    const drawHeight = animation.frameHeight * drawScale;
    const frameIndex =
      animation.frameCount > 1
        ? Math.floor(state.time * animation.fps + offset * 5) %
          animation.frameCount
        : 0;
    const footY = floorY;
    const drawY = footY - animation.anchor.y * drawScale;
    const shadowWidth =
      (hero.render.shadowWidth || animation.frameWidth * 0.34) *
      drawScale *
      0.46;
    const shadowHeight = (hero.render.shadowHeight || 14) * drawScale * 0.34;

    context.save();
    context.globalAlpha = 0.62;
    context.fillStyle = "rgba(0, 0, 0, 0.54)";
    context.beginPath();
    context.ellipse(
      centerX,
      footY + 5,
      shadowWidth * drawConfig.squeezeX,
      shadowHeight,
      0,
      0,
      TAU,
    );
    context.fill();
    context.restore();

    context.save();
    context.globalCompositeOperation = "screen";
    const spriteGlow = context.createRadialGradient(
      centerX,
      drawY + drawHeight * 0.34,
      12,
      centerX,
      drawY + drawHeight * 0.46,
      Math.max(drawHeight * 0.72, 80),
    );
    spriteGlow.addColorStop(0, toRgba(accent, drawConfig.glowStrength));
    spriteGlow.addColorStop(1, toRgba(accent, 0));
    context.fillStyle = spriteGlow;
    context.fillRect(0, 0, width, height);
    context.restore();

    context.save();
    context.translate(centerX, 0);
    context.scale(drawConfig.squeezeX, 1);
    context.imageSmoothingEnabled = false;
    if (hero.render.filter && hero.render.filter !== "none") {
      context.filter = hero.render.filter;
    }
    if (drawConfig.flip && animation.flipMode === "mirror") {
      context.scale(-1, 1);
      context.drawImage(
        image,
        frameIndex * animation.frameWidth,
        drawConfig.row * animation.frameHeight,
        animation.frameWidth,
        animation.frameHeight,
        -(animation.frameWidth - animation.anchor.x) * drawScale,
        drawY,
        drawWidth,
        drawHeight,
      );
    } else {
      context.drawImage(
        image,
        frameIndex * animation.frameWidth,
        drawConfig.row * animation.frameHeight,
        animation.frameWidth,
        animation.frameHeight,
        -animation.anchor.x * drawScale,
        drawY,
        drawWidth,
        drawHeight,
      );
    }
    context.restore();

    context.strokeStyle = toRgba(accent, 0.18);
    context.lineWidth = isStage ? 1.6 : 1.2;
    context.beginPath();
    context.moveTo(width * 0.16, floorY + 24);
    context.lineTo(width * 0.84, floorY + 24);
    context.stroke();
  }

  function renderSelectionPreviews() {
    if (state.phase !== "select") {
      return;
    }

    const heroStageMetrics = syncDisplayCanvasSize(
      heroPreviewCanvas,
      heroPreviewCtx,
    );
    if (heroStageMetrics) {
      drawPreviewScene(
        heroPreviewCtx,
        heroStageMetrics.width,
        heroStageMetrics.height,
        getClassDef(state.selectedClass),
        0,
        true,
      );
    }

    const previewCanvases = classCardsContainer.querySelectorAll(
      ".class-preview-canvas",
    );
    previewCanvases.forEach((previewCanvas, index) => {
      const previewCtx = previewCanvas.getContext("2d");
      const metrics = syncDisplayCanvasSize(previewCanvas, previewCtx);
      if (!metrics) {
        return;
      }
      const heroKey = previewCanvas.dataset.hero;
      drawPreviewScene(
        previewCtx,
        metrics.width,
        metrics.height,
        getClassDef(heroKey),
        index * 0.85,
        false,
      );
    });
  }

  function drawFallbackActor(point, color, scale = 1) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      point.y - 18 * scale,
      14 * scale,
      20 * scale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.arc(point.x, point.y - 44 * scale, 10 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMageChargeAura(
    actor,
    point,
    spritePoint,
    def,
    animation,
    frameIndex,
    drawConfig,
    image,
    projectionScale = 1,
  ) {
    if (actor.defKey !== "mage" || !actor.specialCharging) {
      return;
    }

    const chargeRatio = clamp(
      actor.specialChargeTime / actor.specialChargeMax,
      0,
      1,
    );
    const auraPulse =
      0.94 + Math.sin(state.time * (11 + chargeRatio * 4)) * 0.08;
    const mageColor = def.render.effectColor;
    const auraScale = isRailStage() ? projectionScale : 1;
    const shellWidth = (42 + chargeRatio * 28) * auraPulse * auraScale;
    const shellHeight = (86 + chargeRatio * 44) * auraPulse * auraScale;
    const coreWidth = shellWidth * 0.72;
    const coreHeight = shellHeight * 0.72;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const auraGlow = ctx.createRadialGradient(
      point.x,
      spritePoint.y - 22,
      12,
      point.x,
      spritePoint.y - 18,
      122 + chargeRatio * 52,
    );
    auraGlow.addColorStop(0, toRgba("#f6fbff", 0.22 + chargeRatio * 0.1));
    auraGlow.addColorStop(0.36, toRgba("#f6fbff", 0.12 + chargeRatio * 0.08));
    auraGlow.addColorStop(0.62, toRgba(mageColor, 0.18 + chargeRatio * 0.18));
    auraGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = auraGlow;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      spritePoint.y - 18,
      shellWidth * 1.08,
      shellHeight * 1.02,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    const coreGlow = ctx.createRadialGradient(
      point.x,
      spritePoint.y - 16,
      8,
      point.x,
      spritePoint.y - 14,
      78 + chargeRatio * 32,
    );
    coreGlow.addColorStop(0, toRgba("#ffffff", 0.1 + chargeRatio * 0.08));
    coreGlow.addColorStop(0.34, toRgba(mageColor, 0.14 + chargeRatio * 0.12));
    coreGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      spritePoint.y - 14,
      coreWidth,
      coreHeight,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.strokeStyle = toRgba(mageColor, 0.18 + chargeRatio * 0.18);
    ctx.lineWidth = (2.8 + chargeRatio * 1.4) * auraScale;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      spritePoint.y - 18,
      shellWidth,
      shellHeight,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    ctx.strokeStyle = toRgba("#f7fbff", 0.16 + chargeRatio * 0.18);
    ctx.lineWidth = 1.8 * auraScale;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      spritePoint.y - 18,
      coreWidth,
      coreHeight,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    if (image && animation) {
      const glowFilter = [
        `brightness(${1.22 + chargeRatio * 0.28})`,
        `saturate(${0.86 + chargeRatio * 0.34})`,
        `drop-shadow(0 0 ${12 + chargeRatio * 12}px rgba(246,251,255,0.94))`,
        `drop-shadow(0 0 ${28 + chargeRatio * 24}px ${toRgba(mageColor, 0.96)})`,
      ].join(" ");
      drawStripAtPoint(
        spritePoint,
        animation,
        frameIndex,
        drawConfig,
        image,
        glowFilter,
        0.56 + chargeRatio * 0.18,
        auraScale * (1.03 + chargeRatio * 0.03),
      );
    }

    const streamCount = 6 + Math.round(chargeRatio * 4);
    for (let i = 0; i < streamCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const seed = state.time * (2.9 + i * 0.22) + i * 1.37;
      const baseX =
        point.x + side * (10 + chargeRatio * 10 + (i % 3) * 4) * auraScale;
      const baseY = point.y + 10 - (i % 2) * 4 * auraScale;
      const midX =
        point.x +
        side *
          (34 + chargeRatio * 30 + Math.sin(seed) * 12 + (i % 2) * 6) *
          auraScale;
      const upperX =
        point.x +
        side * (18 + chargeRatio * 22 + Math.cos(seed * 1.31) * 14) * auraScale;
      const topY =
        spritePoint.y - (74 + chargeRatio * 52 + (i % 4) * 8) * auraScale;

      ctx.strokeStyle = toRgba(
        i % 3 === 0 ? "#f6fbff" : mageColor,
        0.14 + chargeRatio * 0.12,
      );
      ctx.lineWidth = (i % 3 === 0 ? 4.2 : 3) * auraScale;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.bezierCurveTo(
        midX,
        baseY - (18 + chargeRatio * 14) * auraScale,
        upperX,
        topY + (22 + chargeRatio * 10) * auraScale,
        upperX,
        topY,
      );
      ctx.stroke();
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const arcCount = 7 + Math.round(chargeRatio * 5);
    for (let i = 0; i < arcCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const seed = state.time * (16 + i * 0.9) + i * 1.7;
      const startX = point.x + side * (16 + chargeRatio * 10) * auraScale;
      const baseHeight =
        spritePoint.y + 8 - (i % 5) * (10 + chargeRatio * 3) * auraScale;
      const spanX = (28 + chargeRatio * 24 + (i % 3) * 8) * auraScale;
      const rise = (28 + chargeRatio * 34 + (i % 2) * 8) * auraScale;

      ctx.strokeStyle = toRgba(
        i % 3 === 0 ? "#f6fbff" : mageColor,
        0.32 + chargeRatio * 0.26,
      );
      ctx.lineWidth = (i % 3 === 0 ? 2.1 : 1.35) * auraScale;
      ctx.beginPath();
      ctx.moveTo(startX, baseHeight);
      for (let step = 1; step <= 5; step += 1) {
        const t = step / 5;
        const x =
          point.x +
          side * (18 + t * spanX) +
          Math.sin(seed + step * 1.18) * (5.2 + (1 - t) * 4.2) * auraScale;
        const y =
          baseHeight -
          t * rise +
          Math.cos(seed * 0.72 + step * 1.43) *
            (3.2 + chargeRatio * 2.2) *
            auraScale;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const farArcCount = 4 + Math.round(chargeRatio * 4);
    for (let i = 0; i < farArcCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const seed = state.time * (9.2 + i * 0.44) + i * 2.2;
      const startX = point.x + side * (24 + chargeRatio * 12) * auraScale;
      const startY =
        spritePoint.y - 10 - (i % 4) * (7 + chargeRatio * 2) * auraScale;
      const reach = (44 + chargeRatio * 52 + (i % 3) * 10) * auraScale;
      const crest = (18 + chargeRatio * 28 + (i % 2) * 8) * auraScale;

      ctx.strokeStyle = toRgba(
        i % 2 === 0 ? "#f6fbff" : mageColor,
        0.18 + chargeRatio * 0.16,
      );
      ctx.lineWidth = (i % 2 === 0 ? 1.8 : 1.3) * auraScale;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      for (let step = 1; step <= 6; step += 1) {
        const t = step / 6;
        const x =
          point.x +
          side * (24 + t * reach) +
          Math.sin(seed + step * 1.06) * (5 + (1 - t) * 4) * auraScale;
        const y =
          startY -
          Math.sin(t * Math.PI) * crest +
          t * (14 + chargeRatio * 8) * auraScale +
          Math.cos(seed * 0.58 + step * 1.33) *
            (2.8 + chargeRatio * 1.8) *
            auraScale;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    for (let i = 0; i < 8; i += 1) {
      const moteAngle =
        state.time * (5.4 + chargeRatio * 1.8) + i * ((Math.PI * 2) / 8);
      const moteX =
        point.x + Math.cos(moteAngle) * (24 + chargeRatio * 18) * auraScale;
      const moteY =
        spritePoint.y -
        30 +
        Math.sin(moteAngle * 1.5) * (30 + chargeRatio * 18) * auraScale;
      ctx.fillStyle = toRgba(
        i % 2 === 0 ? "#f8fcff" : mageColor,
        0.28 + chargeRatio * 0.18,
      );
      ctx.beginPath();
      ctx.arc(
        moteX,
        moteY,
        (1.8 + chargeRatio * 1.2) * auraScale,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.restore();
  }

  function getFrameBodyCenterX(
    image,
    animation,
    frameIndex,
    row,
    {
      leftRatio = 0.18,
      rightRatio = 0.82,
      topRatio = 0.06,
      bottomRatio = 0.76,
    } = {},
  ) {
    if (!image || !frameMetricsCtx) {
      return animation.anchor.x;
    }

    const key = [
      image.currentSrc || image.src || "image",
      animation.frameWidth,
      animation.frameHeight,
      frameIndex,
      row,
      leftRatio,
      rightRatio,
      topRatio,
      bottomRatio,
    ].join("|");
    if (frameMetricsCache.has(key)) {
      return frameMetricsCache.get(key);
    }

    frameMetricsCanvas.width = animation.frameWidth;
    frameMetricsCanvas.height = animation.frameHeight;
    frameMetricsCtx.clearRect(0, 0, animation.frameWidth, animation.frameHeight);
    frameMetricsCtx.drawImage(
      image,
      frameIndex * animation.frameWidth,
      row * animation.frameHeight,
      animation.frameWidth,
      animation.frameHeight,
      0,
      0,
      animation.frameWidth,
      animation.frameHeight,
    );

    const imageData = frameMetricsCtx.getImageData(
      0,
      0,
      animation.frameWidth,
      animation.frameHeight,
    );
    const left = Math.max(0, Math.floor(animation.frameWidth * leftRatio));
    const right = Math.min(
      animation.frameWidth,
      Math.ceil(animation.frameWidth * rightRatio),
    );
    const top = Math.max(0, Math.floor(animation.frameHeight * topRatio));
    const bottom = Math.min(
      animation.frameHeight,
      Math.ceil(animation.frameHeight * bottomRatio),
    );

    let weightedX = 0;
    let totalAlpha = 0;
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        const alpha = imageData.data[(y * animation.frameWidth + x) * 4 + 3];
        if (!alpha) {
          continue;
        }
        weightedX += x * alpha;
        totalAlpha += alpha;
      }
    }

    const centerX =
      totalAlpha > 0 ? weightedX / totalAlpha : animation.anchor.x;
    frameMetricsCache.set(key, centerX);
    return centerX;
  }

  function drawReeanaChargeAura(
    actor,
    point,
    spritePoint,
    animation,
    frameIndex,
    drawConfig,
    image,
    projectionScale = 1,
  ) {
    if (
      actor.kind !== "enemy" ||
      actor.defKey !== "reeanaZu" ||
      !actor.animLocked ||
      (actor.animState !== "charge" && actor.animState !== "stageOneCharge")
    ) {
      return;
    }

    const chargeDuration = getAnimationDuration(actor, actor.animState, 0.9);
    const chargeRatio = clamp(actor.animTime / chargeDuration, 0, 1);
    const auraScale = isRailStage() ? projectionScale : 1;
    const pulse = 0.94 + Math.sin(state.time * (8.4 + chargeRatio * 3.8)) * 0.08;
    const coreColor = "#a05cff";
    const hotColor = "#f3d8ff";
    const emberColor = "#7b32ff";
    const auraCenterX = point.x;
    const ringCenterY = point.y + 2 * auraScale;
    const bodyCenterY = spritePoint.y - 20 * auraScale;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    const groundGlow = ctx.createRadialGradient(
      auraCenterX,
      ringCenterY,
      8,
      auraCenterX,
      ringCenterY,
      (42 + chargeRatio * 24) * auraScale,
    );
    groundGlow.addColorStop(0, toRgba(hotColor, 0.22 + chargeRatio * 0.1));
    groundGlow.addColorStop(0.28, toRgba(coreColor, 0.24 + chargeRatio * 0.2));
    groundGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = groundGlow;
    ctx.beginPath();
    ctx.ellipse(
      auraCenterX,
      ringCenterY,
      (22 + chargeRatio * 14) * pulse * auraScale,
      (10 + chargeRatio * 5) * pulse * auraScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    for (let ring = 0; ring < 2; ring += 1) {
      const ringRatio = ring === 0 ? 0.72 : 1;
      ctx.strokeStyle = toRgba(
        ring === 0 ? hotColor : coreColor,
        (ring === 0 ? 0.44 : 0.28) + chargeRatio * 0.18,
      );
      ctx.lineWidth = (ring === 0 ? 3 : 2) * auraScale;
      ctx.beginPath();
      ctx.ellipse(
        auraCenterX,
        ringCenterY,
        (18 + chargeRatio * 12) * pulse * ringRatio * auraScale,
        (8 + chargeRatio * 4) * pulse * ringRatio * auraScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    const bodyGlow = ctx.createRadialGradient(
      auraCenterX,
      bodyCenterY,
      8,
      auraCenterX,
      bodyCenterY,
      (62 + chargeRatio * 24) * auraScale,
    );
    bodyGlow.addColorStop(0, toRgba(hotColor, 0.14 + chargeRatio * 0.08));
    bodyGlow.addColorStop(0.34, toRgba(coreColor, 0.14 + chargeRatio * 0.14));
    bodyGlow.addColorStop(0.72, toRgba(emberColor, 0.1 + chargeRatio * 0.1));
    bodyGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = bodyGlow;
    ctx.beginPath();
    ctx.ellipse(
      auraCenterX,
      bodyCenterY,
      (24 + chargeRatio * 12) * auraScale,
      (52 + chargeRatio * 20) * auraScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const flameCount = 9 + Math.round(chargeRatio * 6);
    for (let i = 0; i < flameCount; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const seed = state.time * (7.2 + i * 0.38) + i * 1.67;
      const baseX =
        auraCenterX +
        side * (12 + chargeRatio * 10 + (i % 3) * 5) * auraScale;
      const baseY =
        point.y +
        6 -
        (i % 2) * 5 * auraScale +
        Math.sin(seed * 0.7) * 2.2 * auraScale;
      const rise = (42 + chargeRatio * 54 + (i % 4) * 7) * auraScale;
      const sway = (14 + chargeRatio * 18 + (i % 2) * 6) * auraScale;

      ctx.strokeStyle = toRgba(
        i % 4 === 0 ? hotColor : coreColor,
        0.34 + chargeRatio * 0.28,
      );
      ctx.lineWidth = (i % 4 === 0 ? 2.8 : 2.1) * auraScale;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
        ctx.bezierCurveTo(
          baseX + side * sway * 0.2,
          baseY - rise * 0.24,
          auraCenterX + side * sway,
          baseY - rise * 0.72,
          auraCenterX +
            side * (8 + Math.cos(seed * 1.3) * 9) * auraScale,
          baseY - rise,
        );
      ctx.stroke();
    }

    const emberCount = 12 + Math.round(chargeRatio * 10);
    for (let i = 0; i < emberCount; i += 1) {
      const phase =
        (state.time * (0.74 + (i % 5) * 0.05) + i * 0.17) % 1;
      const lane = (i % 6) - 2.5;
      const sway =
        Math.sin(state.time * (2.1 + (i % 3) * 0.2) + i * 1.37) *
        (3 + chargeRatio * 4) *
        auraScale;
      const emberX =
        auraCenterX +
        lane * (5.2 + chargeRatio * 1.2) * auraScale +
        sway;
      const emberY =
        ringCenterY +
        6 * auraScale -
        phase * (68 + chargeRatio * 34) * auraScale;
      const emberRadius = (1.8 + chargeRatio * 1.8 + (i % 2) * 0.45) * auraScale;
      const trail = (8 + chargeRatio * 10) * auraScale;
      ctx.fillStyle = toRgba(
        i % 4 === 0 ? hotColor : coreColor,
        (1 - phase) * (0.42 + chargeRatio * 0.2),
      );
      ctx.beginPath();
      ctx.arc(emberX, emberY, emberRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = toRgba(
        i % 3 === 0 ? hotColor : emberColor,
        (1 - phase) * (0.26 + chargeRatio * 0.12),
      );
      ctx.lineWidth = Math.max(1.1 * auraScale, emberRadius * 0.62);
      ctx.beginPath();
      ctx.moveTo(emberX, emberY + trail * 0.45);
      ctx.lineTo(
        emberX,
        emberY - trail,
      );
      ctx.stroke();
    }

    drawEventLeakTrails(
      auraCenterX,
      bodyCenterY + 8 * auraScale,
      chargeRatio,
      auraScale,
      {
        hotColor,
        coreColor,
        baseCount: 7,
        extraCount: 11,
        baseSpread: 12,
        swayX: 30,
        liftY: 92,
        tipSpread: 22,
        alpha: 0.18,
      },
    );
    drawEventEmberPlume(
      auraCenterX,
      ringCenterY + 12 * auraScale,
      0.34 + chargeRatio * 0.86,
      auraScale,
      {
        hotColor,
        coreColor: emberColor,
        spreadX: 46,
        rise: 104,
        tail: 16,
        baseCount: 10,
        extraCount: 14,
        alpha: 0.22,
      },
    );
    drawEventShardBurst(
      auraCenterX,
      ringCenterY + 3 * auraScale,
      chargeRatio,
      auraScale,
      {
        hotColor,
        coreColor,
        edgeColor: "#fff2ff",
        progress: 0.2 + chargeRatio * 0.72,
        radiusMin: 14,
        radiusMax: 68,
        baseCount: 8,
        extraCount: 10,
        arcSpan: TAU,
        angleCenter: 0,
        yScale: 0.86,
        alpha: 0.12,
      },
    );

    ctx.restore();
  }

  function drawEventLeakTrails(
    originX,
    originY,
    intensity,
    scale = 1,
    options = {},
  ) {
    if (intensity <= 0.01) {
      return;
    }

    const hotColor = options.hotColor || "#ffffff";
    const coreColor = options.coreColor || "#ff86e7";
    const baseCount = options.baseCount ?? 6;
    const extraCount = options.extraCount ?? 8;
    const baseSpread = options.baseSpread ?? 10;
    const swayX = options.swayX ?? 36;
    const liftY = options.liftY ?? 92;
    const tipSpread = options.tipSpread ?? 20;
    const alpha = options.alpha ?? 0.18;
    const count = Math.max(4, Math.round(baseCount + intensity * extraCount));

    ctx.save();
    if (options.blendMode) {
      ctx.globalCompositeOperation = options.blendMode;
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < count; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const seed = state.time * (4.6 + i * 0.18) + i * 1.37;
      const baseX =
        originX +
        side * (baseSpread + (i % 3) * 4 + Math.sin(seed * 0.68) * 5) * scale;
      const baseY = originY + Math.cos(seed * 0.58) * 5 * scale;
      const midX =
        originX +
        side * (swayX + Math.sin(seed * 1.24) * 16 + (i % 2) * 6) * scale;
      const topX =
        originX +
        side * (tipSpread + Math.cos(seed * 1.14) * 14) * scale;
      const topY =
        originY -
        (liftY + Math.abs(Math.sin(seed * 0.92)) * 26 + (i % 4) * 8) * scale;
      const wave = 0.74 + Math.sin(seed * 0.9) * 0.1;

      ctx.strokeStyle = toRgba(
        i % 4 === 0 ? hotColor : coreColor,
        alpha * wave,
      );
      ctx.lineWidth = (i % 4 === 0 ? 2.8 : 1.9) * scale;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.bezierCurveTo(
        baseX + side * 12 * scale,
        baseY - liftY * 0.24 * scale,
        midX,
        topY + liftY * 0.28 * scale,
        topX,
        topY,
      );
      ctx.stroke();

      ctx.fillStyle = toRgba(
        i % 3 === 0 ? hotColor : "#ffffff",
        alpha * 0.82,
      );
      ctx.beginPath();
      ctx.arc(
        topX,
        topY,
        (1.6 + (i % 2) * 0.5 + intensity * 0.6) * scale,
        0,
        TAU,
      );
      ctx.fill();
    }

    ctx.restore();
  }

  function drawEventEmberPlume(
    originX,
    originY,
    intensity,
    scale = 1,
    options = {},
  ) {
    if (intensity <= 0.01) {
      return;
    }

    const hotColor = options.hotColor || "#ffffff";
    const coreColor = options.coreColor || "#ff86e7";
    const spreadX = options.spreadX ?? 42;
    const rise = options.rise ?? 104;
    const tail = options.tail ?? 16;
    const laneCount = options.laneCount ?? 6;
    const baseCount = options.baseCount ?? 10;
    const extraCount = options.extraCount ?? 12;
    const alpha = options.alpha ?? 0.2;
    const count = Math.max(6, Math.round(baseCount + intensity * extraCount));

    ctx.save();
    if (options.blendMode) {
      ctx.globalCompositeOperation = options.blendMode;
    }

    for (let i = 0; i < count; i += 1) {
      const phase =
        (state.time * (0.7 + (i % 4) * 0.07) + i * 0.17) % 1;
      const lane = (i % laneCount) - (laneCount - 1) / 2;
      const sway =
        Math.sin(state.time * (1.9 + (i % 3) * 0.18) + i * 1.31) *
        (4 + intensity * 7) *
        scale;
      const emberX =
        originX + lane * (spreadX / Math.max(1, laneCount / 2.4)) * scale + sway;
      const emberY =
        originY -
        phase * rise * scale +
        Math.cos(state.time * (2.8 + (i % 3) * 0.14) + i * 1.12) *
          6 *
          scale;
      const emberRadius =
        (1.6 + (1 - phase) * 2.2 + (i % 2) * 0.4 + intensity * 0.8) *
        scale;
      const tailLength = (tail + intensity * 10 + (i % 3) * 2) * scale;

      ctx.fillStyle = toRgba(
        i % 4 === 0 ? hotColor : coreColor,
        (1 - phase) * alpha,
      );
      ctx.beginPath();
      ctx.arc(emberX, emberY, emberRadius, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = toRgba(
        i % 3 === 0 ? hotColor : coreColor,
        (1 - phase) * alpha * 0.72,
      );
      ctx.lineWidth = Math.max(1.05 * scale, emberRadius * 0.58);
      ctx.beginPath();
      ctx.moveTo(emberX, emberY + tailLength * 0.42);
      ctx.lineTo(emberX, emberY - tailLength);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawEventShardBurst(
    originX,
    originY,
    intensity,
    scale = 1,
    options = {},
  ) {
    if (intensity <= 0.01) {
      return;
    }

    const hotColor = options.hotColor || "#ffffff";
    const coreColor = options.coreColor || "#ff86e7";
    const edgeColor = options.edgeColor || "#fff7ff";
    const progress = clamp(options.progress ?? intensity, 0, 1);
    const radiusMin = options.radiusMin ?? 18;
    const radiusMax = options.radiusMax ?? 96;
    const angleCenter = options.angleCenter ?? -Math.PI / 2;
    const arcSpan = options.arcSpan ?? Math.PI * 1.5;
    const yScale = options.yScale ?? 0.86;
    const alpha = options.alpha ?? 0.16;
    const baseCount = options.baseCount ?? 8;
    const extraCount = options.extraCount ?? 10;
    const count = Math.max(4, Math.round(baseCount + intensity * extraCount));

    ctx.save();
    if (options.blendMode) {
      ctx.globalCompositeOperation = options.blendMode;
    }

    for (let i = 0; i < count; i += 1) {
      const shardProgress = clamp(progress * (0.82 + (i % 5) * 0.04), 0, 1);
      const radius =
        lerp(
          radiusMin + (i % 3) * 4,
          radiusMax + (i % 4) * 12,
          easeOutCubic(shardProgress),
        ) * scale;
      const angle =
        angleCenter +
        ((i / Math.max(1, count - 1)) - 0.5) * arcSpan +
        Math.sin(state.time * 1.6 + i * 1.3) * 0.08;
      const shardX = originX + Math.cos(angle) * radius;
      const shardY = originY + Math.sin(angle) * radius * yScale;
      const size =
        (2.4 + (1 - shardProgress) * 3.8 + (i % 2) * 0.45) * scale;

      ctx.strokeStyle = toRgba(
        edgeColor,
        alpha * (1 - shardProgress * 0.52),
      );
      ctx.lineWidth = Math.max(0.9 * scale, size * 0.22);
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(shardX, shardY);
      ctx.stroke();

      ctx.save();
      ctx.translate(shardX, shardY);
      ctx.rotate(angle + Math.PI / 2 + Math.sin(state.time * 2.4 + i) * 0.2);
      ctx.fillStyle = toRgba(
        i % 3 === 0 ? hotColor : coreColor,
        alpha * (1 - shardProgress * 0.4),
      );
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.72, 0);
      ctx.lineTo(0, size * 1.18);
      ctx.lineTo(-size * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawTransformationAura(
    actor,
    point,
    spritePoint,
    projectionScale = 1,
  ) {
    if (actor.kind !== "player" || !actor.transformActive) {
      return;
    }

    const auraScale = isRailStage() ? projectionScale : 1;
    const color = getActorDef(actor).render.effectColor;
    const pulse = 0.94 + Math.sin(state.time * 12) * 0.08;
    const alpha = 0.22 + (Math.sin(state.time * 8) + 1) * 0.04;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const glow = ctx.createRadialGradient(
      point.x,
      spritePoint.y - 28,
      10,
      point.x,
      spritePoint.y - 26,
      82 * auraScale,
    );
    glow.addColorStop(0, toRgba("#fbf8ff", 0.16));
    glow.addColorStop(0.42, toRgba(color, 0.24));
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      spritePoint.y - 24,
      34 * pulse * auraScale,
      56 * pulse * auraScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.strokeStyle = toRgba("#f6f8ff", alpha);
    ctx.lineWidth = 2.2 * auraScale;
    ctx.beginPath();
    ctx.ellipse(
      point.x,
      point.y + 1,
      22 * auraScale,
      10 * auraScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const angle = state.time * 3.4 + i * ((Math.PI * 2) / 4);
      const x = point.x + Math.cos(angle) * 16 * auraScale;
      const y = spritePoint.y - 18 + Math.sin(angle * 1.4) * 24 * auraScale;
      ctx.fillStyle = toRgba(i % 2 === 0 ? "#fff4b7" : color, 0.28);
      ctx.beginPath();
      ctx.arc(x, y, 2.1 * auraScale, 0, Math.PI * 2);
      ctx.fill();
    }

    drawEventLeakTrails(
      point.x,
      spritePoint.y - 18 * auraScale,
      0.3 + pulse * 0.22,
      auraScale,
      {
        hotColor: "#fff4b7",
        coreColor: color,
        baseCount: 5,
        extraCount: 7,
        baseSpread: 8,
        swayX: 24,
        liftY: 64,
        tipSpread: 16,
        alpha: 0.14,
      },
    );
    drawEventEmberPlume(
      point.x,
      point.y + 6 * auraScale,
      0.24 + pulse * 0.18,
      auraScale,
      {
        hotColor: "#fff4b7",
        coreColor: color,
        spreadX: 32,
        rise: 72,
        tail: 12,
        baseCount: 7,
        extraCount: 8,
        alpha: 0.14,
      },
    );
    drawEventShardBurst(
      point.x,
      spritePoint.y - 12 * auraScale,
      0.22 + pulse * 0.14,
      auraScale,
      {
        hotColor: "#fff9e3",
        coreColor: color,
        edgeColor: "#f6f8ff",
        progress: 0.26 + pulse * 0.16,
        radiusMin: 12,
        radiusMax: 54,
        baseCount: 5,
        extraCount: 6,
        arcSpan: TAU,
        angleCenter: 0,
        yScale: 0.84,
        alpha: 0.08,
      },
    );
    ctx.restore();
  }

  function drawCollectible(collectible) {
    const point = isoToScreen(collectible.x, collectible.y);
    const bob = Math.sin(collectible.age * 6 + collectible.bobSeed) * 4;
    const liftY = point.y - 18 - bob;
    const scale = getProjectionScale(collectible.y);

    drawEllipseShadow(point, 9 * scale, 4 * scale, 0.18);
    ctx.save();
    ctx.translate(point.x, liftY);
    ctx.lineWidth = 1.2 * scale;

    if (collectible.type === "coin") {
      ctx.fillStyle = "#ffd78e";
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 * scale, 8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 245, 210, 0.7)";
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5 * scale, 5.3 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (collectible.type === "health") {
      ctx.fillStyle = "#91ecad";
      ctx.fillRect(-3.5 * scale, -9 * scale, 7 * scale, 18 * scale);
      ctx.fillRect(-9 * scale, -3.5 * scale, 18 * scale, 7 * scale);
      ctx.strokeStyle = "rgba(241, 255, 245, 0.72)";
      ctx.strokeRect(-3.5 * scale, -9 * scale, 7 * scale, 18 * scale);
      ctx.strokeRect(-9 * scale, -3.5 * scale, 18 * scale, 7 * scale);
    } else {
      ctx.fillStyle = "#8eb7ff";
      ctx.beginPath();
      ctx.moveTo(0, -12 * scale);
      ctx.lineTo(8 * scale, -2 * scale);
      ctx.lineTo(0, 12 * scale);
      ctx.lineTo(-8 * scale, -2 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(240, 248, 255, 0.76)";
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawActorAfterimages(actor) {
    if (!actor?.afterimages?.length || !state.assetsReady) {
      return;
    }

    const actorPoint = isoToScreen(actor.x, actor.y);
    actor.afterimages.forEach((afterimage) => {
      const opacity =
        afterimage.opacity * (1 - afterimage.age / afterimage.duration);
      if (opacity <= 0.01) {
        return;
      }

      const point = isoToScreen(afterimage.x, afterimage.y);
      const catchupDx = actorPoint.x - point.x;
      const catchupDy = actorPoint.y - point.y;
      const catchupDistance = Math.hypot(catchupDx, catchupDy);
      if (catchupDistance > 10) {
        const streakAlpha =
          opacity *
          (actor.flashStepActive ? 0.26 : 0.34) *
          clamp(catchupDistance / 180, 0.4, 1);
        const controlX =
          point.x + catchupDx * 0.48 - (afterimage.vy || 0) * 10;
        const controlY =
          point.y + catchupDy * 0.36 - 14 - (afterimage.vx || 0) * 7;

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = toRgba("#ffb4ea", streakAlpha);
        ctx.lineWidth =
          (1.6 + clamp(catchupDistance / 90, 0, 2.4)) *
          getProjectionScale(afterimage.y);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(point.x, point.y - 18);
        ctx.quadraticCurveTo(controlX, controlY, actorPoint.x, actorPoint.y - 12);
        ctx.stroke();
        ctx.restore();
      }

      drawStripAtPoint(
        point,
        afterimage.animation,
        afterimage.frameIndex,
        afterimage.drawConfig,
        imageCache.get(afterimage.animation.sheet),
        afterimage.filter,
        opacity,
        getProjectionScale(afterimage.y),
      );
    });
  }

  function drawActor(actor, options = {}) {
    const point = options.screenPoint || isoToScreen(actor.x, actor.y);
    const lift = getActorJumpLift(actor);
    const spritePoint = lift > 0 ? { x: point.x, y: point.y - lift } : point;
    const animation = options.animationOverride || getAnimation(actor);
    const def = getActorDef(actor);
    const projectionScale =
      options.projectionScale ??
      getProjectionScale(actor.y) * (actor.transformActive ? 1.06 : 1);
    const skipAuras = Boolean(options.skipAuras);
    const shadowScale = lift > 0 ? 1 - Math.min(0.22, lift / 170) : 1;
    const shadowAlpha =
      lift > 0 ? def.render.shadowAlpha * 0.72 : def.render.shadowAlpha;

    drawEllipseShadow(
      point,
      def.render.shadowWidth * shadowScale * projectionScale,
      def.render.shadowHeight * shadowScale * projectionScale,
      shadowAlpha,
    );
    drawActorAfterimages(actor);

    if (!animation || !state.assetsReady) {
      if (!skipAuras) {
        drawMageChargeAura(
          actor,
          point,
          spritePoint,
          def,
          null,
          0,
          {},
          null,
          projectionScale,
        );
        drawReeanaChargeAura(
          actor,
          point,
          spritePoint,
          null,
          0,
          null,
          null,
          projectionScale,
        );
        drawTransformationAura(actor, point, spritePoint, projectionScale);
      }
      drawFallbackActor(spritePoint, def.render.effectColor, projectionScale);
      return;
    }

    const image = imageCache.get(animation.sheet);
    const frameIndex = options.frameOverride ?? getActorFrameIndex(actor, animation);
    const drawConfig = options.drawConfigOverride || getAnimationDrawConfig(actor, animation);

    if (!skipAuras) {
      drawMageChargeAura(
        actor,
        point,
        spritePoint,
        def,
        animation,
        frameIndex,
        drawConfig,
        image,
        projectionScale,
      );
      drawReeanaChargeAura(
        actor,
        point,
        spritePoint,
        animation,
        frameIndex,
        drawConfig,
        image,
        projectionScale,
      );
      drawTransformationAura(actor, point, spritePoint, projectionScale);
    }

    if (animation.shadowSheet) {
      const shadowImage = imageCache.get(animation.shadowSheet);
      const shadowFrames = animation.shadowFrameCount || 1;
      const shadowFrame = frameIndex % shadowFrames;
      drawStripAtPoint(
        point,
        animation,
        shadowFrame,
        drawConfig,
        shadowImage,
        "none",
        0.7,
        projectionScale,
      );
    }

    const spriteFilter =
      options.filter !== undefined
        ? options.filter
        : actor.flash > 0
          ? "brightness(1.7) saturate(0.45)"
          : actor.filterOverride || def.render.filter || "none";
    const finalFilter =
      options.filter !== undefined
        ? options.filter
        : actor.transformActive
          ? `${spriteFilter === "none" ? "" : `${spriteFilter} `}brightness(1.12) saturate(1.24) drop-shadow(0 0 12px rgba(214,229,255,0.7))`
          : spriteFilter;
    const opacity = options.opacity ?? (actor.invuln > 0 ? 0.9 : 1);

    drawStripAtPoint(
      spritePoint,
      animation,
      frameIndex,
      drawConfig,
      image,
      finalFilter,
      opacity,
      projectionScale,
    );

    if (animation.effectSheet) {
      const effectImage = imageCache.get(animation.effectSheet);
      const effectFrames = animation.effectFrameCount || animation.frameCount;
      const effectFrame = frameIndex % effectFrames;
      drawStripAtPoint(
        spritePoint,
        animation,
        effectFrame,
        drawConfig,
        effectImage,
        "none",
        0.96,
        projectionScale,
      );
    }
  }

  function getActorFootY(spritePoint, projectionScale = 1) {
    return (
      spritePoint.y + (isRailStage() ? 12 * projectionScale : TILE_H * 0.64)
    );
  }

  function drawEnemyHealthBar(enemy) {
    if (enemy.remove || enemy.dying || enemy.hp <= 0) {
      return;
    }

    const def = getEnemyDef(enemy.defKey);
    const point = isoToScreen(enemy.x, enemy.y);
    const lift = getActorJumpLift(enemy);
    const spritePoint = lift > 0 ? { x: point.x, y: point.y - lift } : point;
    const projectionScale = getProjectionScale(enemy.y);
    const barScale = isRailStage() ? projectionScale : 1;
    const isBoss = Boolean(def.isBoss);
    const footY = getActorFootY(spritePoint, projectionScale);
    const bottomOffset =
      (def.render.healthBarBottomOffset || 42) * projectionScale;
    const barWidth = def.render.shadowWidth * (isBoss ? 1.42 : 1.18) * barScale;
    const barHeight = (isBoss ? 8 : 6) * barScale;
    const padding = (isBoss ? 2 : 1.5) * barScale;
    const borderWidth = (isBoss ? 1.6 : 1.1) * barScale;
    const innerWidth = Math.max(2, barWidth - padding * 2);
    const innerHeight = Math.max(2, barHeight - padding * 2);
    const hpRatio = clamp(enemy.hp / enemy.maxHp, 0, 1);
    const topY = footY - bottomOffset - barHeight;
    const barX = clamp(
      point.x,
      barWidth / 2 + 6,
      state.viewport.width - barWidth / 2 - 6,
    );
    const barY = Math.max(10, topY);
    const fillWidth = innerWidth * hpRatio;

    ctx.save();
    ctx.translate(Math.round(barX - barWidth / 2), Math.round(barY));
    ctx.fillStyle = isBoss ? "rgba(23, 8, 10, 0.9)" : "rgba(12, 14, 18, 0.82)";
    ctx.fillRect(0, 0, barWidth, barHeight);

    if (fillWidth > 0) {
      ctx.fillStyle = `hsl(${hpRatio * 112} 82% 56%)`;
      ctx.fillRect(padding, padding, fillWidth, innerHeight);
      ctx.fillStyle = isBoss
        ? "rgba(255, 239, 213, 0.18)"
        : "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(padding, padding, fillWidth, Math.max(1, innerHeight * 0.4));
    }

    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = isBoss
      ? "rgba(255, 189, 120, 0.95)"
      : "rgba(255, 255, 255, 0.34)";
    ctx.strokeRect(
      borderWidth / 2,
      borderWidth / 2,
      barWidth - borderWidth,
      barHeight - borderWidth,
    );
    ctx.restore();
  }

  function drawProjectile(projectile) {
    if (projectile.delay > 0) {
      return;
    }

    const point = isoToScreen(projectile.x, projectile.y);
    const angle = Math.atan2(projectile.vy, projectile.vx);
    const image = projectile.sprite ? imageCache.get(projectile.sprite) : null;

    if (projectile.kind === "shock") {
      ctx.save();
      ctx.translate(point.x, point.y - 18);
      ctx.rotate(angle);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = toRgba(projectile.trailColor, 0.88);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-11, 1);
      ctx.lineTo(-5, -4);
      ctx.lineTo(0, 3);
      ctx.lineTo(6, -2);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.arc(10, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (projectile.kind === "orcRock") {
      const scale = projectile.scale || 1;
      ctx.save();
      ctx.translate(point.x, point.y - 18);
      ctx.rotate(angle + state.time * 14);
      ctx.fillStyle = toRgba(projectile.trailColor, 0.42);
      ctx.beginPath();
      ctx.ellipse(-9 * scale, 0, 12 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.moveTo(8 * scale, 0);
      ctx.lineTo(2 * scale, -7 * scale);
      ctx.lineTo(-6 * scale, -5 * scale);
      ctx.lineTo(-8 * scale, 2 * scale);
      ctx.lineTo(-3 * scale, 7 * scale);
      ctx.lineTo(5 * scale, 6 * scale);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(232,215,198,0.72)";
      ctx.beginPath();
      ctx.arc(2 * scale, -2 * scale, 2.3 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (projectile.kind === "fireStrike") {
      const scale = projectile.scale || 1;
      const trailScale = projectile.trailScale || scale;
      ctx.save();
      ctx.translate(point.x, point.y - 18);
      ctx.rotate(angle);
      ctx.globalCompositeOperation = "lighter";
      const flameGlow = ctx.createRadialGradient(0, 0, 4 * scale, 0, 0, 28 * scale);
      flameGlow.addColorStop(0, "rgba(255,238,255,0.98)");
      flameGlow.addColorStop(0.28, "rgba(214,146,255,0.96)");
      flameGlow.addColorStop(0.66, "rgba(138,88,255,0.82)");
      flameGlow.addColorStop(1, "rgba(96,52,194,0)");
      ctx.fillStyle = flameGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 28 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = projectile.trailColor;
      ctx.beginPath();
      ctx.ellipse(
        -8 * trailScale,
        0,
        16 * trailScale,
        8.5 * trailScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      if (projectile.empowered) {
        ctx.fillStyle = "rgba(186,118,255,0.54)";
        ctx.beginPath();
        ctx.ellipse(
          -20 * trailScale,
          0,
          14 * trailScale,
          6.4 * trailScale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.fillStyle = "rgba(244,224,255,0.36)";
        ctx.beginPath();
        ctx.ellipse(
          -31 * trailScale,
          0,
          10 * trailScale,
          4.2 * trailScale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.arc(3 * scale, 0, 10.5 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,245,255,0.94)";
      ctx.beginPath();
      ctx.arc(6 * scale, -1.6 * scale, 4.2 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (projectile.kind === "fireball") {
      ctx.save();
      ctx.translate(point.x, point.y - 18);
      ctx.rotate(angle);
      ctx.globalCompositeOperation = "lighter";
      const flameGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
      flameGlow.addColorStop(0, "rgba(255,250,210,0.95)");
      flameGlow.addColorStop(0.42, "rgba(255,176,92,0.9)");
      flameGlow.addColorStop(1, "rgba(255,94,58,0)");
      ctx.fillStyle = flameGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = projectile.trailColor;
      ctx.beginPath();
      ctx.ellipse(-5, 0, 10, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.arc(2, 0, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,250,220,0.9)";
      ctx.beginPath();
      ctx.arc(4.5, -1.2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (image) {
      ctx.save();
      ctx.translate(point.x, point.y - 18);
      ctx.rotate(angle);
      ctx.imageSmoothingEnabled = false;
      const size = image.width * projectile.scale;
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
      ctx.restore();
    } else {
      ctx.fillStyle = projectile.color;
      ctx.beginPath();
      ctx.arc(point.x, point.y - 20, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    const trailScale = projectile.trailScale || projectile.scale || 1;
    ctx.strokeStyle = toRgba(projectile.trailColor, projectile.empowered ? 0.62 : 0.45);
    ctx.lineWidth = 2 * trailScale;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - 18);
    ctx.lineTo(
      point.x - projectile.vx * 1.5 * trailScale,
      point.y - 18 - projectile.vy * 1.5 * trailScale,
    );
    ctx.stroke();
    if (projectile.empowered) {
      ctx.strokeStyle = "rgba(245,226,255,0.42)";
      ctx.lineWidth = 1.1 * trailScale;
      ctx.beginPath();
      ctx.moveTo(point.x - projectile.vx * 0.22, point.y - 18 - projectile.vy * 0.22);
      ctx.lineTo(
        point.x - projectile.vx * 2.25 * trailScale,
        point.y - 18 - projectile.vy * 2.25 * trailScale,
      );
      ctx.stroke();
    }
  }

  function buildLightningPath(
    start,
    end,
    seed,
    intensity,
    explosionAge,
    swayScale = 1,
    segmentCount = 5,
  ) {
    const path = [start];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const branchLength = Math.hypot(dx, dy) || 1;
    const normal = { x: -dy / branchLength, y: dx / branchLength };
    for (let i = 1; i < segmentCount; i += 1) {
      const t = i / segmentCount;
      const sway =
        (1 - t * 0.68) *
        (14 + intensity * 6 + branchLength * 0.06) *
        swayScale;
      path.push({
        x:
          lerp(start.x, end.x, t) +
          normal.x *
            Math.sin(seed * 5.7 + i * 1.38 + explosionAge * 34) *
            sway +
          Math.cos(seed * 3.9 + i * 0.92) * sway * 0.18,
        y:
          lerp(start.y, end.y, t) +
          normal.y *
            Math.sin(seed * 5.7 + i * 1.38 + explosionAge * 34) *
            sway +
          Math.cos(seed * 7.2 + i * 1.16 + explosionAge * 28) *
            sway *
            0.22,
      });
    }
    path.push(end);
    return path;
  }

  function sampleLightningPathPoint(path, ratioValue) {
    const scaled = clamp(ratioValue, 0, 1) * (path.length - 1);
    const index = Math.floor(scaled);
    const localRatio = scaled - index;
    const current = path[index];
    const next = path[Math.min(path.length - 1, index + 1)];
    return {
      x: lerp(current.x, next.x, localRatio),
      y: lerp(current.y, next.y, localRatio),
    };
  }

  function getLightningStormChargeRatio(effect) {
    const stormStart = Math.min(
      effect.delay - 0.12,
      Math.max(0, effect.cutInDuration || 0),
    );
    if (effect.delay <= stormStart + 0.001) {
      return 1;
    }
    return clamp(
      (effect.age - stormStart) / Math.max(0.0001, effect.delay - stormStart),
      0,
      1,
    );
  }

  function buildMageSkyfallChargeGeometry(effect) {
    const targetPoint = isoToScreen(effect.x, effect.y);
    const sourcePoint = isoToScreen(
      effect.sourceX ?? state.player?.x ?? effect.x,
      effect.sourceY ?? state.player?.y ?? effect.y,
    );
    const stormRatio = getLightningStormChargeRatio(effect);
    const castRatio = clamp(effect.age / Math.max(0.0001, effect.delay), 0, 1);
    const intensity = effect.intensity || 1;
    const focusPoint = {
      x:
        targetPoint.x +
        Math.sin(state.time * 7.4 + effect.seed * 1.7) * (18 - stormRatio * 12),
      y: Math.max(
        30,
        targetPoint.y -
          lerp(116, 228 + intensity * 18, easeOutCubic(stormRatio)),
      ),
    };
    const cloudAnchors = Array.from({ length: 6 }, (_, index) => ({
      x: clamp(
        focusPoint.x +
          (index - 2.5) * (108 - stormRatio * 18) +
          Math.sin(effect.seed * 3.2 + index * 1.14) * 18,
        -32,
        state.viewport.width + 32,
      ),
      y: -26 - (index % 2) * 16,
    }));
    const skyPaths = cloudAnchors.map((anchor, index) =>
      buildLightningPath(
        anchor,
        focusPoint,
        effect.seed + index * 0.73,
        intensity * 0.88,
        effect.age,
        0.42 + stormRatio * 0.52,
        5,
      ),
    );
    const focusBranches = Array.from({ length: 5 }, (_, index) => {
      const angle = -Math.PI * 0.9 + index * 0.46 + Math.sin(effect.seed + index) * 0.12;
      const length =
        40 + intensity * 10 + stormRatio * 34 + (index % 2) * 14;
      return buildLightningPath(
        focusPoint,
        {
          x: focusPoint.x + Math.cos(angle) * length,
          y: focusPoint.y + Math.sin(angle) * (length * 0.48),
        },
        effect.seed + 7.4 + index * 0.67,
        intensity,
        effect.age,
        0.34 + stormRatio * 0.2,
        4,
      );
    });
    const descendTip = {
      x:
        lerp(focusPoint.x, targetPoint.x, 0.24 + stormRatio * 0.52) +
        Math.sin(effect.seed * 8.6 + effect.age * 14) * (8 - stormRatio * 5),
      y: lerp(
        focusPoint.y + 28,
        targetPoint.y - 26,
        easeInCubic(stormRatio * 0.94),
      ),
    };
    const descentPath = buildLightningPath(
      focusPoint,
      descendTip,
      effect.seed + 9.6,
      intensity * 1.02,
      effect.age,
      0.54 + stormRatio * 0.22,
      6,
    );
    const sourceHead = { x: sourcePoint.x, y: sourcePoint.y - 34 };
    const sourceBridge = buildLightningPath(
      sourceHead,
      {
        x: lerp(sourceHead.x + 8, focusPoint.x - 18, 0.38 + stormRatio * 0.14),
        y: lerp(sourceHead.y - 34, focusPoint.y + 36, 0.56),
      },
      effect.seed + 12.4,
      intensity * 0.72,
      effect.age,
      0.32,
      4,
    );

    return {
      intensity,
      castRatio,
      stormRatio,
      targetPoint,
      sourcePoint,
      focusPoint,
      skyPaths,
      focusBranches,
      descentPath,
      descendTip,
      sourceBridge,
    };
  }

  function buildLightningBoltGeometry(point, effect) {
    const ratio = clamp(effect.explosionAge / 0.42, 0, 1);
    const alpha = 1 - ratio;
    const intensity = effect.intensity || 1;
    const impactPoint = { x: point.x, y: point.y - 8 };
    const topY = point.y - (220 + intensity * 34);
    const mainPath = [];
    const mainSegments = 7;

    for (let i = 0; i <= mainSegments; i += 1) {
      const t = i / mainSegments;
      const sway = (1 - t) * (18 + intensity * 6);
      mainPath.push({
        x:
          point.x +
          Math.sin(effect.seed * 7.1 + i * 1.43 + effect.explosionAge * 40) *
            sway,
        y: lerp(topY, impactPoint.y, t),
      });
    }

    const fallbackBranches = Array.from({ length: 3 }, (_, index) => ({
      x:
        point.x +
        Math.cos(effect.seed * (4.8 + index) + index * 1.4) * (30 + index * 14),
      y:
        point.y +
        Math.sin(effect.seed * (5.4 + index) + index * 1.1) * (10 + index * 7),
      seed: effect.seed + index * 0.63,
    }));
    const hasRealTargets = Boolean(effect.chainTargets?.length);
    const sourceTargets = effect.chainTargets?.length
      ? effect.chainTargets
      : fallbackBranches;
    const branchTargets = sourceTargets.map((target, index) => {
      const targetPoint = target.screenPoint || isoToScreen(target.x, target.y);
      const endPoint = { x: targetPoint.x, y: targetPoint.y - 18 };
      const startRatio = clamp(0.38 + index * 0.06, 0.34, 0.88);
      const start = sampleLightningPathPoint(mainPath, startRatio);
      const branchSeed = target.seed ?? effect.seed + index * 0.51;
      const mainBranch = buildLightningPath(
        start,
        endPoint,
        branchSeed,
        intensity,
        effect.explosionAge,
        hasRealTargets ? 1.28 : 0.96,
        6,
      );
      const subBranches = [];
      const offshootCount = hasRealTargets ? 2 : 1;
      for (let branchIndex = 0; branchIndex < offshootCount; branchIndex += 1) {
        const anchorRatio = 0.3 + branchIndex * 0.26;
        const anchor = sampleLightningPathPoint(mainBranch, anchorRatio);
        const branchDirection = normalize(
          endPoint.x - start.x || 0.01,
          endPoint.y - start.y || 0.01,
        );
        const normal = { x: -branchDirection.y, y: branchDirection.x };
        const side = branchIndex % 2 === 0 ? 1 : -1;
        const offshootLength = 22 + intensity * 8 + branchIndex * 7;
        const offshootEnd = {
          x:
            anchor.x +
            normal.x * offshootLength * side +
            branchDirection.x * (8 + branchIndex * 4),
          y:
            anchor.y +
            normal.y * offshootLength * side +
            branchDirection.y * (8 + branchIndex * 4),
        };
        subBranches.push(
          buildLightningPath(
            anchor,
            offshootEnd,
            branchSeed + branchIndex * 0.71,
            intensity,
            effect.explosionAge,
            0.56,
            4,
          ),
        );
      }
      return { mainBranch, subBranches, endPoint, branchSeed };
    });

    return {
      alpha,
      intensity,
      ratio,
      impactPoint,
      mainPath,
      branchTargets,
    };
  }

  function strokeLightningPath(path, color, width, opacity) {
    ctx.strokeStyle = toRgba(color, opacity);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    for (let i = 1; i < path.length; i += 1) {
      ctx.lineTo(path[i].x, path[i].y);
    }
    ctx.stroke();
  }

  function appendLightningPathSegments(
    path,
    segments,
    maxSegments = GL_LIGHTNING_MAX_SEGMENTS,
  ) {
    for (let i = 1; i < path.length && segments.length < maxSegments; i += 1) {
      segments.push({
        x1: path[i - 1].x,
        y1: path[i - 1].y,
        x2: path[i].x,
        y2: path[i].y,
      });
    }
  }

  function collectLightningOverlayData() {
    const data = new Float32Array(GL_LIGHTNING_MAX_SEGMENTS * 4);
    const pendingLightning = state.effects
      .filter((effect) => effect.type === "lightningMark" && !effect.triggered)
      .sort(
        (a, b) =>
          (b.intensity || 1) - (a.intensity || 1) ||
          b.age - a.age,
      )[0];
    const activeLightning = state.effects
      .filter((effect) => effect.type === "lightningMark" && effect.triggered)
      .sort(
        (a, b) =>
          (b.intensity || 1) - (a.intensity || 1) ||
          a.explosionAge - b.explosionAge,
      )[0];
    const pendingTargetPoint = pendingLightning
      ? isoToScreen(pendingLightning.x, pendingLightning.y)
      : { x: 0, y: 0 };
    const pendingChargeGeometry = pendingLightning
      ? buildMageSkyfallChargeGeometry(pendingLightning)
      : null;
    const charge = pendingLightning
      ? getLightningStormChargeRatio(pendingLightning)
      : 0;

    if (!activeLightning) {
      return {
        active: 0,
        alpha: 0,
        afterimage: 0,
        charge,
        intensity: 0,
        center: pendingTargetPoint,
        stormFocus: pendingChargeGeometry?.focusPoint || pendingTargetPoint,
        segmentCount: 0,
        data,
      };
    }

    const point = isoToScreen(activeLightning.x, activeLightning.y);
    const geometry = buildLightningBoltGeometry(point, activeLightning);
    const afterimage = clamp(
      1 -
        activeLightning.explosionAge /
          Math.max(0.0001, activeLightning.afterimageDuration || 0.88),
      0,
      1,
    );
    if (geometry.alpha <= 0.01 && afterimage <= 0.01) {
      return {
        active: 0,
        alpha: 0,
        afterimage: 0,
        charge,
        intensity: 0,
        center: geometry.impactPoint,
        stormFocus: pendingChargeGeometry?.focusPoint || geometry.impactPoint,
        segmentCount: 0,
        data,
      };
    }

    const segments = [];
    const viewportWidth = Math.max(state.viewport.width || canvas.width || 1, 1);
    const viewportHeight = Math.max(state.viewport.height || canvas.height || 1, 1);
    appendLightningPathSegments(geometry.mainPath, segments);
    const screenTargets = [
      { x: 18, y: clamp(geometry.impactPoint.y - 150, 26, viewportHeight * 0.4) },
      { x: viewportWidth * 0.18, y: 20 },
      { x: viewportWidth * 0.34, y: 18 },
      { x: viewportWidth * 0.66, y: 18 },
      { x: viewportWidth * 0.82, y: 22 },
      {
        x: viewportWidth - 18,
        y: clamp(geometry.impactPoint.y - 138, 26, viewportHeight * 0.42),
      },
    ];
    const screenBranches = screenTargets.map((target, index) =>
      buildLightningPath(
        sampleLightningPathPoint(
          geometry.mainPath,
          clamp(0.16 + index * 0.1, 0.14, 0.78),
        ),
        target,
        activeLightning.seed + 3.7 + index * 0.61,
        geometry.intensity,
        activeLightning.explosionAge,
        0.92 + (index % 2) * 0.14,
        3,
      ),
    );
    screenBranches.forEach((branchPath) =>
      appendLightningPathSegments(branchPath, segments),
    );
    const echoBranches = screenBranches.slice(0, 3).map((branchPath, index) =>
      buildLightningPath(
        sampleLightningPathPoint(branchPath, 0.42 + index * 0.08),
        {
          x: clamp(
            sampleLightningPathPoint(branchPath, 0.72).x +
              (index % 2 === 0 ? -1 : 1) * (82 + index * 34),
            18,
            viewportWidth - 18,
          ),
          y: clamp(
            sampleLightningPathPoint(branchPath, 0.72).y - (56 + index * 18),
            18,
            viewportHeight * 0.62,
          ),
        },
        activeLightning.seed + 7.2 + index * 0.73,
        geometry.intensity,
        activeLightning.explosionAge,
        0.54,
        3,
      ),
    );
    echoBranches.forEach((branchPath) =>
      appendLightningPathSegments(branchPath, segments),
    );
    geometry.branchTargets.slice(0, 4).forEach(({ endPoint, branchSeed }, index) => {
      const overlayBranch = buildLightningPath(
        sampleLightningPathPoint(
          geometry.mainPath,
          clamp(0.34 + index * 0.08, 0.3, 0.82),
        ),
        endPoint,
        branchSeed + 0.17,
        geometry.intensity,
        activeLightning.explosionAge,
        1.18,
        4,
      );
      appendLightningPathSegments(overlayBranch, segments);
    });

    const segmentCount = Math.min(segments.length, GL_LIGHTNING_MAX_SEGMENTS);
    for (let index = 0; index < segmentCount; index += 1) {
      const segment = segments[index];
      const base = index * 4;
      data[base] = segment.x1;
      data[base + 1] = segment.y1;
      data[base + 2] = segment.x2;
      data[base + 3] = segment.y2;
    }

    return {
      active: geometry.alpha > 0.01 ? 1 : 0,
      alpha: geometry.alpha,
      afterimage,
      charge,
      intensity: geometry.intensity,
      center: geometry.impactPoint,
      stormFocus: pendingChargeGeometry?.focusPoint || {
        x: geometry.impactPoint.x,
        y: Math.max(28, geometry.impactPoint.y - 210),
      },
      segmentCount,
      data,
    };
  }

  function drawLightningBolt(point, effect) {
    const geometry = buildLightningBoltGeometry(point, effect);
    if (geometry.alpha <= 0) {
      return;
    }

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokeLightningPath(
      geometry.mainPath,
      effect.color,
      16 + geometry.intensity * 3 - geometry.ratio * 5,
      geometry.alpha * 0.24,
    );
    strokeLightningPath(
      geometry.mainPath,
      "#f4fbff",
      7 + geometry.intensity * 1.1 - geometry.ratio * 2.1,
      geometry.alpha,
    );
    geometry.branchTargets.forEach(
      ({ mainBranch, subBranches, endPoint, branchSeed }) => {
        strokeLightningPath(
          mainBranch,
          effect.color,
          7.8 + geometry.intensity * 1.2 - geometry.ratio * 2.2,
          geometry.alpha * 0.22,
        );
        strokeLightningPath(
          mainBranch,
          "#dcecff",
          3.2 + geometry.intensity * 0.38 - geometry.ratio * 0.8,
          geometry.alpha * 0.94,
        );
        subBranches.forEach((branchPath) => {
          strokeLightningPath(
            branchPath,
            effect.color,
            3.6 + geometry.intensity * 0.5 - geometry.ratio,
            geometry.alpha * 0.14,
          );
          strokeLightningPath(
            branchPath,
            "#eff7ff",
            1.45 + geometry.intensity * 0.18 - geometry.ratio * 0.32,
            geometry.alpha * 0.72,
          );
        });

        const endFlash =
          9 +
          geometry.intensity * 2 +
          Math.sin(branchSeed * 9 + effect.explosionAge * 52) * 1.4;
        ctx.fillStyle = toRgba("#f5fbff", geometry.alpha * 0.4);
        ctx.beginPath();
        ctx.arc(endPoint.x, endPoint.y, endFlash, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = toRgba(effect.color, geometry.alpha * 0.48);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(endPoint.x - endFlash * 0.8, endPoint.y - endFlash * 0.18);
        ctx.lineTo(endPoint.x + endFlash * 0.7, endPoint.y + endFlash * 0.12);
        ctx.moveTo(endPoint.x - endFlash * 0.24, endPoint.y - endFlash * 0.9);
        ctx.lineTo(endPoint.x + endFlash * 0.18, endPoint.y + endFlash * 0.88);
        ctx.stroke();
      },
    );
    ctx.restore();
  }

  function drawMageSkyfallCharge(effect) {
    const geometry = buildMageSkyfallChargeGeometry(effect);
    if (geometry.stormRatio <= 0.01) {
      return;
    }

    const pulse = 0.9 + Math.sin(state.time * 12 + effect.seed * 2.1) * 0.1;
    const darkAlpha = 0.04 + geometry.stormRatio * 0.16;
    const skyGlowRadius = 190 + geometry.stormRatio * 84 + geometry.intensity * 26;

    ctx.save();
    ctx.fillStyle = toRgba("#030816", darkAlpha);
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    const stormGlow = ctx.createRadialGradient(
      geometry.focusPoint.x,
      geometry.focusPoint.y,
      12,
      geometry.focusPoint.x,
      geometry.focusPoint.y,
      skyGlowRadius,
    );
    stormGlow.addColorStop(0, toRgba("#eff8ff", 0.08 + geometry.stormRatio * 0.12));
    stormGlow.addColorStop(0.22, toRgba("#78c8ff", 0.1 + geometry.stormRatio * 0.12));
    stormGlow.addColorStop(0.6, toRgba("#16345f", 0.12 + geometry.stormRatio * 0.08));
    stormGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = stormGlow;
    ctx.fillRect(
      geometry.focusPoint.x - skyGlowRadius,
      geometry.focusPoint.y - skyGlowRadius,
      skyGlowRadius * 2,
      skyGlowRadius * 2,
    );

    const targetBoil = ctx.createRadialGradient(
      geometry.targetPoint.x,
      geometry.targetPoint.y - 10,
      6,
      geometry.targetPoint.x,
      geometry.targetPoint.y - 8,
      96 + geometry.stormRatio * 34,
    );
    targetBoil.addColorStop(0, toRgba("#eff7ff", 0.06 + geometry.stormRatio * 0.1));
    targetBoil.addColorStop(0.34, toRgba("#6ec6ff", 0.08 + geometry.stormRatio * 0.08));
    targetBoil.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = targetBoil;
    ctx.fillRect(
      geometry.targetPoint.x - 120,
      geometry.targetPoint.y - 90,
      240,
      180,
    );

    if (state.player && !state.player.dying && state.assetsReady) {
      const animation = getAnimation(state.player);
      if (animation) {
        const drawConfig = getAnimationDrawConfig(state.player, animation);
        const frameIndex = getActorFrameIndex(state.player, animation);
        const ghostImage = imageCache.get(animation.sheet);
        if (ghostImage) {
          [-1, 1].forEach((direction, index) => {
            drawStripAtPoint(
              {
                x:
                  geometry.sourcePoint.x -
                  direction * (8 + geometry.stormRatio * 10),
                y:
                  geometry.sourcePoint.y -
                  4 -
                  index * 3 -
                  geometry.stormRatio * 4,
              },
              animation,
              frameIndex,
              drawConfig,
              ghostImage,
              "brightness(1.28) saturate(1.15)",
              0.08 + geometry.stormRatio * 0.08,
              1,
            );
          });
        }
      }
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    strokeLightningPath(
      geometry.sourceBridge,
      effect.color,
      4.2 + geometry.stormRatio * 1.6,
      0.08 + geometry.stormRatio * 0.12,
    );
    strokeLightningPath(
      geometry.sourceBridge,
      "#f4fbff",
      1.9 + geometry.stormRatio * 0.8,
      0.18 + geometry.stormRatio * 0.18,
    );
    geometry.skyPaths.forEach((path, index) => {
      const alpha = 0.08 + geometry.stormRatio * 0.08 + (index % 2) * 0.015;
      strokeLightningPath(
        path,
        effect.color,
        4 + geometry.stormRatio * 1.8,
        alpha,
      );
      strokeLightningPath(
        path,
        "#f3fbff",
        1.7 + geometry.stormRatio * 0.7,
        alpha * 1.8,
      );
    });
    geometry.focusBranches.forEach((path, index) => {
      const alpha = 0.09 + geometry.stormRatio * 0.1 + (index % 2) * 0.01;
      strokeLightningPath(
        path,
        effect.color,
        3.2 + geometry.stormRatio * 1.2,
        alpha,
      );
      strokeLightningPath(
        path,
        "#edf8ff",
        1.3 + geometry.stormRatio * 0.5,
        alpha * 1.65,
      );
    });
    strokeLightningPath(
      geometry.descentPath,
      effect.color,
      5.4 + geometry.stormRatio * 1.8,
      0.1 + geometry.stormRatio * 0.12,
    );
    strokeLightningPath(
      geometry.descentPath,
      "#f4fbff",
      2.2 + geometry.stormRatio * 0.7,
      0.18 + geometry.stormRatio * 0.16,
    );

    ctx.fillStyle = toRgba("#f4fbff", 0.14 + geometry.stormRatio * 0.18);
    ctx.beginPath();
    ctx.arc(
      geometry.focusPoint.x,
      geometry.focusPoint.y,
      12 + geometry.stormRatio * 8 + pulse * 4,
      0,
      TAU,
    );
    ctx.fill();

    ctx.strokeStyle = toRgba(effect.color, 0.26 + geometry.stormRatio * 0.18);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(
      geometry.targetPoint.x,
      geometry.targetPoint.y,
      effect.radius * (24 + geometry.stormRatio * 16) * pulse,
      effect.radius * (11 + geometry.stormRatio * 8) * pulse,
      0,
      0,
      TAU,
    );
    ctx.stroke();
    ctx.restore();
  }

  function drawMageSkyfallAfterimage(effect) {
    const lingerRatio = clamp(
      effect.explosionAge / Math.max(0.0001, effect.afterimageDuration || 0.88),
      0,
      1,
    );
    const lingerAlpha = (1 - lingerRatio) * 0.16;
    if (lingerAlpha <= 0.01) {
      return;
    }

    const point = isoToScreen(effect.x, effect.y);
    const ghostEffect = {
      ...effect,
      explosionAge: Math.min(effect.explosionAge * 0.34, 0.12),
    };
    const geometry = buildLightningBoltGeometry(point, ghostEffect);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(-5 * (1 - lingerRatio), 3 * (1 - lingerRatio));
    strokeLightningPath(
      geometry.mainPath,
      "#74aefe",
      4.4 + (1 - lingerRatio) * 2.1,
      lingerAlpha,
    );
    geometry.branchTargets.forEach(({ mainBranch }) => {
      strokeLightningPath(
        mainBranch,
        "#8cc4ff",
        2.2 + (1 - lingerRatio) * 1.2,
        lingerAlpha * 0.8,
      );
    });
    ctx.restore();
  }

  function drawGroundEffects() {
    if (state.player?.transformActive) {
      const player = state.player;
      const point = isoToScreen(player.x, player.y);
      const color = getClassDef(player.defKey).render.effectColor;
      const pulse = 0.94 + Math.sin(state.time * 8.2) * 0.08;

      ctx.strokeStyle = toRgba("#f5f8ff", 0.16);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(
        point.x,
        point.y + 1,
        18 * pulse,
        8 * pulse,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      ctx.strokeStyle = toRgba(color, 0.22);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(
        point.x,
        point.y + 1,
        28 * pulse,
        12 * pulse,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    const pendingMageSkyfall =
      state.player?.defKey === "mage"
        ? state.effects.find(
            (effect) => effect.type === "lightningMark" && !effect.triggered,
          ) || null
        : null;

    if (
      state.player?.defKey === "mage" &&
      (state.player.specialCharging || pendingMageSkyfall)
    ) {
      const player = state.player;
      const point = isoToScreen(player.x, player.y);
      const pendingRatio = pendingMageSkyfall
        ? clamp(pendingMageSkyfall.age / pendingMageSkyfall.delay, 0, 1)
        : 0;
      const stormRatio = pendingMageSkyfall
        ? getLightningStormChargeRatio(pendingMageSkyfall)
        : 0;
      const chargeRatio = Math.max(
        clamp(player.specialChargeTime / player.specialChargeMax, 0, 1),
        pendingRatio,
      );
      const mageColor = getClassDef("mage").render.effectColor;
      const pulse = 0.92 + Math.sin(state.time * (10 + stormRatio * 3)) * 0.06;

      ctx.strokeStyle = toRgba(
        "#f3fbff",
        0.12 + chargeRatio * 0.12 + stormRatio * 0.08,
      );
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(
        point.x,
        point.y + 2,
        (18 + chargeRatio * 22 + stormRatio * 10) * pulse,
        (8 + chargeRatio * 10 + stormRatio * 6) * pulse,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      ctx.strokeStyle = toRgba(
        mageColor,
        0.18 + chargeRatio * 0.18 + stormRatio * 0.12,
      );
      ctx.lineWidth = 2 + chargeRatio * 1.2 + stormRatio * 0.8;
      ctx.beginPath();
      ctx.ellipse(
        point.x,
        point.y + 2,
        28 + chargeRatio * 30 + stormRatio * 16,
        12 + chargeRatio * 14 + stormRatio * 8,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      if (pendingMageSkyfall) {
        const skyCharge = buildMageSkyfallChargeGeometry(pendingMageSkyfall);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        strokeLightningPath(
          skyCharge.sourceBridge,
          "#9cd4ff",
          3.4 + stormRatio * 1.4,
          0.08 + stormRatio * 0.14,
        );
        ctx.restore();
      }

      for (let i = 0; i < 6; i += 1) {
        const crackleX =
          point.x +
          Math.sin(state.time * (8 + i) + i * 1.7) *
            (16 + chargeRatio * 18 + stormRatio * 12);
        const crackleY =
          point.y -
          2 +
          Math.cos(state.time * (6 + i) + i) * (5 + chargeRatio * 6 + stormRatio * 5);
        ctx.strokeStyle = toRgba(
          i % 2 === 0 ? "#f6fbff" : mageColor,
          0.18 + chargeRatio * 0.16 + stormRatio * 0.1,
        );
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(crackleX - 5, crackleY - 5);
        ctx.lineTo(crackleX + 2, crackleY - 2);
        ctx.lineTo(crackleX - 3, crackleY + 4);
        ctx.lineTo(crackleX + 4, crackleY + 8);
        ctx.stroke();
      }

      const glow = ctx.createRadialGradient(
        point.x,
        point.y - 6,
        4,
        point.x,
        point.y - 4,
        64 + stormRatio * 28,
      );
      glow.addColorStop(
        0,
        toRgba("#f7fbff", 0.08 + chargeRatio * 0.08 + stormRatio * 0.08),
      );
      glow.addColorStop(
        0.35,
        toRgba(mageColor, 0.08 + chargeRatio * 0.08 + stormRatio * 0.08),
      );
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(
        point.x - (76 + stormRatio * 18),
        point.y - (52 + stormRatio * 20),
        152 + stormRatio * 36,
        92 + stormRatio * 40,
      );
    }

    for (const effect of state.effects) {
      if (effect.type === "banner") {
        continue;
      }

      const point = isoToScreen(effect.x, effect.y);

      if (effect.type === "sweep") {
        const dir = worldDirToScreenDir(effect.facing);
        const angle = Math.atan2(dir.y, dir.x);
        const alpha = 1 - effect.age / effect.duration;
        ctx.save();
        ctx.translate(point.x, point.y - 10);
        ctx.rotate(angle);
        ctx.strokeStyle = toRgba(effect.color, alpha);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(0, 0, 34 + effect.age * 48, -0.6, 0.65);
        ctx.stroke();
        ctx.restore();
      }

      if (effect.type === "ring") {
        const ratio = effect.age / effect.duration;
        ctx.strokeStyle = toRgba(effect.color, 1 - ratio);
        ctx.lineWidth = 8 - ratio * 4;
        ctx.beginPath();
        ctx.ellipse(
          point.x,
          point.y,
          20 + ratio * 118,
          10 + ratio * 60,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }

      if (effect.type === "burst") {
        const ratio = effect.age / effect.duration;
        ctx.fillStyle = toRgba(effect.color, 1 - ratio);
        ctx.beginPath();
        ctx.ellipse(
          point.x,
          point.y,
          20 + effect.radius * 10 + ratio * 18,
          10 + effect.radius * 5 + ratio * 10,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      if (effect.type === "muzzle") {
        const ratio = effect.age / effect.duration;
        ctx.fillStyle = toRgba(effect.color, 1 - ratio);
        ctx.beginPath();
        ctx.arc(point.x, point.y - 18, 8 + ratio * 8, 0, Math.PI * 2);
        ctx.fill();
      }

      if (effect.type === "castCircle") {
        const ratio = effect.age / effect.duration;
        ctx.strokeStyle = toRgba(effect.color, 1 - ratio * 0.6);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(
          point.x,
          point.y + 2,
          12 + ratio * 22,
          6 + ratio * 11,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }

      if (effect.type === "shockCast") {
        const ratio = effect.age / effect.duration;
        ctx.strokeStyle = toRgba("#f3fbff", 0.9 - ratio * 0.9);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(point.x - 10, point.y - 18);
        ctx.lineTo(point.x - 4, point.y - 24);
        ctx.lineTo(point.x + 1, point.y - 16);
        ctx.lineTo(point.x + 8, point.y - 22);
        ctx.stroke();
      }

      if (effect.type === "volleyMark" || effect.type === "lightningMark") {
        if (!effect.triggered) {
          const pulse = 0.76 + Math.sin(effect.age * 10) * 0.08;
          ctx.strokeStyle = toRgba(
            effect.color,
            effect.type === "lightningMark" ? 0.7 : 0.46,
          );
          ctx.lineWidth = effect.type === "lightningMark" ? 2.8 : 2;
          ctx.beginPath();
          ctx.ellipse(
            point.x,
            point.y,
            effect.radius * 30 * pulse,
            effect.radius * 15 * pulse,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();

          if (effect.type === "volleyMark") {
            ctx.strokeStyle = toRgba(effect.color, 0.52);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(point.x - 6, point.y - 42);
            ctx.lineTo(point.x - 2, point.y - 18);
            ctx.moveTo(point.x + 6, point.y - 36);
            ctx.lineTo(point.x + 2, point.y - 14);
            ctx.stroke();
          } else {
            ctx.strokeStyle = toRgba("#f4fbff", 0.72);
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(point.x, point.y - 48);
            ctx.lineTo(point.x - 5, point.y - 34);
            ctx.lineTo(point.x + 4, point.y - 24);
            ctx.lineTo(point.x - 3, point.y - 10);
            ctx.stroke();

            ctx.strokeStyle = toRgba(effect.color, 0.42);
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(
              point.x,
              point.y,
              effect.radius * 18 * pulse,
              effect.radius * 9 * pulse,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
        } else {
          const ratio = clamp(effect.explosionAge / 0.42, 0, 1);
          ctx.fillStyle =
            effect.type === "lightningMark"
              ? toRgba("#f3fbff", 0.92 - ratio * 0.92)
              : toRgba(effect.color, 1 - ratio);
          ctx.beginPath();
          ctx.ellipse(
            point.x,
            point.y,
            effect.type === "lightningMark" ? 16 + ratio * 26 : 22 + ratio * 42,
            effect.type === "lightningMark" ? 8 + ratio * 14 : 11 + ratio * 22,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();

          if (effect.type === "lightningMark") {
            ctx.strokeStyle = toRgba(effect.color, 0.88 - ratio * 0.88);
            ctx.lineWidth = 4 - ratio * 2.2;
            ctx.beginPath();
            ctx.ellipse(
              point.x,
              point.y,
              18 + ratio * 34,
              9 + ratio * 17,
              0,
              0,
              Math.PI * 2,
            );
            ctx.stroke();
          }
        }
      }

      if (effect.type === "hitFlash") {
        const ratio = effect.age / effect.duration;
        ctx.strokeStyle = toRgba(effect.color, 1 - ratio);
        ctx.lineWidth = 5 - ratio * 3;
        ctx.beginPath();
        ctx.ellipse(
          point.x,
          point.y - 18,
          20 + ratio * 22,
          12 + ratio * 12,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }
  }

  function drawOverlayEffects() {
    for (const effect of state.effects) {
      if (effect.type === "actorCallout") {
        const trackedActor =
          effect.actor && !effect.actor.remove ? effect.actor : null;
        const worldX = trackedActor ? trackedActor.x : effect.x;
        const worldY = trackedActor ? trackedActor.y : effect.y;
        const point = isoToScreen(worldX, worldY);
        const ratio = clamp(effect.age / effect.duration, 0, 1);
        const alpha = 1 - easeInCubic(ratio);
        if (alpha <= 0.01) {
          continue;
        }

        const driftY = effect.rise * easeOutCubic(ratio);
        const screenX = point.x + effect.screenOffsetX;
        let screenY = point.y + effect.screenOffsetY - driftY;
        if (typeof effect.maxScreenYRatio === "number") {
          screenY = Math.min(
            screenY,
            state.viewport.height * effect.maxScreenYRatio,
          );
        }
        const pulse = 0.92 + Math.sin(effect.age * 8.4) * 0.04;
        const fontSize = effect.fontSize * pulse;

        ctx.save();
        ctx.font = `700 ${fontSize}px "Cinzel", serif`;
        const metrics = ctx.measureText(effect.text);
        const width = metrics.width + effect.paddingX * 2;
        const height = fontSize + effect.paddingY * 2;
        const x = screenX - width / 2;
        const y = screenY - height / 2;

        ctx.fillStyle = toRgba(effect.bgColor, 0.96 * alpha);
        ctx.strokeStyle = toRgba(effect.outlineColor, 0.9 * alpha);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(x, y, width, height, 12);
        ctx.fill();
        ctx.stroke();

        ctx.shadowColor = toRgba(effect.glowColor, 0.7 * alpha);
        ctx.shadowBlur = 18;
        ctx.fillStyle = toRgba(effect.textColor, alpha);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(effect.text, screenX, screenY + 1);
        ctx.restore();
        continue;
      }

      if (effect.type !== "lightningMark") {
        continue;
      }

      if (!effect.triggered) {
        drawMageSkyfallCharge(effect);
        continue;
      }

      const point = isoToScreen(effect.x, effect.y);
      drawMageSkyfallAfterimage(effect);
      drawLightningBolt(point, effect);
    }
  }

  function traceCutInPanelPath(x, y, width, height, corner = "left") {
    const direction = corner === "right" ? -1 : 1;
    const edgeX = corner === "right" ? x + width : x;
    const px = (ratio) => edgeX + ratio * width * direction;

    ctx.beginPath();
    ctx.moveTo(px(-0.08), y + height);
    ctx.lineTo(px(-0.08), y + height * 0.34);
    ctx.lineTo(px(0.18), y - height * 0.02);
    ctx.lineTo(px(0.86), y + height * 0.02);
    ctx.lineTo(px(1.02), y + height * 0.78);
    ctx.lineTo(px(0.52), y + height * 1.02);
    ctx.closePath();
  }

  function traceCutInLabelPath(x, y, width, height, corner = "left") {
    const direction = corner === "right" ? -1 : 1;
    const edgeX = corner === "right" ? x + width : x;
    const px = (ratio) => edgeX + ratio * width * direction;

    ctx.beginPath();
    ctx.moveTo(px(0), y);
    ctx.lineTo(px(0.92), y);
    ctx.lineTo(px(1), y + height);
    ctx.lineTo(px(0.08), y + height);
    ctx.closePath();
  }

  function drawSpecialCutIns() {
    const cutIns = state.effects.filter(
      (effect) => effect.type === "specialCutIn",
    );
    if (!cutIns.length) {
      return;
    }

    cutIns.forEach((effect) => {
      const ratio = clamp(effect.age / effect.duration, 0, 1);
      const intro = 0.24;
      const outro = 0.22;
      const introPresence = easeOutCubic(ratio / intro);
      const outroPresence = 1 - easeInCubic((ratio - (1 - outro)) / outro);
      const presence = clamp(Math.min(introPresence, outroPresence), 0, 1);
      if (presence <= 0.01) {
        return;
      }

      const shortSide = Math.min(state.viewport.width, state.viewport.height);
      const panelHeight = clamp(
        shortSide * effect.panelHeightRatio,
        effect.panelHeightMin,
        effect.panelHeightMax,
      );
      const panelWidth = Math.min(
        state.viewport.width * effect.panelWidthRatio,
        clamp(
          panelHeight * effect.panelAspect,
          effect.panelWidthMin,
          effect.panelWidthMax,
        ),
      );
      const direction = effect.corner === "right" ? 1 : -1;
      const hiddenOffset = panelWidth * 0.76 * direction;
      const exitOffset = panelWidth * 0.18 * direction;
      const baseX =
        effect.corner === "right"
          ? state.viewport.width - panelWidth * 0.9
          : -panelWidth * 0.1;
      const x =
        baseX +
        lerp(hiddenOffset, 0, introPresence) +
        exitOffset * (1 - outroPresence);
      const y =
        state.viewport.height -
        panelHeight -
        clamp(state.viewport.height * 0.055, 18, 40);
      const image = effect.portrait ? imageCache.get(effect.portrait) : null;

      ctx.save();
      if (effect.sceneTintAlpha > 0) {
        ctx.fillStyle = toRgba(
          effect.sceneTintColor,
          effect.sceneTintAlpha * presence,
        );
        ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
      }

      if (effect.sceneToneAlpha > 0) {
        const sceneTone = ctx.createRadialGradient(
          effect.corner === "left"
            ? state.viewport.width * 0.24
            : state.viewport.width * 0.76,
          state.viewport.height * 0.44,
          18,
          effect.corner === "left"
            ? state.viewport.width * 0.22
            : state.viewport.width * 0.78,
          state.viewport.height * 0.46,
          state.viewport.width * 0.72,
        );
        sceneTone.addColorStop(
          0,
          toRgba(effect.sceneToneColor, effect.sceneToneAlpha * presence),
        );
        sceneTone.addColorStop(
          0.5,
          toRgba(
            effect.sceneToneColor,
            effect.sceneToneAlpha * 0.42 * presence,
          ),
        );
        sceneTone.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sceneTone;
        ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
      }

      const wash = ctx.createLinearGradient(
        effect.corner === "left" ? 0 : state.viewport.width,
        state.viewport.height,
        effect.corner === "left"
          ? state.viewport.width * 0.7
          : state.viewport.width * 0.3,
        state.viewport.height * 0.18,
      );
      wash.addColorStop(0, toRgba(effect.accentColor, 0.18 * presence));
      wash.addColorStop(0.3, toRgba(effect.highlightColor, 0.1 * presence));
      wash.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i += 1) {
        const lineY = y + panelHeight * (0.12 + i * 0.2);
        const startX =
          effect.corner === "left"
            ? x + panelWidth * (0.06 + i * 0.06)
            : x + panelWidth * (0.94 - i * 0.06);
        const endX =
          startX + panelWidth * 0.62 * (effect.corner === "left" ? 1 : -1);
        ctx.strokeStyle =
          i === 1
            ? toRgba("#f4fbff", 0.46 * presence)
            : toRgba(effect.accentColor, 0.24 * presence);
        ctx.lineWidth = i === 1 ? 8 : 5;
        ctx.beginPath();
        ctx.moveTo(startX, lineY - 14);
        ctx.lineTo(endX, lineY - 72);
        ctx.stroke();
      }
      ctx.restore();

      const panelGradient = ctx.createLinearGradient(
        effect.corner === "left" ? x : x + panelWidth,
        y,
        effect.corner === "left" ? x + panelWidth : x,
        y + panelHeight,
      );
      const glow = ctx.createRadialGradient(
        effect.corner === "left" ? x + panelWidth * 0.2 : x + panelWidth * 0.8,
        y + panelHeight * 0.24,
        12,
        effect.corner === "left"
          ? x + panelWidth * 0.28
          : x + panelWidth * 0.72,
        y + panelHeight * 0.34,
        panelWidth * 0.86,
      );
      glow.addColorStop(0, toRgba(effect.highlightColor, effect.glowAlpha * presence));
      glow.addColorStop(0.28, toRgba(effect.accentColor, effect.glowAlpha * 0.48 * presence));
      glow.addColorStop(1, "rgba(255,255,255,0)");

      if (image) {
        const sx = effect.sourceCrop.x * image.width;
        const sy = effect.sourceCrop.y * image.height;
        const sw = effect.sourceCrop.width * image.width;
        const sh = effect.sourceCrop.height * image.height;
        const portraitHeight = effect.portraitScreenHeightRatio
          ? clamp(
              state.viewport.height * effect.portraitScreenHeightRatio,
              effect.portraitScreenHeightMin,
              effect.portraitScreenHeightMax,
            )
          : panelHeight * effect.portraitScale;
        const portraitWidth = portraitHeight * (sw / sh);
        const portraitX = effect.portraitScreenHeightRatio
          ? effect.corner === "left"
            ? state.viewport.width * effect.portraitScreenInsetX
            : state.viewport.width -
              portraitWidth -
              state.viewport.width * effect.portraitScreenInsetX
          : effect.corner === "left"
            ? x - panelWidth * 0.02 + panelWidth * effect.portraitOffsetX
            : x +
              panelWidth -
              portraitWidth +
              panelWidth * 0.02 -
              panelWidth * effect.portraitOffsetX;
        const portraitY = effect.portraitScreenHeightRatio
          ? state.viewport.height -
            portraitHeight -
            state.viewport.height * effect.portraitScreenInsetY
          : y + panelHeight * effect.portraitOffsetY;

        ctx.save();
        if (effect.portraitClip) {
          traceCutInPanelPath(x, y, panelWidth, panelHeight, effect.corner);
          ctx.clip();
        }
        ctx.filter = "saturate(1.05) contrast(1.06) brightness(1.04)";
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(
          image,
          sx,
          sy,
          sw,
          sh,
          portraitX,
          portraitY,
          portraitWidth,
          portraitHeight,
        );
        ctx.restore();
      }

      if (effect.panelVisible) {
        ctx.save();
        traceCutInPanelPath(x, y, panelWidth, panelHeight, effect.corner);
        ctx.clip();

        panelGradient.addColorStop(0, toRgba(effect.panelColor, effect.panelAlpha));
        panelGradient.addColorStop(0.52, toRgba(effect.panelColor, effect.panelAlpha * 0.92));
        panelGradient.addColorStop(1, toRgba(effect.accentColor, effect.panelAccentAlpha));
        ctx.fillStyle = panelGradient;
        ctx.fillRect(
          x - panelWidth * 0.2,
          y - panelHeight * 0.16,
          panelWidth * 1.4,
          panelHeight * 1.4,
        );

        ctx.fillStyle = glow;
        ctx.fillRect(
          x - panelWidth * 0.2,
          y - panelHeight * 0.42,
          panelWidth * 1.4,
          panelHeight * 1.8,
        );

        const fade = ctx.createLinearGradient(0, y - 24, 0, y + panelHeight + 18);
        fade.addColorStop(0, "rgba(0,0,0,0)");
        fade.addColorStop(1, "rgba(3, 9, 18, 0.38)");
        ctx.fillStyle = fade;
        ctx.fillRect(
          x - panelWidth * 0.14,
          y - 24,
          panelWidth * 1.24,
          panelHeight + 42,
        );
        ctx.restore();

        ctx.save();
        traceCutInPanelPath(x, y, panelWidth, panelHeight, effect.corner);
        ctx.strokeStyle = toRgba(effect.highlightColor, effect.strokeAlpha * presence);
        ctx.lineWidth = effect.strokeWidth;
        ctx.stroke();
        ctx.restore();
      }

      const labelWidth = Math.min(panelWidth * 0.62, 286);
      const labelHeight = clamp(panelHeight * 0.24, 40, 56);
      const labelX =
        effect.corner === "left" ? x + 18 : x + panelWidth - labelWidth - 18;
      const labelY = y + panelHeight - labelHeight - 14;

      ctx.save();
      traceCutInLabelPath(
        labelX,
        labelY,
        labelWidth,
        labelHeight,
        effect.corner,
      );
      ctx.fillStyle = toRgba("#07111d", 0.84 * presence);
      ctx.fill();
      ctx.strokeStyle = toRgba(effect.highlightColor, 0.45 * presence);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const textX =
        effect.corner === "left" ? labelX + 18 : labelX + labelWidth - 18;
      ctx.textAlign = effect.corner === "left" ? "left" : "right";
      ctx.fillStyle = toRgba(effect.highlightColor, 0.88 * presence);
      ctx.font = '700 11px "Manrope", sans-serif';
      ctx.fillText(effect.subtitle.toUpperCase(), textX, labelY + 15);
      ctx.fillStyle = toRgba("#f7fbff", 0.98 * presence);
      ctx.font = '700 22px "Cinzel", serif';
      ctx.fillText(effect.title, textX, labelY + labelHeight - 12);
      ctx.restore();
    });
  }

  function getDialogueSceneFocusActors(effect) {
    const actors = [];
    if (state.player && !state.player.remove && !state.player.dying) {
      actors.push({
        actor: state.player,
        role: "player",
      });
    }
    (effect.sceneActors || []).forEach((sceneActor) => {
      if (sceneActor && !sceneActor.remove) {
        actors.push({
          actor: sceneActor,
          role: sceneActor.sceneRole || "scene",
        });
      }
    });
    return actors;
  }

  function getDialogueSceneActorDrawState(actor, role) {
    const reeanaAnimations = getEnemyDef("reeanaZu").animations;

    if (role === "summonReeana") {
      if (actor.sceneMode === "summonCall") {
        const animation =
          reeanaAnimations.stageOneCharge || reeanaAnimations.charge;
        const progress = clamp(actor.sceneModeAge / 0.72, 0, 1);
        return {
          animation,
          frameIndex: Math.min(
            animation.frameCount - 1,
            Math.floor(easeOutCubic(progress) * (animation.frameCount - 1)),
          ),
          filter:
            "brightness(1.2) saturate(1.26) drop-shadow(0 0 24px rgba(196,138,255,0.62)) drop-shadow(0 18px 34px rgba(0,0,0,0.4))",
        };
      }

      const animation = reeanaAnimations.stageOneIdle || reeanaAnimations.idle;
      return {
        animation,
        frameIndex: getActorFrameIndex(actor, animation),
        filter:
          "brightness(1.14) saturate(1.22) drop-shadow(0 0 22px rgba(212,152,255,0.46)) drop-shadow(0 18px 34px rgba(0,0,0,0.38))",
      };
    }

    if (role !== "defeatedReeana") {
      return null;
    }

    if (actor.sceneMode === "rise") {
      const animation = CUTSCENE_ANIMATIONS.reeanaTransformRise;
      const progress = clamp(actor.sceneModeAge, 0, 1);
      let frameIndex = Math.min(
        animation.frameCount - 1,
        Math.floor(easeOutCubic(progress) * (animation.frameCount - 1)),
      );
      if (progress > 0.72) {
        const lateProgress = (progress - 0.72) / 0.28;
        const flickerFrames = [12, 13, 14, 15, 16];
        const settledFrame =
          flickerFrames[
            Math.min(
              flickerFrames.length - 1,
              Math.floor(lateProgress * flickerFrames.length),
            )
          ];
        const altFrame = lateProgress > 0.62 ? 16 : Math.max(12, settledFrame - 1);
        frameIndex =
          Math.floor(state.time * lerp(6, 14, lateProgress)) % 2 === 0
            ? settledFrame
            : altFrame;
      }
      return {
        animation,
        frameIndex,
        filter:
          "brightness(1.2) saturate(1.22) drop-shadow(0 0 26px rgba(255,226,248,0.52)) drop-shadow(0 18px 34px rgba(0,0,0,0.4))",
      };
    }

    if (actor.sceneMode === "charge") {
      const animation = reeanaAnimations.charge;
      const frameIndex = Math.min(
        animation.frameCount - 1,
        Math.floor(easeOutCubic(clamp(actor.sceneModeAge, 0, 1)) * (animation.frameCount - 1)),
      );
      return {
        animation,
        frameIndex,
        filter:
          "brightness(1.12) saturate(1.14) drop-shadow(0 0 20px rgba(255,218,188,0.36)) drop-shadow(0 18px 34px rgba(0,0,0,0.38))",
      };
    }

    if (actor.sceneMode === "special") {
      const animation = reeanaAnimations.special;
      const frameIndex = Math.min(
        animation.frameCount - 1,
        Math.floor(easeInCubic(clamp(actor.sceneModeAge, 0, 1)) * (animation.frameCount - 1)),
      );
      return {
        animation,
        frameIndex,
        filter:
          "brightness(1.18) saturate(1.2) drop-shadow(0 0 28px rgba(255,236,212,0.52)) drop-shadow(0 18px 34px rgba(0,0,0,0.38))",
      };
    }

    if (actor.sceneMode === "transformFlicker") {
      const flickerProgress = clamp(actor.sceneModeAge, 0, 1);
      const specialAnimation = reeanaAnimations.special;
      const transformedAnimation = CUTSCENE_ANIMATIONS.reeanaTrueformLoop;
      const flickerRate = lerp(6, 22, flickerProgress);
      const transformedVisible =
        flickerProgress > 0.82 ||
        Math.floor(actor.sceneLoopTime * flickerRate) % 2 === 1;

      if (transformedVisible) {
        return {
          animation: transformedAnimation,
          frameIndex:
            Math.floor(actor.sceneLoopTime * transformedAnimation.fps) %
            transformedAnimation.frameCount,
          filter:
            "brightness(1.28) saturate(1.32) drop-shadow(0 0 30px rgba(255,214,250,0.72)) drop-shadow(0 18px 34px rgba(0,0,0,0.4))",
        };
      }

      return {
        animation: specialAnimation,
        frameIndex: Math.max(
          0,
          specialAnimation.frameCount - 1 - (Math.floor(actor.sceneLoopTime * 14) % 2),
        ),
        filter:
          "brightness(1.24) saturate(1.28) drop-shadow(0 0 28px rgba(255,236,212,0.62)) drop-shadow(0 18px 34px rgba(0,0,0,0.4))",
      };
    }

    if (actor.sceneMode === "transformLoop") {
      const animation = CUTSCENE_ANIMATIONS.reeanaTrueformLoop;
      const frameIndex =
        Math.floor(actor.sceneLoopTime * animation.fps) % animation.frameCount;
      return {
        animation,
        frameIndex,
        filter:
          "brightness(1.18) saturate(1.2) drop-shadow(0 0 24px rgba(244,215,255,0.42)) drop-shadow(0 18px 34px rgba(0,0,0,0.38))",
      };
    }

    const animation =
      actor.animState === "stageOneFell" && reeanaAnimations.stageOneFell
        ? reeanaAnimations.stageOneFell
        : reeanaAnimations.death;
    return {
      animation,
      frameIndex: animation.frameCount - 1,
      filter:
        "brightness(1.08) saturate(1.06) drop-shadow(0 0 18px rgba(255,226,210,0.34)) drop-shadow(0 18px 34px rgba(0,0,0,0.36))",
    };
  }

  function buildDialogueSceneFocusEntries(effect) {
    const focusActors = getDialogueSceneFocusActors(effect);
    if (!focusActors.length) {
      return [];
    }

    const centerX = state.viewport.width * 0.5;
    const stageBaseY = clamp(state.viewport.height * 0.62, 312, 486);
    const playerStageX = centerX - clamp(state.viewport.width * 0.05, 44, 82);
    const bossStageX = centerX + clamp(state.viewport.width * 0.075, 72, 126);
    const sceneScale = clamp(state.viewport.height / 860, 1.08, 1.24);

    return focusActors
      .map(({ actor, role }) => {
        const introWalkRatio =
          role === "introReeana"
            ? clamp(
                actor.sceneModeAge /
                  Math.max(
                    0.01,
                    actor.sceneWalkDuration || REEANA_BASE_INTRO_WALK_IN_DURATION,
                  ),
                0,
                1,
              )
            : 1;
        const introWalkEase =
          role === "introReeana"
            ? introWalkRatio * introWalkRatio * (3 - 2 * introWalkRatio)
            : 1;
        const basePoint =
          role === "player"
            ? {
                x: focusActors.length > 1 ? playerStageX : centerX,
                y: stageBaseY,
              }
            : role === "introReeana"
              ? {
                  x:
                    bossStageX +
                    lerp(
                      clamp(state.viewport.width * 0.26, 180, 320),
                      0,
                      introWalkEase,
                    ),
                  y: stageBaseY + 10,
                }
              : role === "defeatedReeana" ||
                  role === "summonReeana"
                ? {
                    x: bossStageX,
                    y: stageBaseY + 10,
                  }
                : {
                    x: centerX,
                    y: stageBaseY,
                  };
        const point =
          role === "player"
            ? {
                x: basePoint.x,
                y: basePoint.y + Math.sin(effect.age * 1.8) * 1.2,
              }
            : role === "introReeana"
              ? {
                  x: basePoint.x,
                  y:
                    basePoint.y +
                    Math.sin(actor.sceneLoopTime * 7.2) *
                      lerp(0.2, 1.4, 1 - introWalkRatio),
                }
              : basePoint;
        const projectionScale =
          role === "player" ? sceneScale : Math.min(1.28, sceneScale * 1.04);
        const drawState = getDialogueSceneActorDrawState(actor, role);
        return {
          actor,
          role,
          point,
          projectionScale,
          drawState,
        };
      })
      .sort(
        (a, b) =>
          getDrawSortValue(a.actor.x, a.actor.y) -
          getDrawSortValue(b.actor.x, b.actor.y),
      );
  }

  function getReeanaTransformationBurstState(effect, reeanaEntry = null) {
    if (!effect) {
      return null;
    }

    const resolvedEntry =
      reeanaEntry ||
      buildDialogueSceneFocusEntries(effect).find(
        (entry) => entry.role === "defeatedReeana",
      ) ||
      null;
    if (!resolvedEntry) {
      return null;
    }

    const transition = effect.transition;
    const transitionActive = transition?.speakerKey === "reeana";
    const transformedHold =
      resolvedEntry.actor.sceneTransformed && !transitionActive;
    if (!transitionActive && !transformedHold) {
      return null;
    }

    const animation =
      resolvedEntry.drawState?.animation || getAnimation(resolvedEntry.actor);
    if (!animation) {
      return null;
    }

    const projectionScale = resolvedEntry.projectionScale;
    const drawScale = animation.scale * projectionScale;
    const footY =
      resolvedEntry.point.y +
      (isRailStage() ? 12 * projectionScale : TILE_H * 0.64);
    const drawY = footY - animation.anchor.y * drawScale;
    const originX = resolvedEntry.point.x;
    const originY =
      drawY +
      animation.frameHeight *
        drawScale *
        (
          resolvedEntry.actor.sceneMode === "transformLoop" ||
          resolvedEntry.actor.sceneMode === "transformFlicker"
            ? 0.34
            : 0.3
        );
    const transitionRatio = transitionActive
      ? clamp(transition.age / Math.max(0.01, transition.duration), 0, 1)
      : 0;
    const heatBuild = transitionActive
      ? smoothStepRange(
          REEANA_TRANSFORM_HEAT_TIMING.chargeStart,
          REEANA_TRANSFORM_HEAT_TIMING.snap,
          transitionRatio,
        )
      : 0;
    const snapSurge = transitionActive
      ? easedPulse(transitionRatio, REEANA_TRANSFORM_HEAT_TIMING.snap, 0.16)
      : 0;
    const explosionSurge = transitionActive
      ? easedPulse(transitionRatio, REEANA_TRANSFORM_HEAT_TIMING.explosion, 0.14)
      : 0;
    const transitionHeatSurge = transitionActive
      ? clamp(snapSurge * 0.5 + explosionSurge * 0.95, 0, 1.25)
      : 0;
    const transitionCooldown = transitionActive
      ? smoothStepRange(REEANA_TRANSFORM_HEAT_TIMING.settle, 1, transitionRatio)
      : 0;
    const transitionIntensity = transitionActive
      ? clamp(
          (0.12 + heatBuild * 0.62 + transitionHeatSurge * 0.5) *
            lerp(1, 0.72, transitionCooldown),
          0,
          1.24,
        )
      : 0;
    const transitionDuration = transition?.duration || 5.82;
    const postTransformAge = transformedHold
      ? Math.max(
          0,
          (resolvedEntry.actor.sceneLoopTime || 0) - transitionDuration * 0.02,
        )
      : 0;
    const residualHeat = transformedHold
      ? Math.exp(-postTransformAge * 1.12)
      : 0;
    const sustainIntensity = transformedHold
      ? clamp(
          0.28 +
            residualHeat * 0.42 +
            (Math.sin(effect.age * 5.8) + 1) * 0.035,
          0,
          0.76,
        )
      : 0;
    const intensity = Math.max(transitionIntensity, sustainIntensity);
    if (intensity <= 0.01) {
      return null;
    }

    const whitePulse = transitionActive
      ? clamp(
          0.38 +
            heatBuild * 0.18 +
            transitionHeatSurge * 0.42 +
            Math.max(0, Math.sin(transition.age * 26.5)) * 0.16,
          0,
          1.18,
        )
      : 0.34 +
        residualHeat * 0.18 +
        (Math.sin(effect.age * 8.2) + 1) * 0.055;
    const pinkPulse = transitionActive
      ? clamp(
          0.34 +
            heatBuild * 0.14 +
            transitionHeatSurge * 0.46 +
            Math.max(0, Math.sin(transition.age * 20.4 + 1.2)) * 0.16,
          0,
          1.16,
        )
      : 0.31 +
        residualHeat * 0.16 +
        (Math.sin(effect.age * 6.6 + 1.1) + 1) * 0.05;
    const reach = Math.hypot(
      Math.max(originX, state.viewport.width - originX),
      Math.max(originY, state.viewport.height - originY),
    );
    const shellWidth =
      (40 + intensity * 64) * projectionScale * (0.96 + pinkPulse * 0.18);
    const shellHeight =
      (96 + intensity * 168) * projectionScale * (0.94 + whitePulse * 0.16);

    return {
      entry: resolvedEntry,
      animation,
      transitionActive,
      transformedHold,
      transitionRatio,
      transitionIntensity,
      sustainIntensity,
      intensity,
      heatSurge: transitionActive ? transitionHeatSurge : residualHeat * 0.72,
      residualHeat,
      postTransformAge,
      projectionScale,
      originX,
      originY,
      footY,
      whitePulse,
      pinkPulse,
      reach,
      shellWidth,
      shellHeight,
      coreWidth: shellWidth * 0.68,
      coreHeight: shellHeight * 0.64,
    };
  }

  function lerpMetricRange(range, progress) {
    return lerp(range.start, range.peak, clamp(progress, 0, 1));
  }

  function buildReeanaAuraParticleMetrics(progress = 0) {
    return {
      fireA: new Float32Array([
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.fireEmitRate, progress),
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.fireSize, progress),
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.fireSizeVariance, progress),
        lerpMetricRange(
          REEANA_AURA_PARTICLE_SOURCE.fireEmitAngleVariance,
          progress,
        ),
      ]),
      fireB: new Float32Array([
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.fireSpeed, progress),
        lerpMetricRange(
          REEANA_AURA_PARTICLE_SOURCE.fireSpeedVariance,
          progress,
        ),
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.fireDeathSpeed, progress),
        lerpMetricRange(
          REEANA_AURA_PARTICLE_SOURCE.windTurbulance,
          progress,
        ),
      ]),
      sparkA: new Float32Array([
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.sparkEmitRate, progress),
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.sparkSize, progress),
        lerpMetricRange(
          REEANA_AURA_PARTICLE_SOURCE.sparkSizeVariance,
          progress,
        ),
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.sparkSpeed, progress),
      ]),
      sparkB: new Float32Array([
        lerpMetricRange(
          REEANA_AURA_PARTICLE_SOURCE.sparkSpeedVariance,
          progress,
        ),
        lerpMetricRange(REEANA_AURA_PARTICLE_SOURCE.sparkDeathSpeed, progress),
        lerpMetricRange(
          REEANA_AURA_PARTICLE_SOURCE.fireTriangleness,
          progress,
        ),
        0,
      ]),
    };
  }

  function getReeanaTransformationOverlayData(burstState = null) {
    if (!burstState) {
      return {
        active: 0,
        intensity: 0,
        pulse: 0,
        idlePulse: 0,
        eruption: 0,
        heatSurge: 0,
        residualHeat: 0,
        dumpPulse: 0,
        dumpDirection: 0,
        darkEnergy: 0,
        explosionCloud: 0,
        finalAura: false,
        flashTrailPower: 0,
        flashTrailStart: null,
        flashTrailEnd: null,
        progress: 0,
        origin: { x: 0, y: 0 },
        footOrigin: { x: 0, y: 0 },
        shell: { x: 1, y: 1 },
        transformedHold: false,
        particleMetrics: buildReeanaAuraParticleMetrics(0),
      };
    }

    const residualHeat = clamp(burstState.residualHeat || 0, 0, 1);
    const heatSurge = clamp(burstState.heatSurge || 0, 0, 1.4);
    const progress = burstState.transitionActive
      ? burstState.transitionRatio
      : lerp(0.72, 0.9, residualHeat);
    const metricCooldown = burstState.transitionActive
      ? smoothStepRange(REEANA_TRANSFORM_HEAT_TIMING.settle, 1, progress)
      : 0;
    const metricProgress = burstState.transitionActive
      ? clamp(
          progress * 0.76 + heatSurge * 0.42 - metricCooldown * 0.18,
          0,
          1,
        )
      : progress;
    const dumpWave = burstState.transformedHold
      ? Math.sin(state.time * 5.4)
      : 0;
    const dumpPulse = burstState.transformedHold
      ? Math.pow(Math.max(0, dumpWave), 1.7)
      : 0;
    const dumpDirection = burstState.transformedHold
      ? Math.sin(state.time * 2.7 + residualHeat * 1.4)
      : 0;
    const idlePulse = burstState.transformedHold
      ? 0.22 + residualHeat * 0.28 + dumpPulse * 0.52
      : 0;
    const particleMetrics = buildReeanaAuraParticleMetrics(metricProgress);
    if (burstState.transformedHold) {
      particleMetrics.fireA[0] *= 0.86 + dumpPulse * 0.72;
      particleMetrics.fireB[0] *= 0.92 + dumpPulse * 0.26;
      particleMetrics.sparkB[2] = clamp(
        particleMetrics.sparkB[2] * (0.8 + dumpPulse * 0.68),
        REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.start,
        REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.peak,
      );
    }

    return {
      active: 1,
      intensity: clamp(
        0.32 +
          burstState.transitionIntensity * 0.96 +
          burstState.sustainIntensity * 0.84 +
          heatSurge * 0.18,
        0,
        1.62,
      ),
      pulse: clamp(
        Math.max(burstState.whitePulse, burstState.pinkPulse) +
          heatSurge * 0.16,
        0,
        1.4,
      ),
      idlePulse,
      eruption: heatSurge,
      heatSurge,
      residualHeat,
      dumpPulse,
      dumpDirection,
      darkEnergy: 0,
      explosionCloud: 0,
      finalAura: false,
      flashTrailPower: 0,
      flashTrailStart: null,
      flashTrailEnd: null,
      progress,
      origin: {
        x: burstState.originX,
        y: burstState.originY - burstState.shellHeight * 0.04,
      },
      footOrigin: {
        x: burstState.originX,
        y: burstState.footY - burstState.projectionScale * 8,
      },
      shell: {
        x: burstState.shellWidth * (burstState.transformedHold ? 1.08 : 0.98),
        y: burstState.shellHeight * (burstState.transformedHold ? 1.26 : 1.12),
      },
      transformedHold: burstState.transformedHold,
      particleMetrics,
    };
  }

  function getReeanaEndingSpoilerVisualState(effect, spoiler = null) {
    if (!effect) {
      return null;
    }

    const spoilerState = spoiler || getReeanaEndingSpoilerState(effect);
    if (!spoilerState || spoilerState.spoilerElapsed < 0) {
      return null;
    }

    const teaseAnimation = CUTSCENE_ANIMATIONS.reeanaStageTwoTease;
    const finalLoopAnimation =
      CUTSCENE_ANIMATIONS.reeanaStageTwoFinalLoop || teaseAnimation;
    const finalLoopDelay = Math.max(0, effect.spoilerFinalLoopDelay || 0);
    const escapeLoopDelay = Math.max(
      finalLoopDelay,
      effect.spoilerEscapeLoopDelay ?? Number.POSITIVE_INFINITY,
    );
    const useEscapeLoop = spoilerState.spoilerElapsed >= escapeLoopDelay;
    const useFinalLoop =
      !useEscapeLoop && spoilerState.spoilerElapsed >= finalLoopDelay;
    const beatPhase = (spoilerState.spoilerElapsed * 1.06) % 1;
    const beatPrimary = Math.exp(-Math.pow((beatPhase - 0.12) / 0.07, 2));
    const beatSecondary = 0.72 * Math.exp(-Math.pow((beatPhase - 0.28) / 0.08, 2));
    const heartbeat = clamp(beatPrimary + beatSecondary, 0, 1);
    const revealProgress = easeOutCubic(spoilerState.spoilerRevealProgress);
    const baseScale = clamp(
      Math.min(state.viewport.width / 1260, state.viewport.height / 720),
      0.9,
      1.18,
    );
    const escapeElapsed = useEscapeLoop
      ? Math.max(0, spoilerState.spoilerElapsed - escapeLoopDelay)
      : 0;
    const escapeFadeStepDuration = Math.max(
      0.001,
      effect.spoilerEscapeFadeStepDuration || 0.12,
    );
    const escapeFadeDuration = Math.max(
      escapeFadeStepDuration * 100,
      effect.spoilerEscapeFadeDuration || 12,
    );
    const escapeStepLoss = useEscapeLoop
      ? Math.floor(escapeElapsed / escapeFadeStepDuration) * 0.01
      : 0;
    const escapeAlpha = useEscapeLoop ? clamp(1 - escapeStepLoss, 0, 1) : 1;
    const escapeProgress = useEscapeLoop
      ? clamp(escapeElapsed / escapeFadeDuration, 0, 1)
      : 0;
    const revealAlpha = revealProgress * escapeAlpha;
    const currentScale =
      baseScale *
      (useEscapeLoop ? lerp(1, 0.34, easeInCubic(escapeProgress)) : 1);
    const spriteRise = (1 - revealProgress) * 20;

    return {
      spoiler: spoilerState,
      useFinalLoop,
      useEscapeLoop,
      heartbeat,
      revealProgress,
      revealAlpha,
      escapeProgress,
      currentScale,
      point: {
        x:
          state.viewport.width * 0.5 +
          (useEscapeLoop ? lerp(0, 26, easeInCubic(escapeProgress)) : 0),
        y:
          state.viewport.height * 0.708 +
          spriteRise +
          (useEscapeLoop ? lerp(0, -132, easeInCubic(escapeProgress)) : 0),
      },
    };
  }

  function getReeanaEndingDefeatExplosionOverlayData(effect) {
    if (!effect?.actor) {
      return null;
    }

    const blastStart = effect.flashStart - 0.08;
    const blastEnd = effect.flashEnd + 1.35;
    if (effect.age < blastStart || effect.age > blastEnd) {
      return null;
    }

    const blastProgress = clamp(
      (effect.age - effect.flashStart) /
        Math.max(0.0001, effect.flashEnd - effect.flashStart),
      0,
      1,
    );
    const blastRise = easeOutCubic(
      clamp(
        (effect.age - effect.flashStart) /
          Math.max(0.0001, effect.flashPeak - effect.flashStart),
        0,
        1,
      ),
    );
    const blastFall =
      1 -
      clamp(
        (effect.age - effect.flashPeak) /
          Math.max(0.0001, effect.flashEnd - effect.flashPeak),
        0,
        1,
      );
    const smolderAge = Math.max(0, effect.age - effect.flashEnd);
    const smolder = Math.exp(-smolderAge * 1.08);
    const blastPresence = clamp(
      Math.max(blastRise * clamp(blastFall, 0, 1), smolder * 0.48),
      0,
      1.2,
    );
    if (blastPresence <= 0.02) {
      return null;
    }

    const actorPoint = isoToScreen(effect.actor.x, effect.actor.y);
    const projectionScale = getProjectionScale(effect.actor.y);
    const blastEase = easeOutCubic(blastProgress);
    const metricsProgress = clamp(0.82 + blastRise * 0.18 + smolder * 0.04, 0, 1);
    const particleMetrics = buildReeanaAuraParticleMetrics(metricsProgress);
    const explosionCloud = clamp(0.36 + blastRise * 1.08 + smolder * 0.38, 0, 1.5);

    particleMetrics.fireA[0] *= 1.08 + explosionCloud * 1.42;
    particleMetrics.fireA[1] *= 1.04 + blastEase * 0.28;
    particleMetrics.fireA[3] = Math.min(
      Math.PI / 2,
      particleMetrics.fireA[3] * (1.04 + explosionCloud * 0.22),
    );
    particleMetrics.fireB[0] *= 1.12 + explosionCloud * 0.34;
    particleMetrics.fireB[1] *= 1.04 + explosionCloud * 0.18;
    particleMetrics.fireB[2] *= lerp(0.88, 0.54, Math.min(1, smolder));
    particleMetrics.sparkA[0] *= 1.2 + explosionCloud * 1.1;
    particleMetrics.sparkA[3] *= 1.12 + explosionCloud * 0.42;
    particleMetrics.sparkB[2] = clamp(
      particleMetrics.sparkB[2] * (1.0 + explosionCloud * 0.42),
      REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.start,
      REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.peak,
    );

    return {
      active: 1,
      intensity: clamp(0.34 + blastPresence * 1.18 + smolder * 0.18, 0, 1.72),
      pulse: clamp(0.48 + blastRise * 0.72 + smolder * 0.18, 0, 1.45),
      idlePulse: 0.2 + smolder * 0.5,
      eruption: explosionCloud,
      heatSurge: explosionCloud,
      residualHeat: clamp(0.34 + smolder * 0.56, 0, 1),
      dumpPulse: clamp(blastRise * 0.9 + smolder * 0.34, 0, 1.25),
      dumpDirection: Math.sin(state.time * 2.8),
      darkEnergy: 0.16,
      explosionCloud,
      finalAura: false,
      flashTrailPower: 0,
      flashTrailStart: null,
      flashTrailEnd: null,
      progress: metricsProgress,
      origin: {
        x: actorPoint.x,
        y: actorPoint.y - (62 + blastEase * 92) * projectionScale,
      },
      footOrigin: {
        x: actorPoint.x,
        y: actorPoint.y + 4 * projectionScale,
      },
      shell: {
        x: (72 + blastEase * 236 + smolder * 72) * projectionScale,
        y: (146 + blastEase * 318 + smolder * 108) * projectionScale,
      },
      transformedHold: false,
      particleMetrics,
    };
  }

  function getReeanaEndingFinalAuraOverlayData(effect, spoiler = null) {
    const visual = getReeanaEndingSpoilerVisualState(effect, spoiler);
    if (!visual) {
      return null;
    }

    const escapeFade = visual.useEscapeLoop
      ? 1 - easeInCubic(visual.escapeProgress)
      : 1;
    const auraPresence = visual.revealAlpha * clamp(escapeFade, 0, 1);
    if (auraPresence <= 0.02) {
      return null;
    }

    const loopPower = visual.useFinalLoop || visual.useEscapeLoop
      ? 1
      : clamp(visual.spoiler.spoilerElapsed / Math.max(0.001, effect.spoilerFinalLoopDelay || 1), 0, 1);
    const heartbeat = visual.heartbeat;
    const pulseWave = Math.pow(Math.max(0, Math.sin(state.time * 5.9)), 1.5);
    const particleMetrics = buildReeanaAuraParticleMetrics(1);
    const energy = auraPresence * (0.74 + loopPower * 0.42);

    particleMetrics.fireA[0] *= 1.32 + energy * 1.22 + heartbeat * 0.42;
    particleMetrics.fireA[1] *= 1.1 + loopPower * 0.18;
    particleMetrics.fireA[3] = Math.min(
      Math.PI / 2,
      particleMetrics.fireA[3] * (1.08 + heartbeat * 0.14),
    );
    particleMetrics.fireB[0] *= 1.26 + energy * 0.34;
    particleMetrics.fireB[1] *= 1.04 + heartbeat * 0.2;
    particleMetrics.fireB[2] *= 0.72;
    particleMetrics.fireB[3] *= 1.55;
    particleMetrics.sparkA[0] *= 1.2 + energy * 1.18;
    particleMetrics.sparkA[1] *= 1.18;
    particleMetrics.sparkA[3] *= 1.34;
    particleMetrics.sparkB[2] = REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.peak;

    return {
      active: 1,
      intensity: clamp(0.82 + energy * 0.82 + heartbeat * 0.22, 0, 1.9),
      pulse: clamp(0.56 + heartbeat * 0.48 + pulseWave * 0.26, 0, 1.55),
      idlePulse: clamp(0.72 + energy * 0.46 + heartbeat * 0.28, 0, 1.8),
      eruption: clamp(0.46 + heartbeat * 0.56 + pulseWave * 0.28, 0, 1.4),
      heatSurge: clamp(0.54 + heartbeat * 0.58 + pulseWave * 0.26, 0, 1.4),
      residualHeat: clamp(0.78 + energy * 0.22, 0, 1),
      dumpPulse: clamp(0.32 + heartbeat * 0.72 + pulseWave * 0.28, 0, 1.35),
      dumpDirection: Math.sin(state.time * 2.2 + heartbeat * 1.6),
      darkEnergy: 1,
      explosionCloud: 0,
      finalAura: true,
      flashTrailPower: 0,
      flashTrailStart: null,
      flashTrailEnd: null,
      progress: 1,
      origin: {
        x: visual.point.x,
        y: visual.point.y - 138 * visual.currentScale,
      },
      footOrigin: {
        x: visual.point.x,
        y: visual.point.y + 8 * visual.currentScale,
      },
      shell: {
        x:
          196 *
          visual.currentScale *
          (1 + heartbeat * 0.12) *
          lerp(0.84, 1.0, visual.revealProgress),
        y:
          382 *
          visual.currentScale *
          (1 + heartbeat * 0.1) *
          lerp(0.84, 1.0, visual.revealProgress),
      },
      transformedHold: true,
      particleMetrics,
    };
  }

  function getReeanaEndingVictoryOverlayData(effect = getReeanaEndingVictoryEffect()) {
    if (!effect) {
      return getReeanaTransformationOverlayData(null);
    }

    const spoiler = getReeanaEndingSpoilerState(effect);
    const finalAura = getReeanaEndingFinalAuraOverlayData(effect, spoiler);
    if (finalAura) {
      return finalAura;
    }

    const defeatExplosion = getReeanaEndingDefeatExplosionOverlayData(effect);
    if (defeatExplosion) {
      return defeatExplosion;
    }

    return getReeanaTransformationOverlayData(null);
  }

  function findActiveReeanaBattleActor() {
    if (state.phase !== "playing" || !state.stage || !isRailStage()) {
      return null;
    }

    const candidates = state.enemies.filter(
      (enemy) =>
        isReeanaStageOne(enemy) &&
        !enemy.remove &&
        !enemy.dying &&
        enemy.hp > 0,
    );
    if (!candidates.length) {
      return null;
    }

    candidates.sort((a, b) => {
      const priority = (enemy) =>
        (enemy.flashStepActive ? 0 : 0.4) +
        (
          enemy.animState === "stageOneCharge" ||
          enemy.animState === "stageOneSpecial"
            ? 0
            : 0.2
        ) +
        (enemy.summonWaveActive ? 0.1 : 0.3);
      return priority(a) - priority(b);
    });
    return candidates[0];
  }

  function getReeanaActorAuraGeometry(actor) {
    const animation = getAnimation(actor);
    const point = isoToScreen(actor.x, actor.y);
    const projectionScale = getProjectionScale(actor.y);
    const footY =
      point.y +
      (isRailStage() ? 12 * projectionScale : TILE_H * 0.64);
    if (!animation) {
      return {
        point,
        projectionScale,
        originX: point.x,
        originY: point.y - 46 * projectionScale,
        footY,
      };
    }

    const drawScale = animation.scale * projectionScale;
    const drawY = footY - animation.anchor.y * drawScale;
    return {
      point,
      projectionScale,
      originX: point.x,
      originY: drawY + animation.frameHeight * drawScale * 0.34,
      footY,
    };
  }

  function getReeanaFlashTrailScreenData(actor, flashPower) {
    if (flashPower <= 0.01) {
      return { start: null, end: null };
    }

    if (actor.flashStepActive && actor.flashStepFrom && actor.flashStepTo) {
      return {
        start: isoToScreen(actor.flashStepFrom.x, actor.flashStepFrom.y),
        end: isoToScreen(actor.flashStepTo.x, actor.flashStepTo.y),
      };
    }

    const oldestAfterimage = actor.afterimages?.[0];
    if (!oldestAfterimage) {
      return { start: null, end: null };
    }

    return {
      start: isoToScreen(oldestAfterimage.x, oldestAfterimage.y),
      end: isoToScreen(actor.x, actor.y),
    };
  }

  function getReeanaBattleAuraOverlayData() {
    const actor = findActiveReeanaBattleActor();
    if (!actor) {
      return getReeanaTransformationOverlayData(null);
    }

    const chargeActive = actor.animState === "stageOneCharge";
    const specialActive = actor.animState === "stageOneSpecial";
    const chargeRatio = chargeActive
      ? clamp(
          actor.animTime / Math.max(0.01, getAnimationDuration(actor, actor.animState, 0.95)),
          0,
          1,
        )
      : 0;
    const specialRatio = specialActive
      ? clamp(
          actor.animTime / Math.max(0.01, getAnimationDuration(actor, actor.animState, 0.85)),
          0,
          1,
        )
      : 0;
    const flashRatio = actor.flashStepActive
      ? clamp(
          actor.flashStepElapsed / Math.max(0.01, actor.flashStepDuration || 0.52),
          0,
          1,
        )
      : 0;
    const afterimagePower = clamp((actor.afterimages?.length || 0) / 10, 0, 1);
    const flashPower = Math.max(
      actor.flashStepActive ? 0.42 + Math.sin(flashRatio * Math.PI) * 0.58 : 0,
      afterimagePower * 0.42,
    );
    const chargePulse = chargeActive
      ? 0.36 + chargeRatio * 0.58 + Math.max(0, Math.sin(state.time * 7.6)) * 0.16
      : 0;
    const specialPulse = specialActive
      ? 0.44 + Math.sin(Math.min(1, specialRatio) * Math.PI) * 0.56
      : 0;
    const dumpPulse = clamp(
      Math.max(
        chargePulse * 0.72,
        specialPulse,
        flashPower * 0.84,
        Math.pow(Math.max(0, Math.sin(state.time * 5.2)), 1.8) * 0.28,
      ),
      0,
      1.25,
    );
    const residualHeat = clamp(
      0.28 + chargeRatio * 0.42 + specialPulse * 0.34 + flashPower * 0.26,
      0,
      1,
    );
    const heatSurge = clamp(
      chargeRatio * 0.72 + specialPulse * 0.86 + flashPower * 0.58,
      0,
      1.4,
    );
    const progress = clamp(
      0.7 + chargeRatio * 0.16 + specialPulse * 0.14 + flashPower * 0.08,
      0,
      1,
    );
    const particleMetrics = buildReeanaAuraParticleMetrics(progress);
    particleMetrics.fireA[0] *= 0.66 + dumpPulse * 0.64 + flashPower * 0.34;
    particleMetrics.fireB[0] *= 0.84 + dumpPulse * 0.22 + flashPower * 0.32;
    particleMetrics.fireA[3] = Math.min(
      Math.PI / 2,
      particleMetrics.fireA[3] * (0.84 + dumpPulse * 0.34 + flashPower * 0.18),
    );
    particleMetrics.sparkB[2] = clamp(
      particleMetrics.sparkB[2] * (0.72 + dumpPulse * 0.82 + flashPower * 0.34),
      REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.start,
      REEANA_AURA_PARTICLE_SOURCE.fireTriangleness.peak,
    );

    const geometry = getReeanaActorAuraGeometry(actor);
    const trail = getReeanaFlashTrailScreenData(actor, flashPower);
    const movementDirection =
      actor.flashStepActive && actor.flashStepFrom && actor.flashStepTo
        ? Math.sign(actor.flashStepTo.x - actor.flashStepFrom.x)
        : Math.sign(actor.vx || 0);
    const projectionScale = geometry.projectionScale;

    return {
      active: 1,
      intensity: clamp(
        0.28 + residualHeat * 0.34 + chargeRatio * 0.48 + specialPulse * 0.58 + flashPower * 0.38,
        0,
        1.35,
      ),
      pulse: clamp(
        0.42 + dumpPulse * 0.48 + Math.max(0, Math.sin(state.time * 8.8)) * 0.12,
        0,
        1.25,
      ),
      idlePulse: 0.18 + residualHeat * 0.28 + dumpPulse * 0.52,
      eruption: heatSurge,
      heatSurge,
      residualHeat,
      dumpPulse,
      dumpDirection: movementDirection || Math.sin(state.time * 2.6),
      darkEnergy: 0,
      explosionCloud: 0,
      finalAura: false,
      flashTrailPower: flashPower,
      flashTrailStart: trail.start,
      flashTrailEnd: trail.end,
      progress,
      origin: {
        x: geometry.originX,
        y: geometry.originY - 6 * projectionScale,
      },
      footOrigin: {
        x: geometry.originX,
        y: geometry.footY - 7 * projectionScale,
      },
      shell: {
        x: (42 + chargeRatio * 20 + specialPulse * 16 + flashPower * 18) * projectionScale,
        y: (112 + chargeRatio * 58 + specialPulse * 64 + flashPower * 38) * projectionScale,
      },
      transformedHold: true,
      particleMetrics,
    };
  }

  function getActiveReeanaAuraOverlayData(
    reeanaTransformationBurstState = null,
  ) {
    const burstState =
      reeanaTransformationBurstState ||
      getReeanaTransformationBurstState(getDialogueSceneEffect());
    if (burstState) {
      return getReeanaTransformationOverlayData(burstState);
    }
    const endingAura = getReeanaEndingVictoryOverlayData();
    if (endingAura.active) {
      return endingAura;
    }
    return getReeanaBattleAuraOverlayData();
  }

  function getReeanaAuraSequenceProfile(reeanaAuraData) {
    const progress = clamp(reeanaAuraData?.progress || 0, 0, 1);
    const idlePulse = clamp(reeanaAuraData?.idlePulse || 0, 0, 1.8);
    const eruption = clamp(reeanaAuraData?.eruption || 0, 0, 1.4);
    const residualHeat = clamp(reeanaAuraData?.residualHeat || 0, 0, 1);
    const dumpPulse = clamp(reeanaAuraData?.dumpPulse || 0, 0, 1);
    const darkEnergy = clamp(reeanaAuraData?.darkEnergy || 0, 0, 1);
    const explosionCloud = clamp(reeanaAuraData?.explosionCloud || 0, 0, 1.5);
    const finalAura = Boolean(reeanaAuraData?.finalAura);
    if (reeanaAuraData?.transformedHold) {
      const pulse = clamp(idlePulse / 0.9, 0, 1);
      const heat = clamp(
        0.3 + pulse * 0.22 + residualHeat * 0.42 + eruption * 0.16,
        0,
        1.25,
      );
      return {
        fireSpeedMood:
          lerp(0.86, 1.06, heat) + dumpPulse * 0.24 + darkEnergy * 0.26,
        fireSpreadMood:
          lerp(0.58, 0.88, heat) + dumpPulse * 0.3 + darkEnergy * 0.18,
        fireAngleMood:
          lerp(0.82, 1.12, heat) + dumpPulse * 0.22 + darkEnergy * 0.14,
        fireEmitBoost:
          lerp(1.02, 1.36, heat) + dumpPulse * 0.46 + darkEnergy * 0.72,
        fireDeathMul: lerp(1.08, 0.82, heat) * lerp(1, 0.86, dumpPulse),
        fireTrianglenessMul:
          lerp(0.9, 1.18, heat) + dumpPulse * 0.42 + darkEnergy * 0.34,
        flameBias: lerp(0.44, 0.6, heat) + dumpPulse * 0.08 + darkEnergy * 0.12,
        shoulderChance:
          lerp(0.12, 0.22, heat) + dumpPulse * 0.08 + darkEnergy * 0.08,
        heartSpeedMood: lerp(0.82, 1.22, heat) * lerp(1, 0.72, darkEnergy),
        heartEmitBoost:
          (lerp(0.18, 0.86, residualHeat) + pulse * 0.08) *
          lerp(1, 0.22, darkEnergy) *
          (finalAura ? 0.12 : 1),
        heartDeathMul: lerp(4.6, 1.35, residualHeat),
        heartLift: lerp(1.2, 1.46, heat),
        sparkSpeedMood: lerp(0.72, 1.08, heat) + darkEnergy * 0.34,
        sparkEmitBoost: lerp(0.5, 0.94, heat) + darkEnergy * 0.68,
        sparkDeathMul: lerp(1, 0.84, heat) * lerp(1, 0.72, darkEnergy),
        windStrengthMul:
          lerp(0.86, 1.12, heat) + dumpPulse * 0.36 + darkEnergy * 0.72,
        damping: lerp(0.988, 0.972, heat) - dumpPulse * 0.006,
      };
    }

    const charge = easeOutCubic(progress);
    const settle = smoothStepRange(
      REEANA_TRANSFORM_HEAT_TIMING.settle,
      1,
      progress,
    );
    return {
      fireSpeedMood:
        lerp(0.78, 1.2, charge) +
        eruption * 1.04 +
        explosionCloud * 0.28 -
        settle * 0.16,
      fireSpreadMood:
        0.72 + charge * 0.86 + eruption * 0.5 + explosionCloud * 0.48 - settle * 0.18,
      fireAngleMood:
        0.88 + charge * 0.86 + eruption * 0.36 + explosionCloud * 0.22 - settle * 0.12,
      fireEmitBoost: clamp(
        0.58 + charge * 0.94 + eruption * 2.55 + explosionCloud * 1.18 - settle * 0.22,
        0.5,
        5.2,
      ),
      fireDeathMul: lerp(1.02, 0.66, charge) * lerp(1, 0.78, eruption / 1.4),
      fireTrianglenessMul:
        lerp(0.14, 0.5, charge) *
        lerp(1, 0.82, eruption / 1.4) *
        (1 + explosionCloud * 0.36),
      flameBias: 0.42 + charge * 0.16 + eruption * 0.08 + explosionCloud * 0.12,
      shoulderChance: 0.12 + eruption * 0.12 + explosionCloud * 0.06,
      heartSpeedMood:
        lerp(0.78, 1.18, charge) + eruption * 0.52 - settle * 0.08,
      heartEmitBoost:
        (0.68 + charge * 0.98 + eruption * 0.98 - settle * 0.16) *
        lerp(1, 0.48, Math.min(1, explosionCloud)),
      heartDeathMul: lerp(0.76, 0.52, charge),
      heartLift: 1.12 + charge * 0.28 + eruption * 0.14,
      sparkSpeedMood:
        lerp(0.82, 1.2, charge) +
        eruption * 0.78 +
        explosionCloud * 0.44 -
        settle * 0.08,
      sparkEmitBoost:
        0.48 + charge * 0.86 + eruption * 0.92 + explosionCloud * 0.82 - settle * 0.12,
      sparkDeathMul: lerp(1, 0.84, charge),
      windStrengthMul: 0.94 + eruption * 0.34 + explosionCloud * 0.56,
      damping: lerp(0.994, 0.988, clamp(eruption, 0, 1)),
    };
  }

  function createReeanaAuraSystem() {
    return {
      fire: [],
      sparks: [],
      hearts: [],
      fireCarry: 0,
      sparkCarry: 0,
      heartCarry: 0,
      lastTime: state.time,
    };
  }

  function getReeanaAuraSystem() {
    if (!fogRenderer.reeanaAuraSystem) {
      fogRenderer.reeanaAuraSystem = createReeanaAuraSystem();
    }
    return fogRenderer.reeanaAuraSystem;
  }

  function resetReeanaAuraSystem() {
    fogRenderer.reeanaAuraSystem = createReeanaAuraSystem();
    return fogRenderer.reeanaAuraSystem;
  }

  function randomSpread(base, spread) {
    return base + (Math.random() * 2 - 1) * spread;
  }

  function lerpColor(a, b, t) {
    return {
      r: lerp(a.r, b.r, t),
      g: lerp(a.g, b.g, t),
      b: lerp(a.b, b.b, t),
    };
  }

  function getReeanaFireParticleColor(progress, heat = 0, edge = 0, darkEnergy = 0) {
    const cool = { r: 0.18, g: 0.06, b: 1.0 };
    const core = { r: 1.0, g: 0.04, b: 0.84 };
    const hot = { r: 1.0, g: 0.78, b: 0.96 };
    let color = lerpColor(cool, core, clamp(0.36 + heat * 0.72, 0, 1));
    color = lerpColor(color, hot, Math.max(0, heat - 0.68) / 0.32);
    color = lerpColor(color, cool, edge * 0.2 * (1 - progress * 0.16));
    if (darkEnergy > 0) {
      const darkCool = { r: 0.02, g: 0.0, b: 0.22 };
      const darkCore = { r: 0.42, g: 0.02, b: 1.0 };
      const darkHot = { r: 0.96, g: 0.4, b: 1.0 };
      let darkColor = lerpColor(darkCool, darkCore, clamp(0.28 + heat * 0.82, 0, 1));
      darkColor = lerpColor(darkColor, darkHot, Math.max(0, heat - 0.74) / 0.26);
      color = lerpColor(color, darkColor, clamp(darkEnergy, 0, 1));
    }
    return color;
  }

  function spawnReeanaAuraFireParticle(system, reeanaAuraData, dpr = 1) {
    const { fireA, fireB } = reeanaAuraData.particleMetrics;
    const progress = clamp(reeanaAuraData.progress, 0, 1);
    const intensity = clamp(reeanaAuraData.intensity, 0, 1.5);
    const sequence = getReeanaAuraSequenceProfile(reeanaAuraData);
    const originX = reeanaAuraData.origin.x * dpr;
    const originY = reeanaAuraData.origin.y * dpr;
    const footX = reeanaAuraData.footOrigin.x * dpr;
    const footY = reeanaAuraData.footOrigin.y * dpr;
    const shellX = Math.max(20, reeanaAuraData.shell.x * dpr);
    const shellY = Math.max(36, reeanaAuraData.shell.y * dpr);
    const sizeBase = fireA[1] * dpr;
    const sizeVariance = fireA[2];
    const angleVariance = fireA[3];
    const idlePulse = clamp(reeanaAuraData.idlePulse || 0, 0, 1.8);
    const heatSurge = clamp(
      reeanaAuraData.heatSurge || reeanaAuraData.eruption || 0,
      0,
      1.4,
    );
    const residualHeat = clamp(reeanaAuraData.residualHeat || 0, 0, 1);
    const dumpPulse = clamp(reeanaAuraData.dumpPulse || 0, 0, 1);
    const dumpDirection = clamp(reeanaAuraData.dumpDirection || 0, -1, 1);
    const flashTrailPower = clamp(reeanaAuraData.flashTrailPower || 0, 0, 1.2);
    const darkEnergy = clamp(reeanaAuraData.darkEnergy || 0, 0, 1);
    const explosionCloud = clamp(reeanaAuraData.explosionCloud || 0, 0, 1.5);
    const holdHeat = clamp(idlePulse / 0.9 + residualHeat * 0.32, 0, 1);
    const speedBase = fireB[0];
    const speedVariance = fireB[1];
    const chargeGrowth = reeanaAuraData.transformedHold ? 0 : progress;
    const spreadBoost = sequence.fireSpreadMood;
    const dynamicAngleVariance = Math.min(
      Math.PI * 0.96,
      angleVariance * spreadBoost * sequence.fireAngleMood,
    );
    const holdAura = reeanaAuraData.transformedHold;
    const emitSpreadX =
      shellX *
      (holdAura
        ? lerp(0.22, 0.36, holdHeat)
        : lerp(0.52, 1.18, chargeGrowth) * spreadBoost);
    const emitSpreadY = shellY * lerp(0.02, 0.09, progress);
    const sideBias = Math.random() < 0.5 ? -1 : 1;
    const bodyEmitter =
      holdAura &&
      Math.random() < lerp(0.48, 0.74, holdHeat);
    const hasFlashTrail =
      flashTrailPower > 0.04 &&
      reeanaAuraData.flashTrailStart &&
      reeanaAuraData.flashTrailEnd;
    const trailEmitter =
      hasFlashTrail && Math.random() < lerp(0.34, 0.72, flashTrailPower);
    const cloudEmitter =
      explosionCloud > 0.05 &&
      !trailEmitter &&
      Math.random() < lerp(0.2, 0.58, Math.min(1, explosionCloud));
    const edgeLobe =
      sideBias *
      shellX *
      lerp(0.18, holdAura ? 0.34 : 0.48, Math.pow(Math.random(), 0.68)) *
      (holdAura ? lerp(0.26, 0.46, holdHeat) : 1.02 + progress * 0.38);
    const rimEmitter =
      holdAura &&
      !bodyEmitter &&
      !trailEmitter &&
      Math.random() < lerp(0.16, 0.28, holdHeat) + dumpPulse * 0.08;
    const shoulderEmitter =
      !bodyEmitter &&
      !trailEmitter &&
      Math.random() <
      sequence.shoulderChance;
    const footEmitterX =
      footX +
      (holdAura
        ? randomSpread(0, shellX * lerp(0.08, 0.16, holdHeat)) +
          (rimEmitter ? edgeLobe : 0)
        : randomSpread(0, emitSpreadX) * 0.44 + edgeLobe) +
      Math.sin(state.time * 2.4 + Math.random() * TAU) * shellX * 0.02;
    const bodyBand = Math.pow(Math.random(), 0.72);
    const bodyEmitterX =
      originX +
      (holdAura
        ? randomSpread(0, shellX * lerp(0.07, 0.18, holdHeat)) +
          (Math.random() < 0.18 ? edgeLobe * 0.42 : 0)
        : sideBias * shellX * lerp(0.08, 0.34, Math.random()) +
          randomSpread(0, shellX * lerp(0.08, 0.16, holdHeat))) +
      dumpDirection * dumpPulse * shellX * 0.06;
    const bodyEmitterY =
      lerp(footY + shellY * 0.02, originY - shellY * 0.52, bodyBand) +
      randomSpread(0, shellY * 0.055);
    const trailT = Math.random();
    const trailStart = reeanaAuraData.flashTrailStart || { x: originX, y: originY };
    const trailEnd = reeanaAuraData.flashTrailEnd || { x: originX, y: originY };
    const trailDx = trailEnd.x - trailStart.x;
    const trailDy = trailEnd.y - trailStart.y;
    const trailDistance = Math.max(1, Math.hypot(trailDx, trailDy));
    const trailDirX = trailDx / trailDistance;
    const trailDirY = trailDy / trailDistance;
    const trailBaseX =
      lerp(trailStart.x, trailEnd.x, trailT) +
      randomSpread(0, shellX * lerp(0.04, 0.12, flashTrailPower));
    const trailBaseY =
      lerp(trailStart.y, trailEnd.y, trailT) -
      shellY * lerp(0.06, 0.34, Math.random()) +
      randomSpread(0, shellY * 0.05);
    const cloudBand = Math.pow(Math.random(), 0.58);
    const cloudBaseX =
      originX +
      randomSpread(0, shellX * lerp(0.18, 0.72, cloudBand)) +
      dumpDirection * dumpPulse * shellX * 0.08;
    const cloudBaseY =
      originY -
      shellY * lerp(0.04, 0.42, Math.random()) +
      randomSpread(0, shellY * 0.08);
    const cloudOutward = Math.sign(cloudBaseX - originX) || sideBias;
    const x = trailEmitter
      ? trailBaseX
      : cloudEmitter
        ? cloudBaseX
        : bodyEmitter
          ? bodyEmitterX
          : footEmitterX;
    const y = trailEmitter
      ? trailBaseY
      : cloudEmitter
        ? cloudBaseY
        : bodyEmitter
          ? bodyEmitterY
          : (shoulderEmitter ? originY : footY) +
            shellY * (shoulderEmitter ? -0.12 : 0.1) +
            randomSpread(0, emitSpreadY);
    const size = Math.max(
      10 * dpr,
      randomSpread(sizeBase * 1.08, sizeBase * sizeVariance * 0.9) *
        lerp(0.96, 1.24, Math.random()),
    );
    const speed = Math.max(
      24,
      randomSpread(
        speedBase * sequence.fireSpeedMood,
        speedBase * speedVariance * 0.56 * sequence.fireSpeedMood,
      ),
    );
    const angle = -Math.PI / 2 + randomSpread(0, dynamicAngleVariance);
    const layerRoll = Math.random();
    const layer =
      layerRoll < 0.16
        ? "base"
        : layerRoll < 1 - sequence.flameBias
          ? "mid"
          : "lick";
    const heatFloor = clamp(residualHeat * 0.16 + heatSurge * 0.24, 0, 0.48);
    const heat = clamp(heatFloor + Math.random() * (1 - heatFloor), 0, 1);
    const edge = Math.random();
    const alpha =
      (layer === "base" ? 0.12 : layer === "mid" ? 0.22 : 0.28) *
      (0.9 + intensity * 0.14);
    system.fire.push({
      x,
      y,
      vx:
        (trailEmitter
          ? trailDirX * speed * lerp(0.72, 1.24, Math.random())
          : cloudEmitter
            ? cloudOutward * speed * lerp(0.24, 0.62, Math.random())
            : Math.cos(angle) * speed) +
        sideBias *
          lerp(12, 46, Math.random()) *
          (holdAura
            ? rimEmitter
              ? lerp(0.22, 0.44, holdHeat)
              : lerp(0.04, 0.12, holdHeat)
            : (0.24 + progress * 0.76) * lerp(1, 0.36, Math.min(1, explosionCloud))) +
        dumpDirection * dumpPulse * lerp(20, 82, Math.random()),
      vy:
        (trailEmitter
          ? trailDirY * speed * lerp(0.64, 1.12, Math.random())
          : cloudEmitter
            ? -speed * lerp(0.12, 0.42, Math.random())
            : Math.sin(angle) * speed * lerp(0.98, 1.2, Math.random())) -
        (shoulderEmitter
          ? speed * 0.18
          : bodyEmitter
            ? speed * 0.08
            : darkEnergy > 0.2
              ? speed * 0.04
              : 0),
      size:
        size *
        (trailEmitter
          ? 0.64
          : cloudEmitter
            ? 1.28 + explosionCloud * 0.18
          : bodyEmitter
          ? 0.96
          : layer === "base"
            ? 1.28
            : layer === "lick"
              ? 0.94
              : 1.04),
      alpha: alpha * (reeanaAuraData.transformedHold ? 1.18 : 1),
      seed: Math.random() * TAU,
      heat,
      edge,
      layer,
      swell: Math.random(),
      shoulderEmitter,
      bodyEmitter,
      rimEmitter,
      cloudEmitter,
      trailEmitter,
    });
  }

  function spawnReeanaAuraSparkParticle(system, reeanaAuraData, dpr = 1) {
    const { sparkA, sparkB } = reeanaAuraData.particleMetrics;
    const progress = clamp(reeanaAuraData.progress, 0, 1);
    const sequence = getReeanaAuraSequenceProfile(reeanaAuraData);
    const originX = reeanaAuraData.origin.x * dpr;
    const originY = reeanaAuraData.origin.y * dpr;
    const shellX = Math.max(20, reeanaAuraData.shell.x * dpr);
    const shellY = Math.max(36, reeanaAuraData.shell.y * dpr);
    const sideBias = Math.random() < 0.5 ? -1 : 1;
    const speed = Math.max(
      30,
      randomSpread(
        sparkA[3] * sequence.sparkSpeedMood,
        sparkA[3] * sparkB[0] * 0.7 * sequence.sparkSpeedMood,
      ),
    );
    const angle =
      -Math.PI / 2 + randomSpread(0, reeanaAuraData.particleMetrics.fireA[3] * 1.2);
    system.sparks.push({
      x:
        originX +
        sideBias * shellX * lerp(0.16, 0.42, Math.random()) +
        randomSpread(0, shellX * 0.12),
      y: originY + shellY * 0.5 + randomSpread(0, shellY * 0.08),
      vx:
        Math.cos(angle) * speed +
        sideBias * lerp(22, 54, Math.random()) * (0.18 + progress * 0.56),
      vy: Math.sin(angle) * speed,
      size: Math.max(
        6 * dpr,
        randomSpread(sparkA[1] * dpr, sparkA[1] * sparkA[2] * dpr),
      ),
      alpha: 0.42,
      seed: Math.random() * TAU,
    });
  }

  function spawnReeanaAuraHeartParticle(system, reeanaAuraData, dpr = 1) {
    const progress = clamp(reeanaAuraData.progress, 0, 1);
    const sequence = getReeanaAuraSequenceProfile(reeanaAuraData);
    const footX = reeanaAuraData.footOrigin.x * dpr;
    const footY = reeanaAuraData.footOrigin.y * dpr;
    const shellX = Math.max(20, reeanaAuraData.shell.x * dpr);
    const shellY = Math.max(36, reeanaAuraData.shell.y * dpr);
    const sideBias = Math.random() < 0.5 ? -1 : 1;
    const shoulderLift = Math.random() < (reeanaAuraData.transformedHold ? 0.08 : 0.16);
    const size =
      lerp(16, 30, Math.random()) *
      dpr *
      (reeanaAuraData.transformedHold ? 0.88 : 0.96 + progress * 0.28);
    const speed =
      lerp(84, 188, Math.random()) *
      (0.92 + progress * 0.26) *
      sequence.heartSpeedMood;
    const angle =
      -Math.PI / 2 +
      randomSpread(0, reeanaAuraData.transformedHold ? 0.18 : 0.34 + progress * 0.12);
    system.hearts.push({
      x:
        footX +
        sideBias * shellX * lerp(0.18, 0.5, Math.random()) +
        randomSpread(0, shellX * (reeanaAuraData.transformedHold ? 0.08 : 0.14)),
      y:
        footY +
        shellY * (shoulderLift ? -0.16 : 0.1) +
        randomSpread(0, shellY * 0.05),
      vx:
        Math.cos(angle) * speed +
        sideBias * lerp(8, 22, Math.random()) * (reeanaAuraData.transformedHold ? 0.18 : 0.22 + progress * 0.4),
      vy:
        Math.sin(angle) * speed *
        (shoulderLift
          ? lerp(sequence.heartLift, sequence.heartLift + 0.14, Math.random())
          : lerp(sequence.heartLift * 0.92, sequence.heartLift, Math.random())),
      size: size * (shoulderLift ? 0.92 : 1.06),
      alpha: 0.46 + Math.random() * 0.14,
      seed: Math.random() * TAU,
      spin: Math.random(),
      shoulderLift,
    });
  }

  function buildReeanaAuraSpriteParticleData(reeanaAuraData, dpr = 1) {
    const system = getReeanaAuraSystem();
    const dt = clamp(state.time - (system.lastTime ?? state.time), 1 / 240, 0.05);
    system.lastTime = state.time;
    if (!reeanaAuraData?.active) {
      resetReeanaAuraSystem();
      return {
        baseData: new Float32Array(0),
        baseCount: 0,
        midData: new Float32Array(0),
        midCount: 0,
        lickData: new Float32Array(0),
        lickCount: 0,
        sparkData: new Float32Array(0),
        sparkCount: 0,
        heartBackData: new Float32Array(0),
        heartBackCount: 0,
        heartData: new Float32Array(0),
        heartCount: 0,
      };
    }

    const { fireA, fireB, sparkA, sparkB } = reeanaAuraData.particleMetrics;
    const progress = clamp(reeanaAuraData.progress, 0, 1);
    const intensity = clamp(reeanaAuraData.intensity, 0, 1.5);
    const eruption = clamp(reeanaAuraData.eruption || 0, 0, 1.4);
    const residualHeat = clamp(reeanaAuraData.residualHeat || 0, 0, 1);
    const dumpPulse = clamp(reeanaAuraData.dumpPulse || 0, 0, 1);
    const dumpDirection = clamp(reeanaAuraData.dumpDirection || 0, -1, 1);
    const flashTrailPower = clamp(reeanaAuraData.flashTrailPower || 0, 0, 1.2);
    const darkEnergy = clamp(reeanaAuraData.darkEnergy || 0, 0, 1);
    const explosionCloud = clamp(reeanaAuraData.explosionCloud || 0, 0, 1.5);
    const sequence = getReeanaAuraSequenceProfile(reeanaAuraData);
    const emitRate = fireA[0] * sequence.fireEmitBoost * (1 + flashTrailPower * 0.55);
    const maxFireCap = reeanaAuraData.finalAura ? 3400 : explosionCloud > 0.05 ? 3100 : 2600;
    const fireCap = Math.min(
      maxFireCap,
      Math.round(
        lerp(420, 2200, progress) *
          (0.94 + intensity * 0.1) *
          (reeanaAuraData.transformedHold
            ? 0.88 +
              sequence.fireEmitBoost * 0.14 +
              residualHeat * 0.12 +
              dumpPulse * 0.12 +
              flashTrailPower * 0.14 +
              darkEnergy * 0.18
            : 0.92 + eruption * 0.9 + explosionCloud * 0.26),
      ),
    );
    const sparkCap = Math.min(
      54,
      Math.round(
        lerp(4, 40, progress) *
          (0.92 + intensity * 0.12) *
          sequence.sparkEmitBoost,
      ),
    );
    const heartCap = Math.min(
      28,
      Math.round(
        lerp(4, 24, progress) *
          (0.94 + intensity * 0.12) *
          sequence.heartEmitBoost,
      ),
    );
    const fireDeathPerSecond = fireB[2] * 60 * sequence.fireDeathMul;
    const fireTriangleness =
      sparkB[2] * sequence.fireTrianglenessMul * (1 + darkEnergy * 0.22);
    const windStrength =
      lerp(10, 28, progress) *
      sequence.windStrengthMul *
      (1 + darkEnergy * 0.44 + explosionCloud * 0.18);
    const windTurbulence = fireB[3] * 9000 * (1 + darkEnergy * 0.8);
    const sparkDeathPerSecond = sparkB[1] * 60 * sequence.sparkDeathMul;
    const heartDeathPerSecond = reeanaAuraData.transformedHold
      ? lerp(0.5, 0.16, residualHeat)
      : lerp(0.08, 0.028, progress) * sequence.heartDeathMul;
    const idleDamping = sequence.damping;
    const originX = reeanaAuraData.origin.x * dpr;
    const originY = reeanaAuraData.origin.y * dpr;
    const shellX = Math.max(20, reeanaAuraData.shell.x * dpr);
    const shellY = Math.max(36, reeanaAuraData.shell.y * dpr);

    system.fireCarry += emitRate * dt;
    let fireSpawnCount = 0;
    const fireSpawnLimit = Math.ceil(emitRate * dt * 1.4 + 6);
    while (system.fireCarry >= 1 && fireSpawnCount < fireSpawnLimit) {
      if (system.fire.length >= fireCap) {
        if (!reeanaAuraData.transformedHold || dumpPulse < 0.08) {
          system.fireCarry = Math.min(system.fireCarry, 1);
          break;
        }
        system.fire.shift();
      }
      spawnReeanaAuraFireParticle(system, reeanaAuraData, dpr);
      system.fireCarry -= 1;
      fireSpawnCount += 1;
    }

    system.sparkCarry += sparkA[0] * sequence.sparkEmitBoost * dt;
    while (system.sparkCarry >= 1 && system.sparks.length < sparkCap) {
      spawnReeanaAuraSparkParticle(system, reeanaAuraData, dpr);
      system.sparkCarry -= 1;
    }

    system.heartCarry +=
      lerp(2.4, 12, progress) *
      sequence.heartEmitBoost *
      (0.96 + intensity * 0.16) *
      dt;
    while (system.heartCarry >= 1 && system.hearts.length < heartCap) {
      spawnReeanaAuraHeartParticle(system, reeanaAuraData, dpr);
      system.heartCarry -= 1;
    }

    let averageX = 0;
    if (system.fire.length) {
      for (const particle of system.fire) {
        averageX += particle.x;
      }
      averageX /= system.fire.length;
    }
    const plumeCenterX = reeanaAuraData.transformedHold
      ? originX + dumpDirection * dumpPulse * shellX * 0.05
      : averageX;

    const fireNext = [];
    for (const particle of system.fire) {
      const liftRatio = clamp(
        (reeanaAuraData.footOrigin.y * dpr + shellY * 0.22 - particle.y) /
          Math.max(1, shellY * 2.24),
        0,
        1,
      );
      const swirl =
        Math.sin(
          particle.x * 0.011 +
            particle.y * 0.003 +
            state.time * (1.8 + progress * 1.4) +
            particle.seed,
        ) +
        Math.cos(
          particle.y * 0.008 -
            state.time * (1.3 + progress * 0.8) +
            particle.seed * 0.7,
        );
      particle.vx += swirl * windStrength * dt * (0.42 + particle.edge * 0.38);
      particle.vx +=
        (plumeCenterX - particle.x) *
        dt *
        (reeanaAuraData.transformedHold
          ? lerp(0.22, particle.rimEmitter ? 0.76 : 0.54, liftRatio)
          : lerp(0.08, 0.34, liftRatio));
      particle.vx +=
        Math.sin(state.time * 4.8 + particle.seed * 1.7 + liftRatio * 5.2) *
        dt *
        lerp(4, 16, liftRatio);
      if (reeanaAuraData.transformedHold) {
        particle.vx +=
          dumpDirection *
          Math.max(dumpPulse, flashTrailPower * 0.7) *
          dt *
          lerp(26, 96, liftRatio);
      }
      if (explosionCloud > 0.05) {
        const outward = Math.sign(particle.x - originX) || 1;
        particle.vx += outward * explosionCloud * dt * lerp(20, 118, liftRatio);
        particle.vy -= explosionCloud * dt * lerp(4, 28, 1 - liftRatio);
      }
      particle.vx += Math.sin(state.time * 7.2 + particle.seed) * dt * windTurbulence;
      const liftForce = particle.trailEmitter
        ? 0.2 + particle.heat * 0.18
        : particle.cloudEmitter
          ? 0.28 + particle.heat * 0.22
          : particle.shoulderEmitter
            ? 0.46
            : particle.bodyEmitter
              ? 0.72 + particle.heat * 0.36
              : 0.84 + particle.heat * 0.5 + liftRatio * 0.18;
      particle.vy -=
        dt *
        lerp(18, 52, progress) *
        liftForce;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= idleDamping;
      particle.vy *= reeanaAuraData.transformedHold ? idleDamping : 0.996;
      particle.alpha -=
        fireDeathPerSecond * dt +
        Math.abs(plumeCenterX - particle.x) * fireTriangleness * 60 * dt;
      particle.size *= 1 + dt * (particle.layer === "base" ? 0.42 : 0.18);
      if (particle.layer !== "base") {
        particle.vx *= 0.996;
      }
      if (
        particle.alpha > 0.002 &&
        particle.y > -particle.size * 2 &&
        particle.size < state.viewport.height * dpr
      ) {
        fireNext.push(particle);
      }
    }
    system.fire = fireNext.slice(-fireCap);

    const sparkNext = [];
    for (const particle of system.sparks) {
      const swirl =
        Math.sin(
          particle.x * 0.012 + state.time * 3.2 + particle.seed * 0.8,
        ) *
        18;
      particle.vx += swirl * dt;
      particle.vy -= dt * lerp(8, 18, progress);
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= reeanaAuraData.transformedHold ? 0.9 : 0.995;
      particle.vy *= reeanaAuraData.transformedHold ? 0.9 : 0.997;
      particle.alpha -= sparkDeathPerSecond * dt;
      particle.size *= 1 + dt * 0.12;
      if (
        particle.alpha > 0.01 &&
        particle.y > -particle.size * 2 &&
        particle.size < state.viewport.height * dpr
      ) {
        sparkNext.push(particle);
      }
    }
    system.sparks = sparkNext.slice(-sparkCap);

    const heartNext = [];
    for (const particle of system.hearts) {
      const swirl =
        Math.sin(state.time * 3.8 + particle.seed) * 14 +
        Math.cos(particle.y * 0.006 + state.time * 1.7 + particle.seed * 0.4) * 8;
      const outward = particle.x >= originX ? 1 : -1;
      particle.vx += swirl * dt;
      if (reeanaAuraData.transformedHold) {
        particle.vx += outward * dt * lerp(30, 68, residualHeat);
      }
      particle.vy -=
        dt *
        (particle.shoulderLift
          ? lerp(18, 34, progress)
          : lerp(10, 24, progress)) *
        (reeanaAuraData.transformedHold ? 1.28 : 1);
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= reeanaAuraData.transformedHold ? 0.972 : 0.994;
      particle.vy *= reeanaAuraData.transformedHold ? 0.976 : 0.996;
      particle.alpha -= heartDeathPerSecond * dt;
      particle.size *= 1 + dt * 0.08;
      if (
        particle.alpha > 0.02 &&
        particle.y > -particle.size * 2 &&
        particle.size < state.viewport.height * dpr
      ) {
        heartNext.push(particle);
      }
    }
    system.hearts = heartNext.slice(-heartCap);

    const base = [];
    const mid = [];
    const licks = [];
    const sparks = [];
    const heartBack = [];
    const hearts = [];
    for (const particle of system.fire) {
      const whiteHot = Math.max(0, particle.heat - 0.72) / 0.28;
      const color = getReeanaFireParticleColor(
        progress,
        particle.heat,
        particle.edge,
        darkEnergy,
      );
      const target =
        particle.layer === "base" ? base : particle.layer === "lick" ? licks : mid;
      const centerDistance = Math.abs(particle.x - originX) / shellX;
      const heightRatio = clamp(
        (originY + shellY * 1.18 - particle.y) / Math.max(1, shellY * 2.1),
        0,
        1,
      );
      const centerGap =
        particle.layer === "base"
          ? clamp(centerDistance * 1.8 + (1 - heightRatio) * 0.34, 0.14, 1)
          : clamp(centerDistance * 3.8 + (1 - heightRatio) * 0.32, 0.12, 1);
      const bodyTop = originY - shellY * 0.86;
      const bodyBottom = reeanaAuraData.footOrigin.y * dpr + shellY * 0.08;
      const inBodyBand = particle.y >= bodyTop && particle.y <= bodyBottom;
      const bodySideClear = clamp(
        (Math.abs(particle.x - originX) - shellX * 0.22) / Math.max(1, shellX * 0.3),
        0,
        1,
      );
      const bodyMask = inBodyBand
        ? reeanaAuraData.transformedHold
          ? lerp(0.26, 1, bodySideClear) *
            (particle.bodyEmitter ? 1.12 : 1)
          : lerp(0.18, 1, bodySideClear)
        : 1;
      const alpha =
        particle.alpha *
        (particle.layer === "base" ? 0.58 : particle.layer === "lick" ? 0.98 : 0.78) *
        (0.84 + whiteHot * 0.24 + darkEnergy * 0.1) *
        centerGap *
        bodyMask;
      target.push(
        particle.x,
        particle.y,
        particle.size,
        clamp(color.r + whiteHot * 0.08, 0, 1),
        clamp(color.g + whiteHot * 0.18, 0, 1),
        clamp(color.b + whiteHot * 0.08, 0, 1),
        alpha,
      );
    }
    for (const particle of system.sparks) {
      sparks.push(
        particle.x,
        particle.y,
        particle.size,
        lerp(1.0, 0.5, darkEnergy),
        lerp(0.78, 0.06, darkEnergy),
        lerp(0.98, 1.0, darkEnergy),
        particle.alpha,
      );
    }
    for (const particle of system.hearts) {
      const verticalLift = clamp(
        (reeanaAuraData.footOrigin.y * dpr - particle.y) / Math.max(1, shellY * 1.8),
        0,
        1,
      );
      const inBodyBand =
        particle.y >= originY - shellY * 0.78 &&
        particle.y <= reeanaAuraData.footOrigin.y * dpr + shellY * 0.04;
      const bodySideClear = clamp(
        (Math.abs(particle.x - originX) - shellX * 0.18) / Math.max(1, shellX * 0.3),
        0,
        1,
      );
      const baseAlpha =
        particle.alpha *
        (reeanaAuraData.transformedHold ? 0.78 : 1.04) *
        (0.92 + verticalLift * 0.32) *
        (inBodyBand ? bodySideClear : 1);
      heartBack.push(
        particle.x,
        particle.y,
        particle.size * 1.9,
        lerp(0.98, 0.34, darkEnergy),
        lerp(clamp(0.3 + verticalLift * 0.16, 0, 1), 0.02, darkEnergy),
        lerp(clamp(0.92 + verticalLift * 0.08, 0, 1), 1.0, darkEnergy),
        baseAlpha * 0.32,
      );
      hearts.push(
        particle.x,
        particle.y,
        particle.size * 1.18,
        lerp(1.0, 0.74, darkEnergy),
        lerp(clamp(0.48 + verticalLift * 0.3, 0, 1), 0.18, darkEnergy),
        lerp(clamp(0.86 + verticalLift * 0.12, 0, 1), 1.0, darkEnergy),
        baseAlpha,
      );
    }

    return {
      baseData: new Float32Array(base),
      baseCount: base.length / REEANA_GL_PARTICLE_STRIDE,
      midData: new Float32Array(mid),
      midCount: mid.length / REEANA_GL_PARTICLE_STRIDE,
      lickData: new Float32Array(licks),
      lickCount: licks.length / REEANA_GL_PARTICLE_STRIDE,
      sparkData: new Float32Array(sparks),
      sparkCount: sparks.length / REEANA_GL_PARTICLE_STRIDE,
      heartBackData: new Float32Array(heartBack),
      heartBackCount: heartBack.length / REEANA_GL_PARTICLE_STRIDE,
      heartData: new Float32Array(hearts),
      heartCount: hearts.length / REEANA_GL_PARTICLE_STRIDE,
    };
  }

  function drawAuraParticleBatch(gl, texture, data, count) {
    if (
      !gl ||
      !texture ||
      !data ||
      !count ||
      !fogRenderer.particleProgram ||
      !fogRenderer.particleBuffer ||
      !fogRenderer.particleAttribs ||
      !fogRenderer.particleUniforms
    ) {
      return;
    }

    const stride = REEANA_GL_PARTICLE_STRIDE * Float32Array.BYTES_PER_ELEMENT;
    gl.bindBuffer(gl.ARRAY_BUFFER, fogRenderer.particleBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      data.subarray(0, count * REEANA_GL_PARTICLE_STRIDE),
      gl.DYNAMIC_DRAW,
    );
    gl.enableVertexAttribArray(fogRenderer.particleAttribs.position);
    gl.vertexAttribPointer(
      fogRenderer.particleAttribs.position,
      2,
      gl.FLOAT,
      false,
      stride,
      0,
    );
    gl.enableVertexAttribArray(fogRenderer.particleAttribs.size);
    gl.vertexAttribPointer(
      fogRenderer.particleAttribs.size,
      1,
      gl.FLOAT,
      false,
      stride,
      2 * Float32Array.BYTES_PER_ELEMENT,
    );
    gl.enableVertexAttribArray(fogRenderer.particleAttribs.color);
    gl.vertexAttribPointer(
      fogRenderer.particleAttribs.color,
      4,
      gl.FLOAT,
      false,
      stride,
      3 * Float32Array.BYTES_PER_ELEMENT,
    );
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(fogRenderer.particleUniforms.texture, 0);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  function renderReeanaAuraParticles(gl, reeanaAuraData, dpr = 1) {
    if (!gl || !fogRenderer.particleProgram || !fogRenderer.particleUniforms) {
      resetReeanaAuraSystem();
      return;
    }

    const particleData = buildReeanaAuraSpriteParticleData(reeanaAuraData, dpr);
    if (
      !particleData.baseCount &&
      !particleData.midCount &&
      !particleData.lickCount &&
      !particleData.sparkCount &&
      !particleData.heartBackCount &&
      !particleData.heartCount
    ) {
      return;
    }

    gl.useProgram(fogRenderer.particleProgram);
    gl.uniform2f(
      fogRenderer.particleUniforms.resolution,
      fogCanvas.width || 1,
      fogCanvas.height || 1,
    );
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    drawAuraParticleBatch(
      gl,
      fogRenderer.textures.reeanaHeart,
      particleData.heartBackData,
      particleData.heartBackCount,
    );
    drawAuraParticleBatch(
      gl,
      fogRenderer.textures.reeanaThickGradient,
      particleData.baseData,
      particleData.baseCount,
    );
    drawAuraParticleBatch(
      gl,
      fogRenderer.textures.reeanaGradient,
      particleData.midData,
      particleData.midCount,
    );
    drawAuraParticleBatch(
      gl,
      fogRenderer.textures.reeanaFlame,
      particleData.lickData,
      particleData.lickCount,
    );
    drawAuraParticleBatch(
      gl,
      fogRenderer.textures.reeanaGradient,
      particleData.sparkData,
      particleData.sparkCount,
    );
    drawAuraParticleBatch(
      gl,
      fogRenderer.textures.reeanaHeart,
      particleData.heartData,
      particleData.heartCount,
    );
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  function drawDialogueSceneReeanaTransformationBurst(
    effect,
    reeanaEntry,
    transitionRatio = 0,
  ) {
    const burstState = getReeanaTransformationBurstState(effect, reeanaEntry);
    if (!burstState) {
      return;
    }
    const {
      transitionActive,
      intensity,
      sustainIntensity,
      projectionScale,
      originX,
      originY,
      whitePulse,
      pinkPulse,
      reach,
      shellWidth,
      shellHeight,
      coreWidth,
      coreHeight,
    } = burstState;

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    const fieldFlash = ctx.createRadialGradient(
      originX,
      originY,
      14,
      originX,
      originY,
      reach,
    );
    fieldFlash.addColorStop(0, toRgba("#ffffff", 0.16 + intensity * 0.18 + whitePulse * 0.14));
    fieldFlash.addColorStop(0.08, toRgba("#fff0fb", 0.14 + intensity * 0.12));
    fieldFlash.addColorStop(
      0.22,
      toRgba("#ff9be9", 0.16 + intensity * 0.18 + pinkPulse * 0.12),
    );
    fieldFlash.addColorStop(0.54, toRgba("#ff60d6", 0.08 + intensity * 0.16));
    fieldFlash.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fieldFlash;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    ctx.fillStyle = toRgba(
      whitePulse >= pinkPulse ? "#fff7ff" : "#ff9fe9",
      transitionActive
        ? 0.02 + intensity * 0.09
        : 0.03 + sustainIntensity * 0.05,
    );
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    ctx.globalCompositeOperation = "lighter";

    const shellGlow = ctx.createRadialGradient(
      originX,
      originY,
      8,
      originX,
      originY + 8 * projectionScale,
      shellHeight * 1.08,
    );
    shellGlow.addColorStop(0, toRgba("#ffffff", 0.14 + whitePulse * 0.12));
    shellGlow.addColorStop(0.18, toRgba("#ffe8fb", 0.12 + intensity * 0.12));
    shellGlow.addColorStop(0.42, toRgba("#ff95e7", 0.12 + pinkPulse * 0.16));
    shellGlow.addColorStop(0.72, toRgba("#ff58d2", 0.08 + intensity * 0.14));
    shellGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = shellGlow;
    ctx.beginPath();
    ctx.ellipse(
      originX,
      originY + 8 * projectionScale,
      shellWidth,
      shellHeight,
      0,
      0,
      TAU,
    );
    ctx.fill();

    const coreGlow = ctx.createRadialGradient(
      originX,
      originY,
      8,
      originX,
      originY,
      coreHeight * 0.96,
    );
    coreGlow.addColorStop(0, toRgba("#ffffff", 0.14 + intensity * 0.14));
    coreGlow.addColorStop(0.3, toRgba("#fff8ff", 0.1 + whitePulse * 0.12));
    coreGlow.addColorStop(0.68, toRgba("#ff8be4", 0.12 + pinkPulse * 0.1));
    coreGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.ellipse(originX, originY, coreWidth, coreHeight, 0, 0, TAU);
    ctx.fill();

    const ringCount = transitionActive ? 4 : 2;
    for (let ring = 0; ring < ringCount; ring += 1) {
      const phase = transitionActive
        ? clamp(transitionRatio * 1.18 - ring * 0.16, 0, 1)
        : (effect.age * 0.68 + ring * 0.22) % 1;
      const radius = lerp(
        shellWidth * (0.7 + ring * 0.08),
        reach * (0.5 + ring * 0.1),
        phase,
      );
      const alpha = transitionActive
        ? (1 - phase) * (0.18 + intensity * 0.22)
        : (1 - phase) * 0.08;
      if (alpha <= 0.004) {
        continue;
      }
      ctx.strokeStyle = toRgba(
        ring % 2 === 0 ? "#ffffff" : "#ff7de1",
        alpha,
      );
      ctx.lineWidth = (ring % 2 === 0 ? 5.5 : 3.5) * projectionScale;
      ctx.beginPath();
      ctx.ellipse(
        originX,
        originY + 4 * projectionScale,
        radius,
        radius * 0.82,
        0,
        0,
        TAU,
      );
      ctx.stroke();
    }

    ctx.lineCap = "round";
    const rayCount = 12 + Math.round(intensity * 12);
    for (let index = 0; index < rayCount; index += 1) {
      const angle =
        ((Math.PI * 2) / rayCount) * index +
        effect.age * 0.22 +
        Math.sin(effect.age * 1.6 + index * 0.9) * 0.05;
      const inner = (14 + (index % 3) * 4) * projectionScale;
      const outer =
        lerp(shellHeight * 0.96, reach * (0.72 + (index % 4) * 0.04), intensity) *
        (0.94 + whitePulse * 0.08);
      const mid =
        inner + (outer - inner) * (0.42 + Math.sin(effect.age * 1.2 + index) * 0.04);
      ctx.strokeStyle = toRgba(
        index % 2 === 0 ? "#ffffff" : "#ff73de",
        0.08 + intensity * 0.14,
      );
      ctx.lineWidth =
        (index % 2 === 0 ? 5.5 : 3.2) *
        projectionScale *
        (0.78 + pinkPulse * 0.18);
      ctx.beginPath();
      ctx.moveTo(
        originX + Math.cos(angle) * inner,
        originY + Math.sin(angle) * inner,
      );
      ctx.quadraticCurveTo(
        originX + Math.cos(angle) * mid,
        originY + Math.sin(angle) * (mid * 0.94),
        originX + Math.cos(angle) * outer,
        originY + Math.sin(angle) * outer,
      );
      ctx.stroke();
    }

    const sparkCount = 16 + Math.round(intensity * 8);
    for (let index = 0; index < sparkCount; index += 1) {
      const phase =
        (effect.age * (0.54 + (index % 5) * 0.08) + index * 0.13) % 1;
      const angle = effect.age * 1.4 + index * ((Math.PI * 2) / sparkCount);
      const radius =
        (22 + phase * (66 + intensity * 120) + (index % 4) * 6) * projectionScale;
      const sparkX = originX + Math.cos(angle) * radius;
      const sparkY = originY + Math.sin(angle * 1.12) * radius * 0.78;
      const sparkRadius =
        (1.8 + (1 - phase) * 2 + (index % 2) * 0.35) * projectionScale;
      ctx.fillStyle = toRgba(
        index % 2 === 0 ? "#ffffff" : "#ff8be4",
        (1 - phase) * (0.2 + intensity * 0.22),
      );
      ctx.beginPath();
      ctx.arc(sparkX, sparkY, sparkRadius, 0, TAU);
      ctx.fill();
    }

    drawEventLeakTrails(
      originX,
      originY - 8 * projectionScale,
      0.42 + intensity * 0.78,
      projectionScale,
      {
        hotColor: "#ffffff",
        coreColor: "#ff73de",
        baseCount: 10,
        extraCount: 16,
        baseSpread: 16,
        swayX: 70,
        liftY: 148,
        tipSpread: 40,
        alpha: 0.16,
        blendMode: "lighter",
      },
    );
    drawEventEmberPlume(
      originX,
      originY + 18 * projectionScale,
      0.38 + intensity * 0.84,
      projectionScale,
      {
        hotColor: "#fff8ff",
        coreColor: "#ff69d8",
        spreadX: 122,
        rise: 188,
        tail: 22,
        baseCount: 14,
        extraCount: 18,
        laneCount: 8,
        alpha: 0.18,
        blendMode: "lighter",
      },
    );
    drawEventShardBurst(
      originX,
      originY + 4 * projectionScale,
      intensity,
      projectionScale,
      {
        hotColor: "#fffaff",
        coreColor: "#ff7ce1",
        edgeColor: "#ffd6fb",
        progress: transitionActive ? transitionRatio : 0.58,
        radiusMin: 22,
        radiusMax: 220,
        baseCount: 12,
        extraCount: 18,
        arcSpan: Math.PI * 1.9,
        angleCenter: -Math.PI / 2,
        yScale: 0.92,
        alpha: 0.16,
        blendMode: "screen",
      },
    );

    ctx.restore();
  }

  function drawDialogueSceneCenterFocus(effect, sceneSpeaker, transitionRatio = 0) {
    const focusEntries = buildDialogueSceneFocusEntries(effect);
    if (!focusEntries.length) {
      return;
    }

    const focusCenterX =
      focusEntries.reduce((sum, entry) => sum + entry.point.x, 0) /
      focusEntries.length;
    const focusCenterY =
      focusEntries.reduce((sum, entry) => sum + entry.point.y, 0) /
        focusEntries.length -
      68;
    const spotlightRadius = clamp(state.viewport.width * 0.24, 180, 420);

    ctx.save();
    const spotlight = ctx.createRadialGradient(
      focusCenterX,
      focusCenterY,
      18,
      focusCenterX,
      focusCenterY,
      spotlightRadius,
    );
    spotlight.addColorStop(0, toRgba("#fff8f0", 0.11 + transitionRatio * 0.04));
    spotlight.addColorStop(
      0.28,
      toRgba(sceneSpeaker.highlightColor, 0.08 + transitionRatio * 0.03),
    );
    spotlight.addColorStop(
      0.62,
      toRgba(sceneSpeaker.accentColor, 0.06 + transitionRatio * 0.02),
    );
    spotlight.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = spotlight;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
    ctx.restore();

    drawDialogueSceneReeanaTransformationBurst(
      effect,
      focusEntries.find((entry) => entry.role === "defeatedReeana"),
      transitionRatio,
    );

    focusEntries.forEach(({ actor, role, point, projectionScale, drawState }) => {
      const focusGlowColor =
        role === "player"
          ? actor.transformActive
            ? "#d4e6ff"
            : "#f8fbff"
          : "#ffd8cb";

      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const floorGlow = ctx.createRadialGradient(
        point.x,
        point.y + 6,
        10,
        point.x,
        point.y + 6,
        role === "player" ? 62 * projectionScale : 72 * projectionScale,
      );
      floorGlow.addColorStop(
        0,
        toRgba(
          focusGlowColor,
          role === "player" ? 0.14 + transitionRatio * 0.04 : 0.12,
        ),
      );
      floorGlow.addColorStop(
        0.46,
        toRgba(sceneSpeaker.highlightColor, role === "player" ? 0.1 : 0.08),
      );
      floorGlow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = floorGlow;
      ctx.beginPath();
      ctx.ellipse(
        point.x,
        point.y + 8,
        (role === "player" ? 36 : 42) * projectionScale,
        (role === "player" ? 17 : 18) * projectionScale,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();

      drawActor(actor, {
        screenPoint: point,
        projectionScale,
        animationOverride: drawState?.animation,
        frameOverride: drawState?.frameIndex,
        skipAuras: role === "defeatedReeana" || role === "summonReeana",
        filter:
          role === "player"
            ? actor.transformActive
              ? "brightness(1.2) saturate(1.28) drop-shadow(0 0 18px rgba(214,229,255,0.78)) drop-shadow(0 18px 34px rgba(0,0,0,0.34))"
              : "brightness(1.12) saturate(1.14) drop-shadow(0 0 14px rgba(246,250,255,0.58)) drop-shadow(0 18px 34px rgba(0,0,0,0.32))"
            : drawState?.filter ||
              "brightness(1.08) saturate(1.06) drop-shadow(0 0 18px rgba(255,226,210,0.34)) drop-shadow(0 18px 34px rgba(0,0,0,0.36))",
      });
    });
  }

  function drawDialogueScene() {
    const effect = getDialogueSceneEffect();
    if (!effect) {
      return;
    }

    const transition = effect.transition;
    const line = effect.lines[effect.lineIndex];
    if (!line) {
      return;
    }

    const speaker = DIALOGUE_SPEAKERS[line.speaker] || DIALOGUE_SPEAKERS.mage;
    const speaking = effect.visibleChars < line.text.length;
    const transitionSpeaker =
      transition && DIALOGUE_SPEAKERS[transition.speakerKey]
        ? DIALOGUE_SPEAKERS[transition.speakerKey]
        : null;
    const sceneSpeaker = transitionSpeaker || speaker;
    const advanceLocked = effect.age < (effect.advanceDisabledUntilAge || 0);
    const advancePromptHidden =
      effect.age < (effect.hideAdvancePromptUntilAge || 0);
    const viewportWidth = state.viewport.width;
    const viewportHeight = state.viewport.height;
    const portraitPanelWidth = Math.min(viewportWidth * 0.42, 500);
    const portraitPanelDrop =
      viewportWidth >= 960
        ? clamp(viewportHeight * 0.17, 110, 190)
        : clamp(viewportHeight * 0.11, 56, 110);
    const boxWidth =
      viewportWidth >= 1080
        ? clamp(viewportWidth * 0.31, 400, 560)
        : clamp(viewportWidth * 0.42, 340, 520);
    const boxHeight = clamp(viewportHeight * 0.25, 176, 244);
    const boxY =
      viewportHeight - boxHeight - clamp(viewportHeight * 0.03, 14, 28);
    const leftBoxX = clamp(
      -portraitPanelWidth * 0.03 + portraitPanelWidth * 0.18,
      20,
      viewportWidth - boxWidth - 20,
    );
    const rightBoxX = clamp(
      viewportWidth - portraitPanelWidth * 0.97 + portraitPanelWidth * 0.8 - boxWidth,
      20,
      viewportWidth - boxWidth - 20,
    );
    const boxX = speaker.side === "left" ? leftBoxX : rightBoxX;
    const boxMirrored = speaker.side === "right";
    const panelInset = clamp(viewportWidth * 0.08, 42, 120);
    const dialogueFontSize = clamp(viewportWidth * 0.025, 18, 24);
    const dialogueLineHeight = Math.round(dialogueFontSize * 1.28);
    const visibleText = line.text.slice(0, effect.visibleChars);
    const promptText =
      effect.lineIndex >= effect.lines.length - 1
        ? "Press any key"
        : "Press any key to continue";
    const progressText = `${effect.lineIndex + 1} / ${effect.lines.length}`;
    const transitionRatio = transition
      ? clamp(transition.age / transition.duration, 0, 1)
      : 0;
    const transitionFlashPulse = transition
      ? Math.max(0, Math.sin(transition.age * 34)) * (0.18 + transitionRatio * 0.3)
      : 0;
    const transitionRumble = transition
      ? clamp((transitionRatio - 0.16) / 0.84, 0, 1)
      : 0;
    const sceneShakeStrength = transition
      ? lerp(0, 22, easeInCubic(transitionRumble))
      : 0;
    const sceneShakeX = sceneShakeStrength
      ? (Math.random() - 0.5) * sceneShakeStrength
      : 0;
    const sceneShakeY = sceneShakeStrength
      ? (Math.random() - 0.5) * sceneShakeStrength
      : 0;
    const promptAlpha =
      !advancePromptHidden &&
      !advanceLocked &&
      !transition &&
      effect.visibleChars >= line.text.length
        ? 0.38 + Math.sin(effect.age * 5.6) * 0.26
        : 0;
    const participants = (
      effect.participants.length ? effect.participants : ["mage", "reeana"]
    )
      .map((key) => DIALOGUE_SPEAKERS[key])
      .filter(Boolean);

    ctx.save();
    ctx.fillStyle = "rgba(3, 6, 11, 0.82)";
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    ctx.save();
    ctx.translate(sceneShakeX, sceneShakeY);

    const wash = ctx.createLinearGradient(
      sceneSpeaker.side === "left" ? 0 : viewportWidth,
      viewportHeight,
      sceneSpeaker.side === "left" ? viewportWidth * 0.78 : viewportWidth * 0.22,
      viewportHeight * 0.08,
    );
    wash.addColorStop(0, toRgba(sceneSpeaker.accentColor, 0.3));
    wash.addColorStop(0.35, toRgba(sceneSpeaker.highlightColor, 0.14));
    wash.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    if (transition) {
      const ambientFlash = ctx.createLinearGradient(
        0,
        0,
        0,
        viewportHeight,
      );
      ambientFlash.addColorStop(0, toRgba("#ffdff7", 0.04 + transitionRatio * 0.06));
      ambientFlash.addColorStop(
        0.44,
        toRgba("#fff7ff", 0.03 + transitionFlashPulse * 0.14),
      );
      ambientFlash.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = ambientFlash;
      ctx.fillRect(0, 0, viewportWidth, viewportHeight);
    }

    drawDialogueSceneCenterFocus(effect, sceneSpeaker, transitionRatio);

    participants.forEach((participant) => {
      const transitionSpeakerActive =
        transition && participant.key === transition.speakerKey;
      const participantSpeaking =
        !transition && participant.key === speaker.key && speaking;
      const transitionBasePortraitSet = transition?.basePortraitSet || "default";
      const participantPortraitSet =
        transitionSpeakerActive
          ? transitionRatio >= 0.52
            ? transition.targetPortraitSet
            : transitionBasePortraitSet
          : participant.key === speaker.key
            ? line.speakerPortraitSet || "default"
            : "default";
      const portraitKeys = getPortraitKeysForSet(participantPortraitSet);
      const transitionBasePortraitKeys = transitionSpeakerActive
        ? getPortraitKeysForSet(transition.basePortraitSet || "default")
        : null;
      const transitionPortraitKeys = transitionSpeakerActive
        ? getPortraitKeysForSet(transition.targetPortraitSet)
        : null;
      const transitionListenerPortraitMode =
        !transitionSpeakerActive &&
        transition?.listenerPortraitModes?.[participant.key];
      const listenerPortraitMode =
        !participantSpeaking && line.listenerPortraitModes?.[participant.key];
      const transitionBasePortraitSrc = transitionSpeakerActive
        ? participant.portraits[transitionBasePortraitKeys.closed] ||
          participant.portraits.closed ||
          participant.portraits[portraitKeys.closed]
        : null;
      const transitionTargetPortraitSrc = transitionSpeakerActive
        ? participant.portraits[transitionPortraitKeys.closed] ||
          transitionBasePortraitSrc
        : null;
      const snapTransitionTime = transitionSpeakerActive
        ? getDialogueTransitionEventTime(transition, "snap")
        : null;
      const snapTransitionStarted =
        transitionSpeakerActive &&
        snapTransitionTime !== null &&
        transition.age >= snapTransitionTime;
      const snapTransitionRatio =
        transitionSpeakerActive && snapTransitionTime !== null
          ? clamp(snapTransitionTime / transition.duration, 0, 1)
          : 0;
      const postSnapTransitionRatio = snapTransitionStarted
        ? clamp(
            (transitionRatio - snapTransitionRatio) /
              Math.max(0.001, 1 - snapTransitionRatio),
            0,
            1,
          )
        : 0;
      const transitionFlickerWave = transitionSpeakerActive
        ? snapTransitionStarted
          ? Math.sin(
              (transition.age - snapTransitionTime) *
                (8 + postSnapTransitionRatio * 46),
            )
          : 0
        : 0;
      const transitionFlickerBias = 0.88 - postSnapTransitionRatio * 1.56;
      const useTransitionPortrait =
        transitionSpeakerActive &&
        snapTransitionStarted &&
        (postSnapTransitionRatio >= 0.96 ||
          transitionFlickerWave > transitionFlickerBias);
      const participantPortraitSrc = transitionSpeakerActive
        ? useTransitionPortrait
          ? transitionTargetPortraitSrc
          : transitionBasePortraitSrc
        : participantSpeaking
        ? participant.portraits[portraitKeys.open] &&
          Math.floor(effect.age * 10) % 2 === 0
          ? participant.portraits[portraitKeys.open]
          : participant.portraits[portraitKeys.closed]
        : transitionListenerPortraitMode &&
            participant.portraits[transitionListenerPortraitMode]
          ? participant.portraits[transitionListenerPortraitMode]
        : listenerPortraitMode && participant.portraits[listenerPortraitMode]
          ? participant.portraits[listenerPortraitMode]
          : participant.portraits[portraitKeys.closed] || participant.portraits.closed;
      const portrait = participantPortraitSrc
        ? imageCache.get(participantPortraitSrc)
        : null;
      if (!portrait) {
        return;
      }

      const portraitWidth = portraitPanelWidth;
      const portraitHeight = portraitWidth * (portrait.height / portrait.width);
      const portraitDrop = portraitPanelDrop;
      const portraitBaseX =
        participant.side === "left"
          ? -portraitWidth * 0.03 + Math.sin(effect.age * 1.5) * 4
          : viewportWidth -
            portraitWidth * 0.97 -
            Math.sin(effect.age * 1.5) * 4;
      const portraitBaseY = viewportHeight - portraitHeight + portraitDrop;
      const reeanaTransitionPortrait =
        transitionSpeakerActive && participant.key === "reeana";
      const portraitShakeStrength = reeanaTransitionPortrait
        ? 2 + transitionRatio * 12 + transitionFlashPulse * 18
        : 0;
      const portraitShakeX = portraitShakeStrength
        ? Math.sin(transition.age * 56) * portraitShakeStrength * 0.34 +
          Math.cos(transition.age * 31) * portraitShakeStrength * 0.18
        : 0;
      const portraitShakeY = portraitShakeStrength
        ? Math.cos(transition.age * 61) * portraitShakeStrength * 0.22 +
          Math.sin(transition.age * 27) * portraitShakeStrength * 0.12
        : 0;
      const portraitX = portraitBaseX + portraitShakeX;
      const portraitY = portraitBaseY + portraitShakeY;
      const portraitAlpha =
        transition && participant.key === transition.speakerKey
          ? 0.92 + transitionRatio * 0.08
          : 1;
      const glow = ctx.createRadialGradient(
        participant.side === "left"
          ? portraitX + portraitWidth * 0.42
          : portraitX + portraitWidth * 0.58,
        portraitY + portraitHeight * 0.34,
        18,
        participant.side === "left"
          ? portraitX + portraitWidth * 0.42
          : portraitX + portraitWidth * 0.58,
        portraitY + portraitHeight * 0.44,
        portraitWidth * 0.82,
      );
      glow.addColorStop(
        0,
        toRgba(
          participant.highlightColor,
          participant.key === speaker.key ? 0.24 : 0.08,
        ),
      );
      glow.addColorStop(
        0.35,
        toRgba(
          participant.accentColor,
          participant.key === speaker.key ? 0.16 : 0.06,
        ),
      );
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(
        portraitX - portraitWidth * 0.22,
        portraitY - portraitHeight * 0.1,
        portraitWidth * 1.42,
        portraitHeight * 1.24,
      );

      ctx.save();
      ctx.globalAlpha = portraitAlpha;
      ctx.filter =
        transitionSpeakerActive ||
        participant.key === speaker.key
          ? `drop-shadow(0 26px 46px ${toRgba("#000000", 0.42)})`
          : `drop-shadow(0 20px 36px ${toRgba("#000000", 0.34)})`;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(portrait, portraitX, portraitY, portraitWidth, portraitHeight);
      ctx.restore();

      if (transitionSpeakerActive) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(portraitX, portraitY, portraitWidth, portraitHeight);
        ctx.clip();
        ctx.globalCompositeOperation = "lighter";

        const portraitVeil = ctx.createLinearGradient(
          portraitX - portraitWidth * 0.08,
          portraitY + portraitHeight * 0.08,
          portraitX + portraitWidth * 1.02,
          portraitY + portraitHeight * 0.94,
        );
        portraitVeil.addColorStop(0, toRgba("#fff7ef", 0));
        portraitVeil.addColorStop(
          0.32,
          toRgba("#fff7ef", 0.08 + transitionRatio * 0.08 + transitionFlashPulse * 0.34),
        );
        portraitVeil.addColorStop(
          0.58,
          toRgba(
            sceneSpeaker.highlightColor,
            0.12 + transitionRatio * 0.16 + transitionFlashPulse * 0.42,
          ),
        );
        portraitVeil.addColorStop(1, toRgba(sceneSpeaker.accentColor, 0));
        ctx.fillStyle = portraitVeil;
        ctx.fillRect(
          portraitX - portraitWidth * 0.06,
          portraitY - 8,
          portraitWidth * 1.12,
          portraitHeight + 16,
        );

        if (reeanaTransitionPortrait) {
          const screamFlashPulse =
            0.18 +
            Math.max(0, Math.sin(transition.age * 22)) * 0.34 +
            transitionFlashPulse * 0.52;
          const screamFlash = ctx.createRadialGradient(
            portraitX + portraitWidth * 0.5,
            portraitY + portraitHeight * 0.32,
            24,
            portraitX + portraitWidth * 0.5,
            portraitY + portraitHeight * 0.4,
            portraitWidth * 0.72,
          );
          screamFlash.addColorStop(0, toRgba("#fff8ff", 0.14 + screamFlashPulse * 0.18));
          screamFlash.addColorStop(0.3, toRgba("#ffb0ef", 0.12 + screamFlashPulse * 0.22));
          screamFlash.addColorStop(0.64, toRgba("#ff5fd6", 0.08 + screamFlashPulse * 0.18));
          screamFlash.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = screamFlash;
          ctx.fillRect(
            portraitX - portraitWidth * 0.08,
            portraitY - portraitHeight * 0.06,
            portraitWidth * 1.16,
            portraitHeight * 1.12,
          );

          ctx.fillStyle = toRgba(
            Math.sin(transition.age * 28) > 0 ? "#fff8ff" : "#ff91ea",
            0.04 + screamFlashPulse * 0.1,
          );
          ctx.fillRect(
            portraitX - 10,
            portraitY - 10,
            portraitWidth + 20,
            portraitHeight + 20,
          );
        }

        ctx.lineCap = "round";
        for (let index = 0; index < 6; index += 1) {
          const streakProgress =
            (transition.age * (0.48 + index * 0.08) + index * 0.11) % 1;
          const streakX =
            portraitX +
            portraitWidth * (0.14 + index * 0.13) +
            Math.sin(transition.age * 13 + index * 1.4) * 16;
          const streakTop =
            portraitY - portraitHeight * 0.06 + streakProgress * portraitHeight * 1.16;
          ctx.strokeStyle =
            index % 2 === 0
              ? toRgba(
                  "#fff7ef",
                  0.08 + transitionRatio * 0.12 + transitionFlashPulse * 0.34,
                )
              : toRgba(
                  sceneSpeaker.highlightColor,
                  0.06 + transitionRatio * 0.1 + transitionFlashPulse * 0.28,
                );
          ctx.lineWidth = index % 2 === 0 ? 5 : 3;
          ctx.beginPath();
          ctx.moveTo(streakX, streakTop);
          ctx.lineTo(
            streakX + portraitWidth * 0.1,
            streakTop + portraitHeight * 0.13,
          );
          ctx.stroke();
        }
        ctx.restore();

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const portraitBurst = ctx.createRadialGradient(
          portraitX + portraitWidth * 0.58,
          portraitY + portraitHeight * 0.34,
          16,
          portraitX + portraitWidth * 0.58,
          portraitY + portraitHeight * 0.42,
          portraitWidth * 0.82,
        );
        portraitBurst.addColorStop(
          0,
          toRgba("#fff7ef", 0.06 + transitionRatio * 0.08 + transitionFlashPulse * 0.28),
        );
        portraitBurst.addColorStop(
          0.36,
          toRgba(
            sceneSpeaker.highlightColor,
            0.06 + transitionRatio * 0.08 + transitionFlashPulse * 0.22,
          ),
        );
        portraitBurst.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = portraitBurst;
        ctx.fillRect(
          portraitX - portraitWidth * 0.16,
          portraitY - portraitHeight * 0.12,
          portraitWidth * 1.32,
          portraitHeight * 1.18,
        );
        ctx.restore();
      }
    });
    ctx.restore();

    ctx.fillStyle = "rgba(5, 10, 17, 0.88)";
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
    ctx.strokeStyle = toRgba(speaker.accentColor, 0.92);
    ctx.lineWidth = 3;
    ctx.strokeRect(boxX + 1.5, boxY + 1.5, boxWidth - 3, boxHeight - 3);

    ctx.fillStyle = toRgba(speaker.highlightColor, 0.12);
    ctx.fillRect(boxX + 10, boxY + 10, boxWidth - 20, 12);
    ctx.fillStyle = toRgba(speaker.accentColor, 0.18);
    ctx.fillRect(boxX + panelInset, boxY + 26, boxWidth - panelInset * 2, 2);

    const namePlateWidth = Math.min(276, boxWidth * 0.58);
    const namePlateHeight = 38;
    const namePlateX = boxMirrored
      ? boxX + boxWidth - namePlateWidth - 18
      : boxX + 18;
    const namePlateY = boxY - 18;
    ctx.fillStyle = toRgba(speaker.boxColor, 0.98);
    ctx.fillRect(namePlateX, namePlateY, namePlateWidth, namePlateHeight);
    ctx.strokeStyle = toRgba(speaker.highlightColor, 0.74);
    ctx.lineWidth = 2;
    ctx.strokeRect(
      namePlateX + 1,
      namePlateY + 1,
      namePlateWidth - 2,
      namePlateHeight - 2,
    );

    ctx.textAlign = boxMirrored ? "right" : "left";
    ctx.fillStyle = toRgba(speaker.highlightColor, 0.82);
    ctx.font = '700 10px "Silkscreen", monospace';
    ctx.fillText(
      speaker.subtitle.toUpperCase(),
      boxMirrored ? namePlateX + namePlateWidth - 16 : namePlateX + 16,
      namePlateY + 13,
    );
    ctx.fillStyle = speaker.textColor;
    ctx.font = '700 20px "Cinzel", serif';
    ctx.fillText(
      speaker.name,
      boxMirrored ? namePlateX + namePlateWidth - 16 : namePlateX + 16,
      namePlateY + 31,
    );

    ctx.textAlign = boxMirrored ? "right" : "left";
    ctx.fillStyle = speaker.textColor;
    ctx.font = `700 ${dialogueFontSize}px "Manrope", sans-serif`;
    const wrappedText = wrapCanvasText(ctx, visibleText, boxWidth - 72);
    wrappedText.slice(0, 4).forEach((segment, index) => {
      ctx.fillText(
        segment,
        boxMirrored ? boxX + boxWidth - 28 : boxX + 28,
        boxY + 66 + index * dialogueLineHeight,
      );
    });

    ctx.textAlign = boxMirrored ? "left" : "right";
    ctx.fillStyle = toRgba(speaker.highlightColor, 0.76);
    ctx.font = '700 10px "Silkscreen", monospace';
    ctx.fillText(progressText, boxMirrored ? boxX + 24 : boxX + boxWidth - 24, boxY + 20);

    if (promptAlpha > 0) {
      ctx.fillStyle = toRgba("#f6fbff", promptAlpha);
      ctx.font = '700 10px "Silkscreen", monospace';
      ctx.fillText(
        promptText.toUpperCase(),
        boxMirrored ? boxX + 24 : boxX + boxWidth - 24,
        boxY + boxHeight - 18,
      );
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const particle of state.particles) {
      const point = isoToScreen(particle.x, particle.y);
      ctx.fillStyle = toRgba(particle.color, particle.life);
      ctx.beginPath();
      ctx.arc(point.x, point.y - 18, 2 + particle.life * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBanner() {
    const banner = state.effects.find((effect) => effect.type === "banner");
    if (!banner) {
      return;
    }

    const alpha = Math.sin((banner.age / banner.duration) * Math.PI);
    const centered = Boolean(banner.centered);
    const centerX = state.viewport.width / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";

    if (centered) {
      const titleY = state.viewport.height * 0.42;
      const subtitleY = titleY + 34;
      const glowWidth = Math.min(state.viewport.width * 0.72, 620);
      const glowHeight = 104;
      const glow = ctx.createRadialGradient(
        centerX,
        subtitleY - 18,
        24,
        centerX,
        subtitleY - 18,
        glowWidth * 0.52,
      );
      glow.addColorStop(0, toRgba("#250916", 0.5));
      glow.addColorStop(0.62, toRgba("#140711", 0.22));
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(
        centerX - glowWidth / 2,
        titleY - 56,
        glowWidth,
        glowHeight,
      );

      ctx.shadowColor = "rgba(255, 110, 194, 0.44)";
      ctx.shadowBlur = 22;
      ctx.fillStyle = "rgba(255, 228, 185, 0.98)";
      ctx.font = '700 36px "Cinzel", serif';
      ctx.fillText(banner.title, centerX, titleY);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(244, 240, 244, 0.92)";
      ctx.font = '700 18px "Manrope", sans-serif';
      ctx.fillText(banner.subtitle, centerX, subtitleY);
      ctx.restore();
      return;
    }

    ctx.fillStyle = "rgba(255, 214, 157, 0.95)";
    ctx.font = '700 28px "Cinzel", serif';
    ctx.fillText(banner.title, centerX, 56);
    ctx.fillStyle = "rgba(227, 234, 238, 0.85)";
    ctx.font = '600 14px "Manrope", sans-serif';
    ctx.fillText(banner.subtitle, centerX, 80);
    ctx.restore();
  }

  function drawRailAdvancePrompt() {
    if (
      !isRailStage() ||
      state.phase !== "playing" ||
      state.stage?.section !== "advance"
    ) {
      return;
    }

    const stage = state.stage;
    const appear = clamp((stage.advanceElapsed - 0.25) / 0.7, 0, 1);
    if (appear <= 0.01) {
      return;
    }

    const pulse = 0.52 + Math.sin(state.time * 7.8) * 0.34;
    const urgency = stage.hordeTriggered ? 1 : 0;
    const alpha = appear * (0.5 + pulse * 0.42);
    const x = state.viewport.width - 26;
    const y = clamp(state.viewport.height * 0.24, 112, 180);
    const color = urgency ? "#ffd3ef" : "#fff0c0";
    const glow = urgency ? "#ff5fcb" : "#ffb65f";

    ctx.save();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.shadowColor = toRgba(glow, alpha * 0.78);
    ctx.shadowBlur = 18 + pulse * 8;
    ctx.fillStyle = toRgba(color, alpha);
    ctx.font = `700 ${(15 + pulse * 2).toFixed(2)}px "Silkscreen", monospace`;
    ctx.fillText("GO->", x, y);
    ctx.restore();
  }

  function getReeanaEndingActorOpacity(effect) {
    const fadeProgress = clamp(
      (effect.age - effect.fadeStart) / effect.fadeDuration,
      0,
      1,
    );
    const baseOpacity = 1 - easeInCubic(fadeProgress);
    const flickerStrength = fadeProgress <= 0 ? 1 : lerp(0.28, 0.92, fadeProgress);
    const flickerWave =
      Math.sin(effect.age * 18.5) * 0.34 +
      Math.sin(effect.age * 33.5 + 0.8) * 0.18;
    const flickerOpacity = clamp(1 - flickerStrength + flickerWave, 0.08, 1);
    return clamp(baseOpacity * flickerOpacity, 0, 1);
  }

  function drawReeanaEndingVictoryActor(effect) {
    if (!effect?.actor) {
      return;
    }

    const opacity = getReeanaEndingActorOpacity(effect);
    if (opacity <= 0.02) {
      return;
    }

    const fadeProgress = clamp(
      (effect.age - effect.fadeStart) / effect.fadeDuration,
      0,
      1,
    );
    drawActor(effect.actor, {
      opacity,
      filter:
        `brightness(${lerp(1.16, 1.9, fadeProgress).toFixed(3)}) ` +
        `saturate(${lerp(1.18, 0.3, fadeProgress).toFixed(3)}) ` +
      `drop-shadow(0 0 ${lerp(18, 42, fadeProgress).toFixed(1)}px rgba(255,232,255,${lerp(0.24, 0.86, fadeProgress).toFixed(3)}))`,
    });
  }

  function getReeanaEndingSpeechBubbleText(effect) {
    const growProgress = clamp(
      effect.age / Math.max(0.001, effect.flashPeak),
      0,
      1,
    );
    const totalOs = Math.round(lerp(5, 28, easeOutCubic(growProgress)));
    return `N${"O".repeat(totalOs)}!`;
  }

  function drawReeanaEndingSpeechBubble(effect) {
    if (!effect?.actor) {
      return;
    }

    const fadeStart = Math.max(0.16, effect.flashPeak - 0.12);
    const fadeRatio = clamp(
      (effect.age - fadeStart) / Math.max(0.0001, effect.flashEnd - fadeStart),
      0,
      1,
    );
    const appearRatio = clamp(effect.age / 0.12, 0, 1);
    const alpha =
      (1 - easeInCubic(fadeRatio)) *
      easeOutCubic(appearRatio) *
      Math.max(0.46, getReeanaEndingActorOpacity(effect) + 0.18);
    if (alpha <= 0.02) {
      return;
    }

    const actorPoint = isoToScreen(effect.actor.x, effect.actor.y);
    const projectionScale = getProjectionScale(effect.actor.y);
    const text = getReeanaEndingSpeechBubbleText(effect);
    const maxBubbleWidth = Math.min(state.viewport.width * 0.46, 430);
    const driftY = 10 * easeOutCubic(fadeRatio) * projectionScale;
    const pulse = 0.94 + Math.sin(state.time * 8.8) * 0.04;
    let fontSize = 24;

    ctx.save();
    while (fontSize > 13) {
      ctx.font = `700 ${fontSize}px "Cinzel", serif`;
      if (ctx.measureText(text).width <= maxBubbleWidth - 34) {
        break;
      }
      fontSize -= 1;
    }

    const textWidth = ctx.measureText(text).width;
    const paddingX = 18;
    const paddingY = 12;
    const bubbleWidth = textWidth + paddingX * 2;
    const bubbleHeight = fontSize + paddingY * 2;
    const bubbleCenterX = clamp(
      actorPoint.x + 6 * projectionScale,
      bubbleWidth * 0.5 + 12,
      state.viewport.width - bubbleWidth * 0.5 - 12,
    );
    const bubbleCenterY = actorPoint.y - 146 * projectionScale - driftY;
    const bubbleX = bubbleCenterX - bubbleWidth / 2;
    const bubbleY = bubbleCenterY - bubbleHeight / 2;

    ctx.fillStyle = toRgba("#190811", 0.9 * alpha);
    ctx.strokeStyle = toRgba("#ffd2f6", 0.9 * alpha);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bubbleX, bubbleY, bubbleWidth, bubbleHeight, 14);
    ctx.fill();
    ctx.stroke();

    ctx.shadowColor = toRgba("#ff79e4", 0.44 * alpha);
    ctx.shadowBlur = 20;
    ctx.fillStyle = toRgba(
      Math.sin(state.time * 10.4) > 0 ? "#fff8ff" : "#ffbdf1",
      alpha * pulse,
    );
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bubbleCenterX, bubbleCenterY + 1);
    ctx.restore();
  }

  function drawReeanaEndingVictoryFlash(effect, shakeX = 0, shakeY = 0) {
    if (!effect || !state.player || !effect.actor) {
      return;
    }

    const rise = clamp(
      (effect.age - effect.flashStart) / Math.max(0.0001, effect.flashPeak - effect.flashStart),
      0,
      1,
    );
    const fall = 1 - clamp(
      (effect.age - effect.flashPeak) / Math.max(0.0001, effect.flashEnd - effect.flashPeak),
      0,
      1,
    );
    const alpha = easeOutCubic(rise) * clamp(fall, 0, 1) * 0.96;
    if (alpha <= 0.01) {
      return;
    }

    const actorPoint = isoToScreen(effect.actor.x, effect.actor.y);
    const actorProjection = getProjectionScale(effect.actor.y);
    const blastProgress = clamp(
      (effect.age - effect.flashStart) / Math.max(0.0001, effect.flashEnd - effect.flashStart),
      0,
      1,
    );
    const blastEase = easeOutCubic(blastProgress);
    const blastX = actorPoint.x + shakeX;
    const groundY = actorPoint.y + 2 * actorProjection + shakeY;
    const coreY = actorPoint.y - 56 * actorProjection + shakeY;
    const plumeLift = lerp(12, 126, blastEase) * actorProjection;
    const capWidth = lerp(34, 236, blastEase) * actorProjection;
    const capHeight = lerp(22, 108, blastEase) * actorProjection;
    const stemWidth = lerp(10, 46, blastEase) * actorProjection;
    const stemHeight = lerp(26, 136, blastEase) * actorProjection;
    const capY = coreY - plumeLift;

    const playerPoint = isoToScreen(state.player.x, state.player.y);
    const projectionScale =
      getProjectionScale(state.player.y) * (state.player.transformActive ? 1.06 : 1);
    const lift = getActorJumpLift(state.player);
    const holeX = playerPoint.x + shakeX;
    const holeY = playerPoint.y - lift - 68 * projectionScale + shakeY;
    const holeRadiusX = 66 * projectionScale;
    const holeRadiusY = 118 * projectionScale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, state.viewport.width, state.viewport.height);
    ctx.ellipse(
      holeX,
      holeY,
      holeRadiusX,
      holeRadiusY,
      0,
      0,
      Math.PI * 2,
    );
    ctx.clip("evenodd");

    const bloom = ctx.createRadialGradient(
      blastX,
      coreY,
      12,
      blastX,
      coreY,
      Math.max(state.viewport.width, state.viewport.height) * lerp(0.14, 0.94, blastEase),
    );
    bloom.addColorStop(0, toRgba("#ffffff", alpha * 0.22));
    bloom.addColorStop(0.16, toRgba("#ffd4fb", alpha * 0.44));
    bloom.addColorStop(0.34, toRgba("#ff55e1", alpha * 0.72));
    bloom.addColorStop(0.58, toRgba("#fff7ff", alpha * 0.94));
    bloom.addColorStop(1, toRgba("#ffffff", alpha * 0.82));
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    ctx.globalCompositeOperation = "lighter";

    const stemGradient = ctx.createLinearGradient(
      blastX,
      groundY + 10 * actorProjection,
      blastX,
      capY - capHeight * 0.4,
    );
    stemGradient.addColorStop(0, toRgba("#ffffff", alpha * 0.12));
    stemGradient.addColorStop(0.24, toRgba("#ff75ea", alpha * 0.4));
    stemGradient.addColorStop(0.72, toRgba("#fffaff", alpha * 0.34));
    stemGradient.addColorStop(1, toRgba("#ff55e1", alpha * 0.08));
    ctx.fillStyle = stemGradient;
    ctx.beginPath();
    ctx.ellipse(
      blastX,
      groundY - stemHeight * 0.44,
      stemWidth,
      stemHeight,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    const capGradient = ctx.createRadialGradient(
      blastX,
      capY,
      12,
      blastX,
      capY,
      capWidth,
    );
    capGradient.addColorStop(0, toRgba("#ffffff", alpha * 0.64));
    capGradient.addColorStop(0.18, toRgba("#ffd9fd", alpha * 0.82));
    capGradient.addColorStop(0.42, toRgba("#ff47df", alpha * 0.7));
    capGradient.addColorStop(0.74, toRgba("#fff7ff", alpha * 0.46));
    capGradient.addColorStop(1, toRgba("#ff5ce4", alpha * 0.08));
    ctx.fillStyle = capGradient;
    ctx.beginPath();
    ctx.ellipse(
      blastX,
      capY,
      capWidth * 0.74,
      capHeight * 0.78,
      0,
      0,
      Math.PI * 2,
    );
    ctx.ellipse(
      blastX - capWidth * 0.42,
      capY + capHeight * 0.08,
      capWidth * 0.36,
      capHeight * 0.46,
      -0.18,
      0,
      Math.PI * 2,
    );
    ctx.ellipse(
      blastX + capWidth * 0.42,
      capY + capHeight * 0.06,
      capWidth * 0.38,
      capHeight * 0.48,
      0.18,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    const waveCount = 6;
    for (let wave = 0; wave < waveCount; wave += 1) {
      const waveDelay = wave * 0.07;
      const waveProgress = clamp(
        (blastProgress - waveDelay) / Math.max(0.0001, 1 - waveDelay),
        0,
        1,
      );
      if (waveProgress <= 0) {
        continue;
      }

      const waveEase = easeOutCubic(waveProgress);
      const wavePulse =
        0.88 + Math.sin(effect.age * (34 + wave * 4.2) + wave * 1.4) * 0.18;
      const waveColor = wave % 2 === 0 ? "#ff45df" : "#ffffff";
      const waveAlpha =
        alpha *
        (0.72 - wave * 0.08) *
        (1 - waveProgress * 0.58) *
        Math.max(0.38, wavePulse);

      ctx.strokeStyle = toRgba(waveColor, waveAlpha);
      ctx.lineWidth =
        Math.max(1.8, 10 - wave * 1.05) *
        (1 - waveProgress * 0.48) *
        actorProjection;
      ctx.beginPath();
      ctx.ellipse(
        blastX,
        groundY,
        lerp(18 + wave * 8, 186 + wave * 110, waveEase) * actorProjection,
        lerp(7 + wave * 3, 44 + wave * 22, waveEase) * actorProjection,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      ctx.strokeStyle = toRgba(waveColor, waveAlpha * 0.58);
      ctx.lineWidth =
        Math.max(1.2, 6 - wave * 0.62) *
        (1 - waveProgress * 0.42) *
        actorProjection;
      ctx.beginPath();
      ctx.ellipse(
        blastX,
        capY + capHeight * 0.1 * (1 - waveEase),
        lerp(12 + wave * 6, 116 + wave * 74, waveEase) * actorProjection,
        lerp(9 + wave * 3, 38 + wave * 18, waveEase) * actorProjection,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    const streakCount = 14;
    for (let index = 0; index < streakCount; index += 1) {
      const angle =
        (index / streakCount) * Math.PI * 2 +
        Math.sin(effect.age * 6.8 + index * 0.9) * 0.16;
      const startRadius = (10 + blastEase * 8) * actorProjection;
      const endRadius =
        (54 + blastEase * (92 + (index % 4) * 26)) * actorProjection;
      const color = index % 2 === 0 ? "#ff43df" : "#ffffff";
      const startX = blastX + Math.cos(angle) * startRadius;
      const startY = coreY + Math.sin(angle) * startRadius;
      const endX = blastX + Math.cos(angle) * endRadius;
      const endY = coreY + Math.sin(angle) * endRadius;

      ctx.strokeStyle = toRgba(color, alpha * (0.22 + (index % 3) * 0.08));
      ctx.lineWidth = (index % 2 === 0 ? 3.2 : 2.1) * actorProjection;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }

    drawEventLeakTrails(
      blastX,
      coreY,
      0.4 + blastEase * 0.82,
      actorProjection,
      {
        hotColor: "#fffaff",
        coreColor: "#ff64e5",
        baseCount: 12,
        extraCount: 16,
        baseSpread: 18,
        swayX: 94,
        liftY: 216,
        tipSpread: 44,
        alpha: 0.16,
        blendMode: "screen",
      },
    );
    drawEventEmberPlume(
      blastX,
      groundY + 10 * actorProjection,
      0.44 + blastEase * 0.84,
      actorProjection,
      {
        hotColor: "#ffffff",
        coreColor: "#ff74ea",
        spreadX: 184,
        rise: 248,
        tail: 30,
        baseCount: 18,
        extraCount: 22,
        laneCount: 10,
        alpha: 0.2,
        blendMode: "screen",
      },
    );
    drawEventShardBurst(
      blastX,
      groundY - 6 * actorProjection,
      0.4 + blastEase * 0.76,
      actorProjection,
      {
        hotColor: "#fffaff",
        coreColor: "#ff52e0",
        edgeColor: "#ffd6fb",
        progress: blastProgress,
        radiusMin: 26,
        radiusMax: 296,
        baseCount: 16,
        extraCount: 20,
        arcSpan: Math.PI * 1.86,
        angleCenter: -Math.PI / 2,
        yScale: 0.94,
        alpha: 0.18,
        blendMode: "screen",
      },
    );

    ctx.fillStyle = toRgba(
      "#ffffff",
      alpha * (0.24 + easeOutCubic(rise) * 0.42),
    );
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
    ctx.restore();
  }

  function buildReeanaEndingCreditLayout(maxWidth) {
    const entries = [];
    let cursorY = 0;

    REEANA_ENDING_CREDITS_LINES.forEach((line) => {
      if (!line) {
        cursorY += 22;
        return;
      }

      const isSection = /^- .* -$/.test(line);
      const isCallout =
        line === "Thank you for playing!" || line.includes("TRUENESS");
      const font = isSection
        ? '700 24px "Cinzel", serif'
        : isCallout
          ? '700 21px "Cinzel", serif'
          : '700 18px "Manrope", sans-serif';
      const lineHeight = isSection ? 32 : isCallout ? 30 : 24;

      ctx.save();
      ctx.font = font;
      const wrappedLines = wrapCanvasText(ctx, line, maxWidth);
      ctx.restore();

      entries.push({
        wrappedLines,
        y: cursorY,
        font,
        lineHeight,
        isSection,
        isCallout,
      });
      cursorY += wrappedLines.length * lineHeight + (isSection ? 20 : 12);
    });

    return { entries, totalHeight: cursorY };
  }

  function getCreditsDanceFrame(sequence, elapsed) {
    if (!sequence?.length) {
      return null;
    }

    const clipDurations = sequence.map((animation) => ({
      animation,
      duration: animation.frameCount / animation.fps,
    }));
    const forwardDuration = clipDurations.reduce(
      (sum, clip) => sum + clip.duration,
      0,
    );
    const totalDuration = forwardDuration * 2;
    if (forwardDuration <= 0 || totalDuration <= 0) {
      return null;
    }

    let loopTime = ((elapsed % totalDuration) + totalDuration) % totalDuration;
    const reverse = loopTime >= forwardDuration;
    if (reverse) {
      loopTime -= forwardDuration;
    }

    const traversal = reverse ? [...clipDurations].reverse() : clipDurations;
    for (const clip of traversal) {
      if (loopTime < clip.duration) {
        const rawFrame = Math.min(
          clip.animation.frameCount - 1,
          Math.floor(loopTime * clip.animation.fps),
        );
        return {
          animation: clip.animation,
          frameIndex: reverse
            ? clip.animation.frameCount - 1 - rawFrame
            : rawFrame,
          reverse,
        };
      }
      loopTime -= clip.duration;
    }

    const fallback = sequence[0];
    return { animation: fallback, frameIndex: 0, reverse: false };
  }

  function getReeanaEndingDancePerformance(effect, scrollAge, danceScale) {
    if (!effect) {
      return null;
    }

    const introElapsed = scrollAge - (effect.creditsDanceIntroDelay || 0);
    if (introElapsed < 0) {
      return null;
    }

    const walkDuration = effect.creditsDanceWalkDuration || 1.48;
    const transformDuration =
      effect.creditsDanceTransformDuration ||
      CUTSCENE_ANIMATIONS.reeanaTransformRise.frameCount /
        CUTSCENE_ANIMATIONS.reeanaTransformRise.fps;
    const floorY =
      state.viewport.height - clamp(state.viewport.height * 0.12, 84, 112);
    const targetX =
      state.viewport.width - clamp(state.viewport.width * 0.12, 88, 170);
    const offscreenX = state.viewport.width + 172 * danceScale;
    const pointY = floorY - 12 * danceScale;

    if (introElapsed < walkDuration) {
      const animation = ENEMY_DEFS.reeanaZu.animations.move;
      return {
        phase: "walk",
        animation,
        frameIndex:
          animation.frameCount > 1
            ? Math.floor(introElapsed * animation.fps) % animation.frameCount
            : 0,
        progress: clamp(introElapsed / walkDuration, 0, 1),
        point: {
          x: lerp(offscreenX, targetX, easeOutCubic(clamp(introElapsed / walkDuration, 0, 1))),
          y: pointY,
        },
        floorY,
      };
    }

    const transformElapsed = introElapsed - walkDuration;
    if (transformElapsed < transformDuration) {
      const animation = CUTSCENE_ANIMATIONS.reeanaTransformRise;
      return {
        phase: "transform",
        animation,
        frameIndex: Math.min(
          animation.frameCount - 1,
          Math.floor(transformElapsed * animation.fps),
        ),
        progress: clamp(transformElapsed / transformDuration, 0, 1),
        point: {
          x: targetX,
          y: pointY,
        },
        floorY,
      };
    }

    const danceElapsed = transformElapsed - transformDuration;
    const danceState = getCreditsDanceFrame(REEANA_ENDING_DANCE_SEQUENCE, danceElapsed);
    if (!danceState?.animation) {
      return null;
    }

    return {
      phase: "dance",
      animation: danceState.animation,
      frameIndex: danceState.frameIndex,
      reverse: danceState.reverse,
      progress: 1,
      point: {
        x: targetX,
        y: pointY,
      },
      floorY,
    };
  }

  function drawReeanaEndingDance(effect, creditsPresence, scrollAge) {
    if (!effect || !state.assetsReady) {
      return;
    }

    const dancePresence =
      creditsPresence *
      clamp(
        (scrollAge - (effect.creditsDanceIntroDelay || 0) + 0.14) / 0.7,
        0,
        1,
      );
    if (dancePresence <= 0.01) {
      return;
    }

    const danceScale = clamp(
      Math.min(state.viewport.width / 1320, state.viewport.height / 780),
      0.82,
      1.08,
    );
    const performance = getReeanaEndingDancePerformance(effect, scrollAge, danceScale);
    if (!performance?.animation) {
      return;
    }

    const image = imageCache.get(performance.animation.sheet);
    if (!image) {
      return;
    }

    const floorY = performance.floorY;
    const danceX = performance.point.x;
    const point = performance.point;
    const beamTopX = danceX + clamp(state.viewport.width * 0.018, 10, 28);
    const beamTopY = -26;
    const beamBottomY = floorY + 28;
    const beamTopHalf = clamp(state.viewport.width * 0.03, 24, 42);
    const beamBottomHalf = clamp(state.viewport.width * 0.12, 108, 180);
    const haloLift =
      performance.phase === "transform"
        ? 134
        : performance.phase === "walk"
          ? 108
          : 120;

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    const beam = ctx.createLinearGradient(beamTopX, beamTopY, danceX, beamBottomY);
    beam.addColorStop(0, toRgba("#fff8ff", dancePresence * 0.42));
    beam.addColorStop(0.24, toRgba("#ffd7fb", dancePresence * 0.26));
    beam.addColorStop(0.68, toRgba("#ff87e7", dancePresence * 0.18));
    beam.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(beamTopX - beamTopHalf, beamTopY);
    ctx.lineTo(beamTopX + beamTopHalf, beamTopY);
    ctx.lineTo(danceX + beamBottomHalf, beamBottomY);
    ctx.lineTo(danceX - beamBottomHalf, beamBottomY);
    ctx.closePath();
    ctx.fill();

    const halo = ctx.createRadialGradient(
      danceX,
      floorY - haloLift * danceScale,
      18,
      danceX,
      floorY - (haloLift - 24) * danceScale,
      170 * danceScale,
    );
    halo.addColorStop(0, toRgba("#fff7ff", dancePresence * 0.3));
    halo.addColorStop(0.36, toRgba("#ff8ce8", dancePresence * 0.22));
    halo.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(
      danceX - 220 * danceScale,
      floorY - 260 * danceScale,
      440 * danceScale,
      360 * danceScale,
    );

    ctx.restore();

    ctx.save();
    ctx.fillStyle = toRgba("#000000", dancePresence * 0.34);
    ctx.beginPath();
    ctx.ellipse(
      danceX,
      floorY + 6,
      58 * danceScale,
      18 * danceScale,
      0,
      0,
      TAU,
    );
    ctx.fill();

    ctx.globalCompositeOperation = "screen";
    const floorGlow = ctx.createRadialGradient(
      danceX,
      floorY + 2,
      12,
      danceX,
      floorY + 2,
      128 * danceScale,
    );
    floorGlow.addColorStop(0, toRgba("#fff6ff", dancePresence * 0.44));
    floorGlow.addColorStop(0.28, toRgba("#ffb6f0", dancePresence * 0.24));
    floorGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.ellipse(
      danceX,
      floorY + 2,
      112 * danceScale,
      30 * danceScale,
      0,
      0,
      TAU,
    );
    ctx.fill();
    ctx.restore();

    drawStripAtPoint(
      point,
      performance.animation,
      performance.frameIndex,
      { row: performance.animation.row ?? 0, flip: false },
      image,
      performance.phase === "walk"
        ? "brightness(1.06) saturate(1.08) drop-shadow(0 0 12px rgba(255,214,245,0.44))"
        : "brightness(1.16) saturate(1.18) drop-shadow(0 0 18px rgba(255,214,245,0.72))",
      dancePresence,
      danceScale,
    );

    if (performance.phase === "transform") {
      const transformPower = performance.progress || 0;
      drawEventLeakTrails(
        point.x,
        point.y - 38 * danceScale,
        0.34 + transformPower * 0.74,
        danceScale,
        {
          hotColor: "#fffaff",
          coreColor: "#ff79e4",
          baseCount: 8,
          extraCount: 12,
          baseSpread: 12,
          swayX: 42,
          liftY: 118,
          tipSpread: 26,
          alpha: 0.16,
          blendMode: "lighter",
        },
      );
      drawEventEmberPlume(
        point.x,
        floorY + 6 * danceScale,
        0.28 + transformPower * 0.8,
        danceScale,
        {
          hotColor: "#ffffff",
          coreColor: "#ff8cea",
          spreadX: 78,
          rise: 132,
          tail: 18,
          baseCount: 10,
          extraCount: 12,
          alpha: 0.16,
          blendMode: "screen",
        },
      );
      drawEventShardBurst(
        point.x,
        point.y - 10 * danceScale,
        0.28 + transformPower * 0.78,
        danceScale,
        {
          hotColor: "#fff8ff",
          coreColor: "#ff6fe2",
          edgeColor: "#ffd4fa",
          progress: transformPower,
          radiusMin: 18,
          radiusMax: 112,
          baseCount: 10,
          extraCount: 12,
          arcSpan: Math.PI * 1.7,
          angleCenter: -Math.PI / 2,
          yScale: 0.9,
          alpha: 0.14,
          blendMode: "screen",
        },
      );
    }
  }

  function drawMageEndingDance(effect, creditsPresence, scrollAge) {
    if (!effect || !state.assetsReady || creditsPresence <= 0.01) {
      return;
    }

    const dancePresence =
      creditsPresence *
      clamp(
        (scrollAge - (effect.creditsDanceIntroDelay || 0) + 0.14) / 0.7,
        0,
        1,
      );
    if (dancePresence <= 0.01) {
      return;
    }

    const danceScale = clamp(
      Math.min(state.viewport.width / 1320, state.viewport.height / 780),
      0.9,
      1.14,
    );
    const danceElapsed = Math.max(
      0,
      scrollAge - (effect.creditsDanceIntroDelay || 0),
    );
    const danceState = getCreditsDanceFrame(
      MAGE_ENDING_DANCE_SEQUENCE,
      danceElapsed * 0.96,
    );
    if (!danceState?.animation) {
      return;
    }

    const image = imageCache.get(danceState.animation.sheet);
    if (!image) {
      return;
    }

    const floorY =
      state.viewport.height - clamp(state.viewport.height * 0.12, 84, 112);
    const danceX = clamp(state.viewport.width * 0.14, 90, 198);
    const point = {
      x: danceX,
      y: floorY - 12 * danceScale,
    };
    const beamTopX = danceX - clamp(state.viewport.width * 0.018, 10, 28);
    const beamTopY = -26;
    const beamBottomY = floorY + 28;
    const beamTopHalf = clamp(state.viewport.width * 0.03, 24, 42);
    const beamBottomHalf = clamp(state.viewport.width * 0.12, 108, 180);

    ctx.save();
    ctx.globalCompositeOperation = "screen";

    const beam = ctx.createLinearGradient(beamTopX, beamTopY, danceX, beamBottomY);
    beam.addColorStop(0, toRgba("#f7fbff", dancePresence * 0.42));
    beam.addColorStop(0.24, toRgba("#d6eaff", dancePresence * 0.26));
    beam.addColorStop(0.68, toRgba("#86c2ff", dancePresence * 0.18));
    beam.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(beamTopX - beamTopHalf, beamTopY);
    ctx.lineTo(beamTopX + beamTopHalf, beamTopY);
    ctx.lineTo(danceX + beamBottomHalf, beamBottomY);
    ctx.lineTo(danceX - beamBottomHalf, beamBottomY);
    ctx.closePath();
    ctx.fill();

    const halo = ctx.createRadialGradient(
      danceX,
      floorY - 120 * danceScale,
      18,
      danceX,
      floorY - 96 * danceScale,
      164 * danceScale,
    );
    halo.addColorStop(0, toRgba("#f7fbff", dancePresence * 0.3));
    halo.addColorStop(0.36, toRgba("#8ebdff", dancePresence * 0.22));
    halo.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(
      danceX - 220 * danceScale,
      floorY - 260 * danceScale,
      440 * danceScale,
      360 * danceScale,
    );

    ctx.restore();

    ctx.save();
    ctx.fillStyle = toRgba("#000000", dancePresence * 0.28);
    ctx.beginPath();
    ctx.ellipse(
      danceX,
      floorY + 6,
      52 * danceScale,
      16 * danceScale,
      0,
      0,
      TAU,
    );
    ctx.fill();

    ctx.globalCompositeOperation = "screen";
    const floorGlow = ctx.createRadialGradient(
      danceX,
      floorY + 2,
      12,
      danceX,
      floorY + 2,
      112 * danceScale,
    );
    floorGlow.addColorStop(0, toRgba("#f6fbff", dancePresence * 0.4));
    floorGlow.addColorStop(0.28, toRgba("#9fcbff", dancePresence * 0.2));
    floorGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.ellipse(
      danceX,
      floorY + 2,
      98 * danceScale,
      26 * danceScale,
      0,
      0,
      TAU,
    );
    ctx.fill();
    ctx.restore();

    drawStripAtPoint(
      point,
      danceState.animation,
      danceState.frameIndex,
      { row: danceState.animation.row ?? 0, flip: false },
      image,
      "brightness(1.1) saturate(1.08) drop-shadow(0 0 16px rgba(214,235,255,0.64))",
      dancePresence,
      danceScale,
    );
  }

  function drawReeanaEndingSpoiler(effect, spoiler) {
    if (!effect || !spoiler || spoiler.blackoutAlpha <= 0.01) {
      return;
    }

    ctx.save();
    ctx.fillStyle = toRgba("#010104", Math.max(0.86, spoiler.blackoutAlpha));
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    if (spoiler.spoilerElapsed < 0) {
      ctx.restore();
      return;
    }

    const teaseAnimation = CUTSCENE_ANIMATIONS.reeanaStageTwoTease;
    const finalLoopAnimation =
      CUTSCENE_ANIMATIONS.reeanaStageTwoFinalLoop || teaseAnimation;
    const escapeLoopAnimation =
      CUTSCENE_ANIMATIONS.reeanaStageTwoEscapeLoop || finalLoopAnimation;
    const finalLoopDelay = Math.max(0, effect?.spoilerFinalLoopDelay || 0);
    const escapeLoopDelay = Math.max(
      finalLoopDelay,
      effect?.spoilerEscapeLoopDelay ?? Number.POSITIVE_INFINITY,
    );
    const useEscapeLoop = spoiler.spoilerElapsed >= escapeLoopDelay;
    const useFinalLoop = !useEscapeLoop && spoiler.spoilerElapsed >= finalLoopDelay;
    const animation = useEscapeLoop
      ? escapeLoopAnimation
      : useFinalLoop
        ? finalLoopAnimation
        : teaseAnimation;
    const image = imageCache.get(animation.sheet);
    if (!image) {
      ctx.restore();
      return;
    }

    const beatPhase = (spoiler.spoilerElapsed * 1.06) % 1;
    const beatPrimary = Math.exp(-Math.pow((beatPhase - 0.12) / 0.07, 2));
    const beatSecondary = 0.72 * Math.exp(-Math.pow((beatPhase - 0.28) / 0.08, 2));
    const heartbeat = clamp(beatPrimary + beatSecondary, 0, 1);
    const revealProgress = easeOutCubic(spoiler.spoilerRevealProgress);
    const baseScale = clamp(
      Math.min(state.viewport.width / 1260, state.viewport.height / 720),
      0.9,
      1.18,
    );
    const escapeElapsed = useEscapeLoop
      ? Math.max(0, spoiler.spoilerElapsed - escapeLoopDelay)
      : 0;
    const escapeFadeStepDuration = Math.max(
      0.001,
      effect?.spoilerEscapeFadeStepDuration || 0.12,
    );
    const escapeFadeDuration = Math.max(
      escapeFadeStepDuration * 100,
      effect?.spoilerEscapeFadeDuration || 12,
    );
    const escapeStepLoss = useEscapeLoop
      ? Math.floor(escapeElapsed / escapeFadeStepDuration) * 0.01
      : 0;
    const escapeAlpha = useEscapeLoop
      ? clamp(1 - escapeStepLoss, 0, 1)
      : 1;
    const escapeProgress = useEscapeLoop
      ? clamp(escapeElapsed / escapeFadeDuration, 0, 1)
      : 0;
    const revealAlpha = revealProgress * escapeAlpha;
    const currentScale =
      baseScale *
      (useEscapeLoop
        ? lerp(1, 0.34, easeInCubic(escapeProgress))
        : 1);
    const spriteRise = (1 - revealProgress) * 20;
    const point = {
      x:
        state.viewport.width * 0.5 +
        (useEscapeLoop ? lerp(0, 26, easeInCubic(escapeProgress)) : 0),
      y:
        state.viewport.height * 0.708 +
        spriteRise +
        (useEscapeLoop ? lerp(0, -132, easeInCubic(escapeProgress)) : 0),
    };
    const animationElapsed = useEscapeLoop
      ? escapeElapsed
      : useFinalLoop
      ? Math.max(
          0,
          spoiler.spoilerElapsed - finalLoopDelay,
        )
      : spoiler.spoilerElapsed;
    const frameIndex =
      animation.frameCount > 1
        ? useEscapeLoop || useFinalLoop
          ? Math.floor(animationElapsed * animation.fps) % animation.frameCount
          : Math.min(
              animation.frameCount - 1,
              Math.floor(animationElapsed * animation.fps),
            )
        : 0;
    const pulseAlpha =
      revealAlpha *
      (useEscapeLoop ? 0.74 : 1) *
      (0.42 + heartbeat * 0.58);
    const pulseScale =
      (1 + heartbeat * 0.08) *
      (useEscapeLoop ? lerp(1, 0.62, easeInCubic(escapeProgress)) : 1);
    const pulseGlow = ctx.createRadialGradient(
      point.x,
      point.y - 156 * currentScale * pulseScale,
      20,
      point.x,
      point.y - 96 * currentScale * pulseScale,
      220 * currentScale * pulseScale,
    );
    pulseGlow.addColorStop(0, toRgba("#ffb5f4", pulseAlpha * 0.2));
    pulseGlow.addColorStop(0.38, toRgba("#ff6ee4", pulseAlpha * 0.17));
    pulseGlow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = pulseGlow;
    ctx.fillRect(
      point.x - 280 * currentScale * pulseScale,
      point.y - 340 * currentScale * pulseScale,
      560 * currentScale * pulseScale,
      440 * currentScale * pulseScale,
    );

    if (revealAlpha > 0.001) {
      const effectStrength =
        (useEscapeLoop ? lerp(0.9, 0.16, easeInCubic(escapeProgress)) : 1) *
        revealAlpha;
      drawEventLeakTrails(
        point.x,
        point.y - 120 * currentScale,
        (0.34 + heartbeat * 0.72) * effectStrength,
        currentScale,
        {
          hotColor: "#fffaff",
          coreColor: "#ff68e3",
          baseCount: 10,
          extraCount: 14,
          baseSpread: 14,
          swayX: 58,
          liftY: 154,
          tipSpread: 34,
          alpha: 0.16 * revealAlpha,
          blendMode: "screen",
        },
      );
      drawEventEmberPlume(
        point.x,
        point.y + 14 * currentScale,
        (0.32 + heartbeat * 0.62) * effectStrength,
        currentScale,
        {
          hotColor: "#ffffff",
          coreColor: "#ff85ea",
          spreadX: 94,
          rise: 174,
          tail: 18,
          baseCount: 11,
          extraCount: 14,
          laneCount: 7,
          alpha: 0.14 * revealAlpha,
          blendMode: "screen",
        },
      );
      drawEventShardBurst(
        point.x,
        point.y - 112 * currentScale,
        (0.26 + heartbeat * 0.68) * effectStrength,
        currentScale,
        {
          hotColor: "#fff8ff",
          coreColor: "#ff71e5",
          edgeColor: "#ffd1fa",
          progress:
            (0.24 + spoiler.spoilerRevealProgress * 0.7) *
            (useEscapeLoop ? lerp(1, 0.56, easeInCubic(escapeProgress)) : 1),
          radiusMin: 18,
          radiusMax: 148,
          baseCount: 12,
          extraCount: 16,
          arcSpan: Math.PI * 1.84,
          angleCenter: -Math.PI / 2,
          yScale: 0.92,
          alpha: 0.14 * revealAlpha,
          blendMode: "screen",
        },
      );

      drawStripAtPoint(
        point,
        animation,
        frameIndex,
        { row: animation.row ?? 0, flip: false },
        image,
        useEscapeLoop
          ? "brightness(1.14) saturate(1.22) drop-shadow(0 0 20px rgba(255,179,244,0.66)) drop-shadow(0 0 34px rgba(255,104,227,0.28))"
          : useFinalLoop
            ? "brightness(1.18) saturate(1.3) drop-shadow(0 0 26px rgba(255,179,244,0.88)) drop-shadow(0 0 42px rgba(255,104,227,0.4))"
            : "brightness(1.14) saturate(1.26) drop-shadow(0 0 22px rgba(255,179,244,0.82)) drop-shadow(0 0 38px rgba(255,104,227,0.36))",
        revealAlpha,
        currentScale,
      );
    }

    if (spoiler.spoilerTextProgress > 0.01) {
      const maxWidth = Math.min(state.viewport.width * 0.68, 720);
      const textReveal = easeOutCubic(spoiler.spoilerTextProgress);
      const textDrop = textReveal * 10;
      const visibleChars = clamp(
        Math.floor(textReveal * (REEANA_ENDING_SPOILER_TEXT.length + 2)),
        0,
        REEANA_ENDING_SPOILER_TEXT.length,
      );
      const visibleText = REEANA_ENDING_SPOILER_TEXT.slice(0, visibleChars);
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '700 28px "Cinzel", serif';
      const lines = wrapCanvasText(ctx, visibleText, maxWidth);
      const startY = state.viewport.height * 0.748 + textDrop;
      lines.forEach((line, index) => {
        const alpha =
          textReveal *
          (0.8 + Math.sin(state.time * 3.2 + index * 0.7) * 0.08);
        ctx.shadowColor = toRgba("#ff69e3", alpha * 0.54);
        ctx.shadowBlur = 20;
        ctx.fillStyle = toRgba("#ff9ced", alpha);
        ctx.fillText(line, state.viewport.width * 0.5, startY + index * 34);
      });
      if (visibleChars < REEANA_ENDING_SPOILER_TEXT.length) {
        const cursorAlpha = textReveal * (0.46 + Math.sin(state.time * 8.8) * 0.24);
        const cursorWidth = 16;
        const cursorHeight = 3;
        const cursorY = startY + Math.max(0, lines.length - 1) * 34 + 12;
        ctx.fillStyle = toRgba("#ffd6f7", cursorAlpha);
        ctx.fillRect(
          state.viewport.width * 0.5 - cursorWidth * 0.5,
          cursorY,
          cursorWidth,
          cursorHeight,
        );
      }
      ctx.restore();
    }

    if (spoiler.spoilerGameOverProgress > 0.01) {
      const titlePulse = 0.9 + heartbeat * 0.12;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = toRgba("#ff6ee4", spoiler.spoilerGameOverProgress * 0.36);
      ctx.shadowBlur = 18;
      ctx.fillStyle = toRgba(
        "#ffe4f8",
        spoiler.spoilerGameOverProgress * titlePulse,
      );
      ctx.font = '700 40px "Cinzel", serif';
      ctx.fillText("GAME OVER", state.viewport.width * 0.5, state.viewport.height * 0.84);
      ctx.fillStyle = toRgba(
        "#ffd8f4",
        spoiler.spoilerGameOverProgress * (0.84 + heartbeat * 0.16),
      );
      ctx.font = '700 13px "Silkscreen", monospace';
      ctx.fillText(
        "PRESS ESC TO RESTART",
        state.viewport.width * 0.5,
        state.viewport.height * 0.9,
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawReeanaEndingCredits(effect) {
    if (!effect) {
      return;
    }

    const creditsPresence = clamp((effect.age - 1.6) / 1.2, 0, 1);
    if (creditsPresence <= 0) {
      return;
    }

    const centerX = state.viewport.width / 2;
    const maxWidth = Math.min(state.viewport.width * 0.72, 620);
    const scrollAge = Math.max(0, effect.age - effect.creditsDelay);
    const { entries, totalHeight } = buildReeanaEndingCreditLayout(maxWidth);
    const spoiler = getReeanaEndingSpoilerState(effect, totalHeight);
    const creditsAlpha = 1 - spoiler.creditsFadeProgress;
    const startY = state.viewport.height + 92 - scrollAge * effect.creditsScrollSpeed;
    const vignette = ctx.createLinearGradient(0, 0, 0, state.viewport.height);
    vignette.addColorStop(0, toRgba("#06020c", 0.84 * creditsPresence * creditsAlpha));
    vignette.addColorStop(0.22, toRgba("#09040f", 0.48 * creditsPresence * creditsAlpha));
    vignette.addColorStop(0.78, toRgba("#09040f", 0.48 * creditsPresence * creditsAlpha));
    vignette.addColorStop(1, toRgba("#06020c", 0.86 * creditsPresence * creditsAlpha));

    ctx.save();
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);
    drawMageEndingDance(effect, creditsPresence * creditsAlpha, scrollAge);
    drawReeanaEndingDance(effect, creditsPresence * creditsAlpha, scrollAge);

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";

    entries.forEach((entry) => {
      entry.wrappedLines.forEach((line, index) => {
        const y = startY + entry.y + index * entry.lineHeight;
        if (y < -40 || y > state.viewport.height + 40) {
          return;
        }

        const fadeTop = clamp((y + 40) / 90, 0, 1);
        const fadeBottom = clamp((state.viewport.height - y + 52) / 110, 0, 1);
        const alpha = creditsPresence * creditsAlpha * fadeTop * fadeBottom;
        if (alpha <= 0.01) {
          return;
        }

        ctx.font = entry.font;
        ctx.fillStyle = entry.isSection
          ? toRgba("#ffd7f4", alpha)
          : entry.isCallout
            ? toRgba("#fff0dc", alpha)
            : toRgba("#f2edf6", alpha);
        if (entry.isSection || entry.isCallout) {
          ctx.shadowColor = toRgba("#ff7cd6", alpha * 0.28);
          ctx.shadowBlur = 14;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.fillText(line, centerX, y);
      });
    });

    if (spoiler.creditsFadeProgress < 1) {
      const promptPresence =
        clamp((effect.age - effect.restartPromptAt) / 1.4, 0, 1) * creditsAlpha;
      const promptPulse = 0.9 + Math.sin(state.time * 5.8) * 0.1;
      const promptBottomY = state.viewport.height - 26;
      const promptMidY = state.viewport.height * 0.58;
      const promptTrailY = startY + totalHeight + 84;
      const promptY = Math.min(
        promptBottomY,
        Math.max(promptMidY, promptTrailY),
      );
      ctx.shadowColor = toRgba("#ff8fe7", promptPresence * 0.44 * promptPulse);
      ctx.shadowBlur = 14 + promptPulse * 8;
      ctx.fillStyle = toRgba(
        "#ffe8b2",
        promptPresence * (0.78 + promptPulse * 0.22),
      );
      ctx.font = `700 ${(12 + promptPulse * 1.6).toFixed(2)}px "Silkscreen", monospace`;
      ctx.fillText("PRESS ESC TO RESTART", centerX, promptY);
    }

    drawReeanaEndingSpoiler(effect, spoiler);
    ctx.restore();
  }

  function getPlayerDefeatSummary() {
    if (isRailStage()) {
      return `You reached ${Math.round(getStageProgress() * 100)}% of the forest road with ${state.score} points.`;
    }
    return `You reached wave ${state.wave} with ${state.score} points.`;
  }

  function drawDefeatPrompt() {
    if (state.phase !== "defeat") {
      return;
    }

    const centerX = state.viewport.width / 2;
    const centerY = state.viewport.height / 2;
    const glowRadius = Math.max(state.viewport.width * 0.34, 260);
    const titleSize = clamp(state.viewport.width * 0.078, 42, 82);
    const summaryWidth = Math.min(state.viewport.width * 0.64, 560);
    const pulse = 0.86 + Math.sin(state.time * 3.4) * 0.08;
    const promptPulse = 0.8 + Math.sin(state.time * 5.4) * 0.18;
    const summaryLines = wrapCanvasText(ctx, getPlayerDefeatSummary(), summaryWidth);
    const summaryStartY = centerY + 26;

    ctx.save();
    ctx.fillStyle = "rgba(8, 2, 10, 0.52)";
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    const glow = ctx.createRadialGradient(
      centerX,
      centerY - 22,
      24,
      centerX,
      centerY - 22,
      glowRadius,
    );
    glow.addColorStop(0, "rgba(176, 38, 82, 0.26)");
    glow.addColorStop(0.45, "rgba(80, 12, 46, 0.18)");
    glow.addColorStop(1, "rgba(10, 2, 12, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, state.viewport.width, state.viewport.height);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(255, 194, 217, 0.8)";
    ctx.font = '700 12px "Silkscreen", monospace';
    ctx.fillText("THE HUNT ENDS HERE", centerX, centerY - 92);

    ctx.lineWidth = 8;
    ctx.strokeStyle = "rgba(26, 4, 12, 0.88)";
    ctx.shadowColor = "rgba(255, 76, 150, 0.32)";
    ctx.shadowBlur = 22;
    ctx.font = `700 ${titleSize}px "Cinzel", serif`;
    ctx.strokeText("YOU PERISHED", centerX, centerY - 20);
    ctx.fillStyle = toRgba("#ffe0d5", pulse);
    ctx.fillText("YOU PERISHED", centerX, centerY - 20);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(238, 232, 236, 0.84)";
    ctx.font = '600 17px "Manrope", sans-serif';
    summaryLines.slice(0, 3).forEach((line, index) => {
      ctx.fillText(line, centerX, summaryStartY + index * 24);
    });

    ctx.fillStyle = toRgba("#fff0d6", promptPulse);
    ctx.font = '700 13px "Silkscreen", monospace';
    ctx.fillText(
      "PRESS ESC TO RESTART",
      centerX,
      summaryStartY + summaryLines.slice(0, 3).length * 24 + 34,
    );
    ctx.restore();
  }

  function render() {
    const uiShake = state.uiShake * 16;
    const uiShakeX = uiShake ? (Math.random() - 0.5) * uiShake : 0;
    const uiShakeY = uiShake ? (Math.random() - 0.5) * uiShake : 0;
    syncUiShake(uiShakeX, uiShakeY);
    const shake = state.cameraShake * 12;
    const shakeX = shake ? (Math.random() - 0.5) * shake : 0;
    const shakeY = shake ? (Math.random() - 0.5) * shake : 0;
    const dialogueEffect = getDialogueSceneEffect();
    const reeanaBaseIntro = getReeanaBaseIntroEffect();
    const reeanaEndingVictory = getReeanaEndingVictoryEffect();
    const reeanaTransformationBurstState =
      getReeanaTransformationBurstState(dialogueEffect);
    const dialogueActive = Boolean(dialogueEffect);
    const showWorldDuringDialogue = Boolean(dialogueEffect?.showWorldDuringDialogue);
    const showFog =
      state.phase !== "intro" &&
      state.phase !== "select" &&
      (
        !dialogueActive ||
        showWorldDuringDialogue ||
        Boolean(reeanaTransformationBurstState)
      );
    state.cameraShake = Math.max(0, state.cameraShake - 0.05);
    state.uiShake = Math.max(0, state.uiShake - 0.06);

    ctx.save();
    ctx.translate(shakeX, shakeY);

    drawBackground();
    drawFloor();
    drawPillars();
    ctx.restore();

    drawSpecialCutIns();

    ctx.save();
    ctx.translate(shakeX, shakeY);
    if (!dialogueActive || showWorldDuringDialogue) {
      drawGroundEffects();
    }

    const drawables = [];
    if ((!dialogueActive || showWorldDuringDialogue) && state.player) {
      drawables.push({
        sort: getDrawSortValue(state.player.x, state.player.y),
        draw: () => drawActor(state.player),
      });
    }
    if (!dialogueActive || showWorldDuringDialogue) {
      state.collectibles.forEach((collectible) => {
        drawables.push({
          sort: getDrawSortValue(collectible.x, collectible.y) - 0.02,
          draw: () => drawCollectible(collectible),
        });
      });
      if (reeanaEndingVictory?.actor) {
        drawables.push({
          sort: getDrawSortValue(
            reeanaEndingVictory.actor.x,
            reeanaEndingVictory.actor.y,
          ),
          draw: () => drawReeanaEndingVictoryActor(reeanaEndingVictory),
        });
      }
      if (reeanaBaseIntro?.actor) {
        drawables.push({
          sort: getDrawSortValue(
            reeanaBaseIntro.actor.x,
            reeanaBaseIntro.actor.y,
          ),
          draw: () => drawActor(reeanaBaseIntro.actor),
        });
      }
      state.enemies.forEach((enemy) => {
        if (dialogueActive && showWorldDuringDialogue && enemy.defKey === "reeanaZu") {
          return;
        }
        drawables.push({
          sort: getDrawSortValue(enemy.x, enemy.y),
          draw: () => drawActor(enemy),
        });
      });
      state.projectiles.forEach((projectile) => {
        drawables.push({
          sort: getDrawSortValue(projectile.x, projectile.y) + 0.05,
          draw: () => drawProjectile(projectile),
        });
      });
    }
    drawables.sort((a, b) => a.sort - b.sort);
    drawables.forEach((item) => item.draw());

    if (!dialogueActive && reeanaEndingVictory) {
      drawReeanaEndingSpeechBubble(reeanaEndingVictory);
    }

    if (!dialogueActive || showWorldDuringDialogue) {
      drawOverlayEffects();
      drawParticles();
      if (!dialogueActive) {
        state.enemies.forEach((enemy) => drawEnemyHealthBar(enemy));
      }
    }
    drawBanner();
    ctx.restore();
    renderFogOverlay(
      shakeX,
      shakeY,
      showFog,
      reeanaTransformationBurstState,
    );
    drawRailAdvancePrompt();
    drawReeanaEndingVictoryFlash(reeanaEndingVictory, shakeX, shakeY);
    drawDialogueScene();
    drawDefeatPrompt();
    drawReeanaEndingCredits(reeanaEndingVictory);
    renderSelectionPreviews();
  }

  function tick(timestamp) {
    if (!state.lastFrame) {
      state.lastFrame = timestamp;
    }
    const dt = Math.min(0.033, (timestamp - state.lastFrame) / 1000);
    state.lastFrame = timestamp;
    state.time += dt;

    updateInput(dt);
    updatePlayer(dt);
    updateStage(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateEffects(dt);
    updateCollectibles(dt);
    updateParticles(dt);
    updateSpawning(dt);
    updateHud();
    render();

    window.requestAnimationFrame(tick);
  }

  function setInput(name, active) {
    state.input[name] = active;
    const button = touchButtons.find((item) => item.dataset.input === name);
    if (button) {
      button.classList.toggle("active", active);
    }
  }

  function attachInputs() {
    const keyMap = {
      KeyW: "up",
      ArrowUp: "up",
      KeyA: "left",
      ArrowLeft: "left",
      KeyS: "down",
      ArrowDown: "down",
      KeyD: "right",
      ArrowRight: "right",
      Space: "jump",
      KeyF: "attack",
      KeyE: "special",
      KeyQ: "transform",
      ShiftLeft: "transform",
      ShiftRight: "transform",
    };

    window.addEventListener("keydown", (event) => {
      if (event.code === "Escape" && state.phase === "intro") {
        event.preventDefault();
        closeIntroModal();
        return;
      }

      if (event.code === "Enter" && state.phase === "select") {
        event.preventDefault();
        unlockAudio();
        resetRun(state.selectedClass);
        return;
      }

      if (event.code === "Escape") {
        if (
          state.phase !== "playing" &&
          state.phase !== "dialogue" &&
          state.phase !== "victory" &&
          state.phase !== "defeat"
        ) {
          return;
        }
        event.preventDefault();
        unlockAudio();
        resetRun(state.selectedClass);
        return;
      }

      if (isDialogueSceneActive() && isDialogueAdvanceKey(event)) {
        event.preventDefault();
        unlockAudio();
        advanceDialogueScene();
        return;
      }

      if (state.phase !== "playing") {
        return;
      }

      const input = keyMap[event.code];
      if (input) {
        event.preventDefault();
        unlockAudio();
        setInput(input, true);
      }
    });

    window.addEventListener("keyup", (event) => {
      const input = keyMap[event.code];
      if (input) {
        event.preventDefault();
        setInput(input, false);
      }
    });

    touchButtons.forEach((button) => {
      const input = button.dataset.input;
      const engage = (event) => {
        event.preventDefault();
        unlockAudio();
        setInput(input, true);
      };
      const release = (event) => {
        event.preventDefault();
        setInput(input, false);
      };
      button.addEventListener("pointerdown", engage);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointerleave", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("contextmenu", (event) => event.preventDefault());
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (isDialogueSceneActive()) {
        event.preventDefault();
        unlockAudio();
        advanceDialogueScene();
        return;
      }

      if (event.pointerType !== "mouse") {
        return;
      }
      handleCanvasBasicAttack(event);
    });
  }

  function attachUi() {
    introCloseButton.addEventListener("click", closeIntroModal);
    introContinueButton.addEventListener("click", closeIntroModal);

    startButton.addEventListener("click", () => {
      unlockAudio();
      resetRun(state.selectedClass);
    });

    cutsceneDebugButton.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });

    cutsceneDebugButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      unlockAudio();
      startDebugScene("reeana-dialogue", { syncUrl: true });
    });

    fogToggleButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!state.visuals.webglReady) {
        return;
      }
      setGlEffectsEnabled(!state.visuals.glEffectsEnabled);
    });

  }

  function init() {
    renderClassCards();
    renderSelectedSummary();
    initFogRenderer();
    syncUiState();
    updateHud();
    resizeCanvas();
    attachInputs();
    attachUi();
    attachPageLifecycle();
    render();
    preloadAssets()
      .then(() => {
        startBootDebugScene();
      })
      .catch((error) => {
        console.error(error);
      });
    preloadAudio();
    window.addEventListener("resize", resizeCanvas);
    window.requestAnimationFrame(tick);
  }

  init();
})();
