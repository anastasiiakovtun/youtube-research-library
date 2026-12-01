<script setup lang="ts">
import { ref } from 'vue'

interface Segment {
  startMs: number
  endMs: number
  text: string
}

interface TranscriptionResponse {
  segments?: Segment[]
  error?: string
}

const selectedClip = ref<File | null>(null)
const transcript = ref<{ filename: string; segments: Segment[] } | null>(null)
const isTranscribing = ref(false)
const error = ref('')
const connectionError = 'Start the local backend with node server/index.mjs, then try again.'

function chooseClip(event: Event) {
  selectedClip.value = (event.target as HTMLInputElement).files?.[0] ?? null
  error.value = ''
}

async function transcribeClip() {
  const clip = selectedClip.value
  if (!clip || isTranscribing.value) return

  error.value = ''
  if (clip.size === 0 || clip.size > 25 * 1024 * 1024) {
    error.value = 'Choose a nonempty file up to 25 MiB.'
    return
  }

  isTranscribing.value = true
  try {
    const response = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: clip,
    })
    const data: TranscriptionResponse | null = await response.json().catch(() => null)
    if (!response.ok || !Array.isArray(data?.segments)) {
      error.value = data?.error ?? connectionError
      return
    }

    transcript.value = { filename: clip.name, segments: data.segments }
  } catch {
    error.value = connectionError
  } finally {
    isTranscribing.value = false
  }
}

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
</script>

<template>
  <section class="local-transcription" aria-labelledby="local-transcription-heading">
    <h2 id="local-transcription-heading">Transcribe a local clip</h2>

    <form :aria-busy="isTranscribing" @submit.prevent="transcribeClip">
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

    <div role="status">
      <p v-if="isTranscribing">Transcribing the clip…</p>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <div v-if="transcript" class="transcript">
      <h3>{{ transcript.filename }}</h3>
      <p v-if="transcript.segments.length === 0">No speech was found in this clip.</p>
      <ol v-else class="segments">
        <li v-for="(segment, index) in transcript.segments" :key="index">
          <span class="time">{{ formatTime(segment.startMs) }}–{{ formatTime(segment.endMs) }}</span>
          <p>{{ segment.text }}</p>
        </li>
      </ol>
    </div>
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

.error {
  color: #8c241b;
}

.transcript {
  margin-top: 1.5rem;
}

.transcript h3 {
  overflow-wrap: anywhere;
}

.segments {
  margin: 0;
  padding: 0;
  list-style: none;
}

.segments li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.8rem;
  padding: 0.75rem 0;
  border-top: 1px solid #d5dad9;
}

.segments p {
  flex: 1 1 16rem;
  margin: 0;
}

.time {
  font-variant-numeric: tabular-nums;
  color: #495760;
}
</style>
