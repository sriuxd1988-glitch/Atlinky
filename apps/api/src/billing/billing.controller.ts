import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { checkoutSchema } from "@atlinky/shared";
import { parseBody } from "../common/validate";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { SessionGuard, type AuthedRequest } from "../auth/session.guard";
import { BillingService } from "./billing.service";

@Controller("billing")
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get("status")
  @UseGuards(SessionGuard)
  status(@Req() req: AuthedRequest) {
    return this.billing.status(req.user!);
  }

  @Post("checkout")
  @RateLimit({ name: "checkout", limit: 20, windowSeconds: 3600 })
  @UseGuards(RateLimitGuard)
  @UseGuards(SessionGuard)
  @HttpCode(HttpStatus.OK)
  checkout(@Req() req: AuthedRequest, @Body() body: unknown) {
    const { interval } = parseBody(checkoutSchema, body);
    return this.billing.checkout(req.user!, interval);
  }

  @Post("portal")
  @UseGuards(SessionGuard)
  @HttpCode(HttpStatus.OK)
  portal(@Req() req: AuthedRequest) {
    return this.billing.portal(req.user!);
  }

  // Called by Stripe. Not behind the session guard: the signature is the check.
  @Post("webhook")
  @HttpCode(HttpStatus.OK)
  webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers("stripe-signature") signature?: string,
  ) {
    return this.billing.handleWebhook(req.rawBody, signature);
  }
}
