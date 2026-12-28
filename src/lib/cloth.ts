/**
 * A hanging pair of curtains, simulated and shaded in plain WebGL.
 *
 * Verlet cloth on the CPU (a couple of thousand points), one draw call on the
 * GPU. Written by hand because the whole need is one mesh and one shader; a 3D
 * engine would cost a phone ~150 kB to do the same.
 *
 * The caller owns the clock-independent inputs: `draw` (0 closed, 1 drawn
 * aside), the material, and pointer pushes. The loop sleeps when the cloth has
 * settled and wakes on any input.
 */

export type ClothMaterial = "silk" | "velvet" | "organza" | "satin" | "linen";

interface MaterialSpec {
  /** Shader branch. */
  kind: number;
  colour: [number, number, number];
  sheen: [number, number, number];
  opacity: number;
  /** Heavier cloth falls harder and gives less to a push. */
  gravity: number;
  damping: number;
  give: number;
  air: number;
}

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((c) => c ** 2.2) as [number, number, number];
};

const MATERIALS: Record<ClothMaterial, MaterialSpec> = {
  silk: { kind: 0, colour: rgb("#4f2a78"), sheen: rgb("#d7a9c9"), opacity: 1, gravity: 2.6, damping: 0.985, give: 1, air: 0.5 },
  velvet: { kind: 1, colour: rgb("#5a1325"), sheen: rgb("#c2566c"), opacity: 1, gravity: 4.2, damping: 0.965, give: 0.55, air: 0.16 },
  organza: { kind: 2, colour: rgb("#e58a4e"), sheen: rgb("#ffe0b8"), opacity: 0.62, gravity: 1.5, damping: 0.988, give: 1.5, air: 0.9 },
  satin: { kind: 3, colour: rgb("#1b1420"), sheen: rgb("#cfc3d6"), opacity: 1, gravity: 2.9, damping: 0.982, give: 0.9, air: 0.4 },
  linen: { kind: 4, colour: rgb("#e6dac6"), sheen: rgb("#fff8ea"), opacity: 0.97, gravity: 2.2, damping: 0.972, give: 0.8, air: 0.6 },
};

const VERT = `attribute vec3 p;attribute vec3 n;attribute vec2 t;uniform float aspect;varying vec3 N;varying vec2 T;varying float Z;varying vec2 S;
void main(){N=n;T=t;Z=p.z;S=p.xy;gl_Position=vec4(p.x/aspect,p.y,-p.z*.3,1.-p.z*.28);}`;

const FRAG = `precision highp float;varying vec3 N;varying vec2 T;varying float Z;varying vec2 S;
uniform vec3 colour,sheen,light;uniform float kind,opacity,time;uniform sampler2D border;
float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*45758.5453);}
void main(){
 vec3 n=normalize(N);if(n.z<0.)n=-n;
 vec3 L=normalize(light-vec3(S,Z));vec3 V=vec3(0.,0.,1.);vec3 H=normalize(L+V);
 vec3 warp=normalize(vec3(0.,1.,0.)-n*n.y);
 float slub=hash(floor(T*vec2(620.,90.)))*.5+hash(floor(T*vec2(90.,620.)))*.5;
 float nl=max(dot(n,L),0.),wrap=max((dot(n,L)+.35)/1.35,0.),rim=1.-max(n.z,0.);
 float th=dot(warp,H);float an=pow(max(1.-th*th,0.),kind<.5?70.:kind>2.5?46.:30.)*max(dot(n,H),0.);
 float fold=smoothstep(-.16,.14,Z)*.62+.38;
 vec3 c;float a=opacity;
 if(kind<.5)c=colour*(wrap*1.25+.10)+sheen*an*.62+sheen*pow(rim,3.)*.18;
 else if(kind<1.5)c=colour*(wrap*.42+.05)+sheen*pow(rim,1.7)*(nl*.75+.14);
 else if(kind<2.5){c=colour*(wrap*1.05+.35)+sheen*an*.35;a=mix(opacity*.72,.96,pow(rim,.8));}
 else if(kind<3.5){c=colour*(wrap*.7+.08)+sheen*an*.75;
  vec2 g=T*vec2(90.,120.);vec2 id=floor(g);vec2 o=fract(g)-.5;float r=hash(id);
  float tw=pow(max(sin(r*60.+dot(n.xy,vec2(24.,17.))+light.x*3.),0.),10.);c+=vec3(1.,.86,.8)*tw*step(.93,r)*smoothstep(.28,.1,length(o))*1.5;}
 else c=colour*(wrap*.95+.22)*(0.9+.16*slub)+sheen*pow(rim,2.)*.05;
 c*=fold*(.93+.14*slub*(kind>3.5?0.:1.));
 /* gold border, raised by its own height map */
 if(T.y<.2&&kind<1.5||T.y<.2&&kind>2.5&&kind<3.5){
  vec2 q=vec2(T.x*5.5,1.-T.y/.2);float h=texture2D(border,q).r;
  float dx=texture2D(border,q+vec2(.004,0.)).r-h,dy=texture2D(border,q+vec2(0.,.008)).r-h;
  vec3 m=normalize(n+vec3(-dx,dy,0.)*1.6);float s=pow(max(dot(m,H),0.),26.);
  vec3 gold=vec3(.62,.40,.15)*(max(dot(m,L),0.)*.9+.16)+vec3(1.,.82,.5)*s*.9;
  c=mix(c,gold*fold,smoothstep(.16,.42,h));}
 c=pow(c/(c+.62)*1.5,vec3(.4545));gl_FragColor=vec4(c*a,a);}`;

/** Lotus border as a height map, the motif from the opening film, drawn once. */
function drawBorder(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 512, 512);
  const petal = (x: number, y: number, angle: number, len: number, wide: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    const path = new Path2D(`M0 0C${wide} ${-len * 0.25} ${wide * 0.9} ${-len * 0.7} 0 ${-len}C${-wide * 0.9} ${-len * 0.7} ${-wide} ${-len * 0.25} 0 0Z`);
    g.fillStyle = "#000";
    g.fill(path);
    g.save();
    g.clip(path);
    g.lineWidth = 3.4;
    for (let i = 0; i < len + wide; i += 6) {
      g.strokeStyle = i % 12 ? "#9a9a9a" : "#d0d0d0";
      g.beginPath();
      g.moveTo(0, -i);
      g.lineTo(wide, -i - wide * 0.55);
      g.moveTo(0, -i);
      g.lineTo(-wide, -i - wide * 0.55);
      g.stroke();
    }
    g.restore();
    g.setLineDash([0.1, 9]);
    g.lineCap = "round";
    g.lineWidth = 7;
    g.strokeStyle = "#fff";
    g.stroke(path);
    g.restore();
  };
  for (const x of [128, 384]) {
    for (const [a, l, w] of [[-1.5, 92, 26], [1.5, 92, 26], [-0.98, 118, 36], [0.98, 118, 36], [-0.46, 134, 40], [0.46, 134, 40], [0, 124, 42]]) petal(x, 270, a, l, w);
  }
  g.setLineDash([0.1, 10]);
  g.lineCap = "round";
  g.strokeStyle = "#fff";
  for (const [y, w] of [[330, 8], [350, 5], [470, 8], [492, 6]]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  for (let x = 0; x < 512; x += 64) petal(x + 32, 455, 0, 80, 20);
  return c;
}

export interface Cloth {
  setMaterial(m: ClothMaterial): void;
  /** 0 = curtains closed, 1 = drawn aside. */
  setDraw(d: number): void;
  /** Pointer position and movement, in CSS pixels relative to the canvas. */
  push(x: number, y: number, dx: number, dy: number): void;
  setRunning(on: boolean): void;
  destroy(): void;
}

/** Returns null where WebGL isn't available; the caller keeps its static picture. */
export function createCloth(canvas: HTMLCanvasElement, initial: ClothMaterial): Cloth | null {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;

  const small = Math.min(innerWidth, innerHeight) < 700;
  const COLS = small ? 46 : 68;
  const ROWS = small ? 30 : 40;
  const MID = COLS / 2;
  const COUNT = COLS * ROWS;
  const pos = new Float32Array(COUNT * 3);
  const old = new Float32Array(COUNT * 3);
  const normal = new Float32Array(COUNT * 3);
  const uv = new Float32Array(COUNT * 2);

  let spec = MATERIALS[initial];
  let aspect = 1;
  let draw = 0;
  let target = 0;
  let light = [0.6, 1.1, 1.8];
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.5 : 2);

  /** Where the rod holds column `i`, given how far the curtains are drawn. */
  const pin = (i: number, d: number): [number, number, number] => {
    const left = i < MID;
    const u = left ? i / (MID - 1) : (i - MID) / (MID - 1);
    const open = left ? -aspect * 1.05 + u * aspect * 0.3 : aspect * 0.75 + u * aspect * 0.3;
    const closed = left ? -aspect * 1.05 + u * aspect * 1.08 : -aspect * 0.03 + u * aspect * 1.08;
    const pleat = Math.sin(u * Math.PI * 2 * (small ? 4 : 6) + (left ? 0.6 : 2.1));
    return [closed + (open - closed) * d, 1.06, pleat * (0.05 + 0.07 * d) + 0.03 * Math.sin(u * 23)];
  };

  const restY = 2.2 / (ROWS - 1);
  let restX = 0;
  const reset = () => {
    restX = (aspect * 1.08 * 1.22) / (MID - 1);
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const k = (j * COLS + i) * 3;
        const [x, y, z] = pin(i, draw);
        pos[k] = old[k] = x;
        pos[k + 1] = old[k + 1] = y - j * restY;
        pos[k + 2] = old[k + 2] = z;
        uv[(k / 3) * 2] = i / (COLS - 1);
        uv[(k / 3) * 2 + 1] = 1 - j / (ROWS - 1);
      }
  };

  // Links: down, across and one diagonal, never across the parting.
  const links: number[] = [];
  const index: number[] = [];
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = j * COLS + i;
      if (j + 1 < ROWS) links.push(a, a + COLS, 0);
      if (i + 1 < COLS && i + 1 !== MID) {
        links.push(a, a + 1, 1);
        if (j + 1 < ROWS) {
          links.push(a, a + COLS + 1, 2);
          index.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1);
        }
      }
    }

  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const U = Object.fromEntries(["aspect", "colour", "sheen", "light", "kind", "opacity"].map((n) => [n, gl.getUniformLocation(program, n)]));
  const buffer = (name: string, size: number) => {
    const b = gl.createBuffer()!;
    const at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  const posBuffer = buffer("p", 3);
  const normalBuffer = buffer("n", 3);
  const uvBuffer = buffer("t", 2);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawBorder());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const next = w / h;
    if (Math.abs(next - aspect) > 0.01 || restX === 0) {
      aspect = next;
      reset();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    }
    wake();
  };

  const step = (time: number) => {
    const dt2 = (1 / 60) ** 2;
    draw += (target - draw) * 0.055;
    let motion = Math.abs(target - draw) * 10;
    for (let k = COLS * 3; k < COUNT * 3; k += 3) {
      const vx = (pos[k] - old[k]) * spec.damping;
      const vy = (pos[k + 1] - old[k + 1]) * spec.damping;
      const vz = (pos[k + 2] - old[k + 2]) * spec.damping;
      motion = Math.max(motion, Math.abs(vx) + Math.abs(vz));
      old[k] = pos[k];
      old[k + 1] = pos[k + 1];
      old[k + 2] = pos[k + 2];
      // A breath of air: two slow waves, nothing that reads as wind.
      const air = spec.air * (Math.sin(time * 0.7 + pos[k] * 1.7) + 0.5 * Math.sin(time * 1.3 + pos[k + 1] * 2.1)) * 0.16;
      pos[k] += vx;
      pos[k + 1] += vy - spec.gravity * dt2;
      pos[k + 2] += vz + (air - pos[k + 2] * 0.35) * dt2;
    }
    for (let i = 0; i < COLS; i++) {
      const [x, y, z] = pin(i, draw);
      pos[i * 3] = old[i * 3] = x;
      pos[i * 3 + 1] = old[i * 3 + 1] = y;
      pos[i * 3 + 2] = old[i * 3 + 2] = z;
    }
    const diagonal = Math.hypot(restX, restY);
    for (let pass = 0; pass < (small ? 4 : 6); pass++)
      for (let l = 0; l < links.length; l += 3) {
        const a = links[l] * 3;
        const b = links[l + 1] * 3;
        const type = links[l + 2];
        const rest = type === 0 ? restY : type === 1 ? restX : diagonal;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        // Cloth resists stretch; it folds freely when squeezed.
        if (length < rest && type !== 0) continue;
        const pull = ((length - rest) / length) * (type === 2 ? 0.2 : 0.5);
        const ha = links[l] < COLS ? 0 : links[l + 1] < COLS ? 1 : 0.5;
        const hb = 1 - ha;
        pos[a] += dx * pull * 2 * ha;
        pos[a + 1] += dy * pull * 2 * ha;
        pos[a + 2] += dz * pull * 2 * ha;
        pos[b] -= dx * pull * 2 * hb;
        pos[b + 1] -= dy * pull * 2 * hb;
        pos[b + 2] -= dz * pull * 2 * hb;
      }
    return motion;
  };

  const shade = () => {
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const side = i < MID ? [0, MID - 1] : [MID, COLS - 1];
        const l = (j * COLS + Math.max(i - 1, side[0])) * 3;
        const r = (j * COLS + Math.min(i + 1, side[1])) * 3;
        const u = (Math.max(j - 1, 0) * COLS + i) * 3;
        const d = (Math.min(j + 1, ROWS - 1) * COLS + i) * 3;
        const ax = pos[r] - pos[l], ay = pos[r + 1] - pos[l + 1], az = pos[r + 2] - pos[l + 2];
        const bx = pos[u] - pos[d], by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2];
        const k = (j * COLS + i) * 3;
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const m = Math.hypot(nx, ny, nz) || 1;
        normal[k] = nx / m;
        normal[k + 1] = ny / m;
        normal[k + 2] = nz / m;
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, normalBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, normal, gl.DYNAMIC_DRAW);
    gl.uniform1f(U.aspect, aspect);
    gl.uniform3fv(U.colour, spec.colour);
    gl.uniform3fv(U.sheen, spec.sheen);
    gl.uniform3fv(U.light, light);
    gl.uniform1f(U.kind, spec.kind);
    gl.uniform1f(U.opacity, spec.opacity);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
  };

  let raf = 0;
  let running = false;
  let still = 0;
  let last = 0;
  let owed = 0;
  let slow = 0;
  const loop = (now: number) => {
    raf = 0;
    const elapsed = last ? Math.min(now - last, 50) : 16.7;
    last = now;
    // Two strikes of slow frames drops resolution rather than smoothness.
    slow = elapsed > 24 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 24 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.5);
      slow = 0;
      resize();
    }
    owed += elapsed;
    let motion = 0;
    for (let n = 0; n < 2 && owed >= 16; n++, owed -= 16.7) motion = Math.max(motion, step(now / 1000));
    if (owed > 34) owed = 0;
    shade();
    still = motion < 0.00035 ? still + 1 : 0;
    if (running && still < 90) raf = requestAnimationFrame(loop);
  };
  const wake = () => {
    still = 0;
    if (running && !raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const onLost = (e: Event) => {
    e.preventDefault();
    running = false;
    canvas.style.visibility = "hidden";
  };
  canvas.addEventListener("webglcontextlost", onLost);

  return {
    setMaterial(m) {
      spec = MATERIALS[m];
      wake();
    },
    setDraw(d) {
      if (Math.abs(d - target) < 0.002) return;
      target = d;
      wake();
    },
    push(x, y, dx, dy) {
      const px = ((x / canvas.clientWidth) * 2 - 1) * aspect;
      const py = 1 - (y / canvas.clientHeight) * 2;
      const vx = (dx / canvas.clientWidth) * 2 * aspect;
      const vy = (-dy / canvas.clientHeight) * 2;
      light = [px * 0.8 + 0.3, py * 0.6 + 0.7, 1.7];
      const speed = Math.min(0.09, Math.hypot(vx, vy));
      for (let k = COLS * 3; k < COUNT * 3; k += 3) {
        const ex = pos[k] - px;
        const ey = pos[k + 1] - py;
        const f = Math.exp(-(ex * ex + ey * ey) / 0.1) * spec.give;
        if (f < 0.01) continue;
        pos[k] += Math.max(-0.05, Math.min(0.05, vx)) * f * 0.34;
        pos[k + 1] += Math.max(-0.05, Math.min(0.05, vy)) * f * 0.16;
        pos[k + 2] -= speed * f * 0.42;
      }
      wake();
    },
    setRunning(on) {
      running = on;
      if (on) wake();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    destroy() {
      running = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
    },
  };
}
