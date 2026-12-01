# Local transcription backend

Run with the same Node.js version as the Vue project. Install `ffmpeg`, `ffprobe` and `whisper-cli`, and keep the Whisper model outside the repository. The default model path is `~/Downloads/ggml-small-q5_1.bin`. Set `WHISPER_MODEL` to use a different file. [Whisper Small Q5 download](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-small-q5_1.bin)

From the repository root, start the backend.

```sh
node server/index.mjs
```

With the backend running, start Vue with `npm run dev` from `vue-project/`. Open the URL Vite prints and use **Transcribe a local clip**. If you change the backend `PORT`, set `TRANSCRIPTION_PORT` to the same value when starting Vite.

To transcribe a YouTube video, install [yt-dlp with its YouTube dependencies](https://github.com/yt-dlp/yt-dlp#dependencies) and verify that the command is on PATH. Paste the link into Vue, click **Preview**, then click **Transcribe video**. Use a permitted, non-live video with a known duration up to 4 hours. The downloaded audio is limited to 512 MiB. YouTube transcript timestamps link back to playback in the original video.

You can also send the contents of a local file from a second terminal. The API accepts one clip at a time, with up to 512 MiB and 4 hours of audio.

```sh
curl --fail-with-body \
  -H 'Content-Type: application/octet-stream' \
  --data-binary @clip.wav \
  http://127.0.0.1:3001/api/transcribe
```

The response contains the detected language and a list of segments. Each segment has `startMs`, `endMs` and `text`. These offsets are relative to the start of the source audio. For recordings longer than five minutes, the backend splits at long pauses where it can, transcribes overlapping audio chunks one at a time and returns a single chronological transcript. Keep the browser page open until processing ends. The backend deletes temporary media after processing.
