import { type ArgumentMetadata, Injectable, type PipeTransform } from "@nestjs/common";
import type { ZodTypeAny, z } from "zod";
import { AppError } from "../errors/app-error";

// One zod schema for the client and the server. Nothing else validates input.
@Injectable()
export class ZodValidationPipe<T extends ZodTypeAny> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown, _metadata: ArgumentMetadata): z.infer<T> {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new AppError("VALIDATION_FAILED", "The input is not valid.", {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    return parsed.data;
  }
}
