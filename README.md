<div align="center">

# ✨ DSH Aether Prism

**让 DeepSeek Harness Desktop 拥有灵动光学质感、可视化算力/上下文仪表与桌面像素萌宠的原生 UI 插件**

[简体中文](./README.md) · [English](./README.en.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg)](./LICENSE)
[![DSH Compatibility](https://img.shields.io/badge/DSH-%3E%3D0.2.2--rc.3-a78bfa.svg)](#快速安装与启用)

</div>

---

## 界面预览

### 主界面 · 光学棱镜 × 走马灯光圈 × 像素三宠
![主界面总览](./assets/screenshots/overview.png)

### 液态算力调谐舱 · 拖拽/滚轮无级切档
![横向磁吸液态算力罐](./assets/screenshots/effort-chamber.png)

### 实时上下文试管 · 占用一目了然
![深海电离上下文试管](./assets/screenshots/context-tube.png)

### 外观工作室 · 一键切换风格、配色与壁纸
![外观与流体光学工作室](./assets/screenshots/appearance-studio.png)

---

## 你能用它做什么？

- **🎨 三套风格 × 五种配色，随心切换**
  - **光学棱镜 (Prism)**：通透玻璃质感与柔光氛围，适合日常主力使用。
  - **纸感编辑室 (Studio)**：柔和衬线阅读体验，长文阅读与写作更护眼。
  - **极简终端 (Terminal)**：硬朗等宽栅格风格，清爽专注写代码。
  - 支持深空黑曜 / 暖炭玄岩 / 白昼冷晶 / 暖白画册，也可直接「跟随系统」自动切换深浅色。
- **🧪 像倒水一样调节推理深度**
  - 直接在输入框工具栏的**液态胶囊**上**左右拖拽**或**滚动鼠标滚轮**，就能在「极速 / 均衡 / 深度 / 极限」之间顺滑切换，附带清脆的玻璃液滴音效。
  - **双击胶囊**（或点右侧展开图标）可打开大号调谐舱，并可在「磁吸液态罐 / 星云粒子轨 / Auto 切工水晶」三种视觉样式之间切换。
- **🫧 实时上下文玻璃试管**
  - 每次发消息或切换新对话时，左侧迷你试管会实时反映当前对话的上下文占用（切换到全新对话自动归零）。
  - 点击试管可展开详情：查看当前模型路由、系统/对话/工具占用比例、可用窗口刻度，以及一键清理插件临时缓存。
- **🔍 极速模型切换器**
  - 自动读取你本机 DSH 已配置的所有模型与渠道，带官方品牌图标；点开即可输入关键词搜索，用 `↑` `↓` `Enter` 快速切换。
- **🌈 输入框流光与专注阅读增强**
  - 输入框自带随推理档位变色的柔光边框（支持单弧彗星 / 双极追光 / 全周棱镜环 / 关闭），聚焦或思考时自动加速。
  - 长代码块自动添加顶部栏，支持一键**折叠/展开**与**复制**；支持一键隐藏侧边栏进入专注模式。
- **🐋 桌面像素三宠（Deepy / Clawd / Agy）**
  - 趴在输入框上方的三只小可爱：点击它们会触发对话彩蛋和「借点智力」互动动画，悬停还可以让它们玩「叠叠乐」。不喜欢随时可在工作室里一键关闭，不留任何占位。
- **🖼️ 本地静态 / 动态壁纸**
  - 在外观工作室填入本机图片（PNG/JPG/WebP/GIF/AVIF）或视频（MP4/WebM）路径，自由调节模糊度与护眼蒙版透明度；窗口切到后台时视频会自动暂停，不额外耗电。

---

## 快速安装与启用

> **前提条件**：DeepSeek Harness Desktop / Web (`>= 0.2.2-rc.3`)。本插件预编译产物**零第三方运行时依赖**，安装后重启（或刷新）DSH 即可生效。

### 方式一：在 DSH「创造模式」或插件页直接安装（推荐）

无需克隆源码、无需手动构建，直接把以下任一地址粘贴到 **DSH 创造模式**（例如对它说「帮我安装这个插件」）或官方插件页：

- **GitHub 预编译发布分支（推荐，随时跟进最新版）**：
  ```text
  Raolong-renwoxing/dsh-aether-prism#dist
  ```
- **GitHub Release 离线安装包（`.tgz` 固定版本）**：
  ```text
  https://github.com/Raolong-renwoxing/dsh-aether-prism/releases/download/v0.1.0/dsh-aether-prism-0.1.0.tgz
  ```

### 方式二：DSH 终端命令一键安装

```bash
# 安装到 Desktop 版（如使用 Web 版，将 desktop 改为 web）
dsh plugin --profile desktop add Raolong-renwoxing/dsh-aether-prism#dist

# 或直接安装 Release .tgz 压缩包（支持 URL 或本地下载后的文件路径）
dsh plugin --profile desktop add https://github.com/Raolong-renwoxing/dsh-aether-prism/releases/download/v0.1.0/dsh-aether-prism-0.1.0.tgz
```

### 方式三：从源码本地开发挂载

```bash
git clone https://github.com/Raolong-renwoxing/dsh-aether-prism.git
cd dsh-aether-prism
pnpm install
pnpm run build
pnpm run link:desktop   # 自动备份原有配置，如需卸载运行 pnpm run unlink:desktop
```

### 想要先在浏览器里体验？
无需安装到 DSH，运行内置预览页即可试玩全部外观与交互：
```bash
pnpm run preview
# 打开浏览器访问 http://127.0.0.1:4173
```

### 卸载还原
- 通过 DSH 插件/创造模式安装的：在插件管理页移除 `dsh-aether-prism`，或运行 `dsh plugin --profile desktop remove dsh-aether-prism` 后重启即可完全恢复原版界面。
- 通过源码 `link:desktop` 挂载的：运行 `pnpm run unlink:desktop`。

---

## 日常使用小贴士 & 快捷键

| 操作 / 快捷键 | 效果 |
| :--- | :--- |
| `Alt + Shift + P` | 打开 / 关闭 **外观与流体光学工作室**（所有开关与壁纸设置都在这里） |
| `Alt + Z` | 专注模式：快速收起 / 展开左侧边栏 |
| `Alt + ↑` / `Alt + ↓` | 在对话轮次之间上下快速跳转（开启轮次导轨时） |
| `Esc` | 快速关闭当前打开的弹窗或设置面板 |
| 拖拽 / 滚轮滚动液态胶囊 | 切换推理档位（双击胶囊打开大号调谐舱） |
| 点击工具栏左侧迷你试管 | 展开当前会话的上下文占用详情与缓存清理 |
| 点击像素小宠 / 悬停点「叠叠乐」 | 触发趣味互动台词、抛能量球与叠罗汉彩蛋 |

---

## 常见问题

**Q：会拖慢 DSH 或一直占 CPU 吗？**  
A：不会。所有流体动画在静止后会自动进入休眠（默认开启），动态壁纸在窗口失焦或最小化时自动暂停，像素宠物和壁纸关闭后零占用。

**Q：想换回纯清爽界面怎么办？**  
A：按 `Alt + Shift + P` 打开外观工作室，每个特效（光圈、光标光晕、像素三宠、音效、壁纸、水墨流式吐字等）都可以独立关闭，设置实时生效并自动保存。

**Q：更新代码后需要重新挂载吗？**  
A：不需要。因为 `link:desktop` 是链接挂载，拉取新代码后只需执行 `pnpm run build` 即可生效。

---

## 致谢（Acknowledgments）

本项目的视觉灵感与原生插件接入思路得益于以下优秀的开源项目与原作者，特此致谢：

- [**@RMvdesi** — `RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism)：光学玻璃质感、上下文试管仪表与多流派皮肤的视觉语言灵感来源。
- [**@Nwflower** — `Nwflower/dsh-claude-style`](https://github.com/Nwflower/dsh-claude-style)：DeepSeek Harness 原生插件双半挂载方式与低侵入集成思路参考。
- [**@lobehub** — `lobehub/lobe-icons`](https://github.com/lobehub/lobe-icons)：提供离线内置的 AI 品牌矢量图标（`@lobehub/icons-static-svg`）。

---

## License

[MIT](./LICENSE) © [Raolong-renwoxing](https://github.com/Raolong-renwoxing)
