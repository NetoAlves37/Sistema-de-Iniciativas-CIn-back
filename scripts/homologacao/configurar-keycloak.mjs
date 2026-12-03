// Importa o realm de teste (setup/realm.json) no Keycloak de HOMOLOGAÇÃO, trocando os
// endereços de localhost pelos da homologação. Os usuários de teste (senha = usuário) vêm
// junto: a homologação só tem dados de demonstração. Nunca rode contra um Keycloak de produção.
//
//   KC_URL=https://<keycloak>.onrender.com/auth \
//   KC_ADMIN_PASSWORD=<senha do admin do master> \
//   FRONT_URL=https://<front>.vercel.app \
//   API_URL=https://<api>.onrender.com \
//   node scripts/homologacao/configurar-keycloak.mjs
//
// Idempotente: se o realm já existe, só atualiza os endereços dos dois clients.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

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
const FRONT_URL = obrigatoria('FRONT_URL');
const API_URL = obrigatoria('API_URL');

const realm = JSON.parse(readFileSync(new URL('../../setup/realm.json', import.meta.url), 'utf8'));
const ENDERECOS = {
  'sistema-de-iniciativas-cin-front': FRONT_URL,
  'sistema-de-iniciativas-cin-back': API_URL,
};

function comEnderecos(client) {
  const base = ENDERECOS[client.clientId];
  if (!base) return client;
  return {
    ...client,
    rootUrl: base,
    adminUrl: base,
    redirectUris: [`${base}/*`],
    webOrigins: [base],
    attributes: { ...client.attributes, 'post.logout.redirect.uris': `${base}/*` },
  };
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
  if (!resposta.ok) {
    throw new Error(`Login no master: HTTP ${resposta.status} ${await resposta.text()}`);
  }
  return (await resposta.json()).access_token;
}

// Cada tentativa pede um token novo: o do admin-cli vale 60 s, e o Keycloak gratuito (0,1 CPU)
// pode levar minutos para acordar ou para criar o realm.
async function pedir(caminho, opcoes = {}, tempoLimite = 180_000) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await fetch(`${KC_URL}${caminho}`, {
        ...opcoes,
        headers: {
          authorization: `Bearer ${await tokenAdmin()}`,
          'content-type': 'application/json',
        },
        signal: AbortSignal.timeout(tempoLimite),
      });
    } catch (erro) {
      if (tentativa >= 5) throw erro;
      console.log(`Keycloak sem resposta (${erro.message}); nova tentativa em 20 s...`);
      await new Promise((r) => setTimeout(r, 20_000));
    }
  }
}

async function esperarOk(resposta, oQue) {
  if (!resposta.ok) {
    throw new Error(`${oQue}: HTTP ${resposta.status} ${await resposta.text()}`);
  }
  return resposta;
}

const existe = await pedir(`/admin/realms/${realm.realm}`);
if (existe.status === 404) {
  const novo = {
    ...realm,
    clients: realm.clients.map((c) =>
      // O secret do client da API não é usado por ela (valida o JWT pelas chaves públicas);
      // na homologação ele deixa de ser o `dev-secret` do repositório.
      c.secret ? { ...comEnderecos(c), secret: randomBytes(24).toString('hex') } : comEnderecos(c),
    ),
  };
  try {
    // Sem nova tentativa: um POST que estourou o tempo pode ter criado o realm mesmo assim.
    const criado = await fetch(`${KC_URL}/admin/realms`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await tokenAdmin()}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(novo),
      signal: AbortSignal.timeout(600_000),
    });
    await esperarOk(criado, 'Criar realm');
  } catch (erro) {
    const depois = await pedir(`/admin/realms/${realm.realm}`);
    if (!depois.ok) throw erro;
    console.log(`A criação do realm respondeu com erro (${erro.message}), mas ele existe.`);
  }
  console.log(`Realm ${realm.realm} criado com ${realm.users.length} usuários de teste.`);
} else {
  await esperarOk(existe, 'Consultar realm');
  for (const clientId of Object.keys(ENDERECOS)) {
    const lista = await esperarOk(
      await pedir(`/admin/realms/${realm.realm}/clients?clientId=${clientId}`),
      `Buscar client ${clientId}`,
    );
    const [atual] = await lista.json();
    await esperarOk(
      await pedir(`/admin/realms/${realm.realm}/clients/${atual.id}`, {
        method: 'PUT',
        body: JSON.stringify(comEnderecos(atual)),
      }),
      `Atualizar client ${clientId}`,
    );
  }
  console.log(`Realm ${realm.realm} já existia; endereços dos clients atualizados.`);
}
console.log(`Front: ${FRONT_URL}  API: ${API_URL}`);
