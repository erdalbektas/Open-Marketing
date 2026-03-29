import { VideoStorage } from "./storage"
import { VideoProvider } from "./provider"
import { Log } from "../util/log"
import { Config } from "../config/config"
import { FFmpeg } from "./ffmpeg"
import { Provider } from "../provider/provider"
import { ModelID, ProviderID } from "../provider/schema"
import { generateObject } from "ai"
import z from "zod"
import crypto from "crypto"
import path from "path"

type Script = VideoStorage.Script
type Shot = VideoStorage.Shot
type Scene = VideoStorage.Scene
type VideoFragment = VideoStorage.VideoFragment

const log = Log.create({ service: "video.orchestrator" })

export class VideoOrchestrator {
  private projectId: string
  private abort: AbortSignal

  constructor(projectId: string, abort?: AbortSignal) {
    this.projectId = projectId
    this.abort = abort ?? new AbortController().signal
  }

  private async writeMarketingLog(action: string, status: "SUCCESS" | "ERROR", details: string) {
    const fs = await import("fs/promises")
    const logPath = path.join(process.cwd(), "marketing_pipeline.log")
    const timestamp = new Date().toISOString()
    const line = `[${timestamp}] [${status}] [Project: ${this.projectId}] Action: ${action} - ${details}\n`
    try {
      await fs.appendFile(logPath, line, { flag: "a" })
    } catch {
      // ignore
    }
  }

  async runPlan(userPrompt: string): Promise<Script> {
    log.info("running plan phase", { projectId: this.projectId, prompt: userPrompt })

    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const script = await this.llmGenerateScript(userPrompt, project.config.aspectRatio)
    await VideoStorage.updateScript(this.projectId, script)
    await this.writeMarketingLog("Plan Phase", "SUCCESS", `Script created: '${script.title}' with ${script.scenes.length} scenes.`)

    return script
  }

  async runBuild(script: Script): Promise<Shot[]> {
    log.info("running build phase", { projectId: this.projectId })

    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shots = await this.llmGenerateShots(script, project.config)
    await VideoStorage.updateShots(this.projectId, shots)
    await this.writeMarketingLog("Build Phase", "SUCCESS", `Generated ${shots.length} shots from script.`)

    return shots
  }

  async runExecute(shots: Shot[], concurrency: number = 3): Promise<VideoFragment[]> {
    log.info("running execute phase", { projectId: this.projectId, shotCount: shots.length, concurrency })

    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const fragments: VideoFragment[] = []
    const completedShots: Map<string, string> = new Map()

    for (let i = 0; i < shots.length; i += concurrency) {
      if (this.abort.aborted) break

      const batch = shots.slice(i, i + concurrency)
      const results = await Promise.all(batch.map((shot) => this.generateShotWithContinuity(shot, completedShots)))

      let order = fragments.length

      for (let j = 0; j < batch.length; j++) {
        const shot = batch[j]
        const result = results[j]

        if (result.status === "completed" && result.path) {
          let continuityFrame: string | undefined

          if (project.config.continuity) {
            continuityFrame = await this.extractLastFrame(result.path, shot.id)
            if (continuityFrame) {
              completedShots.set(shot.id, continuityFrame)
            }
          }

          const fragment: VideoFragment = {
            id: crypto.randomUUID(),
            shotId: shot.id,
            sceneId: shot.sceneId,
            path: result.path,
            duration: shot.duration,
            order: order++,
            continuityFrame,
          }

          await VideoStorage.addFragment(this.projectId, fragment)
          fragments.push(fragment)
        }

        if (result.status === "failed") {
          log.error("shot generation failed", { shotId: shot.id, error: result.error })
          await this.writeMarketingLog("Execute Phase", "ERROR", `Shot ${shot.id} generation failed: ${result.error}`)
        }
      }
    }

    await this.writeMarketingLog("Execute Phase", "SUCCESS", `Execution phase finished. Generated ${fragments.length} total fragments.`)
    return fragments
  }

  private async generateShotWithContinuity(
    shot: Shot,
    completedShots: Map<string, string>,
  ): Promise<{ status: string; path?: string; error?: string }> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) return { status: "failed", error: "Project not found" }

    const continuityFrame = completedShots.get(shot.id) ?? shot.firstFrame

    const result = await this.generateShot(shot, continuityFrame)
    return result
  }

  async runEdit(fragments: VideoFragment[]): Promise<{ finalVideo?: string; modifiedFragments?: VideoFragment[] }> {
    log.info("running edit phase", { projectId: this.projectId, fragmentCount: fragments.length })

    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    await VideoStorage.setMode(this.projectId, "edit")
    await this.writeMarketingLog("Edit Phase", "SUCCESS", `Project mode set to Edit with ${fragments.length} fragments ready for assembly.`)

    return {
      modifiedFragments: fragments,
    }
  }

  async exportFinal(options?: {
    outputName?: string
    format?: "mp4" | "webm" | "gif"
    quality?: "low" | "medium" | "high"
    includeAudio?: boolean
    addWatermark?: boolean
  }): Promise<{ path: string; duration: number }> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const fragments = project.fragments.sort((a, b) => a.order - b.order)
    if (fragments.length === 0) throw new Error("No fragments to export")

    const inputFiles = fragments.map((f) => f.path).filter(Boolean)
    if (inputFiles.length === 0) throw new Error("No valid video files found")

    const outputName = options?.outputName ?? `export-${Date.now()}`
    const format = options?.format ?? "mp4"
    const outputPath = path.join(this.projectDir(this.projectId), `${outputName}.${format}`)

    let success: boolean

    if (inputFiles.length === 1) {
      const ext = path.extname(inputFiles[0])
      if (ext.slice(1) === format) {
        const fs = await import("fs/promises")
        await fs.copyFile(inputFiles[0], outputPath)
        success = true
      } else {
        success = await FFmpeg.convert(inputFiles[0], outputPath, format)
      }
    } else {
      success = await FFmpeg.concat(inputFiles, outputPath)
    }

    if (!success) throw new Error("Export failed")

    const duration = (await FFmpeg.getDuration(outputPath)) ?? 0

    return { path: outputPath, duration }
  }

  async trimShot(shotId: string, startTime: number, endTime: number): Promise<string> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shot = project.shots.find((s) => s.id === shotId)
    if (!shot || !shot.result?.path) throw new Error(`No video for shot: ${shotId}`)

    const inputPath = shot.result.path
    const outputPath = inputPath.replace(".mp4", `-trimmed-${Date.now()}.mp4`)

    const success = await FFmpeg.trim(inputPath, outputPath, startTime, endTime - startTime)
    if (!success) throw new Error("Trim failed")

    shot.result.path = outputPath
    await VideoStorage.updateShot(this.projectId, shot)

    return outputPath
  }

  async adjustSpeed(shotId: string, speed: number): Promise<string> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shot = project.shots.find((s) => s.id === shotId)
    if (!shot || !shot.result?.path) throw new Error(`No video for shot: ${shotId}`)

    const inputPath = shot.result.path
    const outputPath = inputPath.replace(".mp4", `-speed-${speed}x.mp4`)

    const success = await FFmpeg.changeSpeed(inputPath, outputPath, speed)
    if (!success) throw new Error("Speed adjustment failed")

    shot.result.path = outputPath
    await VideoStorage.updateShot(this.projectId, shot)

    return outputPath
  }

  async addTransition(
    shotId1: string,
    shotId2: string,
    transition: "fade" | "dissolve" | "wipe",
    duration: number = 0.5,
  ): Promise<string> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shot1 = project.shots.find((s) => s.id === shotId1)
    const shot2 = project.shots.find((s) => s.id === shotId2)

    if (!shot1?.result?.path || !shot2?.result?.path) throw new Error("Both shots must have videos")

    const outputPath = path.join(this.projectDir(this.projectId), `transition-${Date.now()}.mp4`)

    const success = await FFmpeg.addTransition(shot1.result.path, shot2.result.path, outputPath, transition, duration)
    if (!success) throw new Error("Transition failed")

    return outputPath
  }

  async addAudio(shotId: string, audioPath: string, mixVolume: number = 1.0): Promise<string> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shot = project.shots.find((s) => s.id === shotId)
    if (!shot || !shot.result?.path) throw new Error(`No video for shot: ${shotId}`)

    const inputPath = shot.result.path
    const outputPath = inputPath.replace(".mp4", `-audio-${Date.now()}.mp4`)

    const success = await FFmpeg.addAudioWithVolume(inputPath, audioPath, outputPath, mixVolume)
    if (!success) throw new Error("Add audio failed")

    shot.result.path = outputPath
    await VideoStorage.updateShot(this.projectId, shot)

    return outputPath
  }

  async generateThumbnail(shotId: string, timestamp?: number): Promise<string> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shot = project.shots.find((s) => s.id === shotId)
    if (!shot || !shot.result?.path) throw new Error(`No video for shot: ${shotId}`)

    const thumbnailPath = path.join(VideoStorage.shotsDir(this.projectId), `${shotId}-thumb.jpg`)

    const success = await FFmpeg.extractFrame(shot.result.path, thumbnailPath, timestamp)
    if (!success) throw new Error("Thumbnail generation failed")

    shot.result.thumbnail = thumbnailPath
    await VideoStorage.updateShot(this.projectId, shot)

    return thumbnailPath
  }

  async reorderShots(orderedShotIds: string[]): Promise<void> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const reordered = orderedShotIds
      .map((id, idx) => {
        const shot = project.shots.find((s) => s.id === id)
        if (shot) {
          shot.number = idx + 1
          return shot
        }
        return null
      })
      .filter(Boolean) as Shot[]

    project.shots = reordered

    const reorderedFragments = project.fragments
      .map((frag) => {
        const shot = reordered.find((s) => s.id === frag.shotId)
        if (shot) {
          frag.order = shot.number - 1
        }
        return frag
      })
      .sort((a, b) => a.order - b.order)

    project.fragments = reorderedFragments
    await VideoStorage.save(project)
  }

  async regenerateShot(shotId: string, newPrompt?: string): Promise<Shot> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error(`Project not found: ${this.projectId}`)

    const shot = project.shots.find((s) => s.id === shotId)
    if (!shot) throw new Error(`Shot not found: ${shotId}`)

    if (newPrompt) {
      shot.prompt = newPrompt
      shot.status = "pending"
      shot.generationId = undefined
      shot.result = undefined
    }

    const previousFrame = await this.getPreviousContinuityFrame(shot)
    const result = await this.generateShot(shot, previousFrame)
    return shot
  }

  private async generateShot(
    shot: Shot,
    firstFrameOverride?: string,
  ): Promise<{ status: string; path?: string; error?: string }> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) return { status: "failed", error: "Project not found" }

    const providerId = shot.provider ?? project.config.defaultProvider
    if (!providerId) return { status: "failed", error: "No provider configured" }

    const provider = await VideoProvider.getProvider(providerId)
    if (!provider) return { status: "failed", error: `Provider not available: ${providerId}` }

    shot.status = "generating"
    await VideoStorage.updateShot(this.projectId, shot)

    try {
      let continuityFrame = firstFrameOverride

      if (!continuityFrame) {
        continuityFrame = await this.getPreviousContinuityFrame(shot)
      }

      const result = await provider.generateVideo({
        prompt: shot.prompt,
        negativePrompt: shot.negativePrompt,
        model: shot.model,
        duration: shot.duration,
        firstFrame: continuityFrame ?? shot.firstFrame,
      })

      if (result.status === "failed") {
        shot.status = "failed"
        shot.error = result.error
        await VideoStorage.updateShot(this.projectId, shot)
        return { status: "failed", error: result.error }
      }

      if (result.status === "pending" || result.status === "processing") {
        shot.generationId = result.id
        shot.status = "generating"
        await VideoStorage.updateShot(this.projectId, shot)

        const finalResult = await this.pollUntilComplete(provider, result.id)

        if (finalResult.status === "completed" && finalResult.url) {
          const localPath = await this.downloadVideo(finalResult.url, shot.id)

          shot.status = "completed"
          shot.result = {
            path: localPath,
            url: finalResult.url,
            duration: finalResult.duration,
            width: finalResult.width,
            height: finalResult.height,
          }
          await VideoStorage.updateShot(this.projectId, shot)
          await this.writeMarketingLog("Shot Generation", "SUCCESS", `Shot ${shot.id} generated at ${localPath}`)

          return { status: "completed", path: localPath }
        } else {
          shot.status = "failed"
          shot.error = finalResult.error
          await VideoStorage.updateShot(this.projectId, shot)
          return { status: "failed", error: finalResult.error }
        }
      }

      return { status: result.status }
    } catch (e) {
      shot.status = "failed"
      shot.error = String(e)
      await VideoStorage.updateShot(this.projectId, shot)
      return { status: "failed", error: String(e) }
    }
  }

  private async pollUntilComplete(
    provider: VideoProvider.Provider,
    id: string,
    maxAttempts = 120,
  ): Promise<VideoProvider.VideoResult> {
    for (let i = 0; i < maxAttempts; i++) {
      if (this.abort.aborted) {
        return { id, status: "failed", duration: 0, width: 0, height: 0, error: "Aborted" }
      }

      await new Promise((r) => setTimeout(r, 5000))

      const result = await provider.pollStatus(id)

      if (result.status === "completed") {
        return result
      } else if (result.status === "failed") {
        return result
      }

      log.info("polling", { id, attempt: i + 1, status: result.status })
    }

    return { id, status: "failed", duration: 0, width: 0, height: 0, error: "Timeout" }
  }

  private async getPreviousContinuityFrame(shot: Shot): Promise<string | undefined> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) return undefined

    const shotIndex = project.shots.findIndex((s) => s.id === shot.id)
    if (shotIndex <= 0) return undefined

    const previousShot = project.shots[shotIndex - 1]
    if (previousShot.status !== "completed" || !previousShot.result?.path) return undefined

    const framePath = VideoStorage.continuityFramePath(this.projectId, previousShot.id)

    try {
      const fs = await import("fs/promises")
      await fs.access(framePath)
      return framePath
    } catch {
      return undefined
    }
  }

  private async extractLastFrame(videoPath: string, shotId: string): Promise<string | undefined> {
    const outputPath = VideoStorage.continuityFramePath(this.projectId, shotId)

    const duration = await FFmpeg.getDuration(videoPath)
    if (!duration) {
      log.error("could not get video duration")
      return undefined
    }

    const success = await FFmpeg.extractFrame(videoPath, outputPath, duration - 0.1)
    return success ? outputPath : undefined
  }

  private async getVideoDuration(videoPath: string): Promise<number> {
    const duration = await FFmpeg.getDuration(videoPath)
    return duration ?? 0
  }

  private async downloadVideo(url: string, shotId: string): Promise<string> {
    const project = await VideoStorage.get(this.projectId)
    if (!project) throw new Error("Project not found")

    const shotsDir = VideoStorage.shotsDir(this.projectId)
    const outputPath = path.join(shotsDir, shotId + ".mp4")

    const response = await fetch(url)
    if (!response.ok) throw new Error("Failed to download: " + response.status)

    const buffer = await response.arrayBuffer()

    const fs = await import("fs/promises")
    await fs.mkdir(shotsDir, { recursive: true })
    await fs.writeFile(outputPath, Buffer.from(buffer))

    return outputPath
  }

  private async llmGenerateScript(prompt: string, aspectRatio: string): Promise<Script> {
    const systemPrompt =
      "You are a video planning agent. Create a detailed script for a video based on the user's request.\n\nOutput JSON with: title, description, scenes array (with id, number, title, description, duration, elements).\n\nConsider:\n- Total video 10-60 seconds\n- Each scene 3-10 seconds\n- Aspect ratio: " +
      aspectRatio

    const model = await this.getModel()

    try {
      const result = await generateObject({
        model,
        schema: VideoStorage.Script,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: prompt },
        ],
      })

      const script = result.object

      for (let i = 0; i < script.scenes.length; i++) {
        script.scenes[i].id = "scene-" + (i + 1)
        script.scenes[i].number = i + 1
      }

      return script
    } catch (e) {
      log.error("failed to generate script", { error: e })

      return {
        title: "Generated Video",
        description: prompt,
        scenes: [
          {
            id: "scene-1",
            number: 1,
            title: "Main Scene",
            description: prompt,
            duration: 5,
            elements: [],
            shotIds: [],
          },
        ],
      }
    }
  }

  private async llmGenerateShots(script: Script, config: VideoStorage.Config): Promise<Shot[]> {
    const systemPrompt =
      "Break down script into shots (2-5 seconds each). Output JSON array with: id, sceneId, number, description, prompt, negativePrompt, duration, status.\n\nConsider smooth transitions and specific camera angles."

    const model = await this.getModel()

    try {
      const result = await generateObject({
        model,
        schema: z.array(
          VideoStorage.Shot.omit({
            model: true,
            provider: true,
            continuityFrame: true,
            firstFrame: true,
            result: true,
            error: true,
            generationId: true,
          }),
        ),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(script, null, 2) },
        ],
      })

      let shotNumber = 0
      for (const scene of script.scenes) {
        const shotIds = scene.shotIds ?? []
        for (let i = 0; i < shotIds.length; i++) {
          const shot = result.object.find((s: Shot) => s.id === shotIds[i])
          if (shot) {
            shot.sceneId = scene.id
            shot.number = ++shotNumber
          }
        }
      }

      return result.object.map((shot: Shot, idx: number) => ({
        ...shot,
        id: shot.id ?? "shot-" + (idx + 1),
        sceneId: shot.sceneId ?? script.scenes[0]?.id,
        number: shot.number ?? idx + 1,
        status: "pending" as const,
        duration: Math.min(shot.duration ?? 5, 10),
      }))
    } catch (e) {
      log.error("failed to generate shots", { error: e })

      return script.scenes.map((scene: Scene, idx: number) => ({
        id: "shot-" + (idx + 1),
        sceneId: scene.id,
        number: idx + 1,
        description: scene.description,
        prompt: scene.description + ", " + config.aspectRatio + " aspect ratio, high quality, cinematic",
        negativePrompt: "blurry, low quality, distorted",
        duration: Math.min(scene.duration, 5),
        status: "pending" as const,
      }))
    }
  }

  private async getModel() {
    const cfg = await Config.get()
    const providerId = cfg.video?.defaultProvider ?? "anthropic"
    const modelId = cfg.video?.defaultModel ?? "claude-sonnet-4-20250514"

    const model = await Provider.getModel(ProviderID.make(providerId), ModelID.make(modelId))

    return Provider.getLanguage(model)
  }

  private projectDir(dir: string): string {
    return path.join(Instance.worktree, ".openvideo", "projects", dir)
  }
}

const Instance = {
  worktree: "",
}

type VideoShot = Shot
type VideoScript = Script
type VideoScene = Scene
type VideoFrag = VideoFragment
