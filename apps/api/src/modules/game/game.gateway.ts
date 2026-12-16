import { type OnGatewayConnection, WebSocketGateway } from "@nestjs/websockets";
import type { Socket } from "socket.io";
import {
  DEFAULT_ERROR_MESSAGE,
  DEV_WEB_ORIGIN,
  SOCKET_NAMESPACE,
  SOCKET_PATH,
} from "@tycoon/shared";
import { TokenService } from "../auth/token.service";
import { PrismaService } from "../../prisma/prisma.service";

// Push-only socket for state. Contract: docs/api.md §7.
// The handshake check is in place (SECURITY_BUGS_REPORT.md L8). The
// state:sync, state:patch and state:full handlers come in roadmap stage 4.
// There are no commands on this socket.
@WebSocketGateway({
  namespace: SOCKET_NAMESPACE,
  path: SOCKET_PATH,
  cors: { origin: process.env.CORS_ORIGIN ?? DEV_WEB_ORIGIN, credentials: true },
})
export class GameGateway implements OnGatewayConnection {
  constructor(
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token: unknown = client.handshake.auth?.token;

    if (typeof token !== "string" || token.length === 0) {
      this.refuse(client);
      return;
    }

    try {
      const user = await this.tokens.verifyAccessToken(token);
      const row = await this.prisma.user.findUnique({
        where: { id: user.userId },
        select: { bannedAt: true },
      });
      if (!row || row.bannedAt) {
        this.refuse(client);
        return;
      }
      client.data.userId = user.userId;
      await client.join(`user:${user.userId}`);
    } catch {
      this.refuse(client);
    }
  }

  // One answer for every bad handshake: a reason on the socket, then the close.
  // With this socket.io version the server cannot pick the close code number,
  // so the client must read the `error` event to know why it was closed.
  private refuse(client: Socket): void {
    client.emit("error", {
      code: "UNAUTHENTICATED",
      message: DEFAULT_ERROR_MESSAGE.UNAUTHENTICATED,
    });
    client.disconnect(true);
  }
}
