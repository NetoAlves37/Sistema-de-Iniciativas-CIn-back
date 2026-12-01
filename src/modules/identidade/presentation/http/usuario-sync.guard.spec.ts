import type { ExecutionContext } from '@nestjs/common';
import { AccessDeniedException } from '@/common/exceptions/access-denied.exception';
import { USUARIOS_TESTE } from '@/shared/testing/usuarios-teste';
import type { IdentidadeFacade } from '../../application/identidade.facade';
import { UsuarioSyncGuard } from './usuario-sync.guard';

const contexto = (user: unknown): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;

describe('UsuarioSyncGuard', () => {
  it('garante o usuário do token (id, nome e perfil) e libera a requisição', async () => {
    const garantirUsuario = vi.fn().mockResolvedValue(undefined);
    const guard = new UsuarioSyncGuard({ garantirUsuario } as unknown as IdentidadeFacade, false);

    const liberado = await guard.canActivate(
      contexto({ userId: 'u1', nome: 'Ana', perfil: 'ALUNO', roles: ['USER'] }),
    );

    expect(liberado).toBe(true);
    expect(garantirUsuario).toHaveBeenCalledWith({ id: 'u1', nome: 'Ana', perfil: 'ALUNO' });
  });

  it('em rota pública (sem usuário) não faz nada e libera', async () => {
    const garantirUsuario = vi.fn();
    const guard = new UsuarioSyncGuard({ garantirUsuario } as unknown as IdentidadeFacade, false);

    expect(await guard.canActivate(contexto(undefined))).toBe(true);
    expect(garantirUsuario).not.toHaveBeenCalled();
  });

  describe('trava do realm de teste', () => {
    const ana = { userId: USUARIOS_TESTE.ana.id, nome: 'Ana Souza', perfil: 'ALUNO', roles: [] };

    it('em produção, recusa usuário de teste com 403 e não grava no banco', async () => {
      const garantirUsuario = vi.fn();
      const guard = new UsuarioSyncGuard({ garantirUsuario } as unknown as IdentidadeFacade, true);

      await expect(guard.canActivate(contexto(ana))).rejects.toBeInstanceOf(AccessDeniedException);
      expect(garantirUsuario).not.toHaveBeenCalled();
    });

    it('em produção, libera usuário real', async () => {
      const garantirUsuario = vi.fn().mockResolvedValue(undefined);
      const guard = new UsuarioSyncGuard({ garantirUsuario } as unknown as IdentidadeFacade, true);

      expect(await guard.canActivate(contexto({ ...ana, userId: 'id-real-ufpe' }))).toBe(true);
      expect(garantirUsuario).toHaveBeenCalled();
    });

    it('fora de produção, aceita os usuários de teste', async () => {
      const garantirUsuario = vi.fn().mockResolvedValue(undefined);
      const guard = new UsuarioSyncGuard({ garantirUsuario } as unknown as IdentidadeFacade, false);

      expect(await guard.canActivate(contexto(ana))).toBe(true);
    });
  });
});
