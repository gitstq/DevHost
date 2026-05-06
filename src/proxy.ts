/**
 * DevHost - HTTP/HTTPS Proxy Server
 * 代理服务器模块：将 .localhost 域名的请求转发到正确的本地端口
 * 支持 HTTP、HTTPS、WebSocket 协议
 */

import * as http from 'http';
import * as https from 'https';
import * as net from 'net';
import * as url from 'url';
import * as fs from 'fs';
import { EventEmitter } from 'events';
import { getProjectByDomain, ProjectConfig, getProxyPort, getHttpsPort, touchProject } from './config';
import { getTlsOptions, getCertificate } from './cert';
import { extractDomain, debug, info, warn, error, success, color, bold, cyan, green, yellow, red, dim, isPortInUse } from './utils';

// ============================================================
// 类型定义
// ============================================================

/** 代理服务器选项 */
export interface ProxyOptions {
  /** HTTP 监听端口 */
  httpPort: number;
  /** HTTPS 监听端口 */
  httpsPort: number;
  /** 是否启用 HTTPS */
  enableHttps: boolean;
  /** 是否显示请求日志 */
  verbose: boolean;
}

/** 请求日志条目 */
export interface RequestLog {
  /** 时间戳 */
  timestamp: string;
  /** 请求方法 */
  method: string;
  /** 请求 URL */
  url: string;
  /** 目标项目名称 */
  project: string;
  /** 目标端口 */
  targetPort: number;
  /** HTTP 状态码 */
  statusCode?: number;
  /** 响应时间（毫秒） */
  responseTime?: number;
}

/** 代理服务器状态 */
export interface ProxyStatus {
  /** 是否正在运行 */
  running: boolean;
  /** HTTP 端口 */
  httpPort: number;
  /** HTTPS 端口 */
  httpsPort: number;
  /** 已处理的请求数 */
  requestCount: number;
  /** 启动时间 */
  startedAt: string | null;
  /** 已注册的项目数 */
  projectCount: number;
}

// ============================================================
// 代理服务器类
// ============================================================

/**
 * DevHost 代理服务器
 * 将 .localhost 域名的请求路由到对应的本地开发服务器
 */
export class DevHostProxy extends EventEmitter {
  /** HTTP 服务器实例 */
  private httpServer: http.Server | null = null;
  /** HTTPS 服务器实例 */
  private httpsServer: https.Server | null = null;
  /** 代理选项 */
  private options: ProxyOptions;
  /** 是否正在运行 */
  private _running: boolean = false;
  /** 请求计数器 */
  private _requestCount: number = 0;
  /** 启动时间 */
  private _startedAt: string | null = null;
  /** 请求日志列表 */
  private _logs: RequestLog[] = [];
  /** 最大日志条数 */
  private readonly MAX_LOGS = 1000;

  constructor(options?: Partial<ProxyOptions>) {
    super();
    this.options = {
      httpPort: options?.httpPort || getProxyPort(),
      httpsPort: options?.httpsPort || getHttpsPort(),
      enableHttps: options?.enableHttps !== false,
      verbose: options?.verbose || false,
    };
  }

  // ============================================================
  // 服务器生命周期
  // ============================================================

  /**
   * 启动代理服务器
   */
  async start(): Promise<void> {
    if (this._running) {
      warn('代理服务器已在运行中');
      return;
    }

    // 检查端口是否可用
    const httpPortAvailable = !(await isPortInUse(this.options.httpPort));
    if (!httpPortAvailable) {
      throw new Error(`HTTP 端口 ${this.options.httpPort} 已被占用`);
    }

    // 启动 HTTP 服务器
    this.httpServer = http.createServer((req, res) => {
      this.handleHttpRequest(req, res);
    });

    // 处理 HTTP 服务器上的 WebSocket 升级请求
    this.httpServer.on('upgrade', (req, socket, head) => {
      this.handleWebSocketUpgrade(req, socket as net.Socket, head, false);
    });

    // 处理 HTTP 服务器错误
    this.httpServer.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        error(`HTTP 端口 ${this.options.httpPort} 已被占用`);
      } else {
        error(`HTTP 服务器错误: ${err.message}`);
      }
      this.emit('error', err);
    });

    await new Promise<void>((resolve, reject) => {
      this.httpServer!.listen(this.options.httpPort, '127.0.0.1', () => {
        resolve();
      });
      this.httpServer!.on('error', reject);
    });

    info(`HTTP 代理服务器已启动: ${bold(cyan(`http://127.0.0.1:${this.options.httpPort}`))}`);

    // 启动 HTTPS 服务器（如果启用）
    if (this.options.enableHttps) {
      await this.startHttpsServer();
    }

    this._running = true;
    this._startedAt = new Date().toISOString();
    this._requestCount = 0;
    this._logs = [];

    this.emit('started');
    success('DevHost 代理服务器已就绪');
  }

  /**
   * 启动 HTTPS 代理服务器
   */
  private async startHttpsServer(): Promise<void> {
    // 检查端口是否可用
    const httpsPortAvailable = !(await isPortInUse(this.options.httpsPort));
    if (!httpsPortAvailable) {
      warn(`HTTPS 端口 ${this.options.httpsPort} 已被占用，跳过 HTTPS 服务`);
      return;
    }

    try {
      // 获取通配符证书
      const certInfo = getCertificate('*.localhost');
      const tlsOptions = {
        key: fs.readFileSync(certInfo.keyPath, 'utf-8'),
        cert: fs.readFileSync(certInfo.certPath, 'utf-8'),
      };

      this.httpsServer = https.createServer(tlsOptions, (req, res) => {
        this.handleHttpRequest(req, res);
      });

      // 处理 HTTPS 服务器上的 WebSocket 升级请求
      this.httpsServer.on('upgrade', (req, socket, head) => {
        this.handleWebSocketUpgrade(req, socket as net.Socket, head, true);
      });

      // 处理 HTTPS 服务器错误
      this.httpsServer.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE') {
          error(`HTTPS 端口 ${this.options.httpsPort} 已被占用`);
        } else {
          error(`HTTPS 服务器错误: ${err.message}`);
        }
        this.emit('error', err);
      });

      await new Promise<void>((resolve, reject) => {
        this.httpsServer!.listen(this.options.httpsPort, '127.0.0.1', () => {
          resolve();
        });
        this.httpsServer!.on('error', reject);
      });

      info(`HTTPS 代理服务器已启动: ${bold(cyan(`https://127.0.0.1:${this.options.httpsPort}`))}`);
    } catch (err) {
      warn(`HTTPS 服务器启动失败: ${err instanceof Error ? err.message : String(err)}`);
      warn('HTTPS 功能将不可用，仅使用 HTTP 代理');
    }
  }

  /**
   * 停止代理服务器
   */
  async stop(): Promise<void> {
    if (!this._running) {
      warn('代理服务器未在运行');
      return;
    }

    info('正在停止代理服务器...');

    const closeServer = (server: http.Server | https.Server | null): Promise<void> => {
      return new Promise((resolve) => {
        if (!server) {
          resolve();
          return;
        }
        server.close(() => {
          resolve();
        });
        // 强制关闭超时
        setTimeout(() => {
          resolve();
        }, 5000);
      });
    };

    await closeServer(this.httpServer);
    await closeServer(this.httpsServer);

    this.httpServer = null;
    this.httpsServer = null;
    this._running = false;
    this._startedAt = null;

    this.emit('stopped');
    success('代理服务器已停止');
  }

  // ============================================================
  // 请求处理
  // ============================================================

  /**
   * 处理 HTTP 请求
   * @param req - 传入的 HTTP 请求
   * @param res - HTTP 响应对象
   */
  private handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    const startTime = Date.now();
    const host = req.headers.host || 'localhost';
    const domain = extractDomain(host);
    const method = req.method || 'GET';
    const requestUrl = req.url || '/';

    // 查找目标项目
    const project = getProjectByDomain(domain);

    if (!project) {
      this.handleUnknownDomain(req, res, domain, method, requestUrl);
      return;
    }

    // 更新项目最后启动时间
    touchProject(project.name);

    // 构建目标 URL
    const targetUrl = `http://127.0.0.1:${project.port}${requestUrl}`;
    const parsedTarget = new URL(targetUrl);

    debug(`${method} ${domain}${requestUrl} -> 127.0.0.1:${project.port}`);

    // 构建代理请求选项
    const proxyOptions: http.RequestOptions = {
      hostname: '127.0.0.1',
      port: project.port,
      path: requestUrl,
      method: method,
      headers: {
        ...req.headers,
        // 移除 host 头，让目标服务器自行设置
        host: undefined,
        // 添加自定义头
        'x-devhost-project': project.name,
        'x-devhost-domain': domain,
        'x-forwarded-for': req.socket.remoteAddress || '127.0.0.1',
        'x-forwarded-proto': (req.socket as any).encrypted ? 'https' : 'http',
        'x-forwarded-host': domain,
      },
    };

    // 清理 undefined 的 headers
    const cleanHeaders: Record<string, string> = {};
    for (const [key, value] of Object.entries(proxyOptions.headers || {})) {
      if (value !== undefined) {
        cleanHeaders[key] = value as string;
      }
    }
    proxyOptions.headers = cleanHeaders;

    // 发起代理请求
    const proxyReq = http.request(proxyOptions, (proxyRes) => {
      const responseTime = Date.now() - startTime;

      // 设置响应头
      res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);

      // 管道传输响应体
      proxyRes.pipe(res);

      // 记录请求日志
      this.logRequest({
        timestamp: new Date().toISOString(),
        method,
        url: `${domain}${requestUrl}`,
        project: project.name,
        targetPort: project.port,
        statusCode: proxyRes.statusCode,
        responseTime,
      });

      // 打印请求日志
      this.printRequestLog(method, `${domain}${requestUrl}`, project, proxyRes.statusCode || 200, responseTime);
    });

    // 处理代理请求错误
    proxyReq.on('error', (err: Error) => {
      const responseTime = Date.now() - startTime;

      if (err.message.includes('ECONNREFUSED')) {
        res.writeHead(502, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(this.generateErrorPage(
          '502 Bad Gateway',
          `无法连接到目标服务器 ${project.name} (端口 ${project.port})`,
          `请确保项目 ${bold(project.name)} 的开发服务器正在运行。`
        ));
      } else {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(this.generateErrorPage(
          '500 Internal Server Error',
          `代理请求失败: ${err.message}`,
          ''
        ));
      }

      this.printRequestLog(method, `${domain}${requestUrl}`, project, 502, responseTime, true);
    });

    // 管道传输请求体
    req.pipe(proxyReq);
  }

  /**
   * 处理未知域名的请求
   */
  private handleUnknownDomain(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    domain: string,
    method: string,
    requestUrl: string
  ): void {
    debug(`未知域名: ${domain}`);

    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(this.generateErrorPage(
      '404 Not Found',
      `未找到域名 "${domain}" 对应的项目`,
      `请使用 ${cyan('devhost add')} 命令注册项目，或检查域名拼写。`
    ));

    this.printRequestLog(method, `${domain}${requestUrl}`, null, 404, 0, true);
  }

  // ============================================================
  // WebSocket 处理
  // ============================================================

  /**
   * 处理 WebSocket 升级请求
   * @param req - 传入的 HTTP 请求
   * @param socket - 客户端 socket
   * @param head - 升级请求的头部数据
   * @param isHttps - 是否是 HTTPS 连接
   */
  private handleWebSocketUpgrade(
    req: http.IncomingMessage,
    socket: net.Socket,
    head: Buffer,
    isHttps: boolean
  ): void {
    const host = req.headers.host || 'localhost';
    const domain = extractDomain(host);

    // 查找目标项目
    const project = getProjectByDomain(domain);
    if (!project) {
      debug(`WebSocket 升级失败: 未知域名 ${domain}`);
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    debug(`WebSocket 升级: ${domain} -> 127.0.0.1:${project.port}`);

    // 连接到目标服务器
    const targetSocket = net.connect(project.port, '127.0.0.1', () => {
      // 发送升级请求头
      const headers: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.headers)) {
        if (value !== undefined) {
          headers[key] = Array.isArray(value) ? value.join(', ') : value;
        }
      }
      headers['host'] = `127.0.0.1:${project.port}`;
      headers['x-devhost-project'] = project.name;
      headers['x-devhost-domain'] = domain;

      let requestLine = `${req.method} ${req.url} HTTP/1.1\r\n`;
      for (const [key, value] of Object.entries(headers)) {
        requestLine += `${key}: ${value}\r\n`;
      }
      requestLine += '\r\n';

      targetSocket.write(requestLine);

      // 如果有 head 数据，转发
      if (head.length > 0) {
        targetSocket.write(head);
      }
    });

    // 双向数据转发
    targetSocket.on('data', (data: Buffer) => {
      try {
        socket.write(data);
      } catch {
        // socket 可能已关闭
      }
    });

    socket.on('data', (data: Buffer) => {
      try {
        targetSocket.write(data);
      } catch {
        // targetSocket 可能已关闭
      }
    });

    // 错误处理
    targetSocket.on('error', (err: Error) => {
      debug(`WebSocket 目标连接错误: ${err.message}`);
      socket.destroy();
    });

    socket.on('error', (err: Error) => {
      debug(`WebSocket 客户端连接错误: ${err.message}`);
      targetSocket.destroy();
    });

    // 关闭处理
    targetSocket.on('close', () => {
      socket.destroy();
    });

    socket.on('close', () => {
      targetSocket.destroy();
    });

    info(`WebSocket 连接: ${green(domain)} -> 127.0.0.1:${project.port}`);
  }

  // ============================================================
  // 日志和状态
  // ============================================================

  /**
   * 记录请求日志
   */
  private logRequest(log: RequestLog): void {
    this._requestCount++;
    this._logs.push(log);
    if (this._logs.length > this.MAX_LOGS) {
      this._logs.shift();
    }
    this.emit('request', log);
  }

  /**
   * 打印请求日志到终端
   */
  private printRequestLog(
    method: string,
    requestUrl: string,
    project: ProjectConfig | null,
    statusCode: number,
    responseTime: number,
    isError: boolean = false
  ): void {
    if (!this.options.verbose && !isError) {
      // 非详细模式只显示错误
      return;
    }

    const methodColors: Record<string, string> = {
      GET: 'green',
      POST: 'yellow',
      PUT: 'blue',
      DELETE: 'red',
      PATCH: 'magenta',
      OPTIONS: 'gray',
      HEAD: 'gray',
    };

    const methodColor = methodColors[method] || 'white';
    const statusColor = statusCode >= 400 ? 'red' : statusCode >= 300 ? 'yellow' : 'green';

    const statusStr = isError
      ? red(String(statusCode))
      : color(String(statusCode), statusColor);

    const projectStr = project
      ? dim(`[${project.name}]`)
      : dim('[unknown]');

    const timeStr = responseTime > 0 ? dim(`${responseTime}ms`) : '';

    console.log(
      `  ${color(method.padEnd(7), methodColor)} ${statusStr} ${requestUrl} ${projectStr} ${timeStr}`
    );
  }

  /**
   * 获取代理服务器状态
   */
  getStatus(): ProxyStatus {
    return {
      running: this._running,
      httpPort: this.options.httpPort,
      httpsPort: this.options.httpsPort,
      requestCount: this._requestCount,
      startedAt: this._startedAt,
      projectCount: 0, // 由外部设置
    };
  }

  /**
   * 获取最近的请求日志
   */
  getLogs(count: number = 20): RequestLog[] {
    return this._logs.slice(-count);
  }

  get running(): boolean {
    return this._running;
  }

  get requestCount(): number {
    return this._requestCount;
  }

  get httpPort(): number {
    return this.options.httpPort;
  }

  get httpsPort(): number {
    return this.options.httpsPort;
  }

  // ============================================================
  // 错误页面生成
  // ============================================================

  /**
   * 生成 HTML 错误页面
   */
  private generateErrorPage(title: string, message: string, hint: string): string {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - DevHost</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0f0f23;
      color: #cccccc;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 20px;
    }
    .container {
      max-width: 500px;
      text-align: center;
    }
    .logo {
      font-size: 48px;
      margin-bottom: 20px;
    }
    h1 {
      font-size: 28px;
      color: #ff6b6b;
      margin-bottom: 12px;
    }
    .message {
      font-size: 16px;
      color: #e0e0e0;
      margin-bottom: 20px;
      line-height: 1.6;
    }
    .hint {
      font-size: 14px;
      color: #888;
      line-height: 1.6;
      padding: 16px;
      background: rgba(255,255,255,0.05);
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.1);
    }
    .hint code {
      color: #50fa7b;
      background: rgba(80,250,123,0.1);
      padding: 2px 6px;
      border-radius: 4px;
      font-family: 'SF Mono', Monaco, 'Cascadia Code', monospace;
    }
    .footer {
      margin-top: 30px;
      font-size: 12px;
      color: #555;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">&#128640;</div>
    <h1>${title}</h1>
    <p class="message">${message}</p>
    ${hint ? `<div class="hint">${hint}</div>` : ''}
    <div class="footer">Powered by DevHost</div>
  </div>
</body>
</html>`;
  }
}

// ============================================================
// 单例管理
// ============================================================

/** 全局代理实例 */
let proxyInstance: DevHostProxy | null = null;

/**
 * 获取全局代理实例
 * @returns 代理实例
 */
export function getProxy(): DevHostProxy {
  if (!proxyInstance) {
    proxyInstance = new DevHostProxy();
  }
  return proxyInstance;
}

/**
 * 创建新的代理实例
 * @param options - 代理选项
 * @returns 代理实例
 */
export function createProxy(options?: Partial<ProxyOptions>): DevHostProxy {
  proxyInstance = new DevHostProxy(options);
  return proxyInstance;
}
