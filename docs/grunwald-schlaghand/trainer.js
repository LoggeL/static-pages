function initTrainer() {
  // Mittelpunkte und Radien im jeweiligen Ausschnitt aus stills.py.
  // Die feste Bildzeile 910 liegt im Knieausschnitt bei 910 - 419 = 491.
  const marks = {
    547: [77, 343, 64, 'Der linke Arm ist seitlich aufgeklappt. Der Handschuh reicht über den Bildrand.'],
    651: [154, 302, 65, 'Der linke Ellenbogen ist unter der Faust. Der Handschuh liegt vor dem Oberarm.'],
    750:  [419, 424, 78, 'Die freie Hand liegt vor der Brust.'],
    1381: [456, 335, 79, 'Die freie Hand steht näher am Kinn.'],
    327:  [106, 304, 82, 'Der Schlagarm reicht über den linken Bildrand hinaus.'],
    1077: [94, 284, 87, 'Der Schlagarm öffnet sich weit zur Seite.'],
    413:  [331, 307, 65, 'Die Schulter dreht vor, der Arm liegt unter dem Kinn.'],
    1267: [310, 287, 65, 'Die Schulter dreht vor, der Oberarm bleibt neben dem Kopf.'],
    468:  [119, 491, 44, 'Position des Beins links im Bild bei der Geraden.'],
    1188: [118, 491, 44, 'Position des Beins links im Bild bei der Geraden.'],
    483:  [211, 491, 44, 'Beim linken Haken ist das Bein zur Bildmitte gewandert.'],
    1203: [213, 491, 44, 'Auch hier verschiebt sich das Bein zur Bildmitte.'],
    819:  [406, 405, 66, 'Die freie Hand steht unter dem Kinn.'],
    885:  [381, 550, 68, 'Die freie Hand bleibt auf Höhe des Jackenbunds.']
  }
  const step = $('changeStep')
  const jump = $('focusGo')
  const tabs = LENSES.map((lens, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = lens.name
    button.setAttribute('aria-controls', 'focusTitle picL picR')
    button.addEventListener('click', () => activate(index))
    $('lenses').append(button)
    return button
  })

  const sides = ['picL', 'picR'].map((id, side) => {
    const button = $(id)
    const img = $('pic' + (side + 1))
    const meta = $('picT' + (side + 1))
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('focusable', 'false')
    img.after(svg)
    const color = side === 0 ? '#ffbf59' : '#68e0ff'
    return (lens, frame) => {
      const [x, y, radius, alt] = marks[frame]
      const [width, height] = lens.alt ? [484, 605] : [576, 720]
      img.width = width
      img.height = height
      img.alt = alt
      img.src = asset('f' + frame + '.jpg')
      meta.textContent = timeAt(frame)
      button.onclick = () => goEvent(lens.ids[side], frame)

      svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
      let shapes = ''
      if (lens.alt) {
        const start = marks[lens.alt[side]][0]
        shapes += `<path d="M${start} ${y - 85}v170" stroke-dasharray="14 12" vector-effect="non-scaling-stroke"/>`
      }
      shapes += `<circle cx="${x}" cy="${y}" r="${radius}" vector-effect="non-scaling-stroke"/>`
      svg.innerHTML = `<g fill="none" stroke="#08111f" stroke-width="4">${shapes}</g>
                       <g fill="none" stroke="${color}" stroke-width="2">${shapes}</g>`
    }
  })

  function showPictures(lens, before) {
    const frames = before ? lens.alt : lens.pics
    sides.forEach((show, side) => show(lens, frames[side]))
    step.hidden = !lens.alt
    let phase = ''
    if (lens.alt) {
      phase = before ? 'Gerade. ' : 'Linker Haken. '
      step.innerHTML = before ? 'Nachher' + icon('right') : icon('left') + 'Vorher'
      step.onclick = () => showPictures(lens, !before)
    }
    $('picCaption').textContent = phase + lens.caption
  }

  function activate(index) {
    if (!Number.isInteger(index) || !LENSES[index]) index = 0
    const lens = LENSES[index]
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === index)))
    $('criterion').textContent = lens.cue
    $('focusTitle').textContent = lens.title
    $('focusObs').textContent = lens.read
    $('focusResult').textContent = lens.result
    jump.textContent = lens.link
    jump.insertAdjacentHTML('beforeend', icon(lens.pair ? 'arrow' : 'play'))
    jump.onclick = lens.pair
      ? () => goPair(lens.pair - 1, Boolean(lens.wide))
      : () => goEvent(lens.target, undefined, true)
    showPictures(lens, false)
    setLens(index)
  }

  return activate
}
