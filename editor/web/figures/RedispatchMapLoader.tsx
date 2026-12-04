"use client";
import { useOperations } from "@/lib/i18n/use-operations";


import dynamic from "next/dynamic";

function loaderShell() {
  const ops = useOperations();
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center text-sm text-neutral-500 dark:text-neutral-400"
      aria-hidden
    >{ops("copy_40c648bfbe17")}</div>
  );
}

const RedispatchMapPanelDynamic = dynamic(
  () => import("@/figures/RedispatchMapPanel").then((m) => m.RedispatchMapPanel),
  { ssr: false, loading: loaderShell },
);

export function RedispatchMapLoader({
  layout = "default",
}: {
  layout?: "default" | "fullscreen";
}) {
  return <RedispatchMapPanelDynamic layout={layout} />;
}
