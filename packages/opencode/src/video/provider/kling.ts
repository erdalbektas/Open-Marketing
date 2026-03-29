import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.kling" })

export class KlingProvider implements VideoProvider.Provider {
  id = "kling"
  name = "Kling"
  capabilities = {
    videoGeneration: true,
    maxDuration: 10,
    aspectRatios: ["16:9", "9:16", "1:1"],
    videoModels: {
      "1.0": "kling-video-1.0",
      "1.5": "kling-video-1.5",
      "2.0": "kling-video-2.0",
    },
  }

  private apiKey: string
  private baseURL = "https://api.klingai.com/v1"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new KlingProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    throw new Error("Kling does not support image generation")
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating", { prompt: options.prompt.slice(0, 50) })

    const response = await fetch(`${this.baseURL}/videos/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        negative_prompt: options.negativePrompt,
        model: options.model ?? "kling-video-2.0",
        duration: options.duration ?? 5,
        aspect_ratio: options.aspectRatio ?? "16:9",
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
      id: data.data.task_id,
      status: "pending",
      duration: options.duration ?? 5,
      width: 1920,
      height: 1080,
    }
  }

  async pollStatus(id: string): Promise<VideoProvider.VideoResult> {
    const response = await fetch(`${this.baseURL}/videos/queries/${id}`, {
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

    const status =
      data.data?.task_status === "succeed"
        ? "completed"
        : data.data?.task_status === "failed"
          ? "failed"
          : data.data?.task_status === "processing"
            ? "processing"
            : "pending"

    return {
      id,
      status,
      duration: data.data?.duration ?? 5,
      width: data.data?.width ?? 1920,
      height: data.data?.height ?? 1080,
      url: data.data?.result?.video_url,
      error: data.data?.task_status === "failed" ? data.data?.fail_reason : undefined,
    }
  }
}
