import type { ZodType, output } from "zod";
import { HttpStatus } from "@nestjs/common";
import { ApiError } from "./errors";

// Parses a request body with a zod schema; returns a 400 with the first message.
export function parseBody<S extends ZodType>(schema: S, body: unknown): output<S> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ApiError(HttpStatus.BAD_REQUEST, "invalid_input", issue?.message ?? "Invalid input.");
  }
  return result.data;
}
