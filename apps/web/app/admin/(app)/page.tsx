import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };

export default function AdminHome() {
  return (
    <>
      <h1 className="h-xl">Dashboard</h1>
      <p className="lede" style={{ marginTop: "12px" }}>Content, schemes, media and enquiries arrive here in the next stages.</p>
    </>
  );
}
