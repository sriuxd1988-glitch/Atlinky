import { Inject, Injectable, Logger } from "@nestjs/common";
import type Redis from "ioredis";
import {
  CLICK_STREAM_DEFAULT,
  classifyDevice,
  countryFromHeaders,
  referrerHost,
} from "@atlinky/shared";
import { REDIS } from "../redis/redis.module";

export interface RequestInfo {
  headers: Record<string, string | string[] | undefined>;
}

export function clickStream(): string {
  return process.env.CLICK_STREAM ?? CLICK_STREAM_DEFAULT;
}

// Records a click without slowing the redirect: the write goes to a Redis stream
// and the worker stores it in Postgres.
@Injectable()
export class ClicksService {
  private readonly logger = new Logger("Clicks");

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  record(linkId: string, req: RequestInfo): void {
    const h = req.headers;
    const ua = Array.isArray(h["user-agent"]) ? h["user-agent"][0] : h["user-agent"];
    const ref = Array.isArray(h.referer) ? h.referer[0] : h.referer;
    const fields = [
      "linkId",
      linkId,
      "occurredAt",
      String(Date.now()),
      "country",
      countryFromHeaders(h),
      "device",
      classifyDevice(ua),
      "referrer",
      referrerHost(ref),
    ];
    this.redis
      .xadd(clickStream(), "MAXLEN", "~", "500000", "*", ...fields)
      .catch((err: Error) => this.logger.warn(`click not recorded: ${err.message}`));
  }
}
