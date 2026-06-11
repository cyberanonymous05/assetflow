import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * Thin Redis wrapper. Degrades gracefully: if Redis is unreachable the app
 * still works — caching becomes a no-op.
 */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis;
  private healthy = true;

  constructor() {
    this.client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
      lazyConnect: false,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });
    this.client.on('error', (e) => {
      if (this.healthy) this.logger.warn(`redis unavailable: ${e.message}`);
      this.healthy = false;
    });
    this.client.on('ready', () => {
      this.healthy = true;
    });
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.healthy) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number) {
    if (!this.healthy) return;
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      /* cache write best-effort */
    }
  }

  async del(...keys: string[]) {
    if (!this.healthy || !keys.length) return;
    try {
      await this.client.del(...keys);
    } catch {
      /* best-effort */
    }
  }

  async delPattern(pattern: string) {
    if (!this.healthy) return;
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length) await this.client.del(...keys);
    } catch {
      /* best-effort */
    }
  }

  onModuleDestroy() {
    this.client.disconnect();
  }
}
