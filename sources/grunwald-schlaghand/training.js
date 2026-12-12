function initTraining() {
  const key = 'blaue-ecke:grunwald-schlaghand:drills:v2'
  const list = $('drillList')
  const readout = $('drillRead')
  const progress = $('progress')
  const reset = $('reset')
  readout.setAttribute('role', 'status')
  progress.max = DRILLS.length

  let saved = []
  try {
    const stored = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(stored)) saved = stored
  } catch {
    // Bei gesperrtem Speicher bleiben die Häkchen für diese Ansicht nutzbar.
  }

  const checks = DRILLS.map(([title, text, id], i) => {
    const row = document.createElement('article')
    row.className = 'drill'
    row.innerHTML = `<input type="checkbox" id="drill-${i}" autocomplete="off">
      <div><h3><label for="drill-${i}"></label></h3><p></p>
        <button type="button" class="jump">${icon('play')}Folge ${id}</button>
      </div>`
    row.querySelector('label').textContent = title
    row.querySelector('p').textContent = text
    const clip = row.querySelector('button')
    clip.setAttribute('aria-label', `Folge ${id} abspielen`)
    clip.addEventListener('click', () => goEvent(id, undefined, true))
    const check = row.querySelector('input')
    check.checked = saved[i] === true
    check.addEventListener('change', saveProgress)
    list.append(row)
    return check
  })

  function showProgress() {
    for (const check of checks) check.closest('.drill').classList.toggle('done', check.checked)
    progress.value = checks.filter(check => check.checked).length
    readout.textContent = `${progress.value} von ${checks.length} erledigt`
    reset.disabled = progress.value === 0
  }

  function saveProgress() {
    showProgress()
    try {
      if (progress.value) localStorage.setItem(key, JSON.stringify(checks.map(check => check.checked)))
      else localStorage.removeItem(key)
    } catch {
      toast('Der Browser konnte den Trainingsstand nicht speichern.')
    }
  }

  reset.addEventListener('click', () => {
    for (const check of checks) check.checked = false
    saveProgress()
    checks[0].focus({preventScroll: true})
  })
  showProgress()

  const descriptions = {
    341: 'Alex ist seitlich eingedreht. Die linke Faust liegt vor der Brust.',
    1077: 'Die linke Faust holt bis zum linken Bildrand aus. Der andere Handschuh steht am Kinn.',
    750: 'Der linke Arm reicht schräg nach oben. Unter der glatten dunklen Fläche des Handschuhs sieht man eine helle Kante.'
  }
  const image = $('quizImg')
  const question = $('qTitle')
  const choices = $('qChoices')
  const result = $('qResult')
  const actions = $('qNext')
  const video = $('qVideo')
  const next = $('nextQuiz')
  question.tabIndex = -1
  choices.setAttribute('role', 'group')
  choices.setAttribute('aria-labelledby', 'qTitle')
  choices.setAttribute('aria-describedby', 'quizImg')
  result.setAttribute('aria-atomic', 'true')

  let index = 0
  let score = 0
  const number = n => String(n).padStart(2, '0')

  function showQuestion() {
    const item = QUIZ[index]
    $('qIndex').textContent = `${number(index + 1)} / ${number(QUIZ.length)}`
    image.alt = descriptions[item.frame] || `Standbild aus Folge ${item.id}`
    image.src = asset(`f${item.frame}.jpg`)
    question.textContent = item.q
    result.replaceChildren()
    actions.hidden = true
    choices.replaceChildren()
    item.choices.forEach((text, i) => {
      const option = document.createElement('button')
      option.type = 'button'
      const caption = document.createElement('span')
      caption.textContent = text
      option.append(caption)
      option.addEventListener('click', () => answer(i))
      choices.append(option)
    })
  }

  function answer(selected) {
    if (!actions.hidden) return
    const item = QUIZ[index]
    const right = selected === item.correct
    if (right) score++
    Array.from(choices.children).forEach((option, i) => {
      // Fokus auf der gewählten Antwort lassen. Tab führt direkt zum Film.
      option.setAttribute('aria-disabled', 'true')
      option.tabIndex = selected === i ? 0 : -1
      if (i !== item.correct && i !== selected) return
      const correct = i === item.correct
      option.classList.add(correct ? 'correct' : 'wrong')
      option.insertAdjacentHTML('beforeend', icon(correct ? 'check' : 'close'))
      option.setAttribute('aria-label', `${item.choices[i]} (${correct ? 'richtig' : 'falsch'})`)
    })
    const last = index === QUIZ.length - 1
    const verdict = document.createElement('strong')
    verdict.textContent = right ? 'Richtig.' : 'Nicht ganz.'
    result.append(verdict, ' ' + item.result)
    if (last) result.append(` Du hast ${score} von ${QUIZ.length} Fragen richtig beantwortet.`)
    video.title = `Folge ${item.id} bei ${timeAt(item.frame)} öffnen`
    video.setAttribute('aria-label', `Im Film prüfen, ${video.title}`)
    next.textContent = last ? 'Nochmal' : 'Weiter'
    actions.hidden = false
  }

  video.addEventListener('click', () => {
    const {id, frame} = QUIZ[index]
    goEvent(id, frame)
  })
  next.addEventListener('click', () => {
    if (actions.hidden) return
    index = (index + 1) % QUIZ.length
    if (index === 0) score = 0
    showQuestion()
    question.focus({preventScroll: true})
    $('testCard').scrollIntoView({block: 'nearest'})
  })
  showQuestion()
}
