<script setup lang="ts">
import { ref } from 'vue'

defineProps<{ isTranscribing: boolean }>()
const emit = defineEmits<{ transcribe: [videoId: string] }>()

const sourceUrl = ref('')
const videoId = ref('')
const error = ref('')

function getVideoId(value: string) {
  let url: URL

  try {
    url = new URL(value.trim())
  } catch {
    return null
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null

  const [route, pathId] = url.pathname.split('/').filter(Boolean)
  const isYouTube = ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
  let id: string | null | undefined

  if (url.hostname === 'youtu.be') {
    id = route
  } else if (isYouTube && route === 'watch') {
    id = url.searchParams.get('v')
  } else if (isYouTube && (route === 'shorts' || route === 'live')) {
    id = pathId
  }

  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

function previewVideo() {
  const id = getVideoId(sourceUrl.value)

  if (!id) {
    error.value = 'Enter a YouTube video link, such as a watch or youtu.be link.'
    videoId.value = ''
    return
  }

  error.value = ''
  videoId.value = id
}
</script>

<template>
  <section aria-label="Import a video">
    <form novalidate @submit.prevent="previewVideo">
      <label for="source-url">YouTube video URL</label>
      <div class="import-controls">
        <input
          id="source-url"
          v-model="sourceUrl"
          type="url"
          placeholder="https://www.youtube.com/watch?v=…"
          :aria-invalid="Boolean(error)"
          :aria-describedby="error ? 'source-error' : undefined"
          @input="error = ''"
        />
        <button type="submit">Preview</button>
      </div>
      <p v-if="error" id="source-error" role="alert">{{ error }}</p>
    </form>

    <div v-if="videoId" class="preview">
      <iframe
        :src="'https://www.youtube-nocookie.com/embed/' + videoId"
        title="YouTube video preview"
        referrerpolicy="strict-origin-when-cross-origin"
        allowfullscreen
      ></iframe>
      <div class="preview-actions">
        <button type="button" :disabled="isTranscribing" @click="emit('transcribe', videoId)">
          Transcribe video
        </button>
        <a
          :href="'https://www.youtube.com/watch?v=' + videoId"
          target="_blank"
          rel="noopener noreferrer"
        >Open on YouTube</a>
      </div>
      <p class="hint">Use a video up to 60 seconds that you’re allowed to download.</p>
    </div>
  </section>
</template>

<style scoped>
label {
  display: block;
  margin-bottom: 0.6rem;
  font-weight: 600;
}

.import-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}

input,
button {
  border-radius: 0.4rem;
  padding: 0.65rem 0.85rem;
  font: inherit;
}

input {
  flex: 1 1 16rem;
  min-width: 0;
  border: 1px solid #838b8d;
  background: #fff;
  color: inherit;
}

button {
  border: 1px solid #164675;
  background: #164675;
  color: white;
  cursor: pointer;
}

#source-error {
  color: #8c241b;
}

.preview {
  margin-top: 1.5rem;
}

iframe {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  min-height: 200px;
  margin-bottom: 0.65rem;
  border: 0;
  border-radius: 0.4rem;
  background: #23313b;
}

a {
  color: #164675;
}
.preview-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}

button:disabled {
  opacity: 0.55;
  cursor: default;
}

.hint {
  color: #495760;
}
</style>
