import type { NextFunction, Request, RequestHandler, Response } from "express";
import { API_PREFIX, DEFAULT_ERROR_MESSAGE } from "@tycoon/shared";

// Fixed headers for every answer (SECURITY_BUGS_REPORT.md M5).
// The api sends JSON only, so the policy can be very tight.
export function securityHeaders(isProduction: boolean): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    if (isProduction) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  };
}

// Answers that hold a token or a password must not be stored (M6).
export function noStoreFor(pathPrefixes: string[]): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (pathPrefixes.some((prefix) => req.path.startsWith(prefix))) {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Pragma", "no-cache");
    }
    next();
  };
}

// A write must come from the web app. A browser sends Origin on a POST, so a
// cross-site form post is refused here even if a cookie rule changes later (L5).
export function originGuard(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      next();
      return;
    }
    const origin = req.headers.origin;
    // No Origin: curl, a test, or a server to server call. The token is still checked.
    if (!origin || allowed.has(origin)) {
      next();
      return;
    }
    res.status(403).json({ code: "NOT_ALLOWED", message: DEFAULT_ERROR_MESSAGE.NOT_ALLOWED });
  };
}

export function apiSecurity(options: {
  isProduction: boolean;
  allowedOrigins: string[];
}): RequestHandler[] {
  return [
    securityHeaders(options.isProduction),
    noStoreFor([`${API_PREFIX}/auth`, `${API_PREFIX}/admin`]),
    originGuard(options.allowedOrigins),
  ];
}
