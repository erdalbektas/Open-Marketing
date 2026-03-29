import { VideoStorage } from "./storage"
import { Provider } from "../provider/provider"
import { ModelID, ProviderID } from "../provider/schema"
import { generateObject } from "ai"
import z from "zod"
import { Log } from "../util/log"
import { Config } from "../config/config"

const log = Log.create({ service: "video.review" })

export namespace VideoReview {
  export interface ReviewContext {
    shot: VideoStorage.Shot
    fragment?: VideoStorage.VideoFragment
    script: VideoStorage.Script
    scene: VideoStorage.Scene
  }

  export async function reviewShot(context: ReviewContext): Promise<VideoStorage.ReviewResult> {
    const { shot, fragment, script, scene } = context

    log.info("reviewing shot", { shotId: shot.id, sceneId: scene.id })

    const issues: VideoStorage.ReviewIssue[] = []
    let emotionalMatch: number | undefined
    let score = 100

    const timingIssue = checkTiming(shot, scene)
    if (timingIssue) {
      issues.push(timingIssue)
      score -= 15
    }

    const qualityIssue = checkQuality(shot, fragment)
    if (qualityIssue) {
      issues.push(qualityIssue)
      score -= 25
    }

    const continuityIssue = await checkContinuity(shot, context)
    if (continuityIssue) {
      issues.push(continuityIssue)
      score -= 20
    }

    const emotionResult = await checkEmotionalMatch(shot, scene, script)
    if (emotionResult) {
      emotionalMatch = emotionResult.match
      issues.push(...emotionResult.issues)
      score -= emotionResult.penalty
    }

    const promptDrift = checkPromptDrift(shot, scene)
    if (promptDrift) {
      issues.push(promptDrift)
      score -= 10
    }

    score = Math.max(0, score)

    const approved = score >= 70 && !issues.some((i) => i.severity === "critical")

    const result: VideoStorage.ReviewResult = {
      score,
      approved,
      issues,
      emotionalMatch,
      summary: generateSummary(score, issues),
      reviewedAt: Date.now(),
    }

    log.info("shot reviewed", { shotId: shot.id, score, approved })
    return result
  }

  function checkTiming(shot: VideoStorage.Shot, scene: VideoStorage.Scene): VideoStorage.ReviewIssue | null {
    const expectedDuration = scene.duration
    const actualDuration = shot.duration
    const tolerance = 1.0

    if (Math.abs(actualDuration - expectedDuration) > tolerance) {
      return {
        type: "timing",
        severity: "medium",
        message: `Shot duration (${actualDuration}s) differs from scene target (${expectedDuration}s)`,
        suggestion: `Adjust to ${expectedDuration}s or regenerate with updated duration`,
      }
    }

    return null
  }

  function checkQuality(
    shot: VideoStorage.Shot,
    fragment?: VideoStorage.VideoFragment,
  ): VideoStorage.ReviewIssue | null {
    if (!fragment?.path) {
      return {
        type: "quality",
        severity: "critical",
        message: "No video fragment generated for shot",
        suggestion: "Regenerate the shot",
      }
    }

    if (shot.status === "failed") {
      return {
        type: "quality",
        severity: "critical",
        message: `Shot generation failed: ${shot.error ?? "Unknown error"}`,
        suggestion: "Check provider API and regenerate",
      }
    }

    return null
  }

  async function checkContinuity(
    shot: VideoStorage.Shot,
    context: ReviewContext,
  ): Promise<VideoStorage.ReviewIssue | null> {
    if (!shot.continuityFrame && context.fragment?.continuityFrame) {
      return {
        type: "continuity",
        severity: "low",
        message: "No continuity frame available for next shot",
        suggestion: "Enable continuity mode in project config",
      }
    }

    return null
  }

  async function checkEmotionalMatch(
    shot: VideoStorage.Shot,
    scene: VideoStorage.Scene,
    script: VideoStorage.Script,
  ): Promise<{ match: number; issues: VideoStorage.ReviewIssue[]; penalty: number } | null> {
    const beats = scene.emotionalBeats
    if (!beats || beats.length === 0) {
      return null
    }

    const model = await getReviewModel()

    try {
      const result = await generateObject({
        model,
        schema: z.object({
          matchScore: z.number().min(0).max(100),
          issues: z.array(
            z.object({
              type: z.enum(["emotion"]),
              severity: z.enum(["low", "medium", "high", "critical"]),
              message: z.string(),
              suggestion: z.string().optional(),
            }),
          ),
        }),
        messages: [
          {
            role: "system",
            content: `You are a video review expert. Analyze the shot against the emotional beats specified in the scene.

Emotional beats in scene:
${JSON.stringify(beats, null, 2)}

Shot details:
- Prompt: ${shot.prompt}
- Negative Prompt: ${shot.negativePrompt ?? "none"}
- Description: ${shot.description}

Evaluate how well the generated shot matches the intended emotional tone. Consider:
1. Does the visual style match the emotional intensity?
2. Are the camera angles appropriate for the emotion?
3. Is the pacing reflected in the shot composition?

Return a match score (0-100) and any issues found.`,
          },
          {
            role: "user",
            content: "Analyze emotional match for this shot",
          },
        ],
      })

      const issues = result.object.issues.map((i) => ({
        ...i,
        type: "emotion" as const,
      }))

      return {
        match: result.object.matchScore,
        issues,
        penalty: Math.round((100 - result.object.matchScore) * 0.3),
      }
    } catch (e) {
      log.error("emotional match check failed", { error: e })
      return null
    }
  }

  function checkPromptDrift(shot: VideoStorage.Shot, scene: VideoStorage.Scene): VideoStorage.ReviewIssue | null {
    const sceneKeywords = scene.description.toLowerCase().split(" ")
    const shotPrompt = shot.prompt.toLowerCase()

    const missingKeywords = sceneKeywords.filter((kw) => kw.length > 4 && !shotPrompt.includes(kw))

    if (missingKeywords.length > 3) {
      return {
        type: "prompt-drift",
        severity: "medium",
        message: `Shot prompt may have drifted from scene description. Missing: ${missingKeywords.slice(0, 3).join(", ")}`,
        suggestion: "Regenerate with more faithful prompt",
      }
    }

    return null
  }

  function generateSummary(score: number, issues: VideoStorage.ReviewIssue[]): string {
    if (score >= 90) {
      return "Excellent shot - approved"
    }
    if (score >= 70) {
      return "Good shot with minor issues - approved"
    }
    if (score >= 50) {
      const critical = issues.filter((i) => i.severity === "critical").length
      if (critical > 0) {
        return "Shot has critical issues - needs regeneration"
      }
      return "Shot has issues - consider revision"
    }
    return "Shot failed review - regeneration recommended"
  }

  async function getReviewModel() {
    const cfg = await Config.get()
    const providerId = cfg.video?.defaultProvider ?? "anthropic"
    const modelId = cfg.video?.defaultModel ?? "claude-sonnet-4-20250514"
    const model = await Provider.getModel(ProviderID.make(providerId), ModelID.make(modelId))
    return Provider.getLanguage(model)
  }

  export async function reviewAllShots(
    projectId: string,
  ): Promise<{ approved: VideoStorage.Shot[]; rejected: VideoStorage.Shot[]; overallScore: number }> {
    const project = await VideoStorage.get(projectId)
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }

    const approved: VideoStorage.Shot[] = []
    const rejected: VideoStorage.Shot[] = []
    let totalScore = 0
    let reviewedCount = 0

    for (const shot of project.shots) {
      if (shot.status !== "completed") continue

      const scene = project.script?.scenes.find((s) => s.id === shot.sceneId)
      if (!scene || !project.script) continue

      const fragment = project.fragments.find((f) => f.shotId === shot.id)

      const result = await reviewShot({
        shot,
        fragment,
        scene,
        script: project.script,
      })

      shot.review = result
      await VideoStorage.updateShot(projectId, shot)

      if (result.approved) {
        approved.push(shot)
      } else {
        rejected.push(shot)
      }

      totalScore += result.score
      reviewedCount++
    }

    const overallScore = reviewedCount > 0 ? Math.round(totalScore / reviewedCount) : 0

    log.info("project reviewed", { projectId, approved: approved.length, rejected: rejected.length, overallScore })

    return { approved, rejected, overallScore }
  }

  export async function autoRegenerateRejected(
    projectId: string,
  ): Promise<{ regenerated: number; stillFailed: number }> {
    const project = await VideoStorage.get(projectId)
    if (!project) {
      throw new Error(`Project not found: ${projectId}`)
    }

    let regenerated = 0
    let stillFailed = 0

    for (const shot of project.shots) {
      if (shot.status === "completed" && shot.review && !shot.review.approved) {
        if (shot.review.score < 30) {
          shot.status = "pending"
          shot.review = undefined
          await VideoStorage.updateShot(projectId, shot)
          regenerated++
        }
      }

      if (shot.status === "failed") {
        shot.status = "pending"
        await VideoStorage.updateShot(projectId, shot)
        stillFailed++
      }
    }

    log.info("auto-regenerate complete", { projectId, regenerated, stillFailed })
    return { regenerated, stillFailed }
  }
}
