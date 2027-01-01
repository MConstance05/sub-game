import next from './src/dev/boats/next.js';import {BOATS} from './src/boats/index.js';BOATS.next=next;
import './src/dev/damage/rules.js';import {begin} from './src/sim/boatrules.js';
import {duel,run,DT} from './test/helpers.js';
const depth=+process.argv[2]||60,z=+(process.argv[3]??-31),ang=+(process.argv[4]??1.2),seed=+process.argv[5]||1;
const {g,a}=duel({seed,practice:false});a.boat='next';begin(g,a);Object.assign(a,{y:-depth,orderY:-depth,thr:3,v:6});run(g,1);
console.log(JSON.stringify(g.snapshotFor('a').me.dm));
const R=6.4,at={x:a.x+Math.sin(ang)*R,y:a.y+Math.cos(ang)*R,z:a.z+z,...(process.argv[6]?{fast:true}:{})};
g.strike(a,37,'b','torpedo',1,at);console.log('hole',a.dmg.holes.map(h=>[h.room,h.area.toFixed(2)]),'hull',a.hull);
for(let t=0;t<=150;t+=t<50?5:10){const d=a.dmg;console.log(String(t).padStart(3),'y',a.y.toFixed(0),'p',(a.pitch*57.3).toFixed(1),'r',(a.roll*57.3).toFixed(1),'w',Object.entries(d.water).filter(e=>e[1]>1).map(([k,v])=>k+':'+v.toFixed(0)).join(),'in',Object.entries(d.inflow).map(([k,v])=>v.toFixed(1)).join(),'left',d.holes.map(h=>h.left.toFixed(2)).join(),'pw',a.fit.power,'pump',a.fit.pumps,'v',a.v.toFixed(1),'lim',a.limit.toFixed(0),d.teams.map(t=>`[${t.stage} ${t.job?.kind??''} ${t.job?.target??''} ${t.at.map(v=>v.toFixed(0))}]`).join(''));
const st=performance.now();const ev=run(g,t<50?5:10);console.log('     ',(performance.now()-st).toFixed(0)+'ms',ev.filter(e=>['breach','part','door','sealed','flooded','team','boat','folded','lost','sunk'].includes(e.e)).map(e=>e.e+':'+(e.id??e.room??e.n??'')+(e.state??'')).join(' ').slice(0,300));if(!a.alive)break}
console.log(JSON.stringify(g.snapshotFor('a').me.dm));
