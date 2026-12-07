// Every entry is one radiance primitive: centre, RGB, opacity, three standard
// deviations and a rotation around the vertical axis. Units are metres.
import {boxOpacity} from './engine/splat-format.js';
export const TAU = 2 * Math.PI;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export function rgb(hex) {
  const n = parseInt(hex, 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const shade = (color, light) => color.map(c => clamp(c * light, .005, .995));

export function random(seed) {
  return (a, b) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return a + (b - a) * seed / 4294967296;
  };
}

export class Cloud {
  constructor(capacity) {
    this.data = new Float32Array(capacity * 15);
    this.count = 0;
  }
  // Align one ellipsoid with a branch, a leaf blade or a piece of joinery.
  stroke(a, b, width, color, opacity = .98, material = 0, thickness = width) {
    const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2];
    const span=Math.hypot(dx,dy), length=Math.hypot(span,dz);
    const x=(a[0]+b[0])*.5, y=(a[1]+b[1])*.5, z=(a[2]+b[2])*.5;
    if(span<.0001){
      this.add(x,y,z,width,thickness,length*.44,color,0,opacity,8,0,0,material);
    }else{
      this.add(x,y,z,length*.44,width,thickness,color,Math.atan2(dy,dx),opacity,8,
        dz*dx/(span*span),dz*dy/(span*span),material);
    }
  }
  // A box: an opaque, hard-edged cuboid with its true faces, edges and depth (README,
  // "Quader"). centre [x,y,z]; half [hx,hy,hz], its half sizes along its own axes in metres;
  // turn: its angle about the vertical (its x axis then points to cos, sin), or {x,z}: the
  // directions of its x and z axes in the world (two vectors at right angles; y completes
  // them). colour is the plain colour of the material: the shader lights each face by its
  // own normal. material and layer as for add (layer 8 always, 12 only near by).
  box(centre, half, turn, colour, {material = 0, layer = 8} = {}) {
    let angle = turn, gx = 0, gy = 0;
    if (typeof turn !== 'number') {
      // As a splat's frame: a turn about the vertical, then the shortest tilt that brings
      // the vertical to z (engine/splat-format.js packSplat).
      const unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
      let X = unit(turn.x), Z = unit(turn.z);
      if (Z[2] < 0) Z = Z.map(c => -c);
      const zc = Math.max(Z[2], 1 / 2000);
      gx = -Z[0] / zc; gy = -Z[1] / zc;
      const g = Math.hypot(gx, gy);
      if (g < 1e-6) angle = Math.atan2(X[1], X[0]);
      else {
        const len = Math.hypot(g, 1), cos = 1 / len, sin = g / len, ax = gy / g, ay = -gx / g, k = ax * X[0] + ay * X[1];
        angle = Math.atan2(X[1] * cos + ax * X[2] * sin + ay * k * (1 - cos), X[0] * cos - ay * X[2] * sin + ax * k * (1 - cos));
      }
    }
    this.add(centre[0], centre[1], centre[2], Math.max(.002, half[0]), Math.max(.002, half[1]), Math.max(.002, half[2]),
      colour, angle, boxOpacity, layer, gx, gy, material);
  }
  // An upright box over a rectangle on the ground: the rectangle's middle (x,y), its half
  // length along `angle` and half width across it, from height z0 up to z1.
  boxUpright(x, y, z0, z1, angle, halfLength, halfWidth, colour, options) {
    this.box([x, y, (z0 + z1) / 2], [halfLength, halfWidth, (z1 - z0) / 2], angle, colour, options);
  }
  // A wall from the ground point A [x,y] to B, `thick` across, from height z0 up to z1.
  boxWall(A, B, z0, z1, thick, colour, options) {
    this.boxUpright((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, z0, z1, Math.atan2(B[1] - A[1], B[0] - A[0]),
      Math.hypot(B[0] - A[0], B[1] - A[1]) / 2, thick / 2, colour, options);
  }
  // A beam, post or rail from A [x,y,z] to B with a rectangular section: `width` level
  // across it and `height` at right angles to both (for an upright post: along x and y).
  boxBeam(A, B, width, height, colour, options) {
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], length = Math.hypot(...d), span = Math.hypot(d[0], d[1]);
    const across = span > 1e-6 * length ? [-d[1] / span, d[0] / span, 0] : [0, 1, 0];
    const up = [d[1] * across[2] - d[2] * across[1], d[2] * across[0] - d[0] * across[2], d[0] * across[1] - d[1] * across[0]];
    this.box([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], [length / 2, width / 2, height / 2], {x: d, z: up}, colour, options);
  }
  add(x, y, z, sx, sy, sz, color, angle = 0, opacity = .98, layer = 8, gradientX = 0, gradientY = 0, material = 0) {
    if ((this.count + 1) * 15 > this.data.length) {
      const larger = new Float32Array(this.data.length * 2);
      larger.set(this.data);
      this.data = larger;
    }
    const i = this.count++ * 15;
    this.data.set([x, y, z, sx, sy, sz, ...color, angle, opacity, layer, gradientX, gradientY, material], i);
  }
}

export function interpolate(stations, y, index) {
  let i = 1;
  while (i < stations.length - 1 && y > stations[i][0]) i++;
  const a = stations[i - 1], b = stations[i];
  const t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  return a[index] + (b[index] - a[index]) * t;
}
