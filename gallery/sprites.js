import { altitude, height, width } from "./motion.js";

// Cut the painted parts once. Pivots, cut lines and the HTML links all use
// panorama.webp's native coordinates, independent of the screen and its DPR.
function cut(image, x, y, w, h, outline) {
  const part = document.createElement("canvas");
  part.width = w;
  part.height = h;
  const ctx = part.getContext("2d");
  ctx.translate(-x, -y);
  ctx.clip(new Path2D(outline));
  ctx.drawImage(image, x, y, w, h, x, y, w, h);
  return target => target.drawImage(part, x, y);
}

function parts(image) {
  return {
    ship: cut(image, 985, 167, 68, 38, `M987 178L993 174H1001L1009 176L1021 170H1029L1035 169H1050V173L1046 178L1039 181L1029 185L1022 188L1019 193L1004 202H1001L1005 193L1000 195L992 190L994 182Z`),
    head: cut(image, 1577, 270, 151, 117, `M1581 333L1589 307L1594 294L1599 288L1612 277L1624 273H1650L1670 278L1686 285L1698 292L1712 297L1717 303L1720 312L1725 317V326L1712 369L1707 375L1694 383L1688 385H1661L1636 381L1605 369L1593 365L1581 355Z`),
    seat: cut(image, 1550, 375, 188, 104, `M1607 424L1608 393L1616 384L1625 380L1658 382L1698 379L1711 381L1725 394V410L1733 419V438L1730 441V450L1724 456H1700L1703 468L1693 474L1680 473L1668 470L1655 466L1636 464L1612 472L1600 470L1591 457L1589 451L1580 455L1575 461H1563L1556 456L1556 446L1562 438L1571 435L1574 431L1590 430Z`),
    farLeg: cut(image, 1522, 432, 64, 87, `M1526 496L1529 491L1542 484L1550 482L1552 455L1556 452L1556 444L1564 436H1570L1578 445L1583 455L1580 460L1579 485L1580 490V505L1566 511L1559 515H1537L1526 511Z`),
    leg: cut(image, 1566, 444, 61, 100, `M1569 519L1579 509L1588 505L1588 472L1592 469L1592 459L1602 449L1611 451L1621 462V471L1620 502L1623 507V523L1600 540H1580L1569 535Z`),
  };
}

function pivot(ctx, x, y, radians) {
  ctx.translate(x, y);
  ctx.rotate(radians);
  ctx.translate(-x, -y);
}

function glow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + "00");
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function flight(ctx, sprite, ship, time, scale) {
  const {x, direction} = ship;
  const y = altitude(x, ship);
  const slope = (altitude(x + 2, ship) - altitude(x - 2, ship)) / 4;
  const size = scale * (direction === 1 ? 1.15 : .93);
  const flame = 1 + .11 * Math.sin(time * 31) + .05 * Math.cos(time * 45);
  const length = 215 * Math.min(size, 1.15) * flame;
  const exhaust = 26 * size / Math.hypot(1, slope);

  // The plume follows the wake instead of rotating a straight trail with the nose.
  ctx.save();
  for (let d = length; d > 0; d -= 3) {
    const strength = 1 - d / length;
    const px = Math.round(x - direction * (d + exhaust));
    const py = Math.round(altitude(px, ship));
    const r = Math.round((1.1 + 5.5 * strength ** 5) * size);
    ctx.globalAlpha = strength * .95;
    ctx.fillStyle = d < 56 * size ? "#ff8653" : "#ff80ab";
    ctx.fillRect(px - 1, py - r, 3, r * 2);
    ctx.fillStyle = strength > .78 ? "#fffad1" : "#ffdab0";
    ctx.fillRect(px - 1, py - r * .5, 3, r);
  }
  ctx.globalAlpha = 1;
  glow(ctx, x - direction * exhaust, y - direction * slope * exhaust, 20 * size * flame, "#ffc66edf");
  ctx.translate(x, y);
  ctx.scale(direction * size, size);
  ctx.rotate(Math.atan(direction * slope));
  ctx.fillStyle = "#fffcc9";
  ctx.fillRect(-42 * flame, -2, 20, 4);
  ctx.fillRect(-34, -4, 10, 8);
  ctx.rotate(.31);
  ctx.translate(-1019, -183);
  sprite(ctx);
  ctx.restore();
}

function face(ctx, pose) {
  ctx.save();
  ctx.translate(1616, 327);
  ctx.rotate(.27);
  const glass = ctx.createLinearGradient(-22, 0, 24, 0);
  glass.addColorStop(0, "#161327");
  glass.addColorStop(1, "#090922");
  ctx.fillStyle = glass;
  ctx.fillRect(-21, -19, 46, 39);
  ctx.translate(pose.lookX, pose.lookY);
  for (const x of [-12, 12]) {
    const open = 1 - pose.blink;
    glow(ctx, x, 0, 19, "#2feacc48");
    ctx.fillStyle = "#69f1e7";
    if (pose.smile > .5) {
      // Upturned pixel arcs when greeting the pilot.
      ctx.fillRect(x - 9, -1, 5, 8);
      ctx.fillRect(x + 4, -1, 5, 8);
      ctx.fillRect(x - 6, -5, 12, 6);
    } else {
      const h = Math.round(2 + 11 * open);
      ctx.fillRect(x - 5, -h + 2, 10, h * 2 - 4);
      ctx.fillRect(x - 3, -h, 6, h * 2);
    }
  }
  ctx.restore();
}

function antenna(ctx, time, pose) {
  ctx.save();
  ctx.translate(1691, 289);
  ctx.rotate(.39 + pose.wiggle * .09 + .035 * Math.sin(4 * time));
  ctx.fillStyle = "#110924";
  ctx.fillRect(-8, -4, 17, 7);
  ctx.fillRect(-3, -51, 7, 50);
  ctx.fillRect(-5, -45, 11, 6);
  ctx.fillStyle = "#ffb371";
  for (let y = -38; y < -4; y += 10) ctx.fillRect(-3, y, 2, 5);
  const pulse = .5 + .5 * Math.sin(time * 3);
  glow(ctx, 0, -53, 26 + 9 * pulse + 9 * pose.wave, "#ff8557eb");
  ctx.fillStyle = "#ffb963";
  ctx.fillRect(-9, -59, 18, 12);
  ctx.fillRect(-6, -62, 12, 18);
  ctx.fillStyle = "#fff8bb";
  ctx.fillRect(-6, -59, 12, 12);
  ctx.restore();
}

// The far arm unfolds from behind the torso. Each joint has its own angle
// so the wrist can wave while the elbow stays in place.
function arm(ctx, pose) {
  const upper = -1.27 + 1.52 * pose.wave;
  const lower = 2.23 - 1.07 * pose.wave + pose.wiggle * .36;
  ctx.save();
  ctx.translate(1618, 404);
  function segment(length, angle) {
    ctx.rotate(angle);
    ctx.fillStyle = "#160e2c";
    ctx.fillRect(-length - 3, -11, length + 4, 22);
    ctx.fillRect(-length - 7, -7, length + 11, 14);
    ctx.fillStyle = "#99547d";
    ctx.fillRect(-length, -8, length - 3, 16);
    ctx.fillStyle = "#ffb481";
    ctx.fillRect(-length + 1, -8, length - 7, 11);
    ctx.fillRect(-length + 7, 2, length - 17, 3);
    ctx.fillStyle = "#fff1b1";
    ctx.fillRect(-length + 3, -8, length - 13, 4);
    ctx.fillRect(-length + 3, -6, 3, 7);
    ctx.translate(-length, 0);
    ctx.rotate(-angle);
  }
  segment(46, upper);
  segment(38, lower);
  ctx.rotate(lower - Math.PI / 2 + pose.wiggle * .17);
  ctx.fillStyle = "#190e2d";
  ctx.fillRect(-13, -22, 27, 21);
  ctx.fillStyle = "#c2788b";
  ctx.fillRect(-10, -20, 21, 17);
  ctx.fillStyle = "#ffd19a";
  ctx.fillRect(-10, -20, 18, 13);
  for (let i = -1; i <= 1; i++) {
    ctx.save();
    ctx.translate(i * 8, -18);
    ctx.rotate(i * .15);
    ctx.fillStyle = "#23112e";
    ctx.fillRect(-5, -15, 10, 15);
    ctx.fillRect(-3, -17, 6, 4);
    ctx.fillStyle = "#ffdc9d";
    ctx.fillRect(-3, -15, 6, 15);
    ctx.fillStyle = "#fff9c3";
    ctx.fillRect(-3, -15, 5, 6);
    ctx.fillStyle = "#bd6689";
    ctx.fillRect(-3, -7, 6, 2);
    ctx.restore();
  }
  ctx.fillStyle = "#23112e";
  ctx.fillRect(11, -21, 9, 15);
  ctx.fillStyle = "#ffbc8f";
  ctx.fillRect(12, -19, 6, 11);
  ctx.restore();
}

function robot(ctx, sprites, pose, time) {
  ctx.fillStyle = "#160f339e";
  ctx.fillRect(1590, 452, 154, 19);
  ctx.fillRect(1600, 471, 113, 6);
  ctx.fillRect(1744, 452, 15, 11);
  ctx.fillStyle = "#100b25";
  ctx.fillRect(1628, 374, 28, 12);
  arm(ctx, pose);
  sprites.seat(ctx);
  for (const [part, x, y, angle] of [
    [sprites.farLeg, 1566, 451, pose.swing + .14 * pose.kick],
    [sprites.leg, 1605, 465, -pose.swing + .13 * pose.kick],
  ]) {
    ctx.save();
    pivot(ctx, x, y, angle);
    part(ctx);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, -3 * pose.wave + Math.sin(time * 2));
  pivot(ctx, 1643, 380, pose.pitch);
  sprites.head(ctx);
  face(ctx, pose);
  antenna(ctx, time, pose);
  ctx.restore();

  if (pose.hello) {
    // A little heart pops out when someone greets the robot.
    ctx.save();
    ctx.globalAlpha = pose.hello;
    ctx.translate(1498, 308 - 29 * pose.hello);
    glow(ctx, 0, 0, 32, "#ff549890");
    const heart = ["  oo oo  ", " orrorro ", "owrrrrrro", "orrrrrrro",
      " orrrrro ", "  orrro  ", "   oro   ", "    o    "];
    heart.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === " ") continue;
        ctx.fillStyle = row[x] === "o" ? "#42163e" : row[x] === "w" ? "#fff6da" : "#ff537c";
        ctx.fillRect(x * 5 - 22, y * 5 - 20, 5, 5);
      }
    });
    ctx.restore();
  }
}

function fireflies(ctx, time) {
  for (let i = 0; i < 11; i++) {
    const phase = i * 3.8;
    const alpha = .5 + .5 * Math.sin(phase + time * (1.2 + i * .06));
    const x = Math.round(1430 + i * 71 + 22 * Math.sin(time * .82 + phase));
    const y = Math.round(535 + 87 * Math.sin(phase) + 22 * Math.cos(time * 1.25 + phase));
    ctx.globalAlpha = alpha;
    glow(ctx, x, y, 17, "#ff984bcc");
    ctx.fillStyle = "#ffe693";
    ctx.fillRect(x - 3, y - 3, 6, 6);
  }
  ctx.globalAlpha = 1;
}

// Short horizontal highlights follow the bends in the river.
const reflections = [[1219, 487], [1153, 500], [1088, 513], [1057, 522], [1078, 536],
  [1123, 550], [1100, 561], [1076, 569], [1051, 578]];

function water(ctx, time) {
  ctx.fillStyle = "#fff8bd";
  for (const [x, y] of reflections) {
    const phase = time * 2.2 + y;
    const light = (.5 + .5 * Math.sin(phase)) ** 3;
    ctx.globalAlpha = light;
    const length = Math.round(7 + 21 * light);
    ctx.fillRect(Math.round(x + 13 * Math.cos(phase) - length / 2), y, length, 3);
    if (light > .92) ctx.fillRect(x - 1, y - 4, 3, 11);
  }
  ctx.globalAlpha = 1;
}

function indicators(ctx, elapsed) {
  if (elapsed > .65 || (elapsed > .22 && elapsed < .42)) return;
  ctx.fillStyle = "#fff6a0";
  ctx.fillRect(1969, 335, 42, 5);
  ctx.fillRect(2089, 335, 22, 5);
  glow(ctx, 1989, 337, 48, "#ffb527ee");
  glow(ctx, 2100, 337, 34, "#ffb527ee");
  glow(ctx, 1802, 359, 24, "#fffba7cc");
}

export function paintWorld(ctx, sky) {
  const sprites = parts(sky);
  ctx.imageSmoothingEnabled = false;
  return (time, ship, scale, pose, sinceUnlock) => {
    ctx.clearRect(0, 0, width, height);
    flight(ctx, sprites.ship, ship, time, scale);
    water(ctx, time);
    robot(ctx, sprites, pose, time);
    indicators(ctx, sinceUnlock);
    fireflies(ctx, time);
  };
}
