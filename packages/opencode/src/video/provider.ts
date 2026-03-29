import z from "zod"
import { Log } from "../util/log"
import { Env } from "../env"
import { Auth } from "../auth"
import { Config } from "../config/config"
import { Instance } from "../project/instance"
import { ProviderID, ModelID } from "../provider/schema"

export namespace VideoProvider {
  const log = Log.create({ service: "video.provider" })

  export const Capabilities = z.object({
    imageGeneration: z.boolean().optional(),
    videoGeneration: z.boolean().optional(),
    maxDuration: z.number(),
    aspectRatios: z.array(z.string()),
    imageModels: z.record(z.string(), z.string()).optional(),
    videoModels: z.record(z.string(), z.string()).optional(),
  })
  export type Capabilities = z.infer<typeof Capabilities>

  export const Info = z.object({
    id: z.string(),
    name: z.string(),
    source: z.enum(["env", "config", "custom", "api"]),
    env: z.array(z.string()),
    key: z.string().optional(),
    options: z.record(z.string(), z.any()),
    capabilities: Capabilities,
  })
  export type Info = z.infer<typeof Info>

  export const ImageOptions = z.object({
    prompt: z.string(),
    negativePrompt: z.string().optional(),
    model: z.string().optional(),
    size: z.enum(["256x256", "512x512", "1024x1024", "1024x1792", "1792x1024"]).optional(),
    quality: z.enum(["standard", "hd"]).optional(),
    style: z.enum(["natural", "vivid", "artistic"]).optional(),
  })
  export type ImageOptions = z.infer<typeof ImageOptions>

  export const ImageResult = z.object({
    url: z.string().optional(),
    path: z.string().optional(),
    width: z.number(),
    height: z.number(),
    revisedPrompt: z.string().optional(),
  })
  export type ImageResult = z.infer<typeof ImageResult>

  export const VideoOptions = z.object({
    prompt: z.string(),
    negativePrompt: z.string().optional(),
    model: z.string().optional(),
    duration: z.number().min(1).max(10).optional(),
    aspectRatio: z.enum(["16:9", "9:16", "1:1", "4:3", "3:4"]).optional(),
    continuityFrame: z.string().optional(),
    firstFrame: z.string().optional(),
  })
  export type VideoOptions = z.infer<typeof VideoOptions>

  export const VideoResult = z.object({
    id: z.string(),
    path: z.string().optional(),
    url: z.string().optional(),
    duration: z.number(),
    width: z.number(),
    height: z.number(),
    status: z.enum(["pending", "processing", "completed", "failed"]),
    error: z.string().optional(),
  })
  export type VideoResult = z.infer<typeof VideoResult>

  export interface Provider {
    id: string
    name: string
    capabilities: Capabilities
    generateImage(options: ImageOptions): Promise<ImageResult>
    generateVideo(options: VideoOptions): Promise<VideoResult>
    pollStatus(id: string): Promise<VideoResult>
  }

  export const state = Instance.state(async () => {
    const cfg = await Config.get()
    const env = Env.all()

    const providers: Record<string, Info> = {}

    for (const [id, config] of Object.entries(cfg.videoProvider ?? {})) {
      const apiKey = config?.options?.apiKey ? Env.get(config.options.apiKey.replace(/^\$/, "")) : undefined

      const auth = await Auth.get(id)
      const key = (auth?.type === "api" ? auth.key : undefined) ?? apiKey

      if (!key) continue

      const caps = config.capabilities
      providers[id] = {
        id,
        name: config.name ?? id,
        source: auth ? "api" : "env",
        env: config.env ?? [],
        key,
        options: config.options ?? {},
        capabilities: {
          videoGeneration: caps?.videoGeneration ?? true,
          imageGeneration: caps?.imageGeneration,
          maxDuration: caps?.maxDuration ?? 5,
          aspectRatios: caps?.aspectRatios ?? ["16:9", "9:16", "1:1"],
          imageModels: caps?.imageModels,
          videoModels: caps?.videoModels,
        },
      }
      log.info("loaded", { provider: id })
    }

    return providers
  })

  export async function list() {
    return state().then((x) => Object.values(x))
  }

  export async function get(id: string) {
    const providers = await state()
    return providers[id]
  }

  export async function getProvider(id: string): Promise<Provider | undefined> {
    const info = await get(id)
    if (!info) return undefined

    const { RunwayProvider } = await import("./provider/runway")
    const { KlingProvider } = await import("./provider/kling")
    const { LumaProvider } = await import("./provider/luma")
    const { PikaProvider } = await import("./provider/pika")
    const { FalProvider } = await import("./provider/fal")
    const { ReplicateProvider } = await import("./provider/replicate")
    const { HaiperProvider } = await import("./provider/haiper")
    const { MinimaxProvider } = await import("./provider/minimax")

    switch (id) {
      case "runway":
        return RunwayProvider.create(info)
      case "kling":
        return KlingProvider.create(info)
      case "luma":
        return LumaProvider.create(info)
      case "pika":
        return PikaProvider.create(info)
      case "fal":
        return FalProvider.create(info)
      case "replicate":
        return ReplicateProvider.create(info)
      case "haiper":
        return HaiperProvider.create(info)
      case "minimax":
        return MinimaxProvider.create(info)
      default:
        log.error("unknown provider", { id })
        return undefined
    }
  }
}
