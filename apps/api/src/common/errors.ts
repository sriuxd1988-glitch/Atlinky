import { HttpException, HttpStatus } from "@nestjs/common";

// Error body shape used by every endpoint: { error: "code", message: "Human text" }
export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ error: code, message }, status);
  }
}
