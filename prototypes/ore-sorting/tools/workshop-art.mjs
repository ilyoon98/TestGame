// Small workshop paintings. All coordinates are local to the piece, in art pixels.
// The host supplies the Pixelcore paint, light and PNG export functions.
export function drawWorkshop(kit) {
  const { piece, rect, poly, oval, box, bolts, safety, ore, crystal, flat, topFace, sideFace, front, metal } = kit;
  const gems = ["calcite", "malachite", "amethyst", "pyrite"];

  function paint(pb) {
    const slab = (x, y, w, h, mat = "ink", body = 1, form = flat) =>
      rect(pb, x, y, w, h, mat, { form, body, z: .31 });
    const path = (points, mat = "ink", body = 1, form = flat) =>
      poly(pb, points, mat, { form, body, z: .31 });
    const dome = (x, y, rx, ry, mat = "ink", body = 1) =>
      oval(pb, x, y, rx, ry, mat, { body, z: .32 });
    const plate = (x, y, w, h, mat = "petrol", body = 2, cut = 3) => {
      const skin = (a, b, u, v, c) => [[a+c,b],[a+u-c,b],[a+u,b+c],[a+u,b+v-c],
        [a+u-c,b+v],[a+c,b+v],[a,b+v-c],[a,b+c]];
      path(skin(x,y,w,h,cut), "ink", 0);
      path(skin(x+2,y+2,w-4,h-4,Math.max(1,cut-1)), mat, body, front);
      slab(x+cut+1,y+2,w-cut*2-2,2,mat,Math.min(4,body+1),topFace);
      slab(x+cut+1,y+h-5,w-cut*2-2,3,mat,Math.max(0,body-1),sideFace);
    };
    function beam(x1,y1,x2,y2,w,mat="ink",body=1,form=front) {
      const k=w/(2*Math.hypot(x2-x1,y2-y1));
      const dx=Math.round((y2-y1)*k), dy=Math.round((x1-x2)*k);
      path([[x1+dx,y1+dy],[x2+dx,y2+dy],[x2-dx,y2-dy],[x1-dx,y1-dy]],mat,body,form);
    }
    function gleam(x,y,r=6) {
      const size = Math.max(2, Math.round(r/3));
      path([[x,y-r],[x+size,y-size],[x+r,y],[x+size,y+size],[x,y+r],[x-size,y+size],[x-r,y],[x-size,y-size]],"brass",2);
      slab(x-1,y-r+2,2,r*2-4,"paper",4);
      slab(x-r+2,y-1,r*2-4,2,"paper",4);
    }
    function hub(x,y,r,mat="brass") {
      dome(x,y,r,r,"ink",0);
      dome(x,y-1,r-2,r-2,mat,2);
      if (r>=6) {
        dome(x,y,r*.42,r*.42,"ink",1);
        slab(x-2,y-2,4,3,"paper",3,topFace);
      }
    }
    function wheel(x,y,r,mat="petrol",rotation=0) {
      const profile = Array.from({length:48},(_,i)=>{
        const theta = i*Math.PI/24+rotation;
        const size = (i%4===0||i%4===3) ? r*.82 : r;
        return [x+Math.round(Math.cos(theta)*size),y+Math.round(Math.sin(theta)*size)];
      });
      path(profile,"ink",0);
      path(profile.map(([u,v])=>[Math.round(x+(u-x)*.86),Math.round(y+(v-y)*.86)]),mat,2,front);
      dome(x,y,r*.68,r*.68,"ink",0);
      dome(x,y,r*.57,r*.57,mat,1);
      hub(x,y,Math.ceil(r*.42),"brass");
    }
    function plus(x,y,mat="brass") {
      slab(x-4,y-10,8,20,"ink",0);slab(x-10,y-4,20,8,"ink",0);
      slab(x-2,y-8,4,16,mat,3);slab(x-8,y-2,16,4,mat,3);
    }
    function coin(x,y,r=10) {
      dome(x+1,y+1,r+1,r+1,"brass",0);
      dome(x,y,r,r,"brass",3);
      dome(x,y,r-2,r-2,"brass",1);
      dome(x,y,r-3,r-3,"brass",2);
      slab(x-2,y-Math.floor(r*.55),Math.max(3,Math.round(r*.35)),Math.round(r*1.05),"brass",4,topFace);
      slab(x-r+3,y-Math.floor(r*.6),3,2,"paper",4);
    }
    function coins(x,y,num=3) {
      for(let i=0;i<num;i++){
        const cy=y-i*5;
        dome(x,cy+3,14,5,"brass",0);
        dome(x,cy+1,13,5,"brass",2);
        slab(x-8,cy+2,3,3,"brass",4);
        if(i===num-1){
          dome(x,cy-1,13,5,"brass",4);dome(x,cy-1,9,3,"brass",2);
          slab(x-3,cy-3,4,3,"brass",4);
        }
      }
    }
    function stone(x,y,r=12) {
      path([[x-r-1,y+2],[x-r+3,y-r+4],[x+4,y-r-1],[x+r+1,y-4],[x+r,y+6],[x+5,y+r],[x-5,y+r],[x-r-1,y+7]],"ink",0);
      ore(pb,x-r+1,y-r+1,2*r-1,2*r-2,x+2*y);
    }
    function gem(kind,x,y,r=11,lit=true) {
      crystal(pb,kind,x-r,y-r,2*r,2*r);
      if(lit&&r>=9)gleam(x-Math.floor(r*.38),y-Math.floor(r*.53),4);
    }
    function arrow(x,y,dx,dy,mat="brass") {
      const length=Math.hypot(dx,dy);
      const pts = [[0,-4],[length-10,-4],[length-10,-10],[length+1,0],[length-10,10],[length-10,4],[0,4]];
      const orient = shape => shape.map(([u,v])=>[x+Math.round((u*dx-v*dy)/length),y+Math.round((u*dy+v*dx)/length)]);
      path(orient(pts),"ink",0);
      path(orient([[2,-2],[length-8,-2],[length-8,-5],[length-2,0],[length-8,5],[length-8,2],[2,2]]),mat,3,topFace);
    }
    function loop(x,y,mat="brass",reverse=false) {
      const at = pts => pts.map(([a,b])=>[x+a*(reverse?-1:1),y+b]);
      path(at([[-34,-2],[-29,-15],[-15,-24],[5,-26],[20,-20],[24,-25],[29,-5],[8,-6],[13,-12],[3,-16],[-11,-15],[-21,-9],[-26,1]]),"ink",0);
      path(at([[-31,-3],[-27,-14],[-14,-22],[4,-24],[20,-17],[23,-21],[26,-7],[13,-8],[16,-13],[4,-18],[-12,-17],[-23,-10],[-27,-2]]),mat,3,front);
      path(at([[34,2],[29,15],[15,24],[-5,26],[-20,20],[-24,25],[-29,5],[-8,6],[-13,12],[-3,16],[11,15],[21,9],[26,-1]]),"ink",0);
      path(at([[31,3],[27,14],[14,22],[-4,24],[-20,17],[-23,21],[-26,7],[-13,8],[-16,13],[-4,18],[12,17],[23,10],[27,2]]),mat,3,front);
    }
    function gauge(x,y,r,needle=1) {
      dome(x,y,r+3,r+3,"ink",0);dome(x,y,r+1,r+1,"brass",2);
      dome(x,y,r-2,r-2,"ink",0);dome(x,y,r-4,r-4,"paper",3);
      for(let i=-3;i<=3;i++){
        const a=i*Math.PI/6, px=Math.round(x+Math.sin(a)*(r-7)), py=Math.round(y-Math.cos(a)*(r-7));
        slab(px-1,py-1,3,3,i>1?"signal":"ink",i>1?2:0);
      }
      beam(x,y,x+needle*(r-8),y-9,4,"signal",2);
      hub(x,y,5);
    }
    function crown(x,y) {
      const at = pts => pts.map(([a,b])=>[x+a,y+b]);
      path(at([[-27,-19],[-11,-10],[0,-24],[11,-10],[27,-19],[20,9],[-20,9]]),"ink",0);
      path(at([[-24,-15],[-10,-7],[0,-20],[10,-7],[24,-15],[18,7],[-18,7]]),"brass",3,topFace);
      path(at([[-21,-6],[0,3],[21,-6],[18,6],[-18,6]]),"brass",2,sideFace);
      plate(x-23,y+5,46,11,"brass",3);
      gem("amethyst",x,y-1,8);
      for(const dx of [-13,11])slab(x+dx,y+8,4,4,"glass",3);
    }
    function cart(x,y) {
      for(const dx of [-17,17]) hub(x+dx,y+14,7,"iron");
      path([[x-32,y-10],[x+32,y-10],[x+24,y+12],[x-24,y+12]],"ink",0);
      path([[x-29,y-9],[x+29,y-9],[x+22,y+9],[x-22,y+9]],"petrol",2,front);
      for(const dx of [-17,-3,11])slab(x+dx,y-8,6,16,"ink",1);
      plate(x-34,y-13,68,10,"brass",2);
      bolts(pb,[[x-22,y+1],[x+18,y+1]]);
    }
    function tray(x,y,lit=-1){
      plate(x-31,y,62,13,"petrol",2);
      for (let i=0;i<5;i++) hub(x-22+i*11,y+6,4,"iron");
      if (lit >= 0) {
        const end=x-22+11*lit;
        plate(end-9,y-2,18,17,"brass",2);
        slab(end-4,y+3,8,6,"paper",4);
      }
    }
    return {slab,path,dome,plate,beam,gleam,hub,wheel,plus,coin,coins,stone,gem,arrow,loop,gauge,crown,cart,tray};
  }

  // Each document gets its own silhouette. Marks repeat only when mechanics do.
  const documents = {
    expansion({tray,gem,arrow}) {
      for(const y of [22,47]) { tray(41,y); for(const x of [24,42,60])gem("calcite",x,y-7,10); }
      arrow(83,47,0,-31,"glass");
    },
    factory({loop,wheel,gem,gleam}) {
      loop(48,32,"glass"); wheel(34,34,15,"iron");wheel(61,30,14,"brass");
      gem("calcite",48,32,14);gleam(67,10,6);
    },
    whiteout({beam,gem,gleam}) {
      for(let i=0;i<12;i++){const a=i*Math.PI/6;
        beam(48,32,48+Math.round(Math.cos(a)*39),32+Math.round(Math.sin(a)*29),6,i%2?"brass":"glass",3);}
      gem("calcite",48,32,22);gleam(31,15,8);gleam(65,44,8);
    },
    culture({plate,dome,gem,slab}) {
      dome(48,31,23,26,"ink",0);dome(48,31,20,23,"glass",1);
      gem("malachite",48,34,18);slab(33,17,4,10,"glass",4,topFace);
      plate(32,4,32,9,"brass",2);plate(20,47,56,12,"petrol",2);
    },
    overgrowth({beam,gem,plus}) {
      for(const x of [21,48,75]) {beam(48,40,x,14,5,"petrol",2);gem("malachite",x,16,12);}
      gem("malachite",48,44,18);plus(73,43);
    },
    evergreen({loop,gem,crown,gleam}) {
      loop(48,33,"malachite");crown(48,27);gem("malachite",48,40,19);
      gleam(78,16,7);gleam(19,44,6);
    },
    appraisal({coins,gem,arrow}) {
      coins(26,52,2);coins(50,52,5);coins(73,52,8);
      gem("pyrite",29,27,14);arrow(42,22,21,-14,"glass");
    },
    scarcity({dome,gem,plate,gleam}) {
      plate(14,44,68,13,"brass",2);plate(23,35,50,14,"petrol");
      dome(48,24,22,21,"iron",0);dome(48,24,19,18,"glass",1);
      gem("pyrite",48,24,14);gleam(66,12,8);gleam(28,31,5);
    },
    roulette({dome,gem,beam,path}) {
      dome(48,32,30,30,"ink",0);dome(48,32,27,27,"brass",2);
      for(let i=0;i<12;i++){const a=i*Math.PI/6;
        beam(48,32,48+Math.round(22*Math.cos(a)),32+Math.round(22*Math.sin(a)),9,i%2?"signal":"ink",1);}
      dome(48,32,15,15,"ink",0);gem("pyrite",48,32,13);
      path([[39,2],[57,2],[48,15]],"paper",3,topFace);
    },
    reaction({beam,gem,gleam}) {
      for(const [i,kind] of gems.entries()){
        const x=i%2?76:20,y=i<2?14:50;
        beam(48,32,x,y,6,"brass",2);gem(kind,x,y,12);
      }
      gleam(48,32,16);
    },
    exchange({gem,arrow}) {
      for(const [x,y] of [[19,25],[34,25],[26,40]])gem("calcite",x,y,12);
      arrow(40,32,19,0);gem("pyrite",74,32,16);
    },
    cascade({gem,plate,coins,gleam}) {
      plate(6,8,84,29,"brass",3);plate(9,11,78,23,"ink",1);
      gems.forEach((kind,i)=>gem(kind,20+19*i,22,9));
      for(const x of [23,48,73])coins(x,54,x===48?4:2);
      gleam(80,10,7);gleam(35,47,6);
    },
    purity({gem,plus,gauge,gleam}) {
      gauge(59,31,24,1);
      gem("amethyst",31,37,23);
      plus(75,46,"glass"); gleam(24,13,8);
    },
    refiner({plate,slab,gem,path,gleam}) {
      plate(18,10,60,45,"petrol",2,6);
      plate(25,15,46,34,"ink",0);
      path([[25,16],[71,16],[55,31],[55,36],[41,36],[41,31]],"brass",2,front);
      for(const x of [31,43,55])slab(x,17,9,6,"glass",3,topFace);
      gem("amethyst",48,44,15);
      gleam(70,13,6);
    },
    reclaim({loop,gem,plus}) {
      loop(45,32,"glass");
      gem("malachite",33,32,13);
      gem("pyrite",55,33,12);
      plus(77,43);
    },
    perfect({dome,gem,crown,gleam}) {
      dome(48,35,28,24,"ink",0);dome(48,35,26,22,"brass",2);
      dome(48,35,22,20,"amethyst",0);
      gem("amethyst",48,40,20); crown(48,25);
      gleam(16,34,9);gleam(79,24,8);gleam(74,48,5);
    },
    vacancy({plate,slab,plus,gleam}) {
      plate(6,18,84,32,"petrol",2);
      for (const x of [12,37,62]) slab(x,24,21,20,"ink",0);
      plus(48,34);gleam(75,15,8);
    },
    coupon({plate,slab,wheel,gleam}) {
      plate(9,14,76,36,"brass",3,6);
      plate(14,19,46,26,"paper",3);
      for(let i=0;i<4;i++)slab(66,20+7*i,4,4,"ink",1);
      wheel(36,32,15,"petrol"); gleam(80,13,7);
    },
    small({tray,gem,coins,gleam}) {
      tray(47,44);gem("pyrite",32,32,11);coins(65,36,5);gleam(48,15,7);
    },
    drill({beam,hub,gem,gleam}) {
      beam(22,10,63,51,8,"iron",2);beam(74,10,33,51,8,"iron",2);
      hub(48,36,9);gem("amethyst",23,40,17);gem("pyrite",74,40,17);gleam(48,14,9);
    },
    resort({loop,stone,gem,arrow}) {
      loop(48,32,"petrol",true);stone(33,31,10);arrow(43,31,18,0);gem("malachite",72,32,11);
    },
    clearance({cart,loop,coin}) {
      loop(49,31);cart(48,39);coin(43,21,13);coin(64,27,9);
    },
    filter({path,gem,beam}) {
      path([[12,10],[84,10],[58,38],[58,53],[38,58],[38,38]],"ink",0);
      path([[19,13],[77,13],[54,36],[54,50],[42,54],[42,36]],"petrol",3);
      gem("calcite",47,24,16);beam(30,39,65,8,6,"signal",2);
    },
    artisan({plate,beam,hub,gleam,gem}) {
      plate(11,43,74,13,"iron",2);gem("malachite",60,32,12);
      beam(16,42,43,14,8,"brass",2);beam(29,6,56,30,13,"petrol",2);
      hub(41,17,5);gleam(73,19,10);
    },
    joint({plate,gem,beam,gleam}) {
      beam(15,25,80,25,7,"brass",2);
      for (const x of [23,73]) {
        plate(x-17,20,34,33,"petrol");gem(x===23?"calcite":"malachite",x,34,12);
      }
      gleam(48,25,11);
    },
    motor({plate,slab,wheel,hub}) {
      plate(12,12,67,41,"petrol",2);plate(8,48,80,9,"iron",2);
      for(let i=0;i<4;i++)slab(19+i*8,18,4,25,"ink",0);
      wheel(65,32,23,"brass");hub(65,32,9,"iron");
    },
    shift({tray,gem,gauge,arrow}) {
      tray(47,45);gauge(29,23,17,-1);arrow(52,18,29,0);
      for(let i=0;i<3;i++)gem("amethyst",48+i*15,36,8);
    },
    dual({plate,slab,hub,gleam}) {
      for(const [x,y] of [[11,15],[46,6]]) {
        plate(x,y,38,43,"paper",4);slab(x+6,y+9,25,3,"petrol",1);
        slab(x+6,y+15,19,2,"iron",1);hub(x+22,y+29,9,"signal");
      }
      gleam(46,14,7);
    },
    first({stone,plus,tray}) {
      tray(48,45,0); stone(27,28,15); stone(56,33,11); plus(70,18);
    },
    last({tray,arrow,stone,plus}) {
      tray(48,45,4); arrow(10,28,25,0); stone(47,29,14); plus(70,13); plus(73,34);
    },
    twins({plate,gem,gleam}) {
      plate(11,13,33,40,"petrol"); plate(52,13,33,40,"petrol");
      gem("calcite",28,32,13); gem("calcite",68,32,13); gleam(48,12,8);
    },
    "rare-sample"({plate,dome,beam,gem,gleam}) {
      plate(13,34,46,20,"petrol");
      beam(54,31,80,55,12,"ink",0);beam(54,31,79,54,7,"brass",2);
      dome(45,25,21,21,"ink",0);dome(45,25,19,19,"brass",3);
      dome(45,25,16,16,"glass",1);gem("pyrite",45,25,13);
      gleam(30,14,7);
    },
    mass({stone,cart,slab,gleam}) {
      slab(4,33,13,3,"petrol",2);slab(7,25,17,3,"petrol",2);
      for(const [x,y,r] of [[29,22,10],[43,15,10],[61,16,9],[71,23,8],[48,25,11]])stone(x,y,r);
      cart(51,39); gleam(66,9,6);
    },
    majority({plate,arrow,stone,gem}) {
      plate(12,36,72,18,"petrol"); stone(23,27,11);stone(42,24,12); stone(60,28,11);
      gem("calcite",35,40,11); gem("calcite",55,40,11); arrow(75,35,0,-27);
    },
    gold({gem,coins,gleam}) {
      coins(33,48,4);coins(61,47,3);
      gem("pyrite",34,19,14); gem("pyrite",63,28,14);
      gleam(64,9,7);
    },
    dust({wheel,gem,coins}) {
      wheel(44,31,26); gem("calcite",44,29,18); coins(69,49,3);
    },
    green({gem,arrow,stone,gleam}) {
      stone(38,32,23); gem("malachite",39,37,20);gem("malachite",56,42,13);
      arrow(63,34,12,-25,"malachite"); gleam(23,16,7);
    },
    crystal({gem,plus,tray}) {
      tray(47,45);
      gem("amethyst",24,37,10);gem("amethyst",43,33,14);gem("amethyst",62,26,20);
      plus(76,45);
    },
    fund({plate,slab,coin,beam}) {
      plate(24,7,42,50,"paper",3);plate(33,4,23,12,"petrol");
      for (let i=0;i<3;i++) slab(31,20+7*i,22-i*3,3,"iron",1);
      beam(31,43,36,48,4,"malachite",2);beam(36,48,46,37,4,"malachite",2);
      coin(66,41,15);
    },
    start({stone,loop}) { loop(48,32,"petrol"); stone(47,32,14); },
    amethyst({gem,loop,gleam}) { loop(48,32,"amethyst");gem("amethyst",48,32,14); gleam(77,17,7); },
    early({gauge,beam,slab,gleam}) {
      gauge(53,32,23); for (let i=0;i<3;i++)slab(5+i*4,23+i*8,18,4,"petrol",2);
      beam(65,9,71,5,3,"brass");gleam(74,15,8);
    },
    overflow({coins,stone,cart,coin}) {
      stone(52,22,15);coins(33,26,3);coins(57,27,4);cart(43,39);coin(79,46,9);coin(77,26,7);
    },
    white({path,gem,gleam}) {
      path([[7,49],[15,31],[30,18],[51,9],[70,10],[83,21],[65,20],[50,27],[42,39],[61,49],[83,45],[78,55],[19,55]],"petrol",1);
      path([[12,49],[27,29],[50,16],[71,14],[62,18],[47,25],[35,42],[42,50]],"glass",3,topFace);
      gem("calcite",27,38,14);gem("calcite",49,20,14);gem("calcite",72,15,10);
      gleam(67,36,6);
    },
    rush({gem,gleam,plate}) {
      plate(12,31,32,17,"brass");plate(52,31,32,17,"brass");
      gem("pyrite",28,24,17);gem("pyrite",68,24,17);
      gleam(48,43,9);gleam(75,12,5);
    },
    harvest({plate,gem,beam,path}) {
      beam(46,39,48,15,5,"malachite",1);
      path([[47,26],[28,23],[20,10],[37,11],[46,18]],"malachite",2,front);
      path([[46,20],[54,7],[74,5],[66,17],[52,22]],"malachite",3,sideFace);
      plate(21,37,54,20,"ivory",2);gem("malachite",36,34,13);gem("malachite",57,32,17);
      path([[28,44],[68,44],[65,51],[31,51]],"petrol",2,front);
    },
    pair({plate,slab,coin,hub}) {
      plate(10,10,76,44,"petrol",2);plate(16,15,28,33,"iron",1);plate(52,15,28,33,"iron",1);
      coin(30,31,10); coin(66,31,10);
      slab(46,16,4,28,"ink",0);hub(48,12,5);hub(48,51,5);
    },
    chain({path,beam,stone,plate}) {
      beam(26,12,37,30,9,"iron",2);beam(70,12,59,30,9,"iron",2);
      plate(10,20,30,12,"petrol",3);plate(56,20,30,12,"petrol",3);
      stone(27,44,11);stone(68,44,11);
      path([[48,6],[37,34],[48,32],[42,57],[60,25],[50,27],[58,6]],"brass",3,topFace);
    },
    echo({stone,arrow,tray,beam}) {
      tray(48,45);
      for(let i=0;i<3;i++)stone(27+i*21,34,9);
      arrow(66,15,-40,0,"glass");beam(63,14,77,24,6,"glass",2);
    },
    mono({crown,stone,plate,gleam}) {
      plate(23,39,50,16,"petrol");stone(48,32,22);crown(48,26);gleam(18,20,7);
    },
    limit({gauge,arrow,slab,path}) {
      gauge(45,35,23,0);
      arrow(50,30,27,-25,"signal");
      for(const [x,y] of [[16,16],[75,31],[60,6],[25,7]])slab(x,y,5,4,"brass",2);
      path([[39,54],[44,43],[49,50],[57,39],[51,58]],"ink",0);
    },
    double({plate,coin,gleam,crown}) {
      plate(14,25,68,32,"brass"); crown(48,25);coin(30,38,15);coin(65,38,15);gleam(47,45,8);
    },
    bonus({plate,slab,gem,hub,beam,gleam}) {
      beam(74,37,84,17,5,"iron",1);hub(85,14,7,"signal");
      plate(9,11,67,45,"brass",2);plate(15,17,55,28,"ink",0);
      for(let i=0;i<3;i++){
        slab(18+i*17,20,15,22,"paper",3);
        gem("pyrite",25+i*17,30,8);
      }
      slab(27,49,31,3,"ink",0);gleam(14,11,8);
    },
    parallel({dome,gem,slab,gleam}) {
      for(const [x,material] of [[27,"glass"],[69,"amethyst"]]){
        dome(x,32,18,26,"ink",0);dome(x,31,16,24,material,3);dome(x,32,12,20,material,0);
        gem("pyrite",x,32,11);
      }
      slab(46,24,4,16,"brass",3);gleam(48,32,8);
    },
    engine({wheel,gem,beam,gleam}) {
      wheel(29,31,22,"iron");wheel(67,31,22,"petrol",.25);
      beam(30,15,66,47,6,"brass",3);beam(30,47,66,15,6,"brass",3);
      gem("amethyst",48,31,19);gleam(72,13,7);
    },
    share({beam,gem,coin,plate}) {
      for(const [i,kind] of gems.entries()) {
        const x=15+22*i;
        beam(48,16,x,37,5,"petrol",2);
        plate(x-10,33,20,21,"ink",1);
        gem(kind,x,43,8);
      }
      coin(48,18,15);
    },
    repeat({loop,plate,slab,path}) {
      loop(48,32,"glass",true);
      path([[35,15],[61,15],[53,32],[61,50],[35,50],[43,32]],"ink",0);
      path([[38,16],[58,16],[50,32],[58,48],[38,48],[46,32]],"ivory",3);
      path([[41,20],[55,20],[48,32]],"brass",2);
      path([[48,36],[56,48],[40,48]],"brass",2);
      slab(47,31,2,7,"brass",2);plate(31,9,34,10,"brass");plate(31,46,34,10,"brass");
    },
    royal({coins,coin,crown,gleam}) {
      coins(27,47,3);coins(67,47,4);coin(47,38,19);crown(47,26);gleam(15,23,8);gleam(74,13,7);
    },
    clone({stone,cart,arrow}) {
      for(let row=0;row<3;row++)for(let k=0;k<row+1;k++)stone(39+(k-row/2)*17,13+row*8,10);
      cart(39,41);arrow(81,46,0,-34);
    },
    prism({path,gem,gleam,beam}) {
      beam(5,34,35,34,7,"brass",3);
      for(const [i,kind] of gems.entries()){
        beam(50,32,82,9+i*15,5,kind,3);
        gem(kind,82,9+i*15,8);
      }
      path([[41,4],[65,54],[15,54]],"ink",0);
      path([[41,10],[60,51],[20,51]],"glass",2,front);
      path([[41,10],[41,40],[20,51]],"glass",3,topFace);
      path([[41,40],[60,51],[20,51]],"amethyst",2);
      gleam(41,32,10);
    },
  };
  for (const [id, draw] of Object.entries(documents)) {
    piece("augments/"+id,96,64,pb=>draw(paint(pb)),[43,19,45]);
  }

  // A paired die and a row of output rollers identify duplicators even at rack size.
  for (const kind of gems) {
    piece(kind+"-press",96,64,pb=>{
      const {plate,slab,gem,tray,hub}=paint(pb);
      plate(14,6,68,48,"petrol",1,7);
      slab(22,16,52,29,"ink",0);
      for(const x of [34,61]) {
        plate(x-6,11,12,12,"iron",2);
        plate(x-11,17,22,9,"brass",2,2);
        gem(kind,x,36,11);
      }
      plate(12,6,72,13,"ivory",2);
      hub(20,12,4);hub(76,12,4);
      slab(34,10,28,5,kind,2,front);
      tray(48,45);
    },[34,21,47]);
  }

  const equipment = {
    precision({plate,slab,gem,gauge,hub,gleam}) {
      plate(12,42,72,15,"petrol");
      plate(22,25,52,23,"ivory");
      for(const x of [27,46,64])gem("calcite",x,x===46?12:17,12);
      plate(8,20,80,9,"iron");
      gauge(48,41,18,0);
      for(const x of [21,75])hub(x,49,5);
      gleam(68,9,7);
      for(const x of [37,42,47,52,57])slab(x,49,3,3,"brass",4);
    },
    fresh({plate,beam,gem,slab,hub,arrow}) {
      for(const x of [24,67])hub(x,51,9,"iron");
      plate(12,17,66,31,"petrol");
      for(const [x,y] of [[23,24],[41,16],[59,22],[38,28]])gem("malachite",x,y,13);
      plate(9,29,72,20,"ivory");
      for(const x of [14,38,66])slab(x,31,7,16,"amber",2,sideFace);
      for(const x of [17,41])beam(x,44,x+17,32,4,"amber",2);
      arrow(61,17,24,0,"brass");
    },
    facet({plate,beam,wheel,hub,gem,gleam,slab}) {
      plate(10,46,76,12,"petrol");
      plate(11,8,15,44,"ivory");
      wheel(45,23,21,"iron");
      beam(17,15,45,23,13,"ink",0);
      beam(17,15,45,23,9,"brass",2);
      hub(45,23,8);hub(18,15,6,"petrol");
      for(const [x,y,r] of [[60,37,16],[38,44,9],[76,45,8]])gem("amethyst",x,y,r);
      slab(28,51,53,3,"amethyst",3);
      gleam(56,28,10);
    },
    casting({plate,path,gem,slab,gleam}) {
      for(const x of [12,36])gem("pyrite",x+7,14,12);
      path([[6,13],[52,20],[44,35],[29,39],[11,32]],"ink",0);
      path([[9,16],[48,22],[41,33],[30,36],[14,30]],"iron",2,front);
      path([[13,15],[53,18],[58,39],[51,39],[47,24],[14,20]],"brass",3);
      slab(51,20,3,17,"paper",4);
      plate(19,34,68,23,"iron");
      plate(24,37,58,11,"brass",3);
      slab(31,40,41,4,"paper",4);
      for(const x of [27,39,51,63])slab(x,50,8,3,"brass",2);
      gleam(74,30,9);
    },
    feeder({plate,stone,slab,path,tray,arrow}){
      plate(23,18,40,34,"iron",2);
      stone(33,18,10);stone(47,12,10);stone(60,16,10);
      path([[9,16],[78,16],[60,37],[26,37]],"ink",0);
      path([[15,17],[71,17],[58,35],[28,35]],"brass",2,front);
      plate(9,15,69,9,"petrol",2);
      slab(34,36,20,8,"ink",0);
      stone(46,40,9);tray(47,46);arrow(68,34,0,19,"glass");
    },
    relay({plate,slab,wheel,beam,hub}){
      plate(12,14,72,39,"ivory",2,8);
      plate(9,43,78,14,"petrol");
      slab(22,15,52,25,"ink",0);
      wheel(34,28,17,"iron");wheel(62,28,17,"iron",.3);
      beam(34,28,62,28,7,"brass",2);
      hub(34,28,6);hub(62,28,6);
      for(const x of [32,46,60])slab(x-3,47,6,5,"glass",3);
      plate(26,6,44,9,"petrol");
    },
    resonator({plate,beam,dome,slab,gem,gleam}){
      plate(11,43,74,14,"petrol",2);
      dome(48,29,22,21,"ink",0); dome(48,29,19,18,"amethyst",1);
      dome(48,29,15,14,"ink",0);
      for (const x of [16,70]){
        plate(x,10,10,39,"brass",2);
        for(let i=0;i<4;i++)slab(x-2,17+i*6,14,3,"ivory",2,front);
        beam(x+5,40,48,51,7,"petrol",2);
      }
      gem("amethyst",48,28,16);gleam(57,10,7);
      slab(37,46,22,5,"amethyst",3);
    },
    greenhouse({plate,slab,dome,gem,beam,hub}){
      dome(47,32,29,28,"ink",0);dome(47,32,26,25,"glass",2);dome(50,33,22,23,"glass",1);
      slab(33,16,4,9,"paper",4);slab(38,12,9,4,"paper",4);
      beam(20,42,10,29,6,"ink",0);hub(12,30,7);
      gem("malachite",40,39,14);gem("malachite",57,33,16);
      plate(13,41,70,17,"petrol",2);
      for(let i=0;i<3;i++)slab(32+i*12,46,7,6,"malachite",3);
      hub(21,49,4);hub(75,49,4);
    },
  };
  for(const [id,draw] of Object.entries(equipment)) piece(id,96,64,pb=>draw(paint(pb)),[35,14,47]);

  // One tray per mineral, five fill levels. The opening and the front lip do not move.
  for(const kind of gems) for(let fill=0;fill<=4;fill++) {
    piece("bins/"+kind+"-"+fill,72,54,pb=>{
      const {plate,slab,gem,hub,gleam,path}=paint(pb);
      plate(4,17,64,31,"petrol",1,6);
      slab(10,23,52,15,"ink",0);
      for(const x of [11,51])slab(x,46,10,5,"ink",0);
      if(fill>=3){gem(kind,23,20,10,false);gem(kind,47,19,11,false);}
      if(fill>=4){gem(kind,35,15,14);gleam(56,8,6);gleam(10,14,5);}
      if(fill>=2){gem(kind,20,29,10,false);gem(kind,50,27,11,fill===3);}
      if(fill>=1)gem(kind,35,27,12,fill===2);
      path([[4,26],[19,35],[52,35],[68,26],[68,44],[64,48],[8,48],[4,44]],"ink",0);
      const enamel=fill===4?"brass":"ivory";
      path([[6,30],[18,37],[54,37],[66,30],[66,43],[62,46],[10,46],[6,43]],enamel,2,front);
      slab(22,38,28,7,"ink",0);slab(24,39,24,4,kind,2,front);
      hub(13,40,4,"iron");hub(59,40,4,"iron");
    },[24,17,42]);
  }
  // Tile a low-contrast, brushed enamel finish on the document mat.
  piece("enamel",160,112,pb=>{
    const {slab}=paint(pb);
    slab(0,0,160,112,"enamel",2,flat);
    for (let i=0;i<27;i++) {
      const x=(i*97+13*i*i)%140;
      const y=(i*53+41)%112;
      const w=2+(i*13)%15;
      slab(x,y,w,1,"enamel",i%3?1:3,flat);
      if(i%5===0)slab(x+3,y+1,Math.ceil(w*.55),1,"enamel",3,flat);
    }
  });
  // The flywheel follows the belt. Brass lugs also read as rotation markers.
  piece("flywheel",48,48,pb=>{
    const {wheel,dome,hub,beam}=paint(pb);
    wheel(24,24,24,"iron");
    dome(24,24,16,16,"ink",0);dome(24,24,14,14,"petrol",1);
    for(const [ux,uy] of [[1,0],[-.5,.87],[-.5,-.87]]) {
      beam(24,24,24+Math.round(ux*15),24+Math.round(uy*15),5,"brass",2);
    }
    hub(24,24,7,"ivory");
  },[11,12,42]);
  piece("roller",32,32,pb=>{
    const {hub,path,slab}=paint(pb);
    for(const [radius,mat,shade] of [[16,"ink",0],[14,"iron",2],[11,"ink",1]]){
      const ring=Array.from({length:24},(_,i)=>[16+Math.round(Math.cos(i*Math.PI/12)*radius),16+Math.round(Math.sin(i*Math.PI/12)*radius)]);
      path(ring,mat,shade);
    }
    for(const x of [7,22])slab(x,14,3,4,"brass",2,topFace);
    hub(16,16,6,"iron");
  });
  // An open cast-iron docking bay with a brass extension mark, lit from upper left.
  piece("slot-kit",96,64,pb=>{
    const {slab,plate,hub,gleam}=paint(pb);
    plate(10,8,76,46,"petrol",2,6);
    plate(17,13,62,36,"iron",2,4);
    slab(21,17,54,27,"ink",0);
    for(const x of [23,68]) {
      slab(x,20,5,23,"petrol",1);
      slab(x,21,2,20,"petrol",3);
    }
    slab(43,18,10,25,"brass",3);
    slab(35,26,26,9,"brass",3);
    slab(45,18,7,2,"paper",4);
    slab(35,26,8,2,"paper",4);
    plate(6,45,84,13,"petrol",2,3);
    for(const x of [15,80])hub(x,51,4,"iron");
    for(const x of [29,41,53,65])slab(x,49,6,4,"brass",3);
    gleam(78,12,7);
  },[29,18,42]);
  piece("shop",48,40,pb=>{
    const {plate,slab,hub,path}=paint(pb);
    plate(5,8,38,28,"ivory",2);
    slab(7,15,34,5,"ink",1);
    slab(11,21,10,13,"petrol",1);
    slab(25,21,12,9,"ink",0);slab(26,22,10,6,"glass",2,front);
    path([[6,3],[41,3],[47,13],[47,17],[1,17],[1,13]],"ink",0);
    for(let i=0;i<5;i++){
      const x=4+8*i,u=8+6*i,mat=i%2?"paper":"signal";
      path([[u,5],[u+6,5],[x+8,12],[x,12]],mat,3,topFace);
      slab(x,12,8,4,mat,2,front);slab(x+1,16,6,2,mat,1);
    }
    slab(3,34,42,4,"ink",0);
  });
  piece("trophy",128,92,pb=>{
    const {coin,coins,plate,path,dome,gem,slab,gleam}=paint(pb);
    for(const x of [36,92]){
      dome(x,34,21,19,"ink",0);dome(x,34,19,17,"brass",3);
      dome(x,34,14,12,"brass",0);dome(x,34,12,10,"petrol",1);
    }
    plate(55,52,18,24,"brass",2);
    plate(43,64,42,12,"brass",2);
    plate(31,71,66,17,"petrol",2);
    slab(48,75,32,8,"brass",3,topFace);
    for(const [i,kind] of gems.entries())gem(kind,41+i*15,i%2?16:18,12);
    path([[31,24],[97,24],[92,46],[74,61],[54,61],[36,46]],"ink",0);
    path([[34,24],[94,24],[90,45],[73,58],[55,58],[38,45]],"brass",2,front);
    path([[38,26],[56,26],[62,58],[55,58],[41,44]],"brass",3,topFace);
    path([[71,26],[93,26],[89,44],[73,57],[68,57]],"brass",1,sideFace);
    plate(28,20,72,11,"brass",3);
    gem("pyrite",64,43,13);
    coins(108,76,3);coins(19,77,2);coin(31,73,10);
    gleam(26,16,9);gleam(102,48,7);gleam(64,44,7);
  },[44,34,51]);
  piece("breakdown",128,92,pb=>{
    const {plate,stone,cart,slab,beam,hub,wheel}=paint(pb);
    slab(9,81,110,5,"petrol",1);
    stone(20,72,10);stone(87,75,8);
    beam(60,30,65,9,6,"iron",1);beam(65,12,85,15,7,"iron",1);
    plate(38,24,44,39,"iron",2);
    for(const x of [45,54,63])slab(x,29,5,20,"ink",0);
    cart(52,60);
    hub(36,73,10,"iron");wheel(99,61,21,"iron");
    plate(72,17,38,30,"signal",2,3);
    for (const dir of [-1,1])beam(91+dir*8,24,91-dir*8,40,5,"paper",4);
    stone(66,79,5);
  },[41,28,40]);
}
