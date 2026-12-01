import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { IniciativasFacade } from '../../application/iniciativas.facade';
import { ExecucaoUnica } from './execucao-unica';

/** Chave do advisory lock deste job (número fixo e exclusivo dele no banco). */
export const CHAVE_LOCK_TRANSICOES = 7_301_001;

/**
 * Job das transições por prazo (RN-06). A expressão cron e o fuso vêm do ambiente
 * (`TRANSICOES_CRON`, `APP_TIMEZONE`), lidos quando o módulo é carregado: `main.ts` carrega
 * o `.env` antes de importar a aplicação. Cada transição é idempotente e segura com várias
 * instâncias (concorrência otimista na iniciativa), mas, para não repetir o trabalho em todas,
 * cada rodada só executa na instância que pegar o advisory lock (`ExecucaoUnica`).
 */
@Injectable()
export class TransicoesJob {
  private readonly logger = new Logger(TransicoesJob.name);
  private emExecucao = false;

  constructor(
    private readonly iniciativas: IniciativasFacade,
    private readonly execucaoUnica: ExecucaoUnica,
  ) {}

  @Cron(process.env.TRANSICOES_CRON?.trim() || '*/1 * * * *', {
    name: 'iniciativas-transicoes',
    timeZone: process.env.APP_TIMEZONE?.trim() || 'America/Recife',
  })
  async executar(): Promise<void> {
    if (this.emExecucao) return;
    this.emExecucao = true;
    try {
      const rodada = await this.execucaoUnica.executar(CHAVE_LOCK_TRANSICOES, () =>
        this.iniciativas.aplicarPrazosVencidos(),
      );
      if (!rodada.executou) {
        this.logger.debug('Outra instância está aplicando os prazos; rodada pulada.');
      } else if (rodada.resultado > 0) {
        this.logger.log(`${rodada.resultado} iniciativa(s) com prazo vencido processada(s).`);
      }
    } catch (erro) {
      this.logger.error(
        'Falha ao aplicar as transições por prazo.',
        erro instanceof Error ? erro.stack : erro,
      );
    } finally {
      this.emExecucao = false;
    }
  }

  /** Executa uma rodada agora e devolve quantas iniciativas processou (usado nos testes). */
  executarAgora(): Promise<number> {
    return this.iniciativas.aplicarPrazosVencidos();
  }
}
