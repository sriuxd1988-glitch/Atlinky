import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { ApiError } from "../common/errors";
import type { AuthedRequest } from "../auth/session.guard";

// Must run after SessionGuard, which attaches req.user. Rejects non-admins.
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    if (req.user?.role !== "admin") {
      throw new ApiError(HttpStatus.FORBIDDEN, "forbidden", "Admins only.");
    }
    return true;
  }
}
