import { describe, expect, it } from "@jest/globals";
import type { ArgumentMetadata } from "@nestjs/common";
import { ActionCommandSchema } from "@tycoon/shared";
import { AppError } from "../errors/app-error";
import { ZodValidationPipe } from "./zod-validation.pipe";

const metadata: ArgumentMetadata = { type: "body" };

const valid = {
  actionId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
  type: "build",
  payload: { slot: 1 },
  expectedRevision: 4,
};

describe("ZodValidationPipe", () => {
  it("returns the parsed value for a valid body", () => {
    const pipe = new ZodValidationPipe(ActionCommandSchema);

    expect(pipe.transform(valid, metadata)).toEqual(valid);
  });

  it("rejects a body with a field that the schema does not know", () => {
    const pipe = new ZodValidationPipe(ActionCommandSchema);

    expect(() => pipe.transform({ ...valid, extra: true }, metadata)).toThrow(AppError);
  });

  it("throws VALIDATION_FAILED with the field paths", () => {
    const pipe = new ZodValidationPipe(ActionCommandSchema);

    let error: unknown;
    try {
      pipe.transform({ ...valid, actionId: "not-a-uuid" }, metadata);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(AppError);
    const appError = error as AppError;
    expect(appError.code).toBe("VALIDATION_FAILED");
    expect(appError.status).toBe(400);
    expect(appError.details?.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "actionId" })]),
    );
  });

  it("rejects a body that is not an object", () => {
    const pipe = new ZodValidationPipe(ActionCommandSchema);

    expect(() => pipe.transform("nope", metadata)).toThrow(AppError);
  });
});
