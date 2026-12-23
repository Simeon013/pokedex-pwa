/**
 * Équipes enregistrées (IndexedDB) : plusieurs équipes nommées, une active.
 * L'équipe active est créée à la volée au premier ajout.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { MOVES_PER_MEMBER, TEAM_SIZE, type Team, type TeamMember } from '@/domain/team';
import { persistentStorage } from './storage';

export interface TeamsState {
  teams: Team[];
  activeId: string | null;
  /** Crée une équipe (nom par défaut « Équipe N ») et la rend active. */
  create: (name: string, members?: TeamMember[]) => string;
  select: (id: string) => void;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  /** Ajoute à l'équipe active (créée si besoin). Faux si elle est complète. */
  addMember: (pokemonId: number, defaultName: string) => boolean;
  removeMember: (teamId: string, index: number) => void;
  moveMember: (teamId: string, index: number, delta: -1 | 1) => void;
  setMove: (teamId: string, index: number, slot: number, move: string | null) => void;
  /** Talent ou objet d'un membre (null : retiré). */
  setExtra: (teamId: string, index: number, field: 'ability' | 'item', slug: string | null) => void;
  clear: () => void;
}

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 12);

function updateTeam(teams: Team[], id: string, fn: (t: Team) => Team): Team[] {
  return teams.map((t) => (t.id === id ? fn(t) : t));
}

export const useTeams = create<TeamsState>()(
  persist(
    (set, get) => ({
      teams: [],
      activeId: null,
      create: (name, members = []) => {
        const id = newId();
        set((s) => ({ teams: [...s.teams, { id, name: name.trim() || '—', members: members.slice(0, TEAM_SIZE) }], activeId: id }));
        return id;
      },
      select: (id) => set({ activeId: id }),
      rename: (id, name) => set((s) => ({ teams: updateTeam(s.teams, id, (t) => ({ ...t, name: name.trim() || t.name })) })),
      remove: (id) =>
        set((s) => {
          const teams = s.teams.filter((t) => t.id !== id);
          return { teams, activeId: s.activeId === id ? (teams[teams.length - 1]?.id ?? null) : s.activeId };
        }),
      addMember: (pokemonId, defaultName) => {
        let active = get().teams.find((t) => t.id === get().activeId);
        if (!active) {
          get().create(defaultName);
          active = get().teams.find((t) => t.id === get().activeId)!;
        }
        if (active.members.length >= TEAM_SIZE) return false;
        set((s) => ({ teams: updateTeam(s.teams, active.id, (t) => ({ ...t, members: [...t.members, { id: pokemonId, moves: [] }] })) }));
        return true;
      },
      removeMember: (teamId, index) =>
        set((s) => ({ teams: updateTeam(s.teams, teamId, (t) => ({ ...t, members: t.members.filter((_, i) => i !== index) })) })),
      moveMember: (teamId, index, delta) =>
        set((s) => ({
          teams: updateTeam(s.teams, teamId, (t) => {
            const to = index + delta;
            if (to < 0 || to >= t.members.length) return t;
            const members = [...t.members];
            [members[index], members[to]] = [members[to]!, members[index]!];
            return { ...t, members };
          }),
        })),
      setMove: (teamId, index, slot, move) =>
        set((s) => ({
          teams: updateTeam(s.teams, teamId, (t) => ({
            ...t,
            members: t.members.map((m, i) => {
              if (i !== index || slot < 0 || slot >= MOVES_PER_MEMBER) return m;
              const moves = [...m.moves];
              moves[slot] = move ?? '';
              // Pas de doublon ni de trou : on compacte.
              return { ...m, moves: moves.filter((x, j) => x && moves.indexOf(x) === j) };
            }),
          })),
        })),
      setExtra: (teamId, index, field, slug) =>
        set((s) => ({
          teams: updateTeam(s.teams, teamId, (t) => ({
            ...t,
            members: t.members.map((m, i) => {
              if (i !== index) return m;
              const next = { ...m };
              if (slug) next[field] = slug;
              else delete next[field];
              return next;
            }),
          })),
        })),
      clear: () => set({ teams: [], activeId: null }),
    }),
    { name: 'teams', storage: persistentStorage, version: 1 },
  ),
);

/** Équipe active (ou null si aucune). */
export function useActiveTeam(): Team | null {
  return useTeams((s) => s.teams.find((t) => t.id === s.activeId) ?? null);
}
