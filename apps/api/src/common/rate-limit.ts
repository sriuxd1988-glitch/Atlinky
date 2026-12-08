import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import type Redis from "ioredis";
import { REDIS } from "../redis/redis.module";
import { ApiError } from "./errors";

export const RATE_LIMIT_KEY = "atlinky:rate-limit";

export interface RateLimitRule {
  // Unique per route, so two routes never share a counter.
  name: string;
  limit: number;
  windowSeconds: number;
}

export const RateLimit = (rule: RateLimitRule) => SetMetadata(RATE_LIMIT_KEY, rule);

// Fixed-window limiter keyed by client IP. If Redis is unavailable the request is
// allowed and a warning is logged, so a cache outage never blocks sign-in.
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger("RateLimit");

  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<RateLimitRule | undefined>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (!rule) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const key = `atlinky:rl:${rule.name}:${req.ip ?? "unknown"}`;

    let count: number;
    try {
      const results = await this.redis
        .multi()
        .incr(key)
        .expire(key, rule.windowSeconds, "NX")
        .exec();
      count = Number(results?.[0]?.[1] ?? 0);
    } catch (err) {
      this.logger.warn(`rate limit skipped: ${(err as Error).message}`);
      return true;
    }

    if (count <= rule.limit) return true;

    let retryAfter = rule.windowSeconds;
    try {
      const ttl = await this.redis.ttl(key);
      if (ttl > 0) retryAfter = ttl;
    } catch {
      // Keep the full window as the retry hint.
    }
    res.setHeader("Retry-After", String(retryAfter));
    throw new ApiError(
      HttpStatus.TOO_MANY_REQUESTS,
      "rate_limited",
      `Too many attempts. Try again in ${Math.ceil(retryAfter / 60)} minute(s).`,
    );
  }
}
