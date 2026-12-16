import { describe, expect, it, jest } from "@jest/globals";
import type { PrismaService } from "../../prisma/prisma.service";
import type { TokenService } from "../auth/token.service";
import { GameGateway } from "./game.gateway";

function makeClient() {
  return {
    handshake: { auth: { token: "access-token" } },
    data: {} as Record<string, unknown>,
    join: jest.fn(async () => undefined),
    emit: jest.fn(),
    disconnect: jest.fn(),
  };
}

describe("GameGateway", () => {
  it("refuses a banned account", async () => {
    const client = makeClient();
    const tokens = { verifyAccessToken: jest.fn(async () => ({ userId: "user-1", isGuest: false })) };
    const prisma = { user: { findUnique: jest.fn(async () => ({ bannedAt: new Date() })) } };
    const gateway = new GameGateway(tokens as unknown as TokenService, prisma as unknown as PrismaService);

    await gateway.handleConnection(client as never);

    expect(client.join).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });

  it("refuses a user that no longer exists", async () => {
    const client = makeClient();
    const tokens = { verifyAccessToken: jest.fn(async () => ({ userId: "gone", isGuest: false })) };
    const prisma = { user: { findUnique: jest.fn(async () => null) } };
    const gateway = new GameGateway(tokens as unknown as TokenService, prisma as unknown as PrismaService);

    await gateway.handleConnection(client as never);

    expect(client.join).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
  });
});
