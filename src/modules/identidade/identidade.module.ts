import { Module, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import type { Clock } from '@/shared/domain/clock';
import { CLOCK } from '@/shared/shared.tokens';
import { IdentidadeFacade } from './application/identidade.facade';
import { PrismaUsuarioRepository } from './infrastructure/persistence/prisma-usuario.repository';
import { MeController } from './presentation/http/me.controller';
import { EM_PRODUCAO, motivoRecusaRealm } from './presentation/http/trava-realm-de-teste';
import { UsuarioSyncGuard } from './presentation/http/usuario-sync.guard';

@Module({
  controllers: [MeController],
  providers: [
    PrismaUsuarioRepository,
    {
      provide: IdentidadeFacade,
      useFactory: (usuarios: PrismaUsuarioRepository, clock: Clock) =>
        new IdentidadeFacade(usuarios, clock),
      inject: [PrismaUsuarioRepository, CLOCK],
    },
    {
      provide: EM_PRODUCAO,
      useFactory: (config: ConfigService) => config.get<string>('NODE_ENV') === 'production',
      inject: [ConfigService],
    },
    // Deve ser registrado depois do AuthModule (ordem de import no AppModule).
    { provide: APP_GUARD, useClass: UsuarioSyncGuard },
  ],
  exports: [IdentidadeFacade],
})
export class IdentidadeModule implements OnModuleInit {
  constructor(private readonly config: ConfigService) {}

  /** Trava do realm de teste: em produção, a API não sobe apontando para o realm `Local`. */
  onModuleInit(): void {
    const motivo = motivoRecusaRealm({
      NODE_ENV: this.config.get<string>('NODE_ENV'),
      KEYCLOAK_REALM: this.config.get<string>('KEYCLOAK_REALM'),
    });
    if (motivo) {
      throw new Error(`Trava do realm de teste: ${motivo}`);
    }
  }
}
