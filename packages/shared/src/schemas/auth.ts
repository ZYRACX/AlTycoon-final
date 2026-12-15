import { z } from "zod";
import {
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  USERNAME_MAX,
  USERNAME_MIN,
} from "../constants";

// The login name. Case does not matter: it is stored and compared in small letters.
export const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME_MIN)
  .max(USERNAME_MAX)
  .regex(/^[a-z0-9_]+$/, "Use small letters, digits and _ only.");

export const PasswordSchema = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);

// A login does not check the length: a wrong password must answer 401, not 400.
export const LoginPasswordSchema = z.string().min(1).max(PASSWORD_MAX);

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN)
  .max(DISPLAY_NAME_MAX)
  .regex(/^[\p{L}\p{N} _-]+$/u, "Use letters, digits, space, _ or - only.");

// A short list of the passwords that a guesser tries first.
// It is not a full list. It stops the worst choices. See SECURITY_BUGS_REPORT.md M7.
const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password12",
  "password123",
  "passw0rd",
  "12345678",
  "123456789",
  "1234567890",
  "qwertyui",
  "qwerty123",
  "qwertyuiop",
  "abc12345",
  "iloveyou",
  "letmein1",
  "welcome1",
  "welcome123",
  "admin123",
  "administrator",
  "football",
  "baseball",
  "sunshine",
  "princess",
  "dragon123",
  "monkey123",
  "trustno1",
  "starwars",
  "whatever",
  "superman",
  "batman123",
  "master123",
  "michael1",
  "jennifer",
  "computer",
  "internet",
  "security",
  "changeme",
  "changeme1",
  "temppass",
  "testtest",
  "aaaaaaaa",
  "11111111",
  "00000000",
]);

function repeatedCharacter(value: string): boolean {
  return value.length > 0 && new Set(value).size === 1;
}

export const RegisterSchema = z
  .object({
    username: UsernameSchema,
    password: PasswordSchema,
  })
  .superRefine((value, ctx) => {
    const password = value.password.toLowerCase();
    if (password === value.username) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "The password must be different from the username.",
      });
      return;
    }
    if (COMMON_PASSWORDS.has(password)) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "That password is too common. Pick another one.",
      });
      return;
    }
    if (repeatedCharacter(password)) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "The password must not be one character again and again.",
      });
    }
  });

export const LoginSchema = z.object({
  username: UsernameSchema,
  password: LoginPasswordSchema,
});

export const GuestSessionSchema = z.object({
  displayName: DisplayNameSchema,
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type GuestSessionInput = z.infer<typeof GuestSessionSchema>;
