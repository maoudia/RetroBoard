<script setup lang="ts">
/** The drawing of a large feature card of the landing (change maoudia-brand-family): orange is a person, blue is the shared board. SVG attributes only (strict CSP), decorative. */
defineProps<{ kind: string }>()
</script>

<template>
  <svg viewBox="0 0 440 170" width="440" height="170" fill="none" aria-hidden="true" focusable="false">
    <!-- Real time: two people on the same note. -->
    <template v-if="kind === 'live'">
      <rect x="26" y="26" width="150" height="62" rx="12" fill="var(--note-0)" />
      <path
        d="M44 48h104M44 64h66"
        stroke="var(--note-ink)"
        stroke-opacity="0.5"
        stroke-width="7"
        stroke-linecap="round"
      />
      <rect x="144" y="82" width="172" height="66" rx="12" fill="var(--note-1)" />
      <path
        d="M162 106h120M162 124h78"
        stroke="var(--note-ink)"
        stroke-opacity="0.5"
        stroke-width="7"
        stroke-linecap="round"
      />
      <path
        d="M176 62c60-34 96-20 112 18"
        stroke="var(--agent)"
        stroke-width="3"
        stroke-dasharray="2 9"
        stroke-linecap="round"
      />
      <path d="M168 70l26 11-11 4-5 11z" fill="var(--person)" stroke="var(--surface)" stroke-width="2.5" />
      <path d="M296 126l26 11-11 4-5 11z" fill="var(--agent)" stroke="var(--surface)" stroke-width="2.5" />
      <circle cx="356" cy="52" r="20" fill="var(--person)" stroke="var(--surface)" stroke-width="4" />
      <circle cx="386" cy="52" r="20" fill="var(--agent)" stroke="var(--surface)" stroke-width="4" />
    </template>
    <!-- Private drafts: dashed and blurred on your side, then on the board. -->
    <template v-else-if="kind === 'private'">
      <rect
        x="26"
        y="36"
        width="150"
        height="98"
        rx="14"
        stroke="var(--person)"
        stroke-width="3"
        stroke-dasharray="3 8"
        stroke-linecap="round"
      />
      <rect x="44" y="54" width="114" height="62" rx="10" fill="var(--note-5)" />
      <path
        d="M60 76h16m10 0h28m10 0h14M60 94h34m10 0h18"
        stroke="var(--note-ink)"
        stroke-opacity="0.28"
        stroke-width="9"
        stroke-linecap="round"
      />
      <path
        d="M196 85h40m-13-13 14 13-14 13"
        stroke="var(--text)"
        stroke-width="4"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <rect
        x="258"
        y="26"
        width="156"
        height="118"
        rx="16"
        fill="var(--agent)"
        fill-opacity="0.16"
        stroke="var(--agent)"
        stroke-width="3"
      />
      <rect x="276" y="46" width="120" height="36" rx="8" fill="var(--note-5)" />
      <path d="M290 64h78" stroke="var(--note-ink)" stroke-opacity="0.55" stroke-width="7" stroke-linecap="round" />
      <rect x="276" y="90" width="120" height="36" rx="8" fill="var(--note-3)" />
      <path d="M290 108h54" stroke="var(--note-ink)" stroke-opacity="0.55" stroke-width="7" stroke-linecap="round" />
    </template>
    <!-- Podium: three ideas, their votes, and the winner. -->
    <g v-else-if="kind === 'podium'" transform="translate(20)">
      <path d="M58 146V96a12 12 0 0 1 12-12h80v62z" fill="var(--agent)" fill-opacity="0.45" />
      <path d="M150 146V58a12 12 0 0 1 12-12h76a12 12 0 0 1 12 12v88z" fill="var(--agent)" />
      <path d="M250 146v-36h80a12 12 0 0 1 12 12v24z" fill="var(--agent)" fill-opacity="0.28" />
      <path d="M40 146h320" stroke="var(--text)" stroke-opacity="0.25" stroke-width="4" stroke-linecap="round" />
      <circle cx="200" cy="24" r="14" fill="var(--person)" />
      <path
        d="m194 24 4 5 9-9"
        stroke="var(--surface)"
        stroke-width="3.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
      <g fill="var(--person)">
        <circle cx="90" cy="66" r="7" />
        <circle cx="110" cy="66" r="7" />
        <circle cx="300" cy="92" r="7" />
      </g>
    </g>
    <!-- Exports: one board, the files it becomes. -->
    <template v-else>
      <rect x="26" y="36" width="120" height="98" rx="16" fill="var(--agent)" />
      <path d="M46 62h22v46H46zM75 62h22v30H75zM104 62h22v38h-22z" fill="var(--surface)" fill-opacity="0.9" />
      <path
        d="M146 85h40M186 85c26 0 20-46 50-46M186 85h50M186 85c26 0 20 46 50 46"
        stroke="var(--person)"
        stroke-width="3.5"
        stroke-linecap="round"
      />
      <g v-for="(y, i) in [20, 66, 112]" :key="y">
        <rect
          x="244"
          :y="y"
          width="150"
          height="38"
          rx="19"
          fill="var(--surface)"
          stroke="var(--border)"
          stroke-width="2"
        />
        <circle cx="264" :cy="y + 19" r="7" fill="var(--person)" />
        <path
          :d="`M282 ${y + 19}h${[84, 56, 70][i]}`"
          stroke="var(--text)"
          stroke-opacity="0.55"
          stroke-width="7"
          stroke-linecap="round"
        />
      </g>
    </template>
  </svg>
</template>
