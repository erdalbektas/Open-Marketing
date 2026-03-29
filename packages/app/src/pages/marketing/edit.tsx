import { createSignal, createEffect, onMount, For, Show, onCleanup } from "solid-js"
import { useParams, useNavigate } from "@solidjs/router"
import { Button } from "@opencode-ai/ui/button"
import { useServer } from "@/context/server"

export default function MarketingEdit() {
  const params = useParams()
  const navigate = useNavigate()
  const server = useServer()
  
  const [loading, setLoading] = createSignal(true)
  const [project, setProject] = createSignal<any>(null)
  
  const getBaseUrl = () => {
    return server.current?.http.url || ""
  }

  const fetchProject = async () => {
    try {
      const res = await fetch(`${getBaseUrl()}/video/${params.projectId}`)
      if (res.ok) {
        const data = await res.json()
        setProject(data)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  // Polling for status updates during execution/edit modes
  onMount(() => {
    fetchProject()
    const interval = setInterval(() => {
      if (project()?.mode === "execute" || project()?.mode === "edit") {
        fetchProject()
      }
    }, 3000)
    
    onCleanup(() => clearInterval(interval))
  })

  // Format the assets from the project object
  // Combine completed shots/fragments with generating/pending shots for the skeleton UX
  const getAssets = () => {
    const p = project()
    if (!p || !p.shots) return []
    
    return p.shots.map((shot: any) => {
      // Find the corresponding fragment if the final edit is done
      const f = p.fragments?.find((frag: any) => frag.shotId === shot.id)
      
      const isVideo = p.config?.defaultProvider !== "dalle" && p.config?.defaultProvider !== "midjourney" // simplistic check
      
      return {
        id: shot.id,
        status: shot.status,
        name: shot.description?.slice(0, 30) || "Scene Asset",
        type: isVideo ? "video" : "image",
        url: f?.path ? `${getBaseUrl()}/video/${p.id}/media/edit/${f.path.split('/').pop()}` : undefined, // Assuming fragment path
      }
    })
  }

  const handleRetry = async (shotId: string) => {
     // TODO: Implement a retry endpoint per shot. For now, we would trigger execution again.
     await fetch(`${getBaseUrl()}/video/${params.projectId}/execute`, { method: "POST" })
     fetchProject()
  }

  return (
    <div class="p-8 w-full h-full bg-background-base overflow-auto">
      <div class="flex items-center justify-between mb-8">
        <div>
          <h1 class="text-24-semibold mb-2 text-text-strong">
             {project()?.title ? `${project().title} Gallery` : "Marketing Gallery & Editor"}
          </h1>
          <p class="text-14-medium text-text-weak">
             <Show when={project()?.mode === "execute"}>
                Generating media assets... Please wait while the models render your shots.
             </Show>
             <Show when={project()?.mode === "edit" || project()?.mode === "plan"}>
                Review and edit your generated marketing assets.
             </Show>
          </p>
        </div>
        <div class="flex gap-2">
            <Button variant="secondary" onClick={() => fetchProject()}>
              Refresh
            </Button>
            <Button variant="secondary" onClick={() => navigate(`/${params.dir}`)}>
              Back to Dashboard
            </Button>
        </div>
      </div>

      <Show
        when={!loading() && project()}
        fallback={
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
             <div class="text-text-weak">Loading project data...</div>
          </div>
        }
      >
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <For each={getAssets()}>
            {(asset) => (
              <div class="group relative bg-surface-raised-base rounded-xl overflow-hidden border border-border-base shadow-sm hover:shadow-md transition-all duration-300">
                
                {/* Visual Preview Area */}
                <div class="aspect-[4/3] w-full bg-surface-base relative flex items-center justify-center overflow-hidden">
                  <Show when={asset.status === "completed" && asset.url}>
                    <Show when={asset.type === "image"}>
                      <img src={asset.url} alt={asset.name} class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    </Show>
                    <Show when={asset.type === "video"}>
                      <div class="absolute inset-0 bg-black/10 group-hover:bg-black/20 flex items-center justify-center z-10 transition-colors">
                        <div class="size-12 rounded-full bg-black/50 backdrop-blur border border-white/20 flex items-center justify-center text-white">
                          <div class="w-0 h-0 border-[8px] border-transparent border-l-white ml-2"></div>
                        </div>
                      </div>
                      <video src={asset.url} class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loop muted />
                    </Show>
                  </Show>

                  {/* Multi-Stage Loading UX */}
                  <Show when={asset.status === "pending" || asset.status === "generating"}>
                      <div class="animate-pulse bg-surface-raised-highest w-full h-full absolute inset-0"></div>
                      <div class="absolute inset-0 flex items-center justify-center flex-col z-10 p-4 text-center">
                         <div class="size-6 border-2 border-brand-base border-t-transparent rounded-full animate-spin mb-4"></div>
                         <p class="text-12-medium text-text-weak">
                            {asset.status === "pending" ? "Waiting in queue..." : "Generating with AI Model..."}
                         </p>
                      </div>
                  </Show>

                  {/* Partial Failure UX */}
                  <Show when={asset.status === "failed"}>
                      <div class="absolute inset-0 flex items-center justify-center flex-col z-10 p-4 text-center bg-surface-raised-highest text-icon-critical-base">
                         <svg class="w-8 h-8 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                           <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                         </svg>
                         <p class="text-12-medium text-text-strong">Generation Failed</p>
                      </div>
                  </Show>
                </div>

                <div class="p-5 flex flex-col gap-1 border-t border-border-base bg-background-base relative z-20">
                  <h3 class="text-16-medium text-text-strong truncate" title={asset.name}>{asset.name}</h3>
                  <div class="flex items-center justify-between mt-1">
                    <span class="px-2 py-0.5 rounded-full bg-surface-raised-highest text-12-medium text-text-weak capitalize">
                      {asset.type}
                    </span>
                    <span class={`text-12-medium ${asset.status === 'completed' ? 'text-icon-success-base' : asset.status === 'failed' ? 'text-icon-critical-base' : 'text-text-weak'}`}>
                       {asset.status}
                    </span>
                  </div>
                  
                  <div class="mt-4 pt-4 border-t border-surface-raised-highest flex justify-between">
                    <Show when={asset.status === "completed"}>
                        <Button variant="ghost" size="small" class="flex-1">Edit</Button>
                        <Button variant="primary" size="small" class="flex-1 ml-2">Download</Button>
                    </Show>
                    <Show when={asset.status === "failed"}>
                        <Button variant="secondary" size="small" class="flex-1" onClick={() => handleRetry(asset.id)}>Retry Generation</Button>
                    </Show>
                  </div>
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  )
}
