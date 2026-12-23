"use client";

import { confirmerAvantEnvoi } from "@/components/ui/confirmation";

/**
 * Formulaire qui demande confirmation avant d'agir.
 *
 * Rien ne disparaît sur un clic distrait. Le message dit ce qui va être
 * supprimé et ce qu'il devient — « part à la corbeille » n'engage pas la
 * même décision que « définitivement ».
 *
 * La question est posée dans la page (`confirmation.tsx`), et non par
 * `window.confirm()`, que certains navigateurs intégrés bloquent : le bouton
 * n'y faisait alors plus rien, sans un mot.
 */
export function FormulaireConfirme({
  action,
  message,
  className,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  message: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(e) => confirmerAvantEnvoi(e, message)}
    >
      {children}
    </form>
  );
}
