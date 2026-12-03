"use client";
import React, { Suspense } from "react";
import PackingListCreatePage from "@/modules/packing-lists/pages/PackingListCreatePage";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-xs font-semibold text-gray-400">
            Loading packing list generator...
          </div>
        </div>
      }
    >
      <PackingListCreatePage />
    </Suspense>
  );
}
