import { PrismaService } from '../../../src/database/prisma.service';
import { ExecucaoUnica } from '../../../src/modules/iniciativas/infrastructure/scheduler/execucao-unica';
import { createTestApp, type TestApp } from '../../support/create-app';

/**
 * Job em várias instâncias (dívida 14): o advisory lock do Postgres deixa só uma rodada
 * acontecer por vez. Duas `ExecucaoUnica` com clientes Prisma diferentes simulam duas
 * instâncias da API no mesmo banco.
 */
describe('Integração: execução única do job com várias instâncias', () => {
  let t: TestApp;
  let instanciaA: ExecucaoUnica;
  let instanciaB: ExecucaoUnica;
  let prismaB: PrismaService;
  const CHAVE = 9_900_001;

  beforeAll(async () => {
    t = await createTestApp();
    instanciaA = t.app.get(ExecucaoUnica);
    prismaB = new PrismaService();
    await prismaB.$connect();
    instanciaB = new ExecucaoUnica(prismaB);
  });

  afterAll(async () => {
    await prismaB.$disconnect();
    await t.close();
  });

  it('enquanto uma instância roda, a outra pula a rodada', async () => {
    let liberar!: () => void;
    const segurando = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let comecou!: () => void;
    const emAndamento = new Promise<void>((resolve) => {
      comecou = resolve;
    });

    const rodadaA = instanciaA.executar(CHAVE, async () => {
      comecou();
      await segurando;
      return 'A';
    });
    await emAndamento;

    const trabalhoB = vi.fn(async () => 'B');
    expect(await instanciaB.executar(CHAVE, trabalhoB)).toEqual({ executou: false });
    expect(trabalhoB).not.toHaveBeenCalled();

    liberar();
    expect(await rodadaA).toEqual({ executou: true, resultado: 'A' });
  });

  it('terminada a rodada, o lock é solto e a outra instância consegue rodar', async () => {
    expect(await instanciaA.executar(CHAVE, async () => 1)).toEqual({
      executou: true,
      resultado: 1,
    });
    expect(await instanciaB.executar(CHAVE, async () => 2)).toEqual({
      executou: true,
      resultado: 2,
    });
  });

  it('se o trabalho falha, o lock também é solto', async () => {
    await expect(
      instanciaA.executar(CHAVE, async () => {
        throw new Error('falhou');
      }),
    ).rejects.toThrow('falhou');
    expect(await instanciaB.executar(CHAVE, async () => 'ok')).toEqual({
      executou: true,
      resultado: 'ok',
    });
  });
});
