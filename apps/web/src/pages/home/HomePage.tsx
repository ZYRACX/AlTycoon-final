import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApiHealth } from "@/features/health/queries";
import { ApiError } from "@/lib/api";

export function HomePage() {
  const health = useApiHealth();

  let apiLine = "Checking the api...";
  if (health.isSuccess) {
    apiLine = "The api answers. The database is up.";
  } else if (health.isError) {
    apiLine =
      health.error instanceof ApiError && health.error.code === "UNAVAILABLE"
        ? "The api answers. The database is down."
        : "The api does not answer.";
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6">
      <Card>
        <CardHeader>
          <CardTitle>Tycoon game</CardTitle>
          <CardDescription>
            The workspace is ready. The game content is not defined yet, so this page holds one
            check of the api.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {apiLine}
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
