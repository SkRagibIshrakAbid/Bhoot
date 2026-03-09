<script setup>
import { computed } from 'vue'
import { NODE_POSITIONS, GRAPH_EDGES, ENCOUNTERS } from '../data/gameData.js'

const props = defineProps({
  thisRun: { type: Set, default: () => new Set() },
  allTime: { type: Set, default: () => new Set() },
  history: { type: Array, default: () => [] },
})

const SVG_W = 1200
const SVG_H = 430
const R = 14  // node radius

// Compute edge paths
const edges = computed(() => GRAPH_EDGES.map(e => {
  const from = NODE_POSITIONS[e.from]
  const to   = NODE_POSITIONS[e.to]
  if (!from || !to) return null
  // Curved bezier
  const mx = (from.x + to.x) / 2
  const my = (from.y + to.y) / 2 - 10
  return {
    key: `${e.from}-${e.to}`,
    d: `M${from.x},${from.y + R} Q${mx},${my} ${to.x},${to.y - R}`,
    isThisRun: props.thisRun.has(e.from) && props.thisRun.has(e.to),
    isAllTime: props.allTime.has(e.from) && props.allTime.has(e.to),
  }
}).filter(Boolean))

// Compute node classes
const nodes = computed(() => Object.entries(NODE_POSITIONS).map(([id, pos]) => {
  const enc = ENCOUNTERS[id]
  const isThisRun = props.thisRun.has(id)
  const isAllTime = props.allTime.has(id)
  const isVictory  = enc?.victory === true
  const isGameOver = enc?.game_over === true
  const isLast = Array.from(props.thisRun).at(-1) === id

  let label = '?'
  let sublabel = ''
  if (isThisRun || isAllTime) {
    label  = id.replace(/_/g, ' ').toUpperCase().slice(0, 6)
    sublabel = enc?.ghost_type && enc.ghost_type !== '—' && enc.ghost_type !== 'অজানা'
      ? enc.ghost_type : ''
  }

  return { id, x: pos.x, y: pos.y, label, sublabel, isThisRun, isAllTime, isVictory, isGameOver, isLast }
}))
</script>

<template>
  <div class="graph-wrap">
    <svg
      :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
      xmlns="http://www.w3.org/2000/svg"
      class="path-svg"
    >
      <defs>
        <filter id="glow-gold">
          <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="glow-dim">
          <feGaussianBlur stdDeviation="1.5" result="coloredBlur"/>
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
        <filter id="glow-red">
          <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- All edges (dim) -->
      <path
        v-for="e in edges" :key="e.key + '_dim'"
        :d="e.d"
        stroke="#2a2a3a" stroke-width="1.5" fill="none"
      />

      <!-- All-time visited edges (amber) -->
      <path
        v-for="e in edges.filter(e => e.isAllTime && !e.isThisRun)" :key="e.key + '_at'"
        :d="e.d"
        stroke="#c8860a" stroke-width="1.8" fill="none" opacity="0.55"
        filter="url(#glow-dim)"
      />

      <!-- This-run edges (bright gold) -->
      <path
        v-for="e in edges.filter(e => e.isThisRun)" :key="e.key + '_tr'"
        :d="e.d"
        stroke="#ffd700" stroke-width="2.5" fill="none"
        filter="url(#glow-gold)"
      />

      <!-- Nodes -->
      <g v-for="n in nodes" :key="n.id" class="graph-node">
        <!-- Victory / Game-over aura -->
        <circle
          v-if="n.isVictory && (n.isThisRun || n.isAllTime)"
          :cx="n.x" :cy="n.y" :r="R + 6"
          fill="none" stroke="#90ee90" stroke-width="2" opacity="0.6"
          filter="url(#glow-gold)"
        />
        <circle
          v-if="n.isGameOver && (n.isThisRun || n.isAllTime)"
          :cx="n.x" :cy="n.y" :r="R + 6"
          fill="none" stroke="#dc143c" stroke-width="2" opacity="0.7"
          filter="url(#glow-red)"
        />
        <!-- Last-position pulse -->
        <circle
          v-if="n.isLast"
          :cx="n.x" :cy="n.y" :r="R + 9"
          fill="none" stroke="#ffd700" stroke-width="1.5" opacity="0.4"
          class="pulse-ring"
        />

        <!-- Main circle -->
        <circle
          :cx="n.x" :cy="n.y" :r="R"
          :fill="n.isThisRun
            ? (n.isVictory ? '#1a4d1a' : n.isGameOver ? '#4d0a0a' : '#1a1a3a')
            : n.isAllTime
              ? '#1a1208'
              : '#0d0d1a'"
          :stroke="n.isThisRun
            ? (n.isVictory ? '#90ee90' : n.isGameOver ? '#dc143c' : '#ffd700')
            : n.isAllTime
              ? '#c8860a'
              : '#2a2a4a'"
          :stroke-width="n.isLast ? 2.5 : 1.5"
          :filter="n.isThisRun ? 'url(#glow-gold)' : 'none'"
        />

        <!-- "?" or short label text -->
        <text
          :x="n.x" :y="n.y + 1"
          text-anchor="middle" dominant-baseline="middle"
          :font-size="n.isThisRun || n.isAllTime ? '6' : '9'"
          :fill="n.isThisRun ? '#ffd700' : n.isAllTime ? '#c8860a' : '#3a3a5a'"
          font-family="monospace"
        >{{ n.isThisRun || n.isAllTime ? '' : '?' }}</text>

        <!-- Ghost type label below visited node -->
        <text
          v-if="(n.isThisRun || n.isAllTime) && n.sublabel"
          :x="n.x" :y="n.y + R + 10"
          text-anchor="middle" font-size="7"
          :fill="n.isThisRun ? '#b0c4de' : '#6a5a2a'"
          font-family="'Noto Sans Bengali', sans-serif"
        >{{ n.sublabel }}</text>

        <!-- Node ID label (small, above) -->
        <text
          v-if="n.isThisRun || n.isAllTime"
          :x="n.x" :y="n.y - R - 5"
          text-anchor="middle" font-size="6"
          :fill="n.isThisRun ? '#888' : '#554'"
          font-family="monospace"
        >{{ n.id }}</text>
      </g>
    </svg>

    <!-- Legend -->
    <div class="legend">
      <span class="leg-item"><span class="dot" style="background:#ffd700;box-shadow:0 0 4px #ffd700"></span>এই রান</span>
      <span class="leg-item"><span class="dot" style="background:#c8860a"></span>আগের রান</span>
      <span class="leg-item"><span class="dot" style="background:#2a2a4a;border:1px solid #3a3a6a"></span>অজানা (<b>?</b>)</span>
      <span class="leg-item"><span class="dot" style="background:#1a4d1a;border:1px solid #90ee90"></span>জয়</span>
      <span class="leg-item"><span class="dot" style="background:#4d0a0a;border:1px solid #dc143c"></span>মৃত্যু</span>
    </div>
  </div>
</template>

<style scoped>
.graph-wrap {
  width: 100%;
  overflow-x: auto;
  background: #050508;
  border: 1px solid #1a1a2e;
  border-radius: 8px;
  padding: 8px 0 4px;
}
.path-svg {
  width: 100%;
  min-width: 600px;
  height: auto;
  display: block;
}
.legend {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  justify-content: center;
  padding: 6px 12px 4px;
  font-size: 11px;
  color: #888;
  font-family: 'Noto Sans Bengali', sans-serif;
}
.leg-item {
  display: flex;
  align-items: center;
  gap: 5px;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}
.pulse-ring {
  animation: pulse 1.4s ease-in-out infinite;
}
@keyframes pulse {
  0%, 100% { opacity: 0.1; r: 18; }
  50%       { opacity: 0.5; r: 22; }
}
</style>
