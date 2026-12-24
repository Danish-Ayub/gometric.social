import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <h1>Nothing in the sky.</h1>
      <p>
        That address isn&rsquo;t a number of followers. Try <Link href="/1000">gometric.social/1000</Link>, or{" "}
        <Link href="/">start with your own count</Link>.
      </p>
    </main>
  );
}
