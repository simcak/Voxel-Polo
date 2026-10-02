// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import * as S from './schemas.js';

export default function dialogueRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  const svc = () => ctx.services.dialogues;
  app.post(ENDPOINTS.startDialogue.path, auth, async (r) => ok(await svc().start(r.player, parse(S.start, r.body))));
  app.get(ENDPOINTS.dialogue.path, auth, async (r) => ok(svc().get(r.player, parse(S.params, r.params).id)));
  app.post(ENDPOINTS.dialogueChoice.path, auth, async (r) =>
    ok(await svc().choose(r.player, parse(S.params, r.params).id, parse(S.choice, r.body).choiceId)));
  app.post(ENDPOINTS.dialogueMessage.path, auth, async (r) =>
    ok(await svc().message(r.player, parse(S.params, r.params).id, parse(S.message, r.body).text)));
}
