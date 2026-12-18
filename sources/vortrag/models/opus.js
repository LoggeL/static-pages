import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = 2 * PI, v = (x, y, z) => new T.Vector3(x, y, z);
const place = (p, o, x = 0, y = 0, z = 0) => {
  o.position.set(x, y, z);
  p.add(o);
  return o;
};
function group(p, x, y, z, scale = 1, yaw = 0) {
  const g = place(p, new T.Group(), x, y, z);
  g.scale.setScalar(scale);
  g.rotation.y = yaw;
  return g;
}
function mesh(p, geometry, material, x, y, z) {
  const m = place(p, new T.Mesh(geometry, material), x, y, z);
  m.castShadow = m.receiveShadow = !material.transparent && !material.isMeshBasicMaterial;
  return m;
}
function box(p, m, x, y, z, w, h, d, r = 0) {
  return mesh(p, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
}
function ball(p, m, x, y, z, a, b = a, c = a, q = 16) {
  const o = mesh(p, new T.SphereGeometry(1, q, Math.ceil(q * .68)), m, x, y, z);
  o.scale.set(a, b, c);
  return o;
}
function cyl(p, m, x, y, z, r, h, top = r, n = 48) {
  return mesh(p, new T.CylinderGeometry(top, r, h, n), m, x, y, z);
}
function ring(p, m, x, y, z, r, wire, horizontal = true, arc = TAU) {
  const o = mesh(p, new T.TorusGeometry(r, wire, 8, 64, arc), m, x, y, z);
  if (horizontal) o.rotation.x = PI / 2;
  return o;
}
function line(p, m, pts, width, n = 20) {
  const curve = new T.CatmullRomCurve3(pts.map(a => v(...a)));
  return mesh(p, new T.TubeGeometry(curve, n, width, 7, false), m);
}
function rod(p, m, a, b, width, top = width, n = 12) {
  const d = v(...b).sub(v(...a)), o = cyl(p, m, 0, 0, 0, width, d.length(), top, n);
  o.position.copy(v(...a)).addScaledVector(d, .5);
  o.quaternion.setFromUnitVectors(v(0, 1, 0), d.normalize());
  return o;
}
function palette() {
  const paint = (color, roughness = .62, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
  const lamp = color => new T.MeshBasicMaterial({ color });
  return {
    gypsum: paint(0xf6ebd6), relief: paint(0xdac6a7), shade: paint(0x926e50),
    brass: paint(0xf1ad47, .34, .4), glint: paint(0xffde8a, .21, .3),
    bronze: paint(0xa0662e, .46, .32), ebony: paint(0x101220, .36),
    wall: paint(0x31405c), pillar: paint(0x485773), inset: paint(0x1b2741),
    marble: paint(0x22334b, .36), trim: paint(0x69768a, .45),
    pottery: paint(0x14395a, .29, .12), leather: paint(0x703732),
    ochre: paint(0xe4a345), pine: paint(0x278b91), blue: paint(0x496b9a),
    wine: paint(0xb04838), hair: paint(0x392020), skin: paint(0xdba076),
    dark: paint(0x945139), sun: lamp(0xffdb77), white: lamp(0xfff1cc)
  };
}

// A closed sculpted surface, defined by horizontal sections with optional depth offset.
function sculpture(p, m, sections, deform, n = 48, count = 32) {
  const curve = new T.CatmullRomCurve3(sections.map(([y, x, z]) => v(x, y, z)));
  const offsets = new T.CatmullRomCurve3(sections.map(([y,,,d = 0]) => v(0, y, d)));
  const positions = [], indices = [];
  for (let j = 0; j <= count; j++) {
    const s = curve.getPoint(j / count), d = offsets.getPoint(j / count).z;
    for (let i = 0; i < n; i++) {
      const t = TAU * i / n, f = Math.cos(t);
      const x = Math.sin(t) * s.x, z = f * s.z + d;
      positions.push(x, s.y, z + (deform && f > 0 ? deform(x, s.y) * f : 0));
      if (j === count) continue;
      const a = j * n + i, b = j * n + (i + 1) % n;
      indices.push(a, b, a + n, a + n, b, b + n);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  mesh(p, geo, m);
}
function face(x, y) {
  const u = Math.abs(x), sq = a => a * a;
  const g = (a, b, w, h) => Math.exp(-sq((u-a)/w) - sq((y-b)/h));
  return .034 * g(.145, -.07, .08, .08) + .026 * g(0, -.2, .125, .11)
    + .03 * g(.116, .072, .108, .042) - .037 * g(.125, .015, .104, .053)
    + .022 * g(.12, -.007, .063, .024) + .069 * g(0, -.026, .038, .127)
    + .092 * g(0, -.124, .045, .052) + .044 * g(.046, -.144, .03, .03)
    - .016 * g(.034, -.158, .016, .009) + .014 * g(.021, -.19, .013, .04)
    + .022 * g(.03, -.219, .052, .014) + .024 * g(0, -.243, .071, .016)
    - .009 * g(.028, -.23, .073, .005) + .021 * g(0, -.313, .07, .038);
}
function head(p, M, type, small) {
  const w = M.gypsum, d = M.relief, h = M.brass;
  sculpture(p, w, [
    [-.38,.001,.005,.184],[-.363,.1,.105,.174],[-.302,.185,.199,.091],[-.217,.237,.251,.04],
    [-.15,.269,.282,.018],[-.076,.293,.311,.002],[0,.3,.318],[.076,.301,.325],
    [.181,.302,.327],[.273,.281,.306],[.381,.211,.242],[.43,.101,.117],[.45,.001,.001]
  ], face, small ? 60 : 160, small ? 48 : 130);
  for (const s of [-1, 1]) {
    const ear = group(p, .297*s, -.049, .006, .91, s * .49);
    ball(ear, d, 0, 0, 0, .057, .108, .069);
    ball(ear, w, 0, .005, .029, .054, .095, .052);
    ball(ear, d, 0, .012, .055, .034, .065, .032);
    // Trace the upper and lower eyelids on the actual curved cheek.
    const facialPoint=(x,y,lift=0) => {
      const f=Math.sqrt(1-(x/(.3+.04*y))**2);
      return [s*x,y,(.318+y*.088+face(x,y))*f+lift];
    };
    const contour = (m,coords,r) => line(p,m,coords.map(c=>facialPoint(...c)),r,13);
    contour(M.shade,[[.053,-.007],[.087,.009],[.117,.012],[.153,.008],[.186,-.004]], .0045);
    contour(w,[[.053,-.003],[.087,.018],[.117,.022],[.153,.017],[.186,0]], .0065);
    contour(d,[[.053,-.008],[.103,-.021],[.149,-.018],[.186,-.004]], .0045);
    contour(d,[[.045,.065],[.107,.08],[.149,.08],[.211,.057]], .01);
    const pupil = group(p,...facialPoint(.115,-.004,.003),1,.371*s);
    ball(pupil,d,0,0,0,.017,.016,.006);
    ball(pupil,M.shade,0,-.001,.005,.009,.009,.004);
    ball(p,M.shade,.031*s,-.159,.353,.011,.0046,.007);
  }
  line(p, M.shade, [[-.082,-.232,.297],[-.038,-.23,.326],[0,-.234,.33],[.038,-.23,.326],[.082,-.232,.297]], .0035);
  const girl = type === 'girl', uniform = type === 'guard';
  if (girl) p.scale.set(.978,.932,.967);
  if (uniform) p.scale.set(.995,1.023,1.045);
  ball(p, w, 0, .177, -.094, .352, .344, .356, 32);
  ball(p, d, 0, .013, -.196, .318, .289, .225, 28);
  const bun = group(p, 0, uniform ? -.048 : .11, -.41);
  ball(bun, w, 0, 0, 0, .222, .227, .202, 24);
  for (let i = -3; i <= 3; i++) {
    const b = ring(bun, w, 0, i*.052, 0, Math.sqrt(.19**2 - (i*.052)**2), .036);
    b.rotation.z = .29;
  }
  if (girl) {
    line(p, w, [[0,.09,-.46],[-.08,-.14,-.5],[-.075,-.389,-.49],[.022,-.585,-.434]], .113);
    ring(p, h, -.028,-.076,-.484,.12,.021);
  }
  for (const s of [-1, 1]) {
    const locks = uniform ? 7 : 9;
    for (let i = 0; i < locks; i++) {
      const f = i/(locks-1), a = .05 + f * 1.53, k = Math.cos(a), l = Math.sin(a);
      const y = .275 - .143*f + .016*Math.sin(6*f);
      const path = [[s*l*.273,y,.31*k],[s*(l*.239+.064),y+.096,.285*k],
        [s*(l*.268+.054),.476-.222*f,.119*k-.048],[s*(l*.222+.077),.391-.232*f,-.248],[s*.086,.16,-.417]];
      ball(p,w,...path[0],uniform?.063:.071,uniform?.063:.071,uniform?.063:.071);
      line(p, w, path, uniform ? .064 : .072, small ? 8 : 18);
      if (!small) line(p, d, path.map(([x,yy,z],j) => [x+s*l*.051,yy+(j>0?.033:0),z+(j<2?.04:0)]), .009);
    }
    if (!girl && !uniform) {
      for (let i=0;i<5;i++) {
        const a = (i+1)*.29, l = Math.sin(a), k = Math.cos(a);
        const b = group(p,.297*s*l,.263-i*.032,.316*k,1,a*s);
        ball(b,w,0,0,0,.099,.085,.072);
        const t = ring(b,w,.022*s,.003,.058,.044,.016,false,5.25);
        t.rotation.z = -1;
      }
      line(p,w,[[s*.299,.191,.117],[s*.331,.063,.12],[s*.307,-.048,.107],[s*.32,-.12,.071]],.033);
      // A fine gilt laurel winds over the stone curls.
      line(p, h, [[s*.139,.442,.257],[s*.292,.352,.183],[s*.365,.211,.005],[s*.286,.087,-.303]], .009);
      for (let i=0;i<8;i++) {
        const t = i*.221-.454, x = s*(.35*Math.cos(t)+.024);
        const leaf = ball(p,i%2?h:M.glint,x,.338-.164*t+(i%2?.022:-.022),.355*Math.sin(t),.016,.036,.083);
        leaf.rotation.order = 'YXZ';
        leaf.rotation.y = -s*t;
        leaf.rotation.x = i%2 ? -.65 : -.025;
      }
    }
  }
  if (uniform || girl) {
    for(const s of [-1,1]) {
      const braid=[[s*.024,.359,.32],[s*.144,.296,.341],[s*.271,.236,.253],[s*.328,.195,.143],[s*.352,.062,.047],[s*.342,-.059,-.157]];
      line(p,w,braid,.041);
      line(p,d,braid.map(([x,y,z])=>[x+s*.017,y-.016,z+.02]),.016);
      if(uniform) {
        line(p,w,[[s*.239,-.165,.167],[s*.252,-.079,.209],[s*.251,-.037,.191]],.003);
        line(p,w,[[s*.308,.181,.17],[s*.34,.083,.132],[s*.33,.019,.113]],.026);
      }
    }
  }
  if (girl) {
    const band = ring(p, M.pottery, 0, .151, -.015, .407, .035, false, PI);
    band.scale.y = 1.015;
    ring(p,h,0,.152,-.012,.439,.009,false,PI);
    for(const s of [-1,1]) {
      box(p,h,s*.405,.08,-.012,.032,.16,.05,.01);
      cyl(p,M.pottery,s*.369,-.032,0,.135,.11).rotation.z = PI/2;
      cyl(p,h,s*.433,-.032,0,.116,.023).rotation.z = PI/2;
      cyl(p,M.marble,s*.45,-.032,0,.087,.018).rotation.z = PI/2;
      ball(p,M.glint,s*.465,-.032,0,.012,.03,.03);
    }
  }
  if (uniform) {
    for(const s of [-1,1]) {
      const lens = ring(p,M.bronze,s*.14,-.007,.343,.103,.012,false);
      lens.scale.y = .827;
      lens.rotation.y = .274*s;
      line(p,M.bronze,[[s*.238,.028,.32],[s*.288,.032,.233],[s*.331,.046,.078],[s*.325,.033,-.006]],.008);
      ball(p,h,s*.313,-.142,.052,.025);
    }
    line(p,h,[[-.038,.014,.368],[0,.029,.383],[.038,.014,.368]],.009);
  }
}
function bust(p,M,type = 'classic',small = false) {
  const w = M.gypsum, d = M.relief, classic = type === 'classic';
  cyl(p,w,0,.045,0,.404,.09);
  cyl(p,M.brass,0,.102,0,.374,.024);
  cyl(p,w,0,.176,0,.273,.13,.335);
  ring(p,w,0,.122,0,.285,.022);
  sculpture(p,w,[[.158,.205,.168],[.231,.485,.258],[.359,.68,.306],[.515,.747,.324],[.651,.607,.273],[.735,.368,.227],[.812,.211,.186],[1.031,.179,.172],[1.259,.214,.196]]);
  const portrait = group(p,0,1.386,.025,1,classic?-.286:0);
  portrait.rotation.x = classic ? .072 : type === 'girl' ? -.154 : .09;
  portrait.rotation.z = classic ? -.035 : 0;
  head(portrait,M,type,small);
  if (classic) {
    for (let j=0;j<7;j++) {
      const i = j/6;
      line(p,w,[[-.68+.21*i,.464+.218*i,-.192],[-.665+.227*i,.43+.301*i,.159],
        [-.44+.174*i,.301+.311*i,.286],[.005,.217+.262*i,.299+.03*i],[.341,.343+.254*i,.284],
        [.619-.203*i,.594+.161*i,.142],[.551-.248*i,.588+.121*i,-.189]],.054-.013*i);
    }
    for (let i=0;i<3;i++) {
      const j = i*.048;
      line(p,w,[[.107+j,.23,.269],[.451+j,.34+j,.254-j*.67],[.65+j,.523,.122-j],[.576,.639,-.12]],.037);
    }
    const clasp = group(p,.48,.635,.252,1,.43);
    ball(clasp,M.brass,0,0,0,.084,.085,.023);
    ring(clasp,M.glint,0,0,.02,.067,.007,false);
    ball(clasp,M.glint,0,0,.021,.027);
  } else if (type === 'girl') {
    for (let i = 0; i < 4; i++) {
      const l = ring(p,w,0,.701+.046*i,-.034,.341-.022*i,.079);
      l.scale.y = .828;
      l.rotation.z = .048*i; l.rotation.x += .093;
    }
    for (const s of [-1,1]) {
      line(p,d,[[.14*s,.713,.234],[.136*s,.622,.302],[.17*s,.482,.343],[.164*s,.364,.326]],.012);
      cyl(p,M.brass,.164*s,.366,.326,.018,.046);
      line(p,M.pottery,[[.486*s,.623,-.212],[.483*s,.713,0],[.443*s,.62,.22],[.42*s,.49,.282],[.458*s,.296,.223]],.064);
    }
  } else {
    for(const s of [-1,1]) {
      line(p,d,[[.201*s,.837,.049],[.28*s,.759,.191],[.31*s,.706,.227],[.105*s,.49,.328],[0,.317,.307]],.049);
      line(p,M.pottery,[[.187*s,.862,.037],[.22*s,.744,.212],[.129*s,.59,.312],[.051*s,.433,.34]],.016);
    }
    const badge = group(p,0,.408,.393,1.136);
    box(badge,M.brass,0,0,0,.182,.123,.021,.013);
    box(badge,M.marble,0,0,.013,.149,.095,.01,.004);
    ball(badge,M.glint,-.03,.004,.021,.025,.025,.009);
    for (const y of [-.013,.011]) box(badge,M.glint,.028,y,.02,.045,.009,.006);
    ring(p,M.brass,.424,.567,.263,.061,.014,false).rotation.y=.43;
    ball(p,M.pottery,.421,.567,.267,.048,.048,.018).rotation.y=.43;
  }
}
function sun(p,M) {
  for (let i=0;i<16;i++) {
    const turn = group(p);
    turn.rotation.z = i * PI/8;
    const l = i%2 ? .114 : .147;
    rod(turn,M.brass,[0,.083,0],[0,l,0],.017,0);
  }
  ring(p,M.glint,0,0,.005,.075,.009,false);
  ball(p,M.brass,0,0,0,.064,.064,.024);
  ball(p,M.glint,0,0,.02,.025,.025,.009);
}
function amphora(p,M) {
  const shape = [[0,.176],[.036,.19],[.068,.16],[.09,.088],[.16,.135],[.34,.265],[.483,.337],[.628,.365],[.745,.345],[.812,.306],[.876,.184],[.933,.133],[1.113,.14],[1.158,.198],[1.207,.206],[1.207,.16],[1.17,.155],[1.11,.102],[.92,.1],[.889,0]];
  mesh(p,new T.LatheGeometry(shape.map(([y,r])=>new T.Vector2(r,y)),64),M.pottery);
  for (const [y,r,d] of [[.021,.18,.017],[.081,.11,.015],[.322,.256,.013],[.363,.279,.011],[.398,.298,.012],[.782,.327,.011],[.812,.302,.015],[.876,.18,.018],[.955,.132,.011],[1.079,.138,.011],[1.182,.203,.016],[1.21,.2,.009]]) ring(p,M.brass,0,y,0,r,d);
  for (const s of [-1,1]) {
    const pts = [[s*.131,1.094,0],[s*.27,1.106,0],[s*.416,1.018,0],[s*.41,.821,0],[s*.333,.724,0]];
    line(p,M.brass,pts,.038);
    line(p,M.pottery,pts.map(([x,y])=>[x,y,.021]),.023);
    ball(p,M.glint,s*.345,.775,0,.048);
  }
  for (let i = 0; i < 36; i++) {
    const o = group(p,0,0,0,1,i*TAU/36);
    ball(o,M.glint,0,.363,.28,.009,.023,.009).rotation.z = .68;
    if (i%2===0) ball(o,M.brass,0,.855,.233,.022,.035,.01).rotation.x=-1;
    if (i%9===0) sun(group(o,0,.599,.364,1.05),M);
    if(i%9>2 && i%9<7) {
      ball(o,M.brass,0,.651,.363,.018,.052,.009).rotation.z=.64;
      ball(o,M.brass,0,.558,.356,.018,.052,.009).rotation.z=-.64;
    }
  }
}
function globe(p,M) {
  cyl(p,M.pottery,0,.042,0,.215,.084,.173);
  cyl(p,M.brass,0,.162,0,.094,.218,.048);
  ring(p,M.glint,0,.066,0,.18,.013);
  const a = group(p,0,.677,0,1,-.38);
  a.rotation.z=-.38;
  ball(a,M.brass,0,0,0,.213,.213,.213,32);
  for(let i=0;i<4;i++) ring(a,M.brass,0,0,0,.43,.013,false).rotation.y=i*PI/4;
  for(let i=-1;i<=1;i++) ring(a,M.glint,0,i*.214,0,i===0?.432:.374,.018);
  cyl(a,M.brass,0,0,0,.017,1.046);
  for(const s of [-1,1]) ball(a,M.glint,0,s*.49,0,.041);
  ring(p,M.brass,0,.677,0,.508,.024,false);
}
function torch(p,M,length=1) {
  cyl(p,M.marble,0,-.55*length,0,.121,length*.82);
  for(let j=0;j<20;j++) {
    const f=j*TAU/20;
    rod(p,M.pottery,[.119*Math.cos(f),-.894*length,.119*Math.sin(f)],[.119*Math.cos(f),-.488*length,.119*Math.sin(f)],.007);
  }
  cyl(p,M.brass,0,-.961*length,0,.133,.067);
  cyl(p,M.brass,0,-.223*length,0,.134,.144,.186);
  cyl(p,M.marble,0,-.143*length,0,.175,.162,.204);
  for (let j=0;j<4;j++) ring(p,M.pottery,0,-.169+j*.021,0,.176+j*.004,.007);
  cyl(p,M.brass,0,-.055,0,.212,.074);
  ring(p,M.glint,0,-.022,0,.196,.016);
  cyl(p,M.white,0,-.011,0,.178,.018);
  ring(p,M.brass,0,-.453*length,0,.123,.012);
  ball(p,M.brass,0,-.344*length,.118,.053,.064,.018);
  ball(p,M.ebony,0,-.344*length,.137,.037,.049,.008);
}
function person(p,M,index=0,walk=false,point=false) {
  const shadeMat=M.foot || (M.foot=new T.MeshBasicMaterial({color:0x030916,transparent:true,opacity:.23,depthWrite:false}));
  const footshade = mesh(p,new T.CircleGeometry(1,24),shadeMat,0,.012,0);
  footshade.rotation.x=-PI/2;
  footshade.scale.set(.289,walk?.32:.207,1);
  const coat = [M.blue,M.wine,M.pine,M.ochre,M.trim][index%5];
  const pack = [M.ochre,M.marble,M.leather,M.blue,M.pine][index%5];
  const hair = [M.hair,M.ebony,M.bronze,M.hair,M.ebony][index%5];
  const skin = index%3===1 ? M.dark : M.skin;
  for(const s of [-1,1]) {
    const z = walk?.154*s:.01*s;
    rod(p,M.marble,[.089*s,.107,z],[.082*s,.483,0],.058,.083);
    const boot = group(p,.089*s,.059,z+.026);
    box(boot,M.ebony,0,.015,0,.144,.111,.228,.045);
    box(boot,M.gypsum,0,-.029,0,.151,.041,.231,.019);
  }
  cyl(p,coat,0,.636,0,.2,.427,.155,18).scale.z=.802;
  ball(p,coat,0,.817,0,.191,.081,.151);
  cyl(p,skin,0,.904,0,.076,.129);
  const h = group(p,0,1.051,0);
  h.rotation.x=walk?.19:-.241;
  ball(h,skin,0,0,0,.164,.188,.169);
  ball(h,skin,0,-.022,.161,.029,.028,.031);
  ball(h,hair,0,.069,-.041,.182,.161,.174);
  ball(h,hair,-.072,.125,.061,.13,.083,.101).rotation.z=.557;
  if(index%2) {
    ball(h,hair,0,.041,-.189,.079,.081,.07);
    ball(h,hair,0,-.038,-.243,.07,.141,.064).rotation.x=.317;
  } else {
    ball(h,coat,0,.156,-.02,.191,.104,.183);
    ring(h,coat,0,.113,-.018,.171,.033);
    ball(h,coat,0,.261,-.02,.031);
  }
  box(p,pack,0,.638,-.191,.324,.426,.184,.076);
  box(p,pack,0,.561,-.282,.259,.166,.064,.023);
  box(p,M.brass,0,.723,-.285,.092,.044,.014,.006);
  for (const s of [-1,1]) {
    line(p,pack,[[s*.113,.672,-.171],[s*.144,.854,-.043],[s*.143,.829,.064],[s*.155,.679,.094]],.025,10);
    const raised = point && s===1;
    const elbow=[s*.247,raised?.838:.639,walk?-.084*s:.066];
    const hand=[s*.239,raised?1.011:.476,raised?.316:walk?-.182*s:.088];
    rod(p,coat,[s*.157,.794,0],elbow,.079,.063);
    ball(p,coat,...elbow,.063);
    rod(p,coat,elbow,hand,.064,.053);
    ball(p,skin,...hand,.056);
  }
}
function plinth(p,M,height=1,r=.599) {
  box(p,M.marble,0,height*.5,0,r*2,height,r*2,.021);
  box(p,M.trim,0,.038,0,r*2.091,.072,r*2.091,.012);
  box(p,M.brass,0,height-.079,0,r*2.02,.023,r*2.02,.006);
  box(p,M.pillar,0,height-.031,0,r*2.08,.063,r*2.08,.013);
  box(p,M.brass,0,height-.238,r+.007,r*.59,.101,.018,.004);
  for(const s of [-1,1]) box(p,M.trim,s*(r-.04),height*.5,r,.011,height-.195,.013);
}
function chamber(p,M,width,depth) {
  const a=group(p,0,0,-depth);
  box(a,M.inset,0,-.083,3,44,.16,25);
  box(a,M.wall,0,4,-.14,40,8,.28);
  for(const y of [.114,.29,5.1]) box(a,M.pillar,0,y,.048,40,.097,.097);
  box(a,M.bronze,0,.235,.048,40,.016,.051);
  for(let i=-4;i<=3;i++) {
    const ornament=group(a,i*width,0,0);
    const r=width*.405;
    for(const rad of [r,r+.057]) {
      const rail=ring(ornament,M.bronze,0,2.4,.015,rad,.013,false,PI);
      rail.scale.y=1.1;
      for(const s of [-1,1]) rod(ornament,M.bronze,[s*rad,.336,.015],[s*rad,2.405,.015],.013);
    }
    const col = group(ornament,width/2,0,.218);
    cyl(col,M.pillar,0,2.638,0,.232,5,.207);
    for(let i=0;i<12;i++) {
      const t=i*TAU/12;
      rod(col,M.pillar,[.211*Math.cos(t),.288,.211*Math.sin(t)],[.19*Math.cos(t),4.835,.19*Math.sin(t)],.035);
    }
    for (const y of [.105,4.981]) {
      box(col,M.trim,0,y,0,.628,.193,.628,.023);
      cyl(col,M.pillar,0,y+.112,0,.312,.116);
      ring(col,M.brass,0,y+.18,0,.258,.021);
    }
  }
  for(let i=-8;i<=8;i++) {
    box(a,M.wall,i*1.286,-.002,6,.009,.003,12);
    if(i>=0) box(a,M.wall,0,-.002,i*1.286,27,.003,.009);
  }
}
function glow(p,x,y,z,r,color,brightness=.5) {
  const mat = new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{tint:{value:new T.Color(color)},opacity:{value:brightness}},
    vertexShader:'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 u; uniform vec3 tint; uniform float opacity; void main(){float f=max(0.,1.-length(u-.5)*2.); gl_FragColor=vec4(tint,opacity*f*f);}'
  });
  return mesh(p,new T.PlaneGeometry(2*r,2*r),mat,x,y,z);
}
function cone(p,source,target,top,bottom,strength=.34) {
  const d=v(...source).sub(v(...target));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{amount:{value:strength}},
    vertexShader:'varying float haze; varying float h; void main(){vec4 point=modelViewMatrix*vec4(position,1.);h=uv.y;haze=dot(normalMatrix*normal,normalize(-point.xyz));gl_Position=projectionMatrix*point;}',
    fragmentShader:'varying float h; varying float haze; uniform float amount; void main(){gl_FragColor=vec4(1.,.684,.3,amount*(.22+.78*h)*smoothstep(0.,.14,h)*smoothstep(0.,.8,haze));}'
  });
  const a=mesh(p,new T.CylinderGeometry(top,bottom,d.length(),64,1,true),mat);
  a.position.copy(v(...target)).addScaledVector(d,.5);
  a.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());
}
function spot(p,from,to,power,angle=.51,shadow=false) {
  const key=place(p,new T.SpotLight(0xffdfae,power,0,angle,.56,2),...from);
  key.target=group(p,...to);
  if(shadow) {
    key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    key.shadow.normalBias=.006;
    key.shadow.bias=-.0002;
    key.shadow.camera.near=.12;
    key.shadow.camera.far=21;
    key.shadow.radius=3;
  }
}
function particles(p,xyz,size,count) {
  let n=94563;
  function next() {n=(1664525*n+1013904223)>>>0;return n/4294967296-.5;}
  const coords=[];
  for(let i=0;i<count;i++) coords.push(...xyz.map((val,i)=>val+size[i]*next()));
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  const points=new T.Points(geo,new T.PointsMaterial({color:0xffe6be,opacity:.54,size:.008,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  p.add(points);
  return points;
}
function station(p,M,x,z,kind,scale=1,height=1) {
  const stage=group(p,x,0,z,scale);
  plinth(stage,M,height,.586);
  const model=group(stage,0,height,0,kind===1?.753:1.168);
  if(kind===1) bust(model,M,'classic',true);
  if(kind===2) amphora(model,M);
  if(kind===3) globe(model,M);
  if(scale > .9) vitrine(stage,M,height,kind);
}
function vitrine(parent,M,bottom,kind) {
  const c=group(parent,0,bottom,0), h=kind===1?1.622:1.596, r=.587;
  const edge=M.edge || (M.edge=new T.MeshBasicMaterial({color:0xbcdfff,opacity:.27,transparent:true,depthWrite:false}));
  for (const s of [-1,1]) {
    for(const z of [-r,r]) {
      box(c,edge,s*r,h/2,z,.008,h,.008);
      box(c,M.brass,s*r,.029,z,.021,.058,.021);
      box(c,M.brass,s*r,h-.016,z,.017,.032,.017);
    }
    box(c,edge,0,h,s*r,r*2,.008,.008);
    box(c,edge,s*r,h,0,.008,.008,r*2);
  }
  const glass=M.glass || (M.glass=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 u; void main(){float ray=u.x-.59*u.y;float side=pow(abs(2.*u.x-1.),8.);float strip=(1.-smoothstep(.0,.096,abs(ray+.29)))+.6*(1.-smoothstep(.0,.019,abs(ray+.409)));gl_FragColor=vec4(.8,.9,1.,.017+.046*side+.092*strip);}'
  }));
  mesh(c,new T.PlaneGeometry(2*r,h),glass,0,h/2,r);
}
function hero(p,M) {
  chamber(p,M,3.98,1.35);
  plinth(p,M,1.02,.654);
  bust(group(p,0,1.02,0,1.105,-.229),M);
  spot(p,[-1.85,4.14,2.14],[.04,2.11,-.086],31,.514,true);
  cone(p,[-1.42,4.75,.659],[.254,1.043,-.114],.089,1.065,.28);
  glow(p,-.47,3.271,-1.318,2.9,0xffcf82,.27);
  return [2.043,2.84,.041];
}
function parade(p,M) {
  chamber(p,M,2.168,2.21);
  for (const [i,x] of [-1.456,0,1.456].entries()) {
    station(p,M,x,-.481,i+1,1.063,1.161);
    spot(p,[x-.58,4.62,.75],[x,1.1,-.38],i===0?21:34,.426,i===1);
    cone(p,[x-.634,4.682,.024],[x,1,-.5],.089,.961,.23);
  }
  place(p,new T.DirectionalLight(0xffe6c6,.645),-3,3,4);
  for(let i=0;i<6;i++) {
    const child=group(p,-1.647+i*.656,0,i%2?1.073:.59,i%2?1.11:1.224,1.822+i%3*.117);
    person(child,M,i,true);
  }
  return [1.20,4.623,.231];
}
function perspectives(p,M) {
  chamber(p,M,4.28,1.9);
  for (const s of [-1,1]) {
    const stand=group(p,s*.857,0,.074*s);
    const h=s>0?1.239:.84;
    plinth(stand,M,h,.641);
    bust(group(stand,0,h,0,1,-s*.571),M,s<0?'girl':'guard');
    spot(p,[s*.06,4.152,2.087],[s*.857,2.119,0],22,.502,s<0);
    cone(p,[s*.268,4.856,.412],[s*.932,.947,0],.081,.932,.232);
    glow(p,s*.921,2.142,-1.86,1.936,0xffd69a,.24);
  }
  return [2.018,3.643,.05];
}
function study(p,M) {
  chamber(p,M,3,1.619);
  box(p,M.marble,0,-.056,0,6,.11,4,.02);
  amphora(group(p,.416,0,-.248,1.224,-.028),M);
  const card = group(p,-.437,.487,.184,1,.342);
  card.rotation.x=-.316;
  card.rotation.z=.093;
  box(card,M.gypsum,0,0,0,.748,.998,.032,.02);
  box(card,M.brass,0,0,.016,.681,.918,.012,.006);
  box(card,M.pottery,0,0,.024,.649,.89,.009,.005);
  sun(group(card,0,.023,.039,1.872),M);
  for(const s of [-1,1]) {
    box(card,M.brass,0,s*.338,.036,.543,.01,.004);
    for(let i=-3;i<=3;i++) box(card,M.brass,i*.068,s*.392,.036,.025,.025,.007).rotation.z=PI/4;
  }
  const lamp=group(p,-.118,.213,.672,1);
  lamp.quaternion.setFromUnitVectors(v(0,1,0),v(.742,.107,-.604).normalize());
  torch(lamp,M,.697);
  spot(p,[-1.47,2.9,1.052],[.041,.411,.13],32,.57,true);
  spot(p,[-.108,.239,.679],[.421,.741,.183],1.86,.42);
  cone(p,[-.113,.236,.659],[.588,.807,.065],.141,.288,.496);
  glow(p,-.097,.253,.617,.394,0xffd176,.93);
  return [.534,2.438,.264];
}
function pilot(p,M) {
  const room=group(p,0,0,0,1,-.437);
  box(room,M.marble,0,-.16,0,6.65,.32,4.62,.075);
  box(room,M.brass,0,-.127,0,6.68,.041,4.636,.03);
  box(room,M.pillar,0,-.011,0,6.53,.031,4.516);
  for(let j=-4;j<=4;j++) box(room,M.marble,j*.716,.009,0,.011,.008,4.5);
  for(let j=-3;j<=3;j++) box(room,M.marble,0,.009,j*.716,6.55,.008,.011);
  for(const side of [-1,1]) for(const turn of [false,true]) {
    const edge=group(room,0,0,0,1,turn?PI/2:0);
    const d=turn?3.225:2.214, l=turn?4.582:6.628,h=(side<0||turn&&side>0)?1.05:.24;
    for(const s of [-1,1]) {
      box(edge,M.marble,s*(l*.25+.267),h*.5,side*d,l*.5-.534,h,.147,.019);
      box(edge,M.brass,s*(l*.25+.267),h,side*d,l*.5-.534,.025,.15,.007);
    }
  }
  for(const [i,[x,z]] of [[-2,-.853],[.19,-.528],[2.12,.15]].entries()) {
    station(room,M,x,z,i+1,.74);
    const local=group(room,x,0,z);
    for (const s of [-1,1]) person(group(local,s*.274,0,1.015+s*.071,.66,PI+s*.297),M,i*2+(s>0?1:0),false,s===1);
    ring(local,i===1?M.sun:M.brass,0,.023,0,.827,i===1?.032:.014);
    if(i===1) {
      ring(local,M.glint,0,.022,0,.924,.009);
      spot(local,[-.21,4,.511],[0,.91,0],32,.471);
      cyl(local,M.marble,-.359,3.511,.357,.169,.284);
      cyl(local,M.brass,-.359,3.426,.357,.181,.066);
      cyl(local,M.white,-.359,3.362,.357,.141,.029);
      glow(local,-.359,3.33,.415,.524,0xffd75a,.86);
      cone(local,[-.359,3.36,.357],[0,.005,0],.06,.877,.443);
      glow(local,0,.015,0,1.36,0xffbb39,.91).rotation.x=-PI/2;
    }
  }
  spot(p,[-2,5.1,2.1],[.1,0,0],116,.806,true);
  return [.359,8.149,.806];
}
function reveal(p,M) {
  chamber(p,M,2.317,2.389);
  for (const [i,x] of [-1.666,0,1.666].entries()) {
    const z=i===1?-.068:-.63;
    station(p,M,x,z,[2,1,3][i],i===1?1.302:1.052,1.04);
    spot(p,[x-.798,4.85,1.373],[x,1,z],i===1?35:34,.435,i===1);
    cone(p,[x-.864,4.968,.207],[x,1.06,z],.086,1.166,i===1?.297:.246);
    for (const s of [-1,1]) {
      const o=group(p,x+s*.339,0,z+1.45+.112*s,1.084+.092*s,PI+s*.332);
      person(o,M,i*2+(s>0?1:0),false,s===1);
    }
    const start=[x-.048,1.196,z+1.30],target=[x+(i===1?.438:0),i===1?1.977:1.843,z+.389];
    const beam=v(...target).sub(v(...start)).normalize(), source=v(...start).addScaledVector(beam,.248).toArray();
    const lamp=group(p,...source,.338);
    lamp.quaternion.setFromUnitVectors(v(0,1,0),beam);
    torch(lamp,M);
    cone(p,source,target,.034,.224,.463);
    glow(p,...source,.152,0xffcc66,.749);
    glow(p,...target,.339,0xffcc66,.351);
  }
  place(p,new T.DirectionalLight(0xffe6c6,.524),-3,3,5);
  return [1.31,5.173,.177];
}
// Batch the static plaster, metal and cloth independently, leaving the transparent light shafts separate.
function batch(scene) {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  scene.traverse(o => {
    if(!o.isMesh || o.material.transparent) return;
    if(!groups.has(o.material)) groups.set(o.material,[]);
    groups.get(o.material).push(o);
  });
  for (const [mat,objects] of groups) {
    if(objects.length<2) continue;
    const geos=objects.map(o=>{
      const g=o.geometry;
      g.applyMatrix4(o.matrixWorld);
      g.deleteAttribute('uv');
      if(!g.index) g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
      o.removeFromParent();
      return g;
    });
    mesh(scene,mergeGeometries(geos),mat);
  }
}
function create(draw) {
  const scene=new T.Scene(), M=palette();
  scene.background=new T.Color(0x080c18);
  scene.fog=new T.FogExp2(0x080c18,.034);
  const [focus,h,angle]=draw(scene,M);
  scene.add(new T.HemisphereLight(0xdbedff,0xa6a7cd,.722));
  place(scene,new T.DirectionalLight(0x9ac4ff,.745),3,3,2);
  place(scene,new T.DirectionalLight(0xffd795,1.437),1,2,-3);
  const camera = new T.PerspectiveCamera(33,16/9,.05,60);
  camera.setViewOffset(1920,1080,-.194*1920,0,1920,1080);
  const distance=h*.5/Math.tan(33*PI/360);
  camera.position.set(0,focus+distance*Math.sin(angle),distance*Math.cos(angle));
  camera.lookAt(0,focus,0);
  const dust=particles(scene,[0,focus,0],[h*.849,h*.89,h*.488],104);
  batch(scene);
  return {scene,camera,focus,dust,h};
}
const scenes={1:hero,2:parade,4:perspectives,6:study,8:pilot,10:reveal};
export function mount(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false});
  renderer.setSize(1920,1080,false);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.026;
  const cache=new Map();
  let active,paused=false,frame=0,start=0,turn=0,elapsed=0;
  function paint(time) {
    const {scene,camera,dust,h,focus}=active;
    elapsed=time;
    camera.position.x=h*(.016*Math.sin(time*.301)-.29*turn);
    camera.lookAt(0,focus,0);
    dust.position.y=.064*Math.sin(time*.44);
    dust.rotation.y=time*.029;
    renderer.render(scene,camera);
  }
  function tick(now) {
    if(paused || !active) return;
    paint((now-start)*.001);
    frame=requestAnimationFrame(tick);
  }
  function show(n) {
    if(!scenes[n]) return;
    cancelAnimationFrame(frame);
    if(!cache.has(n)) cache.set(n,create(scenes[n]));
    active=cache.get(n);
    renderer.shadowMap.needsUpdate=true;
    turn=0;start=performance.now();
    paint(0);
    if(!paused) frame=requestAnimationFrame(tick);
  }
  function pause(b) {
    paused=!!b;
    cancelAnimationFrame(frame);
    if(!paused && active) frame=requestAnimationFrame(tick);
  }
  return {show,pause,turn(x){turn=x;if(active)paint(elapsed)}};
}
