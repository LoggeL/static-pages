/** Printed wall material, all drawn here. No real brands. */
import type * as THREE from 'three';
import { FONT, sign } from './util';

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

function heading(c: CanvasRenderingContext2D, w: number, h: number, title: string, colour: string): void {
  c.fillStyle = '#f2efe8';
  c.fillRect(0, 0, w, h);
  c.fillStyle = colour;
  c.fillRect(0, 0, w, h * 0.13);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 ${Math.min(h * 0.062, w * 0.075)}px ${FONT}`;
  c.fillText(title, w / 2, h * 0.067);
  c.strokeStyle = '#2a2d33';
  c.lineWidth = w * 0.008;
  c.strokeRect(w * 0.012, w * 0.012, w - w * 0.024, h - w * 0.024);
}

const timingDrive: Draw = (c, w, h) => {
  heading(c, w, h, 'STEUERTRIEB – PRINZIP', '#1d4f9e');
  const wheels: [number, number, number, string, number, number][] = [
    [0.3, 0.3, 0.11, 'Nockenwelle', 0.3, 0.17],
    [0.74, 0.34, 0.08, 'Hochdruckpumpe', 0.74, 0.23],
    [0.52, 0.78, 0.095, 'Kurbelwelle', 0.52, 0.91],
    [0.2, 0.56, 0.055, 'Spannrolle', 0.17, 0.665],
    [0.78, 0.6, 0.065, 'Wasserpumpe', 0.77, 0.71],
  ];
  c.strokeStyle = '#17191d';
  c.lineWidth = w * 0.028;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(w * 0.19, h * 0.3);
  c.quadraticCurveTo(w * 0.21, h * 0.2, w * 0.32, h * 0.22);
  c.lineTo(w * 0.76, h * 0.28);
  c.quadraticCurveTo(w * 0.86, h * 0.34, w * 0.8, h * 0.42);
  c.lineTo(w * 0.72, h * 0.54);
  c.quadraticCurveTo(w * 0.86, h * 0.62, w * 0.76, h * 0.66);
  c.lineTo(w * 0.6, h * 0.8);
  c.quadraticCurveTo(w * 0.5, h * 0.88, w * 0.43, h * 0.78);
  c.lineTo(w * 0.27, h * 0.6);
  c.quadraticCurveTo(w * 0.2, h * 0.52, w * 0.25, h * 0.46);
  c.quadraticCurveTo(w * 0.26, h * 0.42, w * 0.19, h * 0.3);
  c.stroke();
  for (const [x, y, r, label, lx, ly] of wheels) {
    c.fillStyle = '#c3c8cf';
    c.beginPath();
    c.arc(w * x, h * y, w * r, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = w * 0.008;
    c.stroke();
    c.fillStyle = '#6b727c';
    c.beginPath();
    c.arc(w * x, h * y, w * r * 0.3, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#b4281f';
    c.font = `700 ${w * 0.043}px ${FONT}`;
    c.fillText(label, w * lx, h * ly);
  }
};

function rules(title: string, colour: string, lines: string[]): Draw {
  return (c, w, h) => {
    heading(c, w, h, title, colour);
    lines.forEach((line, i) => {
      const y = h * (0.23 + i * (0.7 / lines.length));
      c.fillStyle = colour;
      c.beginPath();
      c.arc(w * 0.13, y, w * 0.055, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.font = `800 ${w * 0.06}px ${FONT}`;
      c.fillText(String(i + 1), w * 0.13, y);
      c.fillStyle = '#22252b';
      c.textAlign = 'left';
      c.font = `600 ${w * 0.052}px ${FONT}`;
      const parts = line.split('|');
      parts.forEach((p, k) => c.fillText(p, w * 0.22, y + (k - (parts.length - 1) / 2) * w * 0.064));
    });
  };
}

const calendar: Draw = (c, w, h) => {
  c.fillStyle = '#fbfaf7';
  c.fillRect(0, 0, w, h);
  const sky = c.createLinearGradient(0, 0, 0, h * 0.5);
  sky.addColorStop(0, '#233a66');
  sky.addColorStop(1, '#e79a63');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h * 0.5);
  const ridge = (points: number[], colour: string): void => {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, h * 0.5);
    points.forEach((p, i) => c.lineTo((i / (points.length - 1)) * w, h * p));
    c.lineTo(w, h * 0.5);
    c.fill();
  };
  ridge([0.36, 0.2, 0.31, 0.14, 0.3, 0.24, 0.35], '#5b6f93');
  ridge([0.44, 0.34, 0.42, 0.33, 0.4, 0.3, 0.45], '#27374f');
  c.fillStyle = '#a8241c';
  c.fillRect(0, h * 0.5, w, h * 0.09);
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 ${w * 0.08}px ${FONT}`;
  c.fillText('DEZEMBER 2026', w / 2, h * 0.547);
  c.fillStyle = '#23262c';
  c.font = `700 ${w * 0.05}px ${FONT}`;
  ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].forEach((d, i) => c.fillText(d, w * (0.1 + i * 0.133), h * 0.63));
  c.font = `500 ${w * 0.055}px ${FONT}`;
  // 1 December 2026 is a Tuesday
  for (let day = 1; day <= 31; day++) {
    const slot = day;
    const x = w * (0.1 + (slot % 7) * 0.133);
    const y = h * (0.69 + Math.floor(slot / 7) * 0.062);
    c.fillStyle = slot % 7 === 6 ? '#a8241c' : '#23262c';
    c.fillText(String(day), x, y);
  }
};

const banner: Draw = (c, w, h) => {
  c.fillStyle = '#16243d';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#e2ac17';
  c.fillRect(0, h * 0.82, w, h * 0.06);
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillStyle = '#f4f6fa';
  c.font = `900 ${h * 0.42}px ${FONT}`;
  c.fillText('SCHRAUBERHALLE', w / 2, h * 0.36);
  c.fillStyle = '#9fb4d8';
  c.font = `600 ${h * 0.17}px ${FONT}`;
  c.fillText('Selbst machen. Richtig machen.', w / 2, h * 0.66);
};

function roundSign(ring: string, fill: string, icon: Draw, label: string): Draw {
  return (c, w, h) => {
    c.fillStyle = '#f4f4f2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = fill;
    c.beginPath();
    c.arc(w / 2, w / 2, w * 0.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = ring;
    c.lineWidth = w * 0.08;
    c.stroke();
    icon(c, w, w);
    c.fillStyle = '#1d2026';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${w * 0.11}px ${FONT}`;
    c.fillText(label, w / 2, h * 0.9);
  };
}

const noSmoking: Draw = (c, w) => {
  c.fillStyle = '#16181c';
  c.fillRect(w * 0.26, w * 0.5, w * 0.36, w * 0.08);
  c.fillRect(w * 0.65, w * 0.5, w * 0.08, w * 0.08);
  c.strokeStyle = '#16181c';
  c.lineWidth = w * 0.025;
  c.beginPath();
  c.moveTo(w * 0.67, w * 0.46);
  c.bezierCurveTo(w * 0.78, w * 0.38, w * 0.58, w * 0.34, w * 0.66, w * 0.26);
  c.stroke();
  c.strokeStyle = '#c2231b';
  c.lineWidth = w * 0.075;
  c.beginPath();
  c.moveTo(w * 0.22, w * 0.22);
  c.lineTo(w * 0.78, w * 0.78);
  c.stroke();
};

const goggles: Draw = (c, w) => {
  c.strokeStyle = '#fff';
  c.lineWidth = w * 0.05;
  for (const x of [0.36, 0.64]) {
    c.beginPath();
    c.arc(w * x, w * 0.5, w * 0.12, 0, Math.PI * 2);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(w * 0.47, w * 0.47);
  c.lineTo(w * 0.53, w * 0.47);
  c.moveTo(w * 0.24, w * 0.48);
  c.lineTo(w * 0.16, w * 0.42);
  c.moveTo(w * 0.76, w * 0.48);
  c.lineTo(w * 0.84, w * 0.42);
  c.stroke();
};

export function posters(): Record<
  'timing' | 'safety' | 'belt' | 'calendar' | 'banner' | 'noSmoking' | 'goggles' | 'firstAid' | 'extinguisher',
  THREE.Mesh
> {
  return {
    timing: sign(0.7, 0.95, timingDrive),
    safety: sign(
      0.65,
      0.9,
      rules('SICHERHEIT ZUERST', '#b4281f', [
        'Tragarme an den|Aufnahmepunkten',
        'Motor aus und kalt',
        'Sicherung der Hebe-|bühne prüfen',
        'Hände und Augen|schützen',
      ]),
    ),
    belt: sign(
      0.65,
      0.9,
      rules('RIEMEN SAUBER HALTEN', '#1f6b3a', [
        'Nie knicken oder|verdrehen',
        'Kein Öl, kein|Kühlmittel',
        'Laufrichtung|beachten',
        'Dehnschrauben|immer ersetzen',
      ]),
    ),
    calendar: sign(0.5, 0.7, calendar),
    banner: sign(2.6, 0.55, banner, 400),
    noSmoking: sign(0.24, 0.3, roundSign('#c2231b', '#fff', noSmoking, 'Rauchverbot'), 900),
    goggles: sign(0.24, 0.3, roundSign('#fff', '#1457a8', goggles, 'Augenschutz'), 900),
    firstAid: sign(0.34, 0.34, (c, w, h) => {
      c.fillStyle = '#128a4a';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.fillRect(w * 0.41, h * 0.14, w * 0.18, h * 0.54);
      c.fillRect(w * 0.23, h * 0.32, w * 0.54, h * 0.18);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${w * 0.11}px ${FONT}`;
      c.fillText('ERSTE HILFE', w / 2, h * 0.84);
    }),
    extinguisher: sign(0.2, 0.2, (c, w, h) => {
      c.fillStyle = '#b8231c';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff';
      c.fillRect(w * 0.36, h * 0.3, w * 0.28, h * 0.56);
      c.fillRect(w * 0.44, h * 0.16, w * 0.12, h * 0.14);
      c.strokeStyle = '#fff';
      c.lineWidth = w * 0.05;
      c.beginPath();
      c.moveTo(w * 0.52, h * 0.18);
      c.quadraticCurveTo(w * 0.82, h * 0.18, w * 0.76, h * 0.55);
      c.stroke();
    }),
  };
}
