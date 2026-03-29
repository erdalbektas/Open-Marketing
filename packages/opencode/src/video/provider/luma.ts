import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.luma" })

export class LumaProvider implements VideoProvider.Provider {
  id = "luma"
  name = "Luma Dream Machine"
  capabilities = {
    videoGeneration: true,
    maxDuration: 5,
    aspectRatios: ["16:9", "9:16", "1:1"],
    videoModels: {
      photon: "photon",
      "photon-2": "photon-2",
    },
  }

  private apiKey: string
  private baseURL = "https://api.lumalabs.ai/dream-machine/v1"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new LumaProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    throw new Error("Luma does not support image generation")
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating", { prompt: options.prompt.slice(0, 50) })

    const response = await fetch(`${this.baseURL}/generations/video`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        model: options.model ?? "photon-2",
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
      id: data.id,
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
      duration: data.duration ?? 5,
      width: data.width ?? 1920,
      height: data.height ?? 1080,
      url: data.video_url,
      error: data.error,
    }
  }
}
