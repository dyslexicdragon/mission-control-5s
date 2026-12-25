"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  MOCK_SHOWROOM,
  MODE_QUERY_PARAM,
  type ShowroomManifest,
} from "@/contracts/loop1";
import { ShowroomGallery } from "@/components/ShowroomGallery";

function ShowroomPageInner() {
  const searchParams = useSearchParams();
  const mode = searchParams.get(MODE_QUERY_PARAM);
  const [manifest, setManifest] = useState<ShowroomManifest>(MOCK_SHOWROOM);

  useEffect(() => {
    if (mode !== "live") {
      setManifest(MOCK_SHOWROOM);
      return;
    }
    let active = true;
    fetch("/api/v5/showroom")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: ShowroomManifest | null) => {
        if (!active) return;
        if (json && Array.isArray(json.shots)) {
          setManifest(json);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [mode]);

  return <ShowroomGallery manifest={manifest} />;
}

export default function ShowroomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen w-full items-center justify-center bg-slate-950 text-xs font-semibold uppercase tracking-widest text-amber-300">
          Loading Showroom…
        </div>
      }
    >
      <ShowroomPageInner />
    </Suspense>
  );
}
