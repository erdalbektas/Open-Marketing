import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.haiper" })

export class HaiperProvider implements VideoProvider.Provider {
  id = "haiper"
  name = "Haiper AI"
  capabilities = {
    videoGeneration: true,
    imageGeneration: true,
    maxDuration: 8,
    aspectRatios: ["16:9", "9:16", "1:1"],
    videoModels: {
      "video-2": "video-2",
      "video-1": "video-1",
      hd: "hd",
    },
    imageModels: {
      "image-2": "image-2",
      "image-1": "image-1",
    },
  }

  private apiKey: string
  private baseURL = "https://api.haiper.ai"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new HaiperProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    log.info("generating image", { prompt: options.prompt.slice(0, 50) })

    const response = await fetch(`${this.baseURL}/v1/image/generation`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        negative_prompt: options.negativePrompt,
        model: options.model ?? "image-2",
        aspect_ratio: this.parseAspectRatio(options.size),
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      log.error("generation failed", { status: response.status, error })
      return { width: 1024, height: 1024 }
    }

    const data = await response.json()

    if (data.task_id) {
      return await this.pollImageResult(data.task_id)
    }

    return { width: 1024, height: 1024 }
  }

  private parseAspectRatio(size?: string): string {
    const ratios: Record<string, string> = {
      "1024x1024": "1:1",
      "1024x1792": "9:16",
      "1792x1024": "16:9",
      "512x512": "1:1",
    }
    return ratios[size ?? "1024x1024"] ?? "1:1"
  }

  private async pollImageResult(taskId: string): Promise<VideoProvider.ImageResult> {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 2000))

      const response = await fetch(`${this.baseURL}/v1/task/status/${taskId}`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      })

      const data = await response.json()

      if (data.status === "completed") {
        return {
          url: data.output?.images?.[0]?.url,
          width: 1024,
          height: 1024,
        }
      } else if (data.status === "failed") {
        break
      }
    }

    return { width: 1024, height: 1024 }
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating video", { prompt: options.prompt.slice(0, 50) })

    const response = await fetch(`${this.baseURL}/v1/video/generation`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        negative_prompt: options.negativePrompt,
        model: options.model ?? "video-2",
        aspect_ratio: options.aspectRatio ?? "16:9",
        first_frame_image: options.firstFrame,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      log.error("generation failed", { status: response.status, error })
      return {
        id: "",
        status: "failed",
        duration: 0,
        width: 0,
        height: 0,
        error: `API error: ${response.status} - ${error}`,
      }
    }

    const data = await response.json()

    return {
      id: data.task_id ?? "",
      status: data.task_id ? "pending" : "failed",
      duration: options.duration ?? 5,
      width: 1920,
      height: 1080,
    }
  }

  async pollStatus(id: string): Promise<VideoProvider.VideoResult> {
    const response = await fetch(`${this.baseURL}/v1/task/status/${id}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
    })

    if (!response.ok) {
      return {
        id,
        status: "failed",
        duration: 0,
        width: 0,
        height: 0,
        error: `Status check failed: ${response.status}`,
      }
    }

    const data = await response.json()

    if (data.status === "completed") {
      return {
        id,
        status: "completed",
        duration: data.output?.duration ?? 5,
        width: data.output?.width ?? 1920,
        height: data.output?.height ?? 1080,
        url: data.output?.videos?.[0]?.url,
      }
    } else if (data.status === "failed") {
      return {
        id,
        status: "failed",
        duration: 0,
        width: 0,
        height: 0,
        error: data.error ?? "Generation failed",
      }
    }

    return {
      id,
      status: "processing",
      duration: 5,
      width: 1920,
      height: 1080,
    }
  }
}
