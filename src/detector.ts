/**
 * DevHost - Project Framework & Port Detection
 * 项目检测模块：自动检测框架类型、默认端口、建议域名
 */

import * as fs from 'fs';
import * as path from 'path';
import { readJsonFile, sanitizeDomain, debug, info } from './utils';

// ============================================================
// 类型定义
// ============================================================

/** 框架信息接口 */
export interface FrameworkInfo {
  /** 框架名称 */
  name: string;
  /** 框架默认端口 */
  defaultPort: number;
  /** 框架显示颜色 */
  color: string;
}

/** 检测结果接口 */
export interface DetectionResult {
  /** 项目名称（建议） */
  name: string;
  /** 检测到的框架 */
  framework: string;
  /** 建议端口 */
  port: number;
  /** 建议域名 */
  domain: string;
  /** package.json 中的脚本列表 */
  scripts: Record<string, string>;
  /** 是否有 package.json */
  hasPackageJson: boolean;
}

/** package.json 结构（简化） */
interface PackageJson {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
}

// ============================================================
// 框架检测规则
// ============================================================

/**
 * 框架检测规则映射
 * key: npm 包名关键词
 * value: 框架信息
 */
const FRAMEWORK_RULES: Record<string, FrameworkInfo> = {
  // Next.js
  'next': { name: 'Next.js', defaultPort: 3000, color: 'cyan' },
  // Vite 系列
  'vite': { name: 'Vite', defaultPort: 5173, color: 'yellow' },
  '@vitejs/plugin-react': { name: 'Vite + React', defaultPort: 5173, color: 'yellow' },
  '@vitejs/plugin-vue': { name: 'Vite + Vue', defaultPort: 5173, color: 'yellow' },
  // React 系列
  'react-scripts': { name: 'Create React App', defaultPort: 3000, color: 'blue' },
  'react': { name: 'React', defaultPort: 3000, color: 'blue' },
  // Vue 系列
  'vue': { name: 'Vue', defaultPort: 5173, color: 'green' },
  '@vue/cli-service': { name: 'Vue CLI', defaultPort: 8080, color: 'green' },
  // Nuxt
  'nuxt': { name: 'Nuxt', defaultPort: 3000, color: 'green' },
  'nuxt3': { name: 'Nuxt 3', defaultPort: 3000, color: 'green' },
  // Angular
  '@angular/core': { name: 'Angular', defaultPort: 4200, color: 'red' },
  '@angular/cli': { name: 'Angular', defaultPort: 4200, color: 'red' },
  // Astro
  'astro': { name: 'Astro', defaultPort: 4321, color: 'magenta' },
  // SvelteKit
  '@sveltejs/kit': { name: 'SvelteKit', defaultPort: 5173, color: 'orange' },
  'svelte': { name: 'Svelte', defaultPort: 5173, color: 'orange' },
  // Remix
  '@remix-run/react': { name: 'Remix', defaultPort: 3000, color: 'blue' },
  '@remix-run/node': { name: 'Remix', defaultPort: 3000, color: 'blue' },
  // Gatsby
  'gatsby': { name: 'Gatsby', defaultPort: 8000, color: 'purple' },
  // Express
  'express': { name: 'Express', defaultPort: 3000, color: 'gray' },
  // Fastify
  'fastify': { name: 'Fastify', defaultPort: 3000, color: 'gray' },
  // NestJS
  '@nestjs/core': { name: 'NestJS', defaultPort: 3000, color: 'red' },
  '@nestjs/common': { name: 'NestJS', defaultPort: 3000, color: 'red' },
  // Koa
  'koa': { name: 'Koa', defaultPort: 3000, color: 'gray' },
  // Hapi
  '@hapi/hapi': { name: 'Hapi', defaultPort: 3000, color: 'gray' },
  // Electron
  'electron': { name: 'Electron', defaultPort: 3000, color: 'blue' },
  // Docusaurus
  '@docusaurus/core': { name: 'Docusaurus', defaultPort: 3000, color: 'blue' },
  // VitePress
  'vitepress': { name: 'VitePress', defaultPort: 5173, color: 'green' },
  // Hexo
  'hexo': { name: 'Hexo', defaultPort: 4000, color: 'gray' },
  // Hugo (通过 bin 检测)
  // Parcel
  'parcel-bundler': { name: 'Parcel', defaultPort: 1234, color: 'yellow' },
  'parcel': { name: 'Parcel', defaultPort: 1234, color: 'yellow' },
  // Webpack Dev Server
  'webpack-dev-server': { name: 'Webpack', defaultPort: 8080, color: 'blue' },
  'webpack': { name: 'Webpack', defaultPort: 8080, color: 'blue' },
};

/**
 * 框架优先级排序（越靠前优先级越高）
 * 用于解决多个框架匹配时的冲突
 */
const FRAMEWORK_PRIORITY: string[] = [
  'next',
  'nuxt',
  '@angular/core',
  '@angular/cli',
  'astro',
  '@sveltejs/kit',
  '@remix-run/react',
  'gatsby',
  'react-scripts',
  '@vue/cli-service',
  'vite',
  '@nestjs/core',
  'express',
  'fastify',
  'svelte',
  'vue',
  'react',
  'webpack-dev-server',
  'parcel',
  'koa',
  '@hapi/hapi',
  'electron',
  '@docusaurus/core',
  'vitepress',
  'hexo',
];

// ============================================================
// 框架检测
// ============================================================

/**
 * 从 package.json 的依赖中检测框架
 * @param pkg - package.json 对象
 * @returns 检测到的框架信息，未检测到返回 null
 */
export function detectFramework(pkg: PackageJson): FrameworkInfo | null {
  const allDeps: Record<string, string> = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
  };

  // 按优先级排序匹配
  for (const depName of FRAMEWORK_PRIORITY) {
    if (allDeps[depName]) {
      const rule = FRAMEWORK_RULES[depName];
      if (rule) {
        return rule;
      }
    }
  }

  // 遍历所有依赖查找匹配
  for (const depName of Object.keys(allDeps)) {
    // 精确匹配
    if (FRAMEWORK_RULES[depName]) {
      return FRAMEWORK_RULES[depName];
    }
    // 前缀匹配（如 @scope/package）
    for (const ruleKey of Object.keys(FRAMEWORK_RULES)) {
      if (depName.startsWith(ruleKey) || ruleKey.startsWith(depName)) {
        return FRAMEWORK_RULES[ruleKey];
      }
    }
  }

  return null;
}

// ============================================================
// 端口检测
// ============================================================

/**
 * 从 package.json scripts 中检测可能的端口号
 * @param scripts - scripts 对象
 * @returns 检测到的端口号或 0
 */
export function detectPortFromScripts(scripts: Record<string, string>): number {
  const portPattern = /(?:--port|-p)\s+(\d{1,5})/g;
  const urlPattern = /(?:localhost|127\.0\.0\.1):(\d{1,5})/g;

  // 优先检查 dev 和 start 脚本
  const priorityScripts = ['dev', 'start', 'serve', 'preview'];
  const scriptValues = priorityScripts
    .filter(name => scripts[name])
    .map(name => scripts[name]);

  // 如果没有优先脚本，检查所有脚本
  if (scriptValues.length === 0) {
    scriptValues.push(...Object.values(scripts));
  }

  for (const scriptContent of scriptValues) {
    // 检查 --port 或 -p 参数
    let match = portPattern.exec(scriptContent);
    if (match) {
      const port = parseInt(match[1], 10);
      if (port > 0 && port <= 65535) return port;
    }

    // 检查 URL 中的端口
    match = urlPattern.exec(scriptContent);
    if (match) {
      const port = parseInt(match[1], 10);
      if (port > 0 && port <= 65535) return port;
    }
  }

  return 0;
}

/**
 * 从环境变量配置文件中检测端口
 * @param projectPath - 项目根目录
 * @returns 检测到的端口号或 0
 */
export function detectPortFromEnv(projectPath: string): number {
  const envFiles = ['.env', '.env.local', '.env.development', '.env.development.local'];

  for (const envFile of envFiles) {
    const envPath = path.join(projectPath, envFile);
    if (!fs.existsSync(envPath)) continue;

    try {
      const content = fs.readFileSync(envPath, 'utf-8');
      const portMatch = content.match(/PORT\s*=\s*(\d{1,5})/);
      if (portMatch) {
        const port = parseInt(portMatch[1], 10);
        if (port > 0 && port <= 65535) return port;
      }
    } catch {
      // 忽略读取错误
    }
  }

  return 0;
}

// ============================================================
// 项目名称建议
// ============================================================

/**
 * 从项目目录名生成建议的项目名称
 * @param projectPath - 项目根目录
 * @returns 建议的项目名称
 */
export function suggestProjectName(projectPath: string): string {
  // 优先使用 package.json 中的 name
  const pkgPath = path.join(projectPath, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = readJsonFile<PackageJson>(pkgPath, {});
      if (pkg.name) {
        // 如果是 scoped package（如 @scope/name），取 name 部分
        const name = pkg.name.startsWith('@') ? pkg.name.split('/')[1] || pkg.name : pkg.name;
        return sanitizeDomain(name);
      }
    } catch {
      // 忽略解析错误
    }
  }

  // 使用目录名
  const dirName = path.basename(projectPath);
  return sanitizeDomain(dirName);
}

/**
 * 从项目目录名生成建议的域名
 * @param projectPath - 项目根目录
 * @returns 建议的域名（不含 .localhost 后缀）
 */
export function suggestDomain(projectPath: string): string {
  return suggestProjectName(projectPath);
}

// ============================================================
// 综合检测
// ============================================================

/**
 * 综合检测项目信息
 * @param projectPath - 项目根目录
 * @returns 检测结果
 */
export function detectProject(projectPath: string): DetectionResult {
  const pkgPath = path.join(projectPath, 'package.json');
  const hasPackageJson = fs.existsSync(pkgPath);

  let pkg: PackageJson = {};
  if (hasPackageJson) {
    pkg = readJsonFile<PackageJson>(pkgPath, {});
  }

  // 检测框架
  const framework = detectFramework(pkg);
  const frameworkName = framework ? framework.name : 'Unknown';

  // 检测端口
  let port = 0;
  if (pkg.scripts) {
    port = detectPortFromScripts(pkg.scripts);
  }
  if (port === 0) {
    port = detectPortFromEnv(projectPath);
  }
  if (port === 0 && framework) {
    port = framework.defaultPort;
  }
  if (port === 0) {
    port = 3000; // 默认端口
  }

  // 建议名称和域名
  const name = suggestProjectName(projectPath);
  const domain = suggestDomain(projectPath);

  debug(`项目检测完成: ${name} (${frameworkName}) - 端口 ${port}`);

  return {
    name,
    framework: frameworkName,
    port,
    domain,
    scripts: pkg.scripts || {},
    hasPackageJson,
  };
}

/**
 * 查找项目的开发服务器启动脚本
 * @param scripts - scripts 对象
 * @returns 开发脚本名称列表（按优先级排序）
 */
export function findDevScripts(scripts: Record<string, string>): string[] {
  const devScriptNames = ['dev', 'develop', 'start', 'serve', 'preview'];
  const found: string[] = [];

  for (const name of devScriptNames) {
    if (scripts[name]) {
      found.push(name);
    }
  }

  return found;
}

/**
 * 获取项目摘要信息（用于显示）
 * @param projectPath - 项目根目录
 * @returns 格式化的摘要字符串
 */
export function getProjectSummary(projectPath: string): string {
  const detection = detectProject(projectPath);
  const devScripts = findDevScripts(detection.scripts);

  const lines: string[] = [];
  lines.push(`  项目名称:   ${detection.name}`);
  lines.push(`  框架:       ${detection.framework}`);
  lines.push(`  建议端口:   ${detection.port}`);
  lines.push(`  建议域名:   ${detection.domain}.localhost`);
  if (devScripts.length > 0) {
    lines.push(`  开发脚本:   ${devScripts.join(', ')}`);
  }

  return lines.join('\n');
}
