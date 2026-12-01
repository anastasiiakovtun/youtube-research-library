<script setup lang="ts">
import { ref } from 'vue'
import LocalTranscription from './components/LocalTranscription.vue'
import SpeakingNote from './components/SpeakingNote.vue'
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

interface NoteDraft {
  id: number
  text: string
  sourceLabel: string
  timeLabel: string
  sourceUrl?: string
}

const notes = ref<NoteDraft[]>([])
const transcript = ref<{ label: string; videoId?: string; segments: Segment[] } | null>(null)
const activeSource = ref<'video' | 'clip' | null>(null)
const error = ref('')
const connectionError = 'Start the local backend with node server/index.mjs, then try again.'

async function transcribe(source: File | string) {
  if (activeSource.value) return

  error.value = ''
  const fromYouTube = typeof source === 'string'
  if (!fromYouTube && source.size === 0) {
    error.value = 'Choose a nonempty file.'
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

function formatTime(milliseconds: number, tenths = false) {
  const seconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  const prefix = hours ? hours + ':' + String(minutes).padStart(2, '0') : String(minutes)
  const time = prefix + ':' + String(seconds % 60).padStart(2, '0')
  return tenths ? time + '.' + (Math.floor(milliseconds / 100) % 10) : time
}

function formatRange({ startMs, endMs }: Segment) {
  if (endMs <= startMs) return formatTime(startMs, true)
  if (endMs - startMs < 1000) {
    const displayedEnd = Math.ceil(endMs / 100) * 100
    return formatTime(startMs, true) + '–' + formatTime(displayedEnd, true)
  }
  return formatTime(startMs) + '–' + formatTime(endMs)
}

function videoTimestamp(videoId: string, milliseconds: number) {
  return 'https://www.youtube.com/watch?v=' + videoId + '&t=' + Math.floor(milliseconds / 1000)
}

function createNote(segment: Segment) {
  const source = transcript.value
  if (!source) return

  notes.value.push({
    id: notes.value.length + 1,
    text: '',
    sourceLabel: source.videoId ? 'YouTube' : source.label,
    timeLabel: formatRange(segment),
    sourceUrl: source.videoId ? videoTimestamp(source.videoId, segment.startMs) : undefined,
  })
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
    <p v-if="activeSource">Keep this page open while transcription runs.</p>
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
          >{{ formatRange(segment) }}</a>
          <span v-else class="time">{{ formatRange(segment) }}</span>
          <p>{{ segment.text }}</p>
          <button
            type="button"
            class="create-note"
            :aria-label="'Create note for ' + formatRange(segment)"
            @click="createNote(segment)"
          >Create note</button>
        </li>
      </ol>
    </section>

    <section v-if="notes.length" class="speaking-notes" aria-labelledby="notes-heading">
      <h2 id="notes-heading">Speaking notes</h2>
      <SpeakingNote
        v-for="note in notes"
        :key="note.id"
        v-model="note.text"
        :source-label="note.sourceLabel"
        :time-label="note.timeLabel"
        :source-url="note.sourceUrl"
      />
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

.create-note {
  align-self: flex-start;
  padding: 0.3rem 0.55rem;
  border: 1px solid #838b8d;
  border-radius: 0.4rem;
  background: white;
  color: #164675;
  font: inherit;
  cursor: pointer;
}

.speaking-notes {
  margin-top: 2rem;
}
</style>
