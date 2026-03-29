import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.pika" })

export class PikaProvider implements VideoProvider.Provider {
  id = "pika"
  name = "Pika Labs"
  capabilities = {
    videoGeneration: true,
    maxDuration: 5,
    aspectRatios: ["16:9", "9:16", "1:1"],
    videoModels: {
      "1.0": "pika-1.0",
      "1.0-ultra": "pika-1.0-ultra",
    },
  }

  private apiKey: string
  private baseURL = "https://api.pika.art/v1"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new PikaProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    throw new Error("Pika does not support image generation")
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating", { prompt: options.prompt.slice(0, 50) })

    const response = await fetch(`${this.baseURL}/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        model: options.model ?? "pika-1.0",
        first_frame_image: options.firstFrame,
        fps: 24,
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
      id: data.generation_id,
      status: "pending",
      duration: options.duration ?? 5,
      width: 1920,
      height: 1080,
    }
  }

  async pollStatus(id: string): Promise<VideoProvider.VideoResult> {
    const response = await fetch(`${this.baseURL}/generations/${id}`, {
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

    return {
      id,
      status: data.status as VideoProvider.VideoResult["status"],
      duration: data.generation?.duration ?? 5,
      width: data.generation?.width ?? 1920,
      height: data.generation?.height ?? 1080,
      url: data.generation?.video_url,
      error: data.generation?.error,
    }
  }
}
