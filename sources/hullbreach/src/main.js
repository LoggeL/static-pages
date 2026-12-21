import { Game } from './game.js';

const root = document.getElementById('app');
const probe = document.createElement('canvas').getContext('webgl2');
if (!probe) root.innerHTML = '<p style="padding:3rem;font:1.1rem sans-serif">Dieses Spiel braucht WebGL 2. Bitte öffne es in einem aktuellen Browser mit aktivierter Hardwarebeschleunigung.</p>';
else { const game = new Game(root); window.game = game; game.boot().then(() => { window.READY = true; }); }
