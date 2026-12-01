<script setup lang="ts">
import { ref } from 'vue'
import LocalTranscription from './components/LocalTranscription.vue'
import VideoImport from './components/VideoImport.vue'

interface Segment {
  startMs: number
  endMs: number
  text: string
}

interface TranscriptionResponse {
  segments?: Segment[]
  error?: string
}

const transcript = ref<{ label: string; videoId?: string; segments: Segment[] } | null>(null)
const activeSource = ref<'video' | 'clip' | null>(null)
const error = ref('')
const connectionError = 'Start the local backend with node server/index.mjs, then try again.'

async function transcribe(source: File | string) {
  if (activeSource.value) return

  error.value = ''
  const fromYouTube = typeof source === 'string'
  if (!fromYouTube && (source.size === 0 || source.size > 25 * 1024 * 1024)) {
    error.value = 'Choose a nonempty file up to 25 MiB.'
    return
  }

  activeSource.value = fromYouTube ? 'video' : 'clip'
  try {
    const response = await fetch(fromYouTube ? '/api/transcribe/youtube' : '/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': fromYouTube ? 'application/json' : 'application/octet-stream' },
      body: fromYouTube ? JSON.stringify({ videoId: source }) : source,
    })
    const data: TranscriptionResponse | null = await response.json().catch(() => null)
    if (!response.ok || !Array.isArray(data?.segments)) {
      error.value = response.status === 404 && fromYouTube
        ? 'Restart the local backend to enable YouTube transcription.'
        : data?.error ?? connectionError
      return
    }

    transcript.value = {
      label: fromYouTube ? 'YouTube transcript' : source.name,
      videoId: fromYouTube ? source : undefined,
      segments: data.segments,
    }
  } catch {
    error.value = connectionError
  } finally {
    activeSource.value = null
  }
}

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function videoTimestamp(videoId: string, milliseconds: number) {
  return 'https://www.youtube.com/watch?v=' + videoId + '&t=' + Math.floor(milliseconds / 1000)
}
</script>

<template>
  <main class="library">
    <h1>YouTube Research Library</h1>
    <VideoImport :is-transcribing="activeSource !== null" @transcribe="transcribe" />
    <LocalTranscription :is-transcribing="activeSource !== null" @transcribe="transcribe" />

    <div role="status">
      <p v-if="activeSource === 'video'">Downloading and transcribing the video…</p>
      <p v-else-if="activeSource === 'clip'">Transcribing the clip…</p>
    </div>
    <p v-if="error" class="transcription-error" role="alert">{{ error }}</p>

    <section v-if="transcript" class="transcript" aria-labelledby="transcript-heading">
      <h2 id="transcript-heading">{{ transcript.label }}</h2>
      <p v-if="transcript.segments.length === 0">No speech was found in this clip.</p>
      <ol v-else class="segments">
        <li v-for="(segment, index) in transcript.segments" :key="index">
          <a
            v-if="transcript.videoId"
            class="time"
            :href="videoTimestamp(transcript.videoId, segment.startMs)"
            target="_blank"
            rel="noopener noreferrer"
          >{{ formatTime(segment.startMs) }}–{{ formatTime(segment.endMs) }}</a>
          <span v-else class="time">{{ formatTime(segment.startMs) }}–{{ formatTime(segment.endMs) }}</span>
          <p>{{ segment.text }}</p>
        </li>
      </ol>
    </section>
  </main>
</template>

<style>
:root {
  font-family: system-ui, sans-serif;
  color: #23313b;
  background: #f7f6f2;
}

body {
  margin: 0;
}

.library {
  max-width: 46rem;
  margin: 0 auto;
  padding: clamp(2rem, 8vw, 5rem) 1.25rem;
}

h1 {
  margin: 0 0 2rem;
  font-size: clamp(1.75rem, 5vw, 2.75rem);
  letter-spacing: -0.035em;
}

.transcription-error {
  color: #8c241b;
}

.transcript {
  margin-top: 1.5rem;
}

.transcript h2 {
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

.transcript a.time {
  color: #164675;
}
</style>
