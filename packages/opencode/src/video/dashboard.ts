import { VideoStorage } from "./storage"
import readline from "readline"

const ESTIMATED_COSTS: Record<string, { perSecond: number; minCost: number }> = {
  runway: { perSecond: 0.05, minCost: 0.5 },
  Kling: { perSecond: 0.04, minCost: 0.4 },
  luma: { perSecond: 0.05, minCost: 0.5 },
  pika: { perSecond: 0.04, minCost: 0.4 },
  minimax: { perSecond: 0.03, minCost: 0.3 },
  fal: { perSecond: 0.06, minCost: 0.6 },
  haiper: { perSecond: 0.04, minCost: 0.4 },
  replicate: { perSecond: 0.08, minCost: 0.8 },
}

export namespace VideoDashboard {
  interface ShotStatus {
    id: string
    number: number
    status: string
    duration: number
    description: string
    error?: string
    startedAt?: number
    completedAt?: number
  }

  interface Stats {
    totalShots: number
    completed: number
    failed: number
    generating: number
    pending: number
    totalDuration: number
    avgGenerationTime: number
    estimatedCost: number
    etc: number
  }

  export function clear() {
    process.stdout.write("\x1B[2J\x1B[0f")
  }

  export function hideCursor() {
    process.stdout.write("\x1B[?25l")
  }

  export function showCursor() {
    process.stdout.write("\x1B[?25h")
  }

  export function moveToTop() {
    process.stdout.write("\x1B[0;0f")
  }

  export function render(project: VideoStorage.Project, startTime?: number): void {
    const shots = project.shots as ShotStatus[]
    const stats = calculateStats(shots, project.config.defaultProvider, startTime)

    moveToTop()

    const lines: string[] = []

    lines.push(border("═", 70))
    lines.push(center(` 🎬 VIDEO PRODUCTION DASHBOARD `, 70))
    lines.push(border("═", 70))
    lines.push("")
    lines.push(`  Project: ${project.title}`)
    lines.push(`  Mode:    ${project.mode.toUpperCase()}`)
    lines.push(`  Aspect:  ${project.config.aspectRatio} | Resolution: ${project.config.resolution}`)
    lines.push("")

    lines.push(border("─", 70))
    lines.push(center(" PROGRESS ", 70))
    lines.push(border("─", 70))

    const barWidth = 40
    const progress = stats.totalShots > 0 ? stats.completed / stats.totalShots : 0
    const filled = Math.round(progress * barWidth)
    const bar = "█".repeat(filled) + "░".repeat(barWidth - filled)
    lines.push(`  [${bar}] ${Math.round(progress * 100)}%`)
    lines.push("")

    const statusBar = [
      `✅ Completed: ${stats.completed}`,
      `⏳ Pending: ${stats.pending}`,
      `🔄 Generating: ${stats.generating}`,
      `❌ Failed: ${stats.failed}`,
    ].join("  |  ")
    lines.push(`  ${statusBar}`)
    lines.push("")

    lines.push(border("─", 70))
    lines.push(center(" SHOTS ", 70))
    lines.push(border("─", 70))

    for (const shot of shots) {
      const statusIcon = getStatusIcon(shot.status)
      const duration = shot.duration ? `${shot.duration}s` : "-"
      const desc = shot.description?.slice(0, 35) ?? "No description"
      const line = `  ${statusIcon} Shot ${shot.number}: ${desc.padEnd(38)}${duration}`
      lines.push(line)

      if (shot.status === "failed" && shot.error) {
        lines.push(`         └─ Error: ${shot.error.slice(0, 50)}`)
      }
      if (shot.status === "generating" && shot.startedAt) {
        const elapsed = Date.now() - shot.startedAt
        lines.push(`         └─ Processing... ${Math.round(elapsed / 1000)}s`)
      }
    }

    if (shots.length === 0) {
      lines.push("  (No shots yet)")
    }

    lines.push("")
    lines.push(border("─", 70))
    lines.push(center(" ESTIMATES ", 70))
    lines.push(border("─", 70))

    const totalDuration = stats.totalDuration
    const mins = Math.floor(totalDuration / 60)
    const secs = Math.round(totalDuration % 60)
    lines.push(`  Total Duration:     ${mins}:${secs.toString().padStart(2, "0")}`)

    if (stats.etc > 0) {
      const etcMins = Math.floor(stats.etc / 60)
      const etcSecs = Math.round(stats.etc % 60)
      lines.push(`  Est. Time Remaining: ${etcMins}:${etcSecs.toString().padStart(2, "0")}`)
    }

    const costProvider = project.config.defaultProvider ?? "unknown"
    const costInfo = ESTIMATED_COSTS[costProvider] ?? ESTIMATED_COSTS.runway
    const estimatedCost = stats.totalShots > 0 ? Math.max(costInfo.minCost, costInfo.perSecond * totalDuration) : 0
    lines.push(`  Est. Cost (${costProvider}): $${estimatedCost.toFixed(2)}`)
    lines.push("")

    if (startTime) {
      const elapsed = Math.round((Date.now() - startTime) / 1000)
      const elapsedMins = Math.floor(elapsed / 60)
      const elapsedSecs = elapsed % 60
      lines.push(`  Elapsed: ${elapsedMins}:${elapsedSecs.toString().padStart(2, "0")}`)
    }

    lines.push(border("═", 70))

    const output = lines.join("\n")
    process.stdout.write(output)
  }

  export function renderSimple(project: VideoStorage.Project): void {
    const shots = project.shots
    const completed = shots.filter((s) => s.status === "completed").length
    const failed = shots.filter((s) => s.status === "failed").length
    const generating = shots.filter((s) => s.status === "generating").length
    const pending = shots.filter((s) => s.status === "pending").length

    const barWidth = 30
    const progress = shots.length > 0 ? completed / shots.length : 0
    const filled = Math.round(progress * barWidth)
    const bar = "▓".repeat(filled) + "░".repeat(barWidth - filled)

    process.stdout.write("\r  " + bar + ` ${Math.round(progress * 100)}% (${completed}/${shots.length})  `)
  }

  export async function watch(projectId: string, onComplete?: (project: VideoStorage.Project) => void): Promise<void> {
    hideCursor()

    const startTime = Date.now()
    let lastState = ""

    try {
      while (true) {
        const project = await VideoStorage.get(projectId)
        if (!project) {
          break
        }

        const currentState = JSON.stringify({
          mode: project.mode,
          shots: project.shots.map((s) => ({ id: s.id, status: s.status })),
        })

        if (currentState !== lastState) {
          render(project, startTime)
          lastState = currentState
        }

        const allDone =
          project.shots.every((s) => s.status === "completed" || s.status === "failed") && project.shots.length > 0

        if (allDone) {
          if (onComplete) {
            onComplete(project)
          }
          break
        }

        await sleep(2000)
      }
    } finally {
      showCursor()
      console.log("")
    }
  }

  function calculateStats(shots: ShotStatus[], provider?: string, startTime?: number): Stats {
    const completed = shots.filter((s) => s.status === "completed")
    const failed = shots.filter((s) => s.status === "failed")
    const generating = shots.filter((s) => s.status === "generating")
    const pending = shots.filter((s) => s.status === "pending")

    const totalDuration = completed.reduce((sum, s) => sum + (s.duration ?? 0), 0)

    const generationTimes: number[] = []
    for (const shot of completed) {
      if (shot.startedAt && shot.completedAt) {
        generationTimes.push(shot.completedAt - shot.startedAt)
      }
    }

    const avgGenerationTime =
      generationTimes.length > 0 ? generationTimes.reduce((a, b) => a + b, 0) / generationTimes.length : 45000

    let etc = 0
    const remainingShots = generating.length + pending.length
    if (remainingShots > 0 && startTime) {
      etc = Math.round((avgGenerationTime * remainingShots) / 1000)
    }

    const costProvider = provider ?? "unknown"
    const costInfo = ESTIMATED_COSTS[costProvider] ?? ESTIMATED_COSTS.runway
    const estimatedCost = Math.max(costInfo.minCost * completed.length, costInfo.perSecond * totalDuration)

    return {
      totalShots: shots.length,
      completed: completed.length,
      failed: failed.length,
      generating: generating.length,
      pending: pending.length,
      totalDuration,
      avgGenerationTime,
      estimatedCost,
      etc,
    }
  }

  function border(char: string, width: number): string {
    return char.repeat(width)
  }

  function center(text: string, width: number): string {
    const padding = Math.max(0, Math.floor((width - text.length) / 2))
    return " ".repeat(padding) + text
  }

  function getStatusIcon(status: string): string {
    switch (status) {
      case "completed":
        return "✅"
      case "generating":
        return "🔄"
      case "failed":
        return "❌"
      case "pending":
        return "⏳"
      default:
        return "○"
    }
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }
}
