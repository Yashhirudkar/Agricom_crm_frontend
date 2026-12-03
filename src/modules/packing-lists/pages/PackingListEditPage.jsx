"use client";
import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, ArrowLeft, AlertCircle } from "lucide-react";
import { packingListsApi } from "../services/packingListsApi";
import PackingListForm from "../components/PackingListForm";
import { useEscapeKey } from "@/hooks/useEscapeKey";

export default function PackingListEditPage({ id }) {
  const router = useRouter();
  const handleBackToList = useCallback(() => {
    router.push("/documents/packing-lists");
  }, [router]);

  useEscapeKey(handleBackToList);

  const [loading, setLoading] = useState(true);
  const [packingList, setPackingList] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    if (id) {
      packingListsApi
        .getPackingList(id)
        .then((res) => {
          if (!isMounted) return;
          if (res?.data) {
            setPackingList(res.data);
          }
        })
        .catch((err) => {
          if (!isMounted) return;
          console.error(err);
          setError("Failed to load packing list");
          toast.error("Failed to load packing list #" + id);
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
        <span className="text-sm font-medium text-gray-600">
          Loading packing list details...
        </span>
      </div>
    );
  }

  if (error || !packingList) {
    return (
      <div className="p-6 max-w-xl mx-auto mt-12 bg-white rounded-2xl border border-red-200 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">
          Packing List Not Found
        </h2>
        <p className="text-xs text-gray-600">
          Could not find packing list #{id}.
        </p>
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Packing Lists</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 lg:p-6 max-w-[1600px] mx-auto">
      <div className="mb-3">
        <button
          type="button"
          onClick={handleBackToList}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-blue-600 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Packing Lists</span>
        </button>
      </div>

      <PackingListForm initialData={packingList} isEdit={true} />
    </div>
  );
}
