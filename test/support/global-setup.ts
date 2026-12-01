import { execFileSync } from 'node:child_process';
import { TEST_DATABASE } from '../../vitest.shared';

/**
 * Recria o banco de testes do zero (schema apagado e migrations aplicadas) antes das suítes de
 * integração e e2e, para cada execução começar limpa, sem os dados das anteriores. O
 * `--reset` só é livre em bancos `*-TEST`/`*-SMOKE` (ver `scripts/prepare-database.mjs`), e
 * `TEST_DATABASE` sempre termina em `-TEST`. Precisa de um Postgres acessível
 * (`docker compose up -d postgres`).
 */
export default function setup(): void {
  if (!TEST_DATABASE.endsWith('-TEST')) {
    throw new Error(`Banco de testes inesperado: "${TEST_DATABASE}" (deveria terminar em -TEST).`);
  }
  execFileSync(process.execPath, ['scripts/prepare-database.mjs', TEST_DATABASE, '--reset'], {
    stdio: 'inherit',
  });
}
