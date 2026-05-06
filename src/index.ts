#!/usr/bin/env node
/**
 * DevHost - CLI Entry Point
 * DevHost 命令行入口：解析命令和参数，调度各模块执行操作
 *
 * Usage:
 *   devhost start [--port <port>] [--https] [--verbose]
 *   devhost stop
 *   devhost list
 *   devhost add [--port <port>] [--name <name>] [--subdomain <sub>] [--https]
 *   devhost remove <name>
 *   devhost status
 *   devhost dns [install|uninstall|info]
 */

import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

// 导入各模块
import {
  color, bold, dim, red, green, yellow, blue, cyan, magenta, gray,
  info, warn, error, success, debug,
  setLogLevel, LogLevel,
  initDevHostHome, getDevHostHome,
  formatTable, TableColumn,
  sanitizeDomain, buildDomain, buildUrl,
  isPortAvailable,
} from './utils';

import {
  loadGlobalConfig, saveGlobalConfig,
  getAllProjects, getProject, addProject, removeProject,
  ProjectConfig, findProjectRoot, loadProjectConfig,
  validateProjectConfig, getProxyPort, getHttpsPort,
} from './config';

import { detectProject, getProjectSummary, findDevScripts } from './detector';
import { getRepoInfo, getWorktreeSubdomain, getWorktreeDomain } from './worktree';
import { showDnsInstructions, installDns, uninstallDns } from './dns';
import { DevHostProxy, createProxy, getProxy } from './proxy';
import { getCertificate, listCertificates } from './cert';

// ============================================================
// ASCII Art Banner
// ============================================================

const BANNER = `
${cyan('  ____                 _       ____  _     _       ')}
${cyan(' |  _ \\ _ __ _____  _(_) __ _|  _ \\(_) __| | ___  ')}
${cyan(' | |_) | \'__/ _ \\ \\/ / |/ _\` | |_) | |/ _\` |/ _ \\ ')}
${cyan(' |  __/| | | (_) >  <| | (_| |  _ <| | (_| |  __/ ')}
${cyan(' |_|   |_|  \\___/_/\\_\\_|\\__, |_| |_\\_|\\__,_|\\___| ')}
${cyan('                        |___/                       ')}
${dim('  Lightweight Local Development Domain Management Engine')}
`;

// ============================================================
// CLI 参数解析
// ============================================================

/** CLI 命令类型 */
type Command = 'start' | 'stop' | 'list' | 'add' | 'remove' | 'status' | 'dns' | 'help' | 'version';

/** 解析后的 CLI 参数 */
interface ParsedArgs {
  command: Command | null;
  options: Record<string, string | boolean>;
  positional: string[];
}

/**
 * 解析命令行参数
 * @param argv - process.argv（不含 node 和脚本路径）
 * @returns 解析后的参数
 */
function parseArgs(argv: string[]): ParsedArgs {
  const args: ParsedArgs = {
    command: null,
    options: {},
    positional: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg.startsWith('--')) {
      // 长选项 --option=value 或 --option value
      const equalIdx = arg.indexOf('=');
      if (equalIdx !== -1) {
        const key = arg.slice(2, equalIdx);
        const value = arg.slice(equalIdx + 1);
        args.options[key] = value;
      } else {
        const key = arg.slice(2);
        // 检查下一个参数是否是值（不是选项）
        if (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
          args.options[key] = argv[i + 1];
          i++;
        } else {
          args.options[key] = true;
        }
      }
    } else if (arg.startsWith('-')) {
      // 短选项 -p value 或 -pv（组合布尔选项）
      const key = arg.slice(1);
      if (key.length > 1 && !argv[i + 1]?.startsWith('-')) {
        // 组合选项如 -p3000
        args.options[key] = argv[i + 1];
        i++;
      } else {
        args.options[key] = true;
      }
    } else if (!args.command) {
      // 第一个非选项参数作为命令
      const cmd = arg.toLowerCase() as Command;
      if (['start', 'stop', 'list', 'add', 'remove', 'status', 'dns', 'help', 'version'].includes(cmd)) {
        args.command = cmd;
      } else {
        args.positional.push(arg);
      }
    } else {
      args.positional.push(arg);
    }
  }

  return args;
}

// ============================================================
// 命令处理函数
// ============================================================

/**
 * 显示帮助信息
 */
function showHelp(): void {
  console.log(BANNER);
  console.log('');
  console.log(bold('  用法:'));
  console.log('    devhost <command> [options]');
  console.log('');
  console.log(bold('  命令:'));
  console.log('');
  console.log(`    ${green('start')}              启动 DevHost 代理服务器`);
  console.log(`    ${red('stop')}               停止 DevHost 代理服务器`);
  console.log(`    ${blue('list')}               列出所有已注册的项目`);
  console.log(`    ${cyan('add')}                添加当前项目（自动检测）`);
  console.log(`    ${yellow('remove')} <name>       移除指定项目`);
  console.log(`    ${magenta('status')}             显示服务器状态`);
  console.log(`    ${gray('dns')} [install|uninstall]  DNS 配置管理`);
  console.log(`    ${gray('help')}               显示帮助信息`);
  console.log(`    ${gray('version')}            显示版本号`);
  console.log('');
  console.log(bold('  选项:'));
  console.log('');
  console.log(`    ${dim('--port, -p <port>')}      指定项目端口号`);
  console.log(`    ${dim('--name, -n <name>')}      指定项目名称`);
  console.log(`    ${dim('--subdomain, -s <sub>')}  添加子域名`);
  console.log(`    ${dim('--https')}              启用 HTTPS`);
  console.log(`    ${dim('--verbose, -v')}         显示详细日志`);
  console.log(`    ${dim('--config <path>')}       指定配置文件路径`);
  console.log(`    ${dim('--proxy-port <port>')}   指定代理服务器端口 (默认: 80)`);
  console.log(`    ${dim('--https-port <port>')}   指定 HTTPS 代理端口 (默认: 443)`);
  console.log('');
  console.log(bold('  示例:'));
  console.log('');
  console.log(`    ${dim('# 启动代理服务器')}`);
  console.log(`    ${cyan('devhost start')}`);
  console.log('');
  console.log(`    ${dim('# 启动并显示详细日志')}`);
  console.log(`    ${cyan('devhost start --verbose')}`);
  console.log('');
  console.log(`    ${dim('# 添加当前项目')}`);
  console.log(`    ${cyan('devhost add')}`);
  console.log('');
  console.log(`    ${dim('# 添加项目并指定端口和名称')}`);
  console.log(`    ${cyan('devhost add --port 3000 --name myapp')}`);
  console.log('');
  console.log(`    ${dim('# 列出所有项目')}`);
  console.log(`    ${cyan('devhost list')}`);
  console.log('');
  console.log(`    ${dim('# 配置 DNS')}`);
  console.log(`    ${cyan('devhost dns install')}`);
  console.log('');
}

/**
 * 显示版本信息
 */
function showVersion(): void {
  console.log('');
  console.log(bold('  DevHost') + dim(' v1.0.0'));
  console.log(dim('  Lightweight Local Development Domain Management Engine'));
  console.log('');
  console.log(`  Node.js: ${process.version}`);
  console.log(`  Platform: ${os.platform()} ${os.arch()}`);
  console.log('');
}

/**
 * 执行 start 命令 - 启动代理服务器
 */
async function cmdStart(options: Record<string, string | boolean>): Promise<void> {
  const verbose = options.verbose === true || options.v === true;
  const proxyPort = typeof options['proxy-port'] === 'string' ? parseInt(options['proxy-port'], 10) : getProxyPort();
  const httpsPort = typeof options['https-port'] === 'string' ? parseInt(options['https-port'], 10) : getHttpsPort();
  const enableHttps = options.https === true;

  if (verbose) {
    setLogLevel(LogLevel.DEBUG);
  }

  console.log(BANNER);

  // 初始化 DevHost 主目录
  initDevHostHome();

  // 加载项目列表
  const projects = getAllProjects();

  if (projects.length === 0) {
    warn('没有已注册的项目');
    info('使用 ' + cyan('devhost add') + ' 命令添加项目');
    info('或使用 ' + cyan('devhost add --help') + ' 查看帮助');
    return;
  }

  // 显示已注册的项目
  console.log(bold('  已注册的项目:'));
  console.log('');
  for (const project of projects) {
    const httpsStr = project.https ? green('[HTTPS]') : dim('[HTTP] ');
    const frameworkStr = project.framework !== 'Unknown' ? dim(`(${project.framework})`) : '';
    console.log(`    ${green('>>')} ${bold(project.name)} ${httpsStr} ${frameworkStr}`);
    console.log(`       ${dim(buildUrl(project.port, buildDomain(project.domain), project.https))}`);
    if (project.subdomains.length > 0) {
      for (const sub of project.subdomains) {
        if (sub !== '*') {
          const subUrl = buildUrl(proxyPort, `${sub}.${buildDomain(project.domain)}`, enableHttps);
          console.log(`       ${dim(subUrl)}`);
        }
      }
    }
    console.log('');
  }

  // 创建并启动代理
  const proxy = createProxy({
    httpPort: proxyPort,
    httpsPort: httpsPort,
    enableHttps,
    verbose,
  });

  try {
    await proxy.start();

    // 显示访问说明
    console.log('');
    console.log(bold('  访问地址:'));
    console.log('');
    for (const project of projects) {
      const httpUrl = buildUrl(proxyPort, buildDomain(project.domain), false);
      console.log(`    ${green('HTTP')}  ${cyan(httpUrl)}`);
      if (enableHttps) {
        const httpsUrl = buildUrl(httpsPort, buildDomain(project.domain), true);
        console.log(`    ${green('HTTPS')} ${cyan(httpsUrl)} ${dim('(自签名证书)')}`);
      }
    }
    console.log('');
    console.log(dim('  按 Ctrl+C 停止服务器'));
    console.log('');

    // 优雅退出处理
    const shutdown = async () => {
      console.log('');
      info('正在关闭...');
      await proxy.stop();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    // 保持进程运行
    await new Promise(() => {});
  } catch (err) {
    error(`启动失败: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

/**
 * 执行 stop 命令 - 停止代理服务器
 */
async function cmdStop(): Promise<void> {
  const proxy = getProxy();
  if (!proxy.running) {
    warn('代理服务器未在运行');
    return;
  }
  await proxy.stop();
}

/**
 * 执行 list 命令 - 列出所有项目
 */
function cmdList(): Promise<void> {
  const projects = getAllProjects();

  if (projects.length === 0) {
    info('没有已注册的项目');
    info('使用 ' + cyan('devhost add') + ' 命令添加项目');
    return Promise.resolve();
  }

  console.log('');
  console.log(bold('  已注册的项目'));
  console.log('');

  const columns: TableColumn[] = [
    { header: 'Name', width: 0, align: 'left' },
    { header: 'Domain', width: 0, align: 'left' },
    { header: 'Port', width: 6, align: 'right' },
    { header: 'HTTPS', width: 6, align: 'center' },
    { header: 'Framework', width: 0, align: 'left' },
    { header: 'Path', width: 0, align: 'left' },
  ];

  const rows: string[][] = projects.map(p => {
    const httpsStr = p.https ? green('Yes') : dim('No');
    const domain = buildDomain(p.domain);
    const displayPath = p.path.replace(os.homedir(), '~');
    return [
      bold(p.name),
      cyan(domain),
      String(p.port),
      httpsStr,
      p.framework !== 'Unknown' ? p.framework : dim('-'),
      dim(displayPath),
    ];
  });

  console.log(formatTable(columns, rows));
  console.log('');
  console.log(dim(`  共 ${projects.length} 个项目`));
  console.log('');

  return Promise.resolve();
}

/**
 * 执行 add 命令 - 添加项目
 */
async function cmdAdd(options: Record<string, string | boolean>): Promise<void> {
  const cwd = process.cwd();

  // 查找项目根目录
  const projectRoot = findProjectRoot(cwd);
  if (!projectRoot) {
    error('未找到项目根目录（未检测到 package.json）');
    error('请在项目目录中运行此命令');
    process.exit(1);
  }

  // 检测项目信息
  const detection = detectProject(projectRoot);

  // 加载项目级配置
  const localConfig = loadProjectConfig(projectRoot);

  // 检查是否被忽略
  if (localConfig.ignore) {
    warn('此项目已在 .devhost.json 中被标记为忽略');
    return;
  }

  // 确定项目名称
  const optName = typeof options.name === 'string' ? options.name
    : typeof options.n === 'string' ? options.n
    : undefined;
  let name = optName || localConfig.name || detection.name;

  name = sanitizeDomain(name);

  // 确定端口
  const optPort = typeof options.port === 'string' ? parseInt(options.port, 10)
    : typeof options.p === 'string' ? parseInt(options.p, 10)
    : undefined;
  let port = optPort || localConfig.port || detection.port;

  if (isNaN(port) || port < 1 || port > 65535) {
    error(`无效的端口号: ${port}`);
    process.exit(1);
  }

  // 确定域名
  const optDomain = typeof options.name === 'string' ? sanitizeDomain(options.name) : undefined;
  let domain = optDomain || localConfig.domain || detection.domain || 'unknown';

  domain = sanitizeDomain(domain);

  // 确定子域名
  let subdomains: string[] = localConfig.subdomains || [];

  if (options.subdomain || options.s) {
    const sub = typeof options.subdomain === 'string' ? options.subdomain
      : typeof options.s === 'string' ? options.s
      : '';
    if (sub && !subdomains.includes(sub)) {
      subdomains.push(sub);
    }
  }

  // 检查是否是 git worktree，自动添加子域名
  const repoInfo = getRepoInfo(projectRoot);
  if (repoInfo.isGitRepo && repoInfo.currentWorktree && !repoInfo.currentWorktree.isMain) {
    const wtSubdomain = getWorktreeSubdomain(projectRoot);
    if (wtSubdomain && !subdomains.includes(wtSubdomain)) {
      subdomains.push(wtSubdomain);
      info(`检测到 Git Worktree，自动添加子域名: ${cyan(wtSubdomain)}`);
    }
  }

  // 确定是否启用 HTTPS
  const useHttps = options.https === true || localConfig.https === true;

  // 创建项目配置
  const projectConfig: ProjectConfig = {
    name,
    path: projectRoot,
    port,
    domain,
    subdomains,
    https: useHttps,
    framework: detection.framework,
    addedAt: new Date().toISOString(),
  };

  // 验证配置
  const validation = validateProjectConfig(projectConfig);
  if (!validation.valid) {
    error('项目配置验证失败:');
    for (const err of validation.errors) {
      error(`  - ${err}`);
    }
    process.exit(1);
  }

  if (validation.warnings.length > 0) {
    for (const w of validation.warnings) {
      warn(`  ${w}`);
    }
  }

  // 添加项目
  addProject(projectConfig);

  // 显示结果
  console.log('');
  success(`项目 "${bold(name)}" 已添加`);
  console.log('');
  console.log(`  ${dim('名称:')}     ${bold(name)}`);
  console.log(`  ${dim('域名:')}     ${cyan(buildDomain(domain))}`);
  console.log(`  ${dim('端口:')}     ${String(port)}`);
  console.log(`  ${dim('框架:')}     ${detection.framework}`);
  console.log(`  ${dim('HTTPS:')}    ${useHttps ? green('已启用') : dim('未启用')}`);
  if (subdomains.length > 0) {
    console.log(`  ${dim('子域名:')}   ${subdomains.join(', ')}`);
  }
  console.log(`  ${dim('路径:')}     ${dim(projectRoot)}`);
  console.log('');

  if (repoInfo.isGitRepo && !repoInfo.currentWorktree?.isMain) {
    const wtDomain = getWorktreeDomain(projectRoot, name);
    if (wtDomain) {
      console.log(`  ${dim('Worktree 域名:')} ${cyan(wtDomain)}`);
    }
  }

  console.log('');
  info('使用 ' + cyan('devhost start') + ' 启动代理服务器');
  console.log('');
}

/**
 * 执行 remove 命令 - 移除项目
 */
function cmdRemove(args: ParsedArgs): void {
  const name = args.positional[0];

  if (!name) {
    error('请指定要移除的项目名称');
    error('用法: devhost remove <name>');
    process.exit(1);
  }

  const project = getProject(name);
  if (!project) {
    error(`项目 "${name}" 不存在`);
    info('使用 ' + cyan('devhost list') + ' 查看所有项目');
    process.exit(1);
  }

  if (removeProject(name)) {
    success(`项目 "${bold(name)}" 已移除`);
  } else {
    error(`移除项目 "${name}" 失败`);
  }
}

/**
 * 执行 status 命令 - 显示状态
 */
function cmdStatus(): void {
  const proxy = getProxy();
  const config = loadGlobalConfig();
  const projects = getAllProjects();

  console.log('');
  console.log(bold('  DevHost 状态'));
  console.log('');
  console.log(`  ${dim('版本:')}       1.0.0`);
  console.log(`  ${dim('代理状态:')}   ${proxy.running ? green('运行中') : red('未运行')}`);
  console.log(`  ${dim('HTTP 端口:')}  ${config.proxyPort}`);
  console.log(`  ${dim('HTTPS 端口:')} ${config.httpsPort}`);
  console.log(`  ${dim('项目数量:')}   ${projects.length}`);
  console.log(`  ${dim('配置目录:')}   ${dim(getDevHostHome())}`);
  console.log('');

  if (proxy.running) {
    const status = proxy.getStatus();
    console.log(`  ${dim('已处理请求:')} ${status.requestCount}`);
    if (status.startedAt) {
      const uptime = Date.now() - new Date(status.startedAt).getTime();
      const minutes = Math.floor(uptime / 60000);
      const seconds = Math.floor((uptime % 60000) / 1000);
      console.log(`  ${dim('运行时间:')}   ${minutes}分${seconds}秒`);
    }
    console.log('');
  }

  if (projects.length > 0) {
    console.log(bold('  已注册项目:'));
    console.log('');
    for (const p of projects) {
      const statusIcon = p.https ? green('[HTTPS]') : dim('[HTTP] ');
      console.log(`    ${green('>')} ${bold(p.name)} ${statusIcon} ${dim(`:${p.port}`)} -> ${cyan(buildDomain(p.domain))}`);
    }
    console.log('');
  }
}

/**
 * 执行 dns 命令 - DNS 配置管理
 */
function cmdDns(args: ParsedArgs): void {
  const subCommand = args.positional[0];

  switch (subCommand) {
    case 'install':
      installDns();
      break;
    case 'uninstall':
      uninstallDns();
      break;
    case 'info':
    case undefined:
      showDnsInstructions();
      break;
    default:
      error(`未知的 DNS 子命令: ${subCommand}`);
      info('可用子命令: install, uninstall, info');
      break;
  }
}

// ============================================================
// 主入口
// ============================================================

async function main(): Promise<void> {
  // 解析命令行参数（去掉 node 和脚本路径）
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  // 无参数时显示帮助
  if (!args.command && argv.length === 0) {
    showHelp();
    return;
  }

  // 分发命令
  switch (args.command) {
    case 'help':
    case null:
      showHelp();
      break;

    case 'version':
      showVersion();
      break;

    case 'start':
      await cmdStart(args.options);
      break;

    case 'stop':
      await cmdStop();
      break;

    case 'list':
      await cmdList();
      break;

    case 'add':
      await cmdAdd(args.options);
      break;

    case 'remove':
      cmdRemove(args);
      break;

    case 'status':
      cmdStatus();
      break;

    case 'dns':
      cmdDns(args);
      break;

    default:
      error(`未知命令: ${args.command}`);
      info('使用 ' + cyan('devhost help') + ' 查看帮助');
      process.exit(1);
  }
}

// 运行主函数
main().catch((err) => {
  error(`发生未预期的错误: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
