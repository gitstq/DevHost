/**
 * DevHost - Configuration Management
 * 配置管理模块：全局配置、项目配置的 CRUD 操作
 */

import * as path from 'path';
import * as fs from 'fs';
import { readJsonFile, writeJsonFile, getGlobalConfigPath, initDevHostHome, warn, debug, sanitizeDomain, buildDomain } from './utils';

// ============================================================
// 类型定义
// ============================================================

/** 项目配置接口 */
export interface ProjectConfig {
  /** 项目唯一名称 */
  name: string;
  /** 项目根目录的绝对路径 */
  path: string;
  /** 开发服务器端口号 */
  port: number;
  /** 主域名（不含 .localhost 后缀） */
  domain: string;
  /** 子域名列表 */
  subdomains: string[];
  /** 是否启用 HTTPS */
  https: boolean;
  /** 检测到的框架名称 */
  framework: string;
  /** 添加时间（ISO 字符串） */
  addedAt: string;
  /** 最后启动时间 */
  lastStartedAt?: string;
}

/** 全局配置接口 */
export interface GlobalConfig {
  /** 已注册的项目列表 */
  projects: ProjectConfig[];
  /** HTTP 代理监听端口 */
  proxyPort: number;
  /** HTTPS 代理监听端口 */
  httpsPort: number;
  /** 日志级别 */
  logLevel: string;
  /** 版本号 */
  version: string;
}

/** 项目级配置接口（.devhost.json） */
export interface ProjectLocalConfig {
  /** 项目名称（覆盖自动检测） */
  name?: string;
  /** 指定端口（覆盖自动检测） */
  port?: number;
  /** 指定域名（覆盖自动检测） */
  domain?: string;
  /** 子域名列表 */
  subdomains?: string[];
  /** 是否启用 HTTPS */
  https?: boolean;
  /** 忽略此项目（不自动注册） */
  ignore?: boolean;
}

/** 默认全局配置 */
const DEFAULT_CONFIG: GlobalConfig = {
  projects: [],
  proxyPort: 80,
  httpsPort: 443,
  logLevel: 'info',
  version: '1.0.0',
};

// ============================================================
// 全局配置操作
// ============================================================

/**
 * 加载全局配置
 * @returns 全局配置对象
 */
export function loadGlobalConfig(): GlobalConfig {
  initDevHostHome();
  return readJsonFile<GlobalConfig>(getGlobalConfigPath(), { ...DEFAULT_CONFIG });
}

/**
 * 保存全局配置
 * @param config - 全局配置对象
 */
export function saveGlobalConfig(config: GlobalConfig): void {
  writeJsonFile(getGlobalConfigPath(), config);
  debug('全局配置已保存');
}

/**
 * 重置全局配置为默认值
 */
export function resetGlobalConfig(): void {
  saveGlobalConfig({ ...DEFAULT_CONFIG });
}

// ============================================================
// 项目配置 CRUD 操作
// ============================================================

/**
 * 获取所有已注册的项目
 * @returns 项目配置数组
 */
export function getAllProjects(): ProjectConfig[] {
  const config = loadGlobalConfig();
  return config.projects;
}

/**
 * 根据名称查找项目
 * @param name - 项目名称
 * @returns 项目配置或 undefined
 */
export function getProject(name: string): ProjectConfig | undefined {
  const config = loadGlobalConfig();
  return config.projects.find(p => p.name === name);
}

/**
 * 根据路径查找项目
 * @param projectPath - 项目路径
 * @returns 项目配置或 undefined
 */
export function getProjectByPath(projectPath: string): ProjectConfig | undefined {
  const config = loadGlobalConfig();
  const normalizedPath = path.resolve(projectPath);
  return config.projects.find(p => path.resolve(p.path) === normalizedPath);
}

/**
 * 根据域名查找项目
 * @param domain - 域名（如 myapp.localhost 或 feature.myapp.localhost）
 * @returns 项目配置或 undefined
 */
export function getProjectByDomain(domain: string): ProjectConfig | undefined {
  const config = loadGlobalConfig();
  const normalizedDomain = domain.toLowerCase();

  // 先尝试精确匹配主域名
  const exactMatch = config.projects.find(
    p => `${p.domain}.localhost` === normalizedDomain
  );
  if (exactMatch) return exactMatch;

  // 尝试匹配子域名
  for (const project of config.projects) {
    const mainDomain = `${project.domain}.localhost`;
    if (normalizedDomain.endsWith(`.${mainDomain}`)) {
      // 检查子域名是否在允许列表中
      const subdomainPart = normalizedDomain.slice(0, normalizedDomain.length - mainDomain.length - 1);
      if (project.subdomains.length === 0 || project.subdomains.includes('*') || project.subdomains.includes(subdomainPart)) {
        return project;
      }
    }
  }

  return undefined;
}

/**
 * 添加项目到全局配置
 * @param project - 项目配置
 * @returns 是否添加成功（false 表示已存在同名项目）
 */
export function addProject(project: ProjectConfig): boolean {
  const config = loadGlobalConfig();

  // 检查是否已存在同名项目
  const existingIndex = config.projects.findIndex(p => p.name === project.name);
  if (existingIndex !== -1) {
    warn(`项目 "${project.name}" 已存在，将更新配置`);
    config.projects[existingIndex] = project;
  } else {
    config.projects.push(project);
  }

  saveGlobalConfig(config);
  return true;
}

/**
 * 移除项目
 * @param name - 项目名称
 * @returns 是否移除成功（false 表示项目不存在）
 */
export function removeProject(name: string): boolean {
  const config = loadGlobalConfig();
  const index = config.projects.findIndex(p => p.name === name);
  if (index === -1) {
    return false;
  }
  config.projects.splice(index, 1);
  saveGlobalConfig(config);
  return true;
}

/**
 * 更新项目配置
 * @param name - 项目名称
 * @param updates - 要更新的字段
 * @returns 更新后的项目配置或 undefined
 */
export function updateProject(name: string, updates: Partial<ProjectConfig>): ProjectConfig | undefined {
  const config = loadGlobalConfig();
  const index = config.projects.findIndex(p => p.name === name);
  if (index === -1) {
    return undefined;
  }
  config.projects[index] = { ...config.projects[index], ...updates };
  saveGlobalConfig(config);
  return config.projects[index];
}

/**
 * 更新项目的最后启动时间
 * @param name - 项目名称
 */
export function touchProject(name: string): void {
  updateProject(name, { lastStartedAt: new Date().toISOString() });
}

// ============================================================
// 项目级配置操作
// ============================================================

/**
 * 加载项目级配置（.devhost.json）
 * @param projectPath - 项目根目录
 * @returns 项目级配置对象
 */
export function loadProjectConfig(projectPath: string): ProjectLocalConfig {
  const configPath = path.join(projectPath, '.devhost.json');
  return readJsonFile<ProjectLocalConfig>(configPath, {});
}

/**
 * 保存项目级配置
 * @param projectPath - 项目根目录
 * @param config - 项目级配置
 */
export function saveProjectConfig(projectPath: string, config: ProjectLocalConfig): void {
  const configPath = path.join(projectPath, '.devhost.json');
  writeJsonFile(configPath, config);
}

/**
 * 查找项目根目录（向上查找包含 package.json 的目录）
 * @param startPath - 起始路径
 * @returns 项目根目录路径或 undefined
 */
export function findProjectRoot(startPath: string): string | undefined {
  let currentPath = path.resolve(startPath);

  while (currentPath !== path.dirname(currentPath)) {
    if (fs.existsSync(path.join(currentPath, 'package.json'))) {
      return currentPath;
    }
    currentPath = path.dirname(currentPath);
  }

  return undefined;
}

// ============================================================
// 配置验证
// ============================================================

/** 验证结果接口 */
export interface ValidationResult {
  /** 是否有效 */
  valid: boolean;
  /** 错误消息列表 */
  errors: string[];
  /** 警告消息列表 */
  warnings: string[];
}

/**
 * 验证项目配置
 * @param project - 项目配置
 * @returns 验证结果
 */
export function validateProjectConfig(project: ProjectConfig): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 验证名称
  if (!project.name || project.name.trim().length === 0) {
    errors.push('项目名称不能为空');
  } else if (project.name !== sanitizeDomain(project.name)) {
    warnings.push(`项目名称 "${project.name}" 已自动规范化为 "${sanitizeDomain(project.name)}"`);
  }

  // 验证路径
  if (!project.path || project.path.trim().length === 0) {
    errors.push('项目路径不能为空');
  } else if (!fs.existsSync(project.path)) {
    warnings.push(`项目路径不存在: ${project.path}`);
  }

  // 验证端口
  if (!project.port || project.port < 1 || project.port > 65535) {
    errors.push(`无效的端口号: ${project.port}`);
  }

  // 验证域名
  if (!project.domain || project.domain.trim().length === 0) {
    errors.push('域名不能为空');
  } else {
    const fullDomain = buildDomain(project.domain);
    if (fullDomain !== buildDomain(sanitizeDomain(project.domain))) {
      warnings.push(`域名已自动规范化`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ============================================================
// 代理端口配置
// ============================================================

/**
 * 获取 HTTP 代理端口
 * @returns HTTP 代理端口号
 */
export function getProxyPort(): number {
  const config = loadGlobalConfig();
  return config.proxyPort;
}

/**
 * 设置 HTTP 代理端口
 * @param port - 端口号
 */
export function setProxyPort(port: number): void {
  const config = loadGlobalConfig();
  config.proxyPort = port;
  saveGlobalConfig(config);
}

/**
 * 获取 HTTPS 代理端口
 * @returns HTTPS 代理端口号
 */
export function getHttpsPort(): number {
  const config = loadGlobalConfig();
  return config.httpsPort;
}

/**
 * 设置 HTTPS 代理端口
 * @param port - 端口号
 */
export function setHttpsPort(port: number): void {
  const config = loadGlobalConfig();
  config.httpsPort = port;
  saveGlobalConfig(config);
}
