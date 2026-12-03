import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/familia";
import CambiarPasswordForm from "./CambiarPasswordForm";

export default async function CambiarPasswordPage() {
  const { miembro } = await getSessionContext();
  if (!miembro.debe_cambiar_password) redirect("/dashboard");

  return (
    <main className="min-h-dvh flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
        <div className="text-center mb-6">
          <span className="text-3xl">🔒</span>
          <h1 className="text-xl font-semibold text-slate-800 dark:text-slate-100 mt-1">Elige tu contraseña</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Por seguridad, antes de entrar debes cambiar la contraseña temporal por una que solo tú conozcas.
          </p>
        </div>
        <CambiarPasswordForm />
      </div>
    </main>
  );
}
