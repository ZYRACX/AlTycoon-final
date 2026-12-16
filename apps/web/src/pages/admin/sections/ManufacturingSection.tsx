import { Factory } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/field";
import { TextAreaField } from "@/components/admin/form-controls";
import {
  ConfirmDialog,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
} from "@/components/admin/primitives";
import { adminErrorText } from "@/features/admin/errors";
import { useCanWrite } from "@/features/admin/hooks/useCanWrite";
import {
  useManufacturingConfig,
  useUpdateManufacturingConfig,
} from "@/features/admin/hooks/useManufacturing";

type RecipeForm = {
  id: string;
  inputItemId: string;
  outputItemId: string;
  inputQuantity: string;
  outputQuantity: string;
  durationSeconds: string;
  byproductItemId: string;
  byproductChancePercent: string;
  byproductQuantity: string;
  isActive: boolean;
};

const EMPTY_RECIPE: RecipeForm = {
  id: "",
  inputItemId: "",
  outputItemId: "",
  inputQuantity: "1",
  outputQuantity: "1",
  durationSeconds: "60",
  byproductItemId: "",
  byproductChancePercent: "0",
  byproductQuantity: "1",
  isActive: true,
};

const RECIPES_MAX = 50;

export function ManufacturingSection() {
  const canWrite = useCanWrite();
  const config = useManufacturingConfig();
  const update = useUpdateManufacturingConfig();
  const [recipes, setRecipes] = useState<RecipeForm[]>([]);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!config.data) return;
    setRecipes(
      config.data.recipes.map((recipe) => ({
        id: recipe.id,
        inputItemId: recipe.inputItemId,
        outputItemId: recipe.outputItemId,
        inputQuantity: String(recipe.inputQuantity),
        outputQuantity: String(recipe.outputQuantity),
        durationSeconds: String(recipe.durationSeconds),
        byproductItemId: recipe.byproductItemId ?? "",
        byproductChancePercent: String(recipe.byproductChancePercent),
        byproductQuantity: String(recipe.byproductQuantity),
        isActive: recipe.isActive,
      })),
    );
  }, [config.data]);

  function setRecipe(index: number, patch: Partial<RecipeForm>) {
    setRecipes((current) =>
      current.map((recipe, position) => (position === index ? { ...recipe, ...patch } : recipe)),
    );
  }

  function addRecipe() {
    if (recipes.length >= RECIPES_MAX) return;
    setRecipes((current) => [...current, { ...EMPTY_RECIPE }]);
  }

  function removeRecipe(index: number) {
    setRecipes((current) => current.filter((_, position) => position !== index));
  }

  function validate(): string | null {
    if (recipes.length > RECIPES_MAX) return `Use at most ${RECIPES_MAX} recipes.`;
    const ids = new Set<string>();
    for (const [index, recipe] of recipes.entries()) {
      const label = `Recipe ${index + 1}`;
      const id = recipe.id.trim();
      if (!/^[a-z0-9_]{2,32}$/.test(id)) {
        return `${label}: recipe id must use small letters, digits and _ only (2 to 32 characters).`;
      }
      if (ids.has(id)) return `${label}: recipe id "${id}" is used more than once.`;
      ids.add(id);
      if (!/^[a-z0-9_]{2,64}$/.test(recipe.inputItemId.trim())) {
        return `${label}: input item must be an item id.`;
      }
      if (!/^[a-z0-9_]{2,64}$/.test(recipe.outputItemId.trim())) {
        return `${label}: output item must be an item id.`;
      }
      if (recipe.byproductItemId.trim() && !/^[a-z0-9_]{2,64}$/.test(recipe.byproductItemId.trim())) {
        return `${label}: byproduct item must be an item id, or empty for no byproduct.`;
      }
      const wholeFields: [keyof RecipeForm, string, number, number][] = [
        ["durationSeconds", "Processing time", 1, 86_400],
        ["inputQuantity", "Input per batch", 1, 1_000],
        ["outputQuantity", "Output per batch", 1, 1_000],
        ["byproductChancePercent", "Byproduct chance", 0, 100],
        ["byproductQuantity", "Byproduct quantity", 1, 1_000],
      ];
      for (const [key, fieldLabel, min, max] of wholeFields) {
        const raw = String(recipe[key]).trim();
        const value = Number(raw);
        if (raw === "" || !Number.isInteger(value) || value < min || value > max) {
          return `${label}: ${fieldLabel} must be a whole number from ${min} to ${max}.`;
        }
      }
    }
    return null;
  }

  function review() {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setConfirm(true);
  }

  async function save() {
    try {
      await update.mutateAsync({
        recipes: recipes.map((recipe) => ({
          id: recipe.id.trim(),
          inputItemId: recipe.inputItemId.trim(),
          outputItemId: recipe.outputItemId.trim(),
          inputQuantity: Number(recipe.inputQuantity),
          outputQuantity: Number(recipe.outputQuantity),
          durationSeconds: Number(recipe.durationSeconds),
          byproductItemId: recipe.byproductItemId.trim() || null,
          byproductChancePercent: Number(recipe.byproductChancePercent),
          byproductQuantity: Number(recipe.byproductQuantity),
          isActive: recipe.isActive,
        })),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success("Manufacturing recipes saved.");
      setConfirm(false);
      setReason("");
    } catch (caught) {
      setConfirm(false);
      toast.error(adminErrorText(caught));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Manufacturing"
        description="Manage recipes that turn ore into pure metal after a set time. Players use /manufacture <recipe> [quantity]."
      />

      <Panel title="Manufacturing recipes">
        {config.isLoading ? <LoadingBlock rows={5} /> : null}
        {config.isError ? (
          <ErrorBlock message={adminErrorText(config.error)} onRetry={() => config.refetch()} />
        ) : null}
        {config.data ? (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
              Each recipe turns an input item into an output item after a set time. The quantity in
              the Discord command is the number of batches. Running jobs keep the recipe they
              started with.
            </p>

            {recipes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No recipes yet. Add one to enable manufacturing.
              </p>
            ) : null}

            {recipes.map((recipe, index) => (
              <div key={index} className="flex flex-col gap-3 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Recipe {index + 1}</p>
                  {canWrite ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => removeRecipe(index)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <Field
                    id={`manufacturing-recipe-id-${index}`}
                    label="Recipe id"
                    type="text"
                    disabled={!canWrite}
                    value={recipe.id}
                    onChange={(event) => setRecipe(index, { id: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-input-${index}`}
                    label="Input item id"
                    type="text"
                    disabled={!canWrite}
                    value={recipe.inputItemId}
                    onChange={(event) => setRecipe(index, { inputItemId: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-output-${index}`}
                    label="Output item id"
                    type="text"
                    disabled={!canWrite}
                    value={recipe.outputItemId}
                    onChange={(event) => setRecipe(index, { outputItemId: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-input-qty-${index}`}
                    label="Input per batch"
                    type="number"
                    min={1}
                    step={1}
                    disabled={!canWrite}
                    value={recipe.inputQuantity}
                    onChange={(event) => setRecipe(index, { inputQuantity: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-output-qty-${index}`}
                    label="Output per batch"
                    type="number"
                    min={1}
                    step={1}
                    disabled={!canWrite}
                    value={recipe.outputQuantity}
                    onChange={(event) => setRecipe(index, { outputQuantity: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-duration-${index}`}
                    label="Time per batch (seconds)"
                    type="number"
                    min={1}
                    max={86400}
                    step={1}
                    disabled={!canWrite}
                    value={recipe.durationSeconds}
                    onChange={(event) => setRecipe(index, { durationSeconds: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-byproduct-item-${index}`}
                    label="Byproduct item id (empty = none)"
                    type="text"
                    disabled={!canWrite}
                    value={recipe.byproductItemId}
                    onChange={(event) => setRecipe(index, { byproductItemId: event.target.value })}
                  />
                  <Field
                    id={`manufacturing-byproduct-chance-${index}`}
                    label="Byproduct chance (0–100%)"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    disabled={!canWrite}
                    value={recipe.byproductChancePercent}
                    onChange={(event) =>
                      setRecipe(index, { byproductChancePercent: event.target.value })
                    }
                  />
                  <Field
                    id={`manufacturing-byproduct-qty-${index}`}
                    label="Byproduct quantity per batch"
                    type="number"
                    min={1}
                    step={1}
                    disabled={!canWrite}
                    value={recipe.byproductQuantity}
                    onChange={(event) => setRecipe(index, { byproductQuantity: event.target.value })}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    disabled={!canWrite}
                    checked={recipe.isActive}
                    onChange={(event) => setRecipe(index, { isActive: event.target.checked })}
                  />
                  Recipe is active
                </label>
              </div>
            ))}

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Factory className="size-4" />
              Set a byproduct chance to 0, or leave the item empty, to disable the byproduct.
            </div>

            {canWrite ? (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={recipes.length >= RECIPES_MAX}
                  onClick={addRecipe}
                >
                  Add recipe
                </Button>
              </div>
            ) : null}

            <TextAreaField
              id="manufacturing-reason"
              label="Reason (recorded in the audit log)"
              disabled={!canWrite}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            {canWrite ? (
              <div>
                <Button type="button" size="sm" onClick={review}>
                  Save manufacturing recipes
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Your role can view the recipes but not change them.
              </p>
            )}
          </div>
        ) : null}
      </Panel>

      <ConfirmDialog
        open={confirm}
        title="Confirm manufacturing recipes"
        message={`Save ${recipes.length} manufacturing recipe${recipes.length === 1 ? "" : "s"}? This is audited.`}
        confirmLabel="Save recipes"
        pending={update.isPending}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          void save();
        }}
      />
    </div>
  );
}
