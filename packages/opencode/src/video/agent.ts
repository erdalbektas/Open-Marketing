import z from "zod"
import { Config } from "../config/config"
import { Instance } from "../project/instance"
import { Log } from "../util/log"
import { VideoStorage } from "./storage"
import { VideoProvider } from "./provider"

export namespace VideoAgent {
  const log = Log.create({ service: "video.agent" })

  export type Mode = "plan" | "build" | "execute" | "edit"
  export type TransitionMode = "auto" | "manual"

  export const Info = z.object({
    name: z.string(),
    description: z.string().optional(),
    mode: z.enum(["subagent", "primary", "all"]),
    native: z.boolean().optional(),
    hidden: z.boolean().optional(),
    topP: z.number().optional(),
    temperature: z.number().optional(),
    permission: z.any(),
    options: z.record(z.string(), z.any()),
  })
  export type Info = z.infer<typeof Info>

  const state = Instance.state(async () => {
    const cfg = await Config.get()

    const result: Record<string, Info> = {
      video: {
        name: "video",
        description: "Video production agent - plan, build, execute, and edit videos",
        mode: "primary",
        native: true,
        options: {
          defaultTransition: cfg.video?.transitionMode ?? "auto",
          defaultProvider: cfg.video?.defaultProvider,
          defaultModel: cfg.video?.defaultModel,
          aspectRatio: cfg.video?.aspectRatio ?? "16:9",
        },
        permission: {},
      },
    }

    return result
  })

  export async function get(agent: string) {
    return state().then((x) => x[agent])
  }

  export async function list() {
    return state().then((x) => Object.values(x))
  }

  export async function defaultAgent() {
    const agents = await state()
    return agents["video"]?.name ?? "video"
  }
}
