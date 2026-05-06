/**
 * DevHost - DNS Resolver for .localhost Domains
 * DNS 解析模块：管理 .localhost 域名到 127.0.0.1 的映射
 */

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';
import { debug, info, warn, error, success, color, bold, buildDomain } from './utils';
import { getAllProjects, ProjectConfig } from './config';

// ============================================================
// 常量定义
// ============================================================

/** hosts 文件路径映射 */
const HOSTS_FILE_PATHS: Record<string, string> = {
  linux: '/etc/hosts',
  darwin: '/etc/hosts',
  win32: 'C:\\Windows\\System32\\drivers\\etc\\hosts',
};

/** DevHost 在 hosts 文件中的标记行 */
const DEVHOST_MARKER_START = '# >>> DevHost Start >>>';
const DEVHOST_MARKER_END = '# <<< DevHost End <<<';

// ============================================================
// DNS 解析
// ============================================================

/**
 * 解析 .localhost 域名到 127.0.0.1
 * .localhost 域名在 RFC 2606 和 RFC 6761 中被保留用于本地开发
 * 大多数现代操作系统已经将 *.localhost 解析到 127.0.0.1
 * @param hostname - 要解析的主机名
 * @returns 解析结果 IP 地址
 */
export function resolveLocalhost(hostname: string): string {
  // 所有 .localhost 域名都解析到 127.0.0.1
  if (hostname.endsWith('.localhost') || hostname === 'localhost') {
    return '127.0.0.1';
  }
  return '127.0.0.1'; // DevHost 只处理本地域名
}

/**
 * 检查域名是否是 .localhost 域名
 * @param hostname - 主机名
 * @returns 是否是 .localhost 域名
 */
export function isLocalhostDomain(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower.endsWith('.localhost');
}

// ============================================================
// Hosts 文件管理
// ============================================================

/**
 * 获取当前操作系统的 hosts 文件路径
 * @returns hosts 文件路径
 */
export function getHostsFilePath(): string {
  const platform = os.platform();
  return HOSTS_FILE_PATHS[platform] || '/etc/hosts';
}

/**
 * 读取 hosts 文件内容
 * @returns hosts 文件内容字符串
 */
export function readHostsFile(): string {
  const hostsPath = getHostsFilePath();
  try {
    return fs.readFileSync(hostsPath, 'utf-8');
  } catch (err) {
    warn(`无法读取 hosts 文件: ${hostsPath}`);
    return '';
  }
}

/**
 * 生成需要添加到 hosts 文件的条目
 * @param projects - 项目配置列表
 * @returns hosts 文件条目字符串
 */
function generateHostsEntries(projects: ProjectConfig[]): string {
  const lines: string[] = [DEVHOST_MARKER_START];

  // 添加通配符说明
  lines.push('# DevHost - Local Development Domain Management');
  lines.push('# These entries map .localhost domains to 127.0.0.1');
  lines.push('');

  // 添加每个项目的主域名
  const domains = new Set<string>();
  for (const project of projects) {
    const mainDomain = buildDomain(project.domain);
    domains.add(mainDomain);

    // 添加子域名
    if (project.subdomains.length > 0) {
      for (const sub of project.subdomains) {
        if (sub === '*') {
          // 通配符子域名 - 添加注释说明
          lines.push(`# Wildcard: *.${mainDomain} -> 127.0.0.1`);
        } else {
          const subDomain = `${sub}.${mainDomain}`;
          domains.add(subDomain);
        }
      }
    }
  }

  // 去重并添加 127.0.0.1 映射
  const sortedDomains = Array.from(domains).sort();
  for (const domain of sortedDomains) {
    lines.push(`127.0.0.1       ${domain}`);
  }

  lines.push('');
  lines.push(DEVHOST_MARKER_END);
  return lines.join('\n');
}

/**
 * 更新 hosts 文件中的 DevHost 条目
 * @param projects - 项目配置列表
 * @returns 是否成功
 */
export function updateHostsFile(projects: ProjectConfig[]): boolean {
  const hostsPath = getHostsFilePath();
  const entries = generateHostsEntries(projects);

  try {
    let content = readHostsFile();

    // 移除已有的 DevHost 条目
    const startIdx = content.indexOf(DEVHOST_MARKER_START);
    const endIdx = content.indexOf(DEVHOST_MARKER_END);

    if (startIdx !== -1 && endIdx !== -1) {
      // 替换已有条目
      content = content.slice(0, startIdx) + entries + '\n' + content.slice(endIdx + DEVHOST_MARKER_END.length);
    } else {
      // 追加新条目
      content = content.trimEnd() + '\n\n' + entries + '\n';
    }

    // 写入 hosts 文件（需要管理员权限）
    try {
      fs.writeFileSync(hostsPath, content, 'utf-8');
      success('hosts 文件已更新');
      return true;
    } catch (err) {
      if (err instanceof Error && (err as NodeJS.ErrnoException).code === 'EACCES') {
        warn('需要管理员权限来修改 hosts 文件');
        info('请使用以下命令手动更新:');
        info('');
        info(getHostsUpdateCommand(projects));
        return false;
      }
      throw err;
    }
  } catch (err) {
    error(`更新 hosts 文件失败: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

/**
 * 从 hosts 文件中移除 DevHost 条目
 * @returns 是否成功
 */
export function removeFromHostsFile(): boolean {
  const hostsPath = getHostsFilePath();

  try {
    let content = readHostsFile();
    const startIdx = content.indexOf(DEVHOST_MARKER_START);
    const endIdx = content.indexOf(DEVHOST_MARKER_END);

    if (startIdx === -1 || endIdx === -1) {
      info('hosts 文件中没有 DevHost 条目');
      return true;
    }

    // 移除 DevHost 条目及其前后的空行
    const before = content.slice(0, startIdx).trimEnd();
    const after = content.slice(endIdx + DEVHOST_MARKER_END.length).trimStart();
    content = before + '\n' + after + '\n';

    try {
      fs.writeFileSync(hostsPath, content, 'utf-8');
      success('hosts 文件中的 DevHost 条目已移除');
      return true;
    } catch (err) {
      if (err instanceof Error && (err as NodeJS.ErrnoException).code === 'EACCES') {
        warn('需要管理员权限来修改 hosts 文件');
        return false;
      }
      throw err;
    }
  } catch (err) {
    error(`移除 hosts 条目失败: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

/**
 * 生成手动更新 hosts 文件的命令
 * @param projects - 项目配置列表
 * @returns 命令字符串
 */
function getHostsUpdateCommand(projects: ProjectConfig[]): string {
  const entries = generateHostsEntries(projects);
  const lines = entries.split('\n').filter(l => l && !l.startsWith('#'));

  if (os.platform() === 'win32') {
    // Windows: 使用 PowerShell 以管理员身份运行
    const escapedEntries = lines.map(l => l.replace(/'/g, "''")).join("`n");
    return `# 以管理员身份运行 PowerShell，然后执行:\n# Set-Content -Path '${getHostsFilePath()}' -Value (Get-Content '${getHostsFilePath()}' | Select-String -NotMatch 'DevHost'); Add-Content -Path '${getHostsFilePath()}' -Value '${escapedEntries}'`;
  }

  // Linux/macOS: 使用 sudo
  const escapedEntries = lines.join('\n');
  return `sudo bash -c 'cat >> ${getHostsFilePath()} << EOF\n${escapedEntries}\nEOF'`;
}

/**
 * 显示 DNS 配置说明
 */
export function showDnsInstructions(): void {
  const platform = os.platform();

  console.log('');
  console.log(bold('  DNS 配置说明'));
  console.log('  ' + '-'.repeat(50));
  console.log('');

  if (platform === 'darwin') {
    console.log('  macOS 系统:');
    console.log('  .localhost 域名在 macOS 10.14+ 上已内置支持，');
    console.log('  无需额外配置即可使用。');
    console.log('');
    console.log('  如果遇到解析问题，可以手动添加 hosts 条目:');
    console.log(color('    sudo devhost dns install', 'cyan'));
    console.log('');
  } else if (platform === 'linux') {
    console.log('  Linux 系统:');
    console.log('  大多数现代 Linux 发行版已支持 .localhost 域名。');
    console.log('  如果遇到解析问题，可以手动添加 hosts 条目:');
    console.log(color('    sudo devhost dns install', 'cyan'));
    console.log('');
  } else if (platform === 'win32') {
    console.log('  Windows 系统:');
    console.log('  Windows 10+ 已内置 .localhost 域名支持。');
    console.log('  如果遇到解析问题，可以以管理员身份运行:');
    console.log(color('    devhost dns install', 'cyan'));
    console.log('');
  }

  console.log('  或者手动编辑 hosts 文件:');
  console.log(color(`    ${getHostsFilePath()}`, 'cyan'));
  console.log('');
  console.log('  添加以下内容:');
  console.log(color('    127.0.0.1  myapp.localhost', 'green'));
  console.log('');
}

/**
 * 验证 .localhost 域名是否可以正常解析
 * @param domain - 要验证的域名
 * @returns 是否可以解析
 */
export async function verifyDnsResolution(domain: string): Promise<boolean> {
  try {
    const dns = require('dns') as typeof import('dns');
    return new Promise<boolean>((resolve) => {
      dns.lookup(domain, (err: NodeJS.ErrnoException | null) => {
        if (err) {
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });
  } catch {
    // dns 模块不可用时返回 true（假设可以解析）
    return true;
  }
}

// 导出别名（简化使用）
export { verifyDnsResolution as checkDns };

/**
 * 安装 DNS 配置（更新 hosts 文件）
 */
export function installDns(): void {
  const projects = getAllProjects();
  if (projects.length === 0) {
    warn('没有已注册的项目，无需更新 hosts 文件');
    return;
  }

  info('正在更新 hosts 文件...');
  const success = updateHostsFile(projects);
  if (!success) {
    info('');
    info('自动更新失败，请手动执行以下命令:');
    info('');
    info(getHostsUpdateCommand(projects));
    info('');
  }
}

/**
 * 卸载 DNS 配置（从 hosts 文件移除）
 */
export function uninstallDns(): void {
  info('正在从 hosts 文件移除 DevHost 条目...');
  removeFromHostsFile();
}
