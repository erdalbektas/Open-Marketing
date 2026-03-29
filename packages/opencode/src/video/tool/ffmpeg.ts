import { Tool } from "../../tool/tool"
import { Log } from "../../util/log"
import { VideoStorage } from "../storage"
import { FFmpeg } from "../ffmpeg"
import z from "zod"
import path from "path"

const log = Log.create({ service: "video.tool.ffmpeg" })

const VideoConcatParams = z.object({
  projectId: z.string(),
  outputName: z.string().optional(),
})

export const VideoConcatTool: Tool.Info<typeof VideoConcatParams> = {
  id: "video-concat",
  init: async () => {
    return {
      description: "Concatenate video fragments into a single video using FFmpeg",
      parameters: VideoConcatParams,
      execute: async (args) => {
        const { projectId, outputName } = args

        const project = await VideoStorage.get(projectId)
        if (!project) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Project not found: " + projectId },
          }
        }

        const fragments = project.fragments.sort((a, b) => a.order - b.order)

        if (fragments.length === 0) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "No video fragments to concatenate" },
          }
        }

        const available = await FFmpeg.isAvailable()
        if (!available) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "FFmpeg not available. " + (await FFmpeg.installInstructions()) },
          }
        }

        const inputFiles: string[] = []
        for (const frag of fragments) {
          if (frag.path) {
            inputFiles.push(frag.path)
          }
        }

        if (inputFiles.length === 0) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "No valid video files found" },
          }
        }

        const outputFile = outputName ?? "final-" + Date.now() + ".mp4"
        const outputPath = path.join(projectDir(projectId), outputFile)

        const success = await FFmpeg.concat(inputFiles, outputPath)

        if (success) {
          return {
            output: "Video concatenated successfully!\nOutput: " + outputPath,
            title: "Videos Concatenated",
            metadata: { outputPath, fragmentCount: fragments.length },
          }
        } else {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Concatenation failed" },
          }
        }
      },
    }
  },
}

const VideoTrimParams = z.object({
  projectId: z.string(),
  shotId: z.string(),
  startTime: z.number(),
  endTime: z.number(),
})

export const VideoTrimTool: Tool.Info<typeof VideoTrimParams> = {
  id: "video-trim",
  init: async () => {
    return {
      description: "Trim a video to a specific time range using FFmpeg",
      parameters: VideoTrimParams,
      execute: async (args) => {
        const { projectId, shotId, startTime, endTime } = args

        const project = await VideoStorage.get(projectId)
        if (!project) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Project not found: " + projectId },
          }
        }

        const shot = project.shots.find((s) => s.id === shotId)
        if (!shot || !shot.result?.path) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "No video found for shot: " + shotId },
          }
        }

        const available = await FFmpeg.isAvailable()
        if (!available) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "FFmpeg not available" },
          }
        }

        const inputPath = shot.result.path
        const outputPath = inputPath.replace(".mp4", "-trimmed-" + Date.now() + ".mp4")
        const duration = endTime - startTime

        const success = await FFmpeg.trim(inputPath, outputPath, startTime, duration)

        if (success) {
          shot.result.path = outputPath
          await VideoStorage.updateShot(projectId, shot)

          return {
            output: "Video trimmed successfully!\nOutput: " + outputPath,
            title: "Video Trimmed",
            metadata: { outputPath, startTime, endTime, duration },
          }
        } else {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Trim failed" },
          }
        }
      },
    }
  },
}

const ExtractFrameParams = z.object({
  projectId: z.string(),
  shotId: z.string(),
  timestamp: z.number().optional(),
})

export const ExtractFrameTool: Tool.Info<typeof ExtractFrameParams> = {
  id: "video-extract-frame",
  init: async () => {
    return {
      description: "Extract a frame from a video as an image",
      parameters: ExtractFrameParams,
      execute: async (args) => {
        const { projectId, shotId, timestamp } = args

        const project = await VideoStorage.get(projectId)
        if (!project) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Project not found: " + projectId },
          }
        }

        const shot = project.shots.find((s) => s.id === shotId)
        if (!shot || !shot.result?.path) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "No video found for shot: " + shotId },
          }
        }

        const available = await FFmpeg.isAvailable()
        if (!available) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "FFmpeg not available" },
          }
        }

        const inputPath = shot.result.path
        const outputPath = VideoStorage.continuityFramePath(projectId, shotId)

        const success = await FFmpeg.extractFrame(inputPath, outputPath, timestamp)

        if (success) {
          shot.continuityFrame = outputPath
          await VideoStorage.updateShot(projectId, shot)

          return {
            output: "Frame extracted!\nPath: " + outputPath,
            title: "Frame Extracted",
            metadata: { outputPath, timestamp },
          }
        } else {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Frame extraction failed" },
          }
        }
      },
    }
  },
}

const VideoInfoParams = z.object({
  projectId: z.string(),
  shotId: z.string(),
})

export const VideoInfoTool: Tool.Info<typeof VideoInfoParams> = {
  id: "video-info",
  init: async () => {
    return {
      description: "Get video metadata (duration, resolution, fps)",
      parameters: VideoInfoParams,
      execute: async (args) => {
        const { projectId, shotId } = args

        const project = await VideoStorage.get(projectId)
        if (!project) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Project not found: " + projectId },
          }
        }

        const shot = project.shots.find((s) => s.id === shotId)
        if (!shot || !shot.result?.path) {
          return {
            output: "",
            title: "Error",
            metadata: { error: "No video found for shot: " + shotId },
          }
        }

        const metadata = await FFmpeg.getMetadata(shot.result.path)

        if (metadata) {
          const output =
            "Video Info:\n" +
            "  Duration: " +
            (metadata.duration ?? "unknown") +
            "s\n" +
            "  Resolution: " +
            (metadata.width ?? "?") +
            "x" +
            (metadata.height ?? "?") +
            "\n" +
            "  FPS: " +
            (metadata.fps ?? "unknown")

          return {
            output,
            title: "Video Info",
            metadata,
          }
        } else {
          return {
            output: "",
            title: "Error",
            metadata: { error: "Could not get video metadata" },
          }
        }
      },
    }
  },
}

function projectDir(projectId: string): string {
  return path.join(Instance.worktree, ".openvideo", "projects", projectId)
}

const Instance = {
  worktree: "",
}
