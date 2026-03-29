import z from "zod"
import { VideoProvider } from "../provider"
import { VideoStorage } from "../storage"
import { Tool } from "../../tool/tool"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.tool.generate" })

const VideoGenerateParams = z.object({
  projectId: z.string(),
  shotId: z.string(),
  prompt: z.string(),
  negativePrompt: z.string().optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
  duration: z.number().min(1).max(10).optional(),
  aspectRatio: z.enum(["16:9", "9:16", "1:1"]).optional(),
  firstFrame: z.string().optional(),
})

export const VideoGenerateTool: Tool.Info<typeof VideoGenerateParams> = {
  id: "video-generate",
  init: async () => {
    return {
      description: "Generate video from text prompt using AI video generation APIs",
      parameters: VideoGenerateParams,
      execute: async (args) => {
        const { projectId, shotId, prompt, negativePrompt, provider, model, duration, aspectRatio, firstFrame } = args

        log.info("generating video", { projectId, shotId, provider: provider ?? "default" })

        const project = await VideoStorage.get(projectId)
        if (!project) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `Project not found: ${projectId}` },
          }
        }

        const shot = project.shots.find((s) => s.id === shotId)
        if (!shot) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `Shot not found: ${shotId}` },
          }
        }

        const providerId = provider ?? project.config.defaultProvider ?? "runway"
        const videoProvider = await VideoProvider.getProvider(providerId)

        if (!videoProvider) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `Provider not available: ${providerId}` },
          }
        }

        shot.status = "generating"
        shot.provider = providerId
        shot.model = model
        shot.prompt = prompt
        shot.negativePrompt = negativePrompt
        shot.duration = duration ?? shot.duration
        shot.firstFrame = firstFrame
        await VideoStorage.updateShot(projectId, shot)

        const result = await videoProvider.generateVideo({
          prompt,
          negativePrompt,
          model,
          duration,
          aspectRatio,
          firstFrame,
        })

        shot.generationId = result.id

        if (result.status === "failed") {
          shot.status = "failed"
          shot.error = result.error
        } else if (result.status === "pending" || result.status === "processing") {
          shot.status = "generating"
          shot.result = {
            path: "",
            url: result.url,
            duration: result.duration,
            width: result.width,
            height: result.height,
          }
        } else if (result.url) {
          shot.status = "completed"
          shot.result = {
            path: "",
            url: result.url,
            duration: result.duration,
            width: result.width,
            height: result.height,
          }
        }

        await VideoStorage.updateShot(projectId, shot)

        const output =
          result.status === "completed"
            ? `Video generated successfully!\nProvider: ${providerId}\nDuration: ${result.duration}s\nURL: ${result.url}`
            : `Video generation started\nProvider: ${providerId}\nGeneration ID: ${result.id}\nStatus: ${result.status}`

        return {
          output,
          title: result.status === "completed" ? "Video Generated" : "Generation Started",
          metadata: {
            shotId,
            providerId,
            generationId: result.id,
            status: result.status,
            url: result.url,
          },
        }
      },
    }
  },
}

const VideoStatusParams = z.object({
  projectId: z.string(),
  shotId: z.string(),
})

export const VideoStatusTool: Tool.Info<typeof VideoStatusParams> = {
  id: "video-status",
  init: async () => {
    return {
      description: "Check the status of a video generation",
      parameters: VideoStatusParams,
      execute: async (args) => {
        const { projectId, shotId } = args

        const project = await VideoStorage.get(projectId)
        if (!project) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `Project not found: ${projectId}` },
          }
        }

        const shot = project.shots.find((s) => s.id === shotId)
        if (!shot || !shot.generationId) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `No generation in progress for shot: ${shotId}` },
          }
        }

        const providerId = shot.provider ?? project.config.defaultProvider ?? "runway"
        const videoProvider = await VideoProvider.getProvider(providerId)

        if (!videoProvider) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `Provider not available: ${providerId}` },
          }
        }

        const status = await videoProvider.pollStatus(shot.generationId)

        if (status.status === "completed" && status.url) {
          shot.status = "completed"
          shot.result = {
            path: "",
            url: status.url,
            duration: status.duration,
            width: status.width,
            height: status.height,
          }
        } else if (status.status === "failed") {
          shot.status = "failed"
          shot.error = status.error
        }

        await VideoStorage.updateShot(projectId, shot)

        return {
          output: `Status: ${status.status}\n${status.error ? `Error: ${status.error}` : ""}`,
          title: `Status: ${status.status}`,
          metadata: { status: status.status, error: status.error },
        }
      },
    }
  },
}
