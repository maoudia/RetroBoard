<script setup lang="ts">
import { THEMES, THEME_GROUPS } from '@retroboard/themes'
import { suggestThemeForDate } from '@retroboard/domain'
import { themeReasonLabel } from '~/utils/labels'
const { t } = useT()

/** `heading`: the level of the two groups, one under the title of the place that holds the picker. */
const { heading = 'h3' } = defineProps<{ modelValue: string; heading?: 'h3' | 'h4' }>()
const emit = defineEmits<{ 'update:modelValue': [id: string] }>()
const suggestion = suggestThemeForDate(new Date())
</script>

<template>
  <div class="themes" role="radiogroup" :aria-label="t('theme.label')">
    <section v-for="g in THEME_GROUPS" :key="g.id" class="group">
      <component :is="heading" class="head">
        {{ t(g.id === 'pro' ? 'theme.pro' : 'theme.fun') }}
        <small class="muted">{{ t(g.id === 'pro' ? 'theme.pro.hint' : 'theme.fun.hint') }}</small>
      </component>
      <div class="grid">
        <button
          v-for="th in THEMES.filter((x) => x.group === g.id)"
          :key="th.id"
          type="button"
          role="radio"
          class="theme"
          :aria-checked="modelValue === th.id"
          :data-testid="`theme-${th.id}`"
          :class="{ on: modelValue === th.id }"
          @click="emit('update:modelValue', th.id)"
        >
          <span
            class="preview"
            data-shadow-clipped
            :style="{ background: `linear-gradient(135deg, ${th.tokens.bg}, ${th.tokens.bg2})` }"
          >
            <span
              v-for="(c, i) in th.noteColors.slice(0, 4)"
              :key="i"
              class="chip"
              :style="{ background: c, rotate: `${(i - 1.5) * 5}deg` }"
            />
            <span class="dot" :style="{ background: th.tokens.accent }" />
          </span>
          <span class="meta">
            <strong>{{ th.name }}</strong>
            <small>{{ themeText(th).tagline }}</small>
          </span>
          <span v-if="suggestion.themeId === th.id" class="tip" :title="themeReasonLabel(suggestion.reason)">{{
            t('theme.suggested')
          }}</span>
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.themes {
  display: grid;
  gap: 1.1rem;
}
.head {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  margin-bottom: 0.5rem;
  font-size: var(--fs-md);
  font-family: var(--f-body);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.head small {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 500;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 0.75rem;
}
.theme {
  position: relative;
  display: grid;
  gap: 0.6rem;
  align-content: start;
  padding: 0.5rem 0.5rem 0.75rem;
  text-align: left;
  cursor: pointer;
  border: 1.5px solid color-mix(in oklab, var(--border) 60%, transparent);
  border-radius: var(--r-card);
  background: linear-gradient(180deg, var(--surface), color-mix(in oklab, var(--surface) 50%, var(--surface2)));
  color: var(--text);
  transition:
    transform 0.2s var(--ease),
    border-color 0.2s,
    box-shadow 0.2s;
}
.theme:hover {
  transform: translateY(-3px);
}
.theme.on {
  border-color: var(--accent);
  box-shadow: var(--ring);
}
.preview {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 64px;
  padding: 0 12px;
  border-radius: calc(var(--r-card) - 4px);
  overflow: hidden;
}
.chip {
  width: 26px;
  height: 30px;
  border-radius: 3px;
  box-shadow: 0 3px 8px rgb(0 0 0 / 0.25);
}
.dot {
  position: absolute;
  right: 10px;
  top: 10px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.meta {
  display: grid;
  gap: 2px;
  padding: 0 0.35rem;
}
.meta small {
  color: var(--muted);
  font-size: var(--fs-xs);
  line-height: 1.25;
}
/* A phone or a tablet: one theme per row, the preview beside the name, so a theme is about 64 px high instead of 136 to 151. */
@media (max-width: 1024px) {
  .grid {
    grid-template-columns: 1fr;
    gap: var(--sp-2);
  }
  .theme {
    grid-template-columns: 5.5rem minmax(0, 1fr);
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-1);
  }
  .preview {
    height: 48px;
    padding: 0 var(--sp-2);
  }
  .chip {
    width: 16px;
    height: 20px;
  }
  .meta small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
.tip {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 2px 8px;
  border-radius: var(--r-pill);
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  background: var(--accent);
  color: var(--accent-ink);
}
</style>
