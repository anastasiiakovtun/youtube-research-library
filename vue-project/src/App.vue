<script setup lang="ts">
import LocalTranscription from './components/LocalTranscription.vue'
import VideoImport from './components/VideoImport.vue'
</script>

<template>
  <main class="library">
    <h1>YouTube Research Library</h1>
    <VideoImport />
    <LocalTranscription />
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
</style>
