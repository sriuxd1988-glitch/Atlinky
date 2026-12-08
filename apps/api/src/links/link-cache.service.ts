import { Inject, Injectable, Logger } from "@nestjs/common";
import type Redis from "ioredis";
import { REDIS } from "../redis/redis.module";
import type { LinkRow } from "./links.service";

export interface RedirectTarget {
  id: string;
  target_url: string;
}

const TTL_SECONDS = 300;

// Caches active slug -> target lookups in Redis. Any failure falls back to Postgres.
@Injectable()
export class LinkCache {
  private readonly logger = new Logger("LinkCache");

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  static key(slug: string): string {
    return `atlinky:link:${slug.toLowerCase()}`;
  }

  async get(slug: string): Promise<RedirectTarget | null> {
    try {
      const raw = await this.redis.get(LinkCache.key(slug));
      return raw ? (JSON.parse(raw) as RedirectTarget) : null;
    } catch (err) {
      this.logger.warn(`cache read failed: ${(err as Error).message}`);
      return null;
    }
  }

  async set(slug: string, link: LinkRow): Promise<void> {
    try {
      const value: RedirectTarget = { id: link.id, target_url: link.target_url };
      await this.redis.set(LinkCache.key(slug), JSON.stringify(value), "EX", TTL_SECONDS);
    } catch (err) {
      this.logger.warn(`cache write failed: ${(err as Error).message}`);
    }
  }

  // Call this whenever a link's target or status changes.
  async invalidate(slug: string): Promise<void> {
    try {
      await this.redis.del(LinkCache.key(slug));
    } catch (err) {
      this.logger.warn(`cache invalidate failed: ${(err as Error).message}`);
    }
  }
}
