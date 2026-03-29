import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.minimax" })

export class MinimaxProvider implements VideoProvider.Provider {
  id = "minimax"
  name = "Minimax"
  capabilities = {
    videoGeneration: true,
    imageGeneration: true,
    maxDuration: 10,
    aspectRatios: ["16:9", "9:16", "1:1"],
    videoModels: {
      "video-01": "video-01",
    },
    imageModels: {
      "image-01": "image-01",
    },
  }

  private apiKey: string
  private baseURL = "https://api.minimax.chat/v1"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new MinimaxProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    log.info("generating image", { prompt: options.prompt.slice(0, 50) })

    const size = this.parseSize(options.size)

    const response = await fetch(`${this.baseURL}/text_to_image`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options.model ?? "image-01",
        prompt: options.prompt,
        negative_prompt: options.negativePrompt,
        width: size.width,
        height: size.height,
        style: options.style ?? "realistic",
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      log.error("generation failed", { status: response.status, error })
      return { width: 1024, height: 1024 }
    }

    const data = await response.json()

    if (data.data && data.data[0]) {
      return {
        url: data.data[0].image_url,
        width: size.width,
        height: size.height,
        revisedPrompt: options.prompt,
      }
    }

    return { width: size.width, height: size.height }
  }

  private parseSize(size?: string): { width: number; height: number } {
    const sizes: Record<string, { width: number; height: number }> = {
      "256x256": { width: 256, height: 256 },
      "512x512": { width: 512, height: 512 },
      "1024x1024": { width: 1024, height: 1024 },
      "1024x1792": { width: 1024, height: 1792 },
      "1792x1024": { width: 1792, height: 1024 },
    }
    return sizes[size ?? "1024x1024"]
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating video", { prompt: options.prompt.slice(0, 50) })

    const aspectRatio = this.parseAspectRatio(options.aspectRatio)

    const response = await fetch(`${this.baseURL}/video/generation`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options.model ?? "video-01",
        prompt: options.prompt,
        negative_prompt: options.negativePrompt,
        first_frame_image: options.firstFrame,
        aspect_ratio: aspectRatio,
        duration: options.duration ?? 5,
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

    if (data.base_resp && data.base_resp.status_code === 0) {
      return {
        id: data.task_id ?? "",
        status: "pending",
        duration: options.duration ?? 5,
        width: aspectRatio === "16:9" ? 1920 : aspectRatio === "9:16" ? 1080 : 1080,
        height: aspectRatio === "16:9" ? 1080 : aspectRatio === "9:16" ? 1920 : 1080,
      }
    }

    return {
      id: "",
      status: "failed",
      duration: 0,
      width: 0,
      height: 0,
      error: data.base_resp?.status_msg ?? "Unknown error",
    }
  }

  private parseAspectRatio(aspectRatio?: string): string {
    return aspectRatio ?? "16:9"
  }

  async pollStatus(id: string): Promise<VideoProvider.VideoResult> {
    const response = await fetch(`${this.baseURL}/query/task`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        task_id: id,
      }),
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

    if (data.base_resp && data.base_resp.status_code === 0) {
      const taskStatus = data.task_status

      if (taskStatus === "SUCCESS") {
        return {
          id,
          status: "completed",
          duration: data.video_info?.duration ?? 5,
          width: data.video_info?.width ?? 1920,
          height: data.video_info?.height ?? 1080,
          url: data.video_info?.video_url,
        }
      } else if (taskStatus === "FAIL") {
        return {
          id,
          status: "failed",
          duration: 0,
          width: 0,
          height: 0,
          error: data.task_status_msg ?? "Generation failed",
        }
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
