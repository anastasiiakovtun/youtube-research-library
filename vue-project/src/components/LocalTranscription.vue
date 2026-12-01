<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ isTranscribing: boolean }>()
const emit = defineEmits<{ transcribe: [clip: File] }>()
const selectedClip = ref<File | null>(null)

function chooseClip(event: Event) {
  selectedClip.value = (event.target as HTMLInputElement).files?.[0] ?? null
}
</script>

<template>
  <section class="local-transcription" aria-labelledby="local-transcription-heading">
    <h2 id="local-transcription-heading">Transcribe a local clip</h2>

    <form :aria-busy="isTranscribing" @submit.prevent="selectedClip && emit('transcribe', selectedClip)">
      <label for="local-clip">Audio or video file</label>
      <p id="clip-limits" class="hint">Up to 60 seconds of audio and 25 MiB.</p>
      <div class="clip-controls">
        <input
          id="local-clip"
          type="file"
          accept="audio/*,video/*,.wav,.mp3,.mp4,.m4a,.aiff,.flac,.webm,.ogg,.aac,.mkv"
          aria-describedby="clip-limits"
          :disabled="isTranscribing"
          @change="chooseClip"
        />
        <button type="submit" :disabled="!selectedClip || isTranscribing">Transcribe</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.local-transcription {
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid #d5dad9;
}

h2 {
  margin: 0 0 1rem;
  font-size: 1.35rem;
}

label {
  font-weight: 600;
}

.hint {
  margin: 0.3rem 0 0.65rem;
  color: #495760;
}

.clip-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

input {
  flex: 1 1 16rem;
  min-width: 0;
  max-width: 100%;
  font: inherit;
}

button {
  border: 1px solid #164675;
  border-radius: 0.4rem;
  padding: 0.65rem 0.85rem;
  background: #164675;
  color: white;
  font: inherit;
  cursor: pointer;
}

button:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
