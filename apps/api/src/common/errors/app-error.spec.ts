import { describe, expect, it } from "@jest/globals";
import { DEFAULT_ERROR_MESSAGE, ERROR_STATUS } from "@tycoon/shared";
import { AppError } from "./app-error";

describe("AppError", () => {
  it("takes the status and the default message from the shared tables", () => {
    const error = new AppError("STALE_REVISION");

    expect(error.code).toBe("STALE_REVISION");
    expect(error.status).toBe(409);
    expect(error.status).toBe(ERROR_STATUS.STALE_REVISION);
    expect(error.message).toBe(DEFAULT_ERROR_MESSAGE.STALE_REVISION);
    expect(error.name).toBe("AppError");
    expect(error).toBeInstanceOf(Error);
  });

  it("keeps a given message and details", () => {
    const error = new AppError("VALIDATION_FAILED", "The input is not valid.", {
      issues: [{ path: "actionId", message: "Invalid uuid" }],
    });

    expect(error.message).toBe("The input is not valid.");
    expect(error.details).toEqual({ issues: [{ path: "actionId", message: "Invalid uuid" }] });
  });

  it("has no details when none are given", () => {
    expect(new AppError("NOT_FOUND").details).toBeUndefined();
  });

  it("maps UNAVAILABLE to 503", () => {
    expect(new AppError("UNAVAILABLE").status).toBe(503);
  });
});
