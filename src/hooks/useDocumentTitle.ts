import { useEffect } from 'react';

/** Titre de l'onglet : « Pikachu – Pokédex », ou « Pokédex » sans titre de page. */
export function useDocumentTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} – Pokédex` : 'Pokédex';
  }, [title]);
}
