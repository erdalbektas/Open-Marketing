import { createSignal, Show } from "solid-js"
import { useParams, useNavigate } from "@solidjs/router"
import { Button } from "@opencode-ai/ui/button"
import { useServer } from "@/context/server"

export default function MarketingNew() {
  const params = useParams()
  const navigate = useNavigate()
  const server = useServer()
  
  const [prompt, setPrompt] = createSignal("")
  const [loading, setLoading] = createSignal(false)
  const [step, setStep] = createSignal<"prompt" | "review">("prompt")
  
  const [projectId, setProjectId] = createSignal("")
  const [scriptTitle, setScriptTitle] = createSignal("")
  const [scriptDescription, setScriptDescription] = createSignal("")

  const getBaseUrl = () => {
    return server.current?.http.url || ""
  }

  const handleCreatePlan = async () => {
    if (!prompt()) return
    setLoading(true)
    
    try {
      // 1. Create project
      const createRes = await fetch(`${getBaseUrl()}/video`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt() })
      })
      const project = await createRes.json()
      setProjectId(project.id)

      // 2. Generate plan
      const planRes = await fetch(`${getBaseUrl()}/video/${project.id}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt() })
      })
      const script = await planRes.json()
      
      setScriptTitle(script.title)
      setScriptDescription(script.description)
      setStep("review")
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleProduce = async () => {
    setLoading(true)
    try {
      // 1. Build shots
      await fetch(`${getBaseUrl()}/video/${projectId()}/build`, {
        method: "POST",
      })
      
      // 2. Execute background generation
      await fetch(`${getBaseUrl()}/video/${projectId()}/execute`, {
        method: "POST",
      })
      
      // Navigate to gallery
      navigate(`/${params.dir}/marketing/edit?projectId=${projectId()}`)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div class="p-8 w-full max-w-3xl mx-auto h-full bg-background-base overflow-auto">
      <div class="mb-8">
        <h1 class="text-24-semibold mb-2 text-text-strong">Create Marketing Campaign</h1>
        <p class="text-14-medium text-text-weak">Generate a cohesive marketing plan and multi-format media assets in one click.</p>
      </div>

      <Show when={step() === "prompt"}>
        <div class="bg-surface-raised-base rounded-xl p-6 border border-border-base shadow-sm">
          <label class="block text-14-medium text-text-strong mb-2">Campaign Prompt</label>
          <textarea
            class="w-full bg-surface-base border border-border-base rounded-md p-3 text-14-regular text-text-strong focus:outline-none focus:border-brand-base min-h-[120px] resize-y mb-4"
            placeholder="e.g. A vibrant summer campaign for our new citrus-flavored sparkling water..."
            value={prompt()}
            onInput={(e) => setPrompt(e.currentTarget.value)}
          />
          <div class="flex justify-end">
             <Button variant="primary" onClick={handleCreatePlan} disabled={loading() || !prompt()}>
               {loading() ? "Generating Plan..." : "Generate Marketing Plan"}
             </Button>
          </div>
        </div>
      </Show>

      <Show when={step() === "review"}>
        <div class="bg-surface-raised-base rounded-xl p-6 border border-border-base shadow-sm flex flex-col gap-4">
          <div class="flex items-center justify-between">
            <h2 class="text-16-semibold text-text-strong">Review Generated Plan</h2>
            <Button variant="ghost" size="small" onClick={() => setStep("prompt")}>Back</Button>
          </div>

          <div>
             <label class="block text-14-medium text-text-strong mb-1">Campaign Title</label>
             <input
               class="w-full bg-surface-base border border-border-base rounded-md p-2 text-14-regular text-text-strong"
               value={scriptTitle()}
               onInput={(e) => setScriptTitle(e.currentTarget.value)}
             />
          </div>

          <div>
             <label class="block text-14-medium text-text-strong mb-1">Campaign Director's Brief</label>
             <textarea
               class="w-full bg-surface-base border border-border-base rounded-md p-3 text-14-regular text-text-strong min-h-[100px]"
               value={scriptDescription()}
               onInput={(e) => setScriptDescription(e.currentTarget.value)}
             />
          </div>

          <div class="bg-surface-base p-4 rounded-md border border-border-weak mt-2 flex justify-between items-center">
             <div>
                <p class="text-14-semibold text-text-strong">Ready for Production</p>
                <p class="text-12-regular text-text-weak">Proceeding will consume generation credits and take approximately 3-5 minutes.</p>
             </div>
             <Button variant="primary" onClick={handleProduce} disabled={loading()}>
               {loading() ? "Initializing..." : "Approve & Produce Assets"}
             </Button>
          </div>
        </div>
      </Show>
    </div>
  )
}
