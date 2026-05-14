"use client";

import dynamic from "next/dynamic";

// Hand tracking + WebGL must run client-side only.
const MagicalLotusScene = dynamic(
  () => import("./components/MagicalLotusScene"),
  { ssr: false }
);

export default function Home() {
  return <MagicalLotusScene />;
}
