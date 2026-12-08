import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { SESSION_COOKIE } from "@atlinky/shared";
import { ApiError } from "../common/errors";
import { AuthService } from "./auth.service";
import { toPublicUser, type PublicUser } from "./auth.types";

export interface AuthedRequest {
  cookies?: Record<string, string>;
  user?: PublicUser;
}

// Requires a valid session cookie. Attaches the user as req.user.
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = req.cookies?.[SESSION_COOKIE];
    const row = token ? await this.auth.userForSession(token) : null;
    if (!row) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, "not_signed_in", "Please sign in to continue.");
    }
    req.user = toPublicUser(row);
    return true;
  }
}
