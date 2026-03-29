import z from "zod"
import { Tool } from "../../tool/tool"
import { Log } from "../../util/log"
import { Config } from "../../config/config"
import { Auth } from "../../auth"
import { Env } from "../../env"
import { Instance } from "../../project/instance"
import path from "path"
import fs from "fs/promises"

const log = Log.create({ service: "video.tool.image" })

const ImageGenerateParams = z.object({
  projectId: z.string(),
  prompt: z.string(),
  negativePrompt: z.string().optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
  size: z.enum(["256x256", "512x512", "1024x1024", "1024x1792", "1792x1024"]).optional(),
  quality: z.enum(["standard", "hd"]).optional(),
  style: z.enum(["natural", "vivid", "artistic"]).optional(),
})

export const ImageGenerateTool: Tool.Info<typeof ImageGenerateParams> = {
  id: "image-generate",
  init: async () => {
    return {
      description: "Generate images using AI image generation APIs",
      parameters: ImageGenerateParams,
      execute: async (args) => {
        const { projectId, prompt, negativePrompt, provider, model, size, quality, style } = args

        log.info("generating image", { projectId, provider: provider ?? "default" })

        const cfg = await Config.get()
        const imageProvider = provider ?? cfg.video?.imageProvider ?? "openai"

        const auth = await Auth.get(imageProvider)
        const apiKey = auth?.type === "api" ? auth.key : Env.get(imageProvider.toUpperCase() + "_API_KEY")

        if (!apiKey) {
          return {
            output: "",
            title: "Error",
            metadata: { error: `No API key found for provider: ${imageProvider}` },
          }
        }

        let result: { url?: string; revisedPrompt?: string }

        switch (imageProvider) {
          case "openai":
            result = await generateWithOpenAI(apiKey, prompt, model, size, quality, style)
            break
          case "stability":
            result = await generateWithStability(apiKey, prompt, negativePrompt, model, size)
            break
          default:
            return {
              output: "",
              title: "Error",
              metadata: { error: `Unknown image provider: ${imageProvider}` },
            }
        }

        const imagePath = path.join(
          Instance.worktree,
          ".openvideo",
          "projects",
          projectId,
          "build",
          `image-${Date.now()}.png`,
        )

        if (result.url) {
          try {
            const response = await fetch(result.url)
            const buffer = await response.arrayBuffer()
            await fs.mkdir(path.dirname(imagePath), { recursive: true })
            await fs.writeFile(imagePath, Buffer.from(buffer))
          } catch (e) {
            log.error("failed to download image", { error: e })
          }
        }

        const output = result.url
          ? `Image generated!\nProvider: ${imageProvider}\nRevised prompt: ${result.revisedPrompt ?? prompt}\nPath: ${imagePath}`
          : "Image generation failed"

        return {
          output,
          title: result.url ? "Image Generated" : "Generation Failed",
          metadata: {
            provider: imageProvider,
            url: result.url,
            path: imagePath,
            revisedPrompt: result.revisedPrompt,
          },
        }
      },
    }
  },
}

async function generateWithOpenAI(
  apiKey: string,
  prompt: string,
  model?: string,
  size?: string,
  quality?: string,
  style?: string,
) {
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model ?? "dall-e-3",
      prompt,
      n: 1,
      size: size ?? "1024x1024",
      quality: quality ?? "standard",
      style: style ?? "vivid",
    }),
  })

  if (!response.ok) {
    const error = await response.text()
    log.error("openai generation failed", { error })
    return {}
  }

  const data = await response.json()
  return {
    url: data.data?.[0]?.url,
    revisedPrompt: data.data?.[0]?.revised_prompt,
  }
}

async function generateWithStability(
  apiKey: string,
  prompt: string,
  negativePrompt?: string,
  model?: string,
  size?: string,
) {
  const sizeMap: Record<string, { width: number; height: number }> = {
    "256x256": { width: 256, height: 256 },
    "512x512": { width: 512, height: 512 },
    "1024x1024": { width: 1024, height: 1024 },
    "1024x1792": { width: 1024, height: 1792 },
    "1792x1024": { width: 1792, height: 1024 },
  }

  const dimensions = sizeMap[size ?? "1024x1024"]

  const response = await fetch("https://api.stability.ai/v2beta/imageGeneration", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model ?? "stable-diffusion-xl-1024-v1-0",
      text_prompts: [{ text: prompt, weight: 1 }, ...(negativePrompt ? [{ text: negativePrompt, weight: -1 }] : [])],
      cfg_scale: 7,
      height: dimensions.height,
      width: dimensions.width,
      steps: 30,
      samples: 1,
    }),
  })

  if (!response.ok) {
    const error = await response.text()
    log.error("stability generation failed", { error })
    return {}
  }

  const data = await response.json()
  const artifact = data.artifacts?.[0]

  if (artifact?.base64) {
    return {
      url: `data:image/png;base64,${artifact.base64}`,
      revisedPrompt: prompt,
    }
  }

  return {}
}
