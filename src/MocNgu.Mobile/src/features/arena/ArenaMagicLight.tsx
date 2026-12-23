/* eslint-disable react/no-unknown-property -- React Three Fiber shader properties. */
import React, { useMemo } from 'react';
import { Color } from 'three';

const vertexShader = `
  varying vec2 coords;
  void main() {
    coords = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 coords;
  uniform vec3 aura;
  uniform vec3 core;
  uniform float kind;

  void main() {
    vec2 p = coords * 2.0 - 1.0;
    float radius = length(p);
    float light;
    float hot;
    if (kind < 0.5) {
      float x = coords.x;
      float y = p.y - 0.09 * sin(x * 9.0);
      float spread = 0.15 + 0.68 * pow(x, 1.55);
      float band = exp(-6.0 * pow(y / spread, 2.0));
      float thread = exp(-55.0 * pow(y - 0.54 * x * sin(8.0 * x), 2.0));
      float outer = exp(-36.0 * pow(y + 0.45 * x * sin(8.5 * x + 0.6), 2.0));
      float ends = smoothstep(0.0, 0.24, x) * (1.0 - smoothstep(0.76, 1.0, x));
      hot = exp(-42.0 * pow(y / spread, 2.0)) * ends;
      light = min(1.0, (band * 0.93 + thread * 0.29 + outer * 0.30) * ends);
    } else if (kind < 1.5) {
      float angle = atan(p.y, p.x + 0.0001);
      float spoke = pow(abs(sin(angle * 5.0 + 0.23)), 20.0);
      float wisp = pow(abs(sin(angle * 8.0 - 0.55)), 30.0);
      float haze = exp(-7.0 * radius * radius);
      float edge = 1.0 - smoothstep(0.25, 1.0, radius);
      hot = exp(-15.0 * radius * radius) + max(spoke, wisp * 0.6) * edge;
      light = min(1.0, haze * 0.58 + hot * 0.91) * (1.0 - smoothstep(0.88, 1.0, radius));
    } else {
      light = 0.76 * exp(-5.0 * radius * radius) * (1.0 - smoothstep(0.68, 1.0, radius));
      hot = 0.48 * exp(-12.0 * radius * radius);
    }
    gl_FragColor = vec4(mix(aura, core, min(1.0, hot)), light);
    #include <colorspace_fragment>
  }
`;

const kinds = { trail: 0, burst: 1, halo: 2 };

export function ArenaMagicLight({ kind, aura, core }: {
  kind: keyof typeof kinds;
  aura: string;
  core: string;
}) {
  const uniforms = useMemo(() => ({
    kind: { value: kinds[kind] },
    aura: { value: new Color(aura) },
    core: { value: new Color(core) },
  }), [kind, aura, core]);

  return (
    <shaderMaterial
      vertexShader={vertexShader}
      fragmentShader={fragmentShader}
      uniforms={uniforms}
      transparent
      depthWrite={false}
      toneMapped={false}
    />
  );
}
