"use client";
import React, { Suspense, use } from "react";
import PackingListViewPage from "@/modules/packing-lists/pages/PackingListViewPage";

export default function Page({ params }) {
  const unwrappedParams = use(params);
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-xs font-semibold text-gray-400">
            Loading packing list document...
          </div>
        </div>
      }
    >
      <PackingListViewPage id={unwrappedParams.id} />
    </Suspense>
  );
}
