import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  RegisterSchema,
  type RegisterInput,
  USERNAME_MAX,
  USERNAME_MIN,
} from "@tycoon/shared";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { ApiError } from "@/lib/api";
import { useRegister } from "../queries";

export function RegisterForm() {
  const signUp = useRegister();
  const form = useForm<RegisterInput>({
    resolver: zodResolver(RegisterSchema),
    defaultValues: { username: "", password: "" },
  });

  const message =
    signUp.error instanceof ApiError
      ? signUp.error.message
      : signUp.error
        ? "Something went wrong. Try again."
        : null;

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={form.handleSubmit(async (values) => {
        try {
          await signUp.mutateAsync(values);
        } catch {
          // The error line below shows the reason.
        }
      })}
    >
      <Field
        id="register-username"
        label="Username"
        autoComplete="username"
        placeholder="your-name"
        error={form.formState.errors.username?.message}
        {...form.register("username")}
      />
      <Field
        id="register-password"
        label="Password"
        type="password"
        autoComplete="new-password"
        error={form.formState.errors.password?.message}
        {...form.register("password")}
      />
      <p className="text-sm text-muted-foreground">
        {USERNAME_MIN} to {USERNAME_MAX} characters for the username: small letters, digits and _.
        The password has {PASSWORD_MIN} to {PASSWORD_MAX} characters.
      </p>
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
      <Button type="submit" disabled={signUp.isPending}>
        {signUp.isPending ? "Making the account..." : "Make the account"}
      </Button>
    </form>
  );
}
