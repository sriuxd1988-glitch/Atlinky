import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import QRCode from "qrcode";
import { createLinkSchema } from "@atlinky/shared";
import { parseBody } from "../common/validate";
import { ApiError } from "../common/errors";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { SessionGuard, type AuthedRequest } from "../auth/session.guard";
import { LinksService, shortLinkBase } from "./links.service";
import { AnalyticsService, RANGE_DAYS } from "./analytics.service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller("links")
@UseGuards(SessionGuard)
export class LinksController {
  constructor(
    private readonly links: LinksService,
    private readonly analytics: AnalyticsService,
  ) {}

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.links.listForUser(req.user!);
  }

  @Post()
  @RateLimit({ name: "create-link", limit: 60, windowSeconds: 600 })
  @UseGuards(RateLimitGuard)
  async create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const input = parseBody(createLinkSchema, body);
    const link = await this.links.create(req.user!, input);
    return { link };
  }

  @Get(":id/analytics")
  analyticsFor(@Req() req: AuthedRequest, @Param("id") id: string, @Query("range") range?: string) {
    const requested = Number(range ?? 7);
    const days = (RANGE_DAYS as readonly number[]).includes(requested) ? requested : 7;
    return this.analytics.forLink(req.user!, requireUuid(id), days);
  }

  @Get(":id/qr")
  async qr(
    @Req() req: AuthedRequest,
    @Param("id") id: string,
    @Query("format") format: string | undefined,
    @Query("download") download: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const link = await this.links.getOwned(req.user!.id, requireUuid(id));
    const url = `${shortLinkBase()}/${link.slug}`;
    const type = format === "svg" ? "svg" : "png";

    if (type === "svg") {
      const svg = await QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
      res.setHeader("Content-Type", "image/svg+xml");
      res.setHeader(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${link.slug}-qr.svg"`,
      );
      res.send(svg);
      return;
    }

    const png = await QRCode.toBuffer(url, {
      type: "png",
      width: 512,
      margin: 2,
      errorCorrectionLevel: "M",
    });
    res.setHeader("Content-Type", "image/png");
    res.setHeader(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${link.slug}-qr.png"`,
    );
    res.send(png);
  }
}

function requireUuid(id: string): string {
  if (!UUID.test(id)) {
    throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That link does not exist.");
  }
  return id;
}
