import next from './src/dev/boats/next.js';import {BOATS} from './src/boats/index.js';BOATS.next=next;
import './src/dev/damage/rules.js';import {begin} from './src/sim/boatrules.js';import {VITAL} from './src/dev/damage/numbers.js';
import {duel,seeded} from './test/helpers.js';
const {g,a}=duel({seed:3});const r=seeded(9);a.boat='next';const N=1500;
for(const weak of[0,1]){let dmg=0,dis=0,des=0,hat=0,vit=0,holes=[],cmd=0,cmdBig=0;const which={};
for(let i=0;i<N;i++){Object.assign(a,{hull:100,alive:true,scars:[],dents:[],razed:new Set(),y:-60,pitch:0,roll:0,flood:0});begin(g,a);if(weak)for(const k in a.dmg.strength)a.dmg.strength[k]=40;const z=-50+r()*93,b=r()*6.283;g.takeEvents();
 g.strike(a,37,'b','torpedo',1,{x:a.x+Math.sin(b)*6.4,y:a.y+Math.cos(b)*6.4,z:a.z+z});let v=0;
 for(const[id,h]of a.dmg.health){dmg++;if(h<40&&h>0)dis++;if(h<=0){des++;if(/^(cruise|silo|sam|anti|tube|mine|decoy)/.test(id))hat++;if(VITAL.test(id)){v=1;which[id]=(which[id]??0)+1}}}vit+=v;
 for(const h of a.dmg.holes){holes.push(h.area);if(h.room==='command'){cmd++;if(h.area>.5)cmdBig++}}}
holes.sort((x,y)=>x-y);console.log({weak,dmg:dmg/N,dis:dis/N,des:des/N,hat:hat/N,vital:vit/N,hole:[.1,.5,.9].map(q=>holes[Math.floor(q*holes.length)].toFixed(2)),big:holes.filter(h=>h>.5).length/holes.length,cmd:cmd/N,cmdBig:cmdBig/cmd});console.log(Object.entries(which).sort((x,y)=>y[1]-x[1]).slice(0,14).map(([k,v])=>k+(v/N*100).toFixed(1)).join(' '));}
