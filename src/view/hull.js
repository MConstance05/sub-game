// The hull's paint and plating, with everything that can happen to it: holes and dents where weapons
// hit, crumpling when the sea crushes it, and the clean break when it comes apart.
import * as THREE from 'three';
import { clamp } from '../sim/constants.js';
import { USUAL } from '../boats/index.js';
import { radiusAt as thick } from '../boats/shape.js';
import { throughWater } from './seabed.js';
import { wetUniforms, WET_GLSL, GRID } from './wetshader.js';
import { LAP_GLSL, LAPPED, STEEL } from './lapshader.js';
import { SKY } from './water.js';

export const HULL_RADIUS = USUAL.hull.radius, MAX_SCARS = 6, MAX_DENTS = 8, MAX_TEARS = 8;

// How thick the hull is at a place along it, from its description
let lines = USUAL.hull; export const radiusAt = (z) => thick(lines, z), takeLines = (hull) => { lines = hull; }; // takeLines: another hull, for the model of the next submarine (docs/new-submarine.md)
// A point on the hull (angle 0 is the top, growing to starboard), lifted by `h`
export function hullPoint(z, a, h = 0, out = new THREE.Vector3()) {
  const r = radiusAt(z) + h;
  return out.set(Math.sin(a) * r, Math.cos(a) * r, z);
}

export const RIDES = 200;
const RIDING = '(vPaint.w > 150.0 && vPaint.z < 5.5)';
const COMMON = /* glsl */ `
  uniform vec4 uScars[${MAX_SCARS}], uDents[${MAX_DENTS}]; uniform float uDeep[${MAX_DENTS}]; uniform int uDented; uniform float uCrush, uBurn; uniform vec2 uFold; uniform vec3 uPress; uniform vec2 uCut, uBend;
  varying vec3 vHull; varying float vBent;
  float hash3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lumps(vec3 x) { // the four corners of each face at once: written out one by one, the graphics card took many seconds to build it
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    vec2 X = fract(vec2(i.x, i.x + 1.0) * 0.3183 + 0.1) * 17.0, Y = fract(vec2(i.y, i.y + 1.0) * 0.3183 + 0.1) * 17.0, Z = fract(vec2(i.z, i.z + 1.0) * 0.3183 + 0.1) * 17.0;
    vec4 xy = X.xyxy * Y.xxyy, sum = X.xyxy + Y.xxyy, c = mix(fract(xy * Z.x * (sum + Z.x)), fract(xy * Z.y * (sum + Z.y)), f.z); vec2 d = mix(c.xy, c.zw, f.y);
    return mix(d.x, d.y, f.x);
  }
  // The place on the skin that a part under it is behind, and in w how much of the way it goes when the skin above is pushed in: less the deeper it is, so that nothing inside is overtaken by the skin
  vec4 onSkin(vec3 p) {
    float t = p.z < -39.0 ? min(1.0, (-39.0 - p.z) / 16.0) : clamp((p.z - 17.0) / 38.0, 0.0, 1.0), full = 5.6 * (p.z < -39.0 ? sqrt(max(0.0, 1.0 - pow(t, 2.3))) : 1.0 - 0.82 * pow(t, 1.75)), r = max(length(p.xy), 0.01);
    return vec4(p.xy * max(1.0, full / r), p.z, min(1.0, r / max(full, 0.01)));
  }
  // Dents: x how far in, metres, y how near to the middle of one, 0 to 1. The blast has pushed the plating in between the frames, which hold, and it has folded and creased
  float hollow(float d) { float k = clamp(1.0 - d, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
  bool dentNear(vec3 p) { for (int i = 0; i < ${MAX_DENTS}; i++) { if (i >= uDented) break; vec3 d = (p - uDents[i].xyz) * vec3(1.0, 1.0, 0.82); float r = uDents[i].w * 1.43; if (dot(d, d) < r * r) return true; } return false; } // most of the hull is nowhere near one
  vec2 pressed(vec3 p, float fine) {
    vec2 o = vec2(0.0); if (!dentNear(p)) return o; float n = lumps(p * 0.55) - 0.5, wide = 0.0;
    for (int i = 0; i < ${MAX_DENTS}; i++) {
      if (i >= uDented) break; vec4 s = uDents[i]; float d = length((p - s.xyz) * vec3(1.0, 1.0, 0.82)) / s.w + n * 0.55, k = hollow(d);
      o.x = max(o.x, k * s.w * (0.06 + 0.17 * uDeep[i])); o.y = max(o.y, clamp(1.15 - d, 0.0, 1.0) * (0.35 + 0.65 * uDeep[i])); wide = max(wide, k);
    }
    if (o.x <= 0.0) return o;
    float frame = pow(abs(sin(p.z * 1.9)), 5.0), beam = pow(abs(sin(atan(p.x, p.y) * 8.0)), 9.0); // where the frames and stringers of the inside are
    o.x *= 1.0 - (0.30 * frame + 0.10 * beam) * smoothstep(0.0, 0.5, wide);
    if (fine > 0.5) { float a = abs(lumps(p * vec3(1.0, 1.0, 0.7) * 1.15 + 5.0) - 0.5), b = abs(lumps(p * 2.7 + 9.0) - 0.5); o.x += wide * ((0.5 - a) * 0.30 + (0.5 - b) * 0.09) * min(1.0, o.x * 2.0); }
    return o;
  }
  // Distance along the hull with the ragged line of a break worked in
  float ragged(vec3 p) { return p.z + (lumps(vec3(atan(p.x, p.y) * 2.2, p.xy * 0.8)) - 0.5) * 6.0 + (lumps(p * 1.9) - 0.5) * 1.6; }`;

// The paint of the new hull. There are no textures: colour is per vertex, and _paint is [roughness * 255, metalness * 255, pattern].
// The pattern is drawn from the place on the hull. 0 fittings, 1 hull tiles with red below the waterline, 2 sail tiles, 3 fin
// tiles, 4 deck coating, 5 nuclear missile, 6 the inside of a weapon tube, where the fourth number is the light of its lamps.
// Otherwise RIDES as the fourth number is for what stands on the deck: it goes down with the deck as one piece (sunkAt) and is not bent or torn itself
// How much the tiles of the coat stand out from one another, 1 as on today's boat. Another one may ask for a smoother skin before anything is built
let tiled = '1.0'; export const takeCoat = (much) => { tiled = much.toFixed(2); };
export const PAINT = /* glsl */ `
#ifndef TILED
#define TILED 1.0
#endif
  varying vec4 vPaint; float plate = 0.0, lip = 0.0; // how high this spot of the coat stands, in metres, and how much smoother or rougher it is
  float tile3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
  float soft3(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    vec2 X = fract(vec2(i.x, i.x + 1.0) * 0.3183 + 0.1) * 17.0, Y = fract(vec2(i.y, i.y + 1.0) * 0.3183 + 0.1) * 17.0, Z = fract(vec2(i.z, i.z + 1.0) * 0.3183 + 0.1) * 17.0;
    vec4 xy = X.xyxy * Y.xxyy, sum = X.xyxy + Y.xxyy, c = mix(fract(xy * Z.x * (sum + Z.x)), fract(xy * Z.y * (sum + Z.y)), f.z); vec2 d = mix(c.xy, c.zw, f.y);
    return mix(d.x, d.y, f.x);
  }
  float grit(vec3 p){return soft3(p)*.5+soft3(p*2.1)*.27+soft3(p*4.3)*.15+soft3(p*8.7)*.08;}
  float paintHull(inout vec3 c, vec3 hull, float kind){ // returns a grain from 0 to 1 for the roughness. grit is called in as few places as possible, because every call is built separately
    vec3 p=vec3(-hull.z,-hull.x,hull.y),o=c;float grain;bool tiles=kind>=.5&&kind<3.5;
    vec2 uv=kind<1.5?vec2(p.x,atan(p.y,p.z)*5.6):kind<2.5?vec2(p.x,p.z):vec2(p.x,max(abs(p.y),abs(p.z)));
    float row=floor(uv.y/.62);vec2 q=vec2(uv.x/.92+.5*mod(row,2.),uv.y/.62),aw=min(fwidth(q),vec2(.5));
    float g1=grit(kind<.5?p*2.2:tiles?p*vec3(.7,.63,.09)*1.6:kind<4.5?p*.8:p*2.),g2=0.;
    if(tiles||kind>=4.5)g2=grit(tiles?p*.3:p*vec3(5.,5.,.5));
    if(kind<.5){grain=g1;c*=1.-.22*smoothstep(.42,.7,grain);}
    else if(tiles){
      vec2 id=floor(q),f=abs(fract(q)-.5);
      float ln=max(smoothstep(.5-.022-aw.x,.5-.012,f.x)*min(1.,.05/max(aw.x,.05)),smoothstep(.5-.03-aw.y,.5-.016,f.y)*min(1.,.07/max(aw.y,.07)));grain=tile3(vec3(id,3.));
      c*=mix(1.,mix(.84,1.2,grain),TILED);c=mix(c,vec3(.075,.078,.076),smoothstep(.46,.72,g1)*.42);c=mix(c,o*1.6,.45*smoothstep(.4,.7,g2));c=mix(c,o*.32,ln*.6*mix(.35,1.,TILED));
      vec2 way=fract(q)-.5;float near_=1.-smoothstep(.12,.5,max(aw.x,aw.y));plate=(-.007*ln+.004*(grain-.5)+.0045*dot(way,vec2(fract(grain*7.3),fract(grain*3.1))-.5)+.003*(g1-.5))*near_*TILED; // each tile lies a little askew, with a groove round it
      float film_=smoothstep(.40,.66,g2*.6+g1*.4);lip=(fract(grain*5.7)-.5)*.16*TILED+film_*.10-.05*ln;c=mix(c,c*.72+vec3(.012,.016,.011),film_*.35); // a thin film of growth, duller than the rubber
      if(kind<1.5&&p.z<-1.7)c=mix(c,mix(vec3(.105,.027,.021),vec3(.055,.024,.020),smoothstep(.35,.7,grit(p*.6))),1.-smoothstep(-1.76,-1.70,p.z));}
    else if(kind<4.5){grain=soft3(p*30.);c*=.8+.45*grain;c=mix(c,vec3(.05,.052,.052),.6*smoothstep(.42,.7,g1));}
    else{grain=g1;c=mix(c,c*.45+vec3(.03,.027,.022),smoothstep(.44,.74,g2)*.5);c*=1.-.25*smoothstep(.45,.7,grain);}
    return grain;}`;

// Water on the paint (wetness.js): dark and glossy where it is wet, which shrinks to patches as it dries, with rivulets that run down round the hull and, where the
// hull has just come out, a white sheet that slides off it
const TRICKLES = /* glsl */ `
  // What is left on a wall runs down in single trickles: each winds a little, has a drop at its head and a tail that thins out and breaks off. It is clear
  // water, so it shows by its gloss and a little sky in it. at: metres along and down, wide: from one to the next, long_: their length, fast: metres a second, much: how many
  float trickles(vec2 at, float px, float wide, float long_, float fast, float much) { // px: metres a point of the picture covers
    if (much < 0.04) return 0.0; float n = floor(at.x / wide), a = fract(sin(n * 12.9898) * 43758.5453), v = (at.y - uTime * fast * (0.55 + 0.9 * a)) / (long_ * (0.6 + 0.8 * a)) + a * 17.0, k = floor(v), f = v - k, b = fract(sin(n * 78.233 + k * 37.719) * 43758.5453), c = fract(b * 91.7);
    if (b > much * 0.62) return 0.0; float x = (fract(at.x / wide) - 0.5) * wide - (c - 0.5) * wide * 0.45 - wide * (0.09 * sin(at.y * 2.1 + a * 40.0) + 0.05 * sin(at.y * 5.3 + a * 90.0)), tail = smoothstep(0.05 + 0.45 * c, 0.95, f), w = 0.006 + 0.020 * tail * tail, seen = max(w, px * 0.6), far = smoothstep(0.055, 0.018, px); if (far <= 0.0) return 0.0;
    return smoothstep(seen * 1.6, seen * 0.3, abs(x)) * min(1.0, w / seen * 1.3) * (0.25 + 0.75 * tail) * tail * smoothstep(1.0, 0.985, f) * far; }`;
// Every look into the noise is given its slopes, and those are worked out before all questions: then a card under Direct3D leaves out what the question leaves out. With the
// ordinary texture2D it does all of it for every point of the hull, also where it is dry
const WETTED = /* glsl */ `
        bool sail = vHull.y > 6.04 && vHull.z > -23.6 && vHull.z < -9.0, wing = vPaint.z > 2.5 && vPaint.z < 3.5, fin = wing && vHull.z > 38.0 && abs(vHull.x) < 0.6; // the fins and the sail stand upright: there the water runs straight down, not round the hull
        float down = sail || fin ? 13.0 - vHull.y : wing ? abs(vHull.x) : abs(atan(vHull.x, vHull.y)) * 5.6, along = vHull.z + (vHull.x > 0.0 ? 57.0 : 0.0) - LAPSOFT * 0.5 * uLap.y * down; vec2 at = vec2(along, down), atX = dFdx(at), atY = dFdy(at); float px_ = max(abs(atX.x) + abs(atY.x), abs(atX.y) + abs(atY.y));
        if (uWetOn > 0.5 && uUnder < 0.5 && vPaint.z < 4.5) {
          if (uLap.x > 0.0) { vec2 line; lineAt(vHull.xz, line, lapStir); lapOn = uLap.x; lapHigh = vSeaPos.y - line.x; lapMark = line.y; }
          vec4 wet = wetAt(vHull); if (wet.r + wet.g + wet.b > 0.01) {
          float flat_ = sail || fin ? 0.0 : wing ? 1.0 : smoothstep(4.6, 5.8, vHull.y);
          if (fin) { float out_ = max(vSeaPos.y - uSeaAt, 0.0); wet.g *= exp(-out_ * 0.32); } // the hull below it may still be deep, but its top has been out for a while
          float broad = textureGrad(uNoise, at / 21.0, atX / 21.0, atY / 21.0).r, close = textureGrad(uNoise, at / 6.3 + 0.4, atX / 6.3, atY / 6.3).g; wetGrain = textureGrad(uNoise, at / 3.1, atX / 3.1, atY / 3.1).b;
          damp = smoothstep(-0.06, 0.30, wet.r - (broad * 0.55 + close * 0.30 + wetGrain * 0.15) * 0.86 + 0.06) * smoothstep(0.0, 0.05, wet.r);
          float bend = (broad - 0.5) * 0.16, run = down / 26.0 - uTime * 0.10, r1 = textureGrad(uNoise, vec2(along / 7.3 + bend * 2.6, run), atX / vec2(7.3, 26.0), atY / vec2(7.3, 26.0)).g, r2 = textureGrad(uNoise, vec2(along / 2.6 + bend * 2.0, run * 2.3 + 0.3), atX / vec2(2.6, 11.3), atY / vec2(2.6, 11.3)).b, streams = r1 * 0.55 + r2 * 0.45;
          rill = max(trickles(at, px_, 0.62, 2.3, 0.55, wet.g), 0.8 * trickles(at + vec2(31.7, 0.0), px_, 0.37, 1.3, 0.32, wet.g * 0.8)) * (1.0 - flat_) * smoothstep(0.42, 0.62, textureGrad(uNoise, vec2(along / 23.0, down / 31.0 + 0.6), atX / vec2(23.0, 31.0), atY / vec2(23.0, 31.0)).b * 0.65 + close * 0.35); float thin = rill * 0.13 + wet.g * wet.g * (1.0 - flat_) * 0.035 * smoothstep(0.35, 0.65, broad * 0.5 + r1 * 0.5); // in groups, and a faint sheen where a thin skin of it still slides down
          // Here and there a pale streak runs down the side of the hull, all the way to the sea. Only a few, and none on the sail or the fins
          if (!sail && !wing) { float r3 = textureGrad(uNoise, vec2(along / 1.7 + bend * 2.0, run * 2.3 + 0.3), atX / vec2(1.7, 11.3), atY / vec2(1.7, 11.3)).b, few = smoothstep(0.54, 0.68, textureGrad(uNoise, vec2(along / 19.0 + 0.23, down / 110.0 + 0.2), atX / vec2(19.0, 110.0), atY / vec2(19.0, 110.0)).r * 0.75 + close * 0.25); thin = max(thin, smoothstep(0.70 - 0.29 * wet.g, 1.04 - 0.24 * wet.g, r1 * 0.55 + r3 * 0.45) * smoothstep(0.03, 0.35, wet.g) * few * (1.0 - flat_) * 0.25); }
          float sheet = smoothstep(0.05, 0.85, wet.b), low = sail ? 0.45 : smoothstep(1.5, 8.5, down), much = sheet * mix(sail ? 0.42 : 0.26, 1.0, low), white = smoothstep(0.84 - 0.84 * much, 1.22 - 0.50 * much, r1 * 0.44 + r2 * 0.34 + broad * 0.22) * smoothstep(0.0, 0.25, much) * mix(0.22, 0.86, low); film = max(thin, white) * smoothstep(-1.2, 0.0, vSeaPos.y - uSeaAt); // none of it below the sea
          if (lapOn > 0.0) damp = max(damp, lapOn * smoothstep(lapMark + 0.12, lapMark - 0.20, lapHigh + (broad - 0.5) * 0.5 + (close - 0.5) * 0.35)); // the band the last waves have wet
          diffuseColor.rgb *= mix(1.0, 0.44, damp); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.71, 0.75) * (0.34 + 1.05 * streams), film); }
        }`;
// The sail is part of the hull's mesh. uSail: 0 whole, 1 the sail is gone, 2 only the sail
const SAIL = /* glsl */ `if (uSail > 0.5) { bool onSail = vHull.y > 6.05 && vHull.z < -9.0 && vHull.z > -22.0; if (onSail == (uSail < 1.5)) discard; }`;

// What a dent has done to the coat of tiles: some lost, some cracked, the frames under it scraped down to metal, and soot
const MARKED = /* glsl */ `
        vec3 px = dFdx(vHull), py = dFdy(vHull); if (uDented > 0 && !rides) {
          vec2 dent = dentNear(vHull) ? pressed(vHull, 1.0) : vec2(0.0);
          if (dent.y > 0.0) {
            float wide = length(px) + length(py), kind = floor(vPaint.z + 0.5), marks = dent.y; dentOn = 1.0; dentSlope = vec2(pressed(vHull + px, 1.0).x, pressed(vHull + py, 1.0).x) - dent.x;
            float n1 = lumps(vHull * 1.3 + 3.0), n2 = lumps(vHull * vec3(5.0, 5.0, 1.6)), n3 = lumps(vHull * 13.0);
            if (kind > 0.5 && kind < 3.5) { // the same rows of tiles as in the paint
              vec3 p = vec3(-vHull.z, -vHull.x, vHull.y); vec2 at = kind < 1.5 ? vec2(p.x, atan(p.y, p.z) * 5.6) : kind < 2.5 ? vec2(p.x, p.z) : vec2(p.x, max(abs(p.y), abs(p.z)));
              float row = floor(at.y / 0.62); vec2 q = vec2(at.x / 0.92 + 0.5 * mod(row, 2.0), at.y / 0.62), f = abs(fract(q) - 0.5); float own = hash3(vec3(floor(q), 5.0));
              vec2 mid = (vec2(0.5) - fract(q)) * vec2(0.92, 0.62); vec3 tile = vHull + vec3(vec2(-vHull.y, vHull.x) / max(length(vHull.xy), 0.1) * mid.y, -mid.x); // its middle: a tile goes as a whole
              float hurt = pressed(tile, 0.0).y, lost = step(own * 0.8 + (0.5 - lumps(tile * 1.1 + 3.0)) * 0.7, hurt * hurt * 0.62 - 0.02), rim = max(f.x, f.y * 0.93 + 0.035) + (n3 - 0.5) * 0.05, gone = lost * (1.0 - smoothstep(0.44, 0.465, rim));
              vec3 under = mix(vec3(0.085, 0.082, 0.076), vec3(0.10, 0.052, 0.032), smoothstep(0.45, 0.75, n2 * 0.5 + n1 * 0.5)) * (0.75 + 0.5 * n3); // old glue and primer, with rust coming through
              diffuseColor.rgb = mix(diffuseColor.rgb, under, gone * 0.92); diffuseColor.rgb *= 1.0 - 0.55 * lost * smoothstep(0.40, 0.45, rim);
              vec2 in_ = fract(q) - 0.5; float tilt = (hash3(vec3(floor(q), 9.0)) - 0.5) * 5.0, crack = abs(in_.y + in_.x * tilt * 0.4 + (own - 0.5) * 0.4 + (n2 - 0.5) * 0.22) / max(wide * 1.6, 0.018); // one jagged line across
              diffuseColor.rgb *= 1.0 - 0.8 * (1.0 - smoothstep(0.4, 1.0, crack)) * (1.0 - lost) * step(1.0 - hurt * 0.75, hash3(vec3(floor(q), 2.0))) * min(1.0, 0.03 / max(wide, 0.03));
              diffuseColor.rgb *= 1.0 - 0.35 * hurt * hash3(vec3(floor(q), 7.0));
            }
            float ridge = pow(abs(sin(vHull.z * 1.9)), 14.0); // the frames stand proud: there it is scraped bare
            float patchy = smoothstep(0.42, 0.68, n1), line = lumps(vHull * vec3(17.0, 17.0, 1.7) + 2.0), fine = 1.0 - smoothstep(0.03, 0.12, wide);
            scraped = max(smoothstep(0.74, 0.84, line + 0.10 * n3) * patchy * mix(0.15, 0.6, fine), ridge * smoothstep(0.38, 0.66, n2 * 0.6 + n3 * 0.4) * smoothstep(0.3, 0.6, n1 + marks * 0.3) * 0.5) * smoothstep(0.15, 0.55, marks);
            scorch = max(scorch, smoothstep(0.25, 1.0, marks) * (0.30 + 0.50 * smoothstep(0.35, 0.7, n1)));
          }
        }`;
// The slope of the dent, from how much further in it is one step to the side and one step up on the screen
const SLOPE = /* glsl */ ` if (dentOn > 0.5) { vec3 vx = -dFdx(vViewPosition), vy = -dFdy(vViewPosition), r1 = cross(vy, normal), r2 = cross(normal, vx); float det = dot(vx, r1); normal = normalize(abs(det) * normal + sign(det) * (dentSlope.x * r1 + dentSlope.y * r2)); }
  else if (uUnder > 0.5) { vec3 vx = -dFdx(vViewPosition), vy = -dFdy(vViewPosition), r1 = cross(vy, normal), r2 = cross(normal, vx); float det = dot(vx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(plate) * r1 + dFdy(plate) * r2)); } // the coat of tiles seen in the light under water\n`;

// Near its limit the sea pushes the plating in between the frames, most in the weakest compartment (uPress: its middle, half its length, how much): the ribs show through the skin. Only the light on it changes, no point is moved
const PRESSED = /* glsl */ ` if (uPress.z > 0.0) if (gl_FrontFacing && !rides) { float fine = fwidth(vHull.z), c = cos(vHull.z * 1.9), b = cos(atan(vHull.x, vHull.y) * 8.0), pl = -0.16 * uPress.z * smoothstep(uPress.y + 4.0, uPress.y - 3.0, abs(vHull.z - uPress.x)) * c * c * (0.65 + 0.35 * b * b) * (0.7 + 0.6 * lumps(vHull * 0.45)); vec3 vx = -dFdx(vViewPosition), vy = -dFdy(vViewPosition), r1 = cross(vy, normal), r2 = cross(normal, vx); float det = dot(vx, r1); normal = normalize(abs(det) * normal - sign(det) * smoothstep(0.7, 0.2, fine) * (dFdx(pl) * r1 + dFdy(pl) * r2)); }\n`;

export const WHOLE = [-99, 99];
export const bendAt = (z, z0, amount) => -amount * (Math.sqrt((z - z0) ** 2 + 9) - 3); // how far a breaking back moves up or down

// `share` gives a second material the damage of the first. `parts`: false for the skin and 'fixed' for what is bolted onto it;
// 'moving' for doors, planes and the launcher, which carry the place on the hull where they rest in _rest; 'loose' for
// the torn ends of a broken boat; 'inside' for the interior, which is lit by its own lamps and by whatever is burning
// `coat`: another pattern than PAINT, with what it adds on top (coat.js of the new boat, for the next submarine)
export function hullMaterial(options, share, parts = false, coat = null) {
  const mat = throughWater(new THREE.MeshStandardMaterial({ ...options, side: THREE.DoubleSide }));
  const u = share ?? { uScars: { value: Array.from({ length: MAX_SCARS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uDents: { value: Array.from({ length: MAX_DENTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uDeep: { value: new Array(MAX_DENTS).fill(0) }, uDented: { value: 0 }, uCrush: { value: 0 }, uFold: { value: new THREE.Vector2(-4, 55) }, uBurn: { value: 0 }, uCut: { value: new THREE.Vector2(...WHOLE) }, uBend: { value: new THREE.Vector2() }, uPress: { value: new THREE.Vector3() }, uHull: { value: new THREE.Matrix4() }, uSail: { value: 0 }, uOpen: { value: 0 }, uStump: { value: 0 }, uTear: { value: Array.from({ length: MAX_TEARS }, () => new THREE.Vector4(0, 0, 0, 0)) }, ...wetUniforms() };
  mat.defines.OWN_LIGHT = parts === 'inside' ? '0.55' : '0.3';
  if (coat && STEEL.soft) Object.assign(mat.defines, { LAPSOFT: '1.0', LAPSOFTER: 1 });
  if (parts === 'inside') mat.defines.INSIDE = 1;
  const old = parts === 'inside' || parts === 'loose', skin = !old, water = mat.onBeforeCompile;
  mat.userData.damage = u;
  mat.customProgramCacheKey = () => `hull ${parts}${coat ? ` ${coat.key}` : ''}`; const sailed = (text) => text.replaceAll('vHull.y > 6.04', `vHull.y > ${GRID.over.toFixed(2)}`), slope = coat ? SLOPE.replace('else if (uUnder > 0.5)', 'else') : SLOPE; // where the sail begins
  mat.onBeforeCompile = (s) => {
    water(s);
    Object.assign(s.uniforms, u, old ? null : coat?.uniforms);
    // The inside of a tube is dry for as long as its mouth is: it only looks as deep in the sea as the deck above it
    if (!old) s.vertexShader = s.vertexShader.replace('vSeaPos = (modelMatrix * seaP).xyz;', 'vSeaPos = (modelMatrix * seaP).xyz; if (_paint.z > 5.5) vSeaPos.y = max(vSeaPos.y, (modelMatrix * vec4(vHull.x, 5.9, vHull.z, 1.0)).y);');
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vPushed;\n${COMMON}\n${old ? '' : `attribute vec4 _paint; varying vec4 vPaint;${parts === 'moving' ? ' attribute vec3 _rest; uniform mat4 uHull;' : ''}`}`).replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
      vHull = ${parts === 'moving' ? '_rest' : 'position'}; vBent = 0.0; vPushed = vec3(0.0); vec3 was = vHull; ${old ? '' : 'vPaint = _paint;'}
      if (uScars[0].w > 0.0 || uDented > 0 || uCrush > 0.0 || uBend.y != 0.0) {
      vec3 moved = was, inward = -vec3(was.xy, 0.0) / max(length(was.xy), 0.01); vec4 skin = onSkin(was); inward *= skin.w;${old ? '' : ` bool rides = ${RIDING};`}
      for (int i = 0; i < ${MAX_SCARS}; i++) {
        vec4 s = uScars[i]; if (s.w <= 0.0${old ? '' : ' || rides'}) continue;
        float k = exp(-pow(distance(skin.xyz, s.xyz) / (s.w * 1.05), 2.0));
        moved += inward * s.w * 0.36 * k * (0.7 + 0.6 * lumps(skin.xyz * 0.6)); vBent += k;
      }
      if (uDented > 0${old ? '' : ' && !rides'}) moved += inward * pressed(skin.xyz, 0.0).x;
      if (uCrush > 0.0) { // the hull folds in from uFold.x towards both ends, as far as uFold.y says
        float a = atan(was.x, was.y), here = clamp(uCrush * 2.0 - abs(was.z - uFold.x) / uFold.y, 0.0, 1.0);
        here = here * here * (3.0 - 2.0 * here);
        float fold = abs(sin(a * 2.5 + was.z * 0.16 + sin(was.z * 0.41) * 1.3)), ring = abs(sin(was.z * 0.55 + sin(a * 3.0) * 0.9));
        moved.xy *= 1.0 - here * mix(0.5, 1.0, smoothstep(20.0, 55.0, uFold.y)) * (0.2 + 0.38 * fold + 0.24 * ring * (0.5 + lumps(was * 0.5)));
        moved.z *= 1.0 - 0.16 * uCrush * smoothstep(20.0, 55.0, uFold.y); vBent += here;
      }
      if (uBend.y != 0.0) moved.y -= uBend.y * (sqrt((was.z - uBend.x) * (was.z - uBend.x) + 9.0) - 3.0);
      vec3 by = moved - was;${parts === 'moving' ? ' by = transpose(mat3(modelMatrix)) * (mat3(uHull) * by); // it is pushed the way the hull is, however far the part has turned' : ''}
      transformed += by; vPushed = mat3(modelMatrix) * by; }`);
    if (old) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShine; varying float vShine;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vShine = aShine;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.34, min(1.0, vShine));').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.8, vShine > 1.5 ? 0.0 : vShine);');
    } else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vPaint.x / 255.0 + (grain - 0.5) * 0.16 + scorch * 0.3 + lip${coat ? '' : ' * uUnder'}, 0.05, 1.0); roughnessFactor = mix(roughnessFactor, 0.17 + 0.18 * wetGrain, damp * 0.88); roughnessFactor = mix(roughnessFactor, 0.5, film * (1.0 - rill)); roughnessFactor = mix(roughnessFactor, 0.10, rill * 0.8);`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPaint.y / 255.0 * (1.0 - scorch) * (1.0 - film);');
    if (!old) s.fragmentShader = s.fragmentShader.replace('void main() {', SKY.replace('uGlow, uHalo, uSunAt, uMoonAt', 'uHalo, uMoonAt') + '\nvoid main() {').replace('if (uUnder < 0.5 && vSeaPos.y < 0.0)', (coat?.sheen ?? '') + sailed(LAPPED) + '\nif (uUnder < 0.5 && vSeaPos.y < 0.0)');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (uUnder > 0.5) reflectedLight.indirectDiffuse *= 1.0 + 0.45 * uLight * uLight; // near the surface light comes from all sides\nif (uOpen > 0.5 && inside > 0.5) { reflectedLight.directSpecular *= 0.05; reflectedLight.indirectSpecular *= 0.05; reflectedLight.directDiffuse *= 0.25; } // the plating itself keeps the sun out' + (coat ? '\nif (vPaint.z < 0.5 && max(diffuseColor.r, diffuseColor.g) < 0.016) { reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, vec3(0.008)); reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.008)); } // the black inside of steps and slots: the light of a blast close by, which knows no shadow, does not shine through the hull into them' : '')).replace('#include <common>', `#include <common>\nuniform float uLight; varying vec3 vPushed;\n${COMMON}\nuniform sampler2D uNoise; uniform vec3 uSun; uniform float uTime, uSail, uOpen, uStump; uniform vec4 uTear[${MAX_TEARS}];\n${old ? '' : `\n#define TILED ${tiled}\n` + (coat?.paint ?? PAINT) + WET_GLSL + LAP_GLSL + TRICKLES + 'float lapOn = 0.0, lapHigh = 9.0, lapMark = 0.0; vec2 lapStir = vec2(0.0);'}\n float inside = 0.0, torn = 0.0, scorch = 0.0, scraped = 0.0, dentOn = 0.0; vec2 dentSlope = vec2(0.0);`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        ${coat && !parts ? `for (int i = 0; i < ${MAX_TEARS}; i++) { vec4 h = uTear[i]; if (h.z <= 0.0) break; float t = atan(vHull.x, vHull.y) - h.y; t += t > 3.14159 ? -6.28319 : t < -3.14159 ? 6.28319 : 0.0; if (length(vec2(t * h.w, vHull.z - h.x)) < h.z) discard; }` : '' /* torn open: what is there is drawn from a list of its own, cut and bent (damage/rend.js) */}
        ${old ? '' : `${SAIL}\n        diffuseColor.rgb *= vColor.rgb; float grain = paintHull(diffuseColor.rgb, vHull, floor(vPaint.z + 0.5));`}
        pushed = vPushed; float damp = 0.0, film = 0.0, rill = 0.0, wetGrain = 0.5;${old ? '' : ' seaTop = uSeaAt;' + (coat?.wetted ?? String)(sailed(WETTED)) + (coat?.wash ?? '')}
        float broken = 0.0; if (uCut.x > -90.0 || uCut.y < 90.0) { float at = ragged(vHull) + (uOpen > 1.5 ? (lumps(vHull * 2.7) - 0.5) * 1.1 + (lumps(vHull * vec3(9.0, 9.0, 3.0)) - 0.5) * 0.4 : 0.0), room = min(at - uCut.x, uCut.y - at); bool strips = uStump > 0.0 && vHull.y < 6.6; if (strips) room = min(vHull.z - uCut.x, uCut.y - vHull.z) - uStump; /* from there on the torn strips of the hull are a shape of their own (dev/damage/stump.js) */ if (room < 0.0) discard; broken = 1.0 - smoothstep(0.0, 9.0, room); if (uStump > 0.0) broken *= 0.12; if (!strips) torn = 1.0 - smoothstep(0.1, 0.4, room); scorch = 0.9 * (1.0 - smoothstep(0.6, 4.5, room)); }
        float rough = 0.5, glow = 0.0, nearHole = 0.0; if (${old ? 'true' : `scorch > 0.0 || uCrush > 0.0 || uDented > 0 || ${Array.from({ length: MAX_SCARS }, (_, i) => `uScars[${i}].w > 0.0`).join(' || ')}`}) rough = lumps(vHull * 1.7) * 0.6 + lumps(vHull * 4.3) * 0.4; // only damage asks for it
        bool rides = ${old ? 'false' : RIDING};
        ${old ? '' : MARKED}
        for (int i = 0; i < ${MAX_SCARS}; i++) {
          vec4 s = uScars[i]; if (s.w <= 0.0 || rides) continue;
          float d = distance(vHull, s.xyz) / s.w, edge = 0.34 + 0.34 * rough;
          if (d < edge) discard;
          nearHole = max(nearHole, 1.0 - smoothstep(edge, edge + 1.5, d));
          torn = max(torn, (1.0 - smoothstep(edge, edge + 0.07, d)) * (uOpen > 0.5 ? 0.35 : 1.0)); // where the rooms are drawn behind the hole, a bright rim all round reads as an outline
          scorch = max(scorch, (1.0 - smoothstep(0.5, 1.7 + rough * 1.3, d)));
          glow += exp(-d * 1.1) * (0.55 + 0.45 * sin(uTime * 23.0 + float(i) * 2.0) * sin(uTime * 7.3 + float(i)));
        }
        if (uCrush > 0.0) { scorch = max(scorch, uCrush * 0.35 * smoothstep(0.5, 0.75, rough)); torn = max(torn, uCrush * smoothstep(0.71, 0.76, rough) * 0.5); }
        #ifdef INSIDE
          // Daylight reaches in only as far as the opening lets it, over soot, oil and rust
          inside = 1.0; torn *= 0.25;
          float soot = lumps(vHull * vec3(0.9, 1.6, 0.9) + 7.0) * 0.6 + rough * 0.4, open = max(broken * broken, nearHole);
          diffuseColor.rgb *= vShine > 1.5 ? 1.0 : (0.1 + 0.62 * open) * mix(1.15, 0.3, smoothstep(0.35, 0.75, soot));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.r * vec3(0.75, 0.42, 0.24), 0.6 * smoothstep(0.62, 0.8, lumps(vHull * 2.6 + 3.0)) * (1.0 - vShine * 0.5));
          scorch = max(0.0, scorch * 1.25 - 0.45);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.006, 0.0055, 0.005), scorch * (0.72 + 0.28 * rough));
        float bits = 0.5; if (torn > 0.0) bits = lumps(vHull * 9.0);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.115, 0.113, 0.108), scraped), vec3(0.06, 0.058, 0.054) * (0.35 + 1.1 * bits), torn * 0.8);
        if (!gl_FrontFacing && ${parts ? 'false' : 'true'}) { // looking in through a hole: frames, stringers and whatever is burning
          inside = 1.0;
          float frame = smoothstep(0.80, 0.88, abs(sin(vHull.z * 1.9))), beam = smoothstep(0.90, 0.96, abs(sin(atan(vHull.x, vHull.y) * 8.0)));
          diffuseColor.rgb = mix(vec3(0.018, 0.02, 0.021), vec3(0.11, 0.115, 0.11), max(frame, beam * 0.8));
          if (uOpen > 0.5) { /* somebody draws the real rooms before this, and where none is the space between the hulls is dark */ float rib = smoothstep(0.55, 0.75, abs(sin(vHull.z * 5.2))), line = smoothstep(0.90, 0.95, abs(sin(atan(vHull.x, vHull.y) * 24.0))); diffuseColor.rgb = mix(vec3(0.007, 0.0068, 0.0065), vec3(0.030, 0.026, 0.022), max(rib * (0.5 + 0.5 * line), line * 0.7)) * (0.45 + 1.1 * lumps(vHull * 3.1)) * (1.0 - 0.6 * scorch); } // torn open to the sea, with the rooms drawn inside: close frames, rust and soot in the dark
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (old ? '' : slope + (coat?.grain ?? '') + PRESSED) + ' if (vBent > 0.02) normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), 0.85 * smoothstep(0.12, 0.75, vBent)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (old ? '' : 'if (vPaint.z > 5.5) totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.84, 0.62) * (vPaint.w / 255.0) * (1.0 - scorch);\n') + ' if (glow > 0.0 || broken > 0.0) totalEmissiveRadiance += vec3(1.0, 0.36, 0.09) * (glow * inside * 0.42 * (1.0 - uCrush) + uBurn * broken * (0.25 + 1.6 * inside) * (0.5 + 0.5 * lumps(vHull * 0.8 + uTime * 2.0)));'
        + (parts === 'inside' ? '\n { float on = step(1.5, vShine) * step(0.45, hash3(floor(vHull * 0.7))) * (1.0 - scorch); totalEmissiveRadiance = min(totalEmissiveRadiance, vec3(0.42, 0.15, 0.04)) * 0.4 + diffuseColor.rgb * (0.05 + 1.1 * on * (0.75 + 0.25 * sin(uTime * 31.0 + floor(vHull.z)))); }' : ''));
  };
  return mat;
}

// The same paint for what is never damaged: missiles and canisters
export function paintMaterial() {
  const mat = throughWater(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })), water = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'painted';
  mat.onBeforeCompile = (s) => {
    water(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 _paint; varying vec4 vPaint; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaint = _paint; vRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PAINT}\nvarying vec3 vRest;`).replace('#include <color_fragment>', '#include <color_fragment>\n float grain = paintHull(diffuseColor.rgb, vRest, floor(vPaint.z + 0.5));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPaint.x / 255.0 + (grain - 0.5) * 0.16, 0.05, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPaint.y / 255.0;');
  };
  return mat;
}

// How far the deck above a place has been pushed down by the hits and dents near it, much as the shader above does it: for what stands on it
const hollow = (d) => { const k = clamp(1 - d, 0, 1); return k * k * (3 - 2 * k); };
export function sunkAt(u, x, y, z) {
  let down = 0, most = 0; const r = Math.hypot(x, y);
  for (const s of u.uScars.value) if (s.w > 0) down += s.w * 0.36 * Math.exp(-(((x - s.x) ** 2 + (y - s.y) ** 2 + (z - s.z) ** 2) / (s.w * 1.05) ** 2));
  for (let i = 0; i < u.uDented.value; i++) { const s = u.uDents.value[i]; most = Math.max(most, hollow(Math.hypot(x - s.x, y - s.y, (z - s.z) * 0.82) / s.w) * s.w * (0.06 + 0.17 * u.uDeep.value[i])); }
  return (down + most) * y / r;
}

// How far out the skin really is, with its raised deck: the furthest corner in each patch of the hull, 1.5 m long and a 48th of the way round
const ALONG = 74, ROUND = 48; let skinAt = null;
export function measureSkin(geo) {
  if (skinAt) return; skinAt = new Float32Array(ALONG * ROUND); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, y), least = radiusAt(z); if (y > 6.1 || Math.abs(z) > 42 || r < least - 0.3 || r > least + 1.3) continue; // not the sail or the fins
    const k = Math.floor((z + 55) / 1.5) * ROUND + ((Math.round((Math.atan2(x, y) / 6.28319) * ROUND) + ROUND) % ROUND); if (r > skinAt[k]) skinAt[k] = r;
  }
}
function skinRadius(z, a) {
  const f = (a / 6.28319) * ROUND, i = Math.floor(f), row = clamp(Math.floor((z + 55) / 1.5), 0, ALONG - 1) * ROUND, at = (n) => skinAt?.[row + (((n % ROUND) + ROUND) % ROUND)] || radiusAt(z);
  return at(i) + (at(i + 1) - at(i)) * (f - i);
}
// The same lumps as in the shader above
const hash3 = (x, y, z) => { const f = (v) => { const q = v * 0.3183 + 0.1; return (q - Math.floor(q)) * 17; }, a = f(x), b = f(y), c = f(z), v = a * b * c * (a + b + c); return v - Math.floor(v); };
function lumps(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), m = (a, b, t) => a + (b - a) * t, h = (p, q, r) => hash3(i + p, j + q, k + r);
  return m(m(m(h(0, 0, 0), h(1, 0, 0), u), m(h(0, 1, 0), h(1, 1, 0), u), v), m(m(h(0, 0, 1), h(1, 0, 1), u), m(h(0, 1, 1), h(1, 1, 1), u), v), w);
}

// Plates peeled back around the hole of one hit, rooted in the plating where the shader has pushed it to
export function tornPlates([z, a, r], mat) {
  const pos = [], idx = [], p = new THREE.Vector3(), n = 24;
  const rnd = (i) => { const v = Math.sin(i * 91.7 + z * 12.9 + a * 78.2) * 43758.5; return v - Math.floor(v); };
  const R0 = Math.max(1, radiusAt(z)), mid = hullPoint(z, a);
  const at = (ang, rho, h) => {
    const q = z + Math.cos(ang) * rho, b = a + (Math.sin(ang) * rho) / R0, out = skinRadius(q, b); p.set(Math.sin(b) * out, Math.cos(b) * out, q);
    const k = Math.exp(-((p.distanceTo(mid) / (r * 1.05)) ** 2)), sunk = r * 0.36 * k * (0.7 + 0.6 * lumps(p.x * 0.6, p.y * 0.6, p.z * 0.6)), to = (out - sunk + h) / out; pos.push(p.x * to, p.y * to, q);
  };
  for (let i = 0; i < n; i++) {
    const c = ((i + rnd(i) * 0.7) / n) * Math.PI * 2, w = 0.1 + rnd(i + 20) * 0.12, out = rnd(i + 40) < 0.4 ? 1 : -1, len = r * (0.07 + 0.17 * rnd(i + 60) ** 2), b = pos.length / 3;
    at(c - w, r * 0.62, 0.05); at(c + w, r * 0.62, 0.05);
    at(c - w * 0.8, r * (0.5 + 0.05 * rnd(i + 9)), out * len * 0.35); at(c + w * 0.75, r * (0.49 + 0.06 * rnd(i + 11)), out * len * 0.4);
    at(c - w * (0.5 * rnd(i + 80) - 0.1), r * (out > 0 ? 0.5 : 0.4), out * len * (0.8 + 0.5 * rnd(i + 13))); at(c + w * (0.2 + 0.5 * rnd(i + 90)), r * (out > 0 ? 0.52 : 0.36), out * len * (0.7 + 0.6 * rnd(i + 17)));
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); g.dispose();
  return new THREE.Mesh(flat, mat);
}
