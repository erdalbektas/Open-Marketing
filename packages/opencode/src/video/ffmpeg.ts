import { exec } from "child_process"
import { promisify } from "util"
import { Log } from "../util/log"

const execAsync = promisify(exec)
const log = Log.create({ service: "video.ffmpeg" })

export namespace FFmpeg {
  let cachedPath: string | null = null

  export async function find(): Promise<string | null> {
    if (cachedPath) return cachedPath

    const candidates = ["ffmpeg", "/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg", "/usr/bin/ffmpeg"]

    for (const candidate of candidates) {
      try {
        await execAsync(candidate + " -version", { timeout: 5000 })
        cachedPath = candidate
        log.info("found", { path: candidate })
        return candidate
      } catch {
        continue
      }
    }

    log.warn("not found")
    return null
  }

  export async function isAvailable(): Promise<boolean> {
    const path = await find()
    return path !== null
  }

  export async function getVersion(): Promise<string | null> {
    const path = await find()
    if (!path) return null

    try {
      const { stdout } = await execAsync(path + " -version", { timeout: 5000 })
      const match = stdout.match(/ffmpeg version ([^\s]+)/)
      return match ? match[1] : null
    } catch {
      return null
    }
  }

  export async function installInstructions(): Promise<string> {
    if (process.platform === "darwin") {
      return "Run: brew install ffmpeg"
    } else if (process.platform === "linux") {
      return "Run: sudo apt install ffmpeg"
    } else if (process.platform === "win32") {
      return "Download from: https://ffmpeg.org/download.html"
    }
    return "Download from: https://ffmpeg.org/download.html"
  }

  export async function concat(inputFiles: string[], outputPath: string): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const inputArgs = inputFiles.map((f) => `-i "${f}"`).join(" ")
      const filterComplex =
        inputFiles.length > 1
          ? `-filter_complex "${inputFiles.map((_, i) => `[${i}:v]`).join("")}concat=n=${inputFiles.length}:v=1:a=0[outv]"`
          : ""

      const command = `${ffmpeg} -y ${inputArgs} ${filterComplex} -c:v libx264 -pix_fmt yuv420p "${outputPath}"`

      await execAsync(command, { timeout: 300000 })
      log.info("concat complete", { outputPath })
      return true
    } catch (e) {
      log.error("concat failed", { error: e })
      return false
    }
  }

  export async function trim(
    inputPath: string,
    outputPath: string,
    startTime: number,
    duration: number,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -ss ${startTime} -t ${duration} -c copy "${outputPath}"`
      await execAsync(command, { timeout: 60000 })
      log.info("trim complete", { outputPath, startTime, duration })
      return true
    } catch (e) {
      log.error("trim failed", { error: e })
      return false
    }
  }

  export async function extractFrame(inputPath: string, outputPath: string, timestamp?: number): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const timeArg = timestamp !== undefined ? `-ss ${timestamp}` : "-ss 00:00:00"
      const command = `${ffmpeg} -y ${timeArg} -i "${inputPath}" -vframes 1 -q:v 2 "${outputPath}"`
      await execAsync(command, { timeout: 30000 })
      log.info("frame extracted", { outputPath })
      return true
    } catch (e) {
      log.error("frame extraction failed", { error: e })
      return false
    }
  }

  export async function getDuration(inputPath: string): Promise<number | null> {
    const ffprobe = await findProbe()
    if (!ffprobe) return null

    try {
      const command = `${ffprobe} -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${inputPath}"`
      const { stdout } = await execAsync(command, { timeout: 10000 })
      return parseFloat(stdout.trim())
    } catch {
      return null
    }
  }

  export async function getMetadata(
    inputPath: string,
  ): Promise<{ width?: number; height?: number; duration?: number; fps?: number } | null> {
    const ffprobe = await findProbe()
    if (!ffprobe) return null

    try {
      const command = `${ffprobe} -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -of csv=p=0 "${inputPath}"`
      const { stdout } = await execAsync(command, { timeout: 10000 })

      const parts = stdout.trim().split(",")
      if (parts.length >= 2) {
        const width = parseInt(parts[0])
        const height = parseInt(parts[1])
        const fps = parts[2] ? eval(parts[2]) : undefined

        const duration = await getDuration(inputPath)

        return { width, height, duration: duration ?? undefined, fps }
      }
      return null
    } catch {
      return null
    }
  }

  async function findProbe(): Promise<string | null> {
    const ffmpegPath = await find()
    if (!ffmpegPath) return null
    return ffmpegPath.replace("ffmpeg", "ffprobe")
  }

  export async function resize(inputPath: string, outputPath: string, width: number, height: number): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -vf scale=${width}:${height} -c:a copy "${outputPath}"`
      await execAsync(command, { timeout: 120000 })
      log.info("resize complete", { outputPath, width, height })
      return true
    } catch (e) {
      log.error("resize failed", { error: e })
      return false
    }
  }

  export async function addAudio(inputPath: string, audioPath: string, outputPath: string): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -i "${audioPath}" -c:v copy -c:a aac -shortest "${outputPath}"`
      await execAsync(command, { timeout: 300000 })
      log.info("audio added", { outputPath })
      return true
    } catch (e) {
      log.error("add audio failed", { error: e })
      return false
    }
  }

  export async function convert(inputPath: string, outputPath: string, format: string): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -c:v libx264 -pix_fmt yuv420p "${outputPath}"`
      await execAsync(command, { timeout: 300000 })
      log.info("convert complete", { outputPath, format })
      return true
    } catch (e) {
      log.error("convert failed", { error: e })
      return false
    }
  }

  export async function changeSpeed(inputPath: string, outputPath: string, speed: number): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -filter:v "setpts=${1 / speed}*PTS" -filter:a "atempo=${speed}" "${outputPath}"`
      await execAsync(command, { timeout: 300000 })
      log.info("speed changed", { outputPath, speed })
      return true
    } catch (e) {
      log.error("speed change failed", { error: e })
      return false
    }
  }

  export async function addTransition(
    input1: string,
    input2: string,
    outputPath: string,
    transition: string,
    duration: number,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    let filter: string
    if (transition === "fade" || transition === "dissolve") {
      filter = `xfade=transition=fade:duration=${duration}:offset=0,format=yuv420p`
    } else if (transition === "wipe") {
      filter = `xfade=transition=wipeleft:duration=${duration}:offset=0,format=yuv420p`
    } else {
      filter = `xfade=transition=fade:duration=${duration}:offset=0,format=yuv420p`
    }

    try {
      const command = `${ffmpeg} -y -i "${input1}" -i "${input2}" -filter_complex "${filter}" "${outputPath}"`
      await execAsync(command, { timeout: 120000 })
      log.info("transition added", { outputPath, transition })
      return true
    } catch (e) {
      log.error("transition failed", { error: e })
      return false
    }
  }

  export async function addAudioWithVolume(
    inputPath: string,
    audioPath: string,
    outputPath: string,
    volume: number,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -i "${audioPath}" -filter_complex "[1:a]volume=${volume}[a1];[0:a][a1]amix=inputs=2:duration=first[aout]" -map 0:v -map "[aout]" -c:v copy -c:a aac "${outputPath}"`
      await execAsync(command, { timeout: 300000 })
      log.info("audio with volume added", { outputPath, volume })
      return true
    } catch (e) {
      log.error("add audio with volume failed", { error: e })
      return false
    }
  }

  export async function generateGif(
    inputPath: string,
    outputPath: string,
    fps: number = 15,
    width: number = 480,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -vf "fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -loop 0 "${outputPath}"`
      await execAsync(command, { timeout: 180000 })
      log.info("gif generated", { outputPath })
      return true
    } catch (e) {
      log.error("gif generation failed", { error: e })
      return false
    }
  }

  export async function addWatermark(
    inputPath: string,
    watermarkPath: string,
    outputPath: string,
    position: string = "bottom-right",
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    let overlay: string
    switch (position) {
      case "top-left":
        overlay = "10:10"
        break
      case "top-right":
        overlay = "W-w-10:10"
        break
      case "bottom-left":
        overlay = "10:H-h-10"
        break
      case "bottom-right":
        overlay = "W-w-10:H-h-10"
        break
      default:
        overlay = "W-w-10:H-h-10"
    }

    try {
      const command = `${ffmpeg} -y -i "${inputPath}" -i "${watermarkPath}" -filter_complex "overlay=${overlay}" "${outputPath}"`
      await execAsync(command, { timeout: 180000 })
      log.info("watermark added", { outputPath, position })
      return true
    } catch (e) {
      log.error("watermark failed", { error: e })
      return false
    }
  }

  export interface ColorGradeOptions {
    preset?: "cinematic" | "vintage" | "warm" | "cool" | "desaturated" | "high-contrast" | "film-noir"
    brightness?: number
    contrast?: number
    saturation?: number
    gamma?: number
    temperature?: number
    tint?: number
    lutPath?: string
  }

  export async function applyColorGrade(
    inputPath: string,
    outputPath: string,
    options: ColorGradeOptions,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      let filterParts: string[] = []

      if (options.lutPath) {
        filterParts.push(`lut3d="${options.lutPath}"`)
      }

      if (options.brightness !== undefined) {
        filterParts.push(`eq=brightness=${options.brightness}`)
      }

      if (options.contrast !== undefined) {
        filterParts.push(`eq=contrast=${options.contrast}`)
      }

      if (options.saturation !== undefined) {
        filterParts.push(`eq=saturation=${options.saturation}`)
      }

      if (options.gamma !== undefined) {
        filterParts.push(`eq=gamma=${options.gamma}`)
      }

      if (options.temperature !== undefined || options.tint !== undefined) {
        const temp = options.temperature ?? 0
        const tint = options.tint ?? 0
        filterParts.push(`colorbalance=rs=${temp * 0.1}:gs=${tint * 0.1}:bs=${-temp * 0.1}`)
      }

      if (options.preset && !options.lutPath) {
        switch (options.preset) {
          case "cinematic":
            filterParts = ["eq=contrast=1.1:saturation=0.9:gamma=0.95", "colorbalance=rs=-0.05:bs=0.1"]
            break
          case "vintage":
            filterParts = ["eq=saturation=0.8:gamma=1.1", "colorbalance=rs=0.1:bs=-0.1"]
            break
          case "warm":
            filterParts = ["colorbalance=rs=0.15:bs=-0.1"]
            break
          case "cool":
            filterParts = ["colorbalance=rs=-0.1:bs=0.15"]
            break
          case "desaturated":
            filterParts = ["eq=saturation=0.5"]
            break
          case "high-contrast":
            filterParts = ["eq=contrast=1.3:saturation=1.1"]
            break
          case "film-noir":
            filterParts = ["eq=contrast=1.2:saturation=0.3:gamma=0.8", "colorbalance=rs=0.05:gs=0:bs=-0.05"]
            break
        }
      }

      if (filterParts.length === 0) {
        log.warn("no color grading options provided, copying video")
        return await convert(inputPath, outputPath, "mp4")
      }

      const filterComplex = filterParts.join(",")

      if (options.preset === "cinematic" || filterParts.length > 1) {
        const command = `${ffmpeg} -y -i "${inputPath}" -vf "${filterComplex}" -c:a copy "${outputPath}"`
        await execAsync(command, { timeout: 180000 })
      } else {
        const command = `${ffmpeg} -y -i "${inputPath}" -vf "${filterParts[0]}" -c:a copy "${outputPath}"`
        await execAsync(command, { timeout: 180000 })
      }

      log.info("color grade applied", { outputPath, preset: options.preset })
      return true
    } catch (e) {
      log.error("color grade failed", { error: e })
      return false
    }
  }

  export interface TextOverlayOptions {
    text: string
    font?: string
    fontSize?: number
    fontColor?: string
    x?: string
    y?: string
    timing?: {
      start: number
      duration: number
    }
    backgroundColor?: string
    backgroundOpacity?: number
    box?: boolean
    boxPadding?: number
    boxMargin?: number
    shadow?: boolean
    shadowColor?: string
    shadowX?: number
    shadowY?: number
    outline?: boolean
    outlineColor?: string
    outlineWidth?: number
  }

  export async function overlayText(
    inputPath: string,
    outputPath: string,
    options: TextOverlayOptions,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const font = options.font ?? "Sans"
      const fontSize = options.fontSize ?? 48
      const fontColor = options.fontColor ?? "white"
      const x = options.x ?? "(w-text_w)/2"
      const y = options.y ?? "(h-text_h)/2"
      const boxPadding = options.boxPadding ?? 10
      const boxMargin = options.boxMargin ?? 10
      const backgroundOpacity = options.backgroundOpacity ?? 0.7

      let drawText = `drawtext=text='${options.text}':fontfile=/System/Library/Fonts/${font}.ttf:fontsize=${fontSize}:fontcolor=${fontColor}`

      if (options.box) {
        const boxColor = options.backgroundColor ?? "black"
        drawText += `:box=1:boxcolor=${boxColor}@${backgroundOpacity}:boxborderw=${boxPadding}`
      }

      if (options.shadow) {
        const sc = options.shadowColor ?? "black"
        const sx = options.shadowX ?? 2
        const sy = options.shadowY ?? 2
        drawText += `:shadowx=${sx}:shadowy=${sy}:shadowcolor=${sc}`
      }

      if (options.outline) {
        const oc = options.outlineColor ?? "black"
        const ow = options.outlineWidth ?? 2
        drawText += `:borderw=${ow}:bordercolor=${oc}`
      }

      if (options.timing) {
        const start = options.timing.start
        const duration = options.timing.duration
        drawText += `:enable='between(t,${start},${start + duration})'`
      }

      drawText += `:x=${x}:y=${y}`

      const command = `${ffmpeg} -y -i "${inputPath}" -vf "${drawText}" -c:a copy "${outputPath}"`
      await execAsync(command, { timeout: 180000 })

      log.info("text overlaid", { outputPath, text: options.text.substring(0, 30) })
      return true
    } catch (e) {
      log.error("text overlay failed", { error: e })
      return false
    }
  }

  export async function overlayMultipleTexts(
    inputPath: string,
    outputPath: string,
    texts: TextOverlayOptions[],
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    try {
      const drawtexts: string[] = []

      for (let i = 0; i < texts.length; i++) {
        const opt = texts[i]
        const font = opt.font ?? "Sans"
        const fontSize = opt.fontSize ?? 48
        const fontColor = opt.fontColor ?? "white"
        const x = opt.x ?? "(w-text_w)/2"
        const y = opt.y ?? "(h-text_h)/2"

        let dt = `drawtext=text='${opt.text}':fontfile=/System/Library/Fonts/${font}.ttf:fontsize=${fontSize}:fontcolor=${fontColor}:x=${x}:y=${y}`

        if (opt.box) {
          const boxColor = opt.backgroundColor ?? "black"
          dt += `:box=1:boxcolor=${boxColor}@${opt.backgroundOpacity ?? 0.7}:boxborderw=${opt.boxPadding ?? 10}`
        }

        if (opt.timing) {
          const start = opt.timing.start
          const duration = opt.timing.duration
          dt += `:enable='between(t,${start},${start + duration})'`
        }

        drawtexts.push(dt)
      }

      const filterComplex = drawtexts.join(",")
      const command = `${ffmpeg} -y -i "${inputPath}" -vf "${filterComplex}" -c:a copy "${outputPath}"`
      await execAsync(command, { timeout: 180000 })

      log.info("multiple texts overlaid", { outputPath, count: texts.length })
      return true
    } catch (e) {
      log.error("multiple text overlay failed", { error: e })
      return false
    }
  }

  export type ExportPreset =
    | "instagram-feed"
    | "instagram-reels"
    | "instagram-stories"
    | "youtube-short"
    | "youtube-video"
    | "tiktok"
    | "twitter-x"
    | "facebook"
    | "linkedin"
    | "youtube-premium"
    | "web-optimized"
    | "archive"

  export interface ExportOptions {
    preset?: ExportPreset
    format?: "mp4" | "webm" | "mov"
    codec?: "h264" | "h265" | "vp9" | "av1"
    bitrate?: string
    crf?: number
    resolution?: { width: number; height: number }
    fps?: number
    audioCodec?: "aac" | "opus" | "mp3"
    audioBitrate?: string
  }

  const EXPORT_PRESETS: Record<
    ExportPreset,
    {
      description: string
      aspectRatio: string
      resolution: { width: number; height: number }
      codec: string
      bitrate: string
      crf: number
      fps: number
      audioCodec: string
      audioBitrate: string
      maxDuration?: number
    }
  > = {
    "instagram-feed": {
      description: "Square 1:1 for Instagram feed",
      aspectRatio: "1:1",
      resolution: { width: 1080, height: 1080 },
      codec: "libx264",
      bitrate: "3500k",
      crf: 23,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "128k",
    },
    "instagram-reels": {
      description: "Vertical 9:16 for Instagram Reels",
      aspectRatio: "9:16",
      resolution: { width: 1080, height: 1920 },
      codec: "libx264",
      bitrate: "3500k",
      crf: 23,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "128k",
      maxDuration: 90,
    },
    "instagram-stories": {
      description: "Vertical 9:16 for Instagram Stories",
      aspectRatio: "9:16",
      resolution: { width: 1080, height: 1920 },
      codec: "libx264",
      bitrate: "3500k",
      crf: 23,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "128k",
      maxDuration: 15,
    },
    "youtube-short": {
      description: "Vertical 9:16 for YouTube Shorts",
      aspectRatio: "9:16",
      resolution: { width: 1080, height: 1920 },
      codec: "libx264",
      bitrate: "5000k",
      crf: 20,
      fps: 60,
      audioCodec: "aac",
      audioBitrate: "192k",
      maxDuration: 60,
    },
    "youtube-video": {
      description: "Standard 16:9 for YouTube videos",
      aspectRatio: "16:9",
      resolution: { width: 1920, height: 1080 },
      codec: "libx264",
      bitrate: "8000k",
      crf: 18,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "192k",
    },
    tiktok: {
      description: "Vertical 9:16 optimized for TikTok",
      aspectRatio: "9:16",
      resolution: { width: 1080, height: 1920 },
      codec: "libx264",
      bitrate: "4000k",
      crf: 22,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "128k",
      maxDuration: 180,
    },
    "twitter-x": {
      description: "Twitter/X video upload",
      aspectRatio: "16:9",
      resolution: { width: 1280, height: 720 },
      codec: "libx264",
      bitrate: "5000k",
      crf: 20,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "128k",
      maxDuration: 140,
    },
    facebook: {
      description: "Facebook video upload",
      aspectRatio: "16:9",
      resolution: { width: 1920, height: 1080 },
      codec: "libx264",
      bitrate: "8000k",
      crf: 18,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "192k",
    },
    linkedin: {
      description: "LinkedIn professional video",
      aspectRatio: "16:9",
      resolution: { width: 1920, height: 1080 },
      codec: "libx264",
      bitrate: "6000k",
      crf: 18,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "192k",
      maxDuration: 600,
    },
    "youtube-premium": {
      description: "High quality for YouTube Premium/4K",
      aspectRatio: "16:9",
      resolution: { width: 3840, height: 2160 },
      codec: "libx265",
      bitrate: "20000k",
      crf: 20,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "256k",
    },
    "web-optimized": {
      description: "Web-optimized for fast loading",
      aspectRatio: "16:9",
      resolution: { width: 1280, height: 720 },
      codec: "libx264",
      bitrate: "2500k",
      crf: 25,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "96k",
    },
    archive: {
      description: "High quality archive master",
      aspectRatio: "16:9",
      resolution: { width: 1920, height: 1080 },
      codec: "libx264",
      bitrate: "15000k",
      crf: 15,
      fps: 30,
      audioCodec: "aac",
      audioBitrate: "320k",
    },
  }

  export function getPresetInfo(preset: ExportPreset) {
    return EXPORT_PRESETS[preset]
  }

  export function listPresets() {
    return Object.entries(EXPORT_PRESETS).map(([key, value]) => ({
      id: key,
      ...value,
    }))
  }

  export async function exportWithPreset(
    inputPath: string,
    outputPath: string,
    options: ExportOptions,
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    const preset = options.preset ? EXPORT_PRESETS[options.preset] : null
    const codec = options.codec ?? (preset ? (preset.codec === "libx265" ? "hevc" : "h264") : "h264")
    const bitrate = options.bitrate ?? preset?.bitrate ?? "5000k"
    const crf = options.crf ?? preset?.crf ?? 23
    const fps = options.fps ?? preset?.fps ?? 30
    const audioCodec = options.audioCodec ?? preset?.audioCodec ?? "aac"
    const audioBitrate = options.audioBitrate ?? preset?.audioBitrate ?? "128k"
    const format = options.format ?? "mp4"

    const resolution = options.resolution ?? preset?.resolution ?? { width: 1920, height: 1080 }

    try {
      let command = `${ffmpeg} -y -i "${inputPath}"`

      if (options.resolution || preset) {
        command += ` -vf "scale=${resolution.width}:${resolution.height}:force_original_aspect_ratio=decrease,pad=${resolution.width}:${resolution.height}:(ow-iw)/2:(oh-ih)/2:black"`
      }

      if (options.fps || preset) {
        command += ` -r ${fps}`
      }

      if (codec === "h264") {
        command += ` -c:v libx264 -b:v ${bitrate} -crf ${crf}`
      } else if (codec === "h265" || codec === "hevc") {
        command += ` -c:v libx265 -b:v ${bitrate} -crf ${crf}`
      } else if (codec === "vp9") {
        command += ` -c:v libvpx-vp9 -b:v ${bitrate} -crf ${crf} -row-mt 1`
      } else if (codec === "av1") {
        command += ` -c:v libaom-av1 -b:v ${bitrate} -crf ${crf} -cpu-used 4`
      }

      command += ` -c:a ${audioCodec} -b:a ${audioBitrate}`

      if (format === "webm") {
        command = command.replace("aac", "libopus").replace("-b:a", "-b:a")
      }

      command += ` -movflags +faststart -pix_fmt yuv420p "${outputPath}"`

      await execAsync(command, { timeout: 600000 })
      log.info("export with preset complete", { outputPath, preset: options.preset })
      return true
    } catch (e) {
      log.error("export with preset failed", { error: e })
      return false
    }
  }

  export async function exportWithWatermarkAndPreset(
    inputPath: string,
    outputPath: string,
    options: ExportOptions & { watermarkPath?: string; watermarkPosition?: string },
  ): Promise<boolean> {
    const ffmpeg = await find()
    if (!ffmpeg) {
      log.error("ffmpeg not available")
      return false
    }

    const preset = options.preset ? EXPORT_PRESETS[options.preset] : null
    const resolution = options.resolution ?? preset?.resolution ?? { width: 1920, height: 1080 }
    const fps = options.fps ?? preset?.fps ?? 30

    try {
      let filters: string[] = []

      if (options.resolution || preset) {
        filters.push(
          `scale=${resolution.width}:${resolution.height}:force_original_aspect_ratio=decrease,pad=${resolution.width}:${resolution.height}:(ow-iw)/2:(oh-ih)/2:black`,
        )
      }

      if (options.watermarkPath) {
        let overlay = "overlay=10:10"
        if (options.watermarkPosition === "top-right") overlay = "overlay=W-w-10:10"
        if (options.watermarkPosition === "bottom-left") overlay = "overlay=10:H-h-10"
        if (options.watermarkPosition === "bottom-right") overlay = "overlay=W-w-10:H-h-10"
        filters.push(`movie=${options.watermarkPath},${overlay}`)
      }

      let command = `${ffmpeg} -y -i "${inputPath}"`
      if (options.watermarkPath) command += ` -i "${options.watermarkPath}"`

      const filterStr = filters.join(",")

      if (options.watermarkPath && filters.length > 1) {
        command += ` -filter_complex "${filterStr}"`
      } else if (filters.length > 0) {
        command += ` -vf "${filterStr}"`
      }

      command += ` -r ${fps} -c:v libx264 -preset medium -crf ${options.crf ?? preset?.crf ?? 23} -c:a aac -b:a ${preset?.audioBitrate ?? "128k"} -movflags +faststart -pix_fmt yuv420p "${outputPath}"`

      await execAsync(command, { timeout: 600000 })
      log.info("export with watermark and preset complete", { outputPath })
      return true
    } catch (e) {
      log.error("export with watermark and preset failed", { error: e })
      return false
    }
  }
}
