import { useEffect, useRef, useState, type RefObject } from 'react'
import type { AssistantOrbState } from './types'

interface GpuCompilationMessage {
  type: 'error' | 'warning' | 'info'
}

interface GpuShaderModule {
  getCompilationInfo?: () => Promise<{ messages: readonly GpuCompilationMessage[] }>
}

interface GpuCanvasContext {
  configure: (config: { device: GpuDevice; format: string; alphaMode: 'premultiplied' | 'opaque' }) => void
  getCurrentTexture: () => { createView: () => unknown }
}

interface GpuCommandEncoder {
  beginRenderPass: (desc: {
    colorAttachments: Array<{
      view: unknown
      clearValue: { r: number; g: number; b: number; a: number }
      loadOp: 'clear' | 'load'
      storeOp: 'store' | 'discard'
    }>
  }) => {
    setPipeline: (pipeline: unknown) => void
    setBindGroup: (index: number, group: unknown) => void
    draw: (vertexCount: number) => void
    end: () => void
  }
  finish: () => unknown
}

interface GpuDevice {
  queue: {
    writeBuffer: (buffer: unknown, offset: number, data: ArrayBufferView) => void
    submit: (commands: unknown[]) => void
  }
  createShaderModule: (desc: { code: string }) => GpuShaderModule
  createBuffer: (desc: { size: number; usage: number }) => unknown
  createRenderPipeline: (desc: Record<string, unknown>) => { getBindGroupLayout: (index: number) => unknown }
  createBindGroup: (desc: { layout: unknown; entries: Array<{ binding: number; resource: { buffer: unknown } }> }) => unknown
  createCommandEncoder: () => GpuCommandEncoder
  pushErrorScope?: (filter: 'validation' | 'out-of-memory' | 'internal') => void
  popErrorScope?: () => Promise<unknown>
  destroy?: () => void
}

interface GpuAdapter {
  requestDevice: () => Promise<GpuDevice>
}

interface WebGpuApi {
  requestAdapter: (options?: { powerPreference?: 'low-power' | 'high-performance' }) => Promise<GpuAdapter | null>
  getPreferredCanvasFormat: () => string
}

const GPU_BUFFER_USAGE_UNIFORM = 0x0040
const GPU_BUFFER_USAGE_COPY_DST = 0x0008

const EYE_GLASS_WGSL = /* wgsl */ `
struct Uniforms {
  params: vec4<f32>,    // x: time, y: stateCode, z: speed, w: pupilScale
  eyeShape: vec4<f32>,  // x: lidOpen, y: gazeX, z: gazeY, w: irisSaturation
  colorIris: vec4<f32>, // #1E6B2E base emerald
  colorLime: vec4<f32>, // #8DC63F luminous lime
  colorGold: vec4<f32>, // #E0A800 accent gold
  colorRim: vec4<f32>,  // outer glass refraction tint
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) idx: u32) -> VsOut {
  var coords = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  let p = coords[idx];
  var out: VsOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = p * 0.5 + 0.5;
  return out;
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  // UV Y goes 0 (bottom) to 1 (top) in clip-space mapping; flip Y so -1 is top
  let p = vec2<f32>((in.uv.x - 0.5) * 2.0, (0.5 - in.uv.y) * 2.0);
  let dist = length(p);
  let alpha = 1.0 - smoothstep(0.95, 0.99, dist);
  if (alpha <= 0.001) {
    return vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }

  let t = u.params.x;
  let state = u.params.y;

  // Crystal-clear optical glass sphere base
  let sphereHighlight = 1.0 - smoothstep(0.0, 0.85, length(p - vec2<f32>(-0.28, -0.32)));
  var glass = mix(vec3<f32>(0.91, 0.96, 0.91), vec3<f32>(0.995, 1.0, 0.995), sphereHighlight);
  let rimGrad = smoothstep(0.70, 0.96, dist);
  glass = mix(glass, u.colorRim.rgb, rimGrad * 0.34);

  // Subtle periodic blink in idle (state == 0)
  var blink = 1.0;
  if (state < 0.5) {
    let phase = fract(t * 0.19);
    if (phase > 0.93) {
      let bt = (phase - 0.93) / 0.07;
      blink = 1.0 - sin(bt * 3.1415926) * 0.86;
    }
  }

  // Almond eye aperture centered in the crystal sphere
  let ex = p.x / 0.84;
  let lidOpen = u.eyeShape.x * blink;
  let upperLid = -(1.0 - ex * ex) * lidOpen;
  let lowerLid = (1.0 - ex * ex) * max(lidOpen, 0.36);

  // For offline (state == 5), upper lid droops softly across the top of the eye
  var topBound = upperLid;
  if (state > 4.5) {
    topBound = mix(upperLid, 0.04, 0.68);
  }

  let inX = 1.0 - smoothstep(0.96, 1.0, abs(ex));
  let aboveTop = smoothstep(topBound - 0.035, topBound + 0.035, p.y);
  let belowBottom = 1.0 - smoothstep(lowerLid - 0.035, lowerLid + 0.035, p.y);
  let eyeMask = inX * aboveTop * belowBottom;

  var col = glass;

  if (eyeMask > 0.001) {
    // Bright luminous sclera with subtle upper-lid depth shadow
    let lidShadow = smoothstep(topBound, topBound + 0.16, p.y);
    var eyeCol = mix(vec3<f32>(0.83, 0.89, 0.84), vec3<f32>(0.99, 1.0, 0.985), lidShadow);

    let gaze = vec2<f32>(u.eyeShape.y, u.eyeShape.z);
    let ip = p - gaze;
    let iDist = length(ip);
    let iAngle = atan2(ip.y, ip.x);

    // Iris radius 0.45 inside crystal sphere
    let irisRadius = 0.45;
    let irisEdge = 1.0 - smoothstep(irisRadius - 0.03, irisRadius, iDist);
    if (irisEdge > 0.001) {
      let rNorm = clamp(iDist / irisRadius, 0.0, 1.0);
      let fibers = sin(iAngle * 18.0 + t * u.params.z * 0.35) * 0.5 + 0.5;
      let fineFibers = cos(iAngle * 34.0 - t * 0.4) * 0.5 + 0.5;

      // Vivid radial iris gradient: luminous inner lime -> emerald -> crisp limbal ring
      var irisCol = mix(u.colorLime.rgb, u.colorIris.rgb, smoothstep(0.32, 0.82, rNorm));
      irisCol = mix(irisCol, u.colorLime.rgb * 1.08, fibers * 0.24 * (1.0 - rNorm * 0.5));
      irisCol = mix(irisCol, u.colorIris.rgb * 0.72, fineFibers * 0.16);

      // Golden collarette ring around pupil
      let collarette = exp(-pow((rNorm - 0.52) * 8.5, 2.0));
      irisCol = mix(irisCol, u.colorGold.rgb, collarette * 0.78);

      // Crisp dark limbal edge
      let limbus = smoothstep(0.84, 0.99, rNorm);
      irisCol = mix(irisCol, u.colorIris.rgb * 0.42, limbus * 0.85);

      // Deep crisp pupil
      let pupilR = 0.21 * u.params.w;
      let pupilMask = 1.0 - smoothstep(pupilR - 0.02, pupilR + 0.015, iDist);
      let pupilRim = exp(-pow((iDist - pupilR) * 38.0, 2.0));
      irisCol = mix(irisCol, u.colorGold.rgb * 0.95, pupilRim * 0.45);
      irisCol = mix(irisCol, vec3<f32>(0.028, 0.075, 0.045), pupilMask);

      eyeCol = mix(eyeCol, irisCol, irisEdge);
    }

    // Crisp almond eyelid outline
    let topLine = exp(-pow((p.y - topBound) * 32.0, 2.0)) * inX;
    let botLine = exp(-pow((p.y - lowerLid) * 36.0, 2.0)) * inX;
    eyeCol = mix(eyeCol, u.colorRim.rgb * 0.75, clamp(topLine * 0.55 + botLine * 0.3, 0.0, 0.65));

    col = mix(col, eyeCol, eyeMask);
  }

  // Corneal & dome crystal specular highlights (layered above the eye)
  let gazePos = vec2<f32>(u.eyeShape.y, u.eyeShape.z);
  let catchMain = 1.0 - smoothstep(0.05, 0.13, length(p - (gazePos + vec2<f32>(-0.14, -0.15))));
  let catchSub = 1.0 - smoothstep(0.02, 0.065, length(p - (gazePos + vec2<f32>(0.15, 0.15))));
  let domeArcDist = abs(length(p - vec2<f32>(0.0, 0.16)) - 0.78);
  let domeArc = (1.0 - smoothstep(0.0, 0.09, domeArcDist)) * smoothstep(-0.2, -0.78, p.y) * 0.52;

  col = mix(col, vec3<f32>(1.0, 1.0, 1.0), clamp(catchMain * 0.95 + catchSub * 0.65 + domeArc, 0.0, 0.98));

  // Outer crystal bezel rim
  let outerRing = smoothstep(0.89, 0.95, dist) * (1.0 - smoothstep(0.95, 0.99, dist));
  col = mix(col, u.colorRim.rgb, outerRing * 0.58);

  return vec4<f32>(col * alpha, alpha);
}
`

interface OrbShaderTarget {
  code: number
  speed: number
  pupilScale: number
  lidOpen: number
  gazeX: number
  gazeY: number
  iris: [number, number, number, number]
  lime: [number, number, number, number]
  gold: [number, number, number, number]
  rim: [number, number, number, number]
}

function stateTarget(state: AssistantOrbState, t: number): OrbShaderTarget {
  switch (state) {
    case 'listening':
      return {
        code: 1,
        speed: 2.2,
        pupilScale: 1.18 + Math.sin(t * 4.0) * 0.05,
        lidOpen: 0.60,
        gazeX: 0,
        gazeY: -0.02,
        iris: [0.118, 0.42, 0.18, 1],     // #1E6B2E
        lime: [0.553, 0.776, 0.247, 1],   // #8DC63F
        gold: [0.878, 0.659, 0.0, 1],     // #E0A800
        rim: [0.18, 0.58, 0.27, 1],
      }
    case 'thinking':
      return {
        code: 2,
        speed: 3.0,
        pupilScale: 0.96,
        lidOpen: 0.48,
        gazeX: Math.sin(t * 2.6) * 0.14,
        gazeY: -0.04 + Math.cos(t * 1.7) * 0.03,
        iris: [0.118, 0.42, 0.18, 1],
        lime: [0.553, 0.776, 0.247, 1],
        gold: [0.92, 0.72, 0.05, 1],
        rim: [0.878, 0.659, 0.0, 1],      // golden思考 rim
      }
    case 'speaking':
      return {
        code: 3,
        speed: 3.8,
        pupilScale: 1.08 + Math.sin(t * 6.5) * 0.12,
        lidOpen: 0.56,
        gazeX: Math.sin(t * 1.4) * 0.03,
        gazeY: 0,
        iris: [0.14, 0.48, 0.22, 1],
        lime: [0.60, 0.84, 0.29, 1],
        gold: [0.878, 0.659, 0.0, 1],
        rim: [0.35, 0.68, 0.24, 1],
      }
    case 'offline':
      return {
        code: 5,
        speed: 0.4,
        pupilScale: 0.72,
        lidOpen: 0.42,
        gazeX: 0,
        gazeY: 0.03,
        iris: [0.34, 0.42, 0.37, 1],      // muted sage-slate
        lime: [0.56, 0.64, 0.59, 1],
        gold: [0.64, 0.60, 0.45, 1],
        rim: [0.42, 0.49, 0.45, 1],
      }
    case 'error':
      return {
        code: 4,
        speed: 1.0,
        pupilScale: 0.68,
        lidOpen: 0.41,
        gazeX: 0,
        gazeY: 0,
        iris: [0.65, 0.15, 0.12, 1],      // crisp alert crimson
        lime: [0.85, 0.33, 0.29, 1],
        gold: [0.878, 0.659, 0.0, 1],     // #E0A800 warning accent
        rim: [0.776, 0.196, 0.157, 1],
      }
    case 'idle':
    default:
      return {
        code: 0,
        speed: 1.2,
        pupilScale: 1.0,
        lidOpen: 0.53,
        gazeX: Math.sin(t * 0.7) * 0.045,
        gazeY: Math.cos(t * 0.5) * 0.025,
        iris: [0.118, 0.42, 0.18, 1],     // #1E6B2E
        lime: [0.553, 0.776, 0.247, 1],   // #8DC63F
        gold: [0.878, 0.659, 0.0, 1],     // #E0A800
        rim: [0.118, 0.42, 0.18, 1],
      }
  }
}

/**
 * Mejora progresiva WebGPU para el ojo de cristal PrevIA.
 * Si no existe `navigator.gpu`, falla la compilación o el usuario prefiere movimiento reducido,
 * devuelve `false` silenciosamente para usar el ojo CSS/SVG sin errores en consola ni jsdom.
 */
export function useOrbWebGpu(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  state: AssistantOrbState,
  enabled: boolean,
): boolean {
  const [ready, setReady] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    const canvas = canvasRef.current
    if (!enabled || !canvas || typeof window === 'undefined' || typeof navigator === 'undefined') {
      setReady(false)
      return
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    if (reducedMotion) {
      setReady(false)
      return
    }

    const gpu = (navigator as Navigator & { gpu?: WebGpuApi }).gpu
    if (!gpu || typeof gpu.requestAdapter !== 'function' || typeof gpu.getPreferredCanvasFormat !== 'function') {
      setReady(false)
      return
    }

    let cancelled = false
    let rafId = 0
    let deviceRef: GpuDevice | null = null
    let observer: IntersectionObserver | null = null
    let visible = true
    const startMs = performance.now()
    const uniformData = new Float32Array(24)

    const onVisibilityChange = () => {
      visible = !document.hidden
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }

    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting)
        },
        { threshold: 0.05 },
      )
      observer.observe(canvas)
    }

    async function initWebGpu() {
      if (!gpu || !canvas) return
      const adapter = await gpu.requestAdapter({ powerPreference: 'low-power' })
      if (!adapter || cancelled) return

      const device = await adapter.requestDevice()
      if (cancelled) {
        device.destroy?.()
        return
      }
      deviceRef = device

      const context = canvas.getContext('webgpu') as unknown as GpuCanvasContext | null
      if (!context || typeof context.configure !== 'function') return

      device.pushErrorScope?.('validation')
      const format = gpu.getPreferredCanvasFormat()
      context.configure({ device, format, alphaMode: 'premultiplied' })

      const module = device.createShaderModule({ code: EYE_GLASS_WGSL })
      if (module.getCompilationInfo) {
        const info = await module.getCompilationInfo()
        if (info.messages.some((m) => m.type === 'error')) {
          await device.popErrorScope?.()
          return
        }
      }

      const uniformBuffer = device.createBuffer({
        size: uniformData.byteLength,
        usage: GPU_BUFFER_USAGE_UNIFORM | GPU_BUFFER_USAGE_COPY_DST,
      })

      const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vs' },
        fragment: {
          module,
          entryPoint: 'fs',
          targets: [{ format }],
        },
        primitive: { topology: 'triangle-list' },
      })

      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
      })

      const validationError = await device.popErrorScope?.()
      if (validationError || cancelled) return

      setReady(true)

      const frame = () => {
        if (cancelled) return
        if (visible && !document.hidden) {
          const t = (performance.now() - startMs) / 1000
          const currentState = (canvas.dataset.orbState as AssistantOrbState | undefined) ?? stateRef.current
          const target = stateTarget(currentState, t)

          uniformData[0] = t
          uniformData[1] = target.code
          uniformData[2] = target.speed
          uniformData[3] = target.pupilScale

          uniformData[4] = target.lidOpen
          uniformData[5] = target.gazeX
          uniformData[6] = target.gazeY
          uniformData[7] = currentState === 'offline' ? 0.25 : 1.0

          uniformData.set(target.iris, 8)
          uniformData.set(target.lime, 12)
          uniformData.set(target.gold, 16)
          uniformData.set(target.rim, 20)

          device.queue.writeBuffer(uniformBuffer, 0, uniformData)
          const encoder = device.createCommandEncoder()
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: context.getCurrentTexture().createView(),
                clearValue: { r: 0, g: 0, b: 0, a: 0 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          })
          pass.setPipeline(pipeline)
          pass.setBindGroup(0, bindGroup)
          pass.draw(3)
          pass.end()
          device.queue.submit([encoder.finish()])
        }
        rafId = window.requestAnimationFrame(frame)
      }

      rafId = window.requestAnimationFrame(frame)
    }

    initWebGpu().catch(() => {
      if (!cancelled) setReady(false)
    })

    return () => {
      cancelled = true
      if (rafId) window.cancelAnimationFrame(rafId)
      observer?.disconnect()
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
      deviceRef?.destroy?.()
      setReady(false)
    }
  }, [canvasRef, enabled])

  return ready
}
