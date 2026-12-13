import { Logo } from '@/components/brand/Logo'

/** Shown instead of the app when Supabase environment variables are missing. */
export default function SetupRequired() {
  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center px-6 py-12">
      <Logo size={28} />
      <h1 className="mt-10 text-3xl">Connect Supabase to continue</h1>
      <p className="mt-3 text-silver">
        ARACHNEX needs a Supabase project. Copy <code className="text-white">.env.example</code> to{' '}
        <code className="text-white">.env.local</code>, fill in these values, and restart the dev server:
      </p>
      <pre className="mt-5 overflow-x-auto rounded-panel border border-line bg-deep p-4 text-sm text-white">
        VITE_SUPABASE_URL=https://&lt;project&gt;.supabase.co{'\n'}VITE_SUPABASE_ANON_KEY=&lt;anon key&gt;
      </pre>
      <p className="mt-4 text-sm text-silver">Use the anon key only. Never put the service-role key in the frontend.</p>
    </div>
  )
}
