import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { LoginSchema, PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN, type LoginInput } from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { ApiError } from "@/lib/api";
import { useLogin } from "../queries";

export function LoginForm() {
  const signIn = useLogin();
  const form = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: { username: "", password: "" },
  });

  const message =
    signIn.error instanceof ApiError
      ? signIn.error.message
      : signIn.error
        ? "Something went wrong. Try again."
        : null;

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={form.handleSubmit(async (values) => {
        try {
          await signIn.mutateAsync(values);
        } catch {
          // The error line below shows the reason.
        }
      })}
    >
      <Field
        id="login-username"
        label="Username"
        autoComplete="username"
        placeholder="your-name"
        error={form.formState.errors.username?.message}
        {...form.register("username")}
      />
      <Field
        id="login-password"
        label="Password"
        type="password"
        autoComplete="current-password"
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <p className="text-sm text-muted-foreground">
        {USERNAME_MIN} to {USERNAME_MAX} characters for the username. At least {PASSWORD_MIN} for the
        password.
      </p>
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
      <Button type="submit" disabled={signIn.isPending}>
        {signIn.isPending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
