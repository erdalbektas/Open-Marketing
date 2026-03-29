<p align="center">
  <picture>
    <img src="packages/console/app/src/asset/logo-ornate-light.svg" alt="OpenMarketing logo">
  </picture>
</p>
<p align="center"><b>The open-source, transparent, and locally deployed AI Marketing Tool.</b></p>

---

## 🚀 Welcome to OpenMarketing

OpenMarketing is a complete, end-to-end framework for automating and managing your marketing campaigns. Built on the robust **OpenCode** architecture, it transforms AI-driven media generation from a black box into a completely transparent, locally orchestrated pipeline.

Whether you need square Instagram promos, vertical TikTok videos, or widescreen YouTube assets, OpenMarketing orchestrates the plan, generates the media, and provides a polished gallery UI to manage your campaigns.

### 🌟 Core Philosophy

- **100% Open Source:** Built for the community. You own the code, the pipeline, and the assets it generates. 
- **Transparent AI Orchestration:** No hidden logic. The `marketing_pipeline.log` records every step of your generated campaign—from the initial written script down to each individual ffmpeg encoding step. You see exactly what failed and why.
- **Local Deployment & Ownership:** Your marketing strategy remains yours. Run the entire frontend UI, editing gallery, and orchestration backend locally on your own machine. Host your generated videos right on your local filesystem without relying on proprietary third-party cloud storage.
- **Provider Agnostic:** Hook into open-source models, local Ollama models, or enterprise Video APIs without being locked into a single ecosystem.

---

## 🛠 Features

1. **Campaign Creation Wizard (`/marketing/new`)**
   - Provide a simple seed idea (e.g., "A vibrant summer campaign for sparkling water").
   - The AI generates a multi-scene Director's brief and marketing plan for you to review and adjust *before* spending compute.
   
2. **Video Orchestrator Backend**
   - Headless background generation of parallel video/image shots based on your approved marketing plan.
   - Built with local FFmpeg capabilities to automatically frame, trim, and composite videos natively.

3. **Multi-Stage Editor Gallery (`/marketing/edit`)**
   - View your campaign holistically in a polished Single Page Application (SPA).
   - Real-time skeleton loading UX reflects deep AI statuses ("Waiting in queue..." -> "Generating..." -> "Complete").
   - Partial failure resiliency: Individually retry specific failed scenes without losing the rest of your campaign.

4. **Apparent Pipeline Logging**
   - Check `marketing_pipeline.log` in your repository root to trail every success and error event.

---

## 💻 Getting Started (Local Development)

Because OpenMarketing runs entirely locally, getting started is straightforward. 

### Prerequisites
- [Bun](https://bun.sh/) (Runtime & Package Manager)
- [FFmpeg](https://ffmpeg.org/download.html) (Required for video compositing and framing)
  - *macOS*: `brew install ffmpeg`
  - *Linux*: `sudo apt install ffmpeg`
  - *Windows*: `winget install ffmpeg`

### Installation

```bash
# Clone the repository
git clone https://github.com/erdalbektas/Open-Marketing.git
cd Open-Marketing

# Install dependencies via Bun
bun install

# Start the local development server (Frontend and Backend)
bun run dev
```

### Usage
Once the local server is running:
1. Open your browser to the local loopback address provided by Vite/SolidJS.
2. Select your project directory in the UI.
3. Navigate to the **Campaign Wizard** at `/:dir/marketing/new` to kickoff your first AI campaign.

---

## 🤝 Contributing & Community

OpenMarketing thrives on the open-source community. If you are a developer, designer, or marketer with ideas to improve the orchestrator, create new provider integrations, or enhance the dashboard UI, please check out our [Contributing Documentation](./CONTRIBUTING.md).

*Open-Marketing is fully independent and self-contained. All orchestration, AI pipeline, and video generation logic lives in this repository.*
