import { Hono } from "hono"
import { describeRoute, validator } from "hono-openapi"
import { resolver } from "hono-openapi"
import z from "zod"
import { errors } from "../error"
import { lazy } from "../../util/lazy"
import { VideoStorage } from "../../video/storage"
import { VideoOrchestrator } from "../../video/orchestrator"
import { Config } from "../../config/config"
import { Log } from "../../util/log"
import { ProjectID } from "../../project/schema"
import path from "path"
import { streamSSE } from "hono/streaming"
import { VideoDashboard } from "../../video/dashboard"
import Bun from "bun" // To serve files

const log = Log.create({ service: "server.video" })

export const VideoRoutes = lazy(() =>
  new Hono()
    .get(
      "/",
      describeRoute({
        summary: "List all video projects",
        operationId: "video.list",
        responses: {
          200: {
            description: "List of video projects",
            content: {
              "application/json": {
                schema: resolver(z.any().array()), // Using z.any() as a shortcut, ideally we'd use ProjectSchema
              },
            },
          },
        },
      }),
      async (c) => {
        const projects = await VideoStorage.list()
        return c.json(projects)
      },
    )
    .post(
      "/",
      describeRoute({
        summary: "Create a new video project",
        operationId: "video.create",
        responses: {
          200: {
            description: "Created video project",
            content: {
              "application/json": {
                schema: resolver(z.any()),
              },
            },
          },
        },
      }),
      validator("json", z.object({ prompt: z.string().min(1) })),
      async (c) => {
        const { prompt } = c.req.valid("json")
        const cfg = await Config.get()
        const title = prompt.slice(0, 50)
        
        const project = await VideoStorage.create(title, {
          defaultProvider: cfg.video?.defaultProvider ?? "runway",
          defaultModel: cfg.video?.defaultModel ?? "gen-3-alpha-turbo",
          aspectRatio: cfg.video?.aspectRatio ?? "16:9",
          resolution: cfg.video?.resolution ?? "720p",
          continuity: cfg.video?.continuity ?? true,
        })
        return c.json(project)
      },
    )
    .get(
      "/:projectId",
      describeRoute({
        summary: "Get a video project by ID",
        operationId: "video.get",
        responses: {
          200: {
            description: "Video project",
            content: {
              "application/json": {
                schema: resolver(z.any()),
              },
            },
          },
          ...errors(404),
        },
      }),
      validator("param", z.object({ projectId: z.string() })),
      async (c) => {
        const projectId = c.req.valid("param").projectId
        const project = await VideoStorage.get(projectId)
        if (!project) return c.notFound()
        return c.json(project)
      },
    )
    .post(
      "/:projectId/plan",
      describeRoute({
        summary: "Run video generation plan phase (script)",
        operationId: "video.plan",
        responses: {
          200: {
            description: "Generated script",
            content: {
              "application/json": { schema: resolver(z.any()) },
            },
          },
        },
      }),
      validator("param", z.object({ projectId: z.string() })),
      validator("json", z.object({ prompt: z.string() })),
      async (c) => {
        const projectId = c.req.valid("param").projectId
        const { prompt } = c.req.valid("json")
        const orchestrator = new VideoOrchestrator(projectId)
        const script = await orchestrator.runPlan(prompt)
        return c.json(script)
      },
    )
    .post(
      "/:projectId/build",
      describeRoute({
        summary: "Run video generation build phase (shots)",
        operationId: "video.build",
        responses: {
          200: {
            description: "Generated shots",
            content: {
              "application/json": { schema: resolver(z.any().array()) },
            },
          },
        },
      }),
      validator("param", z.object({ projectId: z.string() })),
      async (c) => {
        const projectId = c.req.valid("param").projectId
        const project = await VideoStorage.get(projectId)
        if (!project || !project.script) return c.notFound()
        
        const orchestrator = new VideoOrchestrator(projectId)
        const shots = await orchestrator.runBuild(project.script)
        return c.json(shots)
      },
    )
    .post(
      "/:projectId/execute",
      describeRoute({
        summary: "Run video generation execute phase (generate media)",
        operationId: "video.execute",
        responses: {
          200: {
            description: "Triggered execution",
            content: {
              "application/json": { schema: resolver(z.boolean()) },
            },
          },
        },
      }),
      validator("param", z.object({ projectId: z.string() })),
      async (c) => {
        const projectId = c.req.valid("param").projectId
        const project = await VideoStorage.get(projectId)
        if (!project || !project.shots) return c.notFound()
        
        // We run this async so the HTTP request doesn't block for 10 minutes
        log.info(`Backgrounding execute phase for ${projectId}`)
        const orchestrator = new VideoOrchestrator(projectId)
        orchestrator.runExecute(project.shots).catch(e => {
            log.error(`Execute phase failed for ${projectId}`, e)
        })
        
        return c.json(true)
      },
    )
    .post(
      "/:projectId/edit",
      describeRoute({
        summary: "Run video generation edit phase (assembly)",
        operationId: "video.edit",
        responses: {
          200: {
            description: "Triggered assembly",
            content: {
              "application/json": { schema: resolver(z.boolean()) },
            },
          },
        },
      }),
      validator("param", z.object({ projectId: z.string() })),
      async (c) => {
        const projectId = c.req.valid("param").projectId
        const project = await VideoStorage.get(projectId)
        if (!project || !project.fragments) return c.notFound()
        
        const orchestrator = new VideoOrchestrator(projectId)
        orchestrator.runEdit(project.fragments).catch(e => {
            log.error(`Edit phase failed for ${projectId}`, e)
        })
        
        return c.json(true)
      },
    )
    .get(
      "/:projectId/media/*",
      describeRoute({
        summary: "Serve static media files from a video project",
        operationId: "video.media",
        responses: {
          200: {
            description: "Media file binary",
          },
        },
      }),
      async (c) => {
        const projectId = c.req.param("projectId")
        const filepath = c.req.param("*") || ""
        const projectRoot = path.join(process.cwd(), ".openvideo", "projects", projectId || "")
        const fullPath = path.join(projectRoot, filepath)
        
        // Basic security check to prevent directory traversal
        if (!fullPath.startsWith(projectRoot)) {
            return c.notFound()
        }
        
        const file = Bun.file(fullPath)
        const exists = await file.exists()
        if (!exists) {
            return c.notFound()
        }
        
        return new Response(file)
      },
    )
)
