// Cria usuários FICTÍCIOS no realm `Local` do Keycloak de HOMOLOGAÇÃO, para a equipe testar com
// muita gente: 70 alunos, 10 professores, 10 do comitê e 3 administradores. Nunca rode contra um
// Keycloak de produção.
//
//   KC_URL=https://<keycloak>.onrender.com/auth \
//   KC_ADMIN_PASSWORD=<senha do admin do master> \
//   node scripts/homologacao/criar-usuarios-teste.mjs
//
// Login = senha (como os usuários do setup/realm.json): aluno01..aluno70, professor01..professor10,
// comite01..comite10, admin01..admin03. Os perfis seguem o realm.json: aluno e professor pelo
// atributo `perfil`; comitê = role `-comite` (perfil professor); administrador = role `-admin`.
// O import pula quem já existe (pelo login), então o script pode rodar de novo. O Keycloak gera
// os ids (o partialImport ignora o `id` enviado). A API grava cada usuário no banco no primeiro acesso dele.

const obrigatoria = (nome) => {
  const valor = process.env[nome]?.trim().replace(/\/$/, '');
  if (!valor) {
    console.error(`Defina ${nome} (veja o cabeçalho do script).`);
    process.exit(1);
  }
  return valor;
};

const KC_URL = obrigatoria('KC_URL');
const KC_ADMIN = process.env.KC_ADMIN?.trim() || 'admin';
const KC_ADMIN_PASSWORD = obrigatoria('KC_ADMIN_PASSWORD');
const REALM = 'Local';

const ROLE = {
  users: 'sys_sistema-de-iniciativas-cin-users',
  comite: 'sys_sistema-de-iniciativas-cin-comite',
  admin: 'sys_sistema-de-iniciativas-cin-admin',
};

const NOMES = [
  'Alice',
  'Arthur',
  'Beatriz',
  'Bernardo',
  'Camila',
  'Caio',
  'Daniela',
  'Davi',
  'Eduarda',
  'Enzo',
  'Fernanda',
  'Felipe',
  'Gabriela',
  'Gustavo',
  'Helena',
  'Heitor',
  'Isabela',
  'Igor',
  'Júlia',
  'João',
  'Larissa',
  'Lucas',
  'Manuela',
  'Matheus',
  'Natália',
  'Nicolas',
  'Olívia',
  'Otávio',
  'Paula',
  'Pedro',
  'Rafaela',
  'Rodrigo',
  'Sofia',
  'Samuel',
  'Talita',
  'Thiago',
  'Valentina',
  'Vinícius',
  'Yasmin',
  'Lorenzo',
];
const SOBRENOMES = [
  'Albuquerque',
  'Barbosa',
  'Cavalcanti',
  'Duarte',
  'Esteves',
  'Farias',
  'Gomes',
  'Holanda',
  'Ibiapina',
  'Jardim',
  'Lacerda',
  'Macedo',
  'Nogueira',
  'Oliveira',
  'Pereira',
  'Queiroz',
  'Ribeiro',
  'Siqueira',
  'Teixeira',
  'Uchôa',
  'Vasconcelos',
  'Wanderley',
  'Xavier',
  'Zanetti',
];

// Nome fictício determinístico e sem repetição entre os 93 (n = 0, 1, 2, ...).
function nomeFicticio(n) {
  return {
    firstName: NOMES[n % NOMES.length],
    lastName: `${SOBRENOMES[(n * 7) % SOBRENOMES.length]} ${SOBRENOMES[(n * 11 + 5) % SOBRENOMES.length]}`,
  };
}

const GRUPOS = [
  { prefixo: 'aluno', total: 70, perfil: 'aluno', roles: [ROLE.users] },
  { prefixo: 'professor', total: 10, perfil: 'professor', roles: [ROLE.users] },
  { prefixo: 'comite', total: 10, perfil: 'professor', roles: [ROLE.users, ROLE.comite] },
  { prefixo: 'admin', total: 3, perfil: null, roles: [ROLE.users, ROLE.admin] },
];

const usuarios = [];
for (const grupo of GRUPOS) {
  for (let i = 1; i <= grupo.total; i++) {
    const n = usuarios.length;
    const username = `${grupo.prefixo}${String(i).padStart(2, '0')}`;
    usuarios.push({
      username,
      enabled: true,
      emailVerified: true,
      ...nomeFicticio(n),
      email: `${username}@hml.local`,
      credentials: [{ type: 'password', value: username, temporary: false }],
      realmRoles: ['default-roles-sistema-de-iniciativas-cin', ...grupo.roles],
      attributes: grupo.perfil ? { perfil: [grupo.perfil] } : {},
    });
  }
}

async function tokenAdmin() {
  const resposta = await fetch(`${KC_URL}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: KC_ADMIN,
      password: KC_ADMIN_PASSWORD,
    }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!resposta.ok)
    throw new Error(`Login no master: HTTP ${resposta.status} ${await resposta.text()}`);
  return (await resposta.json()).access_token;
}

// Lotes pequenos: o Keycloak gratuito tem 0,1 CPU e o hash de senha é caro.
const LOTE = 10;
let criados = 0;
let pulados = 0;
for (let inicio = 0; inicio < usuarios.length; inicio += LOTE) {
  const lote = usuarios.slice(inicio, inicio + LOTE);
  const resposta = await fetch(`${KC_URL}/admin/realms/${REALM}/partialImport`, {
    method: 'POST',
    headers: { authorization: `Bearer ${await tokenAdmin()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ifResourceExists: 'SKIP', users: lote }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!resposta.ok) {
    throw new Error(
      `Import do lote ${lote[0].username}: HTTP ${resposta.status} ${await resposta.text()}`,
    );
  }
  const resultado = await resposta.json();
  criados += resultado.added ?? 0;
  pulados += resultado.skipped ?? 0;
  console.log(
    `${lote[0].username}..${lote.at(-1).username}: +${resultado.added ?? 0}, já existiam ${resultado.skipped ?? 0}`,
  );
}
console.log(`Pronto: ${criados} criados, ${pulados} já existiam (${usuarios.length} no total).`);
