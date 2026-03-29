import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.fal" })

export class FalProvider implements VideoProvider.Provider {
  id = "fal"
  name = "Fal.ai"
  capabilities = {
    videoGeneration: true,
    imageGeneration: true,
    maxDuration: 10,
    aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    videoModels: {
      "flux-dev": "flux-dev",
      "flux-schnell": "flux-schnell",
      "kling-video": "kling-video-v1-5",
      "ltx-video": "ltx-video",
    },
    imageModels: {
      "flux-dev": "flux-dev",
      "flux-schnell": "flux-schnell",
      "flux-pro": "flux-pro",
    },
  }

  private apiKey: string
  private baseURL = "https://queue.fal.run"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new FalProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    log.info("generating image", { prompt: options.prompt.slice(0, 50) })

    const model = options.model ?? "flux-dev"
    const isFlux = model.startsWith("flux")

    let endpoint: string
    if (isFlux) {
      endpoint = `${this.baseURL}/fal-ai/${model}`
    } else {
      endpoint = `${this.baseURL}/fal-ai/${model}`
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Key ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        image_size: options.size ?? "1024x1024",
        num_inference_steps: 28,
        guidance_scale: 3.5,
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      log.error("generation failed", { status: response.status, error })
      return {
        width: 1024,
        height: 1024,
      }
    }

    const data = await response.json()

    if (data.images && data.images[0]) {
      return {
        url: data.images[0].url,
        width: parseInt((options.size ?? "1024x1024").split("x")[0]),
        height: parseInt((options.size ?? "1024x1024").split("x")[1]),
        revisedPrompt: options.prompt,
      }
    }

    const requestId = data.request_id
    if (requestId) {
      return await this.pollImageResult(requestId)
    }

    return { width: 1024, height: 1024 }
  }

  private async pollImageResult(requestId: string): Promise<VideoProvider.ImageResult> {
    const maxAttempts = 60
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise((r) => setTimeout(r, 2000))

      const response = await fetch(`${this.baseURL}/fal/requests/${requestId}/status`, {
        headers: { Authorization: `Key ${this.apiKey}` },
      })

      const data = await response.json()

      if (data.status === "COMPLETED") {
        if (data.images && data.images[0]) {
          return {
            url: data.images[0].url,
            width: 1024,
            height: 1024,
          }
        }
      } else if (data.status === "FAILED") {
        break
      }
    }

    return { width: 1024, height: 1024 }
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating video", { prompt: options.prompt.slice(0, 50) })

    const model = options.model ?? "kling-video-v1-5"
    let endpoint: string

    if (model.includes("kling")) {
      endpoint = `${this.baseURL}/fal-ai/${model}`
    } else if (model.includes("ltx")) {
      endpoint = `${this.baseURL}/fal-ai/${model}`
    } else {
      endpoint = `${this.baseURL}/fal-ai/${model}`
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Key ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: options.prompt,
        negative_prompt: options.negativePrompt,
        duration: options.duration ?? 5,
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

    if (data.video?.url) {
      return {
        id: data.request_id ?? "",
        status: "completed",
        duration: options.duration ?? 5,
        width: 1920,
        height: 1080,
        url: data.video.url,
      }
    }

    return {
      id: data.request_id ?? "",
      status: "pending",
      duration: options.duration ?? 5,
      width: 1920,
      height: 1080,
    }
  }

  async pollStatus(id: string): Promise<VideoProvider.VideoResult> {
    const response = await fetch(`${this.baseURL}/fal/requests/${id}/status`, {
      method: "GET",
      headers: {
        Authorization: `Key ${this.apiKey}`,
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

    if (data.status === "COMPLETED") {
      return {
        id,
        status: "completed",
        duration: data.video?.duration ?? 5,
        width: data.video?.width ?? 1920,
        height: data.video?.height ?? 1080,
        url: data.video?.url,
      }
    } else if (data.status === "FAILED") {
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
