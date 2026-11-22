import Link from "next/link";

/** DailyQuiz name with the fundabuoy wordmark (funda #A5AFBF, buoy #2565B7). */
export function Brand({ href = "/", flush = false }: { href?: string; flush?: boolean }) {
  return (
    <Link href={href} className="brand" style={flush ? { marginBottom: 0 } : undefined}>
      <strong>DailyQuiz</strong>
      <span>
        by{" "}
        <span className="wm">
          <span className="wm-funda">funda</span>
          <span className="wm-buoy">buoy</span>
        </span>
      </span>
    </Link>
  );
}
