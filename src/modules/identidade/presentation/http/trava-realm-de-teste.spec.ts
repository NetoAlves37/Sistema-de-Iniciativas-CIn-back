import fs from 'node:fs';
import path from 'node:path';
import { USUARIOS_TESTE } from '@/shared/testing/usuarios-teste';
import {
  ehUsuarioDeTeste,
  motivoRecusaRealm,
  REALM_DE_DESENVOLVIMENTO,
} from './trava-realm-de-teste';

const REALM_JSON = path.resolve(__dirname, '../../../../../setup/realm.json');

describe('trava do realm de teste', () => {
  it('em produção, recusa subir com o realm de desenvolvimento', () => {
    expect(motivoRecusaRealm({ NODE_ENV: 'production', KEYCLOAK_REALM: 'Local' })).toMatch(
      /realm de desenvolvimento/,
    );
  });

  it('em produção, aceita um realm próprio', () => {
    expect(motivoRecusaRealm({ NODE_ENV: 'production', KEYCLOAK_REALM: 'CIn' })).toBeNull();
  });

  it('fora de produção, aceita o realm de desenvolvimento', () => {
    expect(motivoRecusaRealm({ NODE_ENV: 'development', KEYCLOAK_REALM: 'Local' })).toBeNull();
  });

  it('o realm.json de desenvolvimento usa o nome que a trava bloqueia', () => {
    const realm = JSON.parse(fs.readFileSync(REALM_JSON, 'utf-8'));
    expect(realm.realm).toBe(REALM_DE_DESENVOLVIMENTO);
  });

  it('todo usuário do realm.json é reconhecido como usuário de teste', () => {
    const realm = JSON.parse(fs.readFileSync(REALM_JSON, 'utf-8'));
    const ids: string[] = realm.users.map((usuario: { id: string }) => usuario.id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(ehUsuarioDeTeste(id)).toBe(true);
    }
    expect(ids.sort()).toEqual(
      Object.values(USUARIOS_TESTE)
        .map((u) => u.id)
        .sort(),
    );
  });

  it('um id qualquer não é usuário de teste', () => {
    expect(ehUsuarioDeTeste('3f1c2a9e-0000-4000-8000-123456789abc')).toBe(false);
  });
});
