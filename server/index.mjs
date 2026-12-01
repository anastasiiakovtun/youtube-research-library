import { execFile } from 'node:child_process'
import { constants, createWriteStream } from 'node:fs'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const maxUploadBytes = 25 * 1024 * 1024
const maxAudioSeconds = 60
const modelPath = process.env.WHISPER_MODEL || join(homedir(), 'Downloads', 'ggml-small-q5_1.bin')
const port = Number(process.env.PORT ?? 3001)
let busy = false

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(data))
}

async function transcribe(request, response) {
  const size = Number(request.headers['content-length'])
  if (request.headers['content-type'] !== 'application/octet-stream') {
    return send(response, 415, { error: 'Send a local audio or video file as application/octet-stream.' })
  }

  if (!Number.isSafeInteger(size) || size < 1) {
    return send(response, 400, { error: 'Send a nonempty file with a Content-Length header.' })
  }

  if (size > maxUploadBytes) {
    return send(response, 413, { error: 'Choose a file up to 25 MiB.' })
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
  let stage = 'model'

  try {
    await access(modelPath, constants.R_OK)
    stage = 'upload'
    workDir = await mkdtemp(join(tmpdir(), 'yt-transcribe-'))
    const input = join(workDir, 'input.media')
    const audio = join(workDir, 'audio.wav')
    const output = join(workDir, 'transcript')
    const options = { signal: controller.signal, timeout: 30_000 }
    await pipeline(request, createWriteStream(input, { mode: 0o600 }), { signal: controller.signal })

    stage = 'ffmpeg'
    await run('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'file',
      '-format_whitelist', 'mov,mp3,wav,aiff,matroska,webm,ogg,flac,aac',
      '-i', input, '-map', '0:a:0', '-vn', '-t', String(maxAudioSeconds + 1),
      '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', audio,
    ], options)

    stage = 'ffprobe'
    const { stdout } = await run('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio,
    ], options)
    const duration = Number(stdout.trim())
    if (!Number.isFinite(duration) || duration <= 0) {
      return send(response, 422, { error: 'This clip has no usable audio.' })
    }

    if (duration > maxAudioSeconds) {
      return send(response, 422, { error: 'Choose a clip with up to 60 seconds of audio.' })
    }

    stage = 'whisper-cli'
    await run('whisper-cli', [
      '-m', modelPath, '-f', audio, '-l', 'auto', '-np', '-oj', '-of', output,
    ], { ...options, timeout: 120_000 })

    const transcript = JSON.parse(await readFile(output + '.json', 'utf8'))
    const segments = transcript.transcription.map(({ offsets, text }) => ({
      startMs: offsets.from,
      endMs: offsets.to,
      text: text.trim(),
    }))

    return send(response, 200, { language: transcript.result.language, segments })
  } catch (error) {
    if (controller.signal.aborted || response.destroyed) return

    if (stage === 'model') {
      return send(response, 503, { error: 'Whisper model unavailable. Set WHISPER_MODEL to a readable model file.' })
    }

    if (error.code === 'ENOENT' && error.path === stage) {
      return send(response, 503, { error: stage + ' is unavailable. Check that it is installed and on PATH.' })
    }

    if (stage === 'ffmpeg') {
      return send(response, 422, { error: 'FFmpeg could not read the audio. Try a short MP4, WAV or MP3.' })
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

  if (request.method === 'POST' && request.url === '/api/transcribe') {
    return transcribe(request, response)
  }

  return send(response, 404, { error: 'Endpoint not found.' })
})

server.listen(port, '127.0.0.1', () => {
  console.log('Transcription API listening on http://127.0.0.1:' + server.address().port)
})
