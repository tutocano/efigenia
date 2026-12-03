import Link from "next/link";
import LoginForm from "./LoginForm";
import { getVideoTutorialUrl } from "@/lib/configuracion";

export default async function LoginPage() {
  const videoUrl = await getVideoTutorialUrl();

  return (
    <main className="min-h-dvh flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <div className="text-center mb-6">
          <span className="text-3xl">🍼</span>
          <h1 className="text-xl font-semibold text-slate-800 dark:text-slate-100 mt-1">Efigenia</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Inicia sesión en tu familia</p>
        </div>

        <LoginForm />

        <p className="text-xs text-slate-400 text-center mt-3">
          <Link href="/forgot-password" className="text-indigo-600 dark:text-indigo-400 font-medium">
            ¿Olvidaste tu contraseña?
          </Link>
        </p>
        <p className="text-xs text-slate-400 text-center mt-4">
          ¿Tu familia todavía no existe en Efigenia?{" "}
          <Link href="/signup" className="text-indigo-600 dark:text-indigo-400 font-medium">
            Regístrala aquí
          </Link>
        </p>
        {videoUrl && (
          <p className="text-xs text-slate-400 text-center mt-2">
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-600 dark:text-indigo-400 font-medium"
            >
              🎬 ¿Cómo funciona Efigenia? Ver video
            </a>
          </p>
        )}
      </div>
    </main>
  );
}
