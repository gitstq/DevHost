/**
 * DevHost - Utility Functions
 * 工具函数模块：颜色输出、日志、端口检查、文件系统辅助、域名清洗、表格格式化
 */

import * as fs from 'fs';
import * as path from 'path';
import * as net from 'net';
import * as os from 'os';

// ============================================================
// ANSI 颜色输出辅助函数
// ============================================================

/** ANSI 重置码 */
const RESET = '\x1b[0m';

/** ANSI 颜色码映射 */
const COLORS: Record<string, string> = {
  black: '\x1b[30m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
};

/** ANSI 样式码映射 */
const STYLES: Record<string, string> = {
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',
  inverse: '\x1b[7m',
};

/**
 * 为文本应用 ANSI 颜色
 * @param text - 要着色的文本
 * @param color - 颜色名称
 * @returns 着色后的文本
 */
export function color(text: string, colorName: string): string {
  const code = COLORS[colorName];
  if (!code) return text;
  return `${code}${text}${RESET}`;
}

/**
 * 为文本应用 ANSI 样式
 * @param text - 要样式化的文本
 * @param styleName - 样式名称
 * @returns 样式化后的文本
 */
export function style(text: string, styleName: string): string {
  const code = STYLES[styleName];
  if (!code) return text;
  return `${code}${text}${RESET}`;
}

// 快捷颜色函数
export const red = (t: string) => color(t, 'red');
export const green = (t: string) => color(t, 'green');
export const yellow = (t: string) => color(t, 'yellow');
export const blue = (t: string) => color(t, 'blue');
export const magenta = (t: string) => color(t, 'magenta');
export const cyan = (t: string) => color(t, 'cyan');
export const gray = (t: string) => color(t, 'gray');
export const bold = (t: string) => style(t, 'bold');
export const dim = (t: string) => style(t, 'dim');

// ============================================================
// 日志模块
// ============================================================

/** 日志级别枚举 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

/** 当前日志级别，默认 INFO */
let currentLogLevel: LogLevel = LogLevel.INFO;

/**
 * 设置日志级别
 * @param level - 日志级别
 */
export function setLogLevel(level: LogLevel): void {
  currentLogLevel = level;
}

/**
 * 获取当前时间戳字符串
 * @returns 格式化的时间戳
 */
function getTimestamp(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/**
 * 输出调试日志
 * @param msg - 日志消息
 * @param args - 额外参数
 */
export function debug(msg: string, ...args: unknown[]): void {
  if (currentLogLevel <= LogLevel.DEBUG) {
    const ts = dim(`[${getTimestamp()}]`);
    const level = gray('DEBUG');
    console.log(`${ts} ${level}  ${msg}`, ...args);
  }
}

/**
 * 输出信息日志
 * @param msg - 日志消息
 * @param args - 额外参数
 */
export function info(msg: string, ...args: unknown[]): void {
  if (currentLogLevel <= LogLevel.INFO) {
    const ts = dim(`[${getTimestamp()}]`);
    const level = blue('INFO ');
    console.log(`${ts} ${level}  ${msg}`, ...args);
  }
}

/**
 * 输出警告日志
 * @param msg - 日志消息
 * @param args - 额外参数
 */
export function warn(msg: string, ...args: unknown[]): void {
  if (currentLogLevel <= LogLevel.WARN) {
    const ts = dim(`[${getTimestamp()}]`);
    const level = yellow('WARN ');
    console.log(`${ts} ${level}  ${msg}`, ...args);
  }
}

/**
 * 输出错误日志
 * @param msg - 日志消息
 * @param args - 额外参数
 */
export function error(msg: string, ...args: unknown[]): void {
  if (currentLogLevel <= LogLevel.ERROR) {
    const ts = dim(`[${getTimestamp()}]`);
    const level = red('ERROR');
    console.error(`${ts} ${level}  ${msg}`, ...args);
  }
}

/**
 * 输出成功日志
 * @param msg - 日志消息
 * @param args - 额外参数
 */
export function success(msg: string, ...args: unknown[]): void {
  if (currentLogLevel <= LogLevel.INFO) {
    const ts = dim(`[${getTimestamp()}]`);
    const level = green(' OK  ');
    console.log(`${ts} ${level}  ${msg}`, ...args);
  }
}

// ============================================================
// 端口可用性检查
// ============================================================

/**
 * 检查指定端口是否可用（未被占用）
 * @param port - 要检查的端口号
 * @returns Promise<boolean> 端口是否可用
 */
export function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        resolve(false);
      } else {
        resolve(false);
      }
    });

    server.once('listening', () => {
      server.close(() => {
        resolve(true);
      });
    });

    server.listen(port, '127.0.0.1');
  });
}

/**
 * 查找从指定端口开始的第一个可用端口
 * @param startPort - 起始端口号
 * @param maxAttempts - 最大尝试次数，默认 100
 * @returns Promise<number> 可用端口号
 */
export async function findAvailablePort(startPort: number, maxAttempts: number = 100): Promise<number> {
  for (let i = 0; i < maxAttempts; i++) {
    const port = startPort + i;
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`在 ${startPort}-${startPort + maxAttempts - 1} 范围内未找到可用端口`);
}

/**
 * 检查指定端口上是否有服务在运行
 * @param port - 要检查的端口号
 * @returns Promise<boolean> 端口上是否有服务
 */
export function isPortInUse(port: number): Promise<boolean> {
  return isPortAvailable(port).then(available => !available);
}

// ============================================================
// 文件系统辅助函数
// ============================================================

/**
 * 确保目录存在，不存在则递归创建
 * @param dirPath - 目录路径
 */
export function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * 安全地读取 JSON 文件
 * @param filePath - 文件路径
 * @param defaultValue - 文件不存在或解析失败时的默认值
 * @returns 解析后的 JSON 对象
 */
export function readJsonFile<T>(filePath: string, defaultValue: T): T {
  try {
    if (!fs.existsSync(filePath)) {
      return defaultValue;
    }
    const content = fs.readFileSync(filePath, 'utf-8').trim();
    if (!content) return defaultValue;
    return JSON.parse(content) as T;
  } catch (err) {
    warn(`读取文件失败: ${filePath}`, err instanceof Error ? err.message : String(err));
    return defaultValue;
  }
}

/**
 * 安全地写入 JSON 文件
 * @param filePath - 文件路径
 * @param data - 要写入的数据
 * @param indent - 缩进空格数，默认 2
 */
export function writeJsonFile(filePath: string, data: unknown, indent: number = 2): void {
  ensureDir(path.dirname(filePath));
  const content = JSON.stringify(data, null, indent);
  fs.writeFileSync(filePath, content, 'utf-8');
}

/**
 * 安全地读取文本文件
 * @param filePath - 文件路径
 * @returns 文件内容字符串，文件不存在时返回 null
 */
export function readTextFile(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath)) {
      return null;
    }
    return fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    warn(`读取文件失败: ${filePath}`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * 安全地写入文本文件
 * @param filePath - 文件路径
 * @param content - 文件内容
 */
export function writeTextFile(filePath: string, content: string): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content, 'utf-8');
}

/**
 * 检查文件或目录是否存在
 * @param filePath - 文件路径
 * @returns 是否存在
 */
export function exists(filePath: string): boolean {
  return fs.existsSync(filePath);
}

/**
 * 删除文件（如果存在）
 * @param filePath - 文件路径
 */
export function removeFile(filePath: string): void {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

// ============================================================
// 域名清洗工具
// ============================================================

/**
 * 将字符串转换为合法的主机名（域名）
 * - 转为小写
 * - 替换空格和特殊字符为连字符
 * - 移除非法字符
 * - 确保不以连字符开头或结尾
 * - 限制长度
 * @param name - 原始名称
 * @returns 合法的主机名
 */
export function sanitizeDomain(name: string): string {
  return name
    .toLowerCase()
    .trim()
    // 替换空格、下划线、点等为连字符
    .replace(/[\s_.]+/g, '-')
    // 移除除字母、数字、连字符以外的字符
    .replace(/[^a-z0-9-]/g, '')
    // 移除连续的连字符
    .replace(/-+/g, '-')
    // 移除开头和结尾的连字符
    .replace(/^-+|-+$/g, '')
    // 限制长度为 63 个字符（DNS 标签最大长度）
    .slice(0, 63);
}

/**
 * 构建完整的 .localhost 域名
 * @param name - 项目名称
 * @param subdomain - 可选子域名
 * @returns 完整的 .localhost 域名
 */
export function buildDomain(name: string, subdomain?: string): string {
  const sanitized = sanitizeDomain(name);
  if (subdomain) {
    const sanitizedSub = sanitizeDomain(subdomain);
    return `${sanitizedSub}.${sanitized}.localhost`;
  }
  return `${sanitized}.localhost`;
}

/**
 * 从 Host 头中提取域名
 * @param host - Host 头值（可能包含端口号）
 * @returns 纯域名
 */
export function extractDomain(host: string): string {
  // 移除端口号
  return host.split(':')[0].toLowerCase();
}

// ============================================================
// 终端表格格式化
// ============================================================

/** 表格列定义 */
export interface TableColumn {
  /** 列标题 */
  header: string;
  /** 列宽度（字符数），0 表示自动计算 */
  width: number;
  /** 对齐方式 */
  align?: 'left' | 'center' | 'right';
}

/**
 * 格式化数据为终端表格
 * @param columns - 列定义
 * @param rows - 数据行（每行是一个字符串数组）
 * @returns 格式化后的表格字符串
 */
export function formatTable(columns: TableColumn[], rows: string[][]): string {
  // 计算每列的实际宽度
  const widths: number[] = columns.map((col, i) => {
    if (col.width > 0) return col.width;
    // 自动计算：取标题和所有数据中的最大宽度
    const maxDataWidth = rows.reduce((max, row) => {
      const cell = row[i] || '';
      // 移除 ANSI 转义码后计算实际字符宽度
      const stripped = cell.replace(/\x1b\[[0-9;]*m/g, '');
      return Math.max(max, getStringWidth(stripped));
    }, 0);
    return Math.max(getStringWidth(col.header), maxDataWidth);
  });

  const lines: string[] = [];

  // 分隔线
  const separator = '+' + widths.map(w => '-'.repeat(w + 2)).join('+') + '+';

  // 表头
  const headerCells = columns.map((col, i) => {
    const text = col.header;
    const padded = padString(text, widths[i], col.align || 'left');
    return ` ${padded} `;
  });
  lines.push(separator);
  lines.push('|' + headerCells.join('|') + '|');
  lines.push(separator);

  // 数据行
  for (const row of rows) {
    const cells = columns.map((col, i) => {
      const text = row[i] || '';
      const padded = padString(text, widths[i], col.align || 'left');
      return ` ${padded} `;
    });
    lines.push('|' + cells.join('|') + '|');
  }

  lines.push(separator);
  return lines.join('\n');
}

/**
 * 计算字符串的显示宽度（考虑中文字符等宽字符）
 * @param str - 输入字符串
 * @returns 显示宽度
 */
export function getStringWidth(str: string): number {
  let width = 0;
  for (const char of str) {
    const code = char.charCodeAt(0);
    // CJK 字符宽度为 2
    if (code >= 0x1100 && (code <= 0x115F || code === 0x2329 || code === 0x232A ||
        (code >= 0x2E80 && code <= 0xA4CF && code !== 0x303F) ||
        (code >= 0xAC00 && code <= 0xD7A3) ||
        (code >= 0xF900 && code <= 0xFAFF) ||
        (code >= 0xFE10 && code <= 0xFE19) ||
        (code >= 0xFE30 && code <= 0xFE6F) ||
        (code >= 0xFF01 && code <= 0xFF60) ||
        (code >= 0xFFE0 && code <= 0xFFE6) ||
        (code >= 0x20000 && code <= 0x2FFFD) ||
        (code >= 0x30000 && code <= 0x3FFFD))) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

/**
 * 将字符串填充到指定宽度（考虑 ANSI 转义码）
 * @param text - 输入文本（可能包含 ANSI 转义码）
 * @param width - 目标宽度
 * @param align - 对齐方式
 * @returns 填充后的字符串
 */
function padString(text: string, width: number, align: 'left' | 'center' | 'right'): string {
  const stripped = text.replace(/\x1b\[[0-9;]*m/g, '');
  const visibleWidth = getStringWidth(stripped);
  const padding = Math.max(0, width - visibleWidth);
  const spaces = ' '.repeat(padding);

  if (align === 'right') {
    return spaces + text;
  } else if (align === 'center') {
    const left = ' '.repeat(Math.floor(padding / 2));
    const right = ' '.repeat(padding - Math.floor(padding / 2));
    return left + text + right;
  }
  return text + spaces;
}

// ============================================================
// DevHost 主目录管理
// ============================================================

/**
 * 获取 DevHost 主目录路径 (~/.devhost)
 * @returns 主目录绝对路径
 */
export function getDevHostHome(): string {
  return path.join(os.homedir(), '.devhost');
}

/**
 * 获取证书存储目录路径
 * @returns 证书目录绝对路径
 */
export function getCertsDir(): string {
  return path.join(getDevHostHome(), 'certs');
}

/**
 * 获取全局配置文件路径
 * @returns 配置文件绝对路径
 */
export function getGlobalConfigPath(): string {
  return path.join(getDevHostHome(), 'config.json');
}

/**
 * 获取 PID 文件路径（用于守护进程管理）
 * @returns PID 文件绝对路径
 */
export function getPidFilePath(): string {
  return path.join(getDevHostHome(), 'devhost.pid');
}

/**
 * 初始化 DevHost 主目录结构
 */
export function initDevHostHome(): void {
  ensureDir(getDevHostHome());
  ensureDir(getCertsDir());
}

// ============================================================
// 其他工具函数
// ============================================================

/**
 * 延迟指定毫秒
 * @param ms - 延迟毫秒数
 * @returns Promise
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 生成简单的随机 ID
 * @param length - ID 长度，默认 8
 * @returns 随机 ID 字符串
 */
export function generateId(length: number = 8): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * 截断字符串到指定长度，超出部分用省略号替代
 * @param str - 输入字符串
 * @param maxLength - 最大长度
 * @returns 截断后的字符串
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * 将端口号转换为协议 URL
 * @param port - 端口号
 * @param domain - 域名
 * @param useHttps - 是否使用 HTTPS
 * @returns 完整 URL
 */
export function buildUrl(port: number, domain: string, useHttps: boolean = false): string {
  const protocol = useHttps ? 'https' : 'http';
  return `${protocol}://${domain}:${port}`;
}
