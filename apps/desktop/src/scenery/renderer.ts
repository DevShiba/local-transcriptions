import { paintCards } from "./cards";
import { blend, mix, type RGB, rgb, smooth } from "./color";
import { Ground } from "./ground";
import { type Layout, layout, MAX_CHIMNEYS, MAX_SHADOWS, PLANT } from "./layout";
import { STRIDE } from "./mesh";
import { FULL, GH, GW, HIST, MW } from "./shaders/common";
import { DRIFT_F, DRIFT_V } from "./shaders/drift";
import { BRUSH_F, DOWN_F, TONE_F } from "./shaders/finish";
import { PROP_F, PROP_V } from "./shaders/made";
import {
  FLOWER_F,
  FLOWER_V,
  GRASS_F,
  GRASS_V,
  PLACED_F,
  PLACED_V,
  TREE_F,
  TREE_V,
} from "./shaders/plants";
import { BAKE, GROUND_F, GROUND_V, SHAPE } from "./shaders/terrain";
import { BIRD_F, BIRD_V, SKY_F, WATER_F, WATER_V } from "./shaders/water-sky";
import type { Frame, Hex, Place } from "./types";

const TREES = 26000;
const BLADES = 52000;
const FLOWERS = 5200;
/** How many of each thing the air carries, by the shader's mode. */
const DRIFT = [112, 1400, 260, 200, 110] as const;
const FALLING = { snow: 1, leaves: 2, petals: 3 } as const;

type Uniforms = Record<string, number | number[] | Float32Array>;
type Textures = Record<string, WebGLTexture>;

interface Program {
  o: WebGLProgram;
  u: [string, number, WebGLUniformLocation][];
}

interface Target {
  w: number;
  h: number;
  fb: WebGLFramebuffer;
  t?: WebGLTexture;
  d?: WebGLRenderbuffer;
  c?: WebGLRenderbuffer;
}

const SOURCES = {
  shape: [FULL, SHAPE],
  bake: [FULL, BAKE],
  ground: [GROUND_V, GROUND_F],
  tree: [TREE_V, TREE_F],
  grass: [GRASS_V, GRASS_F],
  flower: [FLOWER_V, FLOWER_F],
  water: [WATER_V, WATER_F],
  sky: [FULL, SKY_F],
  bird: [BIRD_V, BIRD_F],
  prop: [PROP_V, PROP_F],
  placed: [PLACED_V, PLACED_F],
  drift: [DRIFT_V, DRIFT_F],
  down: [FULL, DOWN_F],
  tone: [FULL, TONE_F],
  brush: [FULL, BRUSH_F],
} as const;

type Name = keyof typeof SOURCES;

type Screen = Partial<Record<"ms" | "pic" | "refl" | "b0" | "b1" | "ldr", Target>>;

/** What a picture needs to itself, so that drawing a small one leaves the window's alone. */
interface Slot {
  w: number;
  h: number;
  cw: number;
  ch: number;
  screen: Screen;
  heights: WebGLTexture;
  growth: WebGLTexture;
  bakeInto: Target;
  props: WebGLVertexArrayObject;
  propBuffer: WebGLBuffer;
  propCorners: number;
  plants: WebGLVertexArrayObject;
  plantBuffer: WebGLBuffer;
  plantCount: number;
  baked: Place | null;
  laid: Layout | null;
}

/** The colours a place hands straight to the shaders. */
const PAINTS = [
  ["uGrassA", "grassA"],
  ["uGrassB", "grassB"],
  ["uRock", "rock"],
  ["uSoil", "soil"],
  ["uTreeA", "treeA"],
  ["uTreeB", "treeB"],
  ["uCropA", "cropA"],
  ["uCropB", "cropB"],
  ["uFlowerA", "flowerA"],
  ["uFlowerB", "flowerB"],
  ["uDeep", "deep"],
  ["uShallow", "shallow"],
] as const;

/** Draws a landscape: ground, water, trees, grass, sky and air. One wind and one sun; everything answers to them. */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  private programs = {} as Record<Name, Program>;
  private pending: [Program, WebGLShader[]][] = [];
  private parallel: { COMPLETION_STATUS_KHR: number } | null;
  private ground!: WebGLVertexArrayObject;
  private none!: WebGLVertexArrayObject;
  private readonly texels = new Float32Array(GW * GH * 4);
  private cards!: WebGLTexture;
  private shape!: Target;
  private corners = 0;
  /** The window's picture, the small ones, and whichever of the two is being drawn. */
  private main!: Slot;
  private aside!: Slot;
  private slot!: Slot;
  /** A ground on its way back from the graphics card, and whose it is. */
  private readBack!: WebGLBuffer;
  private waiting: { slot: Slot; place: Place; fence: WebGLSync } | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL 2 is off");
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("no float buffers");
    this.gl = gl;
    for (const name of Object.keys(SOURCES) as Name[]) {
      const [vertex, fragment] = SOURCES[name];
      this.programs[name] = this.program(vertex, fragment);
    }
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
  }

  private program(vertex: string, fragment: string): Program {
    const gl = this.gl;
    const o = gl.createProgram() as WebGLProgram;
    const shaders = (
      [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ] as const
    ).map(([type, source]) => {
      const shader = gl.createShader(type) as WebGLShader;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(o, shader);
      return shader;
    });
    gl.linkProgram(o);
    const program: Program = { o, u: [] };
    this.pending.push([program, shaders]);
    return program;
  }

  /** Resolves when the drawing code is compiled; until then the page stays usable. */
  async ready(): Promise<void> {
    const gl = this.gl;
    const done = this.parallel?.COMPLETION_STATUS_KHR;
    if (done !== undefined)
      while (this.pending.some(([p]) => !gl.getProgramParameter(p.o, done)))
        await new Promise((r) => setTimeout(r, 25));
    for (const [program, shaders] of this.pending) {
      if (done === undefined) await new Promise((r) => setTimeout(r));
      if (!gl.getProgramParameter(program.o, gl.LINK_STATUS))
        throw new Error(
          `${Object.entries(this.programs).find(([, p]) => p === program)?.[0]}: ${shaders.map((s) => gl.getShaderInfoLog(s)).join("")}${gl.getProgramInfoLog(program.o)}`
        );
      const count = gl.getProgramParameter(program.o, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(program.o, i) as WebGLActiveInfo;
        const location = gl.getUniformLocation(program.o, info.name) as WebGLUniformLocation;
        program.u.push([info.name.replace("[0]", ""), info.type, location]);
      }
    }
    this.pending = [];
    this.build();
  }

  private build(): void {
    const gl = this.gl;
    this.ground = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(this.ground);
    const index = new Uint32Array((MW - 1) * (GH - 1) * 6);
    let k = 0;
    for (let y = 0; y < GH - 1; y++)
      for (let x = 0; x < MW - 1; x++) {
        const a = y * MW + x;
        index.set([a, a + 1, a + MW, a + 1, a + MW + 1, a + MW], k);
        k += 6;
      }
    this.corners = k;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    this.none = gl.createVertexArray() as WebGLVertexArrayObject;
    this.cards = this.cardTexture();
    this.shape = this.target(GW, GH);
    this.main = this.makeSlot();
    this.aside = this.makeSlot();
    this.slot = this.main;
    this.readBack = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.readBack);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, this.texels.byteLength, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }

  private makeSlot(): Slot {
    const gl = this.gl;
    const props = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(props);
    const propBuffer = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, propBuffer);
    let offset = 0;
    [3, 3, 3, 4, 4].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
      offset += size;
    });
    const plants = gl.createVertexArray() as WebGLVertexArrayObject;
    gl.bindVertexArray(plants);
    const plantBuffer = gl.createBuffer() as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, plantBuffer);
    let from = 0;
    [3, 4, 3, 3].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, PLANT * 4, from * 4);
      gl.vertexAttribDivisor(i, 1);
      from += size;
    });
    gl.bindVertexArray(this.none);
    const heights = this.texture(GW, GH, "half");
    const growth = this.texture(GW, GH, "half");
    const fb = gl.createFramebuffer() as WebGLFramebuffer;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, heights, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, growth, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return {
      w: 0,
      h: 0,
      cw: 0,
      ch: 0,
      screen: {},
      heights,
      growth,
      bakeInto: { fb, w: GW, h: GH },
      props,
      propBuffer,
      propCorners: 0,
      plants,
      plantBuffer,
      plantCount: 0,
      baked: null,
      laid: null,
    };
  }

  private cardTexture(): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paintCards());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 5);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    return texture;
  }

  private texture(w: number, h: number, type: "half" | "byte"): WebGLTexture {
    const gl = this.gl;
    const texture = gl.createTexture() as WebGLTexture;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const [internal, data] =
      type === "half" ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE];
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, data, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private target(w: number, h: number, mode?: "depth" | "byte"): Target {
    const gl = this.gl;
    const t = this.texture(w, h, mode === "byte" ? "byte" : "half");
    const out: Target = { w, h, fb: gl.createFramebuffer() as WebGLFramebuffer, t };
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (mode === "depth") {
      out.d = gl.createRenderbuffer() as WebGLRenderbuffer;
      gl.bindRenderbuffer(gl.RENDERBUFFER, out.d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, out.d);
    }
    return out;
  }

  private drop(target: Target | undefined): void {
    if (!target) return;
    const gl = this.gl;
    gl.deleteFramebuffer(target.fb);
    if (target.t) gl.deleteTexture(target.t);
    if (target.d) gl.deleteRenderbuffer(target.d);
    if (target.c) gl.deleteRenderbuffer(target.c);
  }

  /** Sizes the canvas to cw × ch device pixels, drawing the scene `over` times as large. */
  size(cw: number, ch: number, over = 1): void {
    if (this.canvas.width !== cw) this.canvas.width = cw;
    if (this.canvas.height !== ch) this.canvas.height = ch;
    this.sizeSlot(this.main, cw, ch, over);
  }

  private sizeSlot(slot: Slot, cw: number, ch: number, over = 1): void {
    const gl = this.gl;
    const w = Math.max(2, Math.round(cw * over));
    const h = Math.max(2, Math.round(ch * over));
    if (slot.w === w && slot.h === h && slot.cw === cw && slot.ch === ch) return;
    Object.assign(slot, { w, h, cw, ch });
    for (const target of Object.values(slot.screen)) this.drop(target);

    const ms: Target = {
      w,
      h,
      fb: gl.createFramebuffer() as WebGLFramebuffer,
      c: gl.createRenderbuffer() as WebGLRenderbuffer,
      d: gl.createRenderbuffer() as WebGLRenderbuffer,
    };
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.c as WebGLRenderbuffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      ms.c as WebGLRenderbuffer
    );
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.d as WebGLRenderbuffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      ms.d as WebGLRenderbuffer
    );

    const refl = this.target(w >> 1, h >> 1, "depth");
    gl.bindTexture(gl.TEXTURE_2D, refl.t as WebGLTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    slot.screen = {
      ms,
      refl,
      pic: this.target(w, h),
      b0: this.target(w >> 2, h >> 2),
      b1: this.target(w >> 2, h >> 2),
      ldr: this.target(cw, ch, "byte"),
    };
  }

  private use(name: Name, values: Uniforms, textures: Textures = {}): void {
    const gl = this.gl;
    const program = this.programs[name];
    // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram is not a React hook
    gl.useProgram(program.o);
    let unit = 0;
    for (const [key, type, location] of program.u) {
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[key] ?? null);
        gl.uniform1i(location, unit++);
        continue;
      }
      const x = values[key];
      if (x === undefined) throw new Error(`missing ${key}`);
      if (type === gl.INT) gl.uniform1i(location, x as number);
      else if (type === gl.FLOAT)
        typeof x === "number" ? gl.uniform1f(location, x) : gl.uniform1fv(location, x);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, x as number[]);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, x as Float32Array);
      else gl.uniform3fv(location, x as number[]);
    }
  }

  private fill(name: Name, values: Uniforms, textures: Textures, to: Target | null): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fb : null);
    gl.viewport(0, 0, to ? to.w : this.slot.cw, to ? to.h : this.slot.ch);
    this.use(name, values, textures);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** The ground's shape and what follows from it are worked out once for each place. */
  private bake(place: Place, v: Uniforms): void {
    if (this.slot.baked === place) return;
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    this.fill("shape", v, {}, this.shape);
    // The ground is read back so that everything can be set down on ground that would take it.
    gl.readPixels(0, 0, GW, GH, gl.RGBA, gl.FLOAT, this.texels);
    this.fill("bake", v, { uT: this.shape.t as WebGLTexture }, this.slot.bakeInto);
    this.furnish(place);
  }

  /** Stands houses, plants and stones on the ground last read into `texels`. */
  private furnish(place: Place): void {
    const gl = this.gl;
    const slot = this.slot;
    const laid = layout(place, new Ground(this.texels));
    slot.baked = place;
    slot.laid = laid;
    slot.propCorners = laid.mesh.length / STRIDE;
    gl.bindBuffer(gl.ARRAY_BUFFER, slot.propBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, laid.mesh, gl.STATIC_DRAW);
    slot.plantCount = laid.plants.length / PLANT;
    gl.bindBuffer(gl.ARRAY_BUFFER, slot.plantBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, laid.plants, gl.STATIC_DRAW);
  }

  /**
   * True when this place can be drawn without stopping for its ground, as the window's picture
   * or as a small one. If not, the ground is being worked out: ask again on a later frame.
   */
  prepare(o: Frame, small?: { width: number; height: number }): boolean {
    const gl = this.gl;
    const slot = small ? this.aside : this.main;
    if (slot.baked === o.place) return true;
    this.slot = slot;
    if (!this.waiting) {
      if (small) this.sizeSlot(slot, small.width, small.height);
      const v = this.uniforms(o);
      slot.baked = null;
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(this.none);
      this.fill("shape", v, {}, this.shape);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.readBack);
      // A fresh store each time, so the last reading is never written over while in use.
      gl.bufferData(gl.PIXEL_PACK_BUFFER, this.texels.byteLength, gl.STREAM_READ);
      gl.readPixels(0, 0, GW, GH, gl.RGBA, gl.FLOAT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.fill("bake", v, { uT: this.shape.t as WebGLTexture }, slot.bakeInto);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) as WebGLSync;
      gl.flush();
      this.waiting = { slot, place: o.place, fence };
    } else if (gl.clientWaitSync(this.waiting.fence, 0, 0) !== gl.TIMEOUT_EXPIRED) {
      gl.deleteSync(this.waiting.fence);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.readBack);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.texels);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.slot = this.waiting.slot;
      this.furnish(this.waiting.place);
      this.waiting = null;
    }
    this.slot = this.main;
    return slot.baked === o.place;
  }

  /**
   * Draws a small picture into the lower left corner of the canvas, leaving the window's own
   * buffers as they are.
   */
  picture(o: Frame, width: number, height: number): void {
    this.slot = this.aside;
    this.sizeSlot(this.aside, width, height);
    this.render(o);
    this.slot = this.main;
  }

  private uniforms(o: Frame): Uniforms {
    const L = o.place;
    const aspect = this.slot.w / this.slot.h;
    const day = o.day;
    const rad = Math.PI / 180;
    const up = smooth(0.3, 1, day);
    const dawn = smooth(0.12, 0.42, day) * (1 - smooth(0.5, 0.95, day));
    const night = 1 - smooth(0.16, 0.5, day);
    const azimuth = L.sun[0] * rad;
    const elevation = night > 0.5 ? 34 * rad : mix(1.5, L.sun[1], up) * rad;
    const sun = [
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    ];
    const low = Math.min(1, smooth(0.2, 0.42, day));
    /** A colour at this hour: night, then dawn, then the place's own. */
    const tone = (own: Hex, atNight: Hex, atDawn: Hex) =>
      blend(blend(rgb(atNight), rgb(atDawn), Math.min(1, dawn * 1.25)), rgb(own), up);
    const bright =
      night > 0.5 ? 0.34 * smooth(0.5, 0.8, night) : smooth(0.5, 0, night) * mix(0.75, 1, up);
    const moonlight: RGB = [0.42, 0.56, 0.95];
    const sunColour = (night > 0.5 ? moonlight : blend(rgb("#ff9a5c"), rgb(L.sunlight), up)).map(
      (c) => c * bright * (night > 0.5 ? 1 : (L.power ?? 3.1))
    );

    const v: Uniforms = {
      uKind: L.kind,
      uSeed: L.seed,
      uWater: L.water ?? -999,
      uTrees: L.trees ?? 1,
      uAz: [Math.sin(azimuth), Math.cos(azimuth)],
      uTall: L.tall ?? 15,
      uLeaf: L.leaf ?? 0,
      uGrassH: L.grass ?? 0.5,
      uBloom: L.bloom ?? 0.5,
      uSnow: L.snow ?? 520,
      uChop: L.chop ?? 0.5,
      uIce: L.ice ?? 0,
      uWet: 0,
      uSun: sun,
      uSunCol: sunColour,
      uZenith: tone(L.zenith, "#0a1230", "#3a4c86"),
      uHorizon: tone(L.horizon, "#1d2c55", "#f0a58c"),
      uFog: tone(L.fog, "#182548", "#b99aa8"),
      uGlow: blend([0.5, 0.2, 0.12], rgb(L.glow), up).map((c) => c * low * (L.shine ?? 1)),
      uAmb: tone(L.ambient, "#1b2a55", "#6d6f9c").map((c) => c * mix(0.62, 1, up)),
      uBounce: rgb(L.grassB).map((c) => c * mix(0.05, 0.5, up)),
      uCloudA: tone(L.cloudA, "#26345f", "#ffc0a0"),
      uCloudB: tone(L.cloudB, "#121b3c", "#7c6f9c"),
      uMoon: [-0.1, 0.47, 0.877],
      uFogK: (L.haze ?? 0.00022) * mix(1.5, 1, up),
      uFogH: L.fogH ?? 0.012,
      uMist: o.mist ?? 0,
      uNight: night,
      uClouds: L.clouds ?? 0.5,
      uDusk: 0,
      uSeedS: L.seed,
      uShade: (L.shade ?? 0.72) * mix(0.3, 1, up),
      uCalm: o.calm ?? 0.8,
      uTime: o.time,
      uWind: o.wind,
      uHist: o.hist ?? new Float32Array(HIST),
      uFlock: o.flock ?? -1,
      uEye: [(o.eye?.[0] ?? 0) * 0.55, 1.75 + (o.eye?.[1] ?? 0) * 0.22, -0.4],
      uF: [o.zoom / aspect, o.zoom],
      uShift: [o.shift, o.horizon],
      uMirror: 0,
      uRes: [this.slot.w, this.slot.h],
      uExp: L.exposure ?? 0.74,
      uBrush: o.brush ?? 0.75,
      uR: Math.max(1, this.slot.ch / 760),
      uTrack: [0, 0, 0],
      uTrackEnd: [0, 0, 0],
      uShadows: new Float32Array(MAX_SHADOWS * 4),
      uChimney: new Float32Array(MAX_CHIMNEYS * 4),
      uMode: 0,
      uLeafA: rgb(L.fall === "petals" ? (L.flowerA ?? "#f7a8cc") : (L.treeA ?? "#8f3d17")),
      uLeafB: rgb(L.fall === "petals" ? "#ffffff" : (L.treeB ?? "#e09a2e")),
      uPx: [1 / this.slot.cw, 1 / this.slot.ch],
      uKnee: 0,
      uStep: [0, 0],
    };
    for (const [uniform, key] of PAINTS) {
      const colour = L[key];
      v[uniform] = colour ? rgb(colour) : [0.2, 0.2, 0.2];
    }
    return v;
  }

  private scene(to: Target, v: Uniforms, o: Frame): void {
    const gl = this.gl;
    const textures: Textures = { uA: this.slot.heights, uB: this.slot.growth, uCards: this.cards };
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
    gl.viewport(0, 0, to.w, to.h);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(this.ground);
    this.use("ground", v, textures);
    gl.drawElements(gl.TRIANGLES, this.corners, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(this.none);
    if (this.slot.propCorners) {
      gl.bindVertexArray(this.slot.props);
      this.use("prop", v, textures);
      gl.drawArrays(gl.TRIANGLES, 0, this.slot.propCorners);
      gl.bindVertexArray(this.none);
    }
    const main = !v.uMirror;
    if (main) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (this.slot.plantCount) {
      gl.bindVertexArray(this.slot.plants);
      this.use("placed", v, textures);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.slot.plantCount);
      gl.bindVertexArray(this.none);
    }
    if ((v.uTrees as number) > 0) {
      this.use("tree", v, textures);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, main ? TREES : TREES >> 1);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (main && (v.uGrassH as number) > 0) {
      this.use("grass", v, textures);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 10, o.small ? BLADES >> 2 : BLADES);
      if ((v.uBloom as number) > 0) {
        this.use("flower", v, textures);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FLOWERS);
      }
    }
    if (main && (v.uFlock as number) >= 0) {
      this.use("bird", v, textures);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 9);
    }
    if (main && (v.uWater as number) > -900) {
      this.use("water", v, { ...textures, uRefl: this.slot.screen.refl?.t as WebGLTexture });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 32);
    }
    this.use("sky", v, textures);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (main) this.air(v, textures, o);
  }

  /** Smoke, whatever is falling, and fireflies at night: see-through, so they come last. */
  private air(v: Uniforms, textures: Textures, o: Frame): void {
    const gl = this.gl;
    const modes: number[] = [];
    if (this.slot.laid?.chimneys[3]) modes.push(0);
    if (o.place.fall) modes.push(FALLING[o.place.fall]);
    const warm = (o.place.snow ?? 0) >= -50 && o.place.kind !== 4 && o.place.kind !== 1;
    if ((v.uNight as number) > 0.25 && warm) modes.push(4);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const mode of modes) {
      v.uMode = mode;
      this.use("drift", v, textures);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, o.small ? DRIFT[mode] >> 1 : DRIFT[mode]);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  draw(o: Frame): void {
    this.slot = this.main;
    this.render(o);
  }

  private render(o: Frame): void {
    const gl = this.gl;
    const { ms, pic, refl, b0, b1, ldr } = this.slot.screen as Required<Screen>;
    const v = this.uniforms(o);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.none);
    this.bake(o.place, v);
    const laid = this.slot.laid as Layout;
    const { from, to, wave, turns, end } = laid.track;
    v.uTrack = [from, to, wave];
    v.uTrackEnd = [end, turns, 0];
    v.uShadows = laid.shadows;
    v.uChimney = laid.chimneys;
    if ((v.uWater as number) > -900) {
      v.uMirror = 1;
      this.scene(refl, v, o);
      v.uMirror = 0;
      gl.bindTexture(gl.TEXTURE_2D, refl.t as WebGLTexture);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    this.scene(ms, v, o);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pic.fb);
    gl.blitFramebuffer(0, 0, ms.w, ms.h, 0, 0, ms.w, ms.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    const picture = pic.t as WebGLTexture;
    this.fill("down", { uStep: [3 / ms.w, 0], uKnee: 0.95 }, { uT: picture }, b0);
    this.fill("down", { uStep: [0, 6 / ms.h], uKnee: 0 }, { uT: b0.t as WebGLTexture }, b1);
    this.fill("tone", v, { uT: picture, uB1: b1.t as WebGLTexture }, ldr);
    this.fill("brush", v, { uT: ldr.t as WebGLTexture }, null);
  }
}
