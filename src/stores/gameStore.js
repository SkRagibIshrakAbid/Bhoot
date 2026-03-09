import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { ENCOUNTERS, GHOST_LORE, PSYCH_ENDINGS } from '../data/gameData.js'

const STORAGE_KEY = 'bhuturey_rasta_history'

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { runs: [] }
  } catch {
    return { runs: [] }
  }
}

function saveHistory(history) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
  } catch {}
}

export const useGameStore = defineStore('game', () => {
  // ── Screen state ─────────────────────────────────────────────────
  const screen = ref('title') // title | intro | playing | codex | end

  // ── Resources ────────────────────────────────────────────────────
  const fuel = ref(100)
  const courage = ref(100)
  const insanity = ref(0)

  // ── Encounter state ───────────────────────────────────────────────
  const currentNodeId = ref('root')
  const encounterStep = ref('narrative') // narrative | choices | result | guess
  const narrativeIndex = ref(0)       // typewriter sentence index
  const choiceResult = ref(null)       // { success, delta } after choice

  // ── Stats ─────────────────────────────────────────────────────────
  const encounterCount = ref(0)
  const correctGuesses = ref(0)
  const wrongGuesses = ref(0)
  const ghostGuess = ref(null)        // current round guess
  const guessRevealed = ref(false)

  // ── Codex ─────────────────────────────────────────────────────────
  const codex = ref({})               // ghost_type -> { count, firstSeen }
  const currentRunPath = ref([])      // ordered array of node IDs this run

  // ── History (cross-session) ────────────────────────────────────────
  const history = ref(loadHistory())

  // ── Computed ──────────────────────────────────────────────────────
  const currentEncounter = computed(() => ENCOUNTERS[currentNodeId.value])
  const isVictory = computed(() => currentEncounter.value?.victory === true)
  const isGameOver = computed(() => currentEncounter.value?.game_over === true)
  const isEndNode = computed(() => isVictory.value || isGameOver.value)

  const psychEnding = computed(() => {
    const state = { courage: courage.value, insanity: insanity.value, correctGuesses: correctGuesses.value }
    // Scholar ending takes priority
    const scholar = PSYCH_ENDINGS.find(e => e.id === 'scholar')
    if (scholar.condition(state)) return scholar
    return PSYCH_ENDINGS.find(e => e.condition(state)) || PSYCH_ENDINGS[1]
  })

  const fuelPercent = computed(() => Math.max(0, Math.min(100, fuel.value)))
  const couragePercent = computed(() => Math.max(0, Math.min(100, courage.value)))
  const insanityPercent = computed(() => Math.max(0, Math.min(100, insanity.value)))

  // All nodes visited across ALL runs (combined)
  const allTimeVisited = computed(() => {
    const all = new Set()
    history.value.runs.forEach(run => run.path.forEach(n => all.add(n)))
    currentRunPath.value.forEach(n => all.add(n))
    return all
  })

  // Nodes visited only in THIS run
  const thisRunVisited = computed(() => new Set(currentRunPath.value))

  // Whether the player has seen this ghost type before in codex
  function hasSeenGhostType(ghostType) {
    return !!codex.value[ghostType]
  }

  // ── Actions ───────────────────────────────────────────────────────
  function startGame() {
    fuel.value = 100
    courage.value = 100
    insanity.value = 0
    currentNodeId.value = 'root'
    encounterStep.value = 'narrative'
    narrativeIndex.value = 0
    encounterCount.value = 0
    correctGuesses.value = 0
    wrongGuesses.value = 0
    ghostGuess.value = null
    guessRevealed.value = false
    choiceResult.value = null
    currentRunPath.value = ['root']
    screen.value = 'playing'
  }

  function advanceNarrative() {
    const enc = currentEncounterResolved.value
    if (!enc) return
    if (narrativeIndex.value < enc.narrative.length - 1) {
      narrativeIndex.value++
    } else if (enc.victory || enc.game_over) {
      // End node — transition immediately to end screen
      _finishRun()
    } else {
      encounterStep.value = 'choices'
    }
  }

  function submitGuess(guess) {
    ghostGuess.value = guess
    guessRevealed.value = true
    const enc = currentEncounterResolved.value

    if (guess === enc.correct_ghost) {
      courage.value = Math.min(100, courage.value + 10)
      correctGuesses.value++
    } else {
      insanity.value = Math.min(100, insanity.value + 5)
      wrongGuesses.value++
    }

    // Add to codex using correct_ghost as the key
    const gt = enc.correct_ghost
    if (gt && gt !== '—') {
      if (!codex.value[gt]) {
        codex.value[gt] = { count: 0, firstSeen: enc.ghost_name, lore: GHOST_LORE[gt] }
      }
      codex.value[gt].count++
    }
  }

  function proceedFromGuess() {
    // Navigate to next node after the guess is resolved
    ghostGuess.value = null
    guessRevealed.value = false
    const next = choiceResult.value?.nextNode
    choiceResult.value = null

    // Check resource game overs first
    if (fuel.value <= 0) { _triggerResourceGameOver('fuel'); return }
    if (courage.value <= 0) { _triggerResourceGameOver('courage'); return }
    if (insanity.value >= 100) { _triggerResourceGameOver('insanity'); return }

    if (next) {
      currentNodeId.value = next
      currentRunPath.value.push(next)
      encounterStep.value = 'narrative'
      narrativeIndex.value = 0
    }
  }

  function makeChoice(choice) {
    const type = choice.type

    // Fuel cost per turn
    fuel.value = Math.max(0, fuel.value - 15)

    let delta = { courage: 0, insanity: 0, fuel: -15 }

    if (type === 'investigate') {
      courage.value = Math.max(0, courage.value - 18)
      delta.courage = -18
      // 50% chance
      if (Math.random() < 0.5) {
        courage.value = Math.min(100, courage.value + 20)
        delta.courage += 20
        delta.success = true
      } else {
        insanity.value = Math.min(100, insanity.value + 20)
        delta.insanity = 20
        delta.success = false
      }
    } else if (type === 'cautious') {
      courage.value = Math.max(0, courage.value - 12)
      delta.courage = -12
      delta.success = true
    } else if (type === 'benevolent') {
      courage.value = Math.max(0, courage.value - 8)
      insanity.value = Math.max(0, insanity.value - 15)
      delta.courage = -8
      delta.insanity = -15
      delta.success = true
    }

    choiceResult.value = { type, delta, nextNode: choice.next }
    encounterCount.value++
    encounterStep.value = 'result'
  }

  function proceedFromResult() {
    // After result, go to guess step if there are ghost options, else skip to next node
    const enc = currentEncounterResolved.value
    if (enc?.ghost_options?.length > 0) {
      encounterStep.value = 'guess'
    } else {
      // No guess needed — navigate directly
      proceedFromGuess()
    }
  }

  function _triggerResourceGameOver(reason) {
    // Override current node with a synthetic game over state
    currentNodeId.value = `_go_${reason}`
    encounterStep.value = 'narrative'
    _finishRun()
  }

  function _finishRun() {
    // Record run in history
    const run = {
      path: [...currentRunPath.value],
      victory: isVictory.value,
      stats: { fuel: fuel.value, courage: courage.value, insanity: insanity.value, correctGuesses: correctGuesses.value },
      timestamp: Date.now(),
    }
    history.value.runs.push(run)
    saveHistory(history.value)
    screen.value = 'end'
  }

  function openCodex() {
    screen.value = 'codex'
  }

  function closeCodex() {
    screen.value = 'playing'
  }

  function goToTitle() {
    screen.value = 'title'
  }

  // Synthetic game-over encounter data for resource death
  const RESOURCE_GAMEOVERS = {
    _go_fuel: {
      ghost_name: 'জ্বালানি শেষ',
      narrative: ['রাতের মাঝে জ্বালানি ফুরিয়ে গেল।', 'মৃত রাস্তায় গাড়ি থেমে গেল। অন্ধকার চারদিকে।', 'সকালে কেউ গাড়িটা খালি পেল।'],
      game_over: true,
      game_over_reason: 'জ্বালানি শেষ হয়ে গেছে। ভুতুড়ে রাস্তায় গাড়ি আটকে রইল।',
      ghost_options: [], choices: [], correct_ghost: '—',
    },
    _go_courage: {
      ghost_name: 'মন ভেঙে পড়েছে',
      narrative: ['আর পারছ না।', 'সাহস শেষ। গাড়ির দরজা খুলে বাইরে বেরিয়ে গেলে।', 'রাতের অন্ধকারে হারিয়ে গেলে।'],
      game_over: true,
      game_over_reason: 'সাহস শেষ হয়ে গেছে। আতঙ্কে গাড়ি ছেড়ে পালাতে গিয়ে হারিয়ে গেছ।',
      ghost_options: [], choices: [], correct_ghost: '—',
    },
    _go_insanity: {
      ghost_name: 'মন হারিয়ে গেছে',
      narrative: ['রাতের রাস্তার ছায়াগুলো এখন তোমার মাথার ভেতরে।', 'বাস্তব আর অবাস্তবের পার্থক্য নেই।', 'গাড়ি একটা মাঠে পড়ে থাকল। তুমি না।'],
      game_over: true,
      game_over_reason: 'অস্থিরতা চরম হয়ে গেছে। বাস্তব-জ্ঞান হারিয়ে ফেলেছ।',
      ghost_options: [], choices: [], correct_ghost: '—',
    },
  }

  // Override getter for synthetic nodes
  const currentEncounterResolved = computed(() => {
    const id = currentNodeId.value
    if (id.startsWith('_go_')) return RESOURCE_GAMEOVERS[id]
    return ENCOUNTERS[id]
  })

  return {
    screen, fuel, courage, insanity,
    currentNodeId, encounterStep, narrativeIndex,
    choiceResult, encounterCount, correctGuesses, wrongGuesses,
    ghostGuess, guessRevealed, codex, currentRunPath,
    history, isVictory, isGameOver, isEndNode,
    psychEnding, fuelPercent, couragePercent, insanityPercent,
    allTimeVisited, thisRunVisited,
    currentEncounter: currentEncounterResolved,
    hasSeenGhostType,
    startGame, advanceNarrative,
    submitGuess, proceedFromGuess,
    makeChoice, proceedFromResult,
    openCodex, closeCodex, goToTitle,
  }
})
