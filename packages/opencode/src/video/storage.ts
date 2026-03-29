import z from "zod"
import path from "path"
import fs from "fs/promises"
import crypto from "crypto"
import { Global } from "../global"
import { Instance } from "../project/instance"
import { Log } from "../util/log"

export namespace VideoStorage {
  const log = Log.create({ service: "video.storage" })

  export const SceneElement = z.object({
    id: z.string(),
    type: z.enum(["background", "person", "object", "sound", "music", "effect"]),
    description: z.string(),
    reference: z.string().optional(),
  })
  export type SceneElement = z.infer<typeof SceneElement>

  export const EmotionalBeat = z.object({
    timestamp: z.number(),
    label: z.string(),
    intensity: z.number().min(1).max(10),
    description: z.string(),
  })
  export type EmotionalBeat = z.infer<typeof EmotionalBeat>

  export const Scene = z.object({
    id: z.string(),
    number: z.number(),
    title: z.string(),
    description: z.string(),
    duration: z.number(),
    elements: z.array(SceneElement),
    shotIds: z.array(z.string()),
    emotionalBeats: z.array(EmotionalBeat).optional(),
  })
  export type Scene = z.infer<typeof Scene>

  export const Script = z.object({
    title: z.string(),
    description: z.string(),
    scenes: z.array(Scene),
  })
  export type Script = z.infer<typeof Script>

  export const ReviewIssue = z.object({
    type: z.enum(["timing", "composition", "emotion", "continuity", "quality", "prompt-drift"]),
    severity: z.enum(["low", "medium", "high", "critical"]),
    message: z.string(),
    suggestion: z.string().optional(),
  })
  export type ReviewIssue = z.infer<typeof ReviewIssue>

  export const ReviewResult = z.object({
    score: z.number().min(0).max(100),
    approved: z.boolean(),
    issues: z.array(ReviewIssue),
    emotionalMatch: z.number().min(0).max(100).optional(),
    summary: z.string(),
    reviewedAt: z.number(),
  })
  export type ReviewResult = z.infer<typeof ReviewResult>

  export const ShotBase = z.object({
    id: z.string(),
    sceneId: z.string(),
    number: z.number(),
    description: z.string(),
    prompt: z.string(),
    negativePrompt: z.string().optional(),
    model: z.string().optional(),
    provider: z.string().optional(),
    duration: z.number(),
    continuityFrame: z.string().optional(),
    firstFrame: z.string().optional(),
    status: z.enum(["pending", "generating", "completed", "failed"]),
    result: z
      .object({
        path: z.string(),
        url: z.string().optional(),
        thumbnail: z.string().optional(),
        duration: z.number().optional(),
        width: z.number().optional(),
        height: z.number().optional(),
      })
      .optional(),
    error: z.string().optional(),
    generationId: z.string().optional(),
  })

  export const Shot = ShotBase.extend({
    review: ReviewResult.optional(),
  })
  export type Shot = z.infer<typeof Shot>

  export const VideoFragment = z.object({
    id: z.string(),
    shotId: z.string(),
    sceneId: z.string(),
    path: z.string(),
    thumbnail: z.string().optional(),
    duration: z.number(),
    order: z.number(),
    continuityFrame: z.string().optional(),
  })
  export type VideoFragment = z.infer<typeof VideoFragment>

  export const Config = z.object({
    defaultProvider: z.string().optional(),
    defaultModel: z.string().optional(),
    aspectRatio: z.enum(["16:9", "9:16", "1:1", "4:3", "3:4"]).default("16:9"),
    resolution: z.enum(["480p", "720p", "1080p", "4k"]).default("720p"),
    continuity: z.boolean().default(true),
  })
  export type Config = z.infer<typeof Config>

  export const Project = z.object({
    id: z.string(),
    slug: z.string(),
    title: z.string(),
    created: z.number(),
    updated: z.number(),
    mode: z.enum(["plan", "build", "execute", "edit"]),
    config: Config,
    script: Script.optional(),
    shots: z.array(Shot),
    fragments: z.array(VideoFragment),
  })
  export type Project = z.infer<typeof Project>

  function baseDir() {
    return Instance.worktree
  }

  function projectDir(id: string) {
    return path.join(baseDir(), ".openvideo", "projects", id)
  }

  export async function create(title: string, config?: Partial<Config>): Promise<Project> {
    const id = crypto.randomUUID()
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
    const now = Date.now()

    const project: Project = {
      id,
      slug,
      title,
      created: now,
      updated: now,
      mode: "plan",
      config: {
        defaultProvider: config?.defaultProvider,
        defaultModel: config?.defaultModel,
        aspectRatio: config?.aspectRatio ?? "16:9",
        resolution: config?.resolution ?? "720p",
        continuity: config?.continuity ?? true,
      },
      script: undefined,
      shots: [],
      fragments: [],
    }

    const dir = projectDir(id)
    await fs.mkdir(path.join(dir, "plan"), { recursive: true })
    await fs.mkdir(path.join(dir, "build", "prompts"), { recursive: true })
    await fs.mkdir(path.join(dir, "execute", "shots"), { recursive: true })
    await fs.mkdir(path.join(dir, "execute", "logs"), { recursive: true })
    await fs.mkdir(path.join(dir, "edit"), { recursive: true })

    await save(project)
    log.info("created", { id, title })

    return project
  }

  export async function get(id: string): Promise<Project | undefined> {
    const dir = projectDir(id)
    try {
      const content = await fs.readFile(path.join(dir, "project.json"), "utf-8")
      const parsed = JSON.parse(content)
      return Project.parse(parsed)
    } catch {
      return undefined
    }
  }

  async function atomicWrite(filePath: string, data: object): Promise<void> {
    const dir = path.dirname(filePath)
    const tmpPath = path.join(dir, `.tmp-${crypto.randomUUID()}.json`)
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2))
    await fs.rename(tmpPath, filePath)
  }

  export async function save(project: Project): Promise<void> {
    project.updated = Date.now()
    const dir = projectDir(project.id)
    const filePath = path.join(dir, "project.json")
    await atomicWrite(filePath, project)
  }

  export async function updateScript(projectId: string, script: Script): Promise<void> {
    const project = await get(projectId)
    if (!project) throw new Error(`Project not found: ${projectId}`)

    project.mode = "plan"
    project.script = script
    await save(project)

    const scriptPath = path.join(projectDir(projectId), "plan", "script.json")
    await atomicWrite(scriptPath, script)
  }

  export async function updateShots(projectId: string, shots: Shot[]): Promise<void> {
    const project = await get(projectId)
    if (!project) throw new Error(`Project not found: ${projectId}`)

    project.mode = "build"
    project.shots = shots
    await save(project)

    const shotsPath = path.join(projectDir(projectId), "build", "shots.json")
    await atomicWrite(shotsPath, shots)
  }

  export async function updateShot(projectId: string, shot: Shot): Promise<void> {
    const project = await get(projectId)
    if (!project) throw new Error(`Project not found: ${projectId}`)

    const idx = project.shots.findIndex((s) => s.id === shot.id)
    if (idx >= 0) {
      project.shots[idx] = shot
    } else {
      project.shots.push(shot)
    }

    await save(project)
  }

  export async function addFragment(projectId: string, fragment: VideoFragment): Promise<void> {
    const project = await get(projectId)
    if (!project) throw new Error(`Project not found: ${projectId}`)

    project.fragments.push(fragment)
    await save(project)

    const fragmentsPath = path.join(projectDir(projectId), "execute", "fragments.json")
    await atomicWrite(fragmentsPath, project.fragments)
  }

  export async function setMode(projectId: string, mode: Project["mode"]): Promise<void> {
    const project = await get(projectId)
    if (!project) throw new Error(`Project not found: ${projectId}`)

    project.mode = mode
    await save(project)
  }

  export async function getRecoveryState(projectId: string): Promise<{
    canResume: boolean
    phase: Project["mode"] | null
    completedShots: number
    pendingShots: number
    failedShots: number
    generatingShots: number
  }> {
    const project = await get(projectId)
    if (!project) {
      return {
        canResume: false,
        phase: null,
        completedShots: 0,
        pendingShots: 0,
        failedShots: 0,
        generatingShots: 0,
      }
    }

    const completedShots = project.shots.filter((s) => s.status === "completed").length
    const pendingShots = project.shots.filter((s) => s.status === "pending").length
    const failedShots = project.shots.filter((s) => s.status === "failed").length
    const generatingShots = project.shots.filter((s) => s.status === "generating").length

    const canResume = generatingShots > 0 || pendingShots > 0

    return {
      canResume,
      phase: project.mode,
      completedShots,
      pendingShots,
      failedShots,
      generatingShots,
    }
  }

  export async function recoverProject(projectId: string): Promise<Project | undefined> {
    const project = await get(projectId)
    if (!project) return undefined

    let modified = false

    for (const shot of project.shots) {
      if (shot.status === "generating") {
        shot.status = "pending"
        shot.generationId = undefined
        modified = true
        log.info("recovered shot", { projectId, shotId: shot.id })
      }
    }

    if (project.mode === "execute" && modified) {
      project.mode = "build"
    }

    if (modified) {
      await save(project)
      log.info("project recovered", { projectId })
    }

    return project
  }

  export function shotsDir(projectId: string) {
    return path.join(projectDir(projectId), "execute", "shots")
  }

  export function logsDir(projectId: string) {
    return path.join(projectDir(projectId), "execute", "logs")
  }

  export function continuityFramePath(projectId: string, shotId: string): string {
    return path.join(shotsDir(projectId), shotId + "-frame.jpg")
  }

  export async function list(): Promise<Project[]> {
    const dir = path.join(baseDir(), ".openvideo", "projects")
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true })
      const projects: Project[] = []
      for (const entry of entries) {
        if (!entry.isDirectory()) continue
        const project = await get(entry.name)
        if (project) projects.push(project)
      }
      return projects.sort((a, b) => b.updated - a.updated)
    } catch {
      return []
    }
  }
}
