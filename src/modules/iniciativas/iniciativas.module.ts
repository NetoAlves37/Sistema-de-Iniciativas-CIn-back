import { forwardRef, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Clock } from '@/shared/domain/clock';
import type { TransacaoPort } from '@/shared/domain/transacao.port';
import { TransacaoAdapter } from '@/shared/infrastructure/transacao.adapter';
import { CLOCK } from '@/shared/shared.tokens';
import { DivulgacaoModule } from '../divulgacao/divulgacao.module';
import { IdentidadeModule } from '../identidade/identidade.module';
import { RefinamentoModule } from '../refinamento/refinamento.module';
import { VotacaoModule } from '../votacao/votacao.module';
import { IniciativasFacade } from './application/iniciativas.facade';
import type { EventosPort } from './application/ports/eventos.port';
import type { GoogleAgendaPort } from './application/ports/google-agenda.port';
import type { IniciativaLeituraPort } from './application/ports/iniciativa-leitura.port';
import type { SugestoesPort } from './application/ports/sugestoes.port';
import type { UsuariosPort } from './application/ports/usuarios.port';
import type { VotosPort } from './application/ports/votos.port';
import { ConsultasIniciativas } from './application/queries/consultas-iniciativas';
import { AlterarDatasIniciativa } from './application/use-cases/alterar-datas-iniciativa';
import { AlterarIniciativa } from './application/use-cases/alterar-iniciativa';
import { AplicarPrazosVencidos } from './application/use-cases/aplicar-prazos-vencidos';
import { CarregarComPrazos } from './application/use-cases/carregar-com-prazos';
import { DecidirIniciativa } from './application/use-cases/decidir-iniciativa';
import { EditarIniciativa } from './application/use-cases/editar-iniciativa';
import { RessubmeterIniciativa } from './application/use-cases/ressubmeter-iniciativa';
import { SubmeterIniciativa } from './application/use-cases/submeter-iniciativa';
import {
  AlterarTipo,
  CadastrarTipo,
  ExcluirTipo,
  ListarTipos,
} from './application/use-cases/tipos-iniciativa';
import type { IniciativaRepository } from './domain/ports/iniciativa.repository';
import type { PrazosConfig } from './domain/ports/prazos-config';
import type { TipoRepository } from './domain/ports/tipo.repository';
import { EventosAdapter } from './infrastructure/adapters/eventos.adapter';
import { GoogleAgendaAdapter } from './infrastructure/adapters/google-agenda.adapter';
import { SugestoesAdapter } from './infrastructure/adapters/sugestoes.adapter';
import { UsuariosAdapter } from './infrastructure/adapters/usuarios.adapter';
import { VotosAdapter } from './infrastructure/adapters/votos.adapter';
import { prazosDaConfiguracao } from './infrastructure/config/prazos.provider';
import { IniciativaListagemQuery } from './infrastructure/persistence/iniciativa-listagem.query';
import { PrismaIniciativaRepository } from './infrastructure/persistence/prisma-iniciativa.repository';
import { PrismaTipoRepository } from './infrastructure/persistence/prisma-tipo.repository';
import { ExecucaoUnica } from './infrastructure/scheduler/execucao-unica';
import { TransicoesJob } from './infrastructure/scheduler/transicoes.job';
import {
  EVENTOS_PORT,
  GOOGLE_AGENDA_PORT,
  INICIATIVA_LEITURA,
  INICIATIVA_REPOSITORY,
  PRAZOS_CONFIG,
  SUGESTOES_PORT,
  TIPO_REPOSITORY,
  TRANSACAO_PORT,
  USUARIOS_PORT,
  VOTOS_PORT,
} from './iniciativas.tokens';
import { IniciativasController } from './presentation/http/iniciativas.controller';
import { TiposIniciativaController } from './presentation/http/tipos-iniciativa.controller';

@Module({
  imports: [
    IdentidadeModule,
    forwardRef(() => RefinamentoModule),
    forwardRef(() => VotacaoModule),
    forwardRef(() => DivulgacaoModule),
  ],
  controllers: [IniciativasController, TiposIniciativaController],
  providers: [
    { provide: INICIATIVA_REPOSITORY, useClass: PrismaIniciativaRepository },
    { provide: INICIATIVA_LEITURA, useClass: IniciativaListagemQuery },
    { provide: TIPO_REPOSITORY, useClass: PrismaTipoRepository },
    { provide: USUARIOS_PORT, useClass: UsuariosAdapter },
    { provide: SUGESTOES_PORT, useClass: SugestoesAdapter },
    { provide: VOTOS_PORT, useClass: VotosAdapter },
    { provide: GOOGLE_AGENDA_PORT, useClass: GoogleAgendaAdapter },
    { provide: TRANSACAO_PORT, useClass: TransacaoAdapter },
    { provide: EVENTOS_PORT, useClass: EventosAdapter },
    { provide: PRAZOS_CONFIG, useFactory: prazosDaConfiguracao, inject: [ConfigService] },
    {
      provide: CarregarComPrazos,
      useFactory: (
        repositorio: IniciativaRepository,
        transacao: TransacaoPort,
        eventos: EventosPort,
        clock: Clock,
        prazos: PrazosConfig,
      ) => new CarregarComPrazos(repositorio, transacao, eventos, clock, prazos),
      inject: [INICIATIVA_REPOSITORY, TRANSACAO_PORT, EVENTOS_PORT, CLOCK, PRAZOS_CONFIG],
    },
    {
      provide: SubmeterIniciativa,
      useFactory: (
        repositorio: IniciativaRepository,
        transacao: TransacaoPort,
        eventos: EventosPort,
        clock: Clock,
        prazos: PrazosConfig,
        tipos: TipoRepository,
      ) => new SubmeterIniciativa(repositorio, transacao, eventos, clock, prazos, tipos),
      inject: [
        INICIATIVA_REPOSITORY,
        TRANSACAO_PORT,
        EVENTOS_PORT,
        CLOCK,
        PRAZOS_CONFIG,
        TIPO_REPOSITORY,
      ],
    },
    {
      provide: AlterarIniciativa,
      useFactory: (
        repositorio: IniciativaRepository,
        transacao: TransacaoPort,
        eventos: EventosPort,
        carregar: CarregarComPrazos,
      ) => new AlterarIniciativa(repositorio, transacao, eventos, carregar),
      inject: [INICIATIVA_REPOSITORY, TRANSACAO_PORT, EVENTOS_PORT, CarregarComPrazos],
    },
    {
      provide: EditarIniciativa,
      useFactory: (alterar: AlterarIniciativa, clock: Clock, tipos: TipoRepository) =>
        new EditarIniciativa(alterar, clock, tipos),
      inject: [AlterarIniciativa, CLOCK, TIPO_REPOSITORY],
    },
    {
      provide: RessubmeterIniciativa,
      useFactory: (
        alterar: AlterarIniciativa,
        clock: Clock,
        prazos: PrazosConfig,
        tipos: TipoRepository,
      ) => new RessubmeterIniciativa(alterar, clock, prazos, tipos),
      inject: [AlterarIniciativa, CLOCK, PRAZOS_CONFIG, TIPO_REPOSITORY],
    },
    {
      provide: DecidirIniciativa,
      useFactory: (alterar: AlterarIniciativa, clock: Clock) =>
        new DecidirIniciativa(alterar, clock),
      inject: [AlterarIniciativa, CLOCK],
    },
    {
      provide: ListarTipos,
      useFactory: (tipos: TipoRepository) => new ListarTipos(tipos),
      inject: [TIPO_REPOSITORY],
    },
    {
      provide: CadastrarTipo,
      useFactory: (tipos: TipoRepository, transacao: TransacaoPort, clock: Clock) =>
        new CadastrarTipo(tipos, transacao, clock),
      inject: [TIPO_REPOSITORY, TRANSACAO_PORT, CLOCK],
    },
    {
      provide: AlterarTipo,
      useFactory: (tipos: TipoRepository, transacao: TransacaoPort, clock: Clock) =>
        new AlterarTipo(tipos, transacao, clock),
      inject: [TIPO_REPOSITORY, TRANSACAO_PORT, CLOCK],
    },
    {
      provide: ExcluirTipo,
      useFactory: (tipos: TipoRepository, transacao: TransacaoPort, clock: Clock) =>
        new ExcluirTipo(tipos, transacao, clock),
      inject: [TIPO_REPOSITORY, TRANSACAO_PORT, CLOCK],
    },
    {
      provide: AlterarDatasIniciativa,
      useFactory: (alterar: AlterarIniciativa, clock: Clock) =>
        new AlterarDatasIniciativa(alterar, clock),
      inject: [AlterarIniciativa, CLOCK],
    },
    {
      provide: ConsultasIniciativas,
      useFactory: (
        leitura: IniciativaLeituraPort,
        usuarios: UsuariosPort,
        sugestoes: SugestoesPort,
        votos: VotosPort,
        googleAgenda: GoogleAgendaPort,
        carregar: CarregarComPrazos,
        clock: Clock,
      ) =>
        new ConsultasIniciativas({
          leitura,
          usuarios,
          sugestoes,
          votos,
          googleAgenda,
          carregar,
          clock,
        }),
      inject: [
        INICIATIVA_LEITURA,
        USUARIOS_PORT,
        SUGESTOES_PORT,
        VOTOS_PORT,
        GOOGLE_AGENDA_PORT,
        CarregarComPrazos,
        CLOCK,
      ],
    },
    {
      provide: AplicarPrazosVencidos,
      useFactory: (repositorio: IniciativaRepository, carregar: CarregarComPrazos, clock: Clock) =>
        new AplicarPrazosVencidos(repositorio, carregar, clock),
      inject: [INICIATIVA_REPOSITORY, CarregarComPrazos, CLOCK],
    },
    {
      provide: IniciativasFacade,
      useFactory: (
        submeter: SubmeterIniciativa,
        editar: EditarIniciativa,
        ressubmeter: RessubmeterIniciativa,
        decidir: DecidirIniciativa,
        consultas: ConsultasIniciativas,
        carregar: CarregarComPrazos,
        job: AplicarPrazosVencidos,
        alterarDatas: AlterarDatasIniciativa,
      ) =>
        new IniciativasFacade(
          submeter,
          editar,
          ressubmeter,
          decidir,
          consultas,
          carregar,
          job,
          alterarDatas,
        ),
      inject: [
        SubmeterIniciativa,
        EditarIniciativa,
        RessubmeterIniciativa,
        DecidirIniciativa,
        ConsultasIniciativas,
        CarregarComPrazos,
        AplicarPrazosVencidos,
        AlterarDatasIniciativa,
      ],
    },
    ExecucaoUnica,
    TransicoesJob,
  ],
  exports: [IniciativasFacade, TransicoesJob],
})
export class IniciativasModule {}
