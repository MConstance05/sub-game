// Size and shape of the code: folders, largest functions, import cycles, shared changing variables, exports nobody imports.
//   node tools/assess/code-size.mjs
import fs from 'fs';import path from 'path';
import { createRequire } from 'module';
const root=path.resolve(import.meta.dirname,'../..').replaceAll('\\','/');
const { parseSync } = await import('file:///'+root+'/node_modules/rolldown/dist/experimental-index.mjs').catch(async()=>await import('file:///'+root+'/node_modules/rolldown/dist/utils-index.mjs'));
const files=[];(function w(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=d+'/'+f.name;if(f.isDirectory()){w(p)}else if(p.endsWith('.js'))files.push(p)}})(root+'/src');
const fns=[],graph={},lets=[],exps={},uses={};let longLines=0,total=0,comment=0;const byDir={};
for(const f of files){const src=fs.readFileSync(f,'utf8');const r=f.slice(root.length+1);
 const dir=r.split('/').slice(1,-1).join('/')||'root';const L=src.split('\n');byDir[dir]??={files:0,lines:0,bytes:0,long:0,fns:0};const B=byDir[dir];B.files++;B.lines+=L.length;B.bytes+=src.length;B.long+=L.filter(l=>l.length>200).length;
 const ast=parseSync(f,src);const prog=ast.program;graph[r]=[];exps[r]=[];
 for(const n of prog.body){
  if((n.type==='ImportDeclaration'||n.type==='ExportNamedDeclaration'||n.type==='ExportAllDeclaration')&&n.source?.value.startsWith('.')){const t=path.posix.join(path.posix.dirname(r),n.source.value.split('?')[0]);graph[r].push(t);for(const s of n.specifiers??[]){(uses[t]??=new Set()).add(s.type==='ImportNamespaceSpecifier'?'*':(s.imported?.name??s.local?.name??'default'))}}
  if(n.type==='VariableDeclaration'&&n.kind==='let')lets.push([r,n.declarations.map(d=>d.id.name??'pattern').join(',')]);
  if(n.type==='ExportNamedDeclaration'){const d=n.declaration;if(d?.type==='VariableDeclaration'){if(d.kind==='let')lets.push([r,'export '+d.declarations.map(x=>x.id.name).join(',')]);for(const x of d.declarations)if(x.id.name)exps[r].push(x.id.name)}else if(d?.id)exps[r].push(d.id.name)}
 }
 (function v(n,name){if(!n||typeof n!=='object')return;if(Array.isArray(n)){for(const c of n)v(c,name);return}
  if(/Function/.test(n.type)&&n.body){let br=0;(function c(q){if(!q||typeof q!=='object')return;if(Array.isArray(q)){q.forEach(c);return}if(/IfStatement|ConditionalExpression|LogicalExpression|For|While|SwitchCase|CatchClause/.test(q.type??''))br++;for(const k in q)if(k!=='type')c(q[k])})(n.body);
   const txt=src.slice(n.start,n.end);fns.push({f:r,name:n.id?.name??name??'?',lines:txt.split('\n').length,bytes:n.end-n.start,br});B.fns++}
  const nm=n.type==='MethodDefinition'||n.type==='Property'||n.type==='PropertyDefinition'?n.key?.name:n.type==='VariableDeclarator'?n.id?.name:n.type==='AssignmentExpression'?(n.left?.property?.name??n.left?.name):undefined;
  for(const k in n)if(k!=='type')v(n[k],nm)})(prog.body);
}
console.table(byDir);
console.log('largest by bytes');for(const x of fns.sort((a,b)=>b.bytes-a.bytes).slice(0,40))console.log(x.bytes,x.lines,'br',x.br,x.f,x.name);
console.log('mutable module lets',lets.length);const m={};for(const[a,b]of lets)(m[a]??=[]).push(b);for(const a in m)console.log(' ',a,m[a].join(' | ').slice(0,200));
// SCC
let idx=0;const st=[],I={},Lw={},on={},scc=[];function sc(v){I[v]=Lw[v]=idx++;st.push(v);on[v]=1;for(const w of graph[v]??[]){if(!graph[w])continue;if(I[w]===undefined){sc(w);Lw[v]=Math.min(Lw[v],Lw[w])}else if(on[w])Lw[v]=Math.min(Lw[v],I[w])}if(Lw[v]===I[v]){const c=[];let w;do{w=st.pop();on[w]=0;c.push(w)}while(w!==v);if(c.length>1)scc.push(c)}}
Object.keys(graph).forEach(v=>I[v]===undefined&&sc(v));console.log('cycles');for(const c of scc)console.log(c.length,c.join(' '));
const cross={};for(const a in graph)for(const b of graph[a]){const da=a.split('/').slice(1,-1).join('/')||'root',db=b.split('/').slice(1,-1).join('/')||'root';if(da!==db)cross[da+'->'+db]=(cross[da+'->'+db]??0)+1}console.log(cross);
const fin={};for(const a in graph)for(const b of graph[a])fin[b]=(fin[b]??0)+1;console.log('fan-in',Object.entries(fin).sort((a,b)=>b[1]-a[1]).slice(0,15));console.log('fan-out',Object.entries(graph).map(([a,b])=>[a,new Set(b).size]).sort((a,b)=>b[1]-a[1]).slice(0,10));
let dead=[];for(const f in exps){const u=uses[f]??new Set();if(u.has('*'))continue;for(const e of exps[f])if(!u.has(e))dead.push(f+':'+e)}console.log('exports not imported in src',dead.length,dead.join(' ').slice(0,3500));
console.log('orphans',files.map(f=>f.slice(root.length+1)).filter(f=>!fin[f]));
