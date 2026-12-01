<script setup lang="ts">
import { onMounted, ref } from 'vue'

defineProps<{
  sourceLabel: string
  timeLabel: string
  sourceUrl?: string
}>()

const text = defineModel<string>({ required: true })
const editor = ref<HTMLTextAreaElement | null>(null)

onMounted(() => editor.value?.focus())
</script>

<template>
  <article class="note">
    <p class="source">
      {{ sourceLabel }}
      <a v-if="sourceUrl" :href="sourceUrl" target="_blank" rel="noopener noreferrer">
        {{ timeLabel }}
      </a>
      <span v-else>{{ timeLabel }}</span>
    </p>
    <textarea
      ref="editor"
      v-model="text"
      :aria-label="'Speaking note for ' + sourceLabel + ' at ' + timeLabel"
      placeholder="Write a short cue in your own words"
      rows="3"
    ></textarea>
  </article>
</template>

<style scoped>
.note {
  padding: 1rem 0;
  border-top: 1px solid #d5dad9;
}

.source {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.8rem;
  margin: 0 0 0.6rem;
  color: #495760;
  overflow-wrap: anywhere;
}

a {
  color: #164675;
}

textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 0.65rem 0.85rem;
  border: 1px solid #838b8d;
  border-radius: 0.4rem;
  background: white;
  color: inherit;
  font: inherit;
  resize: vertical;
}
</style>
