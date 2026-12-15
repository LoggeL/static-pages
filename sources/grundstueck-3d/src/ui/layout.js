// Freie Fläche der Zeichnung zwischen den Bedienelementen – die Ansichten passen ihren Ausschnitt hinein.
export function fitPad() {
  const stage = document.getElementById('stage').getBoundingClientRect();
  const top = document.querySelector('.hud-top').getBoundingClientRect();
  const bar = document.querySelector('.toolbar').getBoundingClientRect();
  const ctl = document.querySelector('.viewctl').getBoundingClientRect(); // Breite 0, wenn ausgeblendet
  const padTop = top.height ? Math.round(top.bottom - stage.top) + 8 : 16;
  return {
    top: padTop,
    right: ctl.width ? Math.round(ctl.width) + 16 : 12, // Streifen der Kameraknöpfe
    bottom: bar.height ? Math.round(stage.bottom - bar.top) + 8 : 16,
    left: 12,
  };
}
