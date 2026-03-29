import { VideoProvider } from "../provider"
import { Log } from "../../util/log"

const log = Log.create({ service: "video.provider.replicate" })

export class ReplicateProvider implements VideoProvider.Provider {
  id = "replicate"
  name = "Replicate"
  capabilities = {
    videoGeneration: true,
    imageGeneration: true,
    maxDuration: 10,
    aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4"],
    videoModels: {
      "kling-1.5": "kling-video/kling-v1-5",
      "kling-1.0": "kling-video/kling-v1-0",
      "minimax-video": "minimax-video/video-01",
      "luma-photon": "luma/luma-photon",
      "mochi-1": "mochi-1/mochi-1",
      cogvideo: "THUDM/cogvideo",
    },
    imageModels: {
      "flux-schnell": "black-forest-labs/flux-schnell",
      "flux-dev": "black-forest-labs/flux-dev",
      "flux-pro": "black-forest-labs/flux-pro",
      sdxl: " StabilityAI/stable-diffusion-xl-base-1-0",
      sd15: "stability-ai/stable-diffusion",
    },
  }

  private apiKey: string
  private baseURL = "https://api.replicate.com"

  private constructor(apiKey: string) {
    this.apiKey = apiKey
  }

  static async create(info: VideoProvider.Info) {
    return new ReplicateProvider(info.key!)
  }

  async generateImage(options: VideoProvider.ImageOptions): Promise<VideoProvider.ImageResult> {
    log.info("generating image", { prompt: options.prompt.slice(0, 50) })

    const model = options.model ?? "black-forest-labs/flux-schnell"
    const [owner, name] = model.split("/")

    const response = await fetch(`${this.baseURL}/v1/predictions`, {
      method: "POST",
      headers: {
        Authorization: `Token ${this.apiKey}`,
        "Content-Type": "application/json",
        Prefer: "wait=true",
      },
      body: JSON.stringify({
        version: await this.getVersion(owner, name),
        input: {
          prompt: options.prompt,
          negative_prompt: options.negativePrompt,
          go_fast: true,
          guidance_scale: 3.5,
          num_inference_steps: 28,
          prompt_strength: 0.8,
          height: 1024,
          width: 1024,
        },
      }),
    })

    if (!response.ok) {
      const error = await response.text()
      log.error("generation failed", { status: response.status, error })
      return { width: 1024, height: 1024 }
    }

    const data = await response.json()

    if (data.output && data.output[0]) {
      return {
        url: data.output[0],
        width: 1024,
        height: 1024,
        revisedPrompt: options.prompt,
      }
    }

    return { width: 1024, height: 1024 }
  }

  private async getVersion(owner: string, name: string): Promise<string> {
    const response = await fetch(`${this.baseURL}/v1/models/${owner}/${name}/versions`, {
      headers: { Authorization: `Token ${this.apiKey}` },
    })
    const data = await response.json()
    return data.results[0].id
  }

  async generateVideo(options: VideoProvider.VideoOptions): Promise<VideoProvider.VideoResult> {
    log.info("generating video", { prompt: options.prompt.slice(0, 50) })

    const model = options.model ?? "kling-video/kling-v1-5"
    const [owner, name] = model.split("/")

    const input: Record<string, unknown> = {
      prompt: options.prompt,
    }

    if (options.negativePrompt) {
      input.negative_prompt = options.negativePrompt
    }
    if (options.duration) {
      input.duration = options.duration
    }
    if (options.firstFrame) {
      input.first_frame_image = options.firstFrame
    }

    const response = await fetch(`${this.baseURL}/v1/predictions`, {
      method: "POST",
      headers: {
        Authorization: `Token ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        version: await this.getVersion(owner, name),
        input,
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
      status: data.status === "succeeded" ? "completed" : "pending",
      duration: options.duration ?? 5,
      width: 1920,
      height: 1080,
    }
  }

  async pollStatus(id: string): Promise<VideoProvider.VideoResult> {
    const response = await fetch(`${this.baseURL}/v1/predictions/${id}`, {
      method: "GET",
      headers: {
        Authorization: `Token ${this.apiKey}`,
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

    if (data.status === "succeeded") {
      const outputUrl = Array.isArray(data.output) ? data.output[0] : data.output
      return {
        id,
        status: "completed",
        duration: 5,
        width: 1920,
        height: 1080,
        url: typeof outputUrl === "string" ? outputUrl : undefined,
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
