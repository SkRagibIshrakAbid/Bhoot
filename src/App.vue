<script setup>
import { ref, computed, watch } from 'vue'
import { useGameStore } from './stores/gameStore.js'
import { GHOST_LORE } from './data/gameData.js'
import PathGraph from './components/PathGraph.vue'

const store = useGameStore()

// ── Typewriter state ─────────────────────────────────────────────────
const displayed = ref('')
const isTyping = ref(false)
let typeTimer = null

function typeText(text) {
  displayed.value = ''
  isTyping.value = true
  let i = 0
  clearInterval(typeTimer)
  typeTimer = setInterval(() => {
    if (i < text.length) {
      displayed.value += text[i++]
    } else {
      clearInterval(typeTimer)
      isTyping.value = false
    }
  }, 26)
}

watch(
  () => [store.encounterStep, store.narrativeIndex, store.currentNodeId, store.screen],
  () => {
    if (store.screen !== 'playing') return
    const enc = store.currentEncounter
    if (!enc) return
    if (store.encounterStep === 'narrative') {
      typeText(enc.narrative?.[store.narrativeIndex] || '')
    } else if (store.encounterStep === 'result') {
      typeText(resultNarrative(store.choiceResult))
    }
  }
)

function resultNarrative(r) {
  if (!r) return ''
  if (r.type === 'investigate') return r.delta.success ? 'তুমি সঠিক পদক্ষেপ নিলে। সাহস বাড়ল।' : 'ভুল হয়ে গেল। অস্থিরতা বেড়ে গেছে।'
  if (r.type === 'benevolent') return 'দয়া দেখালে। মন একটু হালকা হলো।'
  return 'সাবধানে এগিয়ে গেলে।'
}

function handleNarrativeClick() {
  if (isTyping.value) {
    clearInterval(typeTimer)
    const enc = store.currentEncounter
    if (store.encounterStep === 'narrative') displayed.value = enc?.narrative?.[store.narrativeIndex] || ''
    isTyping.value = false
    return
  }
  if (store.encounterStep === 'narrative') store.advanceNarrative()
}

// ── Ghost guess ───────────────────────────────────────────────────────
const confirmedGuess = ref(null)
function doGuess(opt) {
  confirmedGuess.value = opt
  store.submitGuess(opt)
}
watch(() => store.encounterStep, () => { confirmedGuess.value = null })

// ── Flicker on scene change ───────────────────────────────────────────
const flickering = ref(false)
watch(() => store.currentNodeId, () => {
  flickering.value = true
  setTimeout(() => (flickering.value = false), 700)
})

// ── Bar colors ────────────────────────────────────────────────────────
function courageColor(v) { return v > 60 ? '#4ade80' : v > 30 ? '#facc15' : '#ef4444' }
function insanityColor(v) { return v < 40 ? '#4ade80' : v < 70 ? '#facc15' : '#ef4444' }

// ── Codex ─────────────────────────────────────────────────────────────
const codexEntries = computed(() => Object.entries(store.codex).map(([type, data]) => ({ type, ...data, loreData: GHOST_LORE[type] })))
const selectedCodexEntry = ref(null)

// ── History runs ──────────────────────────────────────────────────────
const recentRuns = computed(() => [...store.history.runs].reverse().slice(0, 5))
const endTitle = computed(() => store.isVictory ? 'ভোর হয়েছে' : 'রাস্তা শেষ হয়নি')
</script>

<template>
  <div :class="['game-root', { flicker: flickering }]">

    <!-- ══════════════ TITLE SCREEN ══════════════ -->
    <div v-if="store.screen === 'title'" class="screen screen-title">
      <div class="title-rain"></div>
      <div class="title-content">
        <div class="title-eyeline">১৯৭৪ · ঢাকা–নারায়ণগঞ্জ মহাসড়ক</div>
        <h1 class="game-title">ভুতুড়ে রাস্তা</h1>
        <p class="game-subtitle">রাত বারোটার পর কেউ একা ড্রাইভ করে না</p>
        <div class="title-car">🚗</div>
        <div class="title-road"></div>
        <div class="title-rules">
          <div class="rule-grid">
            <div class="rule-card"><span class="rule-icon">⛽</span><span class="rule-name">জ্বালানি</span><span class="rule-desc">প্রতি মোড়ে −১৫</span></div>
            <div class="rule-card"><span class="rule-icon">💪</span><span class="rule-name">সাহস</span><span class="rule-desc">পছন্দ অনুযায়ী কমে-বাড়ে</span></div>
            <div class="rule-card"><span class="rule-icon">🌀</span><span class="rule-name">অস্থিরতা</span><span class="rule-desc">ভুল সিদ্ধান্তে বাড়ে</span></div>
          </div>
        </div>
        <div class="title-hint">
          প্রতিটা মোড়ে লোককথার সংকেত দেওয়া হবে —<br/>
          সঠিক আত্মা চিনলে পুরস্কার, ভুললে বিপদ।
        </div>
        <button class="btn-primary btn-start" @click="store.startGame()">গাড়ি স্টার্ট দাও</button>
        <div v-if="store.history.runs.length > 0" class="prev-runs-note">
          আগের {{ store.history.runs.length }}টি রানের স্মৃতি মনে আছে
        </div>
      </div>
    </div>

    <!-- ══════════════ PLAYING SCREEN ══════════════ -->
    <div v-else-if="store.screen === 'playing'" class="screen screen-play">

      <!-- HUD -->
      <div class="hud">
        <div class="hud-left">
          <div class="phase-label">{{ store.currentEncounter?.phase_label }}</div>
        </div>
        <div class="hud-bars">
          <div class="bar-group">
            <span class="bar-label">⛽</span>
            <div class="bar-track"><div class="bar-fill fuel" :style="{ width: store.fuelPercent + '%' }"></div></div>
            <span class="bar-val">{{ Math.round(store.fuel) }}</span>
          </div>
          <div class="bar-group">
            <span class="bar-label">💪</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: store.couragePercent + '%', background: courageColor(store.courage) }"></div></div>
            <span class="bar-val">{{ Math.round(store.courage) }}</span>
          </div>
          <div class="bar-group">
            <span class="bar-label">🌀</span>
            <div class="bar-track"><div class="bar-fill" :style="{ width: store.insanityPercent + '%', background: insanityColor(store.insanity) }"></div></div>
            <span class="bar-val">{{ Math.round(store.insanity) }}</span>
          </div>
        </div>
        <button class="btn-codex" @click="store.openCodex()">📖 কোডেক্স</button>
      </div>

      <!-- Encounter -->
      <div class="encounter-area" v-if="store.currentEncounter">
        <div class="ghost-header">
          <span class="ghost-era">{{ store.currentEncounter.ghost_era }}</span>
          <span class="ghost-name">{{ store.currentEncounter.ghost_name }}</span>
          <!-- Ghost type badge is only revealed AFTER the player's guess -->
          <span
            v-if="store.guessRevealed && store.currentEncounter.correct_ghost !== '—'"
            class="ghost-type-badge"
            :style="{ background: (GHOST_LORE[store.currentEncounter.correct_ghost]?.color || '#888') + '22', borderColor: GHOST_LORE[store.currentEncounter.correct_ghost]?.color || '#888' }">
            {{ GHOST_LORE[store.currentEncounter.correct_ghost]?.emoji }} {{ store.currentEncounter.correct_ghost }}
          </span>
        </div>
        <div class="situation-bar">🔍 {{ store.currentEncounter.situation }}</div>

        <!-- NARRATIVE -->
        <div v-if="store.encounterStep === 'narrative'" class="narrative-panel" @click="handleNarrativeClick">
          <div class="narrative-scroll-idx">{{ store.narrativeIndex + 1 }} / {{ store.currentEncounter.narrative.length }}</div>
          <p class="narrative-text">{{ displayed }}<span v-if="isTyping" class="cursor">▌</span></p>
          <div v-if="!isTyping" class="narrative-continue">
            {{ store.narrativeIndex < store.currentEncounter.narrative.length - 1
               ? '[ ক্লিক করো — পড়তে থাকো ]'
               : (store.currentEncounter.victory || store.currentEncounter.game_over)
                 ? '[ ক্লিক করো — পরিণতি দেখো ]'
                 : '[ ক্লিক করো — সিদ্ধান্ত নাও ]' }}
          </div>
        </div>

        <!-- CHOICES -->
        <div v-else-if="store.encounterStep === 'choices'" class="choices-panel">
          <!-- Safety: if no choices exist (end node reached here), show finish button -->
          <div v-if="!store.currentEncounter.choices?.length" class="end-node-fallback">
            <p class="situation-prompt">{{ store.currentEncounter.situation }}</p>
            <button class="btn-primary" @click="store.advanceNarrative()">পরিণতি দেখো →</button>
          </div>
          <template v-else>
          <p class="situation-prompt">{{ store.currentEncounter.situation }}</p>
          <div class="choice-list">
            <button v-for="(ch, i) in store.currentEncounter.choices" :key="i"
              class="choice-btn"
              :class="['choice-' + ch.type, { 'choice-rare': ch.rare }]"
              @click="store.makeChoice(ch)"
            >
              <span class="choice-type-badge">
                {{ ch.type === 'investigate' ? '🔍 অনুসন্ধান' : ch.type === 'benevolent' ? '🙏 দয়া' : '👣 সতর্ক' }}
                <span v-if="ch.rare" class="rare-badge">বিরল</span>
              </span>
              <span class="choice-text">{{ ch.text }}</span>
              <span class="choice-cost">{{ ch.type === 'investigate' ? 'সাহস −১৮ (৫০% সাফল্য)' : ch.type === 'benevolent' ? 'সাহস −৮ · অস্থিরতা −১৫' : 'সাহস −১২' }}</span>
            </button>
          </div>
          </template>
        </div>

        <!-- RESULT -->
        <div v-else-if="store.encounterStep === 'result'" class="result-panel">
          <p class="result-text">{{ displayed }}<span v-if="isTyping" class="cursor">▌</span></p>
          <div v-if="!isTyping" class="result-delta">
            <span v-if="store.choiceResult?.delta?.courage !== 0" :class="store.choiceResult?.delta?.courage > 0 ? 'pos' : 'neg'">
              💪 {{ store.choiceResult?.delta?.courage > 0 ? '+' : '' }}{{ store.choiceResult?.delta?.courage }}
            </span>
            <span v-if="store.choiceResult?.delta?.insanity" :class="store.choiceResult?.delta?.insanity > 0 ? 'neg' : 'pos'">
              🌀 {{ store.choiceResult?.delta?.insanity > 0 ? '+' : '' }}{{ store.choiceResult?.delta?.insanity }}
            </span>
          </div>
          <button v-if="!isTyping" class="btn-primary" @click="store.proceedFromResult()">
            {{ store.currentEncounter?.ghost_options?.length ? 'এখন ভাবো — কী দেখলে? →' : 'এগিয়ে যাও →' }}
          </button>
        </div>

        <!-- GHOST GUESS (post-encounter reflection) -->
        <div v-else-if="store.encounterStep === 'guess'" class="guess-panel">
          <div class="guess-title">🔮 এই মোড়ে কার মুখোমুখি হলে?</div>
          <p class="guess-hint">সব কিছু মাথায় রেখে এখন অনুমান করো — সঠিক হলে সাহস +১০, ভুল হলে অস্থিরতা +৫</p>
          <div class="guess-grid">
            <button
              v-for="opt in store.currentEncounter.ghost_options" :key="opt"
              class="guess-btn"
              :class="{
                'guess-correct':  store.guessRevealed && opt === store.currentEncounter.correct_ghost,
                'guess-wrong':    store.guessRevealed && opt === confirmedGuess && opt !== store.currentEncounter.correct_ghost,
                'guess-disabled': store.guessRevealed && opt !== confirmedGuess && opt !== store.currentEncounter.correct_ghost,
              }"
              :disabled="store.guessRevealed"
              @click="doGuess(opt)"
            >
              <span class="guess-opt-emoji">{{ GHOST_LORE[opt]?.emoji || '👻' }}</span>{{ opt }}
            </button>
          </div>
          <div v-if="store.guessRevealed" class="guess-result">
            <div v-if="confirmedGuess === store.currentEncounter.correct_ghost" class="guess-res-correct">
              ✅ সঠিক! সাহস +১০ — তুমি এই আত্মাকে চিনেছ
            </div>
            <div v-else class="guess-res-wrong">
              ❌ ভুল। এটি ছিল <strong>{{ store.currentEncounter.correct_ghost }}</strong> — অস্থিরতা +৫
            </div>
            <div class="lore-reveal">
              <strong>{{ GHOST_LORE[store.currentEncounter.correct_ghost]?.emoji }} {{ store.currentEncounter.correct_ghost }}:</strong>
              {{ GHOST_LORE[store.currentEncounter.correct_ghost]?.lore?.slice(0, 180) }}…
              <div v-if="store.hasSeenGhostType(store.currentEncounter.correct_ghost)" class="familiar-badge">
                📖 কোডেক্সে নতুন এন্ট্রি যোগ হয়েছে
              </div>
            </div>
            <button class="btn-primary" @click="store.proceedFromGuess()">পথ চলো →</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ══════════════ CODEX OVERLAY ══════════════ -->
    <div v-else-if="store.screen === 'codex'" class="screen screen-codex">
      <div class="codex-header">
        <h2>📖 হারানো আত্মার কোডেক্স</h2>
        <button class="btn-back" @click="store.closeCodex()">← ফিরে যাও</button>
      </div>
      <div v-if="codexEntries.length === 0" class="codex-empty">এখনও কোনো আত্মার সাথে দেখা হয়নি।</div>
      <div v-else class="codex-grid">
        <div v-for="entry in codexEntries" :key="entry.type"
          class="codex-card" :style="{ borderColor: entry.loreData?.color }"
          @click="selectedCodexEntry = entry">
          <div class="codex-card-emoji">{{ entry.loreData?.emoji }}</div>
          <div class="codex-card-name">{{ entry.type }}</div>
          <div class="codex-card-cat">{{ entry.loreData?.category }}</div>
          <div class="codex-card-count">{{ entry.count }}× দেখা</div>
        </div>
      </div>
      <div v-if="selectedCodexEntry" class="codex-modal-bg" @click.self="selectedCodexEntry = null">
        <div class="codex-modal">
          <button class="modal-close" @click="selectedCodexEntry = null">✕</button>
          <div class="modal-emoji">{{ selectedCodexEntry.loreData?.emoji }}</div>
          <h3 class="modal-name">{{ selectedCodexEntry.type }}</h3>
          <div class="modal-cat">{{ selectedCodexEntry.loreData?.category }}</div>
          <p class="modal-lore">{{ selectedCodexEntry.loreData?.lore }}</p>
          <div class="modal-identifiers">
            <div class="modal-sec-title">চেনার উপায়</div>
            <ul><li v-for="id in selectedCodexEntry.loreData?.identifiers" :key="id">{{ id }}</li></ul>
          </div>
          <div class="modal-avoid">
            <div class="modal-sec-title">বাঁচার উপায়</div>
            <ul><li v-for="av in selectedCodexEntry.loreData?.avoid" :key="av">{{ av }}</li></ul>
          </div>
          <div class="modal-era">📅 {{ selectedCodexEntry.loreData?.era_note }}</div>
        </div>
      </div>
    </div>

    <!-- ══════════════ END SCREEN ══════════════ -->
    <div v-else-if="store.screen === 'end'" class="screen screen-end">
      <div class="end-content">
        <div :class="['end-title', store.isVictory ? 'end-victory' : 'end-death']">{{ endTitle }}</div>
        <div class="end-message">
          <div v-if="store.isVictory" class="victory-text">{{ store.currentEncounter?.victory_text }}</div>
          <div v-else class="gameover-text">
            {{ store.currentEncounter?.game_over_reason }}
            <div v-if="store.currentEncounter?.lesson" class="gameover-lesson">
              💡 <strong>লোককথার শিক্ষা:</strong> {{ store.currentEncounter.lesson }}
            </div>
          </div>
        </div>
        <div class="psych-ending" :style="{ borderColor: store.psychEnding.color }">
          <div class="psych-label" :style="{ color: store.psychEnding.color }">{{ store.psychEnding.label }}</div>
          <div class="psych-en">{{ store.psychEnding.labelEn }}</div>
          <p class="psych-desc">{{ store.psychEnding.description }}</p>
        </div>
        <div class="end-stats">
          <div class="stat">⛽ জ্বালানি: <b>{{ Math.round(store.fuel) }}</b></div>
          <div class="stat">💪 সাহস: <b>{{ Math.round(store.courage) }}</b></div>
          <div class="stat">🌀 অস্থিরতা: <b>{{ Math.round(store.insanity) }}</b></div>
          <div class="stat">✅ সঠিক: <b>{{ store.correctGuesses }}</b></div>
          <div class="stat">❌ ভুল: <b>{{ store.wrongGuesses }}</b></div>
          <div class="stat">📖 আত্মা: <b>{{ Object.keys(store.codex).length }}</b></div>
        </div>
        <div v-if="Object.keys(store.codex).length > 0" class="codex-teaser">
          <div class="ct-title">এই রানে দেখা আত্মা</div>
          <div class="ct-chips">
            <span v-for="(v, type) in store.codex" :key="type" class="ct-chip"
              :style="{ background: (GHOST_LORE[type]?.color || '#888') + '22', borderColor: GHOST_LORE[type]?.color || '#888' }">
              {{ GHOST_LORE[type]?.emoji }} {{ type }}
            </span>
          </div>
        </div>
        <div class="graph-section">
          <div class="graph-title">তোমার যাত্রার মানচিত্র</div>
          <div class="graph-subtitle">সোনালি = এই রান &nbsp;|&nbsp; কমলা = আগের রান &nbsp;|&nbsp; <b>?</b> = এখনও অজানা শাখা</div>
          <PathGraph :thisRun="store.thisRunVisited" :allTime="store.allTimeVisited" :history="store.history.runs" />
          <div v-if="store.history.runs.length > 1" class="runs-tally">
            মোট {{ store.history.runs.length }} বার খেলেছ · {{ store.history.runs.filter(r=>r.victory).length }} বার জিতেছ
          </div>
        </div>
        <div v-if="recentRuns.length > 1" class="runs-log">
          <div class="rl-title">সাম্প্রতিক রান</div>
          <div v-for="(run, i) in recentRuns" :key="i" class="rl-row">
            <span :class="run.victory ? 'rl-win' : 'rl-lose'">{{ run.victory ? '🌅 বেঁচে ফিরেছে' : '💀 মারা গেছে' }}</span>
            <span class="rl-path">{{ run.path.join(' → ') }}</span>
          </div>
        </div>
        <div class="end-actions">
          <button class="btn-primary" @click="store.startGame()">আবার চেষ্টা করো</button>
          <button class="btn-secondary" @click="store.goToTitle()">শিরোনামে ফিরে যাও</button>
        </div>
      </div>
    </div>

  </div>
</template>

<style>
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@300;400;600;700&family=Cinzel:wght@600;900&display=swap');
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
:root{
  --bg-deep:#050508;--bg-card:#0d0d18;--bg-card2:#111124;--border:#1e1e3a;
  --gold:#c9a84c;--gold-bright:#ffd700;--red:#dc143c;--green:#4ade80;
  --text:#ccc;--text-dim:#888;--text-bright:#eee;
  --font-bn:'Noto Sans Bengali',sans-serif;
}
body{background:var(--bg-deep);color:var(--text);font-family:var(--font-bn);min-height:100vh}
.game-root{min-height:100vh;background:var(--bg-deep);position:relative}
.game-root.flicker{animation:flicker 0.65s ease}
@keyframes flicker{0%,100%{opacity:1}20%{opacity:.4}40%{opacity:.9}60%{opacity:.3}80%{opacity:.95}}
.screen{width:100%;min-height:100vh}

/* ── TITLE ── */
.screen-title{display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 80%,#0a0a1a 0%,#020204 100%);position:relative;overflow:hidden}
.title-rain{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(90deg,transparent 0%,transparent 2px,rgba(100,120,180,.04) 2px,rgba(100,120,180,.04) 3px);animation:rain 3s linear infinite}
@keyframes rain{from{background-position:0 0}to{background-position:0 200px}}
.title-content{text-align:center;z-index:1;padding:40px 20px;max-width:560px}
.title-eyeline{font-size:11px;letter-spacing:3px;color:#556;text-transform:uppercase;margin-bottom:16px}
.game-title{font-weight:700;font-size:clamp(2.8rem,8vw,5rem);color:var(--gold);text-shadow:0 0 40px #c9a84c88,0 0 80px #c9a84c44;line-height:1.1;margin-bottom:12px;animation:tpulse 4s ease-in-out infinite}
@keyframes tpulse{0%,100%{text-shadow:0 0 40px #c9a84c88,0 0 80px #c9a84c44}50%{text-shadow:0 0 60px #c9a84cbb,0 0 120px #c9a84c66}}
.game-subtitle{font-size:13px;color:#667;font-style:italic;margin-bottom:24px}
.title-car{font-size:2rem;margin:8px 0;animation:drift 8s ease-in-out infinite}
@keyframes drift{0%,100%{transform:translateX(-20px)}50%{transform:translateX(20px)}}
.title-road{width:200px;height:2px;background:linear-gradient(90deg,transparent,#333,transparent);margin:4px auto 24px}
.rule-grid{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-bottom:20px}
.rule-card{background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:10px 14px;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:90px}
.rule-icon{font-size:1.4rem}.rule-name{font-size:13px;color:var(--gold);font-weight:600}.rule-desc{font-size:10px;color:var(--text-dim);text-align:center}
.title-hint{font-size:12px;color:#778;line-height:1.6;margin-bottom:24px;border:1px solid #1a2030;background:#070710;border-radius:6px;padding:12px 16px}
.btn-start{font-size:1.1rem;padding:14px 40px;letter-spacing:1px;margin-bottom:16px}
.prev-runs-note{font-size:11px;color:#445;margin-top:8px}

/* ── PLAYING ── */
.screen-play{display:flex;flex-direction:column;max-width:700px;margin:0 auto;padding:12px 16px 40px}
.hud{display:flex;align-items:center;gap:12px;background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:8px 12px;margin-bottom:14px;flex-wrap:wrap}
.hud-left{min-width:80px}.phase-label{font-size:11px;color:#556}
.hud-bars{display:flex;flex-direction:column;gap:5px;flex:1;min-width:160px}
.bar-group{display:flex;align-items:center;gap:6px}
.bar-label{font-size:13px;width:20px}
.bar-track{flex:1;height:6px;background:#1a1a2e;border-radius:3px;overflow:hidden}
.bar-fill{height:100%;border-radius:3px;transition:width .4s ease,background .4s}
.bar-fill.fuel{background:#3b82f6}
.bar-val{font-size:11px;color:#667;width:26px;text-align:right}
.btn-codex{background:transparent;border:1px solid #2a2a4a;color:#78a;font-family:var(--font-bn);font-size:12px;padding:4px 10px;border-radius:5px;cursor:pointer;transition:all .2s;white-space:nowrap}
.btn-codex:hover{border-color:var(--gold);color:var(--gold)}
.encounter-area{background:var(--bg-card);border:1px solid var(--border);border-radius:10px;overflow:hidden}
.ghost-header{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#0a0a16;border-bottom:1px solid var(--border)}
.ghost-era{font-size:11px;color:#445;background:#0d0d1a;border:1px solid #1a1a30;border-radius:4px;padding:2px 6px}
.ghost-name{font-size:1rem;color:var(--gold);font-weight:600;flex:1}
.ghost-type-badge{font-size:10px;border:1px solid;border-radius:12px;padding:2px 8px;white-space:nowrap}
.situation-bar{background:#08080f;border-bottom:1px solid var(--border);padding:8px 16px;font-size:12px;color:#A89060;font-style:italic}
.narrative-panel{padding:24px 20px 20px;cursor:pointer;min-height:180px;position:relative}
.narrative-scroll-idx{position:absolute;top:10px;right:16px;font-size:10px;color:#334}
.narrative-text{font-size:1.05rem;line-height:1.9;color:var(--text-bright);text-align:justify}
.cursor{animation:blink 1s step-end infinite;color:var(--gold)}
@keyframes blink{50%{opacity:0}}
.narrative-continue{margin-top:18px;font-size:11px;color:#445;text-align:center;animation:fpulse 1.5s ease-in-out infinite}
@keyframes fpulse{0%,100%{opacity:.4}50%{opacity:1}}
.clues-panel{padding:20px}
.clues-title{font-size:15px;color:var(--gold);margin-bottom:12px;font-weight:600}
.familiar-hint{background:#0a1408;border:1px solid #1a3020;border-radius:6px;color:#6a9;font-size:12px;padding:6px 12px;margin-bottom:12px}
.clue-cards{display:flex;flex-direction:column;gap:10px;margin-bottom:20px}
.clue-card{display:flex;align-items:flex-start;gap:12px;background:#0a0a18;border:1px solid #1a1a30;border-left:3px solid var(--gold);border-radius:6px;padding:10px 14px}
.clue-icon{font-size:1.4rem;flex-shrink:0}.clue-text{font-size:.9rem;color:#aab;line-height:1.6}
.guess-panel{padding:20px}
.guess-title{font-size:15px;color:#b0e0e6;font-weight:600;margin-bottom:6px}
.guess-hint{font-size:11px;color:#667;margin-bottom:16px}
.guess-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}
.guess-btn{background:var(--bg-card2);border:1px solid #2a2a4a;color:var(--text);font-family:var(--font-bn);font-size:.9rem;padding:12px 8px;border-radius:8px;cursor:pointer;transition:all .2s;display:flex;align-items:center;gap:8px}
.guess-btn:hover:not(:disabled){border-color:#b0e0e6;background:#0a1018}
.guess-btn:disabled{cursor:default}
.guess-opt-emoji{font-size:1.2rem}
.guess-correct{border-color:#4ade80!important;background:#071408!important;color:#4ade80!important}
.guess-wrong{border-color:var(--red)!important;background:#140708!important;color:var(--red)!important}
.guess-disabled{opacity:.3}
.guess-result{margin-top:14px}
.guess-res-correct{background:#071408;border:1px solid #4ade80;border-radius:6px;padding:8px 14px;color:#4ade80;font-size:14px;margin-bottom:10px}
.guess-res-wrong{background:#140708;border:1px solid var(--red);border-radius:6px;padding:8px 14px;color:#f88;font-size:14px;margin-bottom:10px}
.lore-reveal{background:#0a0a0f;border:1px solid #1a1a28;border-radius:6px;padding:10px 14px;font-size:12px;color:#9ab;line-height:1.6;margin-bottom:12px}
.familiar-badge{margin-top:6px;font-size:11px;color:#6a9;background:#071408;border:1px solid #1a3020;border-radius:4px;padding:3px 8px;display:inline-block}
.choices-panel{padding:20px}
.end-node-fallback{padding:16px 0;text-align:center}
.situation-prompt{font-size:12px;color:#A89060;font-style:italic;margin-bottom:14px;border-left:2px solid #3a2a10;padding-left:10px}
.choice-list{display:flex;flex-direction:column;gap:10px}
.choice-btn{background:var(--bg-card2);border:1px solid #2a2a4a;color:var(--text);font-family:var(--font-bn);padding:12px 16px;border-radius:8px;cursor:pointer;text-align:left;transition:all .2s;display:flex;flex-direction:column;gap:4px}
.choice-btn:hover{transform:translateX(4px)}
.choice-investigate{border-left:3px solid #b0e0e6}.choice-investigate:hover{border-color:#b0e0e6;background:#07100e}
.choice-cautious{border-left:3px solid #78a}.choice-cautious:hover{border-color:#78a;background:#07090e}
.choice-benevolent{border-left:3px solid #ffd700}.choice-benevolent:hover{border-color:#ffd700;background:#0a0a07}
.choice-rare{border-style:dashed}
.choice-type-badge{font-size:11px;color:#667;display:flex;align-items:center;gap:6px}
.rare-badge{background:#2a1a00;border:1px solid #c9a84c44;color:var(--gold);font-size:9px;padding:1px 5px;border-radius:10px}
.choice-text{font-size:.95rem;color:var(--text-bright)}
.choice-cost{font-size:10px;color:#556}
.result-panel{padding:24px 20px;min-height:140px}
.result-text{font-size:1rem;line-height:1.8;color:var(--text-bright);margin-bottom:12px}
.result-delta{display:flex;gap:14px;margin-bottom:12px;font-size:13px}
.pos{color:#4ade80}.neg{color:var(--red)}

/* ── CODEX ── */
.screen-codex{max-width:700px;margin:0 auto;padding:20px 16px 40px}
.codex-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}
.codex-header h2{font-size:1.3rem;color:var(--gold)}
.codex-empty{color:var(--text-dim);text-align:center;margin-top:60px;font-size:14px}
.codex-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}
.codex-card{background:var(--bg-card);border:1px solid;border-radius:10px;padding:16px 12px;cursor:pointer;text-align:center;transition:all .2s}
.codex-card:hover{transform:translateY(-3px)}
.codex-card-emoji{font-size:2rem;margin-bottom:6px}
.codex-card-name{font-size:14px;color:var(--text-bright);font-weight:600}
.codex-card-cat{font-size:10px;color:var(--text-dim);margin:3px 0}
.codex-card-count{font-size:11px;color:#667}
.codex-modal-bg{position:fixed;inset:0;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;z-index:100;padding:20px}
.codex-modal{background:#0a0a16;border:1px solid #2a2a4a;border-radius:12px;max-width:480px;width:100%;max-height:80vh;overflow-y:auto;padding:24px;position:relative}
.modal-close{position:absolute;top:12px;right:12px;background:transparent;border:none;color:#667;font-size:16px;cursor:pointer}
.modal-emoji{font-size:2.5rem;text-align:center;margin-bottom:8px}
.modal-name{font-size:1.4rem;color:var(--gold);text-align:center;margin-bottom:4px}
.modal-cat{font-size:12px;color:#667;text-align:center;margin-bottom:14px}
.modal-lore{font-size:.9rem;color:#aab;line-height:1.7;margin-bottom:14px}
.modal-sec-title{font-size:12px;color:#667;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px}
.modal-identifiers,.modal-avoid{background:#070710;border:1px solid #1a1a28;border-radius:6px;padding:10px 14px;margin-bottom:12px}
.modal-identifiers ul,.modal-avoid ul{list-style:disc;padding-left:18px}
.modal-identifiers li,.modal-avoid li{font-size:13px;color:#9ab;margin-bottom:4px}
.modal-era{font-size:11px;color:#556;font-style:italic}

/* ── END SCREEN ── */
.screen-end{max-width:700px;margin:0 auto;padding:30px 16px 60px}
.end-content{display:flex;flex-direction:column;gap:20px}
.end-title{font-size:clamp(1.8rem,6vw,3rem);font-weight:700;text-align:center;line-height:1.2}
.end-victory{color:#4ade80;text-shadow:0 0 30px #4ade8055}
.end-death{color:var(--red);text-shadow:0 0 30px #dc143c55}
.victory-text{background:#071408;border:1px solid #1a3020;border-radius:8px;padding:16px;font-size:.95rem;line-height:1.8;color:#9de}
.gameover-text{background:#140708;border:1px solid #2a1014;border-radius:8px;padding:16px;font-size:.95rem;line-height:1.8;color:#e99}
.gameover-lesson{margin-top:12px;font-size:13px;color:#8ab;border-top:1px solid #1a1a2a;padding-top:10px}
.psych-ending{background:var(--bg-card);border:1px solid;border-radius:10px;padding:18px;text-align:center}
.psych-label{font-size:1.5rem;font-weight:700;margin-bottom:4px}
.psych-en{font-size:12px;color:#667;margin-bottom:10px;letter-spacing:1px}
.psych-desc{font-size:.9rem;color:var(--text);line-height:1.7}
.end-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
.stat{background:var(--bg-card);border:1px solid var(--border);border-radius:6px;padding:8px 12px;font-size:13px;color:#889}
.stat b{color:var(--text-bright)}
.ct-title{font-size:13px;color:#667;margin-bottom:8px}
.ct-chips{display:flex;flex-wrap:wrap;gap:8px}
.ct-chip{border:1px solid;border-radius:20px;padding:3px 10px;font-size:12px;color:var(--text)}
.graph-title{font-size:1rem;color:var(--gold);margin-bottom:4px;font-weight:600}
.graph-subtitle{font-size:11px;color:#556;margin-bottom:10px}
.runs-tally{font-size:12px;color:#556;text-align:center;margin-top:8px}
.rl-title{font-size:13px;color:#667;margin-bottom:8px}
.rl-row{display:flex;align-items:flex-start;gap:12px;background:var(--bg-card);border:1px solid var(--border);border-radius:6px;padding:8px 12px;margin-bottom:6px;font-size:12px;flex-wrap:wrap}
.rl-win{color:#4ade80;white-space:nowrap}.rl-lose{color:var(--red);white-space:nowrap}
.rl-path{color:#556;font-family:monospace;font-size:10px;word-break:break-all}
.end-actions{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;padding-top:8px}

/* ── Shared Buttons ── */
.btn-primary{background:var(--gold);color:#0a0800;border:none;border-radius:8px;font-family:var(--font-bn);font-size:1rem;font-weight:700;padding:12px 28px;cursor:pointer;transition:all .2s}
.btn-primary:hover{background:var(--gold-bright);box-shadow:0 0 16px #ffd70066}
.btn-secondary{background:transparent;border:1px solid #3a3a6a;color:#aab;font-family:var(--font-bn);font-size:.9rem;padding:10px 20px;border-radius:8px;cursor:pointer;transition:all .2s}
.btn-secondary:hover{border-color:#7a7aba;color:var(--text-bright)}
.btn-back{background:transparent;border:1px solid #2a2a4a;color:#778;font-family:var(--font-bn);font-size:13px;padding:6px 14px;border-radius:6px;cursor:pointer}
.btn-back:hover{color:var(--text);border-color:#5a5a8a}
::-webkit-scrollbar{width:4px;height:4px}::-webkit-scrollbar-track{background:var(--bg-deep)}::-webkit-scrollbar-thumb{background:#2a2a4a;border-radius:2px}
</style>
