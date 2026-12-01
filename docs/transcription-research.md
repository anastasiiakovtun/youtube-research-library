# Choosing a transcription engine

Decision for the local YouTube Research Library · 1 December 2026

## Start with Whisper on the Mac

Use **multilingual Whisper Small Q5 (`small-q5_1`) via `whisper.cpp`** for the first implementation. The initial test machine is an Apple M2 with 8 GB of unified memory and `whisper-cli` already installed. This gives the local backend a single command that produces JSON with timed segments for editable notes. `whisper.cpp` supports Apple Silicon Metal. [whisper.cpp](https://github.com/ggml-org/whisper.cpp) · [CLI output options](https://github.com/ggml-org/whisper.cpp/blob/master/examples/cli/cli.cpp)

| Local candidate | Why try it |
| --- | --- |
| **Whisper Small Q5** | Start with the multilingual 181 MiB `small-q5_1` checkpoint for a small download. The standard multilingual Small checkpoint is 466 MiB. These figures describe weight files. [Whisper model catalog](https://huggingface.co/ggerganov/whisper.cpp/blob/main/README.md) |
| **Whisper Large v3 Turbo Q5** | Test next through the same CLI. Its `large-v3-turbo-q5_0` weights are 547 MiB. Choose it if its transcripts improve enough to justify the measured runtime and memory on this Mac. [Whisper model catalog](https://huggingface.co/ggerganov/whisper.cpp/blob/main/README.md) |
| **Parakeet TDT 0.6B v3 via MLX Audio** | A second local engine to try if throughput or word-level timing becomes important. It supports English, French and Dutch among 25 supported languages. MLX Audio offers JSON output on Apple Silicon. [NVIDIA model card](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) · [MLX Audio](https://github.com/Neywa-Labs/mlx-audio#parakeet-multilingual-stt) |

## What the non-streaming leaderboard tells us

Artificial Analysis's FAQ lists **Fun-Realtime-ASR-preview** at **1.73% word error rate (WER)** overall and **Salesforce SOV-Transcribe-1** at **2.28%** among open-weight models. SOV's reference checkpoint has 26.6B total parameters in predominantly BF16, which makes the reference model impractical for this 8 GB machine. [Artificial Analysis leaderboard](https://artificialanalysis.ai/speech-to-text/non-streaming) · [Salesforce model card](https://huggingface.co/salesforce-sovereign-intelligence/SOV-Transcribe-1)

| Hosted benchmark entry | AA-WER | Estimated USD per 1,000 audio minutes |
| --- | ---: | ---: |
| ElevenLabs Scribe v3 | 1.95% | $3.33 |
| DeepInfra Nemotron 3.5 Transcribe | 3.42% | $2.00 |
| Together AI Parakeet TDT 0.6B v3 | 4.55% | $1.50 |
| Groq Whisper Large v3 Turbo | 4.62% | $0.67 |

These are provider-specific leaderboard figures checked on 1 December 2026. Artificial Analysis reports **2.81%** for Nemotron in its open-weight ranking separately. Its WER index draws from voice-agent conversations, parliamentary speech and earnings calls. Its hosted speed metric measures audio duration divided by API response time, including network latency. Benchmark timestamp accuracy and local latency directly. [Artificial Analysis leaderboard](https://artificialanalysis.ai/speech-to-text/non-streaming) · [Methodology](https://artificialanalysis.ai/methodology/speech-to-text)

**Hosted comparison.** Try Scribe v3 with a clip cleared for upload. Its batch API supports word timestamps and optional speaker labels. Use it as a comparison for quality and timing. [ElevenLabs API](https://elevenlabs.io/docs/api-reference/speech-to-text/convert)

## Where Nemotron fits

Nemotron 3.5 Transcribe supports optional speaker-attributed word timestamps and has BF16, FP8 and NVFP4 variants. Its published IQ4_NL GGUF decoder is 19.0 GiB, with a required 1.6 GiB audio encoder. Try the playground for a short clip if useful. DFlash2 is its optional decoding accelerator. The similarly named Lightning 30B-A3B DFlash pairs with a different target model. [NVIDIA research](https://research.nvidia.com/labs/nemotron/NVIDIA-Nemotron-3.5-Transcribe/) · [GGUF files](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Transcribe-30B-A4B-GGUF) · [Playground](https://build.nvidia.com/nvidia/nemotron-transcribe/playground) · [Lightning DFlash model card](https://huggingface.co/nvidia/NVIDIA-Nemotron-3.5-Lightning-30B-A3B-NVFP4-DFlash)

## First app benchmark

1. Run Small Q5 and Turbo Q5 on the same permitted 16 kHz mono audio. Start with one short tutorial and one podcast excerpt with multiple speakers. Add the expected languages and one 45–60 minute recording before choosing a default for longer runs.
2. Compare against hand-corrected text and record WER, errors on names and numbers, elapsed processing time and peak memory usage. Check timestamps near the beginning, middle and end against the original video.
3. Keep the model that preserves reliable evidence links and produces useful transcripts within the Mac's resource budget. Store segment IDs and start and end times in milliseconds so notes can point back to the original audio.

This decision is based on documentation and published benchmarks. Local transcription accuracy and performance remain to be measured.
