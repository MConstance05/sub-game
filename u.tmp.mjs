import next from './src/dev/boats/next.js';import {BOATS} from './src/boats/index.js';BOATS.next=next;
import './src/dev/damage/rules.js';import {begin} from './src/sim/boatrules.js';import {duel,run} from './test/helpers.js';
const {g,a}=duel({seed:6});a.boat='next';begin(g,a);Object.assign(a,{y:-200,orderY:-200,thr:3,v:6});run(g,1);
g.strike(a,37,'b','torpedo',1,{x:a.x+Math.sin(2)*6.4,y:a.y+Math.cos(2)*6.4,z:a.z-45});run(g,55);let was='';
for(let i=0;i<90;i++){run(g,1/30);const t=a.dmg.teams.map(t=>[t.stage,t.job?.kind,t.job?.target,!!t.way,t.pause.toFixed(1),t.t.toFixed(1),t.lost].join()).join(' | ');if(t.replace(/[\d.]+,(true|false)/g,'')!==was)console.log(i,t);was=t.replace(/[\d.]+,(true|false)/g,'')}
