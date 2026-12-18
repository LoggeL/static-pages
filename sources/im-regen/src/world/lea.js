import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Dimensions are in metres. Only the head moves, so batch all other details by finish.
export function makeLea() {
  const lea = new THREE.Group();
  lea.name = 'Lea';
  const head = new THREE.Group();
  head.name = 'Blick zur Straße';
  head.position.set(-0.02, 1.325, 0.058);
  head.rotation.y = -0.24;
  lea.add(head);
  lea.userData.head = head;

  const coat = '#ffbd10', gold = '#e99a08', seam = '#be6a0a', trim = '#ffda53';
  const pants = '#304457', pack = '#18344a', edge = '#112237', strap = '#295064';
  const boot = '#192c34', sole = '#101c26', leather = '#b2592b', brass = '#ffc875';
  const hair = '#45252b', lock = '#68322b', skin = '#e19a71';
  const mat = (roughness, glow = 0, metalness = 0) => new THREE.MeshStandardMaterial({
    vertexColors: true, roughness, metalness, emissive: glow
  });
  const canvas = mat(0.78), shell = mat(0.42, 0x251000), rubber = mat(0.38);
  const goldMetal = mat(0.34, 0, 0.35), face = mat(0.7, 0x120603), gloss = mat(0.26);
  const batches = new Map();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tau = Math.PI * 2;
  const { sin, cos } = Math;

  function add(geo, color, material = canvas) {
    if (!geo.index) {
      const n = geo.attributes.position.count;
      geo.setIndex(Array.from({ length: n }, (_, i) => i));
    }
    geo.deleteAttribute('uv');
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    if (typeof color === 'function') {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) color(p.getX(i), p.getY(i), p.getZ(i)).toArray(rgb, i * 3);
    } else {
      const tint = new THREE.Color(color);
      for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geo);
  }

  function flush(parent) {
    for (const [material, pieces] of batches) {
      const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      for (const geo of pieces) geo.dispose();
    }
    batches.clear();
  }

  function oval(center, radius, color, mat, rot = [0, 0, 0], n = 12) {
    const g = new THREE.SphereGeometry(1, n, Math.max(6, n / 2));
    g.scale(...radius).rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...center);
    add(g, color, mat);
  }
  function box(center, size, r, color, mat, rot = [0, 0, 0]) {
    const g = new RoundedBoxGeometry(...size, 1, r);
    g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...center);
    add(g, color, mat);
  }

  // Closed sections. The rim of each end cap has independent normals.
  function rings(count, n, point, color, material, caps = true) {
    const pos = [], indices = [];
    for (let k = 0; k < count; k++) {
      for (let j = 0; j < n; j++) {
        const a = k * n + j, b = k * n + (j + 1) % n;
        pos.push(...point(k, tau * j / n));
        if (k) indices.push(a - n, b - n, a, b - n, b, a);
      }
    }
    if (caps) {
      for (const k of [0, count - 1]) {
        const base = pos.length / 3;
        pos.push(...pos.slice(3 * k * n, 3 * (k + 1) * n));
        for (let j = 1; j < n - 1; j++) {
          indices.push(base, base + j + (k ? 0 : 1), base + j + (k ? 1 : 0));
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g, color, material);
  }
  // [height, x, z, half width, half depth, amount of drape]
  function loft(rows, color, material, n = 20) {
    rings(rows.length, n, (i, t) => {
      const [y, x, z, rx, rz, r = 0] = rows[i];
      const f = r * (sin(7 * t + y * 4) + 0.5 * sin(11 * t - y * 6));
      return [x + sin(t) * (rx + f), y + r * cos(4 * t), z + cos(t) * (rz + f)];
    }, color, material);
  }

  // Variable-radius tubes, optionally flat like the shoulder straps.
  function stroke(rows, color, material, n = 8, ref = [1, 0, 0], steps = 2) {
    const path = new THREE.CatmullRomCurve3(rows.map(p => V(...p)));
    const sections = [];
    const count = (rows.length - 1) * steps;
    for (let j = 0; j <= count; j++) {
      const t = j / count, p = path.getPoint(t), tangent = path.getTangent(t);
      const i = Math.min(rows.length - 2, Math.floor(j / steps)), w = j / steps - i;
      const a = rows[i], b = rows[i + 1];
      const u = V(...ref).projectOnPlane(tangent);
      if (u.lengthSq() < 0.0001) u.set(0, 0, 1).projectOnPlane(tangent);
      u.normalize();
      const v = u.clone().cross(tangent);
      u.multiplyScalar(a[3] * (1 - w) + b[3] * w);
      v.multiplyScalar((a[4] ?? a[3]) * (1 - w) + (b[4] ?? b[3]) * w);
      sections.push({ p, u, v });
    }
    rings(sections.length, n, (k, t) => {
      const { p, u, v } = sections[k];
      return p.clone().addScaledVector(u, sin(t)).addScaledVector(v, cos(t)).toArray();
    }, color, material);
  }

  // One leg bears her weight, the forward toe turns out a little.
  for (const s of [-1, 1]) {
    const x = s * 0.109, z = -s * 0.078;
    const kneeX = s * 0.097 - 0.012;
    loft([
      [0.193, x, z - 0.012, 0.049, 0.052],
      [0.24, x, z - 0.01, 0.058, 0.064, 0.002],
      [0.269, x, z - 0.009, 0.061, 0.063],
      [0.28, x, z - 0.008, 0.056, 0.056],
      [0.30, x, z - 0.005, 0.06, 0.064],
      [0.428, kneeX, z * 0.75 + 0.015, 0.056, 0.067],
      [0.457, kneeX, z * 0.72 + 0.024, 0.062, 0.072, 0.002],
      [0.48, kneeX, z * 0.7 + 0.023, 0.061, 0.069],
      [0.505, kneeX, z * 0.63 + 0.024, 0.069, 0.068],
      [0.72, s * 0.092 - 0.03, z * 0.38 - 0.01, 0.094, 0.103],
      [0.85, s * 0.09 - 0.03, -0.01, 0.093, 0.102]
    ], pants, canvas, 16);
    const foot = (cols, color, mat) => {
      const rot = s * 0.17;
      rings(cols.length, 20, (i, t) => {
        const [h, zz, rx, rz] = cols[i];
        const xx = rx * sin(t) * (1 + 0.08 * cos(t));
        const forward = zz + rz * cos(t);
        return [x + cos(rot) * xx + sin(rot) * forward, h, z + cos(rot) * forward - sin(rot) * xx];
      }, color, mat);
    };
    foot([[0, .044, .071, .139], [.01, .044, .076, .144], [.039, .044, .077, .144],
      [.048, .044, .073, .141]], sole, rubber);
    foot([[.041, .044, .076, .143], [.05, .044, .075, .142]], '#495453', rubber);
    foot([[.048, .044, .073, .14], [.075, .044, .072, .138], [.092, .041, .069, .132],
      [.108, .018, .065, .109], [.129, -.011, .061, .080], [.153, -.013, .059, .071],
      [.213, -.013, .069, .078], [.229, -.013, .069, .079]], boot, rubber);
    foot([[.209, -.013, .069, .078], [.217, -.013, .073, .082], [.235, -.013, .073, .082],
      [.239, -.013, .071, .08]], edge, rubber);
    foot([[.209, -.013, .070, .079], [.215, -.013, .073, .082]], '#87abaf', rubber);
    box([x - s * .016, .229, z - .092], [.025, .071, .012], .005, leather, canvas);
    for (let t = -2; t <= 3; t++) {
      box([x + s * (t + 1) * .006, .012, z + t * .037 + .025],
        [.133 - .004 * t * t, .024, .022], .004, sole, rubber, [0, s * .17, 0]);
    }
  }

  // A-line raincoat, a little wider at the hips and rippled at the hem.
  const coatRows = [
    [.622, -.020, -.008, .238, .190, .006],
    [.635, -.021, -.009, .246, .195, .006],
    [.664, -.022, -.010, .242, .191, .005],
    [.728, -.027, -.011, .231, .180, .004],
    [.829, -.032, -.012, .214, .169, .003],
    [.922, -.033, -.003, .186, .154, .003],
    [.943, -.031, .002, .173, .146, .005],
    [.958, -.029, .005, .180, .154, .005],
    [.983, -.029, .009, .176, .152, .003],
    [1.035, -.025, .014, .181, .160, .002],
    [1.13, -.024, .021, .200, .164],
    [1.193, -.023, .025, .21, .155],
    [1.249, -.022, .027, .211, .135],
    [1.284, -.021, .029, .182, .121],
    [1.305, -.020, .034, .135, .111],
    [1.33, -.020, .034, .088, .09]
  ];
  loft(coatRows, coat, shell, 40);
  loft(coatRows.slice(0, 2).map(([y, x, z, a, b, f]) =>
    [y + .012, x, z, a + .002, b + .002, f]), gold, shell, 40);
  stroke(coatRows.slice(0, 14).map(([y, x, z, , b, f]) =>
    [x + .006, y, z + b + (f || 0) * (sin(y * 4) - .5 * sin(y * 6)) + .002, .018, .006]), gold, shell);
  stroke(coatRows.slice(0, 14).map(([y, x, z, , b, f]) =>
    [x - .011, y, z + b + (f || 0) * (sin(y * 4) - .5 * sin(y * 6)) + .003, .0025]), seam, shell, 6);
  for (const [y, z] of [[.675,.191],[.796,.17],[.918,.159],[1.025,.18],[1.13,.192],[1.217,.183]]) {
    oval([-.018, y, z], [.0085,.0085,.0045], brass, goldMetal);
  }
  for (const s of [-1, 1]) {
    const x = -.03 + s * .124;
    box([x, .814, .13], [.128, .15, .023], .011, gold, shell, [.085, s * .54, s * -.045]);
    box([x, .813, .136], [.121, .137, .025], .012, coat, shell, [.085, s * .54, s * -.045]);
    box([x, .865, .151], [.135, .044, .021], .01, trim, shell, [.08, s * .54, s * -.105]);
    oval([x, .862, .165], [.007, .007, .004], brass, goldMetal);
  }

  // Small commuter backpack. A rolled flap and two webbing loops frame her shoulders.
  box([-.023, 1.078, -.187], [.347,.425,.196], .07, pack, canvas, [.095,0,0]);
  box([-.023, 1.181, -.218], [.353,.211,.174], .06, edge, canvas, [.095,0,0]);
  box([-.023, 1.199, -.221], [.361,.18,.174], .052, strap, canvas, [.095,0,0]);
  box([-.023, .99, -.285], [.271,.145,.076], .031, strap, canvas, [.095,0,0]);
  box([-.023, 1.023, -.324], [.236,.011,.008], .004, edge, rubber);
  box([.064, 1.011, -.329], [.012,.036,.012], .004, brass, goldMetal);
  box([-.023, 1.161, -.316], [.078,.045,.009], .004, leather, canvas);
  box([-.023, 1.16, -.322], [.043,.007,.004], .002, trim, canvas);
  stroke([[-.082,1.278,-.199,.013],[-.069,1.322,-.20,.013],[-.023,1.334,-.201,.013],
    [.023,1.322,-.20,.013],[.036,1.278,-.199,.013]], edge, canvas, 8, [0,0,1], 3);
  for (const s of [-1,1]) {
    const webbing = [
      [.111, 1.24, -.224], [.144,1.283,-.113], [.161,1.312,-.022], [.150,1.306,.071],
      [.14,1.265,.137], [.138,1.176,.156], [.155,1.095,.141], [.181,1.02,.08],
      [.198,.96,-.001], [.164,.939,-.117], [.124,.953,-.208]
    ];
    stroke(webbing.map(([x,y,z])=>[-.022 + x * s,y,z,.029,.012]), edge, canvas, 10, [1,0,0],3);
    stroke(webbing.slice(1,8).map(([x,y,z])=>[-.022 + x * s,y + (y>1.28?.012:0),z + (y<=1.28?.009:0),.021,.008]), strap, canvas);
    box([-.022+s*.151,1.12,.155],[.054,.049,.016],.006,edge,rubber,[.05,s*.37,.24*s]);
    box([-.022+s*.151,1.12,.165],[.042,.012,.007],.003,'#99aeb0',goldMetal,[.05,s*.37,.24*s]);
    box([-.023+s*.114,1.117,-.31],[.029,.145,.016],.007,leather,canvas,[.1,0,0]);
    box([-.023+s*.114,1.081,-.32],[.04,.034,.013],.005,brass,goldMetal);
  }

  // Left arm relaxed. The other hand grips the shoulder strap.
  stroke([
    [-.18,1.28,.01,.035],[-.211,1.26,.008,.075],[-.231,1.217,.006,.083],
    [-.245,1.12,-.005,.074],[-.253,1.055,-.005,.069],[-.26,1.037,-.004,.074],
    [-.262,1.015,.002,.065],[-.268,.994,.009,.071],[-.283,.928,.035,.063],
    [-.298,.853,.069,.056],[-.3,.817,.085,.057]
  ], coat, shell, 16, [1,0,0],3);
  stroke([[-.296,.866,.063,.058],[-.299,.85,.071,.061],[-.301,.816,.086,.057]],gold,shell,16);
  stroke([[-.299,.839,.077,.06],[-.301,.827,.083,.059]], trim, shell, 16);
  stroke([[-.301,.821,.084,.052],[-.303,.792,.094,.041]],edge,canvas,14);
  oval([-.304,.767,.1],[.031,.057,.039],skin,face,[-.33,0,.03]);
  for (let i=0;i<4;i++) {
    oval([-.3,.727+.004*Math.abs(i-2),.084+.016*i],[.021,.034,.012],skin,face,[-.2,0,-.23]);
  }
  oval([-.288,.76,.133],[.015,.035,.017],skin,face,[-.37,0,.06]);
  stroke([
    [.14,1.278,.011,.036],[.175,1.254,.019,.074],[.195,1.21,.04,.083],
    [.221,1.14,.085,.074],[.239,1.075,.111,.072],[.24,1.035,.13,.076],
    [.236,1.013,.152,.073],[.226,1.017,.18,.068],[.213,1.04,.201,.068],
    [.203,1.062,.214,.072],[.198,1.08,.22,.062],[.192,1.094,.224,.066],
    [.163,1.164,.222,.056]
  ],coat,shell,16,[1,0,0],3);
  stroke([[.181,1.122,.224,.061],[.172,1.141,.225,.061],[.159,1.169,.219,.056]],gold,shell,16);
  stroke([[.174,1.14,.225,.062],[.169,1.151,.223,.061]],trim,shell,16);
  stroke([[.16,1.16,.22,.048],[.146,1.188,.211,.039]],edge,canvas,14);
  oval([.132,1.211,.188],[.042,.054,.03],skin,face,[-.33,.16,.22]);
  for (let i=0;i<4;i++) {
    oval([.111+i*.002,1.238-.016*i,.193+i*.004],[.033-.002*i,.012,.014],skin,face,[0,-.28,-.055]);
  }
  oval([.144,1.236,.195],[.018,.031,.018],skin,face,[.2,0,.55]);

  // Ribbed teal collar between the shoulder line and the hood.
  loft([
    [1.236,-.02,.049,.097,.097],[1.257,-.02,.053,.133,.123],
    [1.282,-.02,.062,.141,.129],[1.298,-.02,.063,.138,.12],
    [1.316,-.02,.061,.14,.12],[1.354,-.02,.058,.116,.103],
    [1.39,-.02,.058,.09,.081]
  ], '#17686e',canvas,24);
  for (let y = 1.275; y < 1.34; y += .022) {
    stroke([[-.147,y,.11,.004],[-.096,y-.01,.173,.005],[-.022,y-.013,.19,.005],
      [.046,y-.009,.177,.005],[.104,y,.111,.004]],'#248085',canvas,6,[0,1,0],3);
  }
  flush(lea);

  // The head is modelled in neck coordinates. Make the rain hood as a single folded
  // surface: deep back, raised peak over the brow, then a short inward-facing liner.
  const hoodRows = [
    // z, centre y, half width, half height, peak, gathered folds
    [-.216,.181,.001,.001,0,0],
    [-.211,.181,.054,.06,0,.001],
    [-.194,.186,.095,.104,0,.002],
    [-.147,.184,.146,.153,0,.003],
    [-.093,.184,.17,.18,0,.003],
    [-.029,.184,.178,.189,.006,.003],
    [.029,.184,.177,.186,.018,.002],
    [.083,.183,.173,.177,.047,.001],
    [.117,.18,.168,.17,.065,.001],
    [.134,.18,.16,.16,.077,.001],
    [.137,.18,.152,.155,.078,0],
    [.131,.18,.145,.149,.077,0],
    [.114,.18,.144,.146,.069,0],
    [.080,.18,.144,.149,.043,0],
    [-.062,.18,.136,.14,.014,0],
    [-.107,.18,.003,.003,0,0]
  ];
  function hoodPoint(k, t) {
    const [z,y,w,h,peak,f]=hoodRows[k], u=sin(t), v=-cos(t);
    const fold=f*(.3+.7* Math.max(0,-v))*(sin(9*t+2*z)+.4*sin(13*t));
    const flare= Math.max(0,-v)**3;
    return [
      u*(w*(1+.11*flare)+fold),
      y+v*(h+fold)+Math.max(0, -z-.05)*.11*v,
      z+peak*(.22+.78*v)-peak*flare*.5
    ];
  }
  const hoodBand = (a,b,clr,finish=shell) =>
    rings(b-a+1,40,(i,t)=>hoodPoint(a+i,t),clr,finish,false);
  hoodBand(0,9,coat);
  hoodBand(9,11,trim);
  hoodBand(11,13,gold);
  hoodBand(13,15,'#703720',canvas);
  const top = hoodRows.slice(1,10).map((_,i)=>{
    const [x,y,z]=hoodPoint(i+1,Math.PI);
    const normal=V(0,y-.18,z).normalize().multiplyScalar(.001);
    return [x,y+normal.y,z+normal.z,.0022];
  });
  stroke(top,gold,shell,6,[1,0,0],1);
  for(const s of [-1,1]) {
    const seamPath=hoodRows.slice(1,10).map((_,i)=>{
      const [x,y,z]=hoodPoint(i+1,Math.PI+s*.82);
      return [x,y+.001,z,.002];
    });
    stroke(seamPath,trim,shell,6,[0,1,0]);
  }

  // Face with a softened jaw and separate, side-swept locks.
  oval([0,.17,.024],[.148,.154,.141],hair,canvas,[0,0,0],24);
  const skinTone = new THREE.Color(skin), blush = new THREE.Color('#d55047');
  loft([
    [.036,0,.098,.021,.027],[.04,0,.094,.044,.044],
    [.059,0,.086,.078,.073],[.091,0,.078,.107,.094],
    [.106,0,.075,.114,.101],[.116,0,.073,.117,.105],
    [.124,0,.071,.119,.107],[.135,0,.070,.120,.109],
    [.144,0,.069,.12,.11],[.157,0,.068,.12,.111],
    [.205,0,.067,.122,.11],[.244,0,.061,.114,.102],
    [.277,0,.036,.093,.065],[.301,0,.03,.06,.052],
    [.307,0,.025,.025,.044]
  ],(x,y,z)=>{
    const dx = (Math.abs(x)-.078)/.025, dy = (y-.12)/.016;
    return skinTone.clone().lerp(blush, z>.08 ? .66*Math.exp(-dx*dx-dy*dy) : 0);
  },face,56);
  for (const s of [-1,1]) {
    for (const [x,y,z] of [[.078,.123,.152],[.067,.126,.16],[.087,.13,.1445]]) {
      oval([s*x,y,z],[.002,.0019,.0019],'#b06148',face,[0,0,0],8);
    }
    const ex=s*.053;
    oval([ex,.154,.168],[.0144,.019,.007], '#2b1920', gloss, [0,s*.39,0],16);
    oval([ex-.003,.154,.172],[.010,.014,.005], '#151c23', gloss, [0,s*.3,0]);
    oval([ex-.004,.161,.176],[.0042,.0042,.0027], '#fffcde', gloss, [0,s*.37,0]);
    stroke([[s*.029,.19,.172,.0037],[s*.049,.198,.168,.0058],[s*.072,.196,.155,.005],
      [s*.085,.192,.147,.002]], hair, canvas,7,[0,1,0],3);
    oval([s*.116,.113,.038],[.024,.037,.021],skin,face);
    oval([s*.121,.085,.05],[.008,.011,.007],brass,goldMetal);
  }
  oval([-.002,.124,.177],[.014,.016,.014],'#de8b65',face,[-.32,0,0],16);
  stroke([[-.028,.093,.168,.0012],[-.014,.089,.172,.0027],[.003,.087,.172,.0032],
    [.019,.088,.17,.0025],[.029,.092,.166,.001]],'#923c39',face,7,[0,1,0],3);

  // A few long, sculpted curves for the fringe; no transparent hair cards.
  stroke([[.053,.274,.122,.026],[.033,.268,.147,.037],[-.012,.258,.16,.038],[-.067,.249,.15,.035],
    [-.108,.228,.124,.031],[-.123,.191,.102,.018],[-.109,.164,.125,.003]],hair,canvas,14,[0,1,0],4);
  stroke([[.04,.272,.175,.002],[.009,.264,.193,.003],[-.04,.25,.193,.003],
    [-.077,.232,.173,.003],[-.101,.216,.145,.001]],lock,canvas,8,[0,1,0],3);
  stroke([[.029,.272,.132,.022],[.07,.253,.145,.031],[.097,.224,.133,.031],
    [.117,.19,.105,.023],[.111,.16,.108,.009]],hair,canvas,12,[0,1,0],4);
  for(const s of [-1,1]) {
    stroke([[s*.119,.22,.075,.025],[s*.13,.166,.08,.027],[s*.129,.128,.081,.024],
      [s*.114,.077,.084,.024],[s*.109,.038,.113,.021],[s*.119,.012,.128,.014],
      [s*.143,.007,.103,.002]],hair,canvas,12,[1,0,0],3);
    stroke([[s*.121,.191,.113,.003],[s*.123,.16,.108,.005],[s*.124,.114,.102,.006],
      [s*.111,.074,.112,.006],[s*.103,.047,.139,.002]],lock,canvas,6,[1,0,0],3);
    // Hood toggles and cord ends.
    oval([s*.127,.056,.104],[.011,.011,.008],brass,goldMetal);
    stroke([[s*.127,.056,.109,.003],[s*.135,.031,.139,.003],[s*.131,-.009,.145,.003],
      [s*.13,-.038,.141,.003]],edge,canvas,6);
    box([s*.13,-.04,.141],[.009,.022,.009],.004,brass,goldMetal);
  }
  flush(head);
  return lea;
}
