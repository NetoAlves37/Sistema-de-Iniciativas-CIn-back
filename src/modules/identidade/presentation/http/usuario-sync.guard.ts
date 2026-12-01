import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AccessDeniedException } from '@/common/exceptions/access-denied.exception';
import { IdentidadeFacade } from '../../application/identidade.facade';
import { EM_PRODUCAO, ehUsuarioDeTeste } from './trava-realm-de-teste';

/**
 * Roda depois do `AuthGuard`: toda requisição autenticada garante que o usuário do
 * token exista localmente (id, nome, perfil). Assim qualquer módulo pode exibir
 * nomes de autores e comentaristas sem depender de o usuário ter chamado `GET /me`.
 *
 * Em produção, recusa os usuários de teste do realm de desenvolvimento (trava do realm de
 * teste, ver `trava-realm-de-teste.ts`), antes de gravá-los no banco.
 */
@Injectable()
export class UsuarioSyncGuard implements CanActivate {
  constructor(
    private readonly identidade: IdentidadeFacade,
    @Inject(EM_PRODUCAO) private readonly emProducao: boolean,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<Request>().user;
    if (user) {
      if (this.emProducao && ehUsuarioDeTeste(user.userId)) {
        throw new AccessDeniedException(
          'Usuário de teste do realm de desenvolvimento não é aceito em produção.',
        );
      }
      await this.identidade.garantirUsuario({
        id: user.userId,
        nome: user.nome,
        perfil: user.perfil,
      });
    }
    return true;
  }
}
