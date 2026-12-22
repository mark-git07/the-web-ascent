import * as THREE from './vendor/three.module.js';

// Draw the flames and embers together on a camera-facing plane. The origin
// stays between the logs while the tips bend with the rising hot air.
export function createFlameMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      uniform float strength;
      varying vec2 p;
      void main() {
        p = position.xy + vec2(0.0, 0.28);
        vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        center.xy += vec2(p.x, p.y * mix(0.18, 1.0, strength));
        gl_Position = projectionMatrix * center;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float strength;
      varying vec2 p;

      float flame(float base, float width, float height, float phase) {
        float t = time * (8.0 + phase) + phase;
        float h = max(p.y, 0.0) / (height * (1.0 + 0.14 * sin(t) + 0.09 * sin(t * 1.63)));
        float bend = 0.047 * sin(9.0 * p.y - t) + 0.026 * sin(19.0 * p.y - 1.4 * t);
        float x = p.x - base - h * bend;
        float radius = width * (1.0 - h) * (0.85 + 0.28 * sin(5.0 * h));
        return (radius - abs(x)) / width;
      }

      void main() {
        float heat = max(flame(-0.095, 0.078, 0.28, 2.3), flame(0.09, 0.068, 0.32, 4.7));
        heat = max(heat, flame(0.0, 0.11, 0.44, 0.0));
        float body = smoothstep(-0.22, 0.08, heat) * smoothstep(-0.06, 0.025, p.y);
        float core = smoothstep(0.02, 0.7, heat) * (1.0 - smoothstep(0.1, 0.38, p.y));
        vec3 color = mix(vec3(1.0, 0.075, 0.002), vec3(1.0, 0.85, 0.24), core);
        vec2 glow = (p - vec2(0.0, 0.14)) * vec2(4.7, 3.8);
        float alpha = max(body, 0.38 * exp(-dot(glow, glow)));

        for (int i = 0; i < 4; i++) {
          float seed = float(i);
          float age = fract(time * (0.85 + 0.12 * seed) + seed * 0.37);
          vec2 spark = vec2(0.13 * sin(4.0 * age + seed * 2.4), 0.19 + age * 0.56);
          float d = length((p - spark) * vec2(1.0, 0.64));
          float ember = (1.0 - smoothstep(0.004, 0.023, d)) * (1.0 - smoothstep(0.55, 1.0, age));
          color = mix(color, vec3(1.0, 0.58, 0.08), ember);
          alpha = max(alpha, ember);
        }
        gl_FragColor = vec4(color, alpha * strength);
        #include <colorspace_fragment>
      }
    `,
  });
}
