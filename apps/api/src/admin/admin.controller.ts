import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  linkStatusSchema,
  reportLinkSchema,
  resolveReportSchema,
  userStatusSchema,
} from "@atlinky/shared";
import { parseBody } from "../common/validate";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ApiError } from "../common/errors";
import { SessionGuard, type AuthedRequest } from "../auth/session.guard";
import { AdminGuard } from "./admin.guard";
import { AdminService } from "./admin.service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(id: string): string {
  if (!UUID.test(id)) {
    throw new ApiError(HttpStatus.NOT_FOUND, "not_found", "That record does not exist.");
  }
  return id;
}

function pageParam(raw?: string): number {
  const n = Number(raw ?? 1);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, 10000) : 1;
}

@Controller("admin")
@UseGuards(SessionGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("metrics")
  metrics() {
    return this.admin.metrics();
  }

  @Get("plans")
  plans() {
    return this.admin.plans();
  }

  @Get("users")
  users(@Query("q") q?: string, @Query("page") page?: string) {
    return this.admin.listUsers(q?.trim() || undefined, pageParam(page));
  }

  @Patch("users/:id")
  setUserStatus(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const { status } = parseBody(userStatusSchema, body);
    return this.admin.setUserStatus(req.user!, requireUuid(id), status);
  }

  @Get("links")
  links(@Query("q") q?: string, @Query("status") status?: string, @Query("page") page?: string) {
    const valid = ["active", "disabled", "flagged"].includes(status ?? "") ? status : undefined;
    return this.admin.listLinks(q?.trim() || undefined, valid, pageParam(page));
  }

  @Patch("links/:id")
  setLinkStatus(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const { status } = parseBody(linkStatusSchema, body);
    return this.admin.setLinkStatus(req.user!, requireUuid(id), status);
  }

  @Get("reports")
  reports(@Query("status") status?: string) {
    return this.admin.listReports(status === "resolved" ? "resolved" : "open");
  }

  @Post("reports/:id/resolve")
  @HttpCode(HttpStatus.OK)
  resolveReport(@Req() req: AuthedRequest, @Param("id") id: string, @Body() body: unknown) {
    const { action } = parseBody(resolveReportSchema, body);
    return this.admin.resolveReport(req.user!, requireUuid(id), action);
  }

  @Get("audit")
  audit(@Query("page") page?: string) {
    return this.admin.listAudit(pageParam(page));
  }
}

// Public endpoint for reporting a short link. Limited to 10 reports per IP per hour.
@Controller("reports")
export class ReportsController {
  constructor(private readonly admin: AdminService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit({ name: "report", limit: 10, windowSeconds: 3600 })
  @UseGuards(RateLimitGuard)
  async report(@Body() body: unknown) {
    const { slug, reason } = parseBody(reportLinkSchema, body);
    await this.admin.submitReport(slug, reason);
    return { received: true };
  }
}
