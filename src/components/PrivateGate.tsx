/** V1 is public again (1.0.0-officialA1). Gate kept as no-op for easy re-lock later. */
export function PrivateGate({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
