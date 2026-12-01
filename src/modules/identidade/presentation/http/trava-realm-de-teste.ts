import { USUARIOS_TESTE } from '@/shared/testing/usuarios-teste';

/**
 * Trava do realm de teste (ADR-025): o `setup/realm.json` de desenvolvimento, com usuários
 * cuja senha é o próprio nome, nunca pode servir de login em produção. São duas barreiras:
 *
 *  1. no boot: com NODE_ENV=production, a API recusa subir apontando para o realm `Local`
 *     (o nome fixo do realm de desenvolvimento);
 *  2. por requisição: com NODE_ENV=production, o token de um usuário de teste (ids fixos do
 *     `realm.json`) é recusado com 403, mesmo que alguém importe esse realm com outro nome.
 */

/** Nome fixo do realm de desenvolvimento (`setup/realm.json`, campo `realm`). */
export const REALM_DE_DESENVOLVIMENTO = 'Local';

/** Token de injeção: `true` quando a API roda com NODE_ENV=production. */
export const EM_PRODUCAO = Symbol('EM_PRODUCAO');

const IDS_USUARIOS_TESTE: ReadonlySet<string> = new Set(
  Object.values(USUARIOS_TESTE).map((usuario) => usuario.id),
);

export function ehUsuarioDeTeste(userId: string): boolean {
  return IDS_USUARIOS_TESTE.has(userId);
}

/** Devolve o motivo da recusa do boot, ou `null` quando a configuração pode subir. */
export function motivoRecusaRealm(env: {
  NODE_ENV?: string;
  KEYCLOAK_REALM?: string;
}): string | null {
  if (env.NODE_ENV !== 'production') {
    return null;
  }
  if (env.KEYCLOAK_REALM?.trim() === REALM_DE_DESENVOLVIMENTO) {
    return (
      `KEYCLOAK_REALM="${REALM_DE_DESENVOLVIMENTO}" é o realm de desenvolvimento (setup/realm.json, ` +
      'com usuários de teste). Em produção use o realm próprio; ver PROTECAO_DE_DADOS_EM_PRODUCAO.md.'
    );
  }
  return null;
}
