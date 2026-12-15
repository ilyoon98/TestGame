// Rebuild the individual pixel art pieces with the installed Pixelcore skill.
// node tools/render-art.mjs [absolute path to the pixelcore skill]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drawWorkshop } from "./workshop-art.mjs";

const prototype = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pixelcore = resolve(process.argv[2] ?? join(process.env.USERPROFILE ?? "", ".agents/skills/pixelcore"));
const load = relative => import(pathToFileURL(join(pixelcore, relative)).href);
const {
  PixelBuf, shapePoly, shapeRect, shapeEllipse, shapeEdge, paintSurface, formFlat,
  formBevel, formPlane, formRound, formRelief, formFacet, formRidged, patternOf, bakeOcclusion,
  setFrame,
} = await load("assets/engine/pixelcore.js");
const { encodePNG } = await load("scripts/lib/png.mjs");

setFrame(480,160);
const COLORS = {
  enamel: [0x183534,0x23453f,0x294c46,0x30554e,0x365e56],
  ink: [0x142926,0x203d39,0x34534c,0x4f6b61,0x749082],
  petrol: [0x143b3a,0x25605a,0x397b72,0x56998b,0x8eb7a0],
  iron: [0x293235,0x444d50,0x697975,0x869890,0xaab9a8],
  ivory: [0x967f58,0xbda579,0xdbca9d,0xf4e4b6,0xfff5ce],
  amber: [0x775025,0x9c642b,0xcd883a,0xefb94e,0xffdd78],
  slate: [0x3e4544,0x595f59,0x757a70,0x95958a,0xbab5a3],
  amethyst: [0x47315f,0x6a438a,0x9259c1,0xb98ce6,0xe4c9fc],
  malachite: [0x1e4939,0x28674b,0x3e9272,0x6bb790,0xa1d2a2],
  pyrite: [0x604427,0x89622b,0xb69241,0xe5bf60,0xffdf88],
  calcite: [0x526e68,0x78948a,0xa0b7a4,0xcbd7bc,0xeff3d7],
  brass: [0x66351b,0x9b5425,0xd8872b,0xf5b536,0xffe379],
  signal: [0x5a3026,0x983932,0xc7583c,0xef7b45,0xffb56a],
  glass: [0x133545,0x29617a,0x49969e,0x82d7c2,0xd6ffdf],
  paper: [0x765637,0xad8555,0xddbf88,0xf3e4bf,0xfff8dc],
};
const lookup = new Map();
for (const ramp of Object.values(COLORS)) for (const [step,color] of ramp.entries()) lookup.set(color, {ramp,step});
const flat = formFlat();
const topFace = formPlane({pitch:42,yaw:13});
const sideFace = formPlane({yaw:-48,pitch:8});
const front = formPlane({yaw:18,pitch:-6});
const metal = patternOf("streaks", {cell:8,along:"u",amount:.25,seed:46});
const wear = patternOf("grain", {cell:11,align:"facets",small:false,seed:11});
const strata = patternOf("streaks", {cell:7,along:"u",amount:.48,seed:220});

function surface(pb, shape, name, options = {}) {
  const { body = 2, z = .45, form = formBevel(shape,{width:2,depth:2}), pattern, emis=0 } = options;
  paintSurface(pb, shape, form, {ramp:COLORS[name],body,pattern,emis}, {z,ztest:false});
}
function rect(pb,x,y,w,h,name,options) {
  surface(pb,shapeRect(x,y,w,h),name,options);
}
function poly(pb,pts,name,options) {
  surface(pb,shapePoly(pts),name,options);
}
function oval(pb,cx,cy,rx,ry,name,options = {}) {
  const box=[cx-rx,cy-ry,rx*2,ry*2];
  surface(pb, shapeEllipse(cx,cy,rx,ry),name,{form:formRound({of:"dome",box,bands:4}),...options});
}
function box(pb,x,y,w,h,dx,dy,name,z=.45,body=2,pattern=metal) {
  poly(pb,[[x+w,y],[x+w+dx,y+dy],[x+w+dx,y+h+dy],[x+w,y+h]],name,{form:sideFace,z:z+.008,body,pattern});
  poly(pb,[[x,y],[x+dx,y+dy],[x+w+dx,y+dy],[x+w,y]],name,{form:topFace,z:z+.006,body,pattern});
  rect(pb,x,y,w,h,name,{z,body,pattern});
}
function bolts(pb,points,z=.35) {
  for(const [x,y] of points) {
    rect(pb,x,y,4,4,"ink",{body:1,z});
    rect(pb,x,y,2,2,"ivory",{body:2,z:z-.01,form:topFace});
  }
}
function safety(pb,x,y,w,z=.34) {
  rect(pb,x,y,w,8,"amber",{z,body:3});
  for(let i=0;i<=w-10;i+=11) poly(pb,[[x+i,y+8],[x+i+5,y],[x+i+10,y],[x+i+5,y+8]],"ink",{z:z-.01,form:flat,body:1});
}
function ore(pb,x,y,w,h,seed) {
  const shift=(seed%5)-2;
  const vertices=[[.02,.60],[.18,.27],[.42,.10],[.65,.04],[.87,.23],[.99,.56],[.91,.81],[.65,.97],[.31,.94],[.09,.82]];
  const shape=shapeEdge(shapePoly(vertices.map(([u,v],i)=>[
    Math.round(x+u*w+(i%3===0?shift:0)),Math.round(y+v*h+(i%4===1?shift:0)),
  ])),{kind:"chip",amp:1.5,cell:5,seed});
  const form=formFacet(formRelief({shape,round:5,bulge:.21,facets:4,seed}),{cell:7,seed,tilt:.53});
  surface(pb,shape,"slate",{form,pattern:wear,z:.32,body:2});
}
function crystal(pb,kind,x,y,w,h,z=.30) {
  const part=(pts,form,body) => poly(pb,pts.map(([u,v])=>[Math.round(x+u*w),Math.round(y+v*h)]),kind,{form,z,body});
  if(kind==="amethyst") {
    part([[.02,.72],[.14,.40],[.31,.46],[.39,.16],[.58,.02],[.70,.16],[.69,.42],[.87,.30],[.98,.47],[.97,.80],[.70,.98],[.27,.95]],sideFace,1);
    part([[.32,.56],[.39,.16],[.58,.02],[.58,.26],[.51,.79],[.38,.91]],topFace,3);
    part([[.12,.52],[.23,.42],[.30,.60],[.32,.85],[.17,.78]],front,3);
    part([[.71,.52],[.87,.30],[.90,.53],[.87,.81],[.68,.89]],topFace,2);
    return;
  }
  if(kind==="malachite") {
    const shape=shapePoly([[0,.64],[.10,.37],[.33,.19],[.56,.17],[.70,.07],[.90,.18],[1,.58],[.89,.90],[.61,.98],[.23,.95]].map(([u,v])=>[x+u*w,y+v*h]));
    const form=formRound({of:"dome",box:[x,y,w,h],bands:4});
    surface(pb,shape,kind,{form,pattern:frame=>Math.floor((Math.hypot(frame.u-.34*w,frame.v-.45*h)*.62)%5)-2,z,body:2});
    return;
  }
  if(kind==="pyrite") {
    part([[.09,.30],[.52,.09],[.97,.26],[.94,.76],[.53,.96],[.09,.78]],front,2);
    part([[.09,.30],[.52,.09],[.97,.26],[.54,.48]],topFace,3);
    part([[.54,.48],[.97,.26],[.94,.76],[.53,.96]],sideFace,1);
    return;
  }
  part([[.04,.65],[.31,.12],[.73,.06],[.97,.35],[.71,.88],[.34,1]],topFace,3);
  part([[.04,.65],[.43,.64],[.71,.88],[.34,1]],front,2);
  part([[.43,.64],[.97,.35],[.71,.88]],sideFace,2);
}
function crusher(pb) {
  poly(pb,[[3,19],[15,4],[81,4],[93,19],[93,109],[3,109]],"petrol",{z:.52,body:1,form:sideFace});
  poly(pb,[[5,24],[17,8],[79,8],[91,24],[91,108],[5,108]],"ivory",{z:.49,body:3,pattern:metal});
  poly(pb,[[17,33],[26,25],[70,25],[79,33],[79,108],[17,108]],"ink",{z:.47,body:0,form:sideFace});
  rect(pb,20,33,5,69,"petrol",{z:.45,body:2,form:front});
  rect(pb,71,33,5,69,"petrol",{z:.45,body:2,form:sideFace});
  box(pb,18,15,57,11,4,-3,"ivory",.43,2);
  box(pb,5,95,18,11,3,-3,"petrol",.41,2);
  box(pb,73,95,18,11,3,-3,"petrol",.41,2);
  bolts(pb,[[9,25],[83,25],[11,98],[81,98],[28,18],[64,18]],.40);
  rect(pb,80,37,8,16,"iron",{z:.40,body:1});
  rect(pb,82,39,4,3,"malachite",{z:.39,body:4,emis:55});
  rect(pb,82,46,4,3,"amber",{z:.39,body:3,emis:80});
}
function piston(pb) {
  const round=formRound({of:"cylinder",box:[24,1,17,33],bands:4});
  rect(pb,24,0,17,31,"iron",{z:.36,body:3,form:round,pattern:metal});
  box(pb,9,23,46,14,6,-5,"ivory",.34,3);
  safety(pb,10,27,44,.32);
  for(const x of [11,21,33,46]) rect(pb,x,37,6,4,"iron",{z:.32,body:2});
}
function hopper(pb) {
  // A brass rim remains visible even against the dark press housing.
  poly(pb,[[4,6],[62,6],[68,17],[61,23],[10,26]],"ink",{form:front,body:0});
  box(pb,9,11,52,13,5,-6,"brass",.45,2);
  poly(pb,[[9,25],[65,19],[54,40],[39,49],[28,54],[23,44],[15,40]],"ivory",{z:.42,body:3,form:front,pattern:metal});
  poly(pb,[[6,7],[61,7],[65,16],[20,22],[10,17]],"ink",{z:.44,body:0,form:front});
  rect(pb,6,5,56,3,"ivory",{z:.43,body:3,form:topFace});
  ore(pb,10,4,21,15,51);
  ore(pb,25,1,22,17,78);
  ore(pb,42,4,19,12,27);
  poly(pb,[[7,14],[64,11],[65,17],[9,22]],"petrol",{z:.43,body:2,form:front});
  poly(pb,[[7,14],[64,11],[65,14],[8,17]],"brass",{z:.42,body:3,form:topFace});
  rect(pb,35,46,8,8,"iron",{z:.42,body:1});
  poly(pb,[[25,48],[42,46],[52,51],[59,57],[59,65],[53,68],[30,68],[24,62]],"petrol",{z:.41,body:2,form:front});
  poly(pb,[[42,53],[54,55],[59,59],[59,64],[54,66],[42,66]],"ink",{z:.39,body:0,form:sideFace});
  rect(pb,29,66,28,3,"ivory",{z:.37,body:2});
  rect(pb,28,53,8,9,"iron",{z:.37,body:1});
  rect(pb,29,54,6,5,"glass",{z:.36,body:3,emis:62});
  poly(pb,[[42,53],[53,54],[60,58],[59,60],[52,57],[42,56]],"brass",{z:.36,body:2});
  safety(pb,18,29,36,.38);
  bolts(pb,[[12,22],[51,24],[25,49]],.37);
}
function collector(pb, kind) {
  box(pb,13,19,66,32,7,-8,"petrol",.41,2);
  poly(pb,[[17,22],[24,12],[77,13],[74,28],[64,43],[30,43]],"ink",{form:topFace,z:.39,body:1});
  for (const [i,[x,y,w,h]] of [[24,22,20,17],[43,18,21,22],[57,25,15,15]].entries()) {
    crystal(pb,kind,x,y,w,h,.36-i*.003);
  }
  poly(pb,[[13,33],[29,42],[65,42],[79,28],[79,52],[70,56],[18,56]],"ivory",{form:front,z:.33,body:2});
  box(pb,30,46,31,8,3,-3,kind,.31,2);
  rect(pb,17,55,13,4,"ink",{z:.31,body:1});
  rect(pb,65,55,12,4,"ink",{z:.31,body:1});
  bolts(pb,[[17,38],[70,40]],.30);
}
function vein(pb,kind) {
  ore(pb,9,12,78,45,11);
  poly(pb,[[14,29],[27,21],[38,26],[52,19],[66,24],[82,22],[85,29],[67,35],[53,31],[38,39],[24,33],[14,39]],kind,{z:.29,form:topFace,body:2,pattern:strata});
  crystal(pb,kind,24,19,16,16,.26);
  crystal(pb,kind,47,17,16,16,.26);
  crystal(pb,kind,64,18,13,14,.25);
}
function attachment(pb) {
  box(pb,24,9,48,20,7,-7,"petrol",.44,2);
  safety(pb,28,15,40,.40);
  const teeth=[[[12,15],[29,21],[33,35],[27,47],[19,43],[22,36],[10,31],[8,21]],
    [[84,15],[67,21],[63,35],[69,47],[77,43],[74,36],[86,31],[88,21]]];
  for(const points of teeth) poly(pb,points,"ivory",{z:.37,form:front,body:3});
  for(const x of [13,75]) oval(pb,x+4,23,4,4,"amber",{z:.34,body:3});
  crystal(pb,"amethyst",28,37,20,21,.32);
  crystal(pb,"amethyst",50,38,21,20,.32);
}
function recovery(pb) {
  box(pb,17,33,62,21,8,-8,"petrol",.43,2);
  box(pb,21,10,11,26,4,-4,"iron",.45,3);
  box(pb,63,16,11,20,4,-4,"iron",.45,2);
  poly(pb,[[29,10],[59,10],[67,17],[64,23],[57,19],[39,19],[34,25],[28,23]],"malachite",{z:.39,form:sideFace,body:3});
  poly(pb,[[31,24],[20,22],[27,33],[39,29]],"malachite",{z:.37,form:topFace,body:3});
  crystal(pb,"malachite",43,34,23,16,.31);
  bolts(pb,[[19,43],[72,39]],.33);
}
function counter(pb) {
  box(pb,13,14,65,38,7,-8,"ivory",.43,3);
  rect(pb,23,23,41,17,"ink",{z:.39,body:0,form:flat});
  for(const x of [27,35,43,51,59]) rect(pb,x,25,4,11,"iron",{z:.36,body:3,form:sideFace});
  box(pb,37,44,29,9,5,-4,"petrol",.32,2);
  for(const [x,y,r] of [[46,45,5],[53,46,4],[56,43,4]]) oval(pb,x,y,r,3,"amber",{z:.31,body:3});
  bolts(pb,[[16,16],[70,16],[16,46]],.31);
}

function litPixels(pb, lamp) {
  bakeOcclusion(pb,{ reach:4,contact:.43,crevice:.28,levels:3 });
  const data=Buffer.alloc(pb.w*pb.h*4);
  for(let pixel=0;pixel<pb.w*pb.h;pixel++) {
    const byte=pixel*4;
    if(!pb.aux[byte]) continue;
    const color=(pb.albedo[byte]<<16)|(pb.albedo[byte+1]<<8)|pb.albedo[byte+2];
    const entry=lookup.get(color);
    const nx=(pb.aux[byte+2]-128)/127, ny=(pb.aux[byte+3]-128)/127;
    const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
    const facing=Math.max(0,-.49*nx-.48*ny+.73*nz);
    const x=pixel%pb.w, y=Math.floor(pixel/pb.w);
    const spill=lamp ? Math.max(0,1-Math.hypot(x-lamp[0],y-lamp[1])/lamp[2]) : 0;
    const ambient=pb.mat ? pb.mat[pixel*2+1]/255 : 0;
    const amount=Math.round((facing-.56)*2.15 + spill*.55 - ambient*1.4 + pb.aux[byte+1]/180);
    const lit=entry ? entry.ramp[Math.min(entry.ramp.length-1,Math.max(0,entry.step+amount))] : color;
    data[byte]=(lit>>>16)&255;
    data[byte+1]=(lit>>>8)&255;
    data[byte+2]=lit&255;
    data[byte+3]=255;
  }
  return data;
}
const out=resolve(process.argv[3] ?? join(prototype,"assets","pixel"));
mkdirSync(out,{recursive:true});

function piece(name,w,h,draw,lamp) {
  setFrame(w,h);
  const pb=new PixelBuf(w,h);
  draw(pb);
  mkdirSync(dirname(join(out,name)),{recursive:true});
  writeFileSync(join(out,name+".png"),encodePNG({width:w,height:h,data:litPixels(pb,lamp)}));
}
piece("crusher",96,124,crusher,[67,63,37]);
piece("piston",65,42,piston,[28,31,34]);
piece("hopper",72,70,hopper,[27,16,38]);
piece("coin",16,16,pb=>{
  poly(pb,[[5,1],[11,1],[15,5],[15,11],[11,15],[5,15],[1,11],[1,5]],"amber",{form:flat,body:0,z:.44});
  poly(pb,[[5,2],[11,2],[14,5],[14,10],[11,13],[5,13],[2,10],[2,5]],"amber",{form:topFace,body:3,z:.43});
  poly(pb,[[5,4],[10,4],[12,6],[12,9],[10,11],[5,11],[4,9],[4,6]],"amber",{form:flat,body:2,z:.42});
  rect(pb,5,3,5,1,"amber",{form:flat,body:4,z:.41});
  rect(pb,7,5,2,5,"ivory",{form:flat,body:3,z:.40});
});
piece("tread",20,28,pb=>{
  rect(pb,0,0,20,28,"ink",{form:front,body:2});
  rect(pb,1,0,3,27,"petrol",{form:sideFace,body:2});
  rect(pb,6,2,10,2,"petrol",{form:topFace,body:1});
  rect(pb,6,24,10,2,"ink",{form:topFace,body:0});
});
for(let i=0;i<5;i++) piece("ore-"+i,28,25,pb=>ore(pb,2,2,23,20,53+i*17));
for(const kind of ["amethyst","malachite","pyrite","calcite"]) {
  piece(kind,32,32,pb=>crystal(pb,kind,3,3,26,26));
  piece(kind+"-bin",96,64,pb=>collector(pb,kind),[60,17,51]);
  piece(kind+"-vein",96,64,pb=>vein(pb,kind),[64,22,51]);
}
piece("twin-crusher",96,64,attachment,[45,22,51]);
piece("recovery",96,64,recovery,[50,31,51]);
piece("scrap-value",96,64,counter,[48,27,51]);
piece("pyrite-scale",96,64,pb=>{
  box(pb,20,43,56,12,6,-5,"petrol",.48,2);
  box(pb,44,12,7,29,3,-3,"iron",.46,3);
  box(pb,19,16,54,4,4,-2,"ivory",.43,3);
  for(const x of [29,65]) {
    poly(pb,[[x,19],[x-12,34],[x+12,34]],"amber",{form:sideFace,body:1,z:.41});
    oval(pb,x,37,13,4,"ivory",{z:.39,body:2});
  }
  crystal(pb,"pyrite",21,24,15,11);
  rect(pb,39,46,19,5,"ink",{z:.29,body:0});
  rect(pb,45,47,7,3,"amber",{z:.27,body:3});
},[46,34,46]);
piece("calcite-polisher",96,64,pb=>{
  box(pb,15,43,65,12,5,-4,"petrol",.48,2);
  box(pb,23,20,50,23,6,-5,"ivory",.46,2);
  oval(pb,52,29,21,17,"iron",{z:.40,body:1});
  oval(pb,52,29,16,13,"calcite",{z:.38,body:3});
  oval(pb,52,29,7,6,"petrol",{z:.37,body:1});
  crystal(pb,"calcite",59,35,16,13);
  bolts(pb,[[22,47],[75,47]],.25);
},[52,28,47]);
piece("scrap-press",96,64,pb=>{
  box(pb,12,43,66,13,7,-4,"petrol",.46,2);
  box(pb,19,12,53,28,5,-5,"ivory",.44,2);
  rect(pb,27,19,37,22,"ink",{z:.42,body:1});
  box(pb,41,21,19,9,3,-2,"iron",.40,3);
  safety(pb,30,15,34,.38);
  ore(pb,33,37,26,10,32);
  bolts(pb,[[20,46],[72,46]],.24);
},[42,35,43]);
piece("mixed-counter",96,64,pb=>{
  box(pb,11,23,68,28,7,-7,"petrol",.48,2);
  rect(pb,15,26,58,20,"ink",{form:front,z:.44,body:1});
  crystal(pb,"amethyst",18,23,15,17);
  crystal(pb,"malachite",37,24,14,16);
  crystal(pb,"pyrite",55,24,15,15);
  rect(pb,16,43,56,7,"ivory",{z:.27,body:2});
  for(const x of [25,44,63]) rect(pb,x,45,3,2,"malachite",{z:.25,body:4,emis:65});
},[48,29,47]);
piece("augment-amethyst",96,64,pb=>{
  ore(pb,6,24,39,31,57);
  crystal(pb,"amethyst",28,10,44,44);
  crystal(pb,"amethyst",65,27,23,25);
},[53,22,39]);
piece("augment-malachite",96,64,pb=>{
  recovery(pb);
  crystal(pb,"malachite",63,27,25,26,.28);
},[61,29,43]);
drawWorkshop({piece, rect, poly, oval, box, bolts, safety, ore, crystal, flat, topFace, sideFace, front, metal});
console.log("Generated Pixelcore art in " + out);
