import { io, type Socket } from "socket.io-client";
import {
  SOCKET_NAMESPACE,
  SOCKET_PATH,
  SOCKET_RECONNECT_DELAY_MS,
  SOCKET_RECONNECT_TRIES,
} from "@tycoon/shared";

const BASE_URL =
  import.meta.env.VITE_API_URL ??
  (typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3000");

// One socket per tab. State comes from the socket; commands never do.
// See docs/client-server.md §7 and docs/api.md §7.
export function createSocket(token: string): Socket {
  return io(`${BASE_URL}${SOCKET_NAMESPACE}`, {
    path: SOCKET_PATH,
    auth: { token },
    transports: ["websocket"],
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: SOCKET_RECONNECT_TRIES,
    reconnectionDelay: SOCKET_RECONNECT_DELAY_MS,
    reconnectionDelayMax: 10_000,
  });
}
