import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useEscapeKey } from "@/hooks/useEscapeKey";

export default function Drawer({
  isOpen,
  onClose,
  title,
  children,
  widthClass = "w-full sm:w-[500px] md:w-[700px]",
  hideHeader = false,
}) {
  const [show, setShow] = useState(false);
  const [render, setRender] = useState(false);

  useEscapeKey(onClose, isOpen);

  useEffect(() => {
    if (isOpen) {
      setRender(true);
      const frameTimer = setTimeout(() => setShow(true), 10);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        clearTimeout(frameTimer);
        document.body.style.overflow = prevOverflow;
      };
    }

    setShow(false);
    const timer = setTimeout(() => {
      setRender(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen]);

  if (!render) return null;

  return (
    <div className="fixed inset-0 z-[100] overflow-hidden">
      {/* Backdrop */}
      <div
        className={`absolute inset-0 bg-gray-900/40 backdrop-blur-sm transition-opacity duration-300 ${
          show ? "opacity-100" : "opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div className="absolute inset-y-0 right-0 flex max-w-full">
        <div
          className={`h-full max-w-[100vw] bg-white shadow-2xl transition-transform duration-300 ease-in-out transform flex flex-col ${widthClass} ${
            show ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Header */}
          {!hideHeader && (
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
              <h2 className="text-lg font-bold text-gray-900 tracking-tight">{title}</h2>
              <button
                onClick={onClose}
                className="p-2 -mr-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          )}

          {/* Content */}
          <div className="flex-1 flex flex-col min-h-0 bg-white relative">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
