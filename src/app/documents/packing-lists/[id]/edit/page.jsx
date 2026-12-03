"use client";
import React, { Suspense, use } from "react";
import PackingListEditPage from "@/modules/packing-lists/pages/PackingListEditPage";

export default function Page({ params }) {
  const unwrappedParams = use(params);
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-xs font-semibold text-gray-400">
            Loading packing list editor...
          </div>
        </div>
      }
    >
      <PackingListEditPage id={unwrappedParams.id} />
    </Suspense>
  );
}
