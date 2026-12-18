import { describe, expect, test } from 'vitest';
import type { CampaignStoreError } from '../../../src/application/campaign/CampaignAccess';
import { campaignErrorMessage } from '../../../src/application/campaign/messages';
import {
  removalErrorMessage,
  removalOf,
  removeCampaign,
} from '../../../src/application/campaign/removal';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';

describe('what the person can do to a campaign of theirs', () => {
  test('the gm deletes it, and is told it is gone for everyone and cannot be undone', () => {
    expect(removalOf({ kind: 'campaign', role: 'gm', title: 'La mina' })).toStrictEqual({
      action: 'delete',
      buttonLabel: 'Borrar la partida',
      title: '¿Borrar «La mina»?',
      body: 'La partida desaparecerá para todo el mundo, también para las personas invitadas: sus mapas, fichas, tiradas y mensajes se perderán y no se puede deshacer.',
      confirmLabel: 'Borrar la partida',
      cancelLabel: 'Conservarla',
      done: 'Has borrado «La mina».',
    });
  });

  test('a player leaves it, and is told they will need a new invitation', () => {
    expect(removalOf({ kind: 'campaign', role: 'player', title: 'La mina' })).toStrictEqual({
      action: 'leave',
      buttonLabel: 'Salir de la partida',
      title: '¿Salir de «La mina»?',
      body: 'La partida deja de aparecer en tu lista y tu plaza queda libre. Sigue adelante para las demás personas. Tus personajes se quedan contigo, pero para volver a jugar necesitarás una invitación nueva.',
      confirmLabel: 'Salir de la partida',
      cancelLabel: 'Quedarme',
      done: 'Has salido de «La mina». Para volver necesitarás una invitación nueva.',
    });
  });

  test('the quick game is not removed from here', () => {
    expect(removalOf({ kind: 'sandbox', role: 'gm', title: 'Mesa de pruebas' })).toBeNull();
  });
});

describe('the message of a refusal', () => {
  test('a refusal says what each action needs, and the rest says what any other call says', () => {
    expect(removalErrorMessage('delete', 'forbidden')).toBe(
      'Solo quien creó la partida puede borrarla.',
    );
    expect(removalErrorMessage('leave', 'forbidden')).toBe(
      'Ya no formas parte de esta partida: no hay nada de lo que salir.',
    );
    for (const error of ['network', 'unknown', 'invalid', 'too_many'] as CampaignStoreError[]) {
      expect(removalErrorMessage('delete', error)).toBe(campaignErrorMessage(error));
      expect(removalErrorMessage('leave', error)).toBe(campaignErrorMessage(error));
    }
  });
});

describe('removing a campaign', () => {
  test('the gm deletes it and it is gone for the invited player too', async () => {
    const store = createFakeCampaignStore();
    const id = store.withPlayer('ana', 'ben');
    expect(await removeCampaign(store.as('ana'), 'delete', id)).toStrictEqual({ ok: true });
    expect(store.roleOf(id, 'ben')).toBeUndefined();
    expect(store.roleOf(id, 'ana')).toBeUndefined();
  });

  test('a player leaves it and the gm stays', async () => {
    const store = createFakeCampaignStore();
    const id = store.withPlayer('ana', 'ben');
    expect(await removeCampaign(store.as('ben'), 'leave', id)).toStrictEqual({ ok: true });
    expect(store.roleOf(id, 'ben')).toBeUndefined();
    expect(store.roleOf(id, 'ana')).toBe('gm');
  });

  test('a refusal comes back as a message', async () => {
    const store = createFakeCampaignStore();
    const id = store.withPlayer('ana', 'ben');
    expect(await removeCampaign(store.as('ben'), 'delete', id)).toStrictEqual({
      ok: false,
      message: 'Solo quien creó la partida puede borrarla.',
    });
    expect(await removeCampaign(store.as('ana'), 'leave', id)).toStrictEqual({
      ok: false,
      message: 'Ya no formas parte de esta partida: no hay nada de lo que salir.',
    });
    expect(store.roleOf(id, 'ben')).toBe('player');
  });
});
