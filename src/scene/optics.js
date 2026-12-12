import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Gather nearby visible radiance and integrate sunlight through the actual canopy
// shadow map. Run these samples at lower resolution than the printed field notes.
const lighting = `
  varying vec2 vUv;
  uniform sampler2D frame, depth;
  uniform highp sampler2DShadow canopy;
  uniform mat4 unproject, toShadow;
  uniform vec3 sunDir, tint;
  uniform bool bounce, shafts, flashlight;
  uniform int steps;

  vec3 positionAt(vec2 uv) {
    vec4 p = unproject * vec4(uv * 2. - 1., texture2D(depth, uv).r * 2. - 1., 1.);
    return p.xyz / p.w;
  }

  void main() {
    vec3 p = positionAt(vUv);
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    vec3 indirect = vec3(0.);
    float blocked = 0.;
    if (bounce && -p.z < 45.) {
      float angle = noise * 6.283;
      vec2 ray = vec2(cos(angle), sin(angle));
      vec2 radius = vec2(unproject[1][1] / unproject[0][0], 1.) * min(.24, .72 / -p.z);
      for (int i = 0; i < 12; i++) {
        ray = mat2(-.737, .676, -.676, -.737) * ray;
        vec2 q = vUv + ray * radius * ((float(i) + .6) / 12.);
        vec3 delta = positionAt(q) - p;
        float weight = max(0., dot(n, delta) / max(length(delta), .01) - .07)
                     / (1. + dot(delta, delta) * 1.4);
        indirect += min(texture2D(frame, q).rgb, vec3(4.)) * weight;
        blocked += weight;
      }
      indirect *= .19;
    }

    if (shafts) {
      float distanceToSurface = min(length(p), 36.);
      vec3 dir = normalize(p);
      vec3 origin = toShadow[3].xyz;
      vec3 stride = mat3(toShadow) * dir * distanceToSurface / float(steps);
      float lit = 0.;
      for (int i = 0; i < steps; ++i) {
        vec3 s = origin + stride * (float(i) + noise);
        lit += texture(canopy, s);
      }
      float facing = max(dot(dir, sunDir), 0.);
      float scatter = (.0007 + .006 * pow(facing, 8.)) * distanceToSurface;
      float sunlight = lit / float(steps);
      indirect += tint * (sunlight * scatter + pow(facing, 120.) * .22 * sunlight);
      if (flashlight) {
        float cone = smoothstep(.92, 1., -dir.z);
        indirect += vec3(.035, .045, .057) * cone * (1. - exp(-distanceToSurface * .24));
      }
    }
    gl_FragColor = vec4(indirect, 1. - blocked * .09);
  }`;

const develop = `
  varying vec2 vUv;
  uniform sampler2D frame, illumination;
  uniform float lens, sharpness;
  uniform vec2 pixel;
  uniform bool hdr;
  void main() {
    vec2 p = vUv * 2. - 1.;
    float r2 = dot(p, p);
    vec2 uv = .5 + .5 * p * (1. + lens * .08 * (r2 - 1.));
    vec3 base = texture2D(frame, uv).rgb;
    vec2 fringe = lens * .0012 * p * r2;
    base.r = texture2D(frame, uv + fringe).r;
    base.b = texture2D(frame, uv - fringe).b;
    vec3 blur = (texture2D(frame, uv + vec2(pixel.x, 0.)).rgb
               + texture2D(frame, uv - vec2(pixel.x, 0.)).rgb
               + texture2D(frame, uv + vec2(0., pixel.y)).rgb
               + texture2D(frame, uv - vec2(0., pixel.y)).rgb) * .25;
    vec4 light = texture2D(illumination, uv);
    vec3 color = base * light.a + light.rgb + sharpness * clamp(base - blur, -.35 * base, vec3(.15));
    color *= 1. - lens * .22 * r2;
    vec2 rim = abs(uv - .5) - (.5 - lens * .036);
    float edge = length(max(rim, 0.)) + min(max(rim.x, rim.y), 0.) - lens * .036;
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5;
    color *= (1. + grain * .095 * lens) * (1. - smoothstep(-.005, .0, edge));
    if (hdr) {
      // Encode two stops of peak range for the extended-range presentation canvas.
      gl_FragColor = vec4(sqrt(clamp(color * toneMappingExposure * .25, 0., 1.)), 1.);
    } else {
      gl_FragColor = vec4(max(color, 0.), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  }`;

// One mirrored view for all the shallow pools of meltwater.
function meltwater(groundNormal) {
  const geometry = new THREE.PlaneGeometry(14, 16);
  const water = new Reflector(geometry, {
    textureWidth: 512, textureHeight: 512, multisample: 0,
    shader: {
      ...Reflector.ReflectorShader,
      vertexShader: `
        varying vec2 groundUV;
        varying vec4 projected;
        uniform mat4 textureMatrix;
        void main() {
          groundUV = position.xy;
          projected = textureMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 groundUV;
        varying vec4 projected;
        uniform sampler2D tDiffuse, ripple;
        void main() {
          vec2 p = groundUV;
          vec2 grain = texture2D(ripple, p * .37).rg - .5;
          p += .09 * sin(p.yx * 11.) + grain * .55;
          float bank = min(length((p - vec2(1.7, -1.15)) * vec2(.68, 1.8)),
                           length((p - vec2(-1.9, -1.9)) * vec2(.91, 2.2)));
          bank = min(bank, length((p - vec2(3.35, 5.4)) * vec2(1.35, .66)));
          if (bank > 1.) discard;
          vec2 uv = projected.xy / projected.w + grain * .016;
          gl_FragColor = vec4(texture2D(tDiffuse, uv).rgb * vec3(.7,.82,.9), .78 * (1. - smoothstep(.67, 1., bank)));
        }`
    }
  });
  water.material.uniforms.ripple = { value: groundNormal };
  water.material.transparent = true;
  water.material.depthWrite = false;
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, .008, -4);
  return water;
}

export function createOptics({ renderer, scene, camera, sun, groundNormal, coarse }) {
  const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const frame = new THREE.WebGLRenderTarget(1, 1, { type, depthTexture: new THREE.DepthTexture(1, 1) });
  const illumination = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
  const water = groundNormal && type === THREE.HalfFloatType ? meltwater(groundNormal) : null;
  if (water) scene.add(water);
  const torch = new THREE.SpotLight('#e0efff', 0, 32, .42, .75, 1.65);
  torch.position.set(.16, -.13, -.1);
  torch.target.position.set(0, 0, -7);
  torch.castShadow = true;
  torch.shadow.normalBias = .012;
  torch.shadow.camera.near = .12;
  camera.add(torch, torch.target);
  scene.add(camera);

  const uniforms = {
    frame: { value: frame.texture }, depth: { value: frame.depthTexture },
    illumination: { value: illumination.texture }, canopy: { value: null },
    unproject: { value: camera.projectionMatrixInverse }, toShadow: { value: new THREE.Matrix4() },
    sunDir: { value: new THREE.Vector3() }, tint: { value: new THREE.Color() },
    pixel: { value: new THREE.Vector2() }, steps: { value: 24 },
    lens: { value: .65 }, sharpness: { value: .65 }, hdr: { value: false },
    bounce: { value: true }, shafts: { value: true }, flashlight: { value: false }
  };
  const pass = fragmentShader => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false
  });
  const light = pass(lighting), output = pass(develop);
  const quad = new FullScreenQuad(light);
  let quality = 'balanced';

  function resize() {
    const width = renderer.domElement.clientWidth || innerWidth;
    const height = renderer.domElement.clientHeight || innerHeight;
    const ratio = { low: .7, balanced: Math.min(devicePixelRatio, coarse ? 1.15 : 1.45),
      native: devicePixelRatio, ultra: Math.max(1.5, devicePixelRatio * 1.25) }[quality];
    const max = renderer.capabilities.maxTextureSize;
    const budget = coarse ? 4200000 : 10000000;
    renderer.setDrawingBufferSize(width, height, Math.min(ratio, Math.sqrt(budget / (width * height)), max / Math.max(width, height)));
    const { width: w, height: h } = renderer.domElement;
    const samples = !coarse && quality !== 'low' && w * h < 3000000 ? 2 : 0;
    if (frame.samples !== samples) {
      frame.dispose();
      frame.samples = samples;
    }
    frame.setSize(w, h);
    const scale = { low: .25, balanced: .45, native: .5, ultra: .65 }[quality];
    illumination.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
    water?.getRenderTarget().setSize(Math.ceil(w * scale), Math.ceil(h * scale));
    uniforms.steps.value = { low: 12, balanced: 28, native: 36, ultra: 56 }[quality];
    uniforms.pixel.value.set(1 / w, 1 / h);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  return {
    resize,
    configure(settings) {
      renderer.toneMappingExposure = .98 * 2 ** settings.exposure;
      uniforms.lens.value = settings.lens;
      uniforms.sharpness.value = settings.sharpness;
      uniforms.bounce.value = settings.gi;
      uniforms.shafts.value = settings.shafts;
      uniforms.flashlight.value = settings.torch;
      torch.intensity = settings.torch ? 90 : 0;
      torch.shadow.autoUpdate = settings.torch;
      if (water) water.visible = settings.reflections;
      scene.environmentIntensity = settings.reflections ? .32 : 0;
      camera.fov = 66 + settings.lens * 11;
      camera.updateProjectionMatrix();
      if (quality !== settings.quality) {
        quality = settings.quality;
        resize();
      }
    },
    // Keep click targets aligned with the barrel distortion above.
    undistort(pointer) {
      return pointer.multiplyScalar(1 + uniforms.lens.value * .08 * (pointer.lengthSq() - 1));
    },
    render(hdr) {
      renderer.setRenderTarget(frame);
      renderer.render(scene, camera);
      uniforms.canopy.value = sun.shadow.map.depthTexture;
      uniforms.toShadow.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld);
      uniforms.sunDir.value.subVectors(sun.position, sun.target.position).transformDirection(camera.matrixWorldInverse);
      uniforms.tint.value.copy(sun.color).multiplyScalar(sun.intensity * .5);
      uniforms.hdr.value = hdr;
      renderer.setRenderTarget(illumination);
      quad.material = light;
      quad.render(renderer);
      renderer.setRenderTarget(null);
      quad.material = output;
      quad.render(renderer);
    },
    dispose() {
      water?.geometry.dispose();
      water?.dispose();
      torch.shadow.dispose();
      frame.dispose();
      illumination.dispose();
      light.dispose();
      output.dispose();
      quad.dispose();
    }
  };
}
