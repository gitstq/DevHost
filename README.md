<p align="center">
  <h1 align="center">🚀 DevHost</h1>
  <p align="center">
    <strong>Lightweight Local Development Domain Intelligent Management Engine</strong><br/>
    轻量级本地开发域名智能管理引擎
  </p>
  <p align="center">
    Replace messy port numbers with stable, readable <code>.localhost</code> domains<br/>
    将混乱的端口号替换为稳定、可读的 <code>.localhost</code> 域名
  </p>
</p>

<p align="center">
  <a href="#-简体中文">简体中文</a> ·
  <a href="#-繁體中文">繁體中文</a> ·
  <a href="#-english">English</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-%3E%3D16.0.0-green?logo=node.js" alt="Node.js"/>
  <img src="https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/License-MIT-yellow?logo=opensourceinitiative" alt="License"/>
  <img src="https://img.shields.io/badge/Dependencies-0-orange" alt="Zero Dependencies"/>
</p>

---

## 🎉 简体中文

### 项目介绍

DevHost 是一款**轻量级本地开发域名智能管理引擎**，专为解决多项目并行开发时的端口管理混乱问题而设计。

**解决的痛点：**
- 🔢 记不住哪个项目跑在哪个端口上？（3000? 5173? 8080? 4200?）
- 🔄 多个项目同时开发时端口冲突频发？
- 📝 每次都要翻看 `package.json` 才能确认启动命令？
- 🌐 想要用域名代替 IP:端口 访问本地服务？

**DevHost 让你只需记住一个域名：**
```
http://myapp.localhost       → 自动转发到 http://localhost:3000
http://admin-panel.localhost → 自动转发到 http://localhost:5173
https://api.myapp.localhost  → 自动转发到 https://localhost:8080
```

### ✨ 核心特性

- 🎯 **零外部依赖** — 纯 Node.js 原生 API 实现，无需安装任何第三方包
- 🔍 **智能框架检测** — 自动识别 Next.js、Vite、React、Vue、Angular、Astro、SvelteKit、Nuxt 等 20+ 框架
- 🔢 **自动端口发现** — 从 `package.json` 脚本中智能提取端口号
- 🌐 **HTTPS 开箱即用** — 内置自签名证书自动生成，一键启用 HTTPS
- 🌳 **Git Worktree 感知** — 自动为每个 worktree 分配独立子域名
- 📋 **子域名路由** — 支持 `api.myapp.localhost` 等多级子域名映射
- 🎨 **精美终端 UI** — 彩色输出、表格展示、实时请求日志
- ⚡ **WebSocket 支持** — 完整的 WebSocket 双向代理转发
- 💾 **配置持久化** — 全局配置 + 项目级配置，一次设置永久生效

### 🚀 快速开始

**环境要求：**
- Node.js >= 16.0.0
- npm >= 7.0.0（或 yarn / pnpm）

**安装：**

```bash
# 克隆仓库
git clone https://github.com/gitstq/DevHost.git
cd DevHost

# 安装开发依赖并编译
npm install
npm run build

# 全局链接（可选）
npm link
```

**使用：**

```bash
# 添加当前项目（自动检测框架和端口）
devhost add

# 添加项目并指定端口和名称
devhost add --port 3000 --name myapp

# 启用 HTTPS
devhost add --port 3000 --name myapp --https

# 添加子域名
devhost add --port 3000 --name myapp --subdomain api

# 列出所有已注册项目
devhost list

# 启动代理服务器
devhost start

# 启动并显示详细日志
devhost start --verbose

# 查看服务器状态
devhost status

# 停止服务器
devhost stop

# 移除项目
devhost remove myapp

# DNS 配置管理
devhost dns install
devhost dns uninstall
```

### 📖 详细使用指南

**项目自动检测：**

DevHost 会自动读取当前目录的 `package.json`，识别项目使用的框架和常用端口：

```bash
$ devhost add

[19:00:00] INFO   正在检测项目信息...
[19:00:00] INFO   检测到框架: Vite
[19:00:00] INFO   检测到端口: 5173
[19:00:00]  OK    项目 "my-project" 已添加
  名称:     my-project
  域名:     my-project.localhost
  端口:     5173
  框架:     Vite
  HTTPS:    未启用
```

**自定义代理端口：**

```bash
# 使用非特权端口启动代理（推荐）
devhost start --proxy-port 8080 --https-port 8443
```

**项目配置文件：**

在项目根目录创建 `.devhost.json` 进行项目级配置：

```json
{
  "name": "myapp",
  "port": 3000,
  "domain": "myapp.localhost",
  "https": true,
  "subdomains": {
    "api": 8080,
    "admin": 5173
  }
}
```

**Git Worktree 支持：**

当项目使用 Git Worktree 时，DevHost 会自动检测并为每个 worktree 分配子域名：

```bash
$ devhost add

[19:00:00] INFO   检测到 Git Worktree
[19:00:00] INFO   分支: feature/login → feature-login.myapp.localhost
[19:00:00] INFO   分支: feature/dashboard → feature-dashboard.myapp.localhost
```

### 💡 设计思路与迭代规划

**设计理念：**
- **零依赖哲学** — 不引入任何第三方运行时依赖，确保最大兼容性和最小安装体积
- **约定优于配置** — 智能检测项目框架和端口，减少手动配置
- **渐进增强** — 基础功能零配置可用，高级功能按需开启

**技术选型：**
- TypeScript — 类型安全，开发体验好
- Node.js 原生模块 — 零依赖，跨平台兼容

**后续迭代计划：**
- [ ] Web 管理面板
- [ ] Docker 支持
- [ ] 系统托盘集成
- [ ] 流量录制与回放
- [ ] 请求/响应 Mock 功能
- [ ] 多语言终端输出

### 📦 打包与部署指南

**作为 npm 包安装：**

```bash
# 从源码安装
git clone https://github.com/gitstq/DevHost.git
cd DevHost
npm install
npm run build
npm link
```

**作为独立工具使用：**

```bash
# 编译后直接使用
node /path/to/DevHost/dist/index.js start
```

**兼容环境：**
- ✅ macOS (x64 / ARM64)
- ✅ Linux (x64 / ARM64)
- ✅ Windows (x64)
- ✅ Node.js >= 16.0.0

### 🤝 贡献指南

欢迎贡献！请遵循以下规范：

1. Fork 本仓库
2. 创建功能分支：`git checkout -b feat/amazing-feature`
3. 提交更改：`git commit -m 'feat: 添加某个功能'`
4. 推送分支：`git push origin feat/amazing-feature`
5. 提交 Pull Request

**提交规范：**
- `feat:` 新增功能
- `fix:` 修复问题
- `docs:` 文档更新
- `refactor:` 代码重构
- `perf:` 性能优化
- `test:` 测试相关
- `chore:` 构建/工具变更

### 📄 开源协议

本项目基于 [MIT](LICENSE) 协议开源。

---

## 🎉 繁體中文

### 專案介紹

DevHost 是一款**輕量級本地開發域名智慧管理引擎**，專為解決多專案並行開發時的連接埠管理混亂問題而設計。

**解決的痛點：**
- 🔢 記不住哪個專案跑在哪個連接埠上？（3000? 5173? 8080? 4200?）
- 🔄 多個專案同時開發時連接埠衝突頻發？
- 📝 每次都要翻看 `package.json` 才能確認啟動命令？
- 🌐 想要用網域名稱代替 IP:連接埠 存取本地服務？

**DevHost 讓你只需記住一個網域名稱：**
```
http://myapp.localhost       → 自動轉發到 http://localhost:3000
http://admin-panel.localhost → 自動轉發到 http://localhost:5173
https://api.myapp.localhost  → 自動轉發到 https://localhost:8080
```

### ✨ 核心特性

- 🎯 **零外部依賴** — 純 Node.js 原生 API 實現，無需安裝任何第三方套件
- 🔍 **智慧框架偵測** — 自動識別 Next.js、Vite、React、Vue、Angular、Astro、SvelteKit、Nuxt 等 20+ 框架
- 🔢 **自動連接埠探索** — 從 `package.json` 腳本中智慧提取連接埠號
- 🌐 **HTTPS 開箱即用** — 內建自簽名憑證自動生成，一鍵啟用 HTTPS
- 🌳 **Git Worktree 感知** — 自動為每個 worktree 分配獨立子網域
- 📋 **子網域路由** — 支援 `api.myapp.localhost` 等多級子網域映射
- 🎨 **精美終端 UI** — 彩色輸出、表格展示、即時請求日誌
- ⚡ **WebSocket 支援** — 完整的 WebSocket 雙向代理轉發
- 💾 **設定持久化** — 全域設定 + 專案級設定，一次設定永久生效

### 🚀 快速開始

**環境要求：**
- Node.js >= 16.0.0
- npm >= 7.0.0（或 yarn / pnpm）

**安裝：**

```bash
# 克隆倉庫
git clone https://github.com/gitstq/DevHost.git
cd DevHost

# 安裝開發依賴並編譯
npm install
npm run build

# 全域連結（可選）
npm link
```

**使用：**

```bash
# 新增當前專案（自動偵測框架和連接埠）
devhost add

# 新增專案並指定連接埠和名稱
devhost add --port 3000 --name myapp

# 啟用 HTTPS
devhost add --port 3000 --name myapp --https

# 新增子網域
devhost add --port 3000 --name myapp --subdomain api

# 列出所有已註冊專案
devhost list

# 啟動代理伺服器
devhost start

# 啟動並顯示詳細日誌
devhost start --verbose

# 查看伺服器狀態
devhost status

# 停止伺服器
devhost stop

# 移除專案
devhost remove myapp

# DNS 設定管理
devhost dns install
devhost dns uninstall
```

### 📖 詳細使用指南

**專案自動偵測：**

DevHost 會自動讀取當前目錄的 `package.json`，識別專案使用的框架和常用連接埠：

```bash
$ devhost add

[19:00:00] INFO   正在偵測專案資訊...
[19:00:00] INFO   偵測到框架: Vite
[19:00:00] INFO   偵測到連接埠: 5173
[19:00:00]  OK    專案 "my-project" 已新增
  名稱:     my-project
  網域:     my-project.localhost
  連接埠:   5173
  框架:     Vite
  HTTPS:    未啟用
```

**自訂代理連接埠：**

```bash
# 使用非特權連接埠啟動代理（推薦）
devhost start --proxy-port 8080 --https-port 8443
```

**專案設定檔：**

在專案根目錄建立 `.devhost.json` 進行專案級設定：

```json
{
  "name": "myapp",
  "port": 3000,
  "domain": "myapp.localhost",
  "https": true,
  "subdomains": {
    "api": 8080,
    "admin": 5173
  }
}
```

**Git Worktree 支援：**

當專案使用 Git Worktree 時，DevHost 會自動偵測並為每個 worktree 分配子網域：

```bash
$ devhost add

[19:00:00] INFO   偵測到 Git Worktree
[19:00:00] INFO   分支: feature/login → feature-login.myapp.localhost
[19:00:00] INFO   分支: feature/dashboard → feature-dashboard.myapp.localhost
```

### 💡 設計思路與迭代規劃

**設計理念：**
- **零依賴哲學** — 不引入任何第三方執行期依賴，確保最大相容性和最小安裝體積
- **約定優於設定** — 智慧偵測專案框架和連接埠，減少手動設定
- **漸進增強** — 基礎功能零設定可用，進階功能按需開啟

**技術選型：**
- TypeScript — 型別安全，開發體驗佳
- Node.js 原生模組 — 零依賴，跨平台相容

**後續迭代計畫：**
- [ ] Web 管理面板
- [ ] Docker 支援
- [ ] 系統匣整合
- [ ] 流量錄製與回放
- [ ] 請求/回應 Mock 功能
- [ ] 多語言終端輸出

### 📦 打包與部署指南

**作為 npm 套件安裝：**

```bash
# 從原始碼安裝
git clone https://github.com/gitstq/DevHost.git
cd DevHost
npm install
npm run build
npm link
```

**作為獨立工具使用：**

```bash
# 編譯後直接使用
node /path/to/DevHost/dist/index.js start
```

**相容環境：**
- ✅ macOS (x64 / ARM64)
- ✅ Linux (x64 / ARM64)
- ✅ Windows (x64)
- ✅ Node.js >= 16.0.0

### 🤝 貢獻指南

歡迎貢獻！請遵循以下規範：

1. Fork 本倉庫
2. 建立功能分支：`git checkout -b feat/amazing-feature`
3. 提交變更：`git commit -m 'feat: 新增某個功能'`
4. 推送分支：`git push origin feat/amazing-feature`
5. 提交 Pull Request

**提交規範：**
- `feat:` 新增功能
- `fix:` 修復問題
- `docs:` 文件更新
- `refactor:` 程式碼重構
- `perf:` 效能最佳化
- `test:` 測試相關
- `chore:` 建構/工具變更

### 📄 開源協議

本專案基於 [MIT](LICENSE) 協議開源。

---

## 🎉 English

### Project Introduction

DevHost is a **lightweight local development domain intelligent management engine**, designed to solve the chaos of port management during multi-project parallel development.

**Pain points it solves:**
- 🔢 Can't remember which project runs on which port? (3000? 5173? 8080? 4200?)
- 🔄 Frequent port conflicts when developing multiple projects simultaneously?
- 📝 Always need to check `package.json` to find the start command?
- 🌐 Want to use domain names instead of IP:port to access local services?

**DevHost lets you remember just one domain:**
```
http://myapp.localhost       → Automatically forwards to http://localhost:3000
http://admin-panel.localhost → Automatically forwards to http://localhost:5173
https://api.myapp.localhost  → Automatically forwards to https://localhost:8080
```

### ✨ Core Features

- 🎯 **Zero External Dependencies** — Built entirely with Node.js native APIs, no third-party packages needed
- 🔍 **Smart Framework Detection** — Auto-detects Next.js, Vite, React, Vue, Angular, Astro, SvelteKit, Nuxt and 20+ more frameworks
- 🔢 **Automatic Port Discovery** — Intelligently extracts port numbers from `package.json` scripts
- 🌐 **HTTPS Out of the Box** — Built-in self-signed certificate auto-generation, enable HTTPS with one flag
- 🌳 **Git Worktree Aware** — Automatically assigns unique subdomains for each worktree
- 📋 **Subdomain Routing** — Supports multi-level subdomain mapping like `api.myapp.localhost`
- 🎨 **Beautiful Terminal UI** — Colored output, table display, real-time request logging
- ⚡ **WebSocket Support** — Full bidirectional WebSocket proxy forwarding
- 💾 **Persistent Configuration** — Global config + project-level config, set once, use forever

### 🚀 Quick Start

**Requirements:**
- Node.js >= 16.0.0
- npm >= 7.0.0 (or yarn / pnpm)

**Installation:**

```bash
# Clone the repository
git clone https://github.com/gitstq/DevHost.git
cd DevHost

# Install dev dependencies and build
npm install
npm run build

# Global link (optional)
npm link
```

**Usage:**

```bash
# Add current project (auto-detect framework and port)
devhost add

# Add project with custom port and name
devhost add --port 3000 --name myapp

# Enable HTTPS
devhost add --port 3000 --name myapp --https

# Add subdomain
devhost add --port 3000 --name myapp --subdomain api

# List all registered projects
devhost list

# Start the proxy server
devhost start

# Start with verbose logging
devhost start --verbose

# Show server status
devhost status

# Stop the server
devhost stop

# Remove a project
devhost remove myapp

# DNS configuration management
devhost dns install
devhost dns uninstall
```

### 📖 Detailed Usage Guide

**Auto Project Detection:**

DevHost automatically reads the `package.json` in the current directory, identifying the framework and common ports:

```bash
$ devhost add

[19:00:00] INFO   Detecting project information...
[19:00:00] INFO   Detected framework: Vite
[19:00:00] INFO   Detected port: 5173
[19:00:00]  OK    Project "my-project" added
  Name:     my-project
  Domain:   my-project.localhost
  Port:     5173
  Framework: Vite
  HTTPS:    Disabled
```

**Custom Proxy Ports:**

```bash
# Start proxy on non-privileged ports (recommended)
devhost start --proxy-port 8080 --https-port 8443
```

**Project Configuration File:**

Create a `.devhost.json` file in the project root for project-level configuration:

```json
{
  "name": "myapp",
  "port": 3000,
  "domain": "myapp.localhost",
  "https": true,
  "subdomains": {
    "api": 8080,
    "admin": 5173
  }
}
```

**Git Worktree Support:**

When a project uses Git Worktree, DevHost automatically detects and assigns subdomains for each worktree:

```bash
$ devhost add

[19:00:00] INFO   Git Worktree detected
[19:00:00] INFO   Branch: feature/login → feature-login.myapp.localhost
[19:00:00] INFO   Branch: feature/dashboard → feature-dashboard.myapp.localhost
```

### 💡 Design Philosophy & Roadmap

**Design Principles:**
- **Zero Dependency Philosophy** — No third-party runtime dependencies for maximum compatibility and minimal footprint
- **Convention over Configuration** — Smart detection of project frameworks and ports to minimize manual setup
- **Progressive Enhancement** — Basic features work out of the box, advanced features on demand

**Tech Stack:**
- TypeScript — Type safety, great developer experience
- Node.js native modules — Zero dependencies, cross-platform compatible

**Roadmap:**
- [ ] Web management dashboard
- [ ] Docker support
- [ ] System tray integration
- [ ] Traffic recording & replay
- [ ] Request/response mocking
- [ ] Multi-language terminal output

### 📦 Build & Deployment Guide

**Install as npm package:**

```bash
# Install from source
git clone https://github.com/gitstq/DevHost.git
cd DevHost
npm install
npm run build
npm link
```

**Use as standalone tool:**

```bash
# Use directly after building
node /path/to/DevHost/dist/index.js start
```

**Compatible Environments:**
- ✅ macOS (x64 / ARM64)
- ✅ Linux (x64 / ARM64)
- ✅ Windows (x64)
- ✅ Node.js >= 16.0.0

### 🤝 Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork this repository
2. Create a feature branch: `git checkout -b feat/amazing-feature`
3. Commit your changes: `git commit -m 'feat: add some feature'`
4. Push the branch: `git push origin feat/amazing-feature`
5. Submit a Pull Request

**Commit Convention:**
- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation update
- `refactor:` Code refactoring
- `perf:` Performance optimization
- `test:` Test related
- `chore:` Build/tooling changes

### 📄 License

This project is licensed under the [MIT](LICENSE) License.

---

<p align="center">
  Made with ❤️ by <a href="https://github.com/gitstq">gitstq</a>
</p>
