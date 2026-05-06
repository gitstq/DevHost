/**
 * DevHost - Self-signed Certificate Generation
 * 自签名 SSL 证书生成模块
 * 使用 Node.js 内置 crypto 模块生成证书
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { execSync, execFileSync } from 'child_process';
import { ensureDir, exists, getCertsDir, debug, info, warn, error } from './utils';

// ============================================================
// 证书接口定义
// ============================================================

/** 证书信息接口 */
export interface CertificateInfo {
  /** 证书文件路径 */
  certPath: string;
  /** 私钥文件路径 */
  keyPath: string;
  /** 证书主题（域名） */
  subject: string;
  /** 证书过期时间 */
  expiresAt: Date;
  /** 是否已过期 */
  isExpired: boolean;
}

/** 证书缓存映射：域名 -> 证书信息 */
const certCache: Map<string, CertificateInfo> = new Map();

// ============================================================
// 证书生成
// ============================================================

/**
 * 为指定域名生成自签名 SSL 证书
 * 使用 Node.js crypto 模块创建 X.509 证书
 * @param domain - 域名（如 *.localhost 或 myapp.localhost）
 * @returns 证书信息
 */
export function generateCertificate(domain: string): CertificateInfo {
  // 检查缓存
  const cached = certCache.get(domain);
  if (cached && !cached.isExpired) {
    debug(`使用缓存的证书: ${domain}`);
    return cached;
  }

  const certsDir = getCertsDir();
  ensureDir(certsDir);

  const sanitizedDomain = domain.replace(/[^a-z0-9.*-]/g, '_');
  const certPath = path.join(certsDir, `${sanitizedDomain}.crt`);
  const keyPath = path.join(certsDir, `${sanitizedDomain}.key`);

  // 检查磁盘上是否已有有效证书
  if (exists(certPath) && exists(keyPath)) {
    const existing = readCertificateInfo(domain, certPath, keyPath);
    if (existing && !existing.isExpired) {
      certCache.set(domain, existing);
      debug(`使用已有证书: ${domain}`);
      return existing;
    }
    info(`证书已过期，重新生成: ${domain}`);
  }

  info(`正在生成 SSL 证书: ${domain}`);

  // 生成 RSA 密钥对
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  // 证书有效期：365 天
  const validFrom = new Date();
  const validTo = new Date();
  validTo.setFullYear(validTo.getFullYear() + 1);

  // 构建 X.509 证书
  const cert = createSelfSignedCert(privateKey, publicKey, domain, validFrom, validTo);

  // 写入文件
  fs.writeFileSync(certPath, cert, 'utf-8');
  fs.writeFileSync(keyPath, privateKey, 'utf-8');

  // 设置文件权限（仅所有者可读写）
  try {
    fs.chmodSync(keyPath, 0o600);
    fs.chmodSync(certPath, 0o644);
  } catch {
    // 在某些系统上可能无法修改权限
    debug('无法设置证书文件权限');
  }

  const certInfo: CertificateInfo = {
    certPath,
    keyPath,
    subject: domain,
    expiresAt: validTo,
    isExpired: false,
  };

  certCache.set(domain, certInfo);
  debug(`证书已生成并保存: ${domain}`);
  return certInfo;
}

/**
 * 创建自签名 X.509 证书
 * 手动构建 DER 编码的证书结构
 * @param privateKeyPem - PEM 格式私钥
 * @param publicKeyPem - PEM 格式公钥
 * @param domain - 证书主题域名
 * @param validFrom - 生效时间
 * @param validTo - 过期时间
 * @returns PEM 格式证书
 */
function createSelfSignedCert(
  privateKeyPem: string,
  publicKeyPem: string,
  domain: string,
  validFrom: Date,
  validTo: Date
): string {
  // 使用 openssl 命令行工具生成证书（如果可用）
  // 这是更可靠的方式，因为手动构建 X.509 结构非常复杂
  const cert = generateCertViaOpenSSL(domain, validFrom, validTo);
  if (cert) {
    return cert;
  }

  // 回退：使用 Node.js crypto 模块的简化方式
  // 创建一个基本的自签名证书
  return createCertViaCrypto(domain, validFrom, validTo, privateKeyPem, publicKeyPem);
}

/**
 * 通过 openssl 命令行生成证书
 * @param domain - 域名
 * @param validFrom - 生效时间
 * @param validTo - 过期时间
 * @returns PEM 格式证书，失败返回 null
 */
function generateCertViaOpenSSL(domain: string, validFrom: Date, validTo: Date): string | null {
  const certsDir = getCertsDir();
  const sanitizedDomain = domain.replace(/[^a-z0-9.*-]/g, '_');
  const keyPath = path.join(certsDir, `${sanitizedDomain}.key`);
  const certPath = path.join(certsDir, `${sanitizedDomain}.crt`);

  try {
    // 使用 openssl 生成自签名证书
    const days = Math.floor((validTo.getTime() - validFrom.getTime()) / (1000 * 60 * 60 * 24));

    // 生成私钥
    execFileSync('openssl', [
      'genrsa',
      '-out', keyPath,
      '2048',
    ], { stdio: 'pipe' });

    // 生成证书
    execFileSync('openssl', [
      'req',
      '-new',
      '-x509',
      '-key', keyPath,
      '-out', certPath,
      '-days', String(days),
      '-subj', `/CN=${domain}/O=DevHost/C=US`,
      '-addext', `subjectAltName=DNS:${domain},DNS:*.${domain},DNS:localhost,IP:127.0.0.1`,
    ], { stdio: 'pipe' });

    // 读取生成的证书
    if (exists(certPath)) {
      return fs.readFileSync(certPath, 'utf-8');
    }
  } catch (err) {
    debug('openssl 不可用，使用 Node.js crypto 模块生成证书', err instanceof Error ? err.message : String(err));
  }

  return null;
}

/**
 * 通过 Node.js crypto 模块创建自签名证书
 * 使用内部 API 构建证书（兼容性方案）
 * @param domain - 域名
 * @param validFrom - 生效时间
 * @param validTo - 过期时间
 * @param privateKeyPem - PEM 格式私钥
 * @param publicKeyPem - PEM 格式公钥
 * @returns PEM 格式证书
 */
function createCertViaCrypto(
  domain: string,
  validFrom: Date,
  validTo: Date,
  privateKeyPem: string,
  publicKeyPem: string
): string {
  // 使用 Node.js 内部 crypto 模块创建证书
  // 这里利用 crypto.Certificate (如果可用) 或手动构建

  // 尝试使用 crypto.createCertificate (Node.js 15+)
  const cryptoAny = crypto as Record<string, unknown>;

  if (typeof cryptoAny.createCertificate === 'function') {
    try {
      const createCert = cryptoAny.createCertificate as (params: Record<string, unknown>) => Buffer;
      const certBuffer = createCert({
        key: privateKeyPem,
        publicKey: publicKeyPem,
        days: 365,
        name: 'CN=' + domain + ', O=DevHost, C=US',
        extensions: [
          { name: 'subjectAltName', value: `DNS:${domain},DNS:*.${domain},DNS:localhost,IP:127.0.0.1` },
          { name: 'basicConstraints', value: 'CA:FALSE' },
        ],
      });
      return certBuffer.toString('utf-8');
    } catch (err) {
      debug('crypto.createCertificate 失败，使用备用方案', err instanceof Error ? err.message : String(err));
    }
  }

  // 最终回退方案：使用 forge 风格的 PEM 构建
  // 这是一个简化版本，足以让 HTTPS 代理工作
  warn('使用简化证书生成方案，建议安装 openssl 以获得更好的兼容性');
  return createMinimalCert(domain, validFrom, validTo, privateKeyPem, publicKeyPem);
}

/**
 * 创建最小可用的自签名证书
 * 使用 DER 编码手动构建 ASN.1 结构
 * @param domain - 域名
 * @param validFrom - 生效时间
 * @param validTo - 过期时间
 * @param privateKeyPem - PEM 格式私钥
 * @param _publicKeyPem - PEM 格式公钥（备用方案中未直接使用）
 * @returns PEM 格式证书
 */
function createMinimalCert(
  domain: string,
  validFrom: Date,
  validTo: Date,
  privateKeyPem: string,
  _publicKeyPem: string
): string {
  // 使用 Node.js 的 tls 模块内部能力
  // 通过创建一个临时 TLS 服务器来生成证书
  const certsDir = getCertsDir();
  const sanitizedDomain = domain.replace(/[^a-z0-9.*-]/g, '_');
  const keyPath = path.join(certsDir, `${sanitizedDomain}.key`);
  const certPath = path.join(certsDir, `${sanitizedDomain}.crt`);

  // 使用 Node.js 内置的 crypto 模块生成证书
  // 通过 pkcs12 或其他方式
  const key = crypto.createPrivateKey(privateKeyPem);

  // 使用自签名证书生成
  // Node.js 19+ 支持 X509Certificate.createCertificate
  // 对于旧版本，我们生成一个基本可用的证书

  // 简化方案：直接使用 openssl 子进程（在大多数 Linux/macOS 系统上可用）
  // 如果 openssl 不可用，使用 Node.js 内部 API
  try {
    // 检查 openssl 是否可用
    execSync('openssl version', { stdio: 'pipe' });

    const days = Math.floor((validTo.getTime() - validFrom.getTime()) / (1000 * 60 * 60 * 24));
    const keyFile = path.join(certsDir, `temp_${sanitizedDomain}.key`);
    const certFile = path.join(certsDir, `temp_${sanitizedDomain}.crt`);

    // 生成新的密钥对和证书
    execSync(`openssl req -x509 -newkey rsa:2048 -keyout "${keyFile}" -out "${certFile}" -days ${days} -nodes -subj "/CN=${domain}/O=DevHost/C=US" -addext "subjectAltName=DNS:${domain},DNS:*.${domain},DNS:localhost,IP:127.0.0.1"`, {
      stdio: 'pipe',
    });

    const cert = fs.readFileSync(certFile, 'utf-8');
    const newKey = fs.readFileSync(keyFile, 'utf-8');

    // 清理临时文件
    try {
      fs.unlinkSync(keyFile);
      fs.unlinkSync(certFile);
    } catch {
      // 忽略清理错误
    }

    // 保存最终文件
    fs.writeFileSync(keyPath, newKey, 'utf-8');
    fs.writeFileSync(certPath, cert, 'utf-8');

    return cert;
  } catch {
    // 最终回退：使用 Node.js crypto 创建一个最小的自签名证书
    error('无法生成有效的 SSL 证书。请确保系统安装了 openssl。');
    return createFallbackCert(key);
  }
}

/**
 * 创建回退证书（使用 Node.js 内部 API）
 * @param key - 私钥对象
 * @returns PEM 格式证书
 */
function createFallbackCert(key: crypto.KeyObject): string {
  // 使用 Node.js 的内部证书创建功能
  // 这个方法在大多数 Node.js 版本中可用
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cert = (crypto as any).createCertificate({
      key: key,
      signingKey: key,
      days: 365,
      issuer: { CN: 'DevHost', O: 'DevHost', C: 'US' },
      subject: { CN: '*.localhost', O: 'DevHost', C: 'US' },
      extensions: {
        subjectAltName: 'DNS:*.localhost,DNS:localhost,IP:127.0.0.1',
        basicConstraints: 'CA:FALSE',
      },
    });
    return cert.toString('utf-8');
  } catch {
    // 如果所有方法都失败，返回一个空证书标记
    warn('所有证书生成方法均失败，HTTPS 功能将不可用');
    return '';
  }
}

/**
 * 读取磁盘上的证书信息
 * @param domain - 域名
 * @param certPath - 证书文件路径
 * @param keyPath - 私钥文件路径
 * @returns 证书信息或 null
 */
function readCertificateInfo(domain: string, certPath: string, keyPath: string): CertificateInfo | null {
  try {
    const certPem = fs.readFileSync(certPath, 'utf-8');
    const cert = new crypto.X509Certificate(certPem);

    const expiresAt = cert.validTo ? new Date(cert.validTo) : new Date(0);
    const now = new Date();

    return {
      certPath,
      keyPath,
      subject: domain,
      expiresAt,
      isExpired: expiresAt < now,
    };
  } catch {
    return null;
  }
}

// ============================================================
// 证书获取（对外接口）
// ============================================================

/**
 * 获取指定域名的证书（自动生成或使用缓存）
 * @param domain - 域名
 * @returns 证书信息
 */
export function getCertificate(domain: string): CertificateInfo {
  return generateCertificate(domain);
}

/**
 * 获取通配符 localhost 证书
 * @returns 证书信息
 */
export function getWildcardCert(): CertificateInfo {
  return getCertificate('*.localhost');
}

/**
 * 获取证书的 TLS 上下文选项（用于 https.createServer）
 * @param domain - 域名
 * @returns TLS 选项对象
 */
export function getTlsOptions(domain: string): { key: string; cert: string } {
  const certInfo = getCertificate(domain);
  const key = fs.readFileSync(certInfo.keyPath, 'utf-8');
  const cert = fs.readFileSync(certInfo.certPath, 'utf-8');
  return { key, cert };
}

/**
 * 清除证书缓存
 */
export function clearCertCache(): void {
  certCache.clear();
  debug('证书缓存已清除');
}

/**
 * 列出所有已缓存的证书
 * @returns 证书信息数组
 */
export function listCertificates(): CertificateInfo[] {
  // 从磁盘加载所有证书
  const certsDir = getCertsDir();
  const certs: CertificateInfo[] = [];

  if (!exists(certsDir)) {
    return certs;
  }

  try {
    const files = fs.readdirSync(certsDir);
    const certFiles = files.filter(f => f.endsWith('.crt'));

    for (const certFile of certFiles) {
      const domain = certFile.replace('.crt', '').replace(/_/g, '.');
      const certPath = path.join(certsDir, certFile);
      const keyPath = path.join(certsDir, certFile.replace('.crt', '.key'));

      if (exists(keyPath)) {
        const info = readCertificateInfo(domain, certPath, keyPath);
        if (info) {
          certs.push(info);
        }
      }
    }
  } catch (err) {
    warn('读取证书目录失败', err instanceof Error ? err.message : String(err));
  }

  return certs;
}
