import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { RegisterForm } from "@/features/auth/components/RegisterForm";

// Sign in or make an account. The page composes; the forms live in features/auth.
export function AuthPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const isLogin = mode === "login";

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-6">
      <Card>
        <CardHeader>
          <CardTitle>{isLogin ? "Sign in" : "Make an account"}</CardTitle>
          <CardDescription>
            {isLogin
              ? "Use your username and your password."
              : "Pick a username and a password. Nothing else is needed."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {isLogin ? <LoginForm /> : <RegisterForm />}
          <Button
            type="button"
            variant="link"
            className="self-start px-0"
            onClick={() => setMode(isLogin ? "register" : "login")}
          >
            {isLogin ? "I do not have an account yet" : "I already have an account"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
