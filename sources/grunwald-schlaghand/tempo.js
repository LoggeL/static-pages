function initTempo() {
  const seconds = value => value.toFixed(2).replace('.', ',') + ' s'
  const blocks = [
    ['third', 'Erstes Drittel', EVENTS.slice(0, 4)],
    ['early', 'Früher Block', EVENTS.slice(0, 5)],
    ['late', 'Schlussblock', EVENTS.slice(-9)]
  ].map(([key, label, events]) => {
    const gaps = events.slice(1).map((next, i) => ({
      first: events[i],
      next,
      duration: PTS[next.jab] - PTS[events[i].jab]
    }))
    const sorted = gaps.map(gap => gap.duration).sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
    return {key, label, gaps, median}
  })

  // Gleicher Maßstab und gemeinsame Nulllinie für alle drei Reihen.
  const maximum = Math.max(...blocks.flatMap(block => block.gaps.map(gap => gap.duration)))
  const rows = blocks.map(({key, label, gaps, median}) => {
    const row = document.createElement('div')
    row.className = 'tempoRow'
    row.dataset.block = key
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', `${label}, ${gaps.length + 1} Folgen, Median ${seconds(median)}`)
    row.innerHTML = `
      <span class="tempoLabel"><b>${label}</b><small>${gaps.length + 1} Folgen</small></span>
      <div class="tempoBars"></div>
      <strong class="tempoMedian">${seconds(median)}</strong>`
    const bars = row.querySelector('.tempoBars')
    for (const {first, next, duration} of gaps) {
      const bar = document.createElement('button')
      bar.type = 'button'
      bar.className = 'tempoBar'
      bar.dataset.duration = seconds(duration)
      bar.title = `Folgen ${first.id} und ${next.id} · ${seconds(duration)}`
      bar.setAttribute('aria-label',
        `${seconds(duration)} zwischen den Geraden bei ${timeAt(first.jab)} und ${timeAt(next.jab)}. Folge ${first.id} öffnen.`)
      const fill = document.createElement('span')
      fill.style.height = `${100 * duration / maximum}%`
      bar.append(fill)
      bar.addEventListener('click', () => goEvent(first.id, first.jab))
      bars.append(bar)
    }
    return row
  })
  $('chart').replaceChildren(...rows)
}
