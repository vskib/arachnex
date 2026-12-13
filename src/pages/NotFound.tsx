import { Link } from 'react-router'

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="text-3xl">Page not found</h1>
      <p className="mt-3 text-silver">That address isn’t part of ARACHNEX.</p>
      <Link to="/" className="mt-6 inline-flex min-h-11 items-center text-cyan hover:underline">
        Back to the tracker
      </Link>
    </div>
  )
}
