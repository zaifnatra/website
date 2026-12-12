// WebGL's default framebuffer is SDR. Only create a second presentation surface
// on request, and only when the browser accepts extended tone mapping.
export async function createHDR(source, onLost) {
  const view = document.createElement('canvas');
  view.id = 'hdr-view';
  view.setAttribute('aria-hidden', 'true');
  const context = view.getContext('webgpu');
  const adapter = await navigator.gpu.requestAdapter();
  if (!context?.getConfiguration || !adapter) throw new Error('HDR unavailable');
  const device = await adapter.requestDevice();
  const format = 'rgba16float';
  context.configure({ device, format, toneMapping: { mode: 'extended' } });
  if (context.getConfiguration()?.toneMapping?.mode !== 'extended') {
    context.unconfigure();
    device.destroy();
    throw new Error('Extended output unavailable');
  }
  const module = device.createShaderModule({ code: `
    @group(0) @binding(0) var photo: texture_2d<f32>;
    @vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
      let xy = array(vec2f(-1,-1), vec2f(3,-1), vec2f(-1,3));
      return vec4f(xy[i], 0, 1);
    }
    @fragment fn fragment(@builtin(position) p: vec4f) -> @location(0) vec4f {
      let encoded = textureLoad(photo, vec2i(p.xy), 0).rgb;
      let linear = 4. * encoded * encoded;
      let curved = linear * (1. + linear / 8.) / (1. + .45 * linear);
      return vec4f(select(curved * 12.92, 1.055 * pow(curved, vec3f(1./2.4)) - .055, curved > vec3f(.0031308)), 1);
    }` });
  const pipeline = device.createRenderPipeline({
    layout: 'auto', vertex: { module, entryPoint: 'vertex' },
    fragment: { module, entryPoint: 'fragment', targets: [{ format }] }
  });
  let texture, group;
  source.after(view);
  device.lost.then(() => { if (view.isConnected) onLost(); });
  return {
    present() {
      if (!texture || view.width !== source.width || view.height !== source.height) {
        texture?.destroy();
        view.width = source.width;
        view.height = source.height;
        texture = device.createTexture({
          size: [view.width, view.height], format: 'rgba8unorm',
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
        });
        group = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }]
        });
      }
      device.queue.copyExternalImageToTexture({ source }, { texture }, [view.width, view.height]);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({ colorAttachments: [{
        view: context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store'
      }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    dispose() {
      view.remove();
      context.unconfigure();
      device.destroy();
    }
  };
}
