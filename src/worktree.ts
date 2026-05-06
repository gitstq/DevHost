/**
 * DevHost - Git Worktree Awareness
 * Git Worktree 感知模块：检测 worktree、自动分配子域名
 */

import * as path from 'path';
import * as fs from 'fs';
import { execSync } from 'child_process';
import { debug, info, warn, sanitizeDomain, exists } from './utils';

// ============================================================
// 类型定义
// ============================================================

/** Git Worktree 信息接口 */
export interface WorktreeInfo {
  /** worktree 路径 */
  path: string;
  /** 关联的分支名 */
  branch: string;
  /** 是否是主 worktree */
  isMain: boolean;
  /** 是否是 bare 仓库 */
  isBare: boolean;
  /** worktree 的唯一标识（用于子域名） */
  slug: string;
}

/** Git 仓库信息接口 */
export interface GitRepoInfo {
  /** 是否是 git 仓库 */
  isGitRepo: boolean;
  /** 仓库根目录 */
  repoRoot: string;
  /** 当前分支名 */
  currentBranch: string;
  /** 当前 worktree 信息 */
  currentWorktree: WorktreeInfo | null;
  /** 所有 worktree 列表 */
  worktrees: WorktreeInfo[];
}

// ============================================================
// Git 命令执行
// ============================================================

/**
 * 在指定目录执行 git 命令
 * @param gitDir - git 仓库目录
 * @param args - git 命令参数
 * @returns 命令输出字符串，失败返回空字符串
 */
function execGit(gitDir: string, args: string[]): string {
  try {
    const result = execSync(`git ${args.join(' ')}`, {
      cwd: gitDir,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 5000,
    });
    return result.trim();
  } catch {
    return '';
  }
}

/**
 * 检查指定目录是否是 git 仓库
 * @param dir - 目录路径
 * @returns 是否是 git 仓库
 */
export function isGitRepo(dir: string): boolean {
  const result = execGit(dir, ['rev-parse', '--is-inside-work-tree']);
  return result === 'true';
}

/**
 * 获取 git 仓库根目录
 * @param dir - 目录路径
 * @returns 仓库根目录路径，失败返回空字符串
 */
export function getGitRoot(dir: string): string {
  return execGit(dir, ['rev-parse', '--show-toplevel']);
}

/**
 * 获取当前分支名
 * @param dir - 目录路径
 * @returns 当前分支名，失败返回空字符串
 */
export function getCurrentBranch(dir: string): string {
  // 先尝试获取普通分支名
  let branch = execGit(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch && branch !== 'HEAD') {
    return branch;
  }

  // 如果处于 detached HEAD 状态，尝试获取 commit hash
  branch = execGit(dir, ['rev-parse', '--short', 'HEAD']);
  if (branch) {
    return `commit-${branch}`;
  }

  return 'unknown';
}

// ============================================================
// Worktree 检测
// ============================================================

/**
 * 检查当前目录是否是 git worktree
 * @param dir - 目录路径
 * @returns 是否是 worktree
 */
export function isWorktree(dir: string): boolean {
  const gitDir = execGit(dir, ['rev-parse', '--git-dir']);
  if (!gitDir) return false;

  // 如果 .git 文件（不是目录）存在，说明是 worktree
  const dotGitPath = path.join(dir, '.git');
  if (exists(dotGitPath)) {
    try {
      const stat = fs.statSync(dotGitPath);
      return !stat.isDirectory();
    } catch {
      return false;
    }
  }

  // 检查 git dir 路径中是否包含 worktrees
  return gitDir.includes('worktrees');
}

/**
 * 获取当前 worktree 的信息
 * @param dir - 目录路径
 * @returns worktree 信息或 null
 */
export function getCurrentWorktree(dir: string): WorktreeInfo | null {
  if (!isGitRepo(dir)) return null;

  const gitRoot = getGitRoot(dir);
  const branch = getCurrentBranch(dir);
  const isMain = !isWorktree(dir);

  return {
    path: gitRoot || dir,
    branch,
    isMain,
    isBare: false,
    slug: sanitizeDomain(branch),
  };
}

/**
 * 列出仓库的所有 worktree
 * @param dir - 目录路径（任意 worktree 目录）
 * @returns worktree 信息数组
 */
export function listWorktrees(dir: string): WorktreeInfo[] {
  if (!isGitRepo(dir)) return [];

  const output = execGit(dir, ['worktree', 'list', '--porcelain']);
  if (!output) return [];

  const worktrees: WorktreeInfo[] = [];
  const blocks = output.split('\n\n').filter(Boolean);

  for (const block of blocks) {
    const lines = block.split('\n').filter(Boolean);
    let wtPath = '';
    let branch = '';
    let isBare = false;

    for (const line of lines) {
      if (line.startsWith('worktree ')) {
        wtPath = line.slice(9);
      } else if (line.startsWith('branch ')) {
        // branch refs/heads/feature-name -> feature-name
        branch = line.replace('branch refs/heads/', '').replace('branch ', '');
      } else if (line === 'bare') {
        isBare = true;
      }
    }

    if (wtPath) {
      worktrees.push({
        path: wtPath,
        branch: branch || 'detached',
        isMain: !wtPath.includes('/worktrees/'),
        isBare,
        slug: sanitizeDomain(branch || 'detached'),
      });
    }
  }

  return worktrees;
}

// ============================================================
// 综合仓库信息
// ============================================================

/**
 * 获取完整的 Git 仓库信息
 * @param dir - 目录路径
 * @returns 仓库信息
 */
export function getRepoInfo(dir: string): GitRepoInfo {
  const isRepo = isGitRepo(dir);

  if (!isRepo) {
    return {
      isGitRepo: false,
      repoRoot: dir,
      currentBranch: '',
      currentWorktree: null,
      worktrees: [],
    };
  }

  const repoRoot = getGitRoot(dir);
  const currentBranch = getCurrentBranch(dir);
  const currentWorktree = getCurrentWorktree(dir);
  const worktrees = listWorktrees(dir);

  return {
    isGitRepo: true,
    repoRoot: repoRoot || dir,
    currentBranch,
    currentWorktree,
    worktrees,
  };
}

// ============================================================
// 子域名分配
// ============================================================

/**
 * 根据分支名自动生成子域名
 * @param branchName - 分支名
 * @param projectName - 项目名称（用于构建完整域名）
 * @returns 子域名部分
 */
export function branchToSubdomain(branchName: string, projectName?: string): string {
  let subdomain = branchName;

  // 清理分支名中的特殊字符
  subdomain = subdomain
    .replace(/^feature\//, 'feat-')
    .replace(/^bugfix\//, 'fix-')
    .replace(/^hotfix\//, 'hot-')
    .replace(/^release\//, 'rel-')
    .replace(/^chore\//, '')
    .replace(/^fix\//, 'fix-')
    .replace(/^docs\//, '')
    .replace(/^refactor\//, 'ref-')
    .replace(/^test\//, '')
    .replace(/^ci\//, '')
    .replace(/^style\//, '')
    .replace(/^perf\//, '')
    .replace(/[_/]/g, '-')
    .replace(/[^a-z0-9-]/gi, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();

  // 如果清理后为空，使用 hash
  if (!subdomain) {
    subdomain = `branch-${Date.now().toString(36)}`;
  }

  return sanitizeDomain(subdomain);
}

/**
 * 为 worktree 获取建议的子域名
 * @param dir - worktree 目录
 * @returns 建议的子域名，如果不是 worktree 返回 undefined
 */
export function getWorktreeSubdomain(dir: string): string | undefined {
  const wt = getCurrentWorktree(dir);
  if (!wt || wt.isMain) {
    return undefined;
  }
  return branchToSubdomain(wt.branch);
}

/**
 * 获取 worktree 的完整域名
 * @param dir - worktree 目录
 * @param projectName - 项目名称
 * @returns 完整域名（如 feat-login.myapp.localhost）
 */
export function getWorktreeDomain(dir: string, projectName: string): string | undefined {
  const subdomain = getWorktreeSubdomain(dir);
  if (!subdomain) return undefined;

  const sanitized = sanitizeDomain(projectName);
  return `${subdomain}.${sanitized}.localhost`;
}

/**
 * 获取 worktree 的显示信息
 * @param dir - worktree 目录
 * @returns 格式化的信息字符串
 */
export function getWorktreeSummary(dir: string): string {
  const repoInfo = getRepoInfo(dir);

  if (!repoInfo.isGitRepo) {
    return '  不是 Git 仓库';
  }

  const lines: string[] = [];
  lines.push(`  仓库根目录: ${repoInfo.repoRoot}`);
  lines.push(`  当前分支:   ${repoInfo.currentBranch}`);

  if (repoInfo.currentWorktree) {
    lines.push(`  Worktree:   ${repoInfo.currentWorktree.isMain ? '主工作树' : '工作树'}`);
    if (!repoInfo.currentWorktree.isMain) {
      lines.push(`  子域名:     ${repoInfo.currentWorktree.slug}`);
    }
  }

  if (repoInfo.worktrees.length > 1) {
    lines.push(`  工作树数量: ${repoInfo.worktrees.length}`);
  }

  return lines.join('\n');
}
