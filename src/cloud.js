// Every entry is one radiance primitive: centre, RGB, opacity, three standard
// deviations and a rotation around the vertical axis. Units are metres.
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
