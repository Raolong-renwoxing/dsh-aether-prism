<div align="center">

# ✨ DSH Aether Prism

**A native visual & interactive UI plugin for DeepSeek Harness Desktop — featuring multi-style themes, tactile liquid effort & context meters, instant model search, and playful pixel pets.**

[简体中文](./README.md) · [English](./README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg)](./LICENSE)
[![DSH Compatibility](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.3-a78bfa.svg)](#quick-start)

</div>

---

## Screenshots

### Main Interface · Prism Dark × Composer Halo × Pixel Pets
![Main Overview](./assets/screenshots/overview.png)

### Liquid Effort Chamber · Drag or Scroll to Tune Reasoning Depth
![Horizontal Liquid Effort Jar](./assets/screenshots/effort-chamber.png)

### Live Context Test Tube · Real-Time Session Usage at a Glance
![Vertical Ionized Context Tube](./assets/screenshots/context-tube.png)

### Appearance Studio · One-Click Skins, Palettes, Toggles & Wallpapers
![Appearance Studio](./assets/screenshots/appearance-studio.png)

---

## What You Can Do

- **🎨 3 Distinct Skins × 5 Palettes**
  - **Prism**: Smoked glass depth with soft ambient glows for everyday work.
  - **Studio**: Editorial serif typography designed for calm, long-form reading.
  - **Terminal**: Crisp monospace grid for a clean, distraction-free coding vibe.
  - Pick from Obsidian, Warm, Crystal, Alabaster, or **Auto** (follows your OS light/dark theme), plus custom accent colors.
- **🧪 Tactile Liquid Reasoning Effort Control**
  - **Drag** or **scroll your mouse wheel** directly on the liquid capsule in the composer toolbar to shift smoothly across *Low / Balanced / High / Max* tiers with crisp glass-drop audio feedback.
  - **Double-click** the capsule (or click the expand icon) to open the full tuning chamber and switch between **Liquid Jar**, **Nebula Track**, and **Auto Cut-Crystal** styles.
- **🫧 Real-Time Context Test Tube**
  - Watch your live context usage right next to the model chip — it updates in real time as you chat or switch conversations (automatically resetting to `0%` on a fresh session).
  - Click the tube to inspect active model routing, system/conversation/tools breakdown, adaptive scale marks, and one-click local temp cache cleanup.
- **🔍 Instant Model & Route Picker**
  - Automatically lists the models configured in your local DSH profile with crisp brand icons. Open, type to filter, and select with `↑` `↓` `Enter`.
- **🌈 Composer Glow Halo & Reading Helpers**
  - A subtle animated glow around the input box shifts color with your effort tier and speeds up while typing or thinking (choose *Comet*, *Dual*, *Aurora*, or *Off*).
  - Long code blocks get a handy sticky header with one-click **Fold/Expand** and **Copy** buttons.
- **🐋 Interactive Pixel Pet Trio (Deepy, Clawd & Agy)**
  - Three tiny pixel companions resting above your composer: click them for playful dialogue and energy-orb animations, or hover to stack them into a pyramid. Don't need them? Toggle them off anytime for a completely clean workspace.
- **🖼️ Local Static & Video Wallpapers**
  - Point to any local image (`PNG/JPG/WebP/GIF/AVIF`) or video (`MP4/WebM`) inside Appearance Studio, then tune blur and eye-comfort overlay opacity. Videos pause automatically when the window loses focus.

---

## Quick Start

> **Requirements**: DeepSeek Harness Desktop / Web (`>= 0.2.2-rc.3`). The release bundle has **zero external runtime dependencies** — just install and restart (or reload) DSH.

### Option 1: Install Directly via DSH Create Mode or Plugin Page (Recommended)

No git clone or manual build needed. Paste either specifier directly into **DSH Create Mode** (e.g., *"Install this plugin for me"*) or the DSH Plugin page:

- **Pre-built GitHub `dist` branch (recommended)**:
  ```text
  Raolong-renwoxing/dsh-aether-prism#dist
  ```
- **GitHub Release `.tgz` tarball (pinned version)**:
  ```text
  https://github.com/Raolong-renwoxing/dsh-aether-prism/releases/download/v0.1.0/dsh-aether-prism-0.1.0.tgz
  ```

### Option 2: DSH CLI One-Liner

```bash
# For DSH Desktop (replace "desktop" with "web" if using DSH Web)
dsh plugin --profile desktop add Raolong-renwoxing/dsh-aether-prism#dist

# Or install directly from the Release .tgz URL / local file
dsh plugin --profile desktop add https://github.com/Raolong-renwoxing/dsh-aether-prism/releases/download/v0.1.0/dsh-aether-prism-0.1.0.tgz
```

### Option 3: Local Source Build (For Contributors)

```bash
git clone https://github.com/Raolong-renwoxing/dsh-aether-prism.git
cd dsh-aether-prism
pnpm install
pnpm run build
pnpm run link:desktop   # Auto-backs up profile package.json; run pnpm run unlink:desktop to undo
```

### Try It in Your Browser First
Want to explore all themes and controls without touching your DSH profile? Launch the built-in preview page:
```bash
pnpm run preview
# Open http://127.0.0.1:4173 in your browser
```

### Clean Uninstall
- Installed via DSH Create Mode / CLI: remove `dsh-aether-prism` in the Plugins page or run `dsh plugin --profile desktop remove dsh-aether-prism`, then restart DSH.
- Linked from local source: run `pnpm run unlink:desktop`.

---

## Shortcuts & Everyday Tips

| Action / Shortcut | What It Does |
| :--- | :--- |
| `Alt + Shift + P` | Open / close **Appearance Studio** (all skins, toggles, and wallpaper settings) |
| `Alt + Z` | Focus mode: collapse / expand the left sidebar |
| `Alt + ↑` / `Alt + ↓` | Jump up / down across conversation turns (when Turn Rail is enabled) |
| `Esc` | Close the currently open popover or studio modal |
| Drag / Scroll the Liquid Capsule | Change reasoning effort tier (double-click to expand the macro chamber) |
| Click the Mini Context Tube | View live context usage details and clear temp cache |
| Click the Pixel Pets / Hover → Stack | Trigger playful dialogues, orb-toss animations, and pet stacking |

---

## FAQ

**Will this slow down DSH Desktop?**  
No. Animations automatically enter idle sleep when settled (enabled by default), video wallpapers pause whenever the window is in the background, and disabled features leave zero extra elements on screen.

**Can I turn off individual visual effects?**  
Yes! Press `Alt + Shift + P` to open Appearance Studio — every feature (halo, cursor glow, pixel pets, sound effects, wallpaper, ink streaming, code folding) can be toggled independently and takes effect immediately.

**How do I update after pulling new changes?**  
Just run `pnpm run build`. Since `link:desktop` links the folder directly, you don't need to re-link.

---

## Acknowledgments

This project's visual design and native DSH plugin workflow were inspired by the following open-source projects and authors — huge thanks to them:

- [**@RMvdesi** — `RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism): Inspiration for the optical glass aesthetic, context tube gauge, and multi-style visual language.
- [**@Nwflower** — `Nwflower/dsh-claude-style`](https://github.com/Nwflower/dsh-claude-style): Reference for native DeepSeek Harness plugin integration and non-intrusive styling patterns.
- [**@lobehub** — `lobehub/lobe-icons`](https://github.com/lobehub/lobe-icons): Offline brand vector icons via `@lobehub/icons-static-svg`.

---

## License

[MIT](./LICENSE) © [Raolong-renwoxing](https://github.com/Raolong-renwoxing)
