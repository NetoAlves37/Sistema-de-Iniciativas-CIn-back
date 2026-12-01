import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/database/prisma.service';

/**
 * Garante que um trabalho agendado rode em uma instância só, mesmo com várias instâncias da API
 * apontando para o mesmo banco: antes de rodar, a instância pega um advisory lock do Postgres
 * (`pg_try_advisory_xact_lock`). Quem não consegue o lock pula a rodada; não espera.
 *
 * O lock é de transação: fica preso à conexão de uma transação aberta só para segurá-lo e é
 * solto sozinho no fim dela (inclusive se o processo cair). O trabalho em si roda fora dessa
 * transação, com as transações próprias de cada caso de uso, em outras conexões do pool.
 */
@Injectable()
export class ExecucaoUnica {
  /** Teto de duração de uma rodada; passou disso, a transação do lock é abortada e o lock solto. */
  static readonly DURACAO_MAXIMA_MS = 10 * 60_000;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Roda `trabalho` se nenhuma outra instância estiver rodando o trabalho de mesma `chave`.
   * Devolve `{ executou: false }` quando outra instância tem o lock.
   */
  async executar<T>(
    chave: number,
    trabalho: () => Promise<T>,
  ): Promise<{ executou: true; resultado: T } | { executou: false }> {
    return this.prisma.$transaction(
      async (tx) => {
        const [linha] = await tx.$queryRaw<Array<{ livre: boolean }>>`
          SELECT pg_try_advisory_xact_lock(${chave}::bigint) AS livre`;
        if (!linha?.livre) return { executou: false as const };
        return { executou: true as const, resultado: await trabalho() };
      },
      { maxWait: 10_000, timeout: ExecucaoUnica.DURACAO_MAXIMA_MS },
    );
  }
}
