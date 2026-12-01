import { PrismaClient } from '@prisma/client';
import { PERFIS } from '../../src/modules/identidade/domain/perfil';
import { ROTULO_STATUS, STATUS_INICIATIVA } from '../../src/modules/iniciativas/domain/status';
import type { AcaoTipo } from '../../src/modules/iniciativas/domain/tipo-de-iniciativa';
import {
  PERIODICIDADES,
  ROTULO_PERIODICIDADE,
} from '../../src/shared/domain/vocabulario-iniciativa';

/**
 * Lookups x constantes TypeScript (ADR-001). Os valores enumerados ficam em tabelas de lookup
 * (`code` + `label`) preenchidas pelas migrations, e o código tem as próprias constantes. Este
 * teste roda contra o banco migrado e falha se os dois lados divergirem: um código a mais ou a
 * menos, ou um rótulo diferente. Assim, quem acrescentar um status (ou perfil, periodicidade,
 * ação do log de tipos) e esquecer a migration (ou o contrário) descobre no CI.
 */

/** Todas as ações do log de tipos. O `satisfies` e o tipo abaixo obrigam a lista a ser completa. */
const ACOES_TIPO = [
  'CRIADO',
  'ALTERADO',
  'ATIVADO',
  'DESATIVADO',
  'EXCLUIDO',
] as const satisfies readonly AcaoTipo[];
type FaltaNaLista = Exclude<AcaoTipo, (typeof ACOES_TIPO)[number]>;
const listaCompleta: [FaltaNaLista] extends [never] ? true : never = true;

describe('Integração: lookups do banco batem com as constantes do código', () => {
  const prisma = new PrismaClient();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const lookup = (tabela: string) =>
    prisma.$queryRawUnsafe<Array<{ code: string; label: string }>>(
      `SELECT code, label FROM "${tabela}" ORDER BY code`,
    );
  const codigos = (linhas: Array<{ code: string }>) => linhas.map((l) => l.code).sort();
  const rotulos = (linhas: Array<{ code: string; label: string }>) =>
    Object.fromEntries(linhas.map((l) => [l.code, l.label]));

  it('status da iniciativa: códigos e rótulos', async () => {
    const linhas = await lookup('iniciativas_status');
    expect(codigos(linhas)).toEqual([...STATUS_INICIATIVA].sort());
    expect(rotulos(linhas)).toEqual(ROTULO_STATUS);
  });

  it('periodicidades: códigos e rótulos', async () => {
    const linhas = await lookup('iniciativas_periodicidades');
    expect(codigos(linhas)).toEqual([...PERIODICIDADES].sort());
    expect(rotulos(linhas)).toEqual(ROTULO_PERIODICIDADE);
  });

  it('perfis de usuário: códigos', async () => {
    expect(codigos(await lookup('identidade_perfis'))).toEqual([...PERFIS].sort());
  });

  it('ações do log de tipos: códigos', async () => {
    expect(listaCompleta).toBe(true);
    expect(codigos(await lookup('iniciativas_tipos_acoes'))).toEqual([...ACOES_TIPO].sort());
  });
});
