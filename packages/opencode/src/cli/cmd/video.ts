import type { CommandModule } from "yargs"
import { bootstrap } from "../bootstrap"
import { Log } from "../../util/log"
import { Config } from "../../config/config"
import { VideoAgent } from "../../video/agent"
import { VideoStorage } from "../../video/storage"
import { VideoProvider } from "../../video/provider"
import { VideoOrchestrator } from "../../video/orchestrator"
import { FFmpeg } from "../../video/ffmpeg"
import { VideoDashboard } from "../../video/dashboard"
import z from "zod"
import readline from "readline"
import path from "path"

async function checkFFmpeg(): Promise<boolean> {
  const available = await FFmpeg.isAvailable()
  if (!available) {
    console.log("\n⚠️  FFmpeg not found!")
    console.log("   FFmpeg is required for video processing (concatenation, trimming, frame extraction)")
    console.log("   " + (await FFmpeg.installInstructions()))
    console.log()
  } else {
    const version = await FFmpeg.getVersion()
    console.log("✅ FFmpeg available: " + version)
  }
  return available
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
})

function askQuestion(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, (answer) => resolve(answer))
  })
}

async function editScriptInteractively(script: VideoStorage.Script): Promise<VideoStorage.Script> {
  console.log("\n" + "═".repeat(60))
  console.log(" 📝 SCRIPT REVIEW & EDIT")
  console.log("═".repeat(60))
  console.log()

  console.log(`Title: ${script.title}`)
  console.log(`Description: ${script.description}`)
  console.log()

  for (let i = 0; i < script.scenes.length; i++) {
    const scene = script.scenes[i]
    console.log(`Scene ${i + 1}: ${scene.title}`)
    console.log(`  Description: ${scene.description}`)
    console.log(`  Duration: ${scene.duration}s`)
    console.log(`  Elements: ${scene.elements.length}`)
    console.log()
  }

  console.log("Options:")
  console.log("  [1] Edit scene description")
  console.log("  [2] Add/remove scenes")
  console.log("  [3] Adjust scene duration")
  console.log("  [s] Save and continue")
  console.log("  [q] Quit without saving")
  console.log()

  const choice = await askQuestion("Choose an option: ")

  if (choice === "1") {
    console.log("\nWhich scene to edit?")
    const sceneNumStr = await askQuestion("Scene number: ")
    const sceneNum = parseInt(sceneNumStr) - 1

    if (sceneNum >= 0 && sceneNum < script.scenes.length) {
      console.log(`\nCurrent description: ${script.scenes[sceneNum].description}`)
      const newDesc = await askQuestion("New description (or press Enter to keep): ")

      if (newDesc.trim()) {
        script.scenes[sceneNum].description = newDesc.trim()
        console.log("✓ Description updated")
      }
    } else {
      console.log("Invalid scene number")
    }

    return editScriptInteractively(script)
  }

  if (choice === "2") {
    console.log("\n[a] Add scene  [d] Delete scene")
    const subChoice = await askQuestion("Choice: ")

    if (subChoice === "a") {
      const title = await askQuestion("Scene title: ")
      const description = await askQuestion("Scene description: ")
      const durationStr = await askQuestion("Duration (seconds): ")
      const duration = parseInt(durationStr) || 5

      script.scenes.push({
        id: `scene-${script.scenes.length + 1}`,
        number: script.scenes.length + 1,
        title: title || "New Scene",
        description: description || "",
        duration,
        elements: [],
        shotIds: [],
      })
      console.log("✓ Scene added")
    }

    if (subChoice === "d") {
      const delNumStr = await askQuestion("Scene number to delete: ")
      const delNum = parseInt(delNumStr) - 1

      if (delNum >= 0 && delNum < script.scenes.length) {
        script.scenes.splice(delNum, 1)
        script.scenes.forEach((s, i) => {
          s.number = i + 1
          s.id = `scene-${i + 1}`
        })
        console.log("✓ Scene deleted")
      }
    }

    return editScriptInteractively(script)
  }

  if (choice === "3") {
    console.log("\nWhich scene to adjust?")
    const sceneNumStr = await askQuestion("Scene number: ")
    const sceneNum = parseInt(sceneNumStr) - 1

    if (sceneNum >= 0 && sceneNum < script.scenes.length) {
      console.log(`Current duration: ${script.scenes[sceneNum].duration}s`)
      const newDurStr = await askQuestion("New duration (seconds): ")
      const newDur = parseInt(newDurStr)

      if (newDur > 0) {
        script.scenes[sceneNum].duration = newDur
        console.log("✓ Duration updated")
      }
    }

    return editScriptInteractively(script)
  }

  if (choice === "s" || choice === "") {
    return script
  }

  if (choice === "q") {
    console.log("\n⚠️  Exiting without saving changes")
    process.exit(0)
  }

  return editScriptInteractively(script)
}

export const VideoCommand = {
  command: "video <askQuestion>",
  describe: "Create AI-generated videos",

  builder: (yargs) =>
    yargs.positional("askQuestion", {
      describe: "Video description",
      type: "string",
    }),

  handler: async (argv) => {
    const askQuestion = argv.askQuestion as string

    if (!askQuestion) {
      console.error("Please provide a video askQuestion")
      process.exit(1)
    }

    await bootstrap(process.cwd(), async () => {
      const log = Log.create({ service: "video.cli" })
      const cfg = await Config.get()

      const title = (argv.prompt as string).slice(0, 50)

      log.info("starting video generation", { title })

      const project = await VideoStorage.create(title, {
        defaultProvider: cfg.video?.defaultProvider,
        defaultModel: cfg.video?.defaultModel,
        aspectRatio: cfg.video?.aspectRatio ?? "16:9",
        resolution: cfg.video?.resolution ?? "720p",
        continuity: cfg.video?.continuity ?? true,
      })

      console.log(`\n🎬 Video project created: ${project.slug}`)
      console.log(`   Mode: ${project.mode}`)
      console.log(`   Provider: ${project.config.defaultProvider ?? "default"}`)
      console.log(`\nProject ID: ${project.id}`)

      console.log("\n📋 Current project state:")
      console.log(JSON.stringify(project, null, 2))

      return project
    })
  },
} satisfies CommandModule

export const VideoListCommand = {
  command: "video list",
  describe: "List all video projects",

  handler: async () => {
    await bootstrap(process.cwd(), async () => {
      const projects = await VideoStorage.list()

      if (projects.length === 0) {
        console.log("No video projects found")
        return
      }

      console.log("\n🎬 Video Projects:\n")
      for (const project of projects) {
        console.log(`  ${project.slug}`)
        console.log(`    ID: ${project.id}`)
        console.log(`    Mode: ${project.mode}`)
        console.log(`    Updated: ${new Date(project.updated).toLocaleString()}`)
        console.log(`    Shots: ${project.shots.length}`)
        console.log()
      }
    })
  },
} satisfies CommandModule

export const VideoStatusCommand = {
  command: "video status <projectId>",
  describe: "Check video project status",

  builder: (yargs) =>
    yargs.positional("projectId", {
      describe: "Project ID",
      type: "string",
    }),

  handler: async (argv) => {
    const projectId = argv.projectId as string

    if (!projectId) {
      console.error("Please provide a project ID")
      process.exit(1)
    }

    await bootstrap(process.cwd(), async () => {
      const project = await VideoStorage.get(projectId)

      if (!project) {
        console.error(`Project not found: ${projectId}`)
        process.exit(1)
      }

      console.log(`\n🎬 ${project.title}`)
      console.log(`   Mode: ${project.mode}`)
      console.log(`   Provider: ${project.config.defaultProvider ?? "default"}`)
      console.log(`   Aspect Ratio: ${project.config.aspectRatio}`)
      console.log()

      if (project.script) {
        console.log("📝 Script:")
        console.log(`  Title: ${project.script.title}`)
        console.log(`  Description: ${project.script.description}`)
        console.log(`  Scenes: ${project.script.scenes.length}`)
        console.log()
      }

      if (project.shots.length > 0) {
        console.log("🎬 Shots:")
        for (const shot of project.shots) {
          console.log(
            `  ${shot.id.slice(0, 8)} - ${shot.status} - ${shot.description?.slice(0, 40) ?? "no description"}`,
          )
        }
        console.log()
      }

      if (project.fragments.length > 0) {
        console.log("📹 Fragments:")
        for (const frag of project.fragments) {
          console.log(`  ${frag.id.slice(0, 8)} - ${frag.shotId.slice(0, 8)} - order: ${frag.order}`)
        }
      }
    })
  },
} satisfies CommandModule

export const VideoProvidersCommand = {
  command: "video providers",
  describe: "List available video providers",

  handler: async () => {
    await bootstrap(process.cwd(), async () => {
      console.log("\n🎥 Video Providers:")
      const providers = await VideoProvider.list()

      if (providers.length === 0) {
        console.log("  No providers configured")
        console.log("\nAdd to opencode.json:")
        console.log(`
{
  "videoProvider": {
    "runway": { "options": { "apiKey": "$RUNWAY_API_KEY" } }
  }
}
`)
      } else {
        for (const provider of providers) {
          console.log(`  ${provider.id}`)
          console.log(`    Name: ${provider.name}`)
          console.log(`    Video: ${provider.capabilities.videoGeneration ? "✓" : "✗"}`)
          console.log(`    Image: ${provider.capabilities.imageGeneration ? "✓" : "✗"}`)
          console.log(`    Max Duration: ${provider.capabilities.maxDuration}s`)
          console.log()
        }
      }

      console.log("\n🎬 FFmpeg Status:")
      await checkFFmpeg()
    })
  },
} satisfies CommandModule

export const VideoFFmpegCommand = {
  command: "video ffmpeg",
  describe: "Check FFmpeg availability",

  handler: async () => {
    await bootstrap(process.cwd(), async () => {
      console.log("\n🎬 Checking FFmpeg...")
      const available = await checkFFmpeg()

      if (!available) {
        process.exit(1)
      }
    })
  },
} satisfies CommandModule

export const VideoExportCommand = {
  command: "video export <projectId>",
  describe: "Export video with platform presets",

  builder: (yargs) =>
    yargs
      .positional("projectId", {
        describe: "Project ID",
        type: "string",
      })
      .option("preset", {
        describe: "Export preset (see 'video export-presets')",
        type: "string",
        choices: [
          "instagram-feed",
          "instagram-reels",
          "instagram-stories",
          "youtube-short",
          "youtube-video",
          "tiktok",
          "twitter-x",
          "facebook",
          "linkedin",
          "youtube-premium",
          "web-optimized",
          "archive",
        ],
      })
      .option("format", {
        describe: "Output format",
        type: "string",
        choices: ["mp4", "webm", "mov"],
        default: "mp4",
      })
      .option("name", {
        describe: "Output filename",
        type: "string",
      }),

  handler: async (argv) => {
    const projectId = argv.projectId as string

    if (!projectId) {
      console.error("Please provide a project ID")
      process.exit(1)
    }

    await bootstrap(process.cwd(), async () => {
      const project = await VideoStorage.get(projectId)

      if (!project) {
        console.error(`Project not found: ${projectId}`)
        process.exit(1)
      }

      const preset = (argv.preset as FFmpeg.ExportPreset) || "youtube-video"
      const format = (argv.format as "mp4" | "webm" | "mov") || "mp4"
      const outputName = (argv.name as string) || `${project.slug}-${preset}`

      console.log(`\n📦 Exporting: ${project.title}`)
      console.log(`   Preset: ${preset}`)
      console.log(`   Format: ${format}`)
      console.log()

      const presetInfo = FFmpeg.getPresetInfo(preset)
      console.log(`   Resolution: ${presetInfo.resolution.width}x${presetInfo.resolution.height}`)
      console.log(`   Aspect: ${presetInfo.aspectRatio}`)
      console.log(`   Codec: ${presetInfo.codec}`)
      console.log(`   Bitrate: ${presetInfo.bitrate}`)
      console.log()

      const orchestrator = new VideoOrchestrator(projectId)
      const fragments = project.fragments.sort((a, b) => a.order - b.order)

      if (fragments.length === 0) {
        console.error("No fragments to export")
        process.exit(1)
      }

      const inputFiles = fragments.map((f) => f.path).filter(Boolean)
      const tempConcat = path.join(orchestrator["projectDir"](projectId), "temp-concat.mp4")

      let finalInput = inputFiles[0]
      if (inputFiles.length > 1) {
        console.log("Merging fragments...")
        const merged = await FFmpeg.concat(inputFiles, tempConcat)
        if (!merged) {
          console.error("Failed to merge fragments")
          process.exit(1)
        }
        finalInput = tempConcat
      }

      const outputPath = path.join(orchestrator["projectDir"](projectId), `${outputName}.${format}`)

      console.log("Applying preset...")
      const success = await FFmpeg.exportWithPreset(finalInput, outputPath, {
        preset,
        format,
      })

      if (tempConcat !== inputFiles[0]) {
        const fs = await import("fs/promises")
        await fs.unlink(tempConcat).catch(() => {})
      }

      if (success) {
        console.log(`\n✅ Export complete!`)
        console.log(`   Output: ${outputPath}`)
      } else {
        console.error("Export failed")
        process.exit(1)
      }
    })
  },
} satisfies CommandModule

export const VideoExportPresetsCommand = {
  command: "video export-presets",
  describe: "List available export presets",

  handler: async () => {
    const presets = FFmpeg.listPresets()

    console.log("\n📦 Available Export Presets:\n")
    console.log("  Platform/Use Case              | Aspect | Resolution   | Max Duration")
    console.log("  " + "─".repeat(70))

    for (const preset of presets) {
      const id = preset.id.padEnd(28)
      const aspect = preset.aspectRatio.padEnd(7)
      const res = `${preset.resolution.width}x${preset.resolution.height}`.padEnd(15)
      const dur = preset.maxDuration ? `${preset.maxDuration}s` : "none"
      console.log(`  ${id} | ${aspect} | ${res} | ${dur}`)
    }

    console.log()
  },
} satisfies CommandModule

export const VideoRunCommand = {
  command: "video run <askQuestion>",
  describe: "Run full video generation pipeline (plan -> build -> execute)",

  builder: (yargs) =>
    yargs
      .positional("askQuestion", {
        describe: "Video description",
        type: "string",
      })
      .option("provider", {
        describe: "Video provider to use",
        type: "string",
      })
      .option("mode", {
        describe: "Transition mode: auto or manual",
        type: "string",
        choices: ["auto", "manual"],
      })
      .option("pause-after", {
        describe: "Pause after phase: plan, build, execute, or edit",
        type: "string",
        choices: ["plan", "build", "execute", "edit"],
      }),

  handler: async (argv) => {
    const prompt = argv.prompt as string

    if (!prompt) {
      console.error("Please provide a video prompt")
      process.exit(1)
    }

    await bootstrap(process.cwd(), async () => {
      const log = Log.create({ service: "video.cli.run" })
      const cfg = await Config.get()

      const provider = (argv.provider as string) ?? cfg.video?.defaultProvider
      const transitionMode = (argv.mode as "auto" | "manual") ?? cfg.video?.transitionMode ?? "auto"
      const pauseAfter = argv.pauseAfter as string | undefined

      if (!provider) {
        console.error("No video provider configured. Run 'openvideo video providers' to see available providers.")
        console.error("Or set 'video.defaultProvider' in opencode.json")
        process.exit(1)
      }

      console.log(`\n🎬 Starting video generation pipeline`)
      console.log(`   Prompt: ${prompt}`)
      console.log(`   Provider: ${provider}`)
      console.log(`   Mode: ${transitionMode}`)
      console.log()

      const project = await VideoStorage.create(prompt.slice(0, 50), {
        defaultProvider: provider,
        defaultModel: cfg.video?.defaultModel,
        aspectRatio: cfg.video?.aspectRatio ?? "16:9",
        resolution: cfg.video?.resolution ?? "720p",
        continuity: cfg.video?.continuity ?? true,
      })

      console.log(`📁 Project: ${project.slug} (${project.id})`)
      console.log()

      const orchestrator = new VideoOrchestrator(project.id)

      console.log(`📝 Phase 1: PLAN`)
      console.log(`   Generating script...`)

      const script = await orchestrator.runPlan(prompt)

      console.log(`   ✓ Script created`)
      console.log(`   Title: ${script.title}`)
      console.log(`   Scenes: ${script.scenes.length}`)
      console.log()

      if (pauseAfter === "plan") {
        console.log(`⏸ Paused after plan. Run 'openvideo video continue ${project.id}' to continue.`)
        return
      }

      console.log("⏸ Ready to review script?")
      const reviewChoice = await askQuestion("Press Enter to review/edit, or 's' to skip: ")

      if (reviewChoice.toLowerCase() !== "s") {
        const editedScript = await editScriptInteractively(script)
        await VideoStorage.updateScript(project.id, editedScript)
        console.log("\n✓ Script saved, proceeding to build...")
        script.scenes = editedScript.scenes
      }

      console.log()
      console.log(`🎬 Phase 2: BUILD`)
      console.log(`   Breaking down into shots...`)

      const shots = await orchestrator.runBuild(script)

      console.log(`   ✓ Shots planned: ${shots.length}`)
      for (const shot of shots.slice(0, 5)) {
        console.log(`     - ${shot.description?.slice(0, 50) ?? "shot"} (${shot.duration}s)`)
      }
      if (shots.length > 5) {
        console.log(`     ... and ${shots.length - 5} more`)
      }
      console.log()

      if (pauseAfter === "build") {
        console.log(`⏸ Paused after build. Run 'openvideo video continue ${project.id}' to continue.`)
        return
      }

      console.log(`🎥 Phase 3: EXECUTE`)
      console.log(`   Generating videos (this may take a while)...`)

      let completed = 0
      const interval = setInterval(() => {
        const current = VideoStorage.get(project.id).then((p) => {
          if (p) {
            completed = p.shots.filter((s) => s.status === "completed").length
            process.stdout.write(`\r   Progress: ${completed}/${shots.length} shots completed`)
          }
        })
      }, 3000)

      const fragments = await orchestrator.runExecute(shots)

      clearInterval(interval)
      console.log(`\n   ✓ Generated: ${fragments.length} video fragments`)
      console.log()

      if (pauseAfter === "execute") {
        console.log(`⏸ Paused after execute. Run 'openvideo video continue ${project.id}' to continue.`)
        return
      }

      console.log(`✂️ Phase 4: EDIT`)
      console.log(`   Final assembly...`)

      const result = await orchestrator.runEdit(fragments)

      console.log(`   ✓ Video ready!`)
      console.log()

      console.log(`\n🎉 Video generation complete!`)
      console.log(`   Project ID: ${project.id}`)
      console.log(`   Mode: ${project.mode}`)

      if (fragments.length > 0) {
        console.log(`   Fragments: ${fragments.length}`)
      }

      return project
    })
  },
} satisfies CommandModule

export const VideoContinueCommand = {
  command: "video continue <projectId>",
  describe: "Continue a paused video generation pipeline",

  builder: (yargs) =>
    yargs
      .positional("projectId", {
        describe: "Project ID",
        type: "string",
      })
      .option("to", {
        describe: "Continue to phase: build, execute, or edit",
        type: "string",
        choices: ["build", "execute", "edit"],
      }),

  handler: async (argv) => {
    const projectId = argv.projectId as string
    const toPhase = argv.to as string | undefined

    if (!projectId) {
      console.error("Please provide a project ID")
      process.exit(1)
    }

    await bootstrap(process.cwd(), async () => {
      const project = await VideoStorage.get(projectId)

      if (!project) {
        console.error(`Project not found: ${projectId}`)
        process.exit(1)
      }

      console.log(`\n▶ Continuing project: ${project.title}`)
      console.log(`   Current mode: ${project.mode}`)
      console.log()

      const orchestrator = new VideoOrchestrator(projectId)

      if (project.mode === "plan" || toPhase === "build") {
        console.log("⏸ Ready to review script?")
        const reviewChoice = await askQuestion("Press Enter to review/edit, or 's' to skip: ")

        if (reviewChoice.toLowerCase() !== "s" && project.script) {
          const editedScript = await editScriptInteractively(project.script)
          await VideoStorage.updateScript(project.id, editedScript)
          console.log("\n✓ Script saved, proceeding to build...")
          project.script.scenes = editedScript.scenes
        }

        console.log()
        console.log(`🎬 Phase 2: BUILD`)
        const shots = await orchestrator.runBuild(project.script!)
        console.log(`   ✓ Shots planned: ${shots.length}`)
      }

      if (project.mode === "build" || toPhase === "execute") {
        console.log(`🎥 Phase 3: EXECUTE`)
        const fragments = await orchestrator.runExecute(project.shots)
        console.log(`   ✓ Generated: ${fragments.length} fragments`)
      }

      if (project.mode === "execute" || toPhase === "edit") {
        console.log(`✂️ Phase 4: EDIT`)
        await orchestrator.runEdit(project.fragments)
        console.log(`   ✓ Ready`)
      }

      console.log(`\n✅ Pipeline complete!`)
    })
  },
} satisfies CommandModule

export const VideoWatchCommand = {
  command: "video watch <projectId>",
  describe: "Watch real-time production dashboard",

  builder: (yargs) =>
    yargs.positional("projectId", {
      describe: "Project ID",
      type: "string",
    }),

  handler: async (argv) => {
    const projectId = argv.projectId as string

    if (!projectId) {
      console.error("Please provide a project ID")
      process.exit(1)
    }

    await bootstrap(process.cwd(), async () => {
      const project = await VideoStorage.get(projectId)

      if (!project) {
        console.error(`Project not found: ${projectId}`)
        process.exit(1)
      }

      await VideoDashboard.watch(projectId, (finalProject) => {
        const completed = finalProject.shots.filter((s) => s.status === "completed").length
        const failed = finalProject.shots.filter((s) => s.status === "failed").length

        console.log("\n\n✅ Generation complete!")
        console.log(`   Completed: ${completed}`)
        console.log(`   Failed: ${failed}`)
      })
    })
  },
} satisfies CommandModule
