import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  SESSION_COOKIE,
  signupSchema,
  tokenSchema,
} from "@atlinky/shared";
import { parseBody } from "../common/validate";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { AuthService } from "./auth.service";
import { SessionGuard, type AuthedRequest } from "./session.guard";
import type { PublicUser } from "./auth.types";

const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_MS,
  });
}

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("signup")
  @RateLimit({ name: "signup", limit: 10, windowSeconds: 3600 })
  @UseGuards(RateLimitGuard)
  async signup(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseBody(signupSchema, body);
    const { user, sessionToken } = await this.auth.signup(input.email, input.password);
    setSessionCookie(res, sessionToken);
    return { user };
  }

  @Post("login")
  @RateLimit({ name: "login", limit: 20, windowSeconds: 900 })
  @UseGuards(RateLimitGuard)
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseBody(loginSchema, body);
    const { user, sessionToken } = await this.auth.login(input.email, input.password);
    setSessionCookie(res, sessionToken);
    return { user };
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) await this.auth.logout(token);
    res.clearCookie(SESSION_COOKIE, { path: "/" });
  }

  @Get("me")
  @UseGuards(SessionGuard)
  me(@Req() req: AuthedRequest): { user: PublicUser } {
    return { user: req.user! };
  }

  @Post("verify-email")
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() body: unknown) {
    const input = parseBody(tokenSchema, body);
    await this.auth.verifyEmail(input.token);
    return { ok: true };
  }

  @Post("resend-verification")
  @RateLimit({ name: "resend", limit: 5, windowSeconds: 3600 })
  @UseGuards(RateLimitGuard)
  @UseGuards(SessionGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@Req() req: AuthedRequest) {
    await this.auth.resendVerification(req.user!.id);
    return { ok: true };
  }

  @Post("forgot-password")
  @RateLimit({ name: "forgot", limit: 5, windowSeconds: 3600 })
  @UseGuards(RateLimitGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(@Body() body: unknown) {
    const input = parseBody(forgotPasswordSchema, body);
    await this.auth.forgotPassword(input.email);
    return { ok: true };
  }

  @Post("reset-password")
  @RateLimit({ name: "reset", limit: 10, windowSeconds: 3600 })
  @UseGuards(RateLimitGuard)
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() body: unknown) {
    const input = parseBody(resetPasswordSchema, body);
    await this.auth.resetPassword(input.token, input.password);
    return { ok: true };
  }
}
