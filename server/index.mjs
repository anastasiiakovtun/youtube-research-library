import { execFile } from 'node:child_process'
import { constants, createWriteStream } from 'node:fs'
import { access, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const maxUploadBytes = 512 * 1024 * 1024
const maxAudioSeconds = 4 * 60 * 60
const chunkMilliseconds = 5 * 60 * 1000
const overlapMilliseconds = 10 * 1000
const pausePaddingMilliseconds = 250
const maxVideoRequestBytes = 256
const modelPath = process.env.WHISPER_MODEL || join(homedir(), 'Downloads', 'ggml-small-q5_1.bin')
const port = Number(process.env.PORT ?? 3001)
let busy = false

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(data))
}

function planChunks(durationMs, silenceLog) {
  const ranges = []
  let rangeStart = 0

  for (const [, event, seconds] of silenceLog.matchAll(/silence_(start|end):\s*(-?\d+(?:\.\d+)?)/g)) {
    const time = Math.min(durationMs, Math.max(0, Math.round(Number(seconds) * 1000)))
    if (event === 'end') {
      rangeStart = time === durationMs ? durationMs : Math.max(0, time - pausePaddingMilliseconds)
    } else {
      if (time > rangeStart) {
        ranges.push([rangeStart, Math.min(durationMs, time + pausePaddingMilliseconds)])
      }
      rangeStart = durationMs
    }
  }

  if (rangeStart < durationMs) ranges.push([rangeStart, durationMs])

  return ranges.flatMap(([rangeStart, rangeEnd]) => {
    const chunks = []
    for (let coreStart = rangeStart; coreStart < rangeEnd; coreStart += chunkMilliseconds) {
      const coreEnd = Math.min(rangeEnd, coreStart + chunkMilliseconds)
      chunks.push({
        coreStart,
        coreEnd,
        windowStart: Math.max(rangeStart, coreStart - overlapMilliseconds),
        windowEnd: Math.min(rangeEnd, coreEnd + overlapMilliseconds),
      })
    }
    return chunks
  })
}

async function transcribe(request, response, fromYouTube) {
  const size = Number(request.headers['content-length'])
  const contentType = fromYouTube ? 'application/json' : 'application/octet-stream'
  if (request.headers['content-type'] !== contentType) {
    return send(response, 415, { error: 'Send the request as ' + contentType + '.' })
  }

  if (!Number.isSafeInteger(size) || size < 1) {
    return send(response, 400, { error: 'Send a nonempty request with a Content-Length header.' })
  }

  if (size > (fromYouTube ? maxVideoRequestBytes : maxUploadBytes)) {
    return send(response, 413, { error: fromYouTube ? 'The video request is too large.' : 'Choose a file up to 512 MiB.' })
  }

  if (busy) {
    return send(response, 409, { error: 'A clip is already being transcribed. Try again when it finishes.' })
  }

  busy = true
  const controller = new AbortController()
  response.on('close', () => {
    if (!response.writableEnded) controller.abort()
  })

  let workDir
  let stage = 'request'

  try {
    let videoId
    if (fromYouTube) {
      let body = ''
      for await (const chunk of request) body += chunk.toString('utf8')
      try {
        videoId = JSON.parse(body)?.videoId
      } catch {
        return send(response, 400, { error: 'Send a valid JSON video request.' })
      }
      if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        return send(response, 400, { error: 'Choose a valid YouTube video.' })
      }
    }

    stage = 'model'
    await access(modelPath, constants.R_OK)
    stage = 'upload'
    workDir = await mkdtemp(join(tmpdir(), 'yt-transcribe-'))
    let input = join(workDir, 'input.media')
    const audio = join(workDir, 'audio.wav')
    const options = { signal: controller.signal, timeout: 30_000 }
    if (videoId) {
      stage = 'yt-dlp'
      const { stdout } = await run('yt-dlp', [
        '--ignore-config', '--no-playlist', '--no-simulate',
        '--format', 'bestaudio/best', '--max-filesize', String(maxUploadBytes),
        '--match-filters', 'duration <= ' + maxAudioSeconds + ' & !is_live',
        '--socket-timeout', '10', '--retries', '1', '--fragment-retries', '1',
        '--output', join(workDir, 'source.%(ext)s'), '--print', 'after_move:filepath',
        '--', 'https://www.youtube.com/watch?v=' + videoId,
      ], { ...options, timeout: 10 * 60_000 })
      const downloaded = stdout.trim()
      if (!downloaded) {
        return send(response, 422, { error: 'Choose an available, non-live YouTube video up to 4 hours with audio up to 512 MiB.' })
      }

      input = resolve(downloaded)
      if (dirname(input) !== workDir) throw new Error('Unexpected download path')
      const media = await stat(input)
      if (!media.isFile() || media.size > maxUploadBytes) {
        return send(response, 422, { error: 'Choose a YouTube video with audio up to 512 MiB.' })
      }
    } else {
      await pipeline(request, createWriteStream(input, { mode: 0o600 }), { signal: controller.signal })
    }

    stage = 'ffmpeg'
    await run('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file',
      '-format_whitelist', 'mov,mp3,wav,aiff,matroska,webm,ogg,flac,aac',
      '-i', input, '-map', '0:a:0', '-vn', '-t', String(maxAudioSeconds + 1),
      '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', audio,
    ], { ...options, timeout: 2 * 60_000 })

    stage = 'ffprobe'
    const { stdout } = await run('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio,
    ], options)
    const duration = Number(stdout.trim())
    if (!Number.isFinite(duration) || duration <= 0) {
      return send(response, 422, { error: 'This clip has no usable audio.' })
    }

    if (duration > maxAudioSeconds) {
      return send(response, 422, { error: 'Choose a clip with up to 4 hours of audio.' })
    }

    const durationMs = Math.round(duration * 1000)
    let silenceLog = ''
    if (durationMs > chunkMilliseconds) {
      // Split at sustained near-silence without losing the source timeline.
      stage = 'ffmpeg'
      const { stderr } = await run('ffmpeg', [
        '-nostdin', '-hide_banner', '-nostats', '-i', audio,
        '-af', 'silencedetect=noise=-60dB:d=8', '-f', 'null', '-',
      ], { ...options, timeout: 2 * 60_000 })
      silenceLog = stderr
    }

    const segments = []
    const lastByText = new Map()
    let language

    for (const { coreStart, coreEnd, windowStart, windowEnd } of planChunks(durationMs, silenceLog)) {
      let chunk = audio

      if (windowStart > 0 || windowEnd < durationMs) {
        stage = 'ffmpeg'
        chunk = join(workDir, 'chunk.wav')
        await run('ffmpeg', [
          '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
          '-ss', (windowStart / 1000).toFixed(3), '-i', audio,
          '-t', ((windowEnd - windowStart) / 1000).toFixed(3), '-c:a', 'pcm_s16le', chunk,
        ], options)
      }

      stage = 'whisper-cli'
      const output = join(workDir, 'transcript-' + coreStart)
      await run('whisper-cli', [
        '-m', modelPath, '-f', chunk, '-l', 'auto', '-np', '-oj', '-of', output,
      ], { ...options, timeout: 10 * 60_000 })

      const transcript = JSON.parse(await readFile(output + '.json', 'utf8'))
      language ??= transcript.result.language

      for (const { offsets, text } of transcript.transcription) {
        const startMs = Math.min(windowEnd, windowStart + Math.max(0, offsets.from))
        const endMs = Math.min(windowEnd, windowStart + Math.max(offsets.from, offsets.to, 0))
        const midpoint = (startMs + endMs) / 2
        // The extra audio supplies context. Each segment belongs to the core window containing its midpoint.
        if (midpoint < coreStart || (midpoint >= coreEnd && windowEnd > coreEnd)) continue

        const content = text.trim()
        if (!content) continue
        const key = content.toLowerCase().replace(/\s+/g, ' ')
        const previous = lastByText.get(key)
        if (previous && previous.coreStart !== coreStart && startMs < previous.segment.endMs && previous.segment.startMs < endMs) {
          previous.segment.startMs = Math.min(previous.segment.startMs, startMs)
          previous.segment.endMs = Math.max(previous.segment.endMs, endMs)
          continue
        }

        const segment = { startMs, endMs, text: content }
        segments.push(segment)
        lastByText.set(key, { coreStart, segment })
      }
    }

    segments.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
    return send(response, 200, { language: language ?? null, segments })
  } catch (error) {
    if (controller.signal.aborted || response.destroyed) return

    if (stage === 'model') {
      return send(response, 503, { error: 'Whisper model unavailable. Set WHISPER_MODEL to a readable model file.' })
    }

    if (error.code === 'ENOENT' && error.path === stage) {
      return send(response, 503, { error: stage + ' is unavailable. Check that it is installed and on PATH.' })
    }

    if (error.killed) {
      return send(response, 504, { error: stage + ' timed out. Try a shorter clip.' })
    }

    if (stage === 'yt-dlp') {
      return send(response, 422, { error: 'YouTube audio could not be downloaded. Try a different permitted video or a local clip.' })
    }

    if (stage === 'ffmpeg') {
      return send(response, 422, { error: 'FFmpeg could not read the audio. Try an MP4, WAV or MP3 with a readable audio track.' })
    }

    console.error('Transcription failed during ' + stage)
    return send(response, 500, { error: 'Transcription failed during ' + stage + '.' })
  } finally {
    try {
      if (workDir) await rm(workDir, { recursive: true, force: true })
    } catch {
      console.error('Could not remove temporary transcription files.')
    } finally {
      busy = false
    }
  }
}

const server = createServer({ requestTimeout: 60_000 }, async (request, response) => {
  const boundPort = server.address().port
  const host = request.headers.host
  const origin = request.headers.origin
  const localHosts = ['127.0.0.1:' + boundPort, 'localhost:' + boundPort]

  if (!localHosts.includes(host) || (origin && origin !== 'http://' + host)) {
    return send(response, 403, { error: 'Only local requests are supported.' })
  }

  const fromYouTube = request.url === '/api/transcribe/youtube'
  if (request.method === 'POST' && (fromYouTube || request.url === '/api/transcribe')) {
    return transcribe(request, response, fromYouTube)
  }

  return send(response, 404, { error: 'Endpoint not found.' })
})

server.listen(port, '127.0.0.1', () => {
  console.log('Transcription API listening on http://127.0.0.1:' + server.address().port)
})
