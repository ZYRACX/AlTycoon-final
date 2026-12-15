import { Store } from "lucide-react";
import { PageHeader, Panel } from "@/components/admin/primitives";

export function MarketplaceSection() {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Marketplace"
        description="Player trading is not part of the MVP."
      />
      <Panel>
        <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Store className="size-6" />
          </span>
          <h2 className="text-base font-semibold">No marketplace listings yet</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            The MVP economy uses mining, selling to the game and the pickaxe shop. Player-to-player
            listings need a trade service and atomic transfer rules before they can be enabled.
          </p>
        </div>
      </Panel>
    </div>
  );
}
