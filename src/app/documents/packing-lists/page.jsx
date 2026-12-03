"use client";
import React, { Suspense } from "react";
import PackingListListPage from "@/modules/packing-lists/pages/PackingListListPage";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-xs font-semibold text-gray-400">
            Loading packing lists...
          </div>
        </div>
      }
    >
      <PackingListListPage />
    </Suspense>
  );
}
